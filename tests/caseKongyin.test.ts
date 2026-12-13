import { describe, it, expect } from 'vitest';
import { ALL_CASE_CATALOG, CATALOG_BY_CATEGORY, KONGYIN_CASE, PLAYABLE_CASES } from '../src/cases';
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
import { CASE_CATEGORIES, MAX_TIER1_PER_CATEGORY, MAX_TIER2_PER_CATEGORY } from '../src/engine/progression';
import { assembleChronicle, resolveChronicleMaterial } from '../src/engine/chronicle';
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

const startKy = (): GameState => ({ ...createInitialGameState(KONGYIN_CASE), phase: 'playing' });
const clash = (s: GameState, a: string, b: string): GameState => applyClash(s, a, b, buildLocalProposal(s, a, b));

describe('朝堂大狱（新 4 阶）：明 · 《洪武空印案》全量黄金标准、双同卡连锁与 TTS 队列校验', () => {
  it('元数据、洪武十五年暮春阴雨气候、权威典籍（≥4 部）、反出戏词与全 9 规则无死局校验全部通过', () => {
    expect(KONGYIN_CASE.id).toBe('kongyin');
    expect(KONGYIN_CASE.title).toBe('洪武空印案');
    expect(KONGYIN_CASE.category).toBe('chaotang');
    expect(KONGYIN_CASE.difficultyTier).toBe(4);
    expect(KONGYIN_CASE.eraYear).toBe(1382);
    expect(KONGYIN_CASE.weatherTheme).toBe('rain');
    expect(KONGYIN_CASE.bgmTheme).toBe('kongyin-rain');
    expect(KONGYIN_CASE.candles).toBe(10);

    // 权威典籍 >= 4 部（明史·刑法志、明史·郑士利传、明太祖实录、叶伯巨郑士利传、草木子）
    expect(KONGYIN_CASE.historicalRecords.length).toBeGreaterThanOrEqual(4);
    const titles = KONGYIN_CASE.historicalRecords.map((r) => r.bookTitle).join(' ');
    expect(titles).toContain('明史·刑法志');
    expect(titles).toContain('明史·郑士利传');
    expect(titles).toContain('明太祖实录');
    expect(titles).toContain('叶伯巨郑士利传');
    expect(titles).toContain('草木子');

    // 三人防线、锁档密证、物证 0 孤儿、孤儿证词卡 <= 2
    expect(KONGYIN_CASE.npcs.length).toBe(3);
    expect(KONGYIN_CASE.relatedFigures?.length).toBe(4);
    expect(KONGYIN_CASE.slips.length).toBe(12);
    expect(KONGYIN_CASE.evidences.length).toBe(3);
    expect(KONGYIN_CASE.contradictions.length).toBe(9);
    expect(KONGYIN_CASE.facts.length).toBe(4);

    for (const npc of KONGYIN_CASE.npcs) {
      expect(npc.confessFacts.length).toBe(1);
      expect(npc.secretUnlockFacts ?? []).toEqual([]);
      expect(npc.secretMotive.length).toBeGreaterThan(15);
    }

    const secretSlips = KONGYIN_CASE.slips.filter((s) => s.locked);
    expect(secretSlips.length).toBe(1);
    expect(secretSlips[0].id).toBe('ky_slip_z4_secret');
    expect(KONGYIN_CASE.contradictions.some((r) => r.pair.includes(secretSlips[0].id))).toBe(true);

    // 物证 0 孤儿 & 孤儿证词卡 <= 2
    const usedIds = new Set(KONGYIN_CASE.contradictions.flatMap((r) => r.pair));
    for (const ev of KONGYIN_CASE.evidences) {
      expect(usedIds.has(ev.id), `evidence ${ev.id} is orphan`).toBe(true);
    }
    const orphanSlips = KONGYIN_CASE.slips.filter((s) => !usedIds.has(s.id));
    expect(orphanSlips.length).toBeLessThanOrEqual(2);

    // 全卷文案严禁出戏词
    const fullText = JSON.stringify(KONGYIN_CASE);
    expect(fullText).not.toMatch(/AI|模型|系统|玩家|两段式|防卡关|假口供|假改口|作弊|强行圆谎/);

    // 案头自拟防撞案校验
    expect(checkDuplicateCasePrompt('明洪武十五年洪武空印案户部核册').ok).toBe(false);
    expect(checkDuplicateCasePrompt('郑士利上书为兄辩冤空印文书').ok).toBe(false);

    // 古籍定稿明代棉连簿适配校验
    expect(resolveChronicleMaterial(KONGYIN_CASE)).toBe('ming');
    const endedSample = resolveVerdict(startKy(), {
      ky_f1: 'ky_f1_truth',
      ky_f2: 'ky_f2_truth',
      ky_f3: 'ky_f3_truth',
      ky_f4: 'ky_f4_truth',
    });
    const chronicle = assembleChronicle(endedSample);
    expect(chronicle.isCurated).toBe(true);
    expect(chronicle.material.id).toBe('ming');
    expect(chronicle.redGloss).toBe('诏狱存案');

    // 全 9 规则无死局图校验（且包含 2 组同卡改口连锁）
    const pool = buildAssetPoolFromCases(Object.values(PLAYABLE_CASES));
    const res = validateCaseGraph(KONGYIN_CASE, { assetPool: pool });
    expect(res.valid, `validateCaseGraph errors: ${res.errors.join('; ')}`).toBe(true);
    expect(res.metrics.reachableRuleIds).toHaveLength(9);
    expect(res.metrics.sameCardCascades.length).toBe(2);
    expect(res.metrics.sameCardCascades).toContainEqual({
      preRuleId: 'ky-xu-box',
      revisedSlipId: 'ky_slip_x1',
      cascadeRuleId: 'ky-xu-x1-z2',
    });
    expect(res.metrics.sameCardCascades).toContainEqual({
      preRuleId: 'ky-wang-ledger',
      revisedSlipId: 'ky_slip_w2',
      cascadeRuleId: 'ky-wang-w2-box',
    });
    expect(res.metrics.minStepsToAllTruths).not.toBeNull();
    expect(res.metrics.minStepsToAllTruths!).toBeLessThanOrEqual(6);
  });

  it('新 4 阶核心：双「同卡改口后才产生新破绽」连锁（徐贞 ky_slip_x1 与王德 ky_slip_w2 均 v1→v2→v3）严谨运行', () => {
    // 连锁 A：未击穿 ky-xu-box 前，点选 [ky_slip_x1, ky_slip_z2] 正反序均走常规问偏 miss（扣 1 烛）
    const s0 = startKy();
    expect(findRule(s0, 'ky_slip_x1', 'ky_slip_z2')).toBeUndefined();
    expect(previewClash(s0, 'ky_slip_x1', 'ky_slip_z2').outcome).toBe('miss');
    expect(previewClash(s0, 'ky_slip_z2', 'ky_slip_x1').outcome).toBe('miss');
    const missA = clash(s0, 'ky_slip_x1', 'ky_slip_z2');
    expect(missA.cutscene?.outcome).toBe('miss');
    expect(missA.candles).toBe(9);

    // 击穿 ky-xu-box -> ky_slip_x1 翻版 v2 辩称“一次过关未曾被驳” -> 同卡反杀 [ky_slip_x1, ky_slip_z2] 升至 v3
    let sA = clash(s0, 'ky_slip_x1', 'ky_ev_box');
    expect(sA.cutscene?.outcome).toBe('hit');
    const x1v2 = sA.slips.find((x) => x.id === 'ky_slip_x1')!;
    expect(x1v2.version).toBe(2);
    expect(x1v2.currentText).toContain('一次过关');

    expect(findRule(sA, 'ky_slip_x1', 'ky_slip_z2')?.id).toBe('ky-xu-x1-z2');
    sA = clash(sA, 'ky_slip_x1', 'ky_slip_z2');
    expect(sA.cutscene?.outcome).toBe('hit');
    expect(sA.cutscene?.ruleId).toBe('ky-xu-x1-z2');
    const x1v3 = sA.slips.find((x) => x.id === 'ky_slip_x1')!;
    expect(x1v3.version).toBe(3);
    expect(x1v3.currentText).toContain('二十两茶敬');
    expect(sA.npcs.find((n) => n.id === 'ky_zhengshili')!.secretUnlocked).toBe(true);

    // 连锁 B：未击穿 ky-wang-ledger 前，点选 [ky_slip_w2, ky_ev_box] 走常规 miss；仅 bluff 时亦绝不解锁
    expect(previewClash(s0, 'ky_slip_w2', 'ky_ev_box').outcome).toBe('miss');
    expect(previewClash(s0, 'ky_ev_box', 'ky_slip_w2').outcome).toBe('miss');
    const afterBluffB = clash(s0, 'ky_slip_w2', 'ky_ev_ledger');
    expect(afterBluffB.cutscene?.outcome).toBe('bluff');
    expect(afterBluffB.bluffedRuleIds).toContain('ky-wang-ledger');
    expect(afterBluffB.usedRuleIds).not.toContain('ky-wang-ledger');
    expect(previewClash(afterBluffB, 'ky_slip_w2', 'ky_ev_box').outcome).toBe('miss');

    // 先由徐贞反咬压低王德口风，再真击穿 ky-wang-ledger（w2 翻版 v2 辩称五日够快马回处州），随即同卡反杀 ky-wang-w2-box（v2 -> v3）并解锁替罪羊选项
    let sB = startKy();
    sB = clash(sB, 'ky_slip_x1', 'ky_ev_box'); // 反咬王德 guard 60->30
    sB = clash(sB, 'ky_slip_w2', 'ky_ev_ledger'); // 真击穿 R1 -> ky_slip_w2 翻版 v2
    expect(sB.cutscene?.outcome).toBe('hit');
    const w2v2 = sB.slips.find((x) => x.id === 'ky_slip_w2')!;
    expect(w2v2.version).toBe(2);
    expect(w2v2.currentText).toContain('五日限期本就足够');

    expect(findRule(sB, 'ky_slip_w2', 'ky_ev_box')?.id).toBe('ky-wang-w2-box');
    sB = clash(sB, 'ky_slip_w2', 'ky_ev_box');
    expect(sB.cutscene?.outcome).toBe('hit');
    expect(sB.cutscene?.ruleId).toBe('ky-wang-w2-box');
    const w2v3 = sB.slips.find((x) => x.id === 'ky_slip_w2')!;
    expect(w2v3.version).toBe(3);
    expect(w2v3.currentText).toContain('中饱私囊');
    expect(sB.unlockedVersionIds).toContain('ky_f2_scapegoat');
  });

  it('新 4 阶路线 B 假改口（王德 2 + 郑士利 1）：开局触发 bluff 与 bluff_hold，单局连踩全部 3 处假改口仍余 ≥3 烛拿 4/4 并可达 9/9 甲上', () => {
    const bluffRules = KONGYIN_CASE.contradictions.filter((r) => Boolean(r.bluff));
    expect(bluffRules.map((r) => `${r.speakerNpcId}:${r.id}`)).toEqual([
      'ky_wangde:ky-wang-ledger',
      'ky_wangde:ky-wang-memorial',
      'ky_zhengshili:ky-zheng-memorial',
    ]);
    // 预留后续 3.1 Flash TTS 1 音 2 用对齐检查
    for (const r of bluffRules) {
      expect(extractSpokenText(r.bluff!.newText).slice(0, 220)).toBe(
        extractSpokenText(r.bluff!.fallbackDialogue).slice(0, 220)
      );
    }

    // 1) 开局直攻王德 -> 触发 bluff，原地重复触发 bluff_hold 防刷分
    let checkHold = startKy();
    expect(previewClash(checkHold, 'ky_slip_w2', 'ky_ev_ledger').outcome).toBe('bluff');
    checkHold = clash(checkHold, 'ky_slip_w2', 'ky_ev_ledger');
    expect(checkHold.cutscene?.outcome).toBe('bluff');
    expect(checkHold.cutscene?.bluffHint).toBeUndefined();
    expect(checkHold.cutscene?.newFacts).toHaveLength(0);
    expect(checkHold.npcs.find((n) => n.id === 'ky_zhengshili')!.secretUnlocked).toBe(false);
    expect(previewClash(checkHold, 'ky_slip_w2', 'ky_ev_ledger').outcome).toBe('bluff_hold');
    checkHold = clash(checkHold, 'ky_slip_w2', 'ky_ev_ledger');
    expect(checkHold.cutscene?.outcome).toBe('bluff_hold');
    expect(checkHold.npcs.find((n) => n.id === 'ky_wangde')!.crack).toBe(35);

    // 2) 单局连踩全部 3 处假改口 -> 0 烛免费击穿 -> 4/4 真相余 5 烛（>=3），继清全 9/9 仍余 1 烛
    let s = startKy();
    s = clash(s, 'ky_slip_z1', 'ky_ev_memorial'); // bluff #1 (郑士利 guard 60->50, crack 15->30)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'ky_slip_w2', 'ky_ev_ledger'); // bluff #2 (王德 guard 60->50, crack 20->35)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'ky_slip_w4', 'ky_ev_memorial'); // bluff #3 (王德 guard 50->40<=45, crack 35->50>=45，破门槛)
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.bluffedRuleIds).toEqual(['ky-zheng-memorial', 'ky-wang-ledger', 'ky-wang-memorial']);
    expect(s.candles).toBe(7);

    // 0 烛免费击穿王德 w2 -> 反咬砸穿郑士利口风 50->20 解锁《洪武户部磨勘旧例与常例秘录》
    const ruleW2 = KONGYIN_CASE.contradictions.find((r) => r.id === 'ky-wang-ledger')!;
    expect(isBluffBlocked(ruleW2, s.npcs.find((n) => n.id === 'ky_wangde')!, 4)).toBe(false);
    s = clash(s, 'ky_slip_w2', 'ky_ev_ledger');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.npcs.find((n) => n.id === 'ky_zhengshili')!.secretUnlocked).toBe(true);
    expect(factStatus(s, 'ky_f3')).toBe('open'); // 密档不白送 ky_f3

    // 0 烛免费击穿王德 w4 & 郑士利 z1
    s = clash(s, 'ky_slip_w4', 'ky_ev_memorial');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    s = clash(s, 'ky_slip_z1', 'ky_ev_memorial');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(factStatus(s, 'ky_f3')).toBe('proven');

    // 审郑士利密档 & 徐贞 x1 -> 4/4 真相齐备，余 5 烛（>= 3）
    s = clash(s, 'ky_slip_z3', 'ky_slip_z4_secret');
    expect(factStatus(s, 'ky_f4')).toBe('proven');
    s = clash(s, 'ky_slip_x1', 'ky_ev_box');
    expect(factStatus(s, 'ky_f2')).toBe('proven');
    expect(s.candles).toBe(5);

    // 继清余下 4 条规则（含双同卡二次改口连锁）至 9/9 全勘破，仍余 1 烛！
    s = clash(s, 'ky_slip_x1', 'ky_slip_z2');
    s = clash(s, 'ky_slip_w2', 'ky_ev_box');
    s = clash(s, 'ky_slip_w3', 'ky_slip_x4');
    s = clash(s, 'ky_slip_w1', 'ky_slip_z4_secret');
    expect(s.candles).toBe(1);
    expect(s.usedRuleIds).toHaveLength(9);

    const fullTruth = resolveVerdict(s, {
      ky_f1: 'ky_f1_truth',
      ky_f2: 'ky_f2_truth',
      ky_f3: 'ky_f3_truth',
      ky_f4: 'ky_f4_truth',
    });
    expect(fullTruth.ending?.id).toBe('truth');
    expect(fullTruth.ending?.rulesCleared).toBe(9);
    expect(fullTruth.ending?.grade).toBe('甲上 · 纤毫毕现');
    const share = buildShareText(fullTruth);
    expect(share).toContain('《洪武空印案》');
    expect(share).toContain('🔎 疑窦勘破：9/9（100%）');
  });

  it('三人防线独立铁律：跳过徐贞、王德或郑士利任意一人，均无法拿齐 4/4 真相', () => {
    // 场景 A：跳过徐贞 -> ky_f2 永远无法查实（仅有替罪羊说法）
    let skipXu = startKy();
    skipXu = clash(skipXu, 'ky_slip_w2', 'ky_ev_ledger'); // bluff
    skipXu = clash(skipXu, 'ky_slip_w4', 'ky_ev_memorial'); // bluff -> 破王德门槛
    skipXu = clash(skipXu, 'ky_slip_w2', 'ky_ev_ledger'); // hit -> 解锁郑士利密档
    skipXu = clash(skipXu, 'ky_slip_w2', 'ky_ev_box'); // hit -> 同卡连锁，解 ky_f2_scapegoat
    skipXu = clash(skipXu, 'ky_slip_w3', 'ky_slip_x4'); // hit
    skipXu = clash(skipXu, 'ky_slip_z1', 'ky_ev_memorial'); // hit -> 郑士利直接击穿
    skipXu = clash(skipXu, 'ky_slip_z3', 'ky_slip_z4_secret'); // hit -> 郑士利招供
    skipXu = clash(skipXu, 'ky_slip_w1', 'ky_slip_z4_secret'); // hit -> 王德招供
    expect(skipXu.npcs.find((n) => n.id === 'ky_wangde')!.confessed).toBe(true);
    expect(skipXu.npcs.find((n) => n.id === 'ky_zhengshili')!.confessed).toBe(true);
    expect(skipXu.npcs.find((n) => n.id === 'ky_xuzhen')!.confessed).toBe(false);
    expect(factStatus(skipXu, 'ky_f2')).not.toBe('proven');
    expect(skipXu.unlockedVersionIds).not.toContain('ky_f2_truth');

    // 场景 B：跳过郑士利 -> ky_f3 永远无法查实（即便密档已解锁且徐贞/王德均招供）
    let skipZheng = startKy();
    skipZheng = clash(skipZheng, 'ky_slip_x1', 'ky_ev_box'); // 反咬王德
    skipZheng = clash(skipZheng, 'ky_slip_x1', 'ky_slip_z2'); // 徐贞招供 + 反咬郑士利解锁密档
    skipZheng = clash(skipZheng, 'ky_slip_w2', 'ky_ev_ledger'); // 王德直接 hit
    skipZheng = clash(skipZheng, 'ky_slip_w2', 'ky_ev_box'); // 同卡连锁 hit
    skipZheng = clash(skipZheng, 'ky_slip_w1', 'ky_slip_z4_secret'); // 王德招供
    expect(skipZheng.npcs.find((n) => n.id === 'ky_xuzhen')!.confessed).toBe(true);
    expect(skipZheng.npcs.find((n) => n.id === 'ky_wangde')!.confessed).toBe(true);
    expect(skipZheng.npcs.find((n) => n.id === 'ky_zhengshili')!.secretUnlocked).toBe(true);
    expect(skipZheng.npcs.find((n) => n.id === 'ky_zhengshili')!.confessed).toBe(false);
    expect(factStatus(skipZheng, 'ky_f3')).toBe('open');

    // 场景 C：跳过王德 -> ky_f1 永远无法查实
    let skipWang = startKy();
    skipWang = clash(skipWang, 'ky_slip_x1', 'ky_ev_box');
    skipWang = clash(skipWang, 'ky_slip_x1', 'ky_slip_z2'); // 徐贞招供 + 解锁郑士利密档
    skipWang = clash(skipWang, 'ky_slip_z1', 'ky_ev_memorial'); // 郑士利直接 hit
    skipWang = clash(skipWang, 'ky_slip_z3', 'ky_slip_z4_secret'); // 郑士利招供
    expect(skipWang.npcs.find((n) => n.id === 'ky_xuzhen')!.confessed).toBe(true);
    expect(skipWang.npcs.find((n) => n.id === 'ky_zhengshili')!.confessed).toBe(true);
    expect(skipWang.npcs.find((n) => n.id === 'ky_wangde')!.confessed).toBe(false);
    expect(factStatus(skipWang, 'ky_f1')).toBe('open');
  });

  it('五种结局（truth / scapegoat / curved / sealed / partial）100% 真实对局可达，0 查证全官方判 sealed', () => {
    const zeroOfficial = resolveVerdict(startKy(), {
      ky_f1: 'ky_f1_official',
      ky_f2: 'ky_f2_official',
      ky_f3: 'ky_f3_official',
      ky_f4: 'ky_f4_official',
    });
    expect(zeroOfficial.ending?.id).toBe('sealed');

    let s = startKy();
    s = clash(s, 'ky_slip_x1', 'ky_ev_box'); // ky_f2_truth + 压低王德口风
    s = clash(s, 'ky_slip_w2', 'ky_ev_ledger'); // ky_f1_truth + 解锁郑士利密档
    s = clash(s, 'ky_slip_w2', 'ky_ev_box'); // 同卡连锁 -> ky_f2_scapegoat
    s = clash(s, 'ky_slip_z1', 'ky_ev_memorial'); // ky_f3_truth
    s = clash(s, 'ky_slip_z3', 'ky_slip_z4_secret'); // ky_f4_truth

    expect(
      resolveVerdict(s, {
        ky_f1: 'ky_f1_truth',
        ky_f2: 'ky_f2_truth',
        ky_f3: 'ky_f3_truth',
        ky_f4: 'ky_f4_truth',
      }).ending?.id
    ).toBe('truth');

    expect(s.unlockedVersionIds).toContain('ky_f2_scapegoat');
    expect(
      resolveVerdict(s, {
        ky_f1: 'ky_f1_truth',
        ky_f2: 'ky_f2_scapegoat',
        ky_f3: 'ky_f3_truth',
        ky_f4: 'doubt',
      }).ending?.id
    ).toBe('scapegoat');

    expect(
      resolveVerdict(s, {
        ky_f1: 'ky_f1_official',
        ky_f2: 'ky_f2_official',
        ky_f3: 'ky_f3_official',
        ky_f4: 'ky_f4_official',
      }).ending?.id
    ).toBe('curved');

    expect(
      resolveVerdict(s, {
        ky_f1: 'ky_f1_truth',
        ky_f2: 'ky_f2_truth',
        ky_f3: 'doubt',
        ky_f4: 'doubt',
      }).ending?.id
    ).toBe('partial');
  });

  it('32 张 ky_ 美术图、专属 BGM 与满编 50/50 3.1 Flash TTS 物理 MP3 齐备（每条 > 5KB、零假路径）', async () => {
    const fsModuleName = 'node:fs';
    const fsMod = (await import(/* @vite-ignore */ fsModuleName)) as {
      existsSync: (p: URL) => boolean;
      statSync: (p: URL) => { size: number };
    };
    const artKeys = new Set<string>([
      KONGYIN_CASE.backdropKey || 'ky_cover',
      ...KONGYIN_CASE.openingShots.map((x) => x.artKey),
      ...KONGYIN_CASE.timeSlots.map((x) => x.artKey),
      ...KONGYIN_CASE.evidences.map((x) => x.artKey),
      ...(KONGYIN_CASE.relatedFigures || []).map((x) => x.portraitKey),
      ...Object.values(KONGYIN_CASE.endings).map((x) => x.artKey),
      ...KONGYIN_CASE.npcs.flatMap((n) => ['calm', 'guarded', 'sweating', 'broken'].map((m) => `${n.portraitKey}_${m}`)),
    ]);
    expect(artKeys.size).toBe(32);
    for (const key of artKeys) {
      expect(key).toMatch(/^ky_/);
      const fileUrl = new URL(`../public/art/${key}.jpg`, import.meta.url);
      expect(fsMod.existsSync(fileUrl), `missing art file: ${key}.jpg`).toBe(true);
      expect(fsMod.statSync(fileUrl).size, `art file too small: ${key}.jpg`).toBeGreaterThan(8000);
    }

    const bgmUrl = new URL('../public/audio/bgm/bgm_kongyin.mp3', import.meta.url);
    expect(fsMod.existsSync(bgmUrl), 'missing bgm_kongyin.mp3').toBe(true);
    expect(fsMod.statSync(bgmUrl).size).toBeGreaterThan(100_000);

    // 满编 50/50 条 3.1 Flash TTS 语音须与物理 MP3 一一对应（每条 > 5KB），杜绝假路径
    for (const s of KONGYIN_CASE.slips.filter((x) => !x.locked)) {
      const url = voiceEngine.resolveStaticUrl({ npcId: s.npcId, text: s.originalText });
      expect(url, `missing kongyin slip voice: ${s.id}`).toMatch(/^\/audio\/voice\/ky_.*\.mp3$/);
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `missing kongyin mp3: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `kongyin mp3 too small: ${url}`).toBeGreaterThan(5000);
    }
    const openingUrl = voiceEngine.resolveStaticUrl({
      npcId: 'narrator',
      text: 'x',
      cutsceneKey: `${KONGYIN_CASE.id}:opening:0`,
    });
    expect(openingUrl).toBe('/audio/voice/ky_nar_open_0.mp3');
    const endingUrl = voiceEngine.resolveStaticUrl({
      npcId: 'narrator',
      text: 'x',
      cutsceneKey: `${KONGYIN_CASE.id}:ending:truth`,
    });
    expect(endingUrl).toBe('/audio/voice/ky_nar_end_truth.mp3');
    const kyMappedUrls = new Set(
      [...Object.values(STATIC_VOICE_MAP), ...Object.values(STATIC_CUTSCENE_VOICE_MAP)].filter(
        (u) => u.includes('/ky_') || u.includes('kongyin')
      )
    );
    expect(kyMappedUrls.size).toBeGreaterThanOrEqual(50);
    for (const url of kyMappedUrls) {
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `phantom ky voice url: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `ky voice file too small: ${url}`).toBeGreaterThan(5000);
    }
  });

  it('四大门类一二阶配额 ≤2、朝堂大狱按阶梯与朝代纪年排序校验，以及新 4 阶 TTS 优先队列校验', () => {
    for (const cat of CASE_CATEGORIES) {
      const list = CATALOG_BY_CATEGORY[cat.id];
      expect(list.filter((c) => c.difficultyTier === 1).length).toBeLessThanOrEqual(MAX_TIER1_PER_CATEGORY);
      expect(list.filter((c) => c.difficultyTier === 2).length).toBeLessThanOrEqual(MAX_TIER2_PER_CATEGORY);
    }

    const chaotang = CATALOG_BY_CATEGORY.chaotang;
    const idxLianghuai = chaotang.findIndex((c) => c.id === 'lianghuai-salt');
    const idxKongyin = chaotang.findIndex((c) => c.id === 'kongyin');
    expect(idxKongyin).toBeGreaterThan(idxLianghuai); // 4 阶排在 3 阶之后
    expect(ALL_CASE_CATALOG.some((c) => c.id === 'kongyin')).toBe(true);

    // TTS 锁定模型与 50 条定编作业（3 证人声线互异且区别于 Algenib 旁白）
    expect(LOCKED_MODEL).toBe('gemini-3.1-flash-tts-preview');
    const kyVoices = KONGYIN_CASE.npcs.map((n) => ROLE_ACTING[n.id]?.voice);
    expect(new Set(kyVoices).size).toBe(3);
    for (const v of kyVoices) {
      expect(v).toBeTruthy();
      expect(v).not.toBe(ROLE_ACTING.narrator.voice);
    }
    const kyJobs = buildJobsForCase(KONGYIN_CASE, STATIC_VOICE_MAP, STATIC_CUTSCENE_VOICE_MAP);
    expect(kyJobs).toHaveLength(50);

    // TTS 优先队列：kongyin 自动排入新 4 阶队列（位于全部 3 阶卷宗之后、且在甘露之变之后）
    const ordered = orderCasesForTtsQueue(Object.values(PLAYABLE_CASES));
    const idxYingtaiQueue = ordered.findIndex((c) => c.id === 'yingtai');
    const idxGanluQueue = ordered.findIndex((c) => c.id === 'ganlu-zhibian');
    const idxKongyinQueue = ordered.findIndex((c) => c.id === 'kongyin');
    expect(idxKongyinQueue).toBeGreaterThan(idxYingtaiQueue);
    expect(idxKongyinQueue).toBeGreaterThan(idxGanluQueue);
  });
});
