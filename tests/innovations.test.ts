import { describe, it, expect } from 'vitest';
import { ALL_CASE_CATALOG, GANLU_CASE, PLAYABLE_CASES, SHIWUGUAN_CASE, ZHUYING_CASE } from '../src/cases';
import { buildCrosstalk } from '../src/engine/crosstalk';
import { createInitialGameState } from '../src/engine/gameReducer';
import { getStuckHint } from '../src/engine/progression';
import {
  TACTIC_META,
  applyReverseTurn,
  buildReverseChallenges,
  createReverseState,
  evaluateReverseTurnLocal,
  resolvePrisonersDilemma,
} from '../src/engine/reverseMode';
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

  it('第一卷卡关提供精确锦囊，一阶其余卷提供方向点拨，二阶卷宗绝不给卡关提示', () => {
    const c1Stuck = { ...createInitialGameState(ZHUYING_CASE), candles: 4 };
    const h1 = getStuckHint(c1Stuck);
    expect(h1?.level).toBe('exact');
    expect(h1?.text).toContain('史官锦囊');

    const c2Stuck = { ...createInitialGameState(SHIWUGUAN_CASE), candles: 3 };
    const h2 = getStuckHint(c2Stuck);
    expect(h2?.level).toBe('direction');
    expect(h2?.text).toContain('一阶点拨');

    const c6Stuck = { ...createInitialGameState(GANLU_CASE), candles: 2 };
    expect(getStuckHint(c6Stuck)).toBeNull();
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
});
