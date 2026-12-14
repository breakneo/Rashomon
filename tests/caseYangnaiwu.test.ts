import { describe, it, expect } from 'vitest';
import { ALL_CASE_CATALOG, CATALOG_BY_CATEGORY, PLAYABLE_CASES, YANGNAIWU_CASE } from '../src/cases';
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
import type { GameState } from '../src/engine/types';
import { extractSpokenText, voiceEngine } from '../src/audio/voiceEngine';
import { STATIC_CUTSCENE_VOICE_MAP, STATIC_VOICE_MAP } from '../src/audio/staticVoiceMap';
import { checkDuplicateCasePrompt } from '../server/genreConfig.mjs';
import { assembleChronicle, resolveChronicleMaterial } from '../src/engine/chronicle';
import {
  LOCKED_MODEL,
  ROLE_ACTING,
  buildJobsForCase,
  orderCasesForTtsQueue,
} from '../scripts/remake_cases4_7_31flash.mjs';

const startYnw = (): GameState => ({ ...createInitialGameState(YANGNAIWU_CASE), phase: 'playing' });
const clash = (s: GameState, a: string, b: string): GameState => applyClash(s, a, b, buildLocalProposal(s, a, b));

describe('郡县奇冤（新 4 阶）：清 · 《杨乃武与小白菜》全量黄金标准、双同卡连锁与 TTS T4 队列校验', () => {
  it('元数据、光绪二年腊月京师飞雪气候、权威史料（≥4 部）、反出戏词、古籍红格奏折与全 9 规则无死局校验全部通过', () => {
    expect(YANGNAIWU_CASE.id).toBe('yangnaiwu');
    expect(YANGNAIWU_CASE.title).toBe('杨乃武与小白菜');
    expect(YANGNAIWU_CASE.category).toBe('junxian');
    expect(YANGNAIWU_CASE.difficultyTier).toBe(4);
    expect(YANGNAIWU_CASE.eraYear).toBe(1876);
    expect(YANGNAIWU_CASE.weatherTheme).toBe('snow');
    expect(YANGNAIWU_CASE.bgmTheme).toBe('yangnaiwu-snow');
    expect(YANGNAIWU_CASE.candles).toBe(10);

    // 权威典籍 >= 4 部（清史稿·刑法志、清德宗实录、刑部海会寺验尸奏折原档、申报、清稗类抄）
    expect(YANGNAIWU_CASE.historicalRecords.length).toBeGreaterThanOrEqual(4);
    const titles = YANGNAIWU_CASE.historicalRecords.map((r) => r.bookTitle).join(' ');
    expect(titles).toContain('清史稿·刑法志');
    expect(titles).toContain('清德宗实录');
    expect(titles).toContain('海会寺验尸奏折');
    expect(titles).toContain('申报');
    expect(titles).toContain('清稗类抄');

    // 三人防线、锁档密证、物证 0 孤儿、孤儿证词卡 <= 2
    expect(YANGNAIWU_CASE.npcs.length).toBe(3);
    expect(YANGNAIWU_CASE.relatedFigures?.length).toBe(4);
    expect(YANGNAIWU_CASE.slips.length).toBe(12);
    expect(YANGNAIWU_CASE.evidences.length).toBe(3);
    expect(YANGNAIWU_CASE.contradictions.length).toBe(9);
    expect(YANGNAIWU_CASE.facts.length).toBe(4);

    for (const npc of YANGNAIWU_CASE.npcs) {
      expect(npc.confessFacts.length).toBe(1);
      expect(npc.secretUnlockFacts ?? []).toEqual([]);
      expect(npc.secretMotive.length).toBeGreaterThan(15);
    }

    const secretSlips = YANGNAIWU_CASE.slips.filter((s) => s.locked);
    expect(secretSlips.length).toBe(1);
    expect(secretSlips[0].id).toBe('ynw_slip_c4_secret');
    expect(YANGNAIWU_CASE.contradictions.some((r) => r.pair.includes(secretSlips[0].id))).toBe(true);

    // 物证 0 孤儿 & 孤儿证词卡 <= 2
    const usedIds = new Set(YANGNAIWU_CASE.contradictions.flatMap((r) => r.pair));
    for (const ev of YANGNAIWU_CASE.evidences) {
      expect(usedIds.has(ev.id), `evidence ${ev.id} is orphan`).toBe(true);
    }
    const orphanSlips = YANGNAIWU_CASE.slips.filter((s) => !usedIds.has(s.id));
    expect(orphanSlips.length).toBeLessThanOrEqual(2);

    // 全卷文案严禁出戏词
    const fullText = JSON.stringify(YANGNAIWU_CASE);
    expect(fullText).not.toMatch(/AI|模型|系统|玩家|两段式|防卡关|假口供|假改口|作弊|强行圆谎/);

    // 案头自拟防撞案校验
    expect(checkDuplicateCasePrompt('晚清余杭杨乃武与小白菜海会寺开棺重验冤案').ok).toBe(false);
    expect(checkDuplicateCasePrompt('葛品连暴毙刘锡彤刑讯逼供毕秀姑冤狱').ok).toBe(false);

    // 古籍定稿系统清代红格奏折适配校验
    expect(resolveChronicleMaterial(YANGNAIWU_CASE)).toBe('qing');
    const endedSample = resolveVerdict(startYnw(), {
      ynw_f1: 'ynw_f1_truth',
      ynw_f2: 'ynw_f2_truth',
      ynw_f3: 'ynw_f3_truth',
      ynw_f4: 'ynw_f4_truth',
    });
    const doc = assembleChronicle(endedSample);
    expect(doc.isCurated).toBe(true);
    expect(doc.material.id).toBe('qing');
    expect(doc.redGloss).toBe('着即昭雪');

    // 全 9 规则无死局图校验（含 2 组同卡改口连锁）
    const pool = buildAssetPoolFromCases(Object.values(PLAYABLE_CASES));
    const res = validateCaseGraph(YANGNAIWU_CASE, { assetPool: pool });
    expect(res.valid, `validateCaseGraph errors: ${res.errors.join('; ')}`).toBe(true);
    expect(res.metrics.reachableRuleIds).toHaveLength(9);
    expect(res.metrics.sameCardCascades.length).toBeGreaterThanOrEqual(2);
    expect(res.metrics.sameCardCascades).toContainEqual({
      preRuleId: 'ynw-xiang-autopsy',
      revisedSlipId: 'ynw_slip_x1',
      cascadeRuleId: 'ynw-cai-c1-x1',
    });
    expect(res.metrics.sameCardCascades).toContainEqual({
      preRuleId: 'ynw-liu-pharmacy',
      revisedSlipId: 'ynw_slip_l2',
      cascadeRuleId: 'ynw-liu-l2-autopsy',
    });
    expect(res.metrics.minStepsToAllTruths).not.toBeNull();
    expect(res.metrics.minStepsToAllTruths!).toBeLessThanOrEqual(6);
  });

  it('新 4 阶双「同卡改口后才产生新破绽」连锁实证：连锁一破双人伪证闭环（x1 v1→v2 联杀 c1），连锁二同卡二次反杀（l2 v1→v2→v3）', () => {
    const s0 = startYnw();

    // --- 连锁一：ynw-xiang-autopsy -> ynw_slip_x1 (v1→v2) -> ynw-cai-c1-x1 ---
    // 未击穿前 [ynw_slip_c1, ynw_slip_x1] 正反序皆 miss（4 阶扣 1 烛）
    expect(findRule(s0, 'ynw_slip_c1', 'ynw_slip_x1')).toBeUndefined();
    expect(previewClash(s0, 'ynw_slip_c1', 'ynw_slip_x1').outcome).toBe('miss');
    expect(previewClash(s0, 'ynw_slip_x1', 'ynw_slip_c1').outcome).toBe('miss');
    const miss1 = clash(s0, 'ynw_slip_c1', 'ynw_slip_x1');
    expect(miss1.cutscene?.outcome).toBe('miss');
    expect(miss1.candles).toBe(9);

    // 击穿 ynw-xiang-autopsy -> ynw_slip_x1 翻版 v2 供出沈彩泉亲在停尸现场大喊服毒 -> 精准反杀沈彩泉 ynw_slip_c1
    let s1 = clash(s0, 'ynw_slip_x1', 'ynw_ev_autopsy');
    expect(s1.cutscene?.outcome).toBe('hit');
    expect(s1.slips.find((x) => x.id === 'ynw_slip_x1')!.version).toBe(2);
    expect(s1.slips.find((x) => x.id === 'ynw_slip_x1')!.currentText).toContain('贴身门丁沈彩泉更就站在太平街停尸板旁');
    expect(findRule(s1, 'ynw_slip_c1', 'ynw_slip_x1')?.id).toBe('ynw-cai-c1-x1');
    s1 = clash(s1, 'ynw_slip_c1', 'ynw_slip_x1');
    expect(s1.cutscene?.outcome).toBe('hit');
    expect(s1.cutscene?.ruleId).toBe('ynw-cai-c1-x1');
    expect(s1.slips.find((x) => x.id === 'ynw_slip_c1')!.version).toBe(2);

    // --- 连锁二：ynw-liu-pharmacy (带 bluff) -> ynw_slip_l2 (v1→v2) -> ynw-liu-l2-autopsy (v2→v3) ---
    // 1) 未击穿前 [ynw_slip_l2, ynw_ev_autopsy] 正反序皆 miss
    expect(findRule(s0, 'ynw_slip_l2', 'ynw_ev_autopsy')).toBeUndefined();
    expect(previewClash(s0, 'ynw_slip_l2', 'ynw_ev_autopsy').outcome).toBe('miss');
    expect(previewClash(s0, 'ynw_ev_autopsy', 'ynw_slip_l2').outcome).toBe('miss');

    // 2) 若 ynw-liu-pharmacy 仅触发路线 B 假改口（bluff），后序连锁 ynw-liu-l2-autopsy 绝不得提前解锁
    const afterBluff = clash(s0, 'ynw_slip_l2', 'ynw_ev_pharmacy');
    expect(afterBluff.cutscene?.outcome).toBe('bluff');
    expect(afterBluff.bluffedRuleIds).toContain('ynw-liu-pharmacy');
    expect(afterBluff.usedRuleIds).not.toContain('ynw-liu-pharmacy');
    expect(previewClash(afterBluff, 'ynw_slip_l2', 'ynw_ev_autopsy').outcome).toBe('miss');

    // 3) 经沈祥反咬压松刘锡彤口风后，真击穿 ynw-liu-pharmacy（l2 翻版 v2 退守“银针发黑必系另处买砒毒毙”），再用海会寺白骨单同卡二次反杀（l2 v2→v3）
    let s2 = clash(s0, 'ynw_slip_x1', 'ynw_ev_autopsy'); // 压低刘锡彤口风 60->30
    s2 = clash(s2, 'ynw_slip_l2', 'ynw_ev_pharmacy'); // R1b 真击穿 -> l2 v2
    expect(s2.cutscene?.outcome).toBe('hit');
    const l2v2 = s2.slips.find((x) => x.id === 'ynw_slip_l2')!;
    expect(l2v2.version).toBe(2);
    expect(l2v2.currentText).toContain('葛品连初验银针探喉发青黑岂能作假');

    expect(findRule(s2, 'ynw_slip_l2', 'ynw_ev_autopsy')?.id).toBe('ynw-liu-l2-autopsy');
    s2 = clash(s2, 'ynw_slip_l2', 'ynw_ev_autopsy'); // R2b 同卡二次击穿 -> l2 v3
    expect(s2.cutscene?.outcome).toBe('hit');
    expect(s2.cutscene?.ruleId).toBe('ynw-liu-l2-autopsy');
    const l2v3 = s2.slips.find((x) => x.id === 'ynw_slip_l2')!;
    expect(l2v3.version).toBe(3);
    expect(l2v3.currentText).toContain('全系余杭仵作沈祥庸碌失职');
    expect(s2.unlockedVersionIds).toContain('ynw_f1_scapegoat');
  });

  it('新 4 阶路线 B 假改口（刘锡彤 2 + 沈彩泉 1）：开局触发 bluff 与 bluff_hold，单局连踩全部 3 处假改口仍余 ≥3 烛拿 4/4 并可达 9/9 甲上', () => {
    const bluffRules = YANGNAIWU_CASE.contradictions.filter((r) => Boolean(r.bluff));
    expect(bluffRules.map((r) => `${r.speakerNpcId}:${r.id}`)).toEqual([
      'liuxitong:ynw-liu-pharmacy',
      'liuxitong:ynw-liu-torture',
      'shencaiquan:ynw-cai-pharmacy',
    ]);
    // 预留后续 3.1 Flash TTS 1 音 2 用对齐检查
    for (const r of bluffRules) {
      expect(extractSpokenText(r.bluff!.newText).slice(0, 220)).toBe(
        extractSpokenText(r.bluff!.fallbackDialogue).slice(0, 220)
      );
    }

    // 1) 开局直攻刘锡彤 -> 触发 bluff，原地重复触发 bluff_hold 防刷分
    let checkHold = startYnw();
    expect(previewClash(checkHold, 'ynw_slip_l2', 'ynw_ev_pharmacy').outcome).toBe('bluff');
    checkHold = clash(checkHold, 'ynw_slip_l2', 'ynw_ev_pharmacy');
    expect(checkHold.cutscene?.outcome).toBe('bluff');
    expect(checkHold.cutscene?.bluffHint).toBeUndefined();
    expect(checkHold.cutscene?.newFacts).toHaveLength(0);
    expect(checkHold.npcs.find((n) => n.id === 'shencaiquan')!.secretUnlocked).toBe(false);
    expect(previewClash(checkHold, 'ynw_slip_l2', 'ynw_ev_pharmacy').outcome).toBe('bluff_hold');
    checkHold = clash(checkHold, 'ynw_slip_l2', 'ynw_ev_pharmacy');
    expect(checkHold.cutscene?.outcome).toBe('bluff_hold');
    expect(checkHold.npcs.find((n) => n.id === 'liuxitong')!.crack).toBe(35);

    // 2) 单局连踩全部 3 处假改口 -> 0 烛免费击穿 -> 4/4 真相余 5 烛（>=3），继清全 9/9 仍余 1 烛
    let s = startYnw();
    s = clash(s, 'ynw_slip_c2', 'ynw_ev_pharmacy'); // bluff #1 (沈彩泉 guard 60->50, crack 15->30)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'ynw_slip_l2', 'ynw_ev_pharmacy'); // bluff #2 (刘锡彤 guard 60->50, crack 20->35)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'ynw_slip_l3', 'ynw_ev_torture'); // bluff #3 (刘锡彤 guard 50->40<=45, crack 35->50>=45，破门槛)
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.bluffedRuleIds).toEqual(['ynw-cai-pharmacy', 'ynw-liu-pharmacy', 'ynw-liu-torture']);
    expect(s.candles).toBe(7);

    // 0 烛免费击穿刘锡彤 l2（爱仁堂账簿）-> 解锁 ynw_f2 药铺伪结；此局刘锡彤连吃 2 次 bluff 后破绽达 80 首次招供（解锁其招供真相 ynw_f3），同时反咬砸穿沈彩泉口风解锁密卷（密卷不白送 ynw_f4）
    const ruleL2 = YANGNAIWU_CASE.contradictions.find((r) => r.id === 'ynw-liu-pharmacy')!;
    expect(isBluffBlocked(ruleL2, s.npcs.find((n) => n.id === 'liuxitong')!, 4)).toBe(false);
    s = clash(s, 'ynw_slip_l2', 'ynw_ev_pharmacy');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.npcs.find((n) => n.id === 'shencaiquan')!.secretUnlocked).toBe(true);
    expect(factStatus(s, 'ynw_f2')).toBe('proven');
    expect(factStatus(s, 'ynw_f4')).toBe('open'); // 密档不白送 ynw_f4

    // 0 烛免费击穿刘锡彤 l3（刑讯草簿）& 沈彩泉 c2
    s = clash(s, 'ynw_slip_l3', 'ynw_ev_torture');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(factStatus(s, 'ynw_f3')).toBe('proven');
    s = clash(s, 'ynw_slip_c2', 'ynw_ev_pharmacy');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(factStatus(s, 'ynw_f2')).toBe('proven');

    // 审沈彩泉密档 & 沈祥 x1 -> 4/4 真相齐备，余 5 烛（>= 3）
    s = clash(s, 'ynw_slip_c3', 'ynw_slip_c4_secret');
    expect(factStatus(s, 'ynw_f4')).toBe('proven');
    s = clash(s, 'ynw_slip_x1', 'ynw_ev_autopsy');
    expect(factStatus(s, 'ynw_f1')).toBe('proven');
    expect(s.candles).toBe(5);

    // 继清余下 4 条规则（含双同卡连锁 ynw-cai-c1-x1 与 ynw-liu-l2-autopsy）至 9/9 全勘破，仍余 1 烛！
    s = clash(s, 'ynw_slip_c1', 'ynw_slip_x1');
    s = clash(s, 'ynw_slip_x3', 'ynw_slip_l1');
    s = clash(s, 'ynw_slip_l2', 'ynw_ev_autopsy');
    s = clash(s, 'ynw_slip_l4', 'ynw_slip_c4_secret');
    expect(s.candles).toBe(1);
    expect(s.usedRuleIds).toHaveLength(9);

    const fullTruth = resolveVerdict(s, {
      ynw_f1: 'ynw_f1_truth',
      ynw_f2: 'ynw_f2_truth',
      ynw_f3: 'ynw_f3_truth',
      ynw_f4: 'ynw_f4_truth',
    });
    expect(fullTruth.ending?.id).toBe('truth');
    expect(fullTruth.ending?.rulesCleared).toBe(9);
    expect(fullTruth.ending?.grade).toBe('甲上 · 纤毫毕现');
    const share = buildShareText(fullTruth);
    expect(share).toContain('《杨乃武与小白菜》');
    expect(share).toContain('🔎 疑窦勘破：9/9（100%）');
  });

  it('三人防线独立铁律：跳过沈祥、刘锡彤或沈彩泉任意一人，均无法拿齐 4/4 真相', () => {
    // 场景 A：跳过沈祥 -> ynw_f1 永远无法查实（仅有替罪羊说法）
    let skipXiang = startYnw();
    skipXiang = clash(skipXiang, 'ynw_slip_l2', 'ynw_ev_pharmacy'); // bluff
    skipXiang = clash(skipXiang, 'ynw_slip_l3', 'ynw_ev_torture'); // bluff -> 破刘锡彤门槛
    skipXiang = clash(skipXiang, 'ynw_slip_l2', 'ynw_ev_pharmacy'); // hit -> 解锁沈彩泉密档
    skipXiang = clash(skipXiang, 'ynw_slip_l2', 'ynw_ev_autopsy'); // hit -> 同卡连锁，解 ynw_f1_scapegoat
    skipXiang = clash(skipXiang, 'ynw_slip_c2', 'ynw_ev_pharmacy'); // hit -> 沈彩泉直接击穿
    skipXiang = clash(skipXiang, 'ynw_slip_c3', 'ynw_slip_c4_secret'); // hit -> 沈彩泉招供
    skipXiang = clash(skipXiang, 'ynw_slip_l4', 'ynw_slip_c4_secret'); // hit -> 刘锡彤招供
    expect(skipXiang.npcs.find((n) => n.id === 'liuxitong')!.confessed).toBe(true);
    expect(skipXiang.npcs.find((n) => n.id === 'shencaiquan')!.confessed).toBe(true);
    expect(skipXiang.npcs.find((n) => n.id === 'shenxiang')!.confessed).toBe(false);
    expect(factStatus(skipXiang, 'ynw_f1')).not.toBe('proven');
    expect(skipXiang.unlockedVersionIds).not.toContain('ynw_f1_truth');

    // 场景 B：跳过沈彩泉 -> ynw_f4 永远无法查实（即便密档已解锁且沈祥/刘锡彤均招供）
    let skipCai = startYnw();
    skipCai = clash(skipCai, 'ynw_slip_x1', 'ynw_ev_autopsy'); // 反咬刘锡彤
    skipCai = clash(skipCai, 'ynw_slip_x3', 'ynw_slip_l1'); // 沈祥招供 + 反咬沈彩泉解锁密档
    skipCai = clash(skipCai, 'ynw_slip_l2', 'ynw_ev_pharmacy'); // 刘锡彤直接 hit
    skipCai = clash(skipCai, 'ynw_slip_l2', 'ynw_ev_autopsy'); // 同卡连锁 hit
    skipCai = clash(skipCai, 'ynw_slip_l4', 'ynw_slip_c4_secret'); // 刘锡彤招供
    expect(skipCai.npcs.find((n) => n.id === 'shenxiang')!.confessed).toBe(true);
    expect(skipCai.npcs.find((n) => n.id === 'liuxitong')!.confessed).toBe(true);
    expect(skipCai.npcs.find((n) => n.id === 'shencaiquan')!.secretUnlocked).toBe(true);
    expect(skipCai.npcs.find((n) => n.id === 'shencaiquan')!.confessed).toBe(false);
    expect(factStatus(skipCai, 'ynw_f4')).toBe('open');

    // 场景 C：跳过刘锡彤 -> ynw_f3 永远无法查实
    let skipLiu = startYnw();
    skipLiu = clash(skipLiu, 'ynw_slip_x1', 'ynw_ev_autopsy');
    skipLiu = clash(skipLiu, 'ynw_slip_x3', 'ynw_slip_l1'); // 沈祥招供 + 解锁沈彩泉密档
    skipLiu = clash(skipLiu, 'ynw_slip_c1', 'ynw_slip_x1'); // 连锁一击穿沈彩泉
    skipLiu = clash(skipLiu, 'ynw_slip_c2', 'ynw_ev_pharmacy'); // 沈彩泉直接 hit
    skipLiu = clash(skipLiu, 'ynw_slip_c3', 'ynw_slip_c4_secret'); // 沈彩泉招供
    expect(skipLiu.npcs.find((n) => n.id === 'shenxiang')!.confessed).toBe(true);
    expect(skipLiu.npcs.find((n) => n.id === 'shencaiquan')!.confessed).toBe(true);
    expect(skipLiu.npcs.find((n) => n.id === 'liuxitong')!.confessed).toBe(false);
    expect(factStatus(skipLiu, 'ynw_f3')).toBe('open');
  });

  it('五种结局（truth / scapegoat / curved / sealed / partial）100% 真实对局可达，0 查证全官方判 sealed', () => {
    const zeroOfficial = resolveVerdict(startYnw(), {
      ynw_f1: 'ynw_f1_official',
      ynw_f2: 'ynw_f2_official',
      ynw_f3: 'ynw_f3_official',
      ynw_f4: 'ynw_f4_official',
    });
    expect(zeroOfficial.ending?.id).toBe('sealed');

    let s = startYnw();
    s = clash(s, 'ynw_slip_x1', 'ynw_ev_autopsy'); // ynw_f1_truth + 压低刘锡彤口风
    s = clash(s, 'ynw_slip_l2', 'ynw_ev_pharmacy'); // ynw_f3_truth + 解锁沈彩泉密档
    s = clash(s, 'ynw_slip_l2', 'ynw_ev_autopsy'); // 同卡连锁 -> ynw_f1_scapegoat
    s = clash(s, 'ynw_slip_c2', 'ynw_ev_pharmacy'); // ynw_f2_truth
    s = clash(s, 'ynw_slip_c3', 'ynw_slip_c4_secret'); // ynw_f4_truth

    expect(
      resolveVerdict(s, {
        ynw_f1: 'ynw_f1_truth',
        ynw_f2: 'ynw_f2_truth',
        ynw_f3: 'ynw_f3_truth',
        ynw_f4: 'ynw_f4_truth',
      }).ending?.id
    ).toBe('truth');

    expect(s.unlockedVersionIds).toContain('ynw_f1_scapegoat');
    expect(
      resolveVerdict(s, {
        ynw_f1: 'ynw_f1_scapegoat',
        ynw_f2: 'ynw_f2_truth',
        ynw_f3: 'ynw_f3_truth',
        ynw_f4: 'doubt',
      }).ending?.id
    ).toBe('scapegoat');

    expect(
      resolveVerdict(s, {
        ynw_f1: 'ynw_f1_official',
        ynw_f2: 'ynw_f2_official',
        ynw_f3: 'ynw_f3_official',
        ynw_f4: 'ynw_f4_official',
      }).ending?.id
    ).toBe('curved');

    expect(
      resolveVerdict(s, {
        ynw_f1: 'ynw_f1_truth',
        ynw_f2: 'ynw_f2_truth',
        ynw_f3: 'doubt',
        ynw_f4: 'doubt',
      }).ending?.id
    ).toBe('partial');
  });

  it('32 张 ynw_ 美术图、专属 BGM 与满编 50/50 3.1 Flash TTS 物理 MP3 齐备（每条 > 5KB、零假路径）', async () => {
    const fsModuleName = 'node:fs';
    const fsMod = (await import(/* @vite-ignore */ fsModuleName)) as {
      existsSync: (p: URL) => boolean;
      statSync: (p: URL) => { size: number };
    };
    const artKeys = new Set<string>([
      YANGNAIWU_CASE.backdropKey || 'ynw_cover',
      ...YANGNAIWU_CASE.openingShots.map((x) => x.artKey),
      ...YANGNAIWU_CASE.timeSlots.map((x) => x.artKey),
      ...YANGNAIWU_CASE.evidences.map((x) => x.artKey),
      ...(YANGNAIWU_CASE.relatedFigures || []).map((x) => x.portraitKey),
      ...Object.values(YANGNAIWU_CASE.endings).map((x) => x.artKey),
      ...YANGNAIWU_CASE.npcs.flatMap((n) => ['calm', 'guarded', 'sweating', 'broken'].map((m) => `${n.portraitKey}_${m}`)),
    ]);
    expect(artKeys.size).toBe(32);
    for (const key of artKeys) {
      expect(key).toMatch(/^ynw_/);
      const fileUrl = new URL(`../public/art/${key}.jpg`, import.meta.url);
      expect(fsMod.existsSync(fileUrl), `missing art file: ${key}.jpg`).toBe(true);
      expect(fsMod.statSync(fileUrl).size, `art file too small: ${key}.jpg`).toBeGreaterThan(8000);
    }

    const bgmUrl = new URL('../public/audio/bgm/bgm_yangnaiwu.mp3', import.meta.url);
    expect(fsMod.existsSync(bgmUrl), 'missing bgm_yangnaiwu.mp3').toBe(true);
    expect(fsMod.statSync(bgmUrl).size).toBeGreaterThan(100_000);

    // 满编 50/50 条 3.1 Flash TTS 语音须与物理 MP3 一一对应（每条 > 5KB），杜绝假路径
    for (const s of YANGNAIWU_CASE.slips.filter((x) => !x.locked)) {
      const url = voiceEngine.resolveStaticUrl({ npcId: s.npcId, text: s.originalText });
      expect(url, `missing yangnaiwu slip voice: ${s.id}`).toMatch(/^\/audio\/voice\/ynw_.*\.mp3$/);
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `missing yangnaiwu mp3: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `yangnaiwu mp3 too small: ${url}`).toBeGreaterThan(5000);
    }
    const openingUrl = voiceEngine.resolveStaticUrl({
      npcId: 'narrator',
      text: 'x',
      cutsceneKey: `${YANGNAIWU_CASE.id}:opening:0`,
    });
    expect(openingUrl).toBe('/audio/voice/ynw_nar_open_0.mp3');
    const endingUrl = voiceEngine.resolveStaticUrl({
      npcId: 'narrator',
      text: 'x',
      cutsceneKey: `${YANGNAIWU_CASE.id}:ending:truth`,
    });
    expect(endingUrl).toBe('/audio/voice/ynw_nar_end_truth.mp3');
    const ynwMappedUrls = new Set(
      [...Object.values(STATIC_VOICE_MAP), ...Object.values(STATIC_CUTSCENE_VOICE_MAP)].filter(
        (u) => u.includes('/ynw_') || u.includes('yangnaiwu')
      )
    );
    expect(ynwMappedUrls.size).toBeGreaterThanOrEqual(50);
    for (const url of ynwMappedUrls) {
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `phantom ynw voice url: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `ynw voice file too small: ${url}`).toBeGreaterThan(5000);
    }
  });

  it('四大门类一二阶配额 ≤2、郡县奇冤按阶梯排序校验，以及新 4 阶 TTS 优先队列校验', () => {
    for (const cat of CASE_CATEGORIES) {
      const list = CATALOG_BY_CATEGORY[cat.id];
      expect(list.filter((c) => c.difficultyTier === 1).length).toBeLessThanOrEqual(MAX_TIER1_PER_CATEGORY);
      expect(list.filter((c) => c.difficultyTier === 2).length).toBeLessThanOrEqual(MAX_TIER2_PER_CATEGORY);
    }

    const junxian = CATALOG_BY_CATEGORY.junxian;
    const idxAyun = junxian.findIndex((c) => c.id === 'ayun');
    const idxYnw = junxian.findIndex((c) => c.id === 'yangnaiwu');
    expect(idxYnw).toBeGreaterThan(idxAyun); // 新 4 阶排在 3 阶阿云之狱之后
    expect(ALL_CASE_CATALOG.some((c) => c.id === 'yangnaiwu')).toBe(true);

    // TTS 锁定模型与 50 条定编作业（3 证人声线互异且区别于 Algenib 旁白）
    expect(LOCKED_MODEL).toBe('gemini-3.1-flash-tts-preview');
    const ynwVoices = YANGNAIWU_CASE.npcs.map((n) => ROLE_ACTING[n.id]?.voice);
    expect(new Set(ynwVoices).size).toBe(3);
    for (const v of ynwVoices) {
      expect(v).toBeTruthy();
      expect(v).not.toBe(ROLE_ACTING.narrator.voice);
    }
    const ynwJobs = buildJobsForCase(YANGNAIWU_CASE, STATIC_VOICE_MAP, STATIC_CUTSCENE_VOICE_MAP);
    expect(ynwJobs).toHaveLength(50);

    // TTS 优先队列：yangnaiwu 自动排入新 4 阶队列（位于全部 3 阶卷宗与甘露之变之后）
    const ordered = orderCasesForTtsQueue(Object.values(PLAYABLE_CASES));
    const idxAyQueue = ordered.findIndex((c) => c.id === 'ayun');
    const idxGanluQueue = ordered.findIndex((c) => c.id === 'ganlu-zhibian');
    const idxYnwQueue = ordered.findIndex((c) => c.id === 'yangnaiwu');
    expect(idxYnwQueue).toBeGreaterThan(idxAyQueue);
    expect(idxYnwQueue).toBeGreaterThan(idxGanluQueue);
  });
});
