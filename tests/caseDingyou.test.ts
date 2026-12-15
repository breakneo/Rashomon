import { describe, it, expect } from 'vitest';
import { ALL_CASE_CATALOG, CATALOG_BY_CATEGORY, DINGYOU_CASE, PLAYABLE_CASES } from '../src/cases';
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

const startDy = (): GameState => ({ ...createInitialGameState(DINGYOU_CASE), phase: 'playing' });
const clash = (s: GameState, a: string, b: string): GameState => applyClash(s, a, b, buildLocalProposal(s, a, b));

describe('朝堂大狱（新 5 阶 · 开源封顶压轴）：清 · 《江南丁酉科场案》全量黄金标准、双同卡连锁与 TTS T5 队列校验', () => {
  it('元数据、顺治十四年冬雨雪气候、权威典籍（≥4 部）、反出戏词与全 9 规则无死局校验全部通过', () => {
    expect(DINGYOU_CASE.id).toBe('dingyou');
    expect(DINGYOU_CASE.title).toBe('江南丁酉科场案');
    expect(DINGYOU_CASE.category).toBe('chaotang');
    expect(DINGYOU_CASE.difficultyTier).toBe(5);
    expect(DINGYOU_CASE.eraYear).toBe(1657);
    expect(DINGYOU_CASE.weatherTheme).toBe('sleet');
    expect(DINGYOU_CASE.bgmTheme).toBe('dingyou-sleet');
    expect(DINGYOU_CASE.candles).toBe(10);

    // 权威典籍 >= 4 部（清世祖实录、清史稿·选举三、清史稿·任克溥传、清稗类抄、刑部题本与万金传奇）
    expect(DINGYOU_CASE.historicalRecords.length).toBeGreaterThanOrEqual(4);
    const titles = DINGYOU_CASE.historicalRecords.map((r) => r.bookTitle).join(' ');
    expect(titles).toContain('清世祖实录');
    expect(titles).toContain('清史稿·选举三');
    expect(titles).toContain('清史稿·任克溥传');
    expect(titles).toContain('清稗类抄');
    expect(titles).toContain('万金传奇');

    // 三人防线、锁档密证、物证 0 孤儿、孤儿证词卡 <= 2
    expect(DINGYOU_CASE.npcs.length).toBe(3);
    expect(DINGYOU_CASE.relatedFigures?.length).toBe(4);
    expect(DINGYOU_CASE.slips.length).toBe(12);
    expect(DINGYOU_CASE.evidences.length).toBe(3);
    expect(DINGYOU_CASE.contradictions.length).toBe(9);
    expect(DINGYOU_CASE.facts.length).toBe(4);

    for (const npc of DINGYOU_CASE.npcs) {
      expect(npc.confessFacts.length).toBe(1);
      expect(npc.secretUnlockFacts ?? []).toEqual([]);
      expect(npc.secretMotive.length).toBeGreaterThan(15);
    }

    const secretSlips = DINGYOU_CASE.slips.filter((s) => s.locked);
    expect(secretSlips.length).toBe(1);
    expect(secretSlips[0].id).toBe('dyk_slip_y4_secret');
    expect(DINGYOU_CASE.contradictions.some((r) => r.pair.includes(secretSlips[0].id))).toBe(true);

    // 物证 0 孤儿 & 孤儿证词卡 <= 2
    const usedIds = new Set(DINGYOU_CASE.contradictions.flatMap((r) => r.pair));
    for (const ev of DINGYOU_CASE.evidences) {
      expect(usedIds.has(ev.id), `evidence ${ev.id} is orphan`).toBe(true);
    }
    const orphanSlips = DINGYOU_CASE.slips.filter((s) => !usedIds.has(s.id));
    expect(orphanSlips.length).toBeLessThanOrEqual(2);

    // 全卷文案严禁出戏词
    const fullText = JSON.stringify(DINGYOU_CASE);
    expect(fullText).not.toMatch(/AI|模型|系统|玩家|两段式|防卡关|假口供|假改口|作弊|强行圆谎/);

    // 真机 QA 4 项品控硬红线守卫：
    // 1) 开场主标题 mission <= 24 字，证人 shortDesc 简洁且不含穿衣生图词
    expect(DINGYOU_CASE.mission.length).toBeLessThanOrEqual(24);
    for (const npc of DINGYOU_CASE.npcs) {
      expect(npc.shortDesc.length).toBeLessThanOrEqual(42);
      expect(npc.shortDesc).not.toMatch(/身着|穿.*袍|戴.*帽|佩朝珠/);
    }
    // 2) 所有证词/改口/假改口/过场/招供/密档台词严禁自带外层双引号或括号舞台指示
    const spokenFields = [
      ...DINGYOU_CASE.slips.map((s) => s.originalText),
      ...DINGYOU_CASE.npcs.flatMap((n) => [n.confessText, n.secretUnlockText].filter(Boolean) as string[]),
      ...DINGYOU_CASE.contradictions.flatMap((r) =>
        [r.newText, r.fallbackDialogue, r.bluff?.newText, r.bluff?.fallbackDialogue].filter(Boolean) as string[]
      ),
    ];
    for (const txt of spokenFields) {
      expect(txt, `台词不得带外层双引号: ${txt.slice(0, 24)}`).not.toMatch(/^[“”"]|[“”"]$/);
      expect(txt, `台词不得带括号舞台指示: ${txt.slice(0, 24)}`).not.toMatch(/[（(][^）)]*[）)]/);
    }
    // 3) 时间轴列头与证词/改口标签简洁控字，杜绝窄屏超长折行
    for (const ts of DINGYOU_CASE.timeSlots) {
      expect(ts.label.length).toBeLessThanOrEqual(6);
      expect(ts.clock.length).toBeLessThanOrEqual(8);
      expect(ts.caption.length).toBeLessThanOrEqual(6);
    }
    for (const s of DINGYOU_CASE.slips) {
      expect(s.summary.length).toBeLessThanOrEqual(22);
    }
    for (const r of DINGYOU_CASE.contradictions) {
      expect(r.newSummary.length).toBeLessThanOrEqual(26);
      if (r.bluff) expect(r.bluff.newSummary.length).toBeLessThanOrEqual(26);
    }

    // 案头自拟防撞案校验
    expect(checkDuplicateCasePrompt('清顺治十四年江南丁酉科场案').ok).toBe(false);
    expect(checkDuplicateCasePrompt('方犹与方章钺联宗买举科场案').ok).toBe(false);

    // 古籍定稿清代红格奏折适配校验
    expect(resolveChronicleMaterial(DINGYOU_CASE)).toBe('qing');
    const endedSample = resolveVerdict(startDy(), {
      dyk_f1: 'dyk_f1_truth',
      dyk_f2: 'dyk_f2_truth',
      dyk_f3: 'dyk_f3_truth',
      dyk_f4: 'dyk_f4_truth',
    });
    const chronicle = assembleChronicle(endedSample);
    expect(chronicle.isCurated).toBe(true);
    expect(chronicle.material.id).toBe('qing');
    expect(chronicle.redGloss).toBe('着即严鞫');

    // 全 9 规则无死局图校验（且强制包含 >= 2 组同卡改口连锁）
    const pool = buildAssetPoolFromCases(Object.values(PLAYABLE_CASES));
    const res = validateCaseGraph(DINGYOU_CASE, { assetPool: pool });
    expect(res.valid, `validateCaseGraph errors: ${res.errors.join('; ')}`).toBe(true);
    expect(res.metrics.reachableRuleIds).toHaveLength(9);
    expect(res.metrics.sameCardCascades.length).toBeGreaterThanOrEqual(2);
    expect(res.metrics.sameCardCascades).toContainEqual({
      preRuleId: 'dyk-lu-bill',
      revisedSlipId: 'dyk_slip_l1',
      cascadeRuleId: 'dyk-lu-l1-y2',
    });
    expect(res.metrics.sameCardCascades).toContainEqual({
      preRuleId: 'dyk-fang-scroll',
      revisedSlipId: 'dyk_slip_f2',
      cascadeRuleId: 'dyk-fang-f2-seal',
    });
    expect(res.metrics.minStepsToAllTruths).not.toBeNull();
    expect(res.metrics.minStepsToAllTruths!).toBeLessThanOrEqual(6);
  });

  it('新 5 阶巅峰核心：双「同卡改口后才产生新破绽」连锁（陆澄 dyk_slip_l1 与方犹 dyk_slip_f2 均 v1→v2→v3）严谨运行', () => {
    // 连锁 A：未击穿 dyk-lu-bill 前，点选 [dyk_slip_l1, dyk_slip_y2] 正反序均走常规问偏 miss（扣 1 烛）
    const s0 = startDy();
    expect(findRule(s0, 'dyk_slip_l1', 'dyk_slip_y2')).toBeUndefined();
    expect(previewClash(s0, 'dyk_slip_l1', 'dyk_slip_y2').outcome).toBe('miss');
    expect(previewClash(s0, 'dyk_slip_y2', 'dyk_slip_l1').outcome).toBe('miss');
    const missA = clash(s0, 'dyk_slip_l1', 'dyk_slip_y2');
    expect(missA.cutscene?.outcome).toBe('miss');
    expect(missA.candles).toBe(9);

    // 击穿 dyk-lu-bill -> dyk_slip_l1 翻版 v2 辩称“早已回西偏房蒙头大睡” -> 同卡反杀 [dyk_slip_l1, dyk_slip_y2] 升至 v3
    let sA = clash(s0, 'dyk_slip_l1', 'dyk_ev_bill');
    expect(sA.cutscene?.outcome).toBe('hit');
    const l1v2 = sA.slips.find((x) => x.id === 'dyk_slip_l1')!;
    expect(l1v2.version).toBe(2);
    expect(l1v2.currentText).toContain('回西偏房蒙头大睡');

    expect(findRule(sA, 'dyk_slip_l1', 'dyk_slip_y2')?.id).toBe('dyk-lu-l1-y2');
    sA = clash(sA, 'dyk_slip_l1', 'dyk_slip_y2');
    expect(sA.cutscene?.outcome).toBe('hit');
    expect(sA.cutscene?.ruleId).toBe('dyk-lu-l1-y2');
    const l1v3 = sA.slips.find((x) => x.id === 'dyk_slip_l1')!;
    expect(l1v3.version).toBe(3);
    expect(l1v3.currentText).toContain('松柏岁寒');
    expect(sA.npcs.find((n) => n.id === 'dyk_yechuhuai')!.secretUnlocked).toBe(true);

    // 连锁 B：未击穿 dyk-fang-scroll 前，点选 [dyk_slip_f2, dyk_ev_seal] 走常规 miss；仅 bluff 时亦绝不解锁
    expect(previewClash(s0, 'dyk_slip_f2', 'dyk_ev_seal').outcome).toBe('miss');
    expect(previewClash(s0, 'dyk_ev_seal', 'dyk_slip_f2').outcome).toBe('miss');
    const afterBluffB = clash(s0, 'dyk_slip_f2', 'dyk_ev_scroll');
    expect(afterBluffB.cutscene?.outcome).toBe('bluff');
    expect(afterBluffB.bluffedRuleIds).toContain('dyk-fang-scroll');
    expect(afterBluffB.usedRuleIds).not.toContain('dyk-fang-scroll');
    expect(previewClash(afterBluffB, 'dyk_slip_f2', 'dyk_ev_seal').outcome).toBe('miss');

    // 先由陆澄反咬压低方犹口风，再真击穿 dyk-fang-scroll（f2 翻版 v2 赌咒印簿绝无内帘亲批调号红条），随即同卡反杀 dyk-fang-f2-seal（v2 -> v3）并解锁替罪羊选项
    let sB = startDy();
    sB = clash(sB, 'dyk_slip_l1', 'dyk_ev_bill'); // 反咬方犹 guard 60->30
    sB = clash(sB, 'dyk_slip_f2', 'dyk_ev_scroll'); // 真击穿 R1 -> dyk_slip_f2 翻版 v2
    expect(sB.cutscene?.outcome).toBe('hit');
    const f2v2 = sB.slips.find((x) => x.id === 'dyk_slip_f2')!;
    expect(f2v2.version).toBe(2);
    expect(f2v2.currentText).toContain('绝不可能夹存半张本官亲批的调号红条');

    expect(findRule(sB, 'dyk_slip_f2', 'dyk_ev_seal')?.id).toBe('dyk-fang-f2-seal');
    sB = clash(sB, 'dyk_slip_f2', 'dyk_ev_seal');
    expect(sB.cutscene?.outcome).toBe('hit');
    expect(sB.cutscene?.ruleId).toBe('dyk-fang-f2-seal');
    const f2v3 = sB.slips.find((x) => x.id === 'dyk_slip_f2')!;
    expect(f2v3.version).toBe(3);
    expect(f2v3.currentText).toContain('弥封小吏陆澄一人作祟');
    expect(sB.unlockedVersionIds).toContain('dyk_f2_scapegoat');
  });

  it('新 5 阶路线 B 假改口（方犹 2 + 叶楚槐 1）：开局触发 bluff 与 bluff_hold，单局连踩全部 3 处假改口仍余 ≥3 烛拿 4/4 并可达 9/9 甲上', () => {
    const bluffRules = DINGYOU_CASE.contradictions.filter((r) => Boolean(r.bluff));
    expect(bluffRules.map((r) => `${r.speakerNpcId}:${r.id}`)).toEqual([
      'dyk_fangyou:dyk-fang-scroll',
      'dyk_fangyou:dyk-fang-bill',
      'dyk_yechuhuai:dyk-ye-bill',
    ]);
    // 预留后续 3.1 Flash TTS 1 音 2 用对齐检查
    for (const r of bluffRules) {
      expect(extractSpokenText(r.bluff!.newText).slice(0, 220)).toBe(
        extractSpokenText(r.bluff!.fallbackDialogue).slice(0, 220)
      );
    }

    // 1) 开局直攻方犹 -> 触发 bluff，原地重复触发 bluff_hold 防刷分
    let checkHold = startDy();
    expect(previewClash(checkHold, 'dyk_slip_f2', 'dyk_ev_scroll').outcome).toBe('bluff');
    checkHold = clash(checkHold, 'dyk_slip_f2', 'dyk_ev_scroll');
    expect(checkHold.cutscene?.outcome).toBe('bluff');
    expect(checkHold.cutscene?.bluffHint).toBeUndefined();
    expect(checkHold.cutscene?.newFacts).toHaveLength(0);
    expect(checkHold.npcs.find((n) => n.id === 'dyk_yechuhuai')!.secretUnlocked).toBe(false);
    expect(previewClash(checkHold, 'dyk_slip_f2', 'dyk_ev_scroll').outcome).toBe('bluff_hold');
    checkHold = clash(checkHold, 'dyk_slip_f2', 'dyk_ev_scroll');
    expect(checkHold.cutscene?.outcome).toBe('bluff_hold');
    expect(checkHold.npcs.find((n) => n.id === 'dyk_fangyou')!.crack).toBe(35);

    // 2) 单局连踩全部 3 处假改口 -> 0 烛免费击穿 -> 4/4 真相余 5 烛（>=3），继清全 9/9 仍余 1 烛
    let s = startDy();
    s = clash(s, 'dyk_slip_y1', 'dyk_ev_bill'); // bluff #1 (叶楚槐 guard 60->50, crack 15->30)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'dyk_slip_f2', 'dyk_ev_scroll'); // bluff #2 (方犹 guard 60->50, crack 20->35)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'dyk_slip_f1', 'dyk_ev_bill'); // bluff #3 (方犹 guard 50->40<=45, crack 35->50>=45，破门槛)
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.bluffedRuleIds).toEqual(['dyk-ye-bill', 'dyk-fang-scroll', 'dyk-fang-bill']);
    expect(s.candles).toBe(7);

    // 0 烛免费击穿方犹 f2 -> 反咬砸穿叶楚槐口风 50->20 解锁《秦淮关节红号对勘小册》
    const ruleF2 = DINGYOU_CASE.contradictions.find((r) => r.id === 'dyk-fang-scroll')!;
    expect(isBluffBlocked(ruleF2, s.npcs.find((n) => n.id === 'dyk_fangyou')!, 5)).toBe(false);
    s = clash(s, 'dyk_slip_f2', 'dyk_ev_scroll');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.npcs.find((n) => n.id === 'dyk_yechuhuai')!.secretUnlocked).toBe(true);
    expect(factStatus(s, 'dyk_f3')).toBe('open'); // 密档不白送 dyk_f3

    // 0 烛免费击穿方犹 f1 & 叶楚槐 y1
    s = clash(s, 'dyk_slip_f1', 'dyk_ev_bill');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    s = clash(s, 'dyk_slip_y1', 'dyk_ev_bill');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(factStatus(s, 'dyk_f3')).toBe('proven');

    // 审叶楚槐密档 & 陆澄 l1 -> 4/4 真相齐备，余 5 烛（>= 3）
    s = clash(s, 'dyk_slip_y3', 'dyk_slip_y4_secret');
    expect(factStatus(s, 'dyk_f4')).toBe('proven');
    s = clash(s, 'dyk_slip_l1', 'dyk_ev_bill');
    expect(factStatus(s, 'dyk_f2')).toBe('proven');
    expect(s.candles).toBe(5);

    // 继清余下 4 条规则（含双同卡二次改口连锁）至 9/9 全勘破，仍余 1 烛！
    s = clash(s, 'dyk_slip_l1', 'dyk_slip_y2');
    s = clash(s, 'dyk_slip_f2', 'dyk_ev_seal');
    s = clash(s, 'dyk_slip_f3', 'dyk_slip_l4');
    s = clash(s, 'dyk_slip_f4', 'dyk_slip_y4_secret');
    expect(s.candles).toBe(1);
    expect(s.usedRuleIds).toHaveLength(9);

    const fullTruth = resolveVerdict(s, {
      dyk_f1: 'dyk_f1_truth',
      dyk_f2: 'dyk_f2_truth',
      dyk_f3: 'dyk_f3_truth',
      dyk_f4: 'dyk_f4_truth',
    });
    expect(fullTruth.ending?.id).toBe('truth');
    expect(fullTruth.ending?.rulesCleared).toBe(9);
    expect(fullTruth.ending?.grade).toBe('甲上 · 纤毫毕现');
    const share = buildShareText(fullTruth);
    expect(share).toContain('《江南丁酉科场案》');
    expect(share).toContain('🔎 疑窦勘破：9/9（100%）');
  });

  it('三人防线独立铁律：跳过陆澄、方犹或叶楚槐任意一人，均无法拿齐 4/4 真相', () => {
    // 场景 A：跳过陆澄 -> dyk_f2 永远无法查实（仅有替罪羊说法）
    let skipLu = startDy();
    skipLu = clash(skipLu, 'dyk_slip_f2', 'dyk_ev_scroll'); // bluff
    skipLu = clash(skipLu, 'dyk_slip_f1', 'dyk_ev_bill'); // bluff -> 破方犹门槛
    skipLu = clash(skipLu, 'dyk_slip_f2', 'dyk_ev_scroll'); // hit -> 解锁叶楚槐密档
    skipLu = clash(skipLu, 'dyk_slip_f2', 'dyk_ev_seal'); // hit -> 同卡连锁，解 dyk_f2_scapegoat
    skipLu = clash(skipLu, 'dyk_slip_f3', 'dyk_slip_l4'); // hit
    skipLu = clash(skipLu, 'dyk_slip_y1', 'dyk_ev_bill'); // hit -> 叶楚槐直接击穿
    skipLu = clash(skipLu, 'dyk_slip_y3', 'dyk_slip_y4_secret'); // hit -> 叶楚槐招供
    skipLu = clash(skipLu, 'dyk_slip_f4', 'dyk_slip_y4_secret'); // hit -> 方犹招供
    expect(skipLu.npcs.find((n) => n.id === 'dyk_fangyou')!.confessed).toBe(true);
    expect(skipLu.npcs.find((n) => n.id === 'dyk_yechuhuai')!.confessed).toBe(true);
    expect(skipLu.npcs.find((n) => n.id === 'dyk_lucheng')!.confessed).toBe(false);
    expect(factStatus(skipLu, 'dyk_f2')).not.toBe('proven');
    expect(skipLu.unlockedVersionIds).not.toContain('dyk_f2_truth');

    // 场景 B：跳过叶楚槐 -> dyk_f3 永远无法查实（即便密档已解锁且陆澄/方犹均招供）
    let skipYe = startDy();
    skipYe = clash(skipYe, 'dyk_slip_l1', 'dyk_ev_bill'); // 反咬方犹
    skipYe = clash(skipYe, 'dyk_slip_l1', 'dyk_slip_y2'); // 陆澄招供 + 反咬叶楚槐解锁密档
    skipYe = clash(skipYe, 'dyk_slip_f2', 'dyk_ev_scroll'); // 方犹直接 hit
    skipYe = clash(skipYe, 'dyk_slip_f2', 'dyk_ev_seal'); // 同卡连锁 hit
    skipYe = clash(skipYe, 'dyk_slip_f4', 'dyk_slip_y4_secret'); // 方犹招供
    expect(skipYe.npcs.find((n) => n.id === 'dyk_lucheng')!.confessed).toBe(true);
    expect(skipYe.npcs.find((n) => n.id === 'dyk_fangyou')!.confessed).toBe(true);
    expect(skipYe.npcs.find((n) => n.id === 'dyk_yechuhuai')!.secretUnlocked).toBe(true);
    expect(skipYe.npcs.find((n) => n.id === 'dyk_yechuhuai')!.confessed).toBe(false);
    expect(factStatus(skipYe, 'dyk_f3')).toBe('open');

    // 场景 C：跳过方犹 -> dyk_f1 永远无法查实
    let skipFang = startDy();
    skipFang = clash(skipFang, 'dyk_slip_l1', 'dyk_ev_bill');
    skipFang = clash(skipFang, 'dyk_slip_l1', 'dyk_slip_y2'); // 陆澄招供 + 解锁叶楚槐密档
    skipFang = clash(skipFang, 'dyk_slip_y1', 'dyk_ev_bill'); // 叶楚槐直接 hit
    skipFang = clash(skipFang, 'dyk_slip_y3', 'dyk_slip_y4_secret'); // 叶楚槐招供
    expect(skipFang.npcs.find((n) => n.id === 'dyk_lucheng')!.confessed).toBe(true);
    expect(skipFang.npcs.find((n) => n.id === 'dyk_yechuhuai')!.confessed).toBe(true);
    expect(skipFang.npcs.find((n) => n.id === 'dyk_fangyou')!.confessed).toBe(false);
    expect(factStatus(skipFang, 'dyk_f1')).toBe('open');
  });

  it('五种结局（truth / scapegoat / curved / sealed / partial）100% 真实对局可达，0 查证全官方判 sealed', () => {
    const zeroOfficial = resolveVerdict(startDy(), {
      dyk_f1: 'dyk_f1_official',
      dyk_f2: 'dyk_f2_official',
      dyk_f3: 'dyk_f3_official',
      dyk_f4: 'dyk_f4_official',
    });
    expect(zeroOfficial.ending?.id).toBe('sealed');

    let s = startDy();
    s = clash(s, 'dyk_slip_l1', 'dyk_ev_bill'); // dyk_f2_truth + 压低方犹口风
    s = clash(s, 'dyk_slip_f2', 'dyk_ev_scroll'); // dyk_f1_truth + 解锁叶楚槐密档
    s = clash(s, 'dyk_slip_f2', 'dyk_ev_seal'); // 同卡连锁 -> dyk_f2_scapegoat
    s = clash(s, 'dyk_slip_y1', 'dyk_ev_bill'); // dyk_f3_truth
    s = clash(s, 'dyk_slip_y3', 'dyk_slip_y4_secret'); // dyk_f4_truth

    expect(
      resolveVerdict(s, {
        dyk_f1: 'dyk_f1_truth',
        dyk_f2: 'dyk_f2_truth',
        dyk_f3: 'dyk_f3_truth',
        dyk_f4: 'dyk_f4_truth',
      }).ending?.id
    ).toBe('truth');

    expect(s.unlockedVersionIds).toContain('dyk_f2_scapegoat');
    expect(
      resolveVerdict(s, {
        dyk_f1: 'dyk_f1_truth',
        dyk_f2: 'dyk_f2_scapegoat',
        dyk_f3: 'dyk_f3_truth',
        dyk_f4: 'doubt',
      }).ending?.id
    ).toBe('scapegoat');

    expect(
      resolveVerdict(s, {
        dyk_f1: 'dyk_f1_official',
        dyk_f2: 'dyk_f2_official',
        dyk_f3: 'dyk_f3_official',
        dyk_f4: 'dyk_f4_official',
      }).ending?.id
    ).toBe('curved');

    expect(
      resolveVerdict(s, {
        dyk_f1: 'dyk_f1_truth',
        dyk_f2: 'dyk_f2_truth',
        dyk_f3: 'doubt',
        dyk_f4: 'doubt',
      }).ending?.id
    ).toBe('partial');
  });

  it('32 张 dyk_ 美术图、专属 BGM 与满编 50/50 3.1 Flash TTS 物理 MP3 齐备（每条 > 5KB、零假路径）', async () => {
    const fsModuleName = 'node:fs';
    const fsMod = (await import(/* @vite-ignore */ fsModuleName)) as {
      existsSync: (p: URL) => boolean;
      statSync: (p: URL) => { size: number };
    };
    const artKeys = new Set<string>([
      DINGYOU_CASE.backdropKey || 'dyk_cover',
      ...DINGYOU_CASE.openingShots.map((x) => x.artKey),
      ...DINGYOU_CASE.timeSlots.map((x) => x.artKey),
      ...DINGYOU_CASE.evidences.map((x) => x.artKey),
      ...(DINGYOU_CASE.relatedFigures || []).map((x) => x.portraitKey),
      ...Object.values(DINGYOU_CASE.endings).map((x) => x.artKey),
      ...DINGYOU_CASE.npcs.flatMap((n) => ['calm', 'guarded', 'sweating', 'broken'].map((m) => `${n.portraitKey}_${m}`)),
    ]);
    expect(artKeys.size).toBe(32);
    for (const key of artKeys) {
      expect(key).toMatch(/^dyk_/);
      const fileUrl = new URL(`../public/art/${key}.jpg`, import.meta.url);
      expect(fsMod.existsSync(fileUrl), `missing art file: ${key}.jpg`).toBe(true);
      expect(fsMod.statSync(fileUrl).size, `art file too small: ${key}.jpg`).toBeGreaterThan(8000);
    }

    const bgmUrl = new URL('../public/audio/bgm/bgm_dingyou.mp3', import.meta.url);
    expect(fsMod.existsSync(bgmUrl), 'missing bgm_dingyou.mp3').toBe(true);
    expect(fsMod.statSync(bgmUrl).size).toBeGreaterThan(100_000);

    // 满编 50/50 条 3.1 Flash TTS 语音须与物理 MP3 一一对应（每条 > 5KB），杜绝假路径
    for (const s of DINGYOU_CASE.slips.filter((x) => !x.locked)) {
      const url = voiceEngine.resolveStaticUrl({ npcId: s.npcId, text: s.originalText });
      expect(url, `missing dingyou slip voice: ${s.id}`).toMatch(/^\/audio\/voice\/dyk_.*\.mp3$/);
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `missing dingyou mp3: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `dingyou mp3 too small: ${url}`).toBeGreaterThan(5000);
    }
    const openingUrl = voiceEngine.resolveStaticUrl({
      npcId: 'narrator',
      text: 'x',
      cutsceneKey: `${DINGYOU_CASE.id}:opening:0`,
    });
    expect(openingUrl).toBe('/audio/voice/dyk_nar_open_0.mp3');
    const endingUrl = voiceEngine.resolveStaticUrl({
      npcId: 'narrator',
      text: 'x',
      cutsceneKey: `${DINGYOU_CASE.id}:ending:truth`,
    });
    expect(endingUrl).toBe('/audio/voice/dyk_nar_end_truth.mp3');
    const dykMappedUrls = new Set(
      [...Object.values(STATIC_VOICE_MAP), ...Object.values(STATIC_CUTSCENE_VOICE_MAP)].filter(
        (u) => u.includes('/dyk_') || u.includes('dingyou')
      )
    );
    expect(dykMappedUrls.size).toBeGreaterThanOrEqual(50);
    for (const url of dykMappedUrls) {
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `phantom dyk voice url: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `dyk voice file too small: ${url}`).toBeGreaterThan(5000);
    }
  });

  it('四大门类一二阶配额 ≤2、朝堂大狱按阶梯排序（5 阶位于 4 阶之后），以及新 5 阶 TTS 优先队列校验', () => {
    for (const cat of CASE_CATEGORIES) {
      const list = CATALOG_BY_CATEGORY[cat.id];
      expect(list.filter((c) => c.difficultyTier === 1).length).toBeLessThanOrEqual(MAX_TIER1_PER_CATEGORY);
      expect(list.filter((c) => c.difficultyTier === 2).length).toBeLessThanOrEqual(MAX_TIER2_PER_CATEGORY);
    }

    const chaotang = CATALOG_BY_CATEGORY.chaotang;
    const idxKongyin = chaotang.findIndex((c) => c.id === 'kongyin');
    const idxDingyou = chaotang.findIndex((c) => c.id === 'dingyou');
    expect(idxDingyou).toBeGreaterThan(idxKongyin); // 5 阶排在 4 阶之后
    expect(ALL_CASE_CATALOG.some((c) => c.id === 'dingyou')).toBe(true);

    // TTS 锁定模型与 50 条定编作业（3 证人声线互异且区别于 Algenib 旁白）
    expect(LOCKED_MODEL).toBe('gemini-3.1-flash-tts-preview');
    const dykVoices = DINGYOU_CASE.npcs.map((n) => ROLE_ACTING[n.id]?.voice);
    expect(new Set(dykVoices).size).toBe(3);
    for (const v of dykVoices) {
      expect(v).toBeTruthy();
      expect(v).not.toBe(ROLE_ACTING.narrator.voice);
    }
    const dykJobs = buildJobsForCase(DINGYOU_CASE, STATIC_VOICE_MAP, STATIC_CUTSCENE_VOICE_MAP);
    expect(dykJobs).toHaveLength(50);

    // TTS 优先队列：dingyou 自动排入新 5 阶队列（位于全部 4 阶卷宗之后）
    const ordered = orderCasesForTtsQueue(Object.values(PLAYABLE_CASES));
    const idxKongyinQueue = ordered.findIndex((c) => c.id === 'kongyin');
    const idxYangnaiwuQueue = ordered.findIndex((c) => c.id === 'yangnaiwu');
    const idxDingyouQueue = ordered.findIndex((c) => c.id === 'dingyou');
    expect(idxDingyouQueue).toBeGreaterThan(idxKongyinQueue);
    expect(idxDingyouQueue).toBeGreaterThan(idxYangnaiwuQueue);
  });
});
