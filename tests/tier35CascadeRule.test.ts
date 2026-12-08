import { describe, it, expect } from 'vitest';
import { ALL_CASE_CATALOG, PLAYABLE_CASES, XUANWUMEN_CASE, ZHUYING_CASE } from '../src/cases';
import {
  applyClash,
  buildLocalProposal,
  createInitialGameState,
  findRule,
  previewClash,
} from '../src/engine/gameReducer';
import type { CaseDefinition, ContradictionRule, DifficultyTier, GameState } from '../src/engine/types';
import { buildAssetPoolFromCases } from '../server/assetPoolCore.mjs';
import { validateCaseGraph } from '../server/caseValidator.mjs';

const clash = (s: GameState, a: string, b: string): GameState =>
  applyClash(s, a, b, buildLocalProposal(s, a, b));

function findSameCardCascades(caseDef: CaseDefinition): Array<{ r1: ContradictionRule; r2: ContradictionRule }> {
  const byId = new Map(caseDef.contradictions.map((r) => [r.id, r]));
  const slipById = new Map(caseDef.slips.map((s) => [s.id, s]));
  const pairs: Array<{ r1: ContradictionRule; r2: ContradictionRule }> = [];

  for (const r2 of caseDef.contradictions) {
    for (const reqId of r2.requiresRules ?? []) {
      const r1 = byId.get(reqId);
      if (!r1 || r1.id === r2.id) continue;
      const targetSlip = slipById.get(r1.revisedSlipId);
      if (targetSlip && r2.pair.includes(r1.revisedSlipId) && r1.newText !== targetSlip.originalText) {
        pairs.push({ r1, r2 });
      }
    }
  }
  return pairs;
}

describe('三至五阶卷宗「同卡改口后才产生新破绽」连锁反应硬门禁（rashomon-case-author v2.3）', () => {
  it('ALL_CASE_CATALOG 与 PLAYABLE_CASES 中所有 difficultyTier >= 3 的卷宗均至少包含 1 组同卡改口连锁 (R1 -> S -> R2) 且无孤儿物证/死局', () => {
    const catalogTier35 = ALL_CASE_CATALOG.filter((c) => (c.difficultyTier ?? 1) >= 3);
    const playableTier35 = Object.values(PLAYABLE_CASES).filter((c) => (c.difficultyTier ?? 1) >= 3);

    expect(catalogTier35.length).toBeGreaterThanOrEqual(4);
    expect(catalogTier35.map((c) => c.id).sort()).toEqual(playableTier35.map((c) => c.id).sort());

    const pool = buildAssetPoolFromCases(Object.values(PLAYABLE_CASES));

    for (const card of catalogTier35) {
      const caseDef = PLAYABLE_CASES[card.id];
      expect(caseDef, `missing playable case for ${card.id}`).toBeDefined();
      expect(caseDef.difficultyTier).toBe(card.difficultyTier);

      // 1. 强制断言至少存在 1 组 (R1, R2) 满足 R2.requiresRules 包含 R1.id 且 R2.pair 包含 R1.revisedSlipId
      const cascades = findSameCardCascades(caseDef);
      expect(
        cascades.length,
        `${caseDef.id}（${caseDef.difficultyTier}阶）缺少「同卡改口后才产生新破绽」连锁规则`
      ).toBeGreaterThanOrEqual(1);

      // 2. 校验 validateCaseGraph 通过且识别出相同连锁
      const graphRes = validateCaseGraph(caseDef, { assetPool: pool });
      expect(graphRes.valid, `${caseDef.id} validateCaseGraph errors: ${graphRes.errors.join('; ')}`).toBe(true);
      expect(graphRes.metrics.sameCardCascades.length).toBeGreaterThanOrEqual(1);
      expect(graphRes.metrics.reachableRuleIds).toHaveLength(caseDef.contradictions.length);

      // 3. 校验孤儿卡（<=2）与 0 孤儿物证
      const usedCardIds = new Set(caseDef.contradictions.flatMap((r) => r.pair));
      for (const ev of caseDef.evidences) {
        expect(usedCardIds.has(ev.id), `${caseDef.id} orphan evidence: ${ev.id}`).toBe(true);
      }
      const orphanSlips = caseDef.slips.filter((s) => !usedCardIds.has(s.id));
      expect(orphanSlips.length, `${caseDef.id} has too many orphan slips`).toBeLessThanOrEqual(2);
    }
  });

  it('引擎运行时：前置规则 R1 未达成时点选 R2.pair 走常规问偏（正反序皆然）；R1 改写同卡 S 后再点 R2.pair 精准触发连锁击穿', () => {
    const tier35Cases = Object.values(PLAYABLE_CASES).filter((c) => (c.difficultyTier ?? 1) >= 3);
    const verifiedCaseIds = new Set<string>();

    for (const caseDef of tier35Cases) {
      const cascades = findSameCardCascades(caseDef);
      expect(cascades.length).toBeGreaterThanOrEqual(1);

      for (const { r1, r2 } of cascades) {
        const [a, b] = r2.pair;

        // 1. 未触发 R1 前，正序 [a, b] 与逆序 [b, a] 均不得提前触发 R2，必须走常规问偏 miss
        for (const [first, second] of [
          [a, b],
          [b, a],
        ] as [string, string][]) {
          const s0: GameState = { ...createInitialGameState(caseDef), phase: 'playing' };
          expect(findRule(s0, first, second), `${caseDef.id}:${r2.id} must not match before ${r1.id}`).toBeUndefined();
          expect(previewClash(s0, first, second).outcome).toBe('miss');

          const afterMiss = clash(s0, first, second);
          expect(afterMiss.cutscene?.outcome).toBe('miss');
          expect(afterMiss.cutscene?.headline).toBe('这两处说法并不矛盾');
          expect(afterMiss.usedRuleIds).not.toContain(r2.id);
          expect(afterMiss.candles).toBe(caseDef.candles - 1); // 全 1~5 阶问偏统一扣 1 烛
          expect(afterMiss.slips.find((s) => s.id === r2.revisedSlipId)?.version).toBe(1);
        }

        // 2. 先触发 R1（若 R1 有更早前置或 bluff 门控，先就绪前置/口风），验证目标证词卡 S = r1.revisedSlipId 已改口翻版为 newText
        let sReady: GameState = { ...createInitialGameState(caseDef), phase: 'playing' };
        if ((r1.requiresRules ?? []).length > 0) {
          sReady = { ...sReady, usedRuleIds: [...(r1.requiresRules ?? [])] };
        }
        if (r1.bluff) {
          sReady = {
            ...sReady,
            npcs: sReady.npcs.map((n) => (n.id === r1.speakerNpcId ? { ...n, guard: 30 } : n)),
          };
        }
        const afterR1 = clash(sReady, r1.pair[0], r1.pair[1]);
        expect(afterR1.cutscene?.outcome, `${caseDef.id}:${r1.id} should hit`).toBe('hit');
        expect(afterR1.usedRuleIds).toContain(r1.id);

        const revisedSlip = afterR1.slips.find((s) => s.id === r1.revisedSlipId)!;
        expect(revisedSlip.version).toBe(2);
        expect(revisedSlip.currentText).toBe(r1.newText);
        expect(revisedSlip.currentText).not.toBe(revisedSlip.originalText);

        // 3. R1 改口后，正序 [a, b] 与逆序 [b, a] 点选 R2.pair 均精准命中 R2 连锁击穿
        const afterR1ForR2: GameState = r2.bluff
          ? {
              ...afterR1,
              npcs: afterR1.npcs.map((n) => (n.id === r2.speakerNpcId ? { ...n, guard: 30 } : n)),
            }
          : afterR1;
        for (const [first, second] of [
          [a, b],
          [b, a],
        ] as [string, string][]) {
          expect(findRule(afterR1ForR2, first, second)?.id).toBe(r2.id);
          expect(previewClash(afterR1ForR2, first, second).outcome).toBe('hit');

          const afterR2 = clash(afterR1ForR2, first, second);
          expect(afterR2.cutscene?.outcome, `${caseDef.id}:${r2.id} should cascade-hit after ${r1.id}`).toBe('hit');
          expect(afterR2.cutscene?.ruleId).toBe(r2.id);
          expect(afterR2.usedRuleIds).toContain(r2.id);

          const r2Slip = afterR2.slips.find((s) => s.id === r2.revisedSlipId)!;
          expect(r2Slip.version).toBe(r2.revisedSlipId === r1.revisedSlipId ? 3 : 2);
          expect(r2Slip.currentText).toBe(r2.newText);
        }

        verifiedCaseIds.add(caseDef.id);
      }
    }

    expect(verifiedCaseIds.size).toBe(tier35Cases.length);
  });

  it('引擎边界：当前置规则 R1 仅触发路线 B 假改口（bluff）而未真正击穿时，后序连锁 R2 不得提前解锁', () => {
    // 基于《玄武门密档》克隆构造 R1 带 bluff 门控的场景
    const caseWithBluffedR1: CaseDefinition = structuredClone(XUANWUMEN_CASE);
    const r1 = caseWithBluffedR1.contradictions.find((r) => r.id === 'c5-yuchi-arrow')!;
    r1.bluff = {
      breakGuardMax: 45,
      breakCrackMin: 40,
      newSummary: '辩称乱战难分先后',
      newText: '“殿前尘烟四起，谁先放箭岂能凭几支断箭定论？”',
      fallbackDialogue: '“殿前尘烟四起，谁先放箭岂能凭几支断箭定论？”',
      crackDelta: 15,
      guardDrop: 10,
      note: '尉迟敬德强行圆谎。',
    };

    let s: GameState = { ...createInitialGameState(caseWithBluffedR1), phase: 'playing' };
    // 1. 首撞 R1 触发 bluff（非 hit）：R1 仅入 bluffedRuleIds，不入 usedRuleIds
    s = clash(s, r1.pair[0], r1.pair[1]);
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.bluffedRuleIds).toContain(r1.id);
    expect(s.usedRuleIds).not.toContain(r1.id);

    // 2. 此时点选 R2.pair 仍须判 miss，绝不可借假改口提前触发连锁
    const premature = clash(s, 'c5_slip_c2', 'c5_slip_y3');
    expect(premature.cutscene?.outcome).toBe('miss');
    expect(premature.usedRuleIds).not.toContain('c5-chang-yuchi3');

    // 3. 压低尉迟敬德口风（或抬高破绽）后回头真正击穿 R1 -> R2 立刻解锁并精准命中
    const readyToPierce: GameState = {
      ...s,
      npcs: s.npcs.map((n) => (n.id === 'yuchi' ? { ...n, guard: 35, crack: 45 } : n)),
    };
    const pierced = clash(readyToPierce, r1.pair[0], r1.pair[1]);
    expect(pierced.cutscene?.outcome).toBe('hit');
    expect(pierced.usedRuleIds).toContain(r1.id);

    const cascaded = clash(pierced, 'c5_slip_c2', 'c5_slip_y3');
    expect(cascaded.cutscene?.outcome).toBe('hit');
    expect(cascaded.usedRuleIds).toContain('c5-chang-yuchi3');
  });

  it('validateCaseGraph 精准拦截缺少同卡改口连锁的 3~5 阶卷宗，同时放行不设连锁的 1~2 阶卷宗', () => {
    const pool = buildAssetPoolFromCases(Object.values(PLAYABLE_CASES));

    // 移除《玄武门密档》的 requiresRules，在 3 / 4 / 5 阶下均必须被拦截
    for (const tier of [3, 4, 5] as DifficultyTier[]) {
      const broken: CaseDefinition = structuredClone(XUANWUMEN_CASE);
      broken.difficultyTier = tier;
      for (const r of broken.contradictions) {
        delete r.requiresRules;
      }
      const res = validateCaseGraph(broken, { assetPool: pool });
      expect(res.valid, `tier ${tier} without same-card cascade must fail`).toBe(false);
      expect(res.metrics.sameCardCascades).toHaveLength(0);
      expect(res.errors.some((e) => e.includes('同卡改口后才产生新破绽'))).toBe(true);
    }

    // 1~2 阶不强制同卡改口连锁，移除 requiresRules 仍保持合法
    for (const tier of [1, 2] as DifficultyTier[]) {
      const relaxed: CaseDefinition = structuredClone(ZHUYING_CASE);
      relaxed.difficultyTier = tier;
      for (const r of relaxed.contradictions) {
        delete r.requiresRules;
      }
      const res = validateCaseGraph(relaxed, { assetPool: pool });
      expect(res.valid, `tier ${tier} without same-card cascade should remain valid: ${res.errors.join('; ')}`).toBe(true);
    }
  });
});
