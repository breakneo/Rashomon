import { describe, it, expect } from 'vitest';
import {
  ALL_CASE_CATALOG,
  CATALOG_BY_CATEGORY,
  CHAOCUO_CASE,
  DONGHAI_CASE,
  FENGBOTING_CASE,
  GANLU_CASE,
  HONGWAN_CASE,
  PLAYABLE_CASES,
  SHAQIU_CASE,
  SHIWUGUAN_CASE,
  XUANWUMEN_CASE,
  ZHUYING_CASE,
} from '../src/cases';
import { buildCrosstalk } from '../src/engine/crosstalk';
import { createInitialGameState } from '../src/engine/gameReducer';
import { getPlayerStageProgress, getReverseUnlockStatus, getStuckHint } from '../src/engine/progression';
import {
  TACTIC_META,
  applyReverseTurn,
  buildContextualRhetoricChips,
  buildReverseChallenges,
  createReverseState,
  evaluateReverseTurnLocal,
  resolvePrisonersDilemma,
} from '../src/engine/reverseMode';
import { checkDuplicateCasePrompt } from '../server/genreConfig.mjs';
import { computeCategoryNewCounts, isCaseNewUnplayed, type CasePlayRecord } from '../src/services/caseRecordsStore';
import {
  computeDailyStreak,
  evaluateDailyBonus,
  getDailyChallenge,
  type DailyChallengeStore,
} from '../src/services/dailyChallenge';

describe('创新玩法①：执词乱史 · 逆向扮演任意 NPC 搅局 AI 主审官（零增音）', () => {
  it('全部 10 卷正卷的每一位 NPC 均可生成 4 轮真实矛盾质询且复用原卷证词/物证', () => {
    for (const card of ALL_CASE_CATALOG) {
      const def = PLAYABLE_CASES[card.id];
      for (const npc of def.npcs) {
        const challenges = buildReverseChallenges(def, npc.id);
        expect(challenges, `${card.id}/${npc.id} should have 4 rounds`).toHaveLength(4);
        for (const ch of challenges) {
          expect(ch.interrogatorPrompt.length).toBeGreaterThan(12);
          expect(ch.evidenceVoiceText.length).toBeGreaterThan(4);
          expect(ch.quickReplies).toHaveLength(3);
        }
      }
    }
  });

  it('巧舌辩解可顺利撑过 4 轮触发瞒天过海或借刀脱身结局；连续敷衍会怀疑爆表触发当堂伏诛', () => {
    // 路线 A：高质量辩解撑满 4 轮
    let good = createReverseState(ZHUYING_CASE, 'jia');
    for (let i = 0; i < 4; i++) {
      const ch = good.challenges[good.roundIndex];
      const text = `${ch.quickReplies[1].text} ${ch.keywords.slice(0, 3).join('，')}。`;
      const res = evaluateReverseTurnLocal(good, 'excuse', text, 'wang');
      good = applyReverseTurn(good, { tactic: 'excuse', playerDefense: text, targetNpcId: 'wang', result: res });
    }
    expect(good.ending).not.toBeNull();
    expect(['escaped', 'framed']).toContain(good.ending!.id);

    // 路线 B：极短敷衍 + 重复口供触发怀疑 100 当堂伏诛
    let bad = createReverseState(ZHUYING_CASE, 'jia');
    for (let i = 0; i < 4 && !bad.ending; i++) {
      const res = evaluateReverseTurnLocal(bad, 'deny', '我没干', 'wang');
      bad = applyReverseTurn(bad, { tactic: 'deny', playerDefense: '我没干', targetNpcId: 'wang', result: res });
    }
    expect(bad.ending).not.toBeNull();
    expect(bad.ending!.id).toBe('busted');
    expect(bad.suspicion).toBe(100);
  });

  it('囚徒困境四象限博弈生效（守盟减压 / 抢先甩锅立减重嫌但信任暴跌 / 遭盟背刺加重怀疑），且文案彻底去 AI 化', () => {
    const s = createReverseState(ZHUYING_CASE, 'jia');
    const hold = resolvePrisonersDilemma(s, 'excuse', s.allies[0].npcId);
    expect(hold.outcome).toBe('mutual_hold');
    expect(hold.suspicionMod).toBeLessThan(0);

    const strike = resolvePrisonersDilemma(s, 'frame', s.allies[0].npcId);
    expect(strike.outcome).toBe('first_strike');
    expect(strike.suspicionMod).toBeLessThan(hold.suspicionMod);
    expect(strike.trustDelta).toBeLessThan(-20);

    const lowTrustState = {
      ...s,
      allies: s.allies.map((a) => ({ ...a, trust: 25 })),
    };
    const betrayed = resolvePrisonersDilemma(lowTrustState, 'excuse', s.allies[0].npcId);
    expect(betrayed.outcome).toBe('betrayed');
    expect(betrayed.suspicionMod).toBeGreaterThan(0);

    // 文案彻底去 AI 化：策略提示、囚徒博弈摘要与本地判词均不得泄漏 AI 破壁字眼
    const allTexts = [
      ...Object.values(TACTIC_META).map((t) => `${t.label} ${t.badge} ${t.hint}`),
      hold.summary,
      strike.summary,
      betrayed.summary,
      evaluateReverseTurnLocal(s, 'excuse', '当夜大雪风急，许是光影错看。', s.allies[0].npcId).interrogatorReply,
    ].join('\n');
    expect(allTexts).not.toMatch(/AI|模型|系统/);
  });

  it('全一阶（4 卷）提供两层卷边眉批细注，二阶仅提供一层同僚眉批，三至五阶零提示', () => {
    const bannedMeta = /防卡关|两段式|作弊|系统|精准|配对|假改口|不妨试着拿|史官锦囊|二阶点拨/;

    // 新 1 阶正卷：余烛 <= 6 或累计问偏 >= 2 触发同僚眉批 + 卷边细注
    for (const c of [ZHUYING_CASE, CHAOCUO_CASE, FENGBOTING_CASE, DONGHAI_CASE, SHIWUGUAN_CASE]) {
      expect(getStuckHint({ ...createInitialGameState(c), candles: 7 })).toBeNull();
      const h = getStuckHint({ ...createInitialGameState(c), candles: 6 });
      expect(h?.level, `${c.id} should offer two-step hint`).toBe('two-step');
      expect(h?.directionText).toMatch(/^同僚眉批：「.+」$/);
      expect(h?.exactText).toMatch(/^卷边细注：「.+」$/);
      expect(`${h?.directionText}\n${h?.exactText}`).not.toMatch(bannedMeta);
      expect(h?.ruleId).toBeTruthy();
    }

    // 新 2 阶（红丸案 / 沙丘之谋）：余烛 <= 3 或问偏 >= 3 仅提供一层同僚眉批（无卷边细注）
    for (const c of [HONGWAN_CASE, SHAQIU_CASE]) {
      expect(getStuckHint({ ...createInitialGameState(c), candles: 4 })).toBeNull();
      const h2 = getStuckHint({ ...createInitialGameState(c), candles: 3 });
      expect(h2?.level, `${c.id} should offer direction-only hint`).toBe('direction');
      expect(h2?.directionText).toMatch(/^同僚眉批：「.+」$/);
      expect(h2?.directionText).not.toMatch(bannedMeta);
      expect(h2?.exactText).toBeUndefined();
    }

    // 新 3~5 阶：零提示
    expect(getStuckHint({ ...createInitialGameState(XUANWUMEN_CASE), candles: 1 })).toBeNull();
    expect(getStuckHint({ ...createInitialGameState(GANLU_CASE), candles: 1 })).toBeNull();
    expect(getStuckHint({ ...createInitialGameState({ ...GANLU_CASE, difficultyTier: 5 }), candles: 1 })).toBeNull();
  });
});

describe('创新玩法②：三方插嘴互咬（零增音极短快闪）', () => {
  it('当面反咬、戳穿与假改口均会触发旁听 NPC 的 ≤16 字极短插嘴，且绝不剧透假改口真相', () => {
    const state = createInitialGameState(ZHUYING_CASE);

    const angry = buildCrosstalk(state, {
      speakerNpcId: 'jia',
      outcome: 'hit',
      headline: '当场反咬',
      dialogue: '是王继恩偷换了钥匙！',
      newFacts: [],
      accusedNpcId: 'wang',
    });
    expect(angry).not.toBeNull();
    expect(angry!.npcId).toBe('wang');
    expect(angry!.tone).toBe('angry');
    expect(angry!.line.length).toBeLessThanOrEqual(16);

    const bluffSideEye = buildCrosstalk(state, {
      speakerNpcId: 'jia',
      outcome: 'bluff',
      headline: '改口辩解',
      dialogue: '我只是路过。',
      newFacts: [],
    });
    expect(bluffSideEye).not.toBeNull();
    expect(bluffSideEye!.npcId).not.toBe('jia');
    expect(bluffSideEye!.line).not.toMatch(/假口供|扯谎|撒谎/);
  });
});

describe('创新玩法③：每日盲盒首勘 / 勘破挑战（零增音）', () => {
  it('同日期确定性抽同一公案与挑战目标，并正确统计连续勘破天数与挑战达成状态', () => {
    const a = getDailyChallenge('2026-12-03');
    const b = getDailyChallenge('2026-12-03');
    expect(a).toEqual(b);
    expect(PLAYABLE_CASES[a.caseId]).toBeDefined();

    const store: DailyChallengeStore = {
      revealedDate: '2026-12-03',
      completions: {
        '2026-12-01': { dateStr: '2026-12-01', caseId: a.caseId, grade: '甲上', shortGrade: '甲上', truthCount: 4, rulesCleared: 8, totalRules: 9, candlesLeft: 3, bonusCleared: true, completedAt: '' },
        '2026-12-02': { dateStr: '2026-12-02', caseId: a.caseId, grade: '甲等', shortGrade: '甲等', truthCount: 4, rulesCleared: 6, totalRules: 9, candlesLeft: 2, bonusCleared: false, completedAt: '' },
        '2026-12-03': { dateStr: '2026-12-03', caseId: a.caseId, grade: '甲上', shortGrade: '甲上', truthCount: 4, rulesCleared: 9, totalRules: 9, candlesLeft: 4, bonusCleared: true, completedAt: '' },
      },
    };
    expect(computeDailyStreak(store, '2026-12-03')).toBe(3);

    const baseState = createInitialGameState(PLAYABLE_CASES[a.caseId]);
    const perfectEnded = {
      ...baseState,
      candles: 4,
      ending: {
        id: 'truth' as const,
        stamp: '铁笔\n直书',
        grade: '甲上 · 纤毫毕现',
        title: '还原真相',
        body: '',
        aftermath: '',
        artKey: 'end_truth',
        truthCount: 4,
        rulesCleared: 9,
        totalRules: 9,
        coveragePct: 100,
      },
    };
    expect(evaluateDailyBonus(a, perfectEnded)).toBe(true);
  });

  it('每日盲盒严格优先抽未玩过的卷宗；全玩过后再优先抽未完美通关的卷宗', () => {
    const mkRec = (caseId: string, perfect: boolean): CasePlayRecord => ({
      caseId,
      playedCount: 1,
      bestEndingId: perfect ? 'truth' : 'partial',
      bestGrade: perfect ? '甲上 · 纤毫毕现' : '乙等 · 半部实录',
      bestShortGrade: perfect ? '甲上' : '乙等',
      bestRankScore: perfect ? 60409 : 20205,
      bestTruthCount: perfect ? 4 : 2,
      bestRulesCleared: perfect ? 9 : 5,
      totalRules: 9,
      lastPlayedAt: 1,
    });

    // 仅剩最后一卷未玩 -> 必抽该未玩卷
    const almostAllPlayed: Record<string, CasePlayRecord> = {};
    ALL_CASE_CATALOG.slice(0, -1).forEach((c) => {
      almostAllPlayed[c.id] = mkRec(c.id, true);
    });
    const lastCase = ALL_CASE_CATALOG[ALL_CASE_CATALOG.length - 1];
    const pickUnplayed = getDailyChallenge('2026-12-03', almostAllPlayed);
    expect(pickUnplayed.caseId).toBe(lastCase.id);
    expect(pickUnplayed.poolTag).toBe('未勘新卷');

    // 全部正卷均已玩过，仅第 7 卷未完美 -> 必抽第 7 卷
    const oneImperfect: Record<string, CasePlayRecord> = {};
    ALL_CASE_CATALOG.forEach((c, idx) => {
      oneImperfect[c.id] = mkRec(c.id, idx !== 6);
    });
    const pickImperfect = getDailyChallenge('2026-12-03', oneImperfect);
    expect(pickImperfect.caseId).toBe(ALL_CASE_CATALOG[6].id);
    expect(pickImperfect.poolTag).toBe('待冲完美');
  });

  it('易位自辩严格校验3卷一阶正卷门槛与单卷已玩门槛；托词与甩锅对象联动零冲突；案头自拟防重案与阶段选难生效', () => {
    const mkAny = (caseId: string): CasePlayRecord => ({
      caseId,
      playedCount: 1,
      bestEndingId: 'sealed',
      bestGrade: '丙等',
      bestShortGrade: '丙等',
      bestRankScore: 10000,
      bestTruthCount: 0,
      bestRulesCleared: 0,
      totalRules: 9,
      lastPlayedAt: 1,
    });

    // 仅玩过 2 卷一阶 -> 易位自辩仍锁定（开启门槛恒为 3 卷）
    const tier1Cases = ALL_CASE_CATALOG.filter((c) => c.difficultyTier === 1);
    const tier2Cases = ALL_CASE_CATALOG.filter((c) => c.difficultyTier === 2);
    expect(tier1Cases.length).toBeGreaterThanOrEqual(5);
    expect(tier2Cases.length).toBeGreaterThanOrEqual(2);
    const twoTier1: Record<string, CasePlayRecord> = {};
    tier1Cases.slice(0, 2).forEach((c) => {
      twoTier1[c.id] = mkAny(c.id);
    });
    const lockedStatus = getReverseUnlockStatus(tier1Cases[0].id, twoTier1, ALL_CASE_CATALOG);
    expect(lockedStatus.unlocked).toBe(false);
    expect(lockedStatus.tier1Total).toBe(3);
    expect(lockedStatus.reason).toContain('3 卷一阶正卷');

    // 玩过 3 卷一阶（任意结局）-> 已玩卷解锁易位自辩，但未玩的二阶卷仍锁
    const threeTier1 = { ...twoTier1, [tier1Cases[2].id]: mkAny(tier1Cases[2].id) };
    expect(getReverseUnlockStatus(tier1Cases[0].id, threeTier1, ALL_CASE_CATALOG).unlocked).toBe(true);
    expect(getReverseUnlockStatus(tier2Cases[0].id, threeTier1, ALL_CASE_CATALOG).unlocked).toBe(false);

    // 案头自拟阶段进阶：玩满 tier1Required（最多 5 卷）晋升二阶
    const tier1Req = Math.min(5, tier1Cases.length);
    const almostTier1: Record<string, CasePlayRecord> = {};
    tier1Cases.slice(0, tier1Req - 1).forEach((c) => {
      almostTier1[c.id] = mkAny(c.id);
    });
    expect(getPlayerStageProgress(almostTier1, ALL_CASE_CATALOG).unlockedTier).toBe(1);
    const enoughTier1: Record<string, CasePlayRecord> = {
      ...almostTier1,
      [tier1Cases[tier1Req - 1].id]: mkAny(tier1Cases[tier1Req - 1].id),
    };
    expect(getPlayerStageProgress(enoughTier1, ALL_CASE_CATALOG).unlockedTier).toBe(2);

    // 联动托词芯片严格对齐所选甩锅对象
    const ch = buildReverseChallenges(ZHUYING_CASE, 'shen')[0];
    const chips = buildContextualRhetoricChips(ch, 'frame', '王继恩');
    expect(chips).toHaveLength(2);
    for (const chip of chips) {
      expect(chip.label).toContain('王继恩');
      expect(chip.text).toContain('王继恩');
      expect(chip.text).not.toContain('贾琰');
    }

    // 案头自拟防重案校验
    expect(checkDuplicateCasePrompt('写一个北宋烛影斧声的悬案').ok).toBe(false);
    expect(checkDuplicateCasePrompt('清代乾隆两淮盐引泄密大案').ok).toBe(false);
    expect(checkDuplicateCasePrompt('我之前自拟过的江南丝绸案', ['江南丝绸案']).ok).toBe(false);
    expect(checkDuplicateCasePrompt('唐代洛阳西市波斯玉碗失窃案', ['江南丝绸案']).ok).toBe(true);
  });

  it('首页四大门类与案头自拟小红点仅统计新增且未玩过的卷宗，玩过后即时消退', () => {
    const mkAny = (caseId: string): CasePlayRecord => ({
      caseId,
      playedCount: 1,
      bestEndingId: 'truth',
      bestGrade: '甲等',
      bestShortGrade: '甲等',
      bestRankScore: 40409,
      bestTruthCount: 4,
      bestRulesCleared: 9,
      totalRules: 9,
      lastPlayedAt: 1,
    });

    // 2026-12-03 当日：朝堂大狱新增 2 卷（诚意伯+两淮）、郡县奇冤新增 1 卷（东海孝妇），其余旧卷不亮红点
    const counts0 = computeCategoryNewCounts(CATALOG_BY_CATEGORY, {}, [{ id: 'custom-demo-1' }], '2026-12-03');
    expect(counts0.yiding).toBe(0);
    expect(counts0.chaotang).toBe(2);
    expect(counts0.junxian).toBe(1);
    expect(counts0.baiguan).toBe(0);
    expect(counts0.custom).toBe(1);
    expect(isCaseNewUnplayed({ id: 'donghai-xiaofu', addedAt: '2026-12-03' }, {}, '2026-12-03')).toBe(true);
    expect(isCaseNewUnplayed({ id: 'zhuying-fusheng', addedAt: '2026-11-28' }, {}, '2026-12-03')).toBe(false);

    // 玩过东海孝妇案与自拟卷后，对应红点立即清零
    const played = { 'donghai-xiaofu': mkAny('donghai-xiaofu'), 'custom-demo-1': mkAny('custom-demo-1') };
    const counts1 = computeCategoryNewCounts(CATALOG_BY_CATEGORY, played, [{ id: 'custom-demo-1' }], '2026-12-03');
    expect(counts1.junxian).toBe(0);
    expect(counts1.custom).toBe(0);
    expect(counts1.chaotang).toBe(2);
  });
});
