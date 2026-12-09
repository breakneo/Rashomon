import { describe, it, expect } from 'vitest';
import { HONGWAN_CASE, PLAYABLE_CASES } from '../src/cases';
import {
  applyClash,
  buildLocalProposal,
  createInitialGameState,
  factStatus,
  findRule,
  findRuleMatch,
  normalizeAltPair,
  previewClash,
} from '../src/engine/gameReducer';
import type { CaseDefinition, GameState } from '../src/engine/types';
import { buildClashRequestBody } from '../src/services/aiClient';
import { buildMessages } from '../server/clashCore.mjs';
import { buildAssetPoolFromCases } from '../server/assetPoolCore.mjs';
import { validateCaseGraph } from '../server/caseValidator.mjs';

const clash = (s: GameState, a: string, b: string): GameState =>
  applyClash(s, a, b, buildLocalProposal(s, a, b));

/** 枚举全部 32 卷中带 requiresRules 的对象式 altPairs（本轮全卷巡检补齐项） */
function collectAuditedAltPairs() {
  const entries: Array<{
    caseDef: CaseDefinition;
    ruleId: string;
    altPair: [string, string];
    requiresRules: string[];
    dialogueOverride?: string;
  }> = [];
  for (const caseDef of Object.values(PLAYABLE_CASES)) {
    for (const rule of caseDef.contradictions) {
      for (const rawAlt of rule.altPairs ?? []) {
        if (Array.isArray(rawAlt)) continue;
        entries.push({
          caseDef,
          ruleId: rule.id,
          altPair: rawAlt.pair,
          requiresRules: rawAlt.requiresRules ?? [],
          dialogueOverride: rawAlt.dialogueOverride,
        });
      }
    }
  }
  return entries;
}

/** 验证跳过任意 1 名 NPC（从不触发其为 speakerNpcId 的规则）时，即便启用全部 altPairs 也无法拿齐 4/4 真相 */
function canReachAllTruthsWithoutNpc(caseDef: CaseDefinition, skippedNpcId: string): boolean {
  const isTier1 = (caseDef.difficultyTier ?? 1) === 1;
  const confessAt = isTier1 ? 65 : 75;
  const secretUnlockAt = isTier1 ? 45 : 40;
  const allowBluff = !isTier1;
  const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
  const truthIds = caseDef.facts.map((f) => f.versions.find((v) => v.isTruth)!.id);

  type Sim = {
    npcs: Array<{
      id: string;
      crack: number;
      guard: number;
      secretSlipId?: string;
      secretUnlockFacts: string[];
      confessFacts: string[];
      secretUnlocked: boolean;
      confessed: boolean;
    }>;
    lockedSlips: Set<string>;
    used: Set<string>;
    bluffed: Set<string>;
    facts: Set<string>;
  };

  const init: Sim = {
    npcs: caseDef.npcs.map((n) => ({
      id: n.id,
      crack: n.initialCrack,
      guard: n.initialGuard,
      secretSlipId: n.secretSlipId,
      secretUnlockFacts: n.secretUnlockFacts ?? [],
      confessFacts: n.confessFacts ?? [],
      secretUnlocked: false,
      confessed: false,
    })),
    lockedSlips: new Set(caseDef.slips.filter((s) => s.locked).map((s) => s.id)),
    used: new Set(),
    bluffed: new Set(),
    facts: new Set(caseDef.facts.flatMap((f) => f.initialVersionIds)),
  };

  const visited = new Set<string>();
  const queue: Sim[] = [init];
  let head = 0;

  while (head < queue.length && visited.size < 4000) {
    const sim = queue[head++];
    if (truthIds.every((t) => sim.facts.has(t))) return true;

    for (const r of caseDef.contradictions) {
      if (r.speakerNpcId === skippedNpcId || sim.used.has(r.id)) continue;
      const allPairs = [
        { pair: r.pair, req: r.requiresRules ?? [] },
        ...(r.altPairs ?? []).map((entry) => {
          const alt = normalizeAltPair(entry);
          return { pair: alt.pair, req: [...(r.requiresRules ?? []), ...(alt.requiresRules ?? [])] };
        }),
      ];
      const available = allPairs.some(
        (ap) =>
          !sim.lockedSlips.has(ap.pair[0]) &&
          !sim.lockedSlips.has(ap.pair[1]) &&
          ap.req.every((req) => sim.used.has(req))
      );
      if (!available) continue;

      const next: Sim = {
        npcs: sim.npcs.map((n) => ({ ...n })),
        lockedSlips: new Set(sim.lockedSlips),
        used: new Set(sim.used),
        bluffed: new Set(sim.bluffed),
        facts: new Set(sim.facts),
      };
      const sp = next.npcs.find((n) => n.id === r.speakerNpcId)!;
      const bluffBlocked =
        allowBluff &&
        Boolean(r.bluff) &&
        sp.guard > (r.bluff!.breakGuardMax ?? 45) &&
        sp.crack < (r.bluff!.breakCrackMin ?? 40);

      if (bluffBlocked) {
        if (next.bluffed.has(r.id)) continue;
        next.bluffed.add(r.id);
        sp.guard = clamp(sp.guard - (r.bluff!.guardDrop ?? 10));
        sp.crack = clamp(sp.crack + (r.bluff!.crackDelta ?? 15));
      } else {
        next.used.add(r.id);
        sp.crack = clamp(sp.crack + r.crackDelta);
        sp.guard = clamp(sp.guard - 8);
        for (const f of r.unlockFacts) next.facts.add(f);
        if (r.accuseNpcId) {
          const ac = next.npcs.find((n) => n.id === r.accuseNpcId);
          if (ac) {
            ac.guard = clamp(ac.guard - 30);
            ac.crack = clamp(ac.crack + 12);
          }
        }
      }

      for (const n of next.npcs) {
        if (!n.secretUnlocked && n.secretSlipId && n.guard <= secretUnlockAt) {
          n.secretUnlocked = true;
          next.lockedSlips.delete(n.secretSlipId);
          for (const f of n.secretUnlockFacts) next.facts.add(f);
        }
        if (!n.confessed && n.crack >= confessAt) {
          n.confessed = true;
          for (const f of n.confessFacts) next.facts.add(f);
        }
      }

      const key = `${[...next.used].sort().join(',')}|${[...next.bluffed].sort().join(',')}`;
      if (!visited.has(key)) {
        visited.add(key);
        queue.push(next);
      }
    }
  }
  return false;
}

describe('跨人改口矛盾审计与等效对质对子（altPairs）全量回归', () => {
  it('《红丸案》核心复现：c3_slip_l3 未改口/假改口时 × c3_slip_c3 判 miss；击穿 c3-li-pill3 改口后稳定判 hit、解 c3_f3_truth 且对白不提未出示便笺', () => {
    const s0: GameState = { ...createInitialGameState(HONGWAN_CASE), phase: 'playing' };

    // 1. 开局未改口时，正反序均必须判 miss
    expect(findRule(s0, 'c3_slip_l3', 'c3_slip_c3')).toBeUndefined();
    expect(previewClash(s0, 'c3_slip_l3', 'c3_slip_c3').outcome).toBe('miss');
    expect(previewClash(s0, 'c3_slip_c3', 'c3_slip_l3').outcome).toBe('miss');

    // 2. 首撞 c3-li-pill3 仅触发路线 B 假改口（bluff），此时尚未指认崔文升催进次丸，仍须判 miss
    const afterBluff = clash(s0, 'c3_slip_l3', 'c3_ev_pill');
    expect(afterBluff.cutscene?.outcome).toBe('bluff');
    expect(afterBluff.usedRuleIds).not.toContain('c3-li-pill3');
    expect(previewClash(afterBluff, 'c3_slip_l3', 'c3_slip_c3').outcome).toBe('miss');

    // 3. 先击穿 c3-li-pill（或降口风）再回头击穿 c3-li-pill3，确认 c3_slip_l3 已翻版指认崔文升催进次丸
    const afterPill = clash(afterBluff, 'c3_slip_l2', 'c3_ev_pill');
    expect(afterPill.cutscene?.outcome).toBe('hit');
    const afterPill3 = clash(afterPill, 'c3_slip_l3', 'c3_ev_pill');
    expect(afterPill3.cutscene?.outcome).toBe('hit');
    expect(afterPill3.usedRuleIds).toContain('c3-li-pill3');
    expect(afterPill3.slips.find((s) => s.id === 'c3_slip_l3')?.currentText).toContain('崔文升从内殿出来连声催促');

    // 4. 正序与逆序拿 c3_slip_l3 × c3_slip_c3 均精准命中 c3-cui-c4（altPairs），不提未出示便笺朱印
    for (const [a, b] of [
      ['c3_slip_l3', 'c3_slip_c3'],
      ['c3_slip_c3', 'c3_slip_l3'],
    ] as [string, string][]) {
      const match = findRuleMatch(afterPill3, a, b);
      expect(match?.rule.id).toBe('c3-cui-c4');
      expect(match?.matchedAlt?.dialogueOverride).toBeTruthy();

      const beforeCandles = afterPill3.candles;
      const afterAltHit = clash(afterPill3, a, b);
      expect(afterAltHit.cutscene?.outcome).toBe('hit');
      expect(afterAltHit.cutscene?.ruleId).toBe('c3-cui-c4');
      expect(afterAltHit.cutscene?.speakerNpcId).toBe('cui');
      expect(afterAltHit.cutscene?.suppressRuleVoice).toBe(true);
      expect(afterAltHit.cutscene?.dialogue).not.toContain('便笺');
      expect(afterAltHit.cutscene?.dialogue).not.toContain('朱印');
      expect(afterAltHit.candles).toBe(beforeCandles - 1);
      expect(afterAltHit.usedRuleIds).toContain('c3-cui-c4');
      expect(afterAltHit.slips.find((s) => s.id === 'c3_slip_c3')?.version).toBe(2);
      expect(factStatus(afterAltHit, 'c3_f3')).toBe('proven');

      // 命中后即使再拿主 pair（密笺 × c3_slip_c3）也判 repeat 防刷分
      expect(previewClash(afterAltHit, 'c3_slip_c3', 'c3_slip_c4_secret').outcome).toBe('repeat');
    }
  });

  it('全 32 卷本轮补齐的全部对象式 altPairs 均按前置条件精准触发、不破坏 validateCaseGraph 且严守 3-NPC 独立性', () => {
    const audited = collectAuditedAltPairs();
    expect(audited.length).toBeGreaterThanOrEqual(20);

    const pool = buildAssetPoolFromCases(Object.values(PLAYABLE_CASES));
    const checkedCases = new Set<string>();

    for (const item of audited) {
      const { caseDef, ruleId, altPair, requiresRules, dialogueOverride } = item;
      const [a, b] = altPair;
      const rule = caseDef.contradictions.find((r) => r.id === ruleId)!;

      // 1. 前置未达成时，altPair 不得提前命中该规则
      if (requiresRules.length > 0) {
        const s0: GameState = { ...createInitialGameState(caseDef), phase: 'playing' };
        expect(
          findRule(s0, a, b)?.id,
          `${caseDef.id}:${ruleId} altPair (${a} × ${b}) must not match before ${requiresRules.join(',')}`
        ).not.toBe(ruleId);
      }

      // 2. 前置达成后（若有密档也解锁、口风破门控），正反序均命中同一规则并正确覆写台词、置 suppressRuleVoice
      const sReady: GameState = {
        ...createInitialGameState(caseDef),
        phase: 'playing',
        usedRuleIds: [...new Set([...(rule.requiresRules ?? []), ...requiresRules])],
        slips: createInitialGameState(caseDef).slips.map((s) => ({ ...s, locked: false })),
        npcs: createInitialGameState(caseDef).npcs.map((n) =>
          n.id === rule.speakerNpcId ? { ...n, guard: 30 } : n
        ),
      };

      for (const [first, second] of [
        [a, b],
        [b, a],
      ] as [string, string][]) {
        const matched = findRuleMatch(sReady, first, second);
        expect(matched?.rule.id, `${caseDef.id}:${ruleId} should match (${first} × ${second})`).toBe(ruleId);
        expect(matched?.matchedAlt).toBeDefined();

        const after = clash(sReady, first, second);
        expect(after.cutscene?.outcome).toBe('hit');
        expect(after.cutscene?.ruleId).toBe(ruleId);
        expect(after.usedRuleIds).toContain(ruleId);
        if (dialogueOverride) {
          expect(after.cutscene?.dialogue).toBe(dialogueOverride);
          expect(after.cutscene?.suppressRuleVoice).toBe(true);
        }
        // 主 pair 随后应判 repeat
        expect(previewClash(after, rule.pair[0], rule.pair[1]).outcome).toBe('repeat');
      }

      // 3. 每卷图校验与 3-NPC 独立性（每卷只跑一次）
      if (!checkedCases.has(caseDef.id)) {
        checkedCases.add(caseDef.id);
        const graph = validateCaseGraph(caseDef, { assetPool: pool });
        expect(graph.valid, `${caseDef.id} validateCaseGraph errors: ${graph.errors.join('; ')}`).toBe(true);
        for (const npc of caseDef.npcs) {
          expect(
            canReachAllTruthsWithoutNpc(caseDef, npc.id),
            `${caseDef.id} 跳过 NPC ${npc.id} 竟仍可拿齐 4/4 真相`
          ).toBe(false);
        }
      }
    }
  });

  it('miss 防穿帮：buildClashRequestBody 准确注入证人已改口事实且绝不泄密锁卡；buildMessages 写入严禁推翻约束；跨人 miss 优先由未改口者回应', () => {
    let s: GameState = { ...createInitialGameState(HONGWAN_CASE), phase: 'playing' };
    // 先击穿李可灼 c3-li-pill（c3_slip_l2 改口：承认朱砂猛药并反咬崔文升换药盒）
    s = clash(s, 'c3_slip_l2', 'c3_ev_pill');
    expect(s.slips.find((x) => x.id === 'c3_slip_l2')?.version).toBe(2);

    // 场景 A：拿李可灼已改口卡 c3_slip_l2 × 方从哲未改口卡 c3_slip_f1（明确无关 -> miss）
    // 1) 跨人双卡中前选已改口、后选未改口时，previewClash 应优先由未改口者（方从哲）回应
    const preCross = previewClash(s, 'c3_slip_l2', 'c3_slip_f1');
    expect(preCross.outcome).toBe('miss');
    expect(preCross.speaker?.id).toBe('fang');

    const reqCross = buildClashRequestBody({ state: s, idA: 'c3_slip_l2', idB: 'c3_slip_f1' })!;
    expect(reqCross.outcome).toBe('miss');
    expect(reqCross.otherRevisedTestimonies.length).toBeGreaterThanOrEqual(1);
    expect(reqCross.otherRevisedTestimonies[0].text).toContain('鎏金药盒是崔文升');

    // 场景 B：拿李可灼已改口卡 c3_slip_l2 × 无关物证 c3_ev_rx（speaker 必为李可灼，outcome = miss）
    const reqLiMiss = buildClashRequestBody({ state: s, idA: 'c3_slip_l2', idB: 'c3_ev_rx' })!;
    expect(reqLiMiss.outcome).toBe('miss');
    expect(reqLiMiss.speaker.id).toBe('li');
    expect(reqLiMiss.speakerRevisedTestimonies).toHaveLength(1);
    expect(reqLiMiss.speakerRevisedTestimonies[0].text).toContain('鎏金药盒是崔文升');
    // 绝不泄露任何尚未解锁的密档原文
    expect(JSON.stringify(reqLiMiss)).not.toContain('手谕便笺');

    // 验证 buildMessages 将已改口事实与严禁推翻约束明确注入系统提示词
    const msgs = buildMessages(reqLiMiss);
    expect(msgs[0].content).toContain('你此前已当堂改口/承认的既定证词');
    expect(msgs[0].content).toContain('鎏金药盒是崔文升');
    expect(msgs[0].content).toContain('严禁在任何回复（尤其是问偏拒答时）中推翻、否认或违背');
    expect(msgs[0].content).toContain('严禁提及本次未出示的密笺、暗档或其他物证');
  });
});
