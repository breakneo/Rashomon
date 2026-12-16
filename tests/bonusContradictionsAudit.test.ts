/**
 * 全 32 卷未绑定证词卡跨人/改口漏判排查与零增音 bonusContradictions 审计测试（NEO-119）
 * 1) 精准回归《沙丘之谋》赵高改口 c4_slip_z2 × 胡亥 c4_slip_h2（以及密档 c4_slip_h4_secret × c4_slip_h2）；
 * 2) 全 32 卷 validateCaseGraph 0 错误（覆盖 bonusContradictions）；
 * 3) 全 23 卷 27 条 bonusContradictions 主对与全部 altPairs 可达、suppressRuleVoice=true、不溢出核心 9/9 进度与覆盖率；
 * 4) 全 27 条 bonusContradictions 与 altPairs 经 findUnauthorizedNpcMention 校验 0 越界提及未授权证人；
 * 5) 全 32 卷剩余未绑定证词卡必须严格落在人工核实白名单内（37 张真话/背景陈述卡），杜绝未来再漏配假话卡。
 */
import { describe, expect, it } from 'vitest';
import { PLAYABLE_CASES, SHAQIU_CASE } from '../src/cases';
import {
  applyClash,
  buildLocalProposal,
  countCoreRulesCleared,
  createInitialGameState,
  findRuleMatch,
  normalizeAltPair,
  previewClash,
  resolveVerdict,
} from '../src/engine/gameReducer';
import type { GameState } from '../src/engine/types';
import { buildClashRequestBody } from '../src/services/aiClient';
import { validateCaseGraph } from '../server/caseValidator.mjs';
import { findUnauthorizedNpcMention } from '../server/clashCore.mjs';

const clash = (s: GameState, a: string, b: string): GameState =>
  applyClash(s, a, b, buildLocalProposal(s, a, b));

/**
 * 经人工逐字核实无正面证伪矛盾的 37 张纯真话/背景/客观陈述证词卡白名单（caseId -> slipId[]）。
 * 新增卷宗或修改证词时若出现未绑定规则的撒谎卡，必须补齐 core/bonus 规则，不可随意加入此白名单。
 */
const VERIFIED_TRUTHFUL_BACKGROUND_SLIPS: Record<string, string[]> = {
  'zhuying-fusheng': ['j1', 's1'],
  shiwuguan: ['u1', 'u2'],
  hongwan: ['c3_slip_l1', 'c3_slip_f2'],
  'shaqiu-zhimou': ['c4_slip_l1'],
  xuanwumen: ['c5_slip_s2'],
  'ganlu-zhibian': ['c6_slip_s4'],
  fengboting: ['c7_slip_z1'],
  'lianghuai-salt': ['c8_slip_p3', 'c8_slip_l1'],
  'donghai-xiaofu': ['c9_slip_z1'],
  'chengyibo-poison': ['c10_slip_z4'],
  chaocuo: ['chaocuo_slip_j1'],
  jinglong: ['jl_slip_x1'],
  tongzhou: ['tongzhou_slip_f3'],
  kanpixue: ['kpx_slip_r2'],
  shanyang: ['sy_slip_g2'],
  wutai: ['wutai_slip_z1'],
  yuqian: ['yuqian_slip_l1'],
  hongfuyuan: ['hfy_slip_c1'],
  yingtai: ['yt_slip_y2'],
  beique: ['bq_slip_h4'],
  ayun: ['ay_slip_s2'],
  kongyin: ['ky_slip_x2', 'ky_slip_x3'],
  wupenji: ['wpj_slip_b1'],
  yangnaiwu: ['ynw_slip_x2', 'ynw_slip_x4'],
  shenxiaoxia: ['sxx_slip_q1', 'sxx_slip_w4'],
  dingyou: ['dyk_slip_l3'],
  gaopingling: ['gpl_slip_h3', 'gpl_slip_h4'],
  cima: ['cm_slip_z1', 'cm_slip_z4'],
};

describe('《沙丘之谋》跨人改口矛盾 BUG 精确回归（赵高 c4_slip_z2 改口 × 胡亥 c4_slip_h2）', () => {
  it('未改口前 z2 × h2 仍判 miss；z2 经密档改口承认亥时入偏帐后，z2 × h2 立刻命中 b-shaqiu-h2 并改写胡亥卡面', () => {
    let s: GameState = { ...createInitialGameState(SHAQIU_CASE), phase: 'playing' };

    // 未改口前，赵高与胡亥原话均撇清亥时密会，尚无正面矛盾
    expect(previewClash(s, 'c4_slip_z2', 'c4_slip_h2').outcome).toBe('miss');

    // 推进剧情：先降赵高防线并触发 c4-zhao-seal（反咬胡亥解锁密档 c4_slip_h4_secret），再触发 c4-zhao-h4 使赵高 z2 改口
    s = {
      ...s,
      npcs: s.npcs.map((n) => (n.id === 'zhao' ? { ...n, guard: 35, crack: 50 } : n)),
    };
    s = clash(s, 'c4_slip_z1', 'c4_ev_seal');
    expect(s.usedRuleIds).toContain('c4-zhao-seal');
    expect(s.npcs.find((n) => n.id === 'huhai')?.secretUnlocked).toBe(true);

    s = clash(s, 'c4_slip_z2', 'c4_slip_h4_secret');
    expect(s.usedRuleIds).toContain('c4-zhao-h4');
    const coreBeforeBonus = countCoreRulesCleared(s);
    const candlesBefore = s.candles;

    // 复现用户截图操作：拿已改口的赵高丙寅亥时（c4_slip_z2）× 胡亥丙寅亥时（c4_slip_h2）对质
    const pre = previewClash(s, 'c4_slip_z2', 'c4_slip_h2');
    expect(pre.outcome).toBe('hit');
    expect(pre.rule?.id).toBe('b-shaqiu-h2');
    expect(pre.isBonus).toBe(true);
    expect(pre.speaker?.id).toBe('huhai');

    s = clash(s, 'c4_slip_z2', 'c4_slip_h2');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.suppressRuleVoice).toBe(true);
    expect(s.cutscene?.customCutsceneKey).toBe('shaqiu-zhimou:alt:b-shaqiu-h2:0');
    expect(candlesBefore - s.candles).toBeLessThanOrEqual(1);
    // 核心勘破计数不被 bonus 规则撑爆
    expect(countCoreRulesCleared(s)).toBe(coreBeforeBonus);
    // 胡亥 c4_slip_h2 卡面成功划掉原话并改口
    const h2 = s.slips.find((x) => x.id === 'c4_slip_h2')!;
    expect(h2.version).toBeGreaterThan(1);
    expect(h2.history.length).toBeGreaterThan(0);
    expect(h2.currentText).toContain('确实没睡');
    // 再次拿同一组卡片对质判 repeat
    expect(previewClash(s, 'c4_slip_z2', 'c4_slip_h2').outcome).toBe('repeat');
  });

  it('胡亥交出密档 c4_slip_h4_secret 后，直接用 h2 × h4_secret 也可击穿 b-shaqiu-h2', () => {
    let s: GameState = { ...createInitialGameState(SHAQIU_CASE), phase: 'playing' };
    s = {
      ...s,
      npcs: s.npcs.map((n) => (n.id === 'huhai' ? { ...n, guard: 30, secretUnlocked: true } : n)),
      slips: s.slips.map((sl) => (sl.id === 'c4_slip_h4_secret' ? { ...sl, locked: false } : sl)),
    };
    const pre = previewClash(s, 'c4_slip_h2', 'c4_slip_h4_secret');
    expect(pre.outcome).toBe('hit');
    expect(pre.rule?.id).toBe('b-shaqiu-h2');
    expect(pre.isBonus).toBe(true);
  });

  it('同时打通全部 9 条核心规则 + bonus 规则后，结案覆盖率严格为 9/9 (100%) 绝不溢出 10/9', () => {
    const s = createInitialGameState(SHAQIU_CASE);
    const allCleared: GameState = {
      ...s,
      phase: 'verdict',
      usedRuleIds: [
        ...SHAQIU_CASE.contradictions.map((r) => r.id),
        ...(SHAQIU_CASE.bonusContradictions ?? []).map((r) => r.id),
      ],
      unlockedVersionIds: SHAQIU_CASE.facts.flatMap((f) => f.versions.map((v) => v.id)),
    };
    const truthChoices = Object.fromEntries(
      SHAQIU_CASE.facts.map((f) => [f.id, f.versions.find((v) => v.isTruth)!.id])
    );
    const ended = resolveVerdict(allCleared, truthChoices);
    expect(ended.ending?.rulesCleared).toBe(SHAQIU_CASE.contradictions.length);
    expect(ended.ending?.totalRules).toBe(SHAQIU_CASE.contradictions.length);
    expect(ended.ending?.coveragePct).toBe(100);
    expect(ended.ending?.grade).toBe('甲上 · 纤毫毕现');
  });
});

describe('全 32 卷 bonusContradictions 静态图校验、可达性、防越界与孤儿卡白名单门禁', () => {
  it('全 32 卷通过 validateCaseGraph（含 bonusContradictions）且 0 errors', () => {
    for (const caseDef of Object.values(PLAYABLE_CASES)) {
      const res = validateCaseGraph(caseDef);
      expect(res.errors, `${caseDef.id} 存在图校验错误: ${res.errors.join('; ')}`).toEqual([]);
    }
  });

  it('全 23 卷 27 条 bonusContradictions 的主对与每个 altPair 均可达、静默防错音且 0 越界提及未授权证人', () => {
    const bonusCases = Object.values(PLAYABLE_CASES).filter((c) => (c.bonusContradictions?.length ?? 0) > 0);
    const totalBonusRules = bonusCases.reduce((sum, c) => sum + (c.bonusContradictions?.length ?? 0), 0);
    expect(bonusCases.length).toBe(23);
    expect(totalBonusRules).toBe(27);

    const violations: string[] = [];
    for (const caseDef of bonusCases) {
      for (const rule of caseDef.bonusContradictions ?? []) {
        // 构造所有需测试的 (pair, reqs, dialogueToCheck)
        const variants: Array<{
          label: string;
          pair: [string, string];
          reqs: string[];
          dialogue: string;
        }> = [
          {
            label: `${caseDef.id}:${rule.id}:main`,
            pair: rule.pair,
            reqs: rule.requiresRules ?? [],
            dialogue: rule.fallbackDialogue,
          },
          ...(rule.altPairs ?? []).map((entry, idx) => {
            const alt = normalizeAltPair(entry);
            return {
              label: `${caseDef.id}:${rule.id}:alt${idx}`,
              pair: alt.pair,
              reqs: [...(rule.requiresRules ?? []), ...(alt.requiresRules ?? [])],
              dialogue: alt.dialogueOverride ?? rule.fallbackDialogue,
            };
          }),
        ];

        for (const v of variants) {
          const base = createInitialGameState(caseDef);
          const state: GameState = {
            ...base,
            phase: 'playing',
            usedRuleIds: v.reqs,
            npcs: base.npcs.map((n) => ({ ...n, guard: 35, crack: 40, secretUnlocked: true })),
            slips: base.slips.map((sl) => ({ ...sl, locked: false })),
          };
          const match = findRuleMatch(state, v.pair[0], v.pair[1]);
          expect(match?.rule.id, `${v.label} 未命中预期 bonus 规则`).toBe(rule.id);
          expect(match?.isBonus, `${v.label} 应标记 isBonus=true`).toBe(true);

          const next = clash(state, v.pair[0], v.pair[1]);
          expect(next.cutscene?.outcome, `${v.label} 对质应判 hit`).toBe('hit');
          expect(next.cutscene?.suppressRuleVoice, `${v.label} 必须禁止误播主线旧音`).toBe(true);
          expect(next.cutscene?.customCutsceneKey, `${v.label} 应绑定专属语音键`).toBeTruthy();
          expect(countCoreRulesCleared(next), `${v.label} 不得增加核心规则数`).toBe(
            countCoreRulesCleared(state)
          );

          // 防越界攀咬守卫零误杀检查
          const reqBody = buildClashRequestBody({ state, idA: v.pair[0], idB: v.pair[1] })!;
          const bad = findUnauthorizedNpcMention(v.dialogue, reqBody);
          if (bad) {
            violations.push(`${v.label} 提及未授权证人 ${bad.npcName}(${bad.token})`);
          }
        }
      }
    }
    expect(violations, `bonus 规则存在越界提及未授权证人：\n${violations.join('\n')}`).toEqual([]);
  });

  it('全 32 卷未绑定任何核心或 bonus 规则的证词卡必须 100% 匹配人工核实白名单（严防漏配假话卡）', () => {
    const actualOrphans: Record<string, string[]> = {};
    let totalOrphans = 0;

    for (const caseDef of Object.values(PLAYABLE_CASES)) {
      const used = new Set<string>();
      const allRules = [...caseDef.contradictions, ...(caseDef.bonusContradictions ?? [])];
      for (const r of allRules) {
        used.add(r.pair[0]);
        used.add(r.pair[1]);
        if (r.revisedSlipId) used.add(r.revisedSlipId);
        for (const entry of r.altPairs ?? []) {
          const p = normalizeAltPair(entry).pair;
          used.add(p[0]);
          used.add(p[1]);
        }
      }
      const orphans = caseDef.slips.filter((s) => !used.has(s.id)).map((s) => s.id);
      if (orphans.length > 0) {
        actualOrphans[caseDef.id] = orphans;
        totalOrphans += orphans.length;
      }
    }

    expect(actualOrphans).toEqual(VERIFIED_TRUTHFUL_BACKGROUND_SLIPS);
    expect(totalOrphans).toBe(37);
  });
});
