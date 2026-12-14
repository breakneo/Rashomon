import { describe, it, expect } from 'vitest';
import { ALL_CASE_CATALOG, CATALOG_BY_CATEGORY, PLAYABLE_CASES, WUPENJI_CASE } from '../src/cases';
import { buildAssetPoolFromCases } from '../server/assetPoolCore.mjs';
import { validateCaseGraph } from '../server/caseValidator.mjs';
import {
  applyClash,
  buildLocalProposal,
  buildShareText,
  createInitialGameState,
  factStatus,
  findRule,
  isBluffBlocked,
  previewClash,
  resolveVerdict,
} from '../src/engine/gameReducer';
import { assembleChronicle, resolveChronicleMaterial } from '../src/engine/chronicle';
import { CASE_CATEGORIES, MAX_TIER1_PER_CATEGORY, MAX_TIER2_PER_CATEGORY } from '../src/engine/progression';
import type { GameState } from '../src/engine/types';
import { extractSpokenText, voiceEngine } from '../src/audio/voiceEngine';
import { STATIC_CUTSCENE_VOICE_MAP, STATIC_VOICE_MAP } from '../src/audio/staticVoiceMap';
import { checkDuplicateCasePrompt } from '../server/genreConfig.mjs';
import {
  LOCKED_MODEL,
  ROLE_ACTING,
  buildJobsForCase,
  orderCasesForTtsQueue,
} from '../scripts/remake_cases4_7_31flash.mjs';

const startWpj = (): GameState => ({ ...createInitialGameState(WUPENJI_CASE), phase: 'playing' });
const clash = (s: GameState, a: string, b: string): GameState => applyClash(s, a, b, buildLocalProposal(s, a, b));

describe('稗官公案（新 4 阶）：北宋嘉祐年间 · 《乌盆记（定远窑主奇冤）》全量黄金标准、双同卡连锁与 TTS 队列校验', () => {
  it('元数据、深秋冷雨气候、权威史料典籍（≥4 部）、反出戏词与全 9 规则无死局校验全部通过', () => {
    expect(WUPENJI_CASE.id).toBe('wupenji');
    expect(WUPENJI_CASE.title).toBe('乌盆记');
    expect(WUPENJI_CASE.category).toBe('baiguan');
    expect(WUPENJI_CASE.difficultyTier).toBe(4);
    expect(WUPENJI_CASE.eraYear).toBe(1056);
    expect(WUPENJI_CASE.weatherTheme).toBe('autumn-rain');
    expect(WUPENJI_CASE.bgmTheme).toBe('wupenji-rain');
    expect(WUPENJI_CASE.candles).toBe(10);

    // 权威史料与典籍 >= 4 部（盆儿鬼、包龙图判百家公案、三侠五义、奇冤报车王府曲本、折狱龟鉴）
    expect(WUPENJI_CASE.historicalRecords.length).toBeGreaterThanOrEqual(4);
    const titles = WUPENJI_CASE.historicalRecords.map((r) => r.bookTitle).join(' ');
    expect(titles).toContain('盆儿鬼');
    expect(titles).toContain('包龙图判百家公案');
    expect(titles).toContain('三侠五义');
    expect(titles).toContain('奇冤报');
    expect(titles).toContain('折狱龟鉴');

    // 三人防线、锁档密证、物证 0 孤儿、孤儿证词卡 <= 2
    expect(WUPENJI_CASE.npcs.length).toBe(3);
    expect(WUPENJI_CASE.relatedFigures?.length).toBe(4);
    expect(WUPENJI_CASE.slips.length).toBe(12);
    expect(WUPENJI_CASE.evidences.length).toBe(3);
    expect(WUPENJI_CASE.contradictions.length).toBe(9);
    expect(WUPENJI_CASE.facts.length).toBe(4);

    for (const npc of WUPENJI_CASE.npcs) {
      expect(npc.confessFacts.length).toBe(1);
      expect(npc.secretUnlockFacts ?? []).toEqual([]);
      expect(npc.secretMotive.length).toBeGreaterThan(15);
    }

    const secretSlips = WUPENJI_CASE.slips.filter((s) => s.locked);
    expect(secretSlips.length).toBe(1);
    expect(secretSlips[0].id).toBe('wpj_slip_l4_secret');
    expect(WUPENJI_CASE.contradictions.some((r) => r.pair.includes(secretSlips[0].id))).toBe(true);

    // 物证 0 孤儿 & 孤儿证词卡 <= 2
    const usedIds = new Set(WUPENJI_CASE.contradictions.flatMap((r) => r.pair));
    for (const ev of WUPENJI_CASE.evidences) {
      expect(usedIds.has(ev.id), `evidence ${ev.id} is orphan`).toBe(true);
    }
    const orphanSlips = WUPENJI_CASE.slips.filter((s) => !usedIds.has(s.id));
    expect(orphanSlips.length).toBeLessThanOrEqual(2);

    // 全卷文案严禁出戏词
    const fullText = JSON.stringify(WUPENJI_CASE);
    expect(fullText).not.toMatch(/AI|模型|系统|玩家|两段式|防卡关|假口供|假改口|作弊|强行圆谎/);

    // 案头自拟防撞案校验
    expect(checkDuplicateCasePrompt('北宋嘉祐年间定远窑主乌盆记奇冤').ok).toBe(false);
    expect(checkDuplicateCasePrompt('赵大谋害刘世昌烧乌盆张别古告官').ok).toBe(false);

    // 古籍载体北宋路由与精修定稿
    expect(resolveChronicleMaterial(WUPENJI_CASE)).toBe('song');
    const doc = assembleChronicle(
      resolveVerdict(startWpj(), {
        wpj_f1: 'wpj_f1_truth',
        wpj_f2: 'wpj_f2_truth',
        wpj_f3: 'wpj_f3_truth',
        wpj_f4: 'wpj_f4_truth',
      })
    );
    expect(doc.isCurated).toBe(true);
    expect(doc.material.id).toBe('song');

    // 全 9 规则无死局图校验（且含 2 组同卡改口连锁）
    const pool = buildAssetPoolFromCases(Object.values(PLAYABLE_CASES));
    const res = validateCaseGraph(WUPENJI_CASE, { assetPool: pool });
    expect(res.valid, `validateCaseGraph errors: ${res.errors.join('; ')}`).toBe(true);
    expect(res.metrics.reachableRuleIds).toHaveLength(9);
    expect(res.metrics.sameCardCascades.length).toBeGreaterThanOrEqual(2);
    expect(res.metrics.sameCardCascades).toContainEqual({
      preRuleId: 'wpj-zhao-silk',
      revisedSlipId: 'wpj_slip_z1',
      cascadeRuleId: 'wpj-zhao-z1-basin',
    });
    expect(res.metrics.sameCardCascades).toContainEqual({
      preRuleId: 'wpj-lishi-silk',
      revisedSlipId: 'wpj_slip_l1',
      cascadeRuleId: 'wpj-lishi-l1-tally',
    });
    expect(res.metrics.minStepsToAllTruths).not.toBeNull();
    expect(res.metrics.minStepsToAllTruths!).toBeLessThanOrEqual(6);
  });

  it('新 4 阶核心：双处「同卡改口后才产生新破绽」连锁反应（赵大 z1 荒林埋尸反杀 + 赵李氏 l1 清白热酒反杀）严谨运行', () => {
    // === 连锁 #1：wpj-zhao-silk -> wpj_slip_z1 (v1->v2) -> wpj-zhao-z1-basin (v2->v3) ===
    const s0 = startWpj();
    expect(findRule(s0, 'wpj_slip_z1', 'wpj_ev_basin')).toBeUndefined();
    expect(previewClash(s0, 'wpj_slip_z1', 'wpj_ev_basin').outcome).toBe('miss');
    expect(previewClash(s0, 'wpj_ev_basin', 'wpj_slip_z1').outcome).toBe('miss');
    expect(clash(s0, 'wpj_slip_z1', 'wpj_ev_basin').candles).toBe(9);

    // 仅触发 bluff 时，连锁后序绝不得提前解锁
    const afterZhaoBluff = clash(s0, 'wpj_slip_z1', 'wpj_ev_silk');
    expect(afterZhaoBluff.cutscene?.outcome).toBe('bluff');
    expect(previewClash(afterZhaoBluff, 'wpj_slip_z1', 'wpj_ev_basin').outcome).toBe('miss');

    // 先由张别古反咬压松赵大口风，再真击穿 wpj-zhao-silk -> wpj_slip_z1 翻版 v2 退守“偷埋后山荒林”，再以乌盆窑灰勘单同卡反杀
    let s1 = startWpj();
    s1 = clash(s1, 'wpj_slip_b4', 'wpj_ev_tally'); // 反咬赵大，guard 60->30
    s1 = clash(s1, 'wpj_slip_z1', 'wpj_ev_silk'); // 真击穿 R1 -> wpj_slip_z1 v2
    expect(s1.cutscene?.outcome).toBe('hit');
    const z1v2 = s1.slips.find((x) => x.id === 'wpj_slip_z1')!;
    expect(z1v2.version).toBe(2);
    expect(z1v2.currentText).toContain('后山荒林');

    expect(findRule(s1, 'wpj_slip_z1', 'wpj_ev_basin')?.id).toBe('wpj-zhao-z1-basin');
    s1 = clash(s1, 'wpj_slip_z1', 'wpj_ev_basin'); // 同卡连锁反杀 R2 -> v3
    expect(s1.cutscene?.outcome).toBe('hit');
    expect(s1.cutscene?.ruleId).toBe('wpj-zhao-z1-basin');
    const z1v3 = s1.slips.find((x) => x.id === 'wpj_slip_z1')!;
    expect(z1v3.version).toBe(3);
    expect(z1v3.currentText).toContain('偷埋后山荒林');
    expect(s1.unlockedVersionIds).toContain('wpj_f3_scapegoat');

    // === 连锁 #2：wpj-lishi-silk -> wpj_slip_l1 (v1->v2) -> wpj-lishi-l1-tally (v2->v3) ===
    expect(findRule(s0, 'wpj_slip_l1', 'wpj_ev_tally')).toBeUndefined();
    expect(previewClash(s0, 'wpj_slip_l1', 'wpj_ev_tally').outcome).toBe('miss');
    const afterLishiBluff = clash(s0, 'wpj_slip_l1', 'wpj_ev_silk');
    expect(afterLishiBluff.cutscene?.outcome).toBe('bluff');
    expect(previewClash(afterLishiBluff, 'wpj_slip_l1', 'wpj_ev_tally').outcome).toBe('miss');

    // 张别古刮釉反咬压松李氏口风，真击穿 wpj-lishi-silk -> wpj_slip_l1 翻版 v2 硬撑“热酒清白绝无药渍血痕”，再以废沟残布同卡反杀
    let s2 = startWpj();
    s2 = clash(s2, 'wpj_slip_b2', 'wpj_ev_basin'); // 反咬赵李氏，guard 60->30
    s2 = clash(s2, 'wpj_slip_l1', 'wpj_ev_silk'); // 真击穿 R3 -> wpj_slip_l1 v2
    expect(s2.cutscene?.outcome).toBe('hit');
    const l1v2 = s2.slips.find((x) => x.id === 'wpj_slip_l1')!;
    expect(l1v2.version).toBe(2);
    expect(l1v2.currentText).toContain('清清白白的驱寒热酒');

    expect(findRule(s2, 'wpj_slip_l1', 'wpj_ev_tally')?.id).toBe('wpj-lishi-l1-tally');
    s2 = clash(s2, 'wpj_slip_l1', 'wpj_ev_tally'); // 同卡连锁反杀 R4 -> v3
    expect(s2.cutscene?.outcome).toBe('hit');
    expect(s2.cutscene?.ruleId).toBe('wpj-lishi-l1-tally');
    const l1v3 = s2.slips.find((x) => x.id === 'wpj_slip_l1')!;
    expect(l1v3.version).toBe(3);
    expect(l1v3.currentText).toContain('草乌毒根煎进热酒');
  });

  it('新 4 阶路线 B 假改口（赵大 2 + 赵李氏 1）：触发 bluff 与 bluff_hold，单局连踩全部 3 处假改口仍余 ≥3 烛拿 4/4 并可达 9/9 甲上', () => {
    const bluffRules = WUPENJI_CASE.contradictions.filter((r) => Boolean(r.bluff));
    expect(bluffRules.map((r) => `${r.speakerNpcId}:${r.id}`)).toEqual([
      'zhaoda:wpj-zhao-silk',
      'zhaoda:wpj-zhao-l2',
      'zhaolishi:wpj-lishi-silk',
    ]);
    // 预留后续 3.1 Flash TTS 1 音 2 用对齐检查
    for (const r of bluffRules) {
      expect(extractSpokenText(r.bluff!.newText).slice(0, 220)).toBe(
        extractSpokenText(r.bluff!.fallbackDialogue).slice(0, 220)
      );
    }

    // 1) 开局直攻赵大 -> bluff，原地重复触发 bluff_hold 防刷分
    let checkHold = startWpj();
    expect(previewClash(checkHold, 'wpj_slip_z1', 'wpj_ev_silk').outcome).toBe('bluff');
    checkHold = clash(checkHold, 'wpj_slip_z1', 'wpj_ev_silk');
    expect(checkHold.cutscene?.outcome).toBe('bluff');
    expect(checkHold.cutscene?.bluffHint).toBeUndefined();
    expect(checkHold.cutscene?.newFacts).toHaveLength(0);
    expect(checkHold.npcs.find((n) => n.id === 'zhaolishi')!.secretUnlocked).toBe(false);
    expect(previewClash(checkHold, 'wpj_slip_z1', 'wpj_ev_silk').outcome).toBe('bluff_hold');
    checkHold = clash(checkHold, 'wpj_slip_z1', 'wpj_ev_silk');
    expect(checkHold.cutscene?.outcome).toBe('bluff_hold');
    expect(checkHold.npcs.find((n) => n.id === 'zhaoda')!.crack).toBe(35);

    // 2) 单局连踩全部 3 处假改口 -> 0 烛免费击穿 -> 4/4 真相余 5 烛（>=3），继清全 9/9 仍余 1 烛
    let s = startWpj();
    s = clash(s, 'wpj_slip_l1', 'wpj_ev_silk'); // bluff #1 (赵李氏 guard 60->50, crack 15->30)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'wpj_slip_z1', 'wpj_ev_silk'); // bluff #2 (赵大 guard 60->50, crack 20->35)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'wpj_slip_z2', 'wpj_slip_l2'); // bluff #3 (赵大 guard 50->40<=45, crack 35->50>=45，破门槛)
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.bluffedRuleIds).toEqual(['wpj-lishi-silk', 'wpj-zhao-silk', 'wpj-zhao-l2']);
    expect(s.candles).toBe(7);

    // 0 烛免费击穿赵大 z1 -> 反咬砸穿赵李氏口风 50->20 解锁陪嫁妆匣夹底密档
    const ruleZ1 = WUPENJI_CASE.contradictions.find((r) => r.id === 'wpj-zhao-silk')!;
    expect(isBluffBlocked(ruleZ1, s.npcs.find((n) => n.id === 'zhaoda')!, 4)).toBe(false);
    s = clash(s, 'wpj_slip_z1', 'wpj_ev_silk');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.npcs.find((n) => n.id === 'zhaolishi')!.secretUnlocked).toBe(true);
    expect(factStatus(s, 'wpj_f4')).toBe('open'); // 密档不白送 wpj_f4

    // 0 烛免费击穿赵大 z2 & 赵李氏 l1
    s = clash(s, 'wpj_slip_z2', 'wpj_slip_l2');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    s = clash(s, 'wpj_slip_l1', 'wpj_ev_silk');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(factStatus(s, 'wpj_f3')).toBe('proven');

    // 审赵李氏密档 & 张别古 b4 -> 4/4 真相齐备，余 5 烛（>=3）
    s = clash(s, 'wpj_slip_l3', 'wpj_slip_l4_secret');
    expect(factStatus(s, 'wpj_f4')).toBe('proven');
    s = clash(s, 'wpj_slip_b4', 'wpj_ev_tally');
    expect(factStatus(s, 'wpj_f2')).toBe('proven');
    expect(s.candles).toBe(5);

    // 继清余下 4 条规则（含 2 处同卡连锁反杀）至 9/9 全勘破，仍余 1 烛！
    s = clash(s, 'wpj_slip_z1', 'wpj_ev_basin');
    s = clash(s, 'wpj_slip_l1', 'wpj_ev_tally');
    s = clash(s, 'wpj_slip_z3', 'wpj_slip_b3');
    s = clash(s, 'wpj_slip_b2', 'wpj_ev_basin');
    expect(s.candles).toBe(1);
    expect(s.usedRuleIds).toHaveLength(9);

    const fullTruth = resolveVerdict(s, {
      wpj_f1: 'wpj_f1_truth',
      wpj_f2: 'wpj_f2_truth',
      wpj_f3: 'wpj_f3_truth',
      wpj_f4: 'wpj_f4_truth',
    });
    expect(fullTruth.ending?.id).toBe('truth');
    expect(fullTruth.ending?.rulesCleared).toBe(9);
    expect(fullTruth.ending?.grade).toBe('甲上 · 纤毫毕现');
    const share = buildShareText(fullTruth);
    expect(share).toContain('《乌盆记》');
    expect(share).toContain('🔎 疑窦勘破：9/9（100%）');
  });

  it('三人防线独立铁律：跳过张别古、赵大或赵李氏任意一人，均无法拿齐 4/4 真相', () => {
    // 场景 A：跳过张别古 -> wpj_f2 永远无法查实
    let skipBiegu = startWpj();
    skipBiegu = clash(skipBiegu, 'wpj_slip_z1', 'wpj_ev_silk'); // bluff
    skipBiegu = clash(skipBiegu, 'wpj_slip_z2', 'wpj_slip_l2'); // bluff -> 破赵大门槛
    skipBiegu = clash(skipBiegu, 'wpj_slip_z1', 'wpj_ev_silk'); // hit -> 解锁李氏密档
    skipBiegu = clash(skipBiegu, 'wpj_slip_z1', 'wpj_ev_basin'); // 同卡连锁 hit
    skipBiegu = clash(skipBiegu, 'wpj_slip_l1', 'wpj_ev_silk'); // hit
    skipBiegu = clash(skipBiegu, 'wpj_slip_l1', 'wpj_ev_tally'); // 同卡连锁 hit
    skipBiegu = clash(skipBiegu, 'wpj_slip_l3', 'wpj_slip_l4_secret'); // 李氏招供
    expect(skipBiegu.npcs.find((n) => n.id === 'zhaoda')!.confessed).toBe(true);
    expect(skipBiegu.npcs.find((n) => n.id === 'zhaolishi')!.confessed).toBe(true);
    expect(skipBiegu.npcs.find((n) => n.id === 'zhangbiegu')!.confessed).toBe(false);
    expect(factStatus(skipBiegu, 'wpj_f2')).toBe('open');
    expect(skipBiegu.unlockedVersionIds).not.toContain('wpj_f2_truth');

    // 场景 B：跳过赵大 -> wpj_f1 永远无法查实
    let skipZhao = startWpj();
    skipZhao = clash(skipZhao, 'wpj_slip_b4', 'wpj_ev_tally');
    skipZhao = clash(skipZhao, 'wpj_slip_b2', 'wpj_ev_basin'); // 张别古招供 + 解锁李氏密档
    skipZhao = clash(skipZhao, 'wpj_slip_l1', 'wpj_ev_silk'); // 李氏直接 hit
    skipZhao = clash(skipZhao, 'wpj_slip_l1', 'wpj_ev_tally'); // 同卡连锁 hit
    skipZhao = clash(skipZhao, 'wpj_slip_l3', 'wpj_slip_l4_secret'); // 李氏招供
    expect(skipZhao.npcs.find((n) => n.id === 'zhangbiegu')!.confessed).toBe(true);
    expect(skipZhao.npcs.find((n) => n.id === 'zhaolishi')!.confessed).toBe(true);
    expect(skipZhao.npcs.find((n) => n.id === 'zhaoda')!.confessed).toBe(false);
    expect(factStatus(skipZhao, 'wpj_f1')).toBe('open');
    expect(skipZhao.unlockedVersionIds).not.toContain('wpj_f1_truth');

    // 场景 C：跳过赵李氏 -> wpj_f3 与 wpj_f4 均无法查实
    let skipLishi = startWpj();
    skipLishi = clash(skipLishi, 'wpj_slip_b4', 'wpj_ev_tally'); // 压松赵大口风
    skipLishi = clash(skipLishi, 'wpj_slip_b2', 'wpj_ev_basin'); // 张别古招供 + 解锁李氏密档
    skipLishi = clash(skipLishi, 'wpj_slip_z1', 'wpj_ev_silk'); // 赵大直接 hit
    skipLishi = clash(skipLishi, 'wpj_slip_z1', 'wpj_ev_basin'); // 同卡连锁 hit -> 解 wpj_f3_scapegoat（非真相）
    skipLishi = clash(skipLishi, 'wpj_slip_z2', 'wpj_slip_l2'); // 赵大招供
    expect(skipLishi.npcs.find((n) => n.id === 'zhangbiegu')!.confessed).toBe(true);
    expect(skipLishi.npcs.find((n) => n.id === 'zhaoda')!.confessed).toBe(true);
    expect(skipLishi.npcs.find((n) => n.id === 'zhaolishi')!.secretUnlocked).toBe(true);
    expect(skipLishi.npcs.find((n) => n.id === 'zhaolishi')!.confessed).toBe(false);
    expect(skipLishi.unlockedVersionIds).not.toContain('wpj_f3_truth');
    expect(skipLishi.unlockedVersionIds).not.toContain('wpj_f4_truth');
  });

  it('五种结局（truth / scapegoat / curved / sealed / partial）100% 真实对局可达，0 查证全官方判 sealed', () => {
    const zeroOfficial = resolveVerdict(startWpj(), {
      wpj_f1: 'wpj_f1_official',
      wpj_f2: 'wpj_f2_official',
      wpj_f3: 'wpj_f3_official',
      wpj_f4: 'wpj_f4_official',
    });
    expect(zeroOfficial.ending?.id).toBe('sealed');

    let s = startWpj();
    s = clash(s, 'wpj_slip_b4', 'wpj_ev_tally'); // wpj_f2_truth + 压低赵大口风
    s = clash(s, 'wpj_slip_z1', 'wpj_ev_silk'); // wpj_f1_truth + 解锁李氏密档
    s = clash(s, 'wpj_slip_z1', 'wpj_ev_basin'); // 同卡连锁 -> wpj_f3_scapegoat
    s = clash(s, 'wpj_slip_l1', 'wpj_ev_silk'); // wpj_f3_truth
    s = clash(s, 'wpj_slip_l3', 'wpj_slip_l4_secret'); // wpj_f4_truth

    expect(
      resolveVerdict(s, {
        wpj_f1: 'wpj_f1_truth',
        wpj_f2: 'wpj_f2_truth',
        wpj_f3: 'wpj_f3_truth',
        wpj_f4: 'wpj_f4_truth',
      }).ending?.id
    ).toBe('truth');

    expect(s.unlockedVersionIds).toContain('wpj_f3_scapegoat');
    expect(
      resolveVerdict(s, {
        wpj_f1: 'wpj_f1_truth',
        wpj_f2: 'wpj_f2_truth',
        wpj_f3: 'wpj_f3_scapegoat',
        wpj_f4: 'doubt',
      }).ending?.id
    ).toBe('scapegoat');

    expect(
      resolveVerdict(s, {
        wpj_f1: 'wpj_f1_official',
        wpj_f2: 'wpj_f2_official',
        wpj_f3: 'wpj_f3_official',
        wpj_f4: 'wpj_f4_official',
      }).ending?.id
    ).toBe('curved');

    expect(
      resolveVerdict(s, {
        wpj_f1: 'wpj_f1_truth',
        wpj_f2: 'wpj_f2_truth',
        wpj_f3: 'doubt',
        wpj_f4: 'doubt',
      }).ending?.id
    ).toBe('partial');
  });

  it('32 张 wpj_ 美术图、专属 BGM 与满编 50/50 3.1 Flash TTS 物理 MP3 齐备（每条 > 5KB、零假路径）', async () => {
    const fsModuleName = 'node:fs';
    const fsMod = (await import(/* @vite-ignore */ fsModuleName)) as {
      existsSync: (p: URL) => boolean;
      statSync: (p: URL) => { size: number };
    };
    const artKeys = new Set<string>([
      WUPENJI_CASE.backdropKey || 'wpj_cover',
      ...WUPENJI_CASE.openingShots.map((x) => x.artKey),
      ...WUPENJI_CASE.timeSlots.map((x) => x.artKey),
      ...WUPENJI_CASE.evidences.map((x) => x.artKey),
      ...(WUPENJI_CASE.relatedFigures || []).map((x) => x.portraitKey),
      ...Object.values(WUPENJI_CASE.endings).map((x) => x.artKey),
      ...WUPENJI_CASE.npcs.flatMap((n) => ['calm', 'guarded', 'sweating', 'broken'].map((m) => `${n.portraitKey}_${m}`)),
    ]);
    expect(artKeys.size).toBe(32);
    for (const key of artKeys) {
      expect(key).toMatch(/^wpj_/);
      const fileUrl = new URL(`../public/art/${key}.jpg`, import.meta.url);
      expect(fsMod.existsSync(fileUrl), `missing art file: ${key}.jpg`).toBe(true);
      expect(fsMod.statSync(fileUrl).size, `art file too small: ${key}.jpg`).toBeGreaterThan(8000);
    }

    const bgmUrl = new URL('../public/audio/bgm/bgm_wupenji.mp3', import.meta.url);
    expect(fsMod.existsSync(bgmUrl), 'missing bgm_wupenji.mp3').toBe(true);
    expect(fsMod.statSync(bgmUrl).size).toBeGreaterThan(100_000);

    // 满编 50/50 条 3.1 Flash TTS 语音须与物理 MP3 一一对应（每条 > 5KB），杜绝假路径
    for (const s of WUPENJI_CASE.slips.filter((x) => !x.locked)) {
      const url = voiceEngine.resolveStaticUrl({ npcId: s.npcId, text: s.originalText });
      expect(url, `missing wupenji slip voice: ${s.id}`).toMatch(/^\/audio\/voice\/wpj_.*\.mp3$/);
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `missing wupenji mp3: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `wupenji mp3 too small: ${url}`).toBeGreaterThan(5000);
    }
    const openingUrl = voiceEngine.resolveStaticUrl({
      npcId: 'narrator',
      text: 'x',
      cutsceneKey: `${WUPENJI_CASE.id}:opening:0`,
    });
    expect(openingUrl).toBe('/audio/voice/wpj_nar_open_0.mp3');
    const endingUrl = voiceEngine.resolveStaticUrl({
      npcId: 'narrator',
      text: 'x',
      cutsceneKey: `${WUPENJI_CASE.id}:ending:truth`,
    });
    expect(endingUrl).toBe('/audio/voice/wpj_nar_end_truth.mp3');
    const wpjMappedUrls = new Set(
      [...Object.values(STATIC_VOICE_MAP), ...Object.values(STATIC_CUTSCENE_VOICE_MAP)].filter(
        (u) => u.includes('/wpj_') || u.includes('wupenji')
      )
    );
    expect(wpjMappedUrls.size).toBeGreaterThanOrEqual(50);
    for (const url of wpjMappedUrls) {
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `phantom wpj voice url: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `wpj voice file too small: ${url}`).toBeGreaterThan(5000);
    }
  });

  it('四大门类一二阶配额 ≤2、稗官公案按阶梯与朝代纪年排序校验，以及新 4 阶 TTS 优先队列校验', () => {
    for (const cat of CASE_CATEGORIES) {
      const list = CATALOG_BY_CATEGORY[cat.id];
      expect(list.filter((c) => c.difficultyTier === 1).length).toBeLessThanOrEqual(MAX_TIER1_PER_CATEGORY);
      expect(list.filter((c) => c.difficultyTier === 2).length).toBeLessThanOrEqual(MAX_TIER2_PER_CATEGORY);
    }

    const baiguan = CATALOG_BY_CATEGORY.baiguan;
    const idxPanyu = baiguan.findIndex((c) => c.id === 'panyu');
    const idxWupenji = baiguan.findIndex((c) => c.id === 'wupenji');
    expect(idxWupenji).toBeGreaterThan(idxPanyu); // 新 4 阶排在 3 阶番禺石室七尸案之后
    expect(ALL_CASE_CATALOG.some((c) => c.id === 'wupenji')).toBe(true);

    // TTS 锁定模型与 50 条定编作业（3 证人声线互异且区别于 Algenib 旁白）
    expect(LOCKED_MODEL).toBe('gemini-3.1-flash-tts-preview');
    const wpjVoices = WUPENJI_CASE.npcs.map((n) => ROLE_ACTING[n.id]?.voice);
    expect(new Set(wpjVoices).size).toBe(3);
    for (const v of wpjVoices) {
      expect(v).toBeTruthy();
      expect(v).not.toBe(ROLE_ACTING.narrator.voice);
    }
    const wpjJobs = buildJobsForCase(WUPENJI_CASE, STATIC_VOICE_MAP, STATIC_CUTSCENE_VOICE_MAP);
    expect(wpjJobs).toHaveLength(50);

    // TTS 优先队列：wupenji 自动排入新 4 阶队列（位于全部 3 阶卷宗之后、甘露之变之后）
    const ordered = orderCasesForTtsQueue(Object.values(PLAYABLE_CASES));
    const idxPyQueue = ordered.findIndex((c) => c.id === 'panyu');
    const idxGanluQueue = ordered.findIndex((c) => c.id === 'ganlu-zhibian');
    const idxWpjQueue = ordered.findIndex((c) => c.id === 'wupenji');
    expect(idxWpjQueue).toBeGreaterThan(idxPyQueue);
    expect(idxWpjQueue).toBeGreaterThan(idxGanluQueue);
  });
});
