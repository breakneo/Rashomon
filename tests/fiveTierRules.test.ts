import { describe, it, expect } from 'vitest';
import {
  ALL_CASE_CATALOG,
  CHAOCUO_CASE,
  CHENGYIBO_CASE,
  DONGHAI_CASE,
  FENGBOTING_CASE,
  GANLU_CASE,
  HONGWAN_CASE,
  LIANGHUAI_CASE,
  PLAYABLE_CASES,
  SHAQIU_CASE,
  SHIWUGUAN_CASE,
  TONGZHOU_CASE,
  XUANWUMEN_CASE,
  ZHUYING_CASE,
} from '../src/cases';
import {
  applyClash,
  buildLocalProposal,
  createInitialGameState,
  deriveMood,
  getRulesForTier,
  isBluffBlocked,
  previewClash,
} from '../src/engine/gameReducer';
import {
  DIFFICULTY_LADDER,
  getPlayerStageProgress,
  getReverseUnlockStatus,
  getStuckHint,
  isOnboardingAvailable,
  shouldAutoOpenTour,
} from '../src/engine/progression';
import type { CaseDefinition, DifficultyTier, GameState } from '../src/engine/types';
import type { CasePlayRecord } from '../src/services/caseRecordsStore';

const clash = (s: GameState, a: string, b: string) => applyClash(s, a, b, buildLocalProposal(s, a, b));

describe('五阶难度体系核心规则与新一阶降难（方案 B）专项测试', () => {
  it('getRulesForTier 严格区分新 1 阶（含未定义默认 1）与新 2~5 阶五大参数', () => {
    for (const t of [undefined, 1] as (DifficultyTier | undefined)[]) {
      const r = getRulesForTier(t);
      expect(r.allowBluff).toBe(false);
      expect(r.missCandleCost).toBe(1);
      expect(r.missGuardGain).toBe(6);
      expect(r.confessAt).toBe(65);
      expect(r.secretUnlockAt).toBe(45);
    }

    for (const t of [2, 3, 4, 5] as DifficultyTier[]) {
      const r = getRulesForTier(t);
      expect(r.allowBluff).toBe(true);
      expect(r.missCandleCost).toBe(1);
      expect(r.missGuardGain).toBe(12);
      expect(r.confessAt).toBe(75);
      expect(r.secretUnlockAt).toBe(40);
    }
  });

  it('新 1 阶：跳过 bluff 直接 hit、问偏 -1 烛 / 口风 +6、confessAt=65（招供+情绪+校验一致）、secretUnlockAt=45', () => {
    // 1. 跳过 bluff 直接 hit（保留原始 bluff 数据）
    const bluffRule = ZHUYING_CASE.contradictions.find((r) => Boolean(r.bluff))!;
    const jiaInit = { guard: 60, crack: 15 };
    expect(isBluffBlocked(bluffRule, jiaInit, 1)).toBe(false);
    expect(isBluffBlocked(bluffRule, jiaInit, 2)).toBe(true);

    const s0: GameState = { ...createInitialGameState(ZHUYING_CASE), phase: 'playing' };
    expect(previewClash(s0, bluffRule.pair[0], bluffRule.pair[1]).outcome).toBe('hit');

    // 2. 问偏 -1 烛、口风 +6；两件物证对质同样 -1 烛
    const missNpc = clash(s0, 'j1', 's1');
    expect(missNpc.cutscene?.outcome).toBe('miss');
    expect(missNpc.candles).toBe(9);
    expect(missNpc.npcs.find((n) => n.id === 'jia')!.guard).toBe(61);

    const missEv = clash(s0, 'ev-axe', 'ev-gate');
    expect(missEv.cutscene?.outcome).toBe('miss');
    expect(missEv.candles).toBe(9);

    // 3. confessAt=65：破绽到 65 立即招供、mood=broken，且 validateAiProposal 放行 CRACK_CONFESS
    expect(deriveMood({ crack: 64, guard: 50, confessed: false }, 65)).toBe('sweating');
    expect(deriveMood({ crack: 65, guard: 50, confessed: false }, 65)).toBe('broken');
    expect(deriveMood({ crack: 65, guard: 50, confessed: false }, 75)).toBe('sweating');

    const nearConfess: GameState = {
      ...s0,
      npcs: s0.npcs.map((n) => (n.id === 'jia' ? { ...n, crack: 35, guard: 50 } : n)),
    };
    const prop = buildLocalProposal(nearConfess, 'j3', 'ev-axe'); // crack 35 + 30 = 65
    expect(prop.proposedAction).toBe('CRACK_CONFESS');
    const afterConfess = applyClash(nearConfess, 'j3', 'ev-axe', prop);
    const jiaAfter = afterConfess.npcs.find((n) => n.id === 'jia')!;
    expect(jiaAfter.crack).toBe(65);
    expect(jiaAfter.confessed).toBe(true);
    expect(jiaAfter.mood).toBe('broken');
    expect(afterConfess.log[afterConfess.log.length - 1].approved).toBe(true);
    expect(afterConfess.log[afterConfess.log.length - 1].finalAction).toBe('CRACK_CONFESS');

    // 4. secretUnlockAt=45：口风降至 45 即解锁密档（二阶在口风 45 时尚不解锁）
    const secretCaseT1: CaseDefinition = {
      ...ZHUYING_CASE,
      difficultyTier: 1,
      npcs: ZHUYING_CASE.npcs.map((n) => (n.id === 'wang' ? { ...n, initialGuard: 75 } : n)),
    };
    const secretCaseT2: CaseDefinition = { ...secretCaseT1, difficultyTier: 2 };
    // j3 × ev-axe 反咬王继恩，口风 75 - 30 = 45
    const sUnlock1 = clash({ ...createInitialGameState(secretCaseT1), phase: 'playing' }, 'j3', 'ev-axe');
    expect(sUnlock1.npcs.find((n) => n.id === 'wang')!.guard).toBe(45);
    expect(sUnlock1.npcs.find((n) => n.id === 'wang')!.secretUnlocked).toBe(true);

    const sUnlock2 = clash({ ...createInitialGameState(secretCaseT2), phase: 'playing' }, 'j3', 'ev-axe');
    expect(sUnlock2.npcs.find((n) => n.id === 'wang')!.guard).toBe(45);
    expect(sUnlock2.npcs.find((n) => n.id === 'wang')!.secretUnlocked).toBe(false);
  });

  it('新 2 阶：保留 bluff 门控、问偏 -1 烛 / 口风 +12、confessAt=75、secretUnlockAt=40', () => {
    const s0: GameState = { ...createInitialGameState(HONGWAN_CASE), phase: 'playing' };
    const bluffRule = HONGWAN_CASE.contradictions.find((r) => Boolean(r.bluff))!;
    expect(previewClash(s0, bluffRule.pair[0], bluffRule.pair[1]).outcome).toBe('bluff');

    // 问偏 -1 烛、口风 +12
    const afterMiss = clash(s0, 'c3_slip_l1', 'c3_slip_f1');
    expect(afterMiss.candles).toBe(9);
    expect(afterMiss.npcs.find((n) => n.id === 'li')!.guard).toBe(67);

    // 破绽到 65 在二阶不招供，达 75 才招供
    const near65: GameState = {
      ...s0,
      npcs: s0.npcs.map((n) => (n.id === 'li' ? { ...n, crack: 35, guard: 40 } : n)),
    };
    const rHit = HONGWAN_CASE.contradictions.find((r) => r.speakerNpcId === 'li' && !r.requiresRules)!;
    const afterHit = clash(near65, rHit.pair[0], rHit.pair[1]);
    const liAfter = afterHit.npcs.find((n) => n.id === 'li')!;
    if (liAfter.crack < 75) {
      expect(liAfter.confessed).toBe(false);
      expect(liAfter.mood).not.toBe('broken');
    }
  });

  it('全 1~5 阶单次对质扣烛上限硬约束：hit / miss / repeat / bluff / bluff_hold 均 <= 1 烛，且路线 B 乘胜追击与闭口不言保持 0 烛', () => {
    const sampleByTier: Record<DifficultyTier, CaseDefinition> = {
      1: ZHUYING_CASE,
      2: HONGWAN_CASE,
      3: XUANWUMEN_CASE,
      4: GANLU_CASE,
      5: { ...GANLU_CASE, id: 'ganlu-tier5-sim', difficultyTier: 5 },
    };

    for (const tier of [1, 2, 3, 4, 5] as DifficultyTier[]) {
      const def = sampleByTier[tier];
      const base: GameState = { ...createInitialGameState(def), phase: 'playing' };

      // 1) miss（证词不匹配 & 双物证不匹配）：均仅扣 1 烛
      const evIds = def.evidences.map((e) => e.id);
      const afterMissEv = clash(base, evIds[0], evIds[1]);
      expect(afterMissEv.cutscene?.outcome).toBe('miss');
      expect(base.candles - afterMissEv.candles, `tier ${tier} ev miss cost`).toBe(1);

      const nonRulePair = (() => {
        for (const sA of base.slips.filter((s) => !s.locked)) {
          for (const sB of base.slips.filter((s) => !s.locked && s.id !== sA.id)) {
            if (previewClash(base, sA.id, sB.id).outcome === 'miss') return [sA.id, sB.id] as [string, string];
          }
        }
        return [evIds[0], evIds[1]] as [string, string];
      })();
      const afterMissNpc = clash(base, nonRulePair[0], nonRulePair[1]);
      expect(afterMissNpc.cutscene?.outcome).toBe('miss');
      expect(base.candles - afterMissNpc.candles, `tier ${tier} npc miss cost`).toBe(1);

      // 2) hit & repeat：均 <= 1 烛
      const directHitRule = def.contradictions.find(
        (r) => !(r.requiresRules?.length) && previewClash(base, r.pair[0], r.pair[1]).outcome === 'hit'
      )!;
      const afterHit = clash(base, directHitRule.pair[0], directHitRule.pair[1]);
      expect(afterHit.cutscene?.outcome).toBe('hit');
      expect(base.candles - afterHit.candles, `tier ${tier} hit cost`).toBe(1);

      const afterRepeat = clash(afterHit, directHitRule.pair[0], directHitRule.pair[1]);
      expect(afterRepeat.cutscene?.outcome).toBe('repeat');
      expect(afterHit.candles - afterRepeat.candles, `tier ${tier} repeat cost`).toBeLessThanOrEqual(1);

      // 3) locked：0 烛
      const lockedState: GameState = {
        ...base,
        npcs: base.npcs.map((n) => (n.id === directHitRule.speakerNpcId ? { ...n, guard: 85 } : n)),
      };
      if (previewClash(lockedState, directHitRule.pair[0], directHitRule.pair[1]).outcome === 'locked') {
        const afterLocked = clash(lockedState, directHitRule.pair[0], directHitRule.pair[1]);
        expect(lockedState.candles - afterLocked.candles, `tier ${tier} locked cost`).toBe(0);
      }

      // 4) 2~5 阶路线 B：bluff 扣 1 烛、bluff_hold 扣 1 烛、回头击穿免耗 0 烛
      if (tier >= 2) {
        const bluffRule = def.contradictions.find(
          (r) => Boolean(r.bluff) && !(r.requiresRules?.length) && previewClash(base, r.pair[0], r.pair[1]).outcome === 'bluff'
        );
        if (bluffRule) {
          const afterBluff = clash(base, bluffRule.pair[0], bluffRule.pair[1]);
          expect(afterBluff.cutscene?.outcome).toBe('bluff');
          expect(base.candles - afterBluff.candles, `tier ${tier} bluff cost`).toBe(1);

          const afterHold = clash(afterBluff, bluffRule.pair[0], bluffRule.pair[1]);
          if (afterHold.cutscene?.outcome === 'bluff_hold') {
            expect(afterBluff.candles - afterHold.candles, `tier ${tier} bluff_hold cost`).toBeLessThanOrEqual(1);
          }

          // 压低口风后回头击穿旧托词：保持免费 0 烛
          const softened: GameState = {
            ...afterBluff,
            npcs: afterBluff.npcs.map((n) => (n.id === bluffRule.speakerNpcId ? { ...n, guard: 20, crack: 60 } : n)),
          };
          const afterPierce = clash(softened, bluffRule.pair[0], bluffRule.pair[1]);
          expect(afterPierce.cutscene?.outcome).toBe('hit');
          expect(afterPierce.cutscene?.piercedBluff).toBe(true);
          expect(softened.candles - afterPierce.candles, `tier ${tier} pierce bluff free`).toBe(0);
        }
      }
    }
  });

  it('全一阶两段式锦囊（错 ≥2 或余烛 ≤6）、新二阶 1 级方向点拨（错 ≥3 或余烛 ≤3）、新三至五阶零提示', () => {
    const mkMissLogs = (count: number): GameState['log'] =>
      Array.from({ length: count }, (_, idx) => ({
        turn: idx + 1,
        pairLabels: ['a', 'b'] as [string, string],
        speakerNpcId: '',
        outcome: 'miss' as const,
        dialogue: '不矛盾',
        engineSource: 'local-rule-engine' as const,
        proposedAction: 'EVADE_SOFT' as const,
        finalAction: 'EVADE_SOFT' as const,
        approved: true,
      }));

    // 新 1 阶正卷：错 1 次且余烛 7 不触发；错 2 次即触发两段式
    for (const c of [ZHUYING_CASE, CHAOCUO_CASE, FENGBOTING_CASE, DONGHAI_CASE, TONGZHOU_CASE, SHIWUGUAN_CASE]) {
      const base = createInitialGameState(c);
      expect(getStuckHint({ ...base, candles: 7, log: mkMissLogs(1) })).toBeNull();
      const byMiss = getStuckHint({ ...base, candles: 8, log: mkMissLogs(2) });
      expect(byMiss?.level).toBe('two-step');
      expect(byMiss?.directionText).toBeTruthy();
      expect(byMiss?.exactText).toBeTruthy();

      const byCandles = getStuckHint({ ...base, candles: 6, log: [] });
      expect(byCandles?.level).toBe('two-step');
      expect(byCandles?.exactText).toBeTruthy();
    }

    // 新 2 阶 2 卷：错 2 次且余烛 4 不触发；错 3 次或余烛 ≤ 3 仅 1 级方向点拨
    for (const c of [HONGWAN_CASE, SHAQIU_CASE]) {
      const base = createInitialGameState(c);
      expect(getStuckHint({ ...base, candles: 4, log: mkMissLogs(2) })).toBeNull();
      const byMiss = getStuckHint({ ...base, candles: 8, log: mkMissLogs(3) });
      expect(byMiss?.level).toBe('direction');
      expect(byMiss?.directionText).toBeTruthy();
      expect(byMiss?.exactText).toBeUndefined();

      const byCandles = getStuckHint({ ...base, candles: 3, log: [] });
      expect(byCandles?.level).toBe('direction');
      expect(byCandles?.exactText).toBeUndefined();
    }

    // 新 3~5 阶：无论错几次、余烛多低均零提示
    for (const c of [XUANWUMEN_CASE, CHENGYIBO_CASE, LIANGHUAI_CASE, GANLU_CASE, { ...GANLU_CASE, difficultyTier: 5 as DifficultyTier }]) {
      const base = createInitialGameState(c);
      expect(getStuckHint({ ...base, candles: 1, log: mkMissLogs(5) })).toBeNull();
    }
  });

  it('《烛影斧声》独享新手引导，其余新 1 阶正卷绝不自动弹新手引导', () => {
    expect(isOnboardingAvailable(ZHUYING_CASE.id)).toBe(true);
    expect(shouldAutoOpenTour(ZHUYING_CASE.id, false)).toBe(true);

    for (const c of [CHAOCUO_CASE, FENGBOTING_CASE, DONGHAI_CASE, TONGZHOU_CASE, SHIWUGUAN_CASE]) {
      expect(c.difficultyTier).toBe(1);
      expect(isOnboardingAvailable(c.id)).toBe(false);
      expect(shouldAutoOpenTour(c.id, false)).toBe(false);
    }
  });

  it('易位自辩 3 卷一阶门槛在新 1 阶正卷下准确生效，且 1~5 阶文案完整', () => {
    expect(Object.keys(DIFFICULTY_LADDER)).toEqual(['1', '2', '3', '4', '5']);
    const tier1Ids = ALL_CASE_CATALOG.filter((c) => c.difficultyTier === 1).map((c) => c.id);
    expect(tier1Ids.length).toBeGreaterThanOrEqual(6);
    expect(tier1Ids).toContain('zhuying-fusheng');
    expect(tier1Ids).toContain('jinglong');
    expect(tier1Ids).toContain('chaocuo');
    expect(tier1Ids).toContain('fengboting');
    expect(tier1Ids).toContain('donghai-xiaofu');
    expect(tier1Ids).toContain('tongzhou');
    expect(tier1Ids).toContain('kanpixue');
    expect(tier1Ids).toContain('shiwuguan');
    for (const id of tier1Ids) {
      expect(PLAYABLE_CASES[id].difficultyTier).toBe(1);
    }

    const mk = (caseId: string): CasePlayRecord => ({
      caseId,
      playedCount: 1,
      bestEndingId: 'partial',
      bestGrade: '乙等',
      bestShortGrade: '乙等',
      bestRankScore: 20204,
      bestTruthCount: 2,
      bestRulesCleared: 4,
      totalRules: 9,
      lastPlayedAt: 1,
    });

    const two = { [tier1Ids[0]]: mk(tier1Ids[0]), [tier1Ids[1]]: mk(tier1Ids[1]) };
    expect(getReverseUnlockStatus(tier1Ids[0], two, ALL_CASE_CATALOG).unlocked).toBe(false);

    const three = { ...two, [tier1Ids[2]]: mk(tier1Ids[2]) };
    expect(getReverseUnlockStatus(tier1Ids[0], three, ALL_CASE_CATALOG).unlocked).toBe(true);
    expect(getReverseUnlockStatus(tier1Ids[3], three, ALL_CASE_CATALOG).unlocked).toBe(false);
    // 玩过 tier1Required - 1 卷仍处一阶，玩满 tier1Required（最多 5 卷）晋升二阶
    const req = Math.min(5, tier1Ids.length);
    const beforeReq: Record<string, CasePlayRecord> = {};
    tier1Ids.slice(0, req - 1).forEach((id) => {
      beforeReq[id] = mk(id);
    });
    expect(getPlayerStageProgress(beforeReq, ALL_CASE_CATALOG).unlockedTier).toBe(1);
    const atReq: Record<string, CasePlayRecord> = {
      ...beforeReq,
      [tier1Ids[req - 1]]: mk(tier1Ids[req - 1]),
    };
    expect(getPlayerStageProgress(atReq, ALL_CASE_CATALOG).unlockedTier).toBe(2);
  });

  it('反出戏守卫：五阶文案、同僚眉批/卷边细注与全界面玩家文案严禁出现出戏元词，且三种矛盾形态隐晦自然', async () => {
    const BANNED_META = [
      '防卡关',
      '两段式',
      '作弊',
      '系统',
      '精准',
      '配对',
      '假改口',
      '不妨试着拿',
      '无卡关',
      '问错仅扣',
      '问偏仅扣',
      '强行圆谎',
      '史官锦囊',
      '二阶点拨',
      '仍无头绪',
      '入门档',
      '容错宽松',
    ];

    // 1. 五阶 DIFFICULTY_LADDER title/desc 全部为纯古风沉浸叙事，零出戏词
    for (const tier of [1, 2, 3, 4, 5] as DifficultyTier[]) {
      const meta = DIFFICULTY_LADDER[tier];
      const text = `${meta.title}\n${meta.desc}`;
      for (const word of BANNED_META) {
        expect(text, `DIFFICULTY_LADDER[${tier}] must not contain "${word}"`).not.toContain(word);
      }
    }

    // 2. 全一阶正卷返回两层隐晦古风批注；二阶仅返回一层；三至五阶返回 null
    for (const c of [ZHUYING_CASE, CHAOCUO_CASE, FENGBOTING_CASE, DONGHAI_CASE, TONGZHOU_CASE, SHIWUGUAN_CASE]) {
      const hint = getStuckHint({ ...createInitialGameState(c), candles: 5 });
      expect(hint?.level).toBe('two-step');
      expect(hint?.directionText).toMatch(/^同僚眉批：「.+」$/);
      expect(hint?.exactText).toMatch(/^卷边细注：「.+」$/);
      for (const word of BANNED_META) {
        expect(hint!.directionText).not.toContain(word);
        expect(hint!.exactText!).not.toContain(word);
      }
    }

    for (const c of [HONGWAN_CASE, SHAQIU_CASE]) {
      const hint = getStuckHint({ ...createInitialGameState(c), candles: 2 });
      expect(hint?.level).toBe('direction');
      expect(hint?.directionText).toMatch(/^同僚眉批：「.+」$/);
      expect(hint?.exactText).toBeUndefined();
      for (const word of BANNED_META) {
        expect(hint!.directionText).not.toContain(word);
      }
    }

    for (const c of [XUANWUMEN_CASE, CHENGYIBO_CASE, LIANGHUAI_CASE, GANLU_CASE, { ...GANLU_CASE, difficultyTier: 5 as DifficultyTier }]) {
      expect(getStuckHint({ ...createInitialGameState(c), candles: 1 })).toBeNull();
    }

    // 3. 验证三种矛盾形态（证人×物证、双证人互证、同一证人自相矛盾）均使用隐晦古风眉批与细注
    const baseState = createInitialGameState(ZHUYING_CASE);
    const jiaSlips = baseState.slips.filter((s) => s.npcId === 'jia' && !s.locked);
    const shenSlips = baseState.slips.filter((s) => s.npcId === 'shen' && !s.locked);
    const ev = ZHUYING_CASE.evidences[0];

    const withSingleRule = (pair: [string, string]): GameState => ({
      ...baseState,
      candles: 5,
      caseDef: {
        ...ZHUYING_CASE,
        difficultyTier: 1,
        contradictions: [
          {
            ...ZHUYING_CASE.contradictions[0],
            id: 'test-rule',
            pair,
            requiresRules: undefined,
          },
        ],
      },
    });

    // 形态 A：证人 × 物证
    const hintEv = getStuckHint(withSingleRule([jiaSlips[0].id, ev.id]));
    expect(hintEv?.directionText).toContain('细察似微有龃龉');
    expect(hintEv?.exactText).toContain('并案互校，恐难自圆其说');

    // 形态 B：不同证人 × 证人
    const hintTwoNpcs = getStuckHint(withSingleRule([jiaSlips[0].id, shenSlips[0].id]));
    expect(hintTwoNpcs?.directionText).toContain('所言前后颇有出入，耐人寻味');
    expect(hintTwoNpcs?.exactText).toContain('似乎难以两全');

    // 形态 C：同一证人前后口供自相矛盾
    const hintSelf = getStuckHint(withSingleRule([jiaSlips[0].id, jiaSlips[1].id]));
    expect(hintSelf?.directionText).toContain('前后供词似难尽合，细味其间恐见破绽');
    expect(hintSelf?.exactText).toContain('两处所陈并观，其间颇觉首尾难顾');

    // 4. 守卫核心 UI 文件不再回退引入出戏文案
    const fsModuleName = 'node:fs';
    const fsMod = (await import(/* @vite-ignore */ fsModuleName)) as {
      readFileSync: (p: URL, enc: 'utf8') => string;
    };
    for (const relPath of ['../src/ui/App.tsx', '../src/ui/HomeCover.tsx', '../src/ui/OnboardingTour.tsx', '../src/ui/CustomCaseStudio.tsx']) {
      const content = fsMod.readFileSync(new URL(relPath, import.meta.url), 'utf8');
      for (const word of BANNED_META) {
        expect(content, `${relPath} must not contain "${word}"`).not.toContain(word);
      }
    }
  });
});
