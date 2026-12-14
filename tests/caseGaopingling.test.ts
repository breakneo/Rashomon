import { describe, it, expect } from 'vitest';
import { ALL_CASE_CATALOG, CATALOG_BY_CATEGORY, GAOPINGLING_CASE, PLAYABLE_CASES } from '../src/cases';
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

const startGpl = (): GameState => ({ ...createInitialGameState(GAOPINGLING_CASE), phase: 'playing' });
const clash = (s: GameState, a: string, b: string): GameState => applyClash(s, a, b, buildLocalProposal(s, a, b));

describe('易鼎秘档（新 5 阶）：三国曹魏 · 《高平陵洛水盟》全量黄金标准、双同卡连锁与 TTS 队列校验', () => {
  it('元数据、正始十年正月洛阳暴雪气候、权威史料（≥4 部）、反出戏词与全 9 规则无死局校验全部通过', () => {
    expect(GAOPINGLING_CASE.id).toBe('gaopingling');
    expect(GAOPINGLING_CASE.title).toBe('高平陵洛水盟');
    expect(GAOPINGLING_CASE.category).toBe('yiding');
    expect(GAOPINGLING_CASE.difficultyTier).toBe(5);
    expect(GAOPINGLING_CASE.eraYear).toBe(249);
    expect(GAOPINGLING_CASE.weatherTheme).toBe('blizzard');
    expect(GAOPINGLING_CASE.bgmTheme).toBe('gaopingling-snow');
    expect(GAOPINGLING_CASE.candles).toBe(10);

    // 权威史料 >= 4 部（三国志·魏书·诸夏侯曹传、魏略、世语、晋书·宣帝纪、资治通鉴卷七十五）
    expect(GAOPINGLING_CASE.historicalRecords.length).toBeGreaterThanOrEqual(4);
    const titles = GAOPINGLING_CASE.historicalRecords.map((r) => r.bookTitle).join(' ');
    expect(titles).toContain('三国志');
    expect(titles).toContain('魏略');
    expect(titles).toContain('世语');
    expect(titles).toContain('晋书·宣帝纪');
    expect(titles).toContain('资治通鉴');

    // 三人防线、锁档密证、物证 0 孤儿、孤儿证词卡 <= 2
    expect(GAOPINGLING_CASE.npcs.length).toBe(3);
    expect(GAOPINGLING_CASE.relatedFigures?.length).toBe(4);
    expect(GAOPINGLING_CASE.slips.length).toBe(12);
    expect(GAOPINGLING_CASE.evidences.length).toBe(3);
    expect(GAOPINGLING_CASE.contradictions.length).toBe(9);
    expect(GAOPINGLING_CASE.facts.length).toBe(4);

    for (const npc of GAOPINGLING_CASE.npcs) {
      expect(npc.confessFacts.length).toBe(1);
      expect(npc.secretUnlockFacts ?? []).toEqual([]);
      expect(npc.secretMotive.length).toBeGreaterThan(15);
    }

    const secretSlips = GAOPINGLING_CASE.slips.filter((s) => s.locked);
    expect(secretSlips.length).toBe(1);
    expect(secretSlips[0].id).toBe('gpl_slip_y4_secret');
    expect(GAOPINGLING_CASE.contradictions.some((r) => r.pair.includes(secretSlips[0].id))).toBe(true);

    // 物证 0 孤儿 & 孤儿证词卡 <= 2
    const usedIds = new Set(GAOPINGLING_CASE.contradictions.flatMap((r) => r.pair));
    for (const ev of GAOPINGLING_CASE.evidences) {
      expect(usedIds.has(ev.id), `evidence ${ev.id} is orphan`).toBe(true);
    }
    const orphanSlips = GAOPINGLING_CASE.slips.filter((s) => !usedIds.has(s.id));
    expect(orphanSlips.length).toBeLessThanOrEqual(2);

    // 全卷文案严禁出戏词 & 真机 QA 硬规范（主标题 <= 24 字、无外层双引号/括号舞台指示、时间轴列头简洁）
    const fullText = JSON.stringify(GAOPINGLING_CASE);
    expect(fullText).not.toMatch(/AI|模型|系统|玩家|两段式|防卡关|假口供|假改口|作弊|强行圆谎/);
    expect(GAOPINGLING_CASE.mission.length).toBeLessThanOrEqual(24);
    for (const t of GAOPINGLING_CASE.timeSlots) {
      expect(t.label.length).toBeLessThanOrEqual(6);
      expect(t.clock.length).toBeLessThanOrEqual(6);
      expect(t.caption.length).toBeLessThanOrEqual(6);
    }
    const dialogueLines = [
      ...GAOPINGLING_CASE.slips.map((s) => s.originalText),
      ...GAOPINGLING_CASE.npcs.flatMap((n) => [n.confessText, n.secretUnlockText ?? '']),
      ...GAOPINGLING_CASE.contradictions.flatMap((r) => [
        r.newText,
        r.fallbackDialogue,
        r.bluff?.newText ?? '',
        r.bluff?.fallbackDialogue ?? '',
      ]),
    ].filter(Boolean);
    for (const line of dialogueLines) {
      expect(line, `dialogue must not start with quote or stage direction: ${line.slice(0, 20)}`).not.toMatch(/^[“「『（(]/);
      expect(line, `dialogue must not end with outer quote: ${line.slice(-20)}`).not.toMatch(/[”」』]$/);
    }

    // 案头自拟防撞案校验
    expect(checkDuplicateCasePrompt('三国正始十年高平陵之变司马懿指洛水为誓').ok).toBe(false);
    expect(checkDuplicateCasePrompt('桓范怀大司农印劝曹爽赴许昌').ok).toBe(false);

    // 古籍定稿汉魏竹简适配校验
    expect(resolveChronicleMaterial(GAOPINGLING_CASE)).toBe('bamboo');
    const endedSample = resolveVerdict(startGpl(), {
      gpl_f1: 'gpl_f1_truth',
      gpl_f2: 'gpl_f2_truth',
      gpl_f3: 'gpl_f3_truth',
      gpl_f4: 'gpl_f4_truth',
    });
    const chronicle = assembleChronicle(endedSample);
    expect(chronicle.isCurated).toBe(true);
    expect(chronicle.material.id).toBe('bamboo');
    expect(chronicle.docHeader).toBe('魏兰台勘简');

    // 全 9 规则无死局图校验（且包含 2 组同卡改口连锁）
    const pool = buildAssetPoolFromCases(Object.values(PLAYABLE_CASES));
    const res = validateCaseGraph(GAOPINGLING_CASE, { assetPool: pool });
    expect(res.valid, `validateCaseGraph errors: ${res.errors.join('; ')}`).toBe(true);
    expect(res.metrics.reachableRuleIds).toHaveLength(9);
    expect(res.metrics.sameCardCascades.length).toBe(2);
    expect(res.metrics.sameCardCascades).toContainEqual({
      preRuleId: 'gpl-huan-pass',
      revisedSlipId: 'gpl_slip_h2',
      cascadeRuleId: 'gpl-huan-h2-y2',
    });
    expect(res.metrics.sameCardCascades).toContainEqual({
      preRuleId: 'gpl-cheng-armory',
      revisedSlipId: 'gpl_slip_c1',
      cascadeRuleId: 'gpl-cheng-c1-pass',
    });
    expect(res.metrics.minStepsToAllTruths).not.toBeNull();
    expect(res.metrics.minStepsToAllTruths!).toBeLessThanOrEqual(6);
  });

  it('新 5 阶核心：双「同卡改口后才产生新破绽」连锁（桓范 gpl_slip_h2 与程熙 gpl_slip_c1 均 v1→v2→v3）严谨运行', () => {
    // 连锁 A：未击穿 gpl-huan-pass 前，点选 [gpl_slip_h2, gpl_slip_y2] 正反序均走常规问偏 miss（扣 1 烛）
    const s0 = startGpl();
    expect(findRule(s0, 'gpl_slip_h2', 'gpl_slip_y2')).toBeUndefined();
    expect(previewClash(s0, 'gpl_slip_h2', 'gpl_slip_y2').outcome).toBe('miss');
    expect(previewClash(s0, 'gpl_slip_y2', 'gpl_slip_h2').outcome).toBe('miss');
    const missA = clash(s0, 'gpl_slip_h2', 'gpl_slip_y2');
    expect(missA.cutscene?.outcome).toBe('miss');
    expect(missA.candles).toBe(9);

    // 击穿 gpl-huan-pass -> gpl_slip_h2 翻版 v2 辩称“一字未提挟天子南幸许昌” -> 同卡反杀 [gpl_slip_h2, gpl_slip_y2] 升至 v3
    let sA = clash(s0, 'gpl_slip_h2', 'gpl_ev_pass');
    expect(sA.cutscene?.outcome).toBe('hit');
    const h2v2 = sA.slips.find((x) => x.id === 'gpl_slip_h2')!;
    expect(h2v2.version).toBe(2);
    expect(h2v2.currentText).toContain('一字未提');

    expect(findRule(sA, 'gpl_slip_h2', 'gpl_slip_y2')?.id).toBe('gpl-huan-h2-y2');
    sA = clash(sA, 'gpl_slip_h2', 'gpl_slip_y2');
    expect(sA.cutscene?.outcome).toBe('hit');
    expect(sA.cutscene?.ruleId).toBe('gpl-huan-h2-y2');
    const h2v3 = sA.slips.find((x) => x.id === 'gpl_slip_h2')!;
    expect(h2v3.version).toBe(3);
    expect(h2v3.currentText).toContain('奉天子南幸许昌');
    expect(sA.npcs.find((n) => n.id === 'gpl_yindamu')!.secretUnlocked).toBe(true);

    // 连锁 B：未击穿 gpl-cheng-armory 前，点选 [gpl_slip_c1, gpl_ev_pass] 走常规 miss；仅 bluff 时亦绝不解锁
    expect(previewClash(s0, 'gpl_slip_c1', 'gpl_ev_pass').outcome).toBe('miss');
    expect(previewClash(s0, 'gpl_ev_pass', 'gpl_slip_c1').outcome).toBe('miss');
    const afterBluffB = clash(s0, 'gpl_slip_c1', 'gpl_ev_armory');
    expect(afterBluffB.cutscene?.outcome).toBe('bluff');
    expect(afterBluffB.bluffedRuleIds).toContain('gpl-cheng-armory');
    expect(afterBluffB.usedRuleIds).not.toContain('gpl-cheng-armory');
    expect(previewClash(afterBluffB, 'gpl_slip_c1', 'gpl_ev_pass').outcome).toBe('miss');

    // 先由桓范反咬压低程熙口风，再真击穿 gpl-cheng-armory（c1 翻版 v2 辩称先闻桓范率兵出南门），随即同卡反杀 gpl-cheng-c1-pass（v2 -> v3）并解锁替罪羊选项
    let sB = startGpl();
    sB = clash(sB, 'gpl_slip_h2', 'gpl_ev_pass'); // 反咬程熙 guard 60->30
    sB = clash(sB, 'gpl_slip_c1', 'gpl_ev_armory'); // 真击穿 R1 -> gpl_slip_c1 翻版 v2
    expect(sB.cutscene?.outcome).toBe('hit');
    const c1v2 = sB.slips.find((x) => x.id === 'gpl_slip_c1')!;
    expect(c1v2.version).toBe(2);
    expect(c1v2.currentText).toContain('平昌南门早已飞报');

    expect(findRule(sB, 'gpl_slip_c1', 'gpl_ev_pass')?.id).toBe('gpl-cheng-c1-pass');
    sB = clash(sB, 'gpl_slip_c1', 'gpl_ev_pass');
    expect(sB.cutscene?.outcome).toBe('hit');
    expect(sB.cutscene?.ruleId).toBe('gpl-cheng-c1-pass');
    const c1v3 = sB.slips.find((x) => x.id === 'gpl_slip_c1')!;
    expect(c1v3.version).toBe(3);
    expect(c1v3.currentText).toContain('罪魁祸首分明是桓范一人');
    expect(sB.unlockedVersionIds).toContain('gpl_f2_scapegoat');
  });

  it('新 5 阶路线 B 假改口（程熙 2 + 尹大目 1）：开局触发 bluff 与 bluff_hold，单局连踩全部 3 处假改口仍余 ≥3 烛拿 4/4 并可达 9/9 甲上', () => {
    const bluffRules = GAOPINGLING_CASE.contradictions.filter((r) => Boolean(r.bluff));
    expect(bluffRules.map((r) => `${r.speakerNpcId}:${r.id}`)).toEqual([
      'gpl_chengxi:gpl-cheng-armory',
      'gpl_chengxi:gpl-cheng-confession',
      'gpl_yindamu:gpl-yin-confession',
    ]);
    // 预留后续 3.1 Flash TTS 1 音 2 用对齐检查
    for (const r of bluffRules) {
      expect(extractSpokenText(r.bluff!.newText).slice(0, 220)).toBe(
        extractSpokenText(r.bluff!.fallbackDialogue).slice(0, 220)
      );
    }

    // 1) 开局直攻程熙 -> 触发 bluff，原地重复触发 bluff_hold 防刷分
    let checkHold = startGpl();
    expect(previewClash(checkHold, 'gpl_slip_c1', 'gpl_ev_armory').outcome).toBe('bluff');
    checkHold = clash(checkHold, 'gpl_slip_c1', 'gpl_ev_armory');
    expect(checkHold.cutscene?.outcome).toBe('bluff');
    expect(checkHold.cutscene?.bluffHint).toBeUndefined();
    expect(checkHold.cutscene?.newFacts).toHaveLength(0);
    expect(checkHold.npcs.find((n) => n.id === 'gpl_yindamu')!.secretUnlocked).toBe(false);
    expect(previewClash(checkHold, 'gpl_slip_c1', 'gpl_ev_armory').outcome).toBe('bluff_hold');
    checkHold = clash(checkHold, 'gpl_slip_c1', 'gpl_ev_armory');
    expect(checkHold.cutscene?.outcome).toBe('bluff_hold');
    expect(checkHold.npcs.find((n) => n.id === 'gpl_chengxi')!.crack).toBe(35);

    // 2) 单局连踩全部 3 处假改口 -> 0 烛免费击穿 -> 4/4 真相余 5 烛（>=3），继清全 9/9 仍余 1 烛
    let s = startGpl();
    s = clash(s, 'gpl_slip_y1', 'gpl_ev_confession'); // bluff #1 (尹大目 guard 60->50, crack 15->30)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'gpl_slip_c1', 'gpl_ev_armory'); // bluff #2 (程熙 guard 60->50, crack 20->35)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'gpl_slip_c4', 'gpl_ev_confession'); // bluff #3 (程熙 guard 50->40<=45, crack 35->50>=45，破门槛)
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.bluffedRuleIds).toEqual(['gpl-yin-confession', 'gpl-cheng-armory', 'gpl-cheng-confession']);
    expect(s.candles).toBe(7);

    // 0 烛免费击穿程熙 c1 -> 反咬砸穿尹大目口风 50->20 解锁《洛水浮桥盟誓原帛与蒋济保命手简》
    const ruleC1 = GAOPINGLING_CASE.contradictions.find((r) => r.id === 'gpl-cheng-armory')!;
    expect(isBluffBlocked(ruleC1, s.npcs.find((n) => n.id === 'gpl_chengxi')!, 5)).toBe(false);
    s = clash(s, 'gpl_slip_c1', 'gpl_ev_armory');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.npcs.find((n) => n.id === 'gpl_yindamu')!.secretUnlocked).toBe(true);
    expect(factStatus(s, 'gpl_f3')).toBe('open'); // 密档不白送 gpl_f3

    // 0 烛免费击穿程熙 c4 & 尹大目 y1
    s = clash(s, 'gpl_slip_c4', 'gpl_ev_confession');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(factStatus(s, 'gpl_f4')).toBe('proven');
    s = clash(s, 'gpl_slip_y1', 'gpl_ev_confession');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(factStatus(s, 'gpl_f3')).toBe('open'); // 未审密档前不提前剧透洛水原帛与蒋济手简

    // 审尹大目密档 -> 解锁 gpl_f3；再走桓范双连锁 -> 4/4 真相齐备，余 4 烛（>= 3）
    s = clash(s, 'gpl_slip_y3', 'gpl_slip_y4_secret');
    expect(factStatus(s, 'gpl_f3')).toBe('proven');
    s = clash(s, 'gpl_slip_h2', 'gpl_ev_pass');
    expect(factStatus(s, 'gpl_f2')).toBe('open'); // R1 尚未戳穿劝赴许昌谎言，不提前解锁 gpl_f2
    s = clash(s, 'gpl_slip_h2', 'gpl_slip_y2');
    expect(factStatus(s, 'gpl_f2')).toBe('proven');
    expect(s.candles).toBe(4);

    // 继清余下 3 条规则（含程熙同卡二次改口连锁）至 9/9 全勘破，仍余 1 烛！
    s = clash(s, 'gpl_slip_c1', 'gpl_ev_pass');
    s = clash(s, 'gpl_slip_c2', 'gpl_slip_h1');
    s = clash(s, 'gpl_slip_c3', 'gpl_slip_y4_secret');
    expect(s.candles).toBe(1);
    expect(s.usedRuleIds).toHaveLength(9);

    const fullTruth = resolveVerdict(s, {
      gpl_f1: 'gpl_f1_truth',
      gpl_f2: 'gpl_f2_truth',
      gpl_f3: 'gpl_f3_truth',
      gpl_f4: 'gpl_f4_truth',
    });
    expect(fullTruth.ending?.id).toBe('truth');
    expect(fullTruth.ending?.rulesCleared).toBe(9);
    expect(fullTruth.ending?.grade).toBe('甲上 · 纤毫毕现');
    const share = buildShareText(fullTruth);
    expect(share).toContain('《高平陵洛水盟》');
    expect(share).toContain('🔎 疑窦勘破：9/9（100%）');
  });

  it('三人防线独立铁律：跳过桓范、程熙或尹大目任意一人，均无法拿齐 4/4 真相', () => {
    // 场景 A：跳过桓范 -> gpl_f2 永远无法查实（仅有替罪羊说法）
    let skipHuan = startGpl();
    skipHuan = clash(skipHuan, 'gpl_slip_c1', 'gpl_ev_armory'); // bluff
    skipHuan = clash(skipHuan, 'gpl_slip_c4', 'gpl_ev_confession'); // bluff -> 破程熙门槛
    skipHuan = clash(skipHuan, 'gpl_slip_c1', 'gpl_ev_armory'); // hit -> 解锁尹大目密档
    skipHuan = clash(skipHuan, 'gpl_slip_c1', 'gpl_ev_pass'); // hit -> 同卡连锁，解 gpl_f2_scapegoat
    skipHuan = clash(skipHuan, 'gpl_slip_c2', 'gpl_slip_h1'); // hit
    skipHuan = clash(skipHuan, 'gpl_slip_y1', 'gpl_ev_confession'); // hit -> 尹大目直接击穿
    skipHuan = clash(skipHuan, 'gpl_slip_y3', 'gpl_slip_y4_secret'); // hit -> 尹大目招供
    skipHuan = clash(skipHuan, 'gpl_slip_c3', 'gpl_slip_y4_secret'); // hit -> 程熙招供
    expect(skipHuan.npcs.find((n) => n.id === 'gpl_chengxi')!.confessed).toBe(true);
    expect(skipHuan.npcs.find((n) => n.id === 'gpl_yindamu')!.confessed).toBe(true);
    expect(skipHuan.npcs.find((n) => n.id === 'gpl_huanfan')!.confessed).toBe(false);
    expect(factStatus(skipHuan, 'gpl_f2')).not.toBe('proven');
    expect(skipHuan.unlockedVersionIds).not.toContain('gpl_f2_truth');

    // 场景 B：跳过尹大目 -> gpl_f3 永远无法查实（即便密档已解锁且桓范/程熙均招供）
    let skipYin = startGpl();
    skipYin = clash(skipYin, 'gpl_slip_h2', 'gpl_ev_pass'); // 反咬程熙
    skipYin = clash(skipYin, 'gpl_slip_h2', 'gpl_slip_y2'); // 桓范招供 + 反咬尹大目解锁密档
    skipYin = clash(skipYin, 'gpl_slip_c1', 'gpl_ev_armory'); // 程熙直接 hit
    skipYin = clash(skipYin, 'gpl_slip_c1', 'gpl_ev_pass'); // 同卡连锁 hit
    skipYin = clash(skipYin, 'gpl_slip_c3', 'gpl_slip_y4_secret'); // 程熙招供
    expect(skipYin.npcs.find((n) => n.id === 'gpl_huanfan')!.confessed).toBe(true);
    expect(skipYin.npcs.find((n) => n.id === 'gpl_chengxi')!.confessed).toBe(true);
    expect(skipYin.npcs.find((n) => n.id === 'gpl_yindamu')!.secretUnlocked).toBe(true);
    expect(skipYin.npcs.find((n) => n.id === 'gpl_yindamu')!.confessed).toBe(false);
    expect(factStatus(skipYin, 'gpl_f3')).toBe('open');

    // 场景 C：跳过程熙 -> gpl_f1 永远无法查实
    let skipCheng = startGpl();
    skipCheng = clash(skipCheng, 'gpl_slip_h2', 'gpl_ev_pass');
    skipCheng = clash(skipCheng, 'gpl_slip_h2', 'gpl_slip_y2'); // 桓范招供 + 解锁尹大目密档
    skipCheng = clash(skipCheng, 'gpl_slip_y1', 'gpl_ev_confession'); // 尹大目直接 hit
    skipCheng = clash(skipCheng, 'gpl_slip_y3', 'gpl_slip_y4_secret'); // 尹大目招供
    expect(skipCheng.npcs.find((n) => n.id === 'gpl_huanfan')!.confessed).toBe(true);
    expect(skipCheng.npcs.find((n) => n.id === 'gpl_yindamu')!.confessed).toBe(true);
    expect(skipCheng.npcs.find((n) => n.id === 'gpl_chengxi')!.confessed).toBe(false);
    expect(factStatus(skipCheng, 'gpl_f1')).toBe('open');
  });

  it('五种结局（truth / scapegoat / curved / sealed / partial）100% 真实对局可达，0 查证全官方判 sealed', () => {
    const zeroOfficial = resolveVerdict(startGpl(), {
      gpl_f1: 'gpl_f1_official',
      gpl_f2: 'gpl_f2_official',
      gpl_f3: 'gpl_f3_official',
      gpl_f4: 'gpl_f4_official',
    });
    expect(zeroOfficial.ending?.id).toBe('sealed');

    let s = startGpl();
    s = clash(s, 'gpl_slip_h2', 'gpl_ev_pass'); // 压低程熙口风
    s = clash(s, 'gpl_slip_h2', 'gpl_slip_y2'); // gpl_f2_truth + 解锁尹大目密档
    s = clash(s, 'gpl_slip_c1', 'gpl_ev_armory'); // gpl_f1_truth
    s = clash(s, 'gpl_slip_c1', 'gpl_ev_pass'); // 同卡连锁 -> gpl_f2_scapegoat
    s = clash(s, 'gpl_slip_y3', 'gpl_slip_y4_secret'); // gpl_f3_truth + gpl_f4_truth

    expect(
      resolveVerdict(s, {
        gpl_f1: 'gpl_f1_truth',
        gpl_f2: 'gpl_f2_truth',
        gpl_f3: 'gpl_f3_truth',
        gpl_f4: 'gpl_f4_truth',
      }).ending?.id
    ).toBe('truth');

    expect(s.unlockedVersionIds).toContain('gpl_f2_scapegoat');
    expect(
      resolveVerdict(s, {
        gpl_f1: 'gpl_f1_truth',
        gpl_f2: 'gpl_f2_scapegoat',
        gpl_f3: 'gpl_f3_truth',
        gpl_f4: 'doubt',
      }).ending?.id
    ).toBe('scapegoat');

    expect(
      resolveVerdict(s, {
        gpl_f1: 'gpl_f1_official',
        gpl_f2: 'gpl_f2_official',
        gpl_f3: 'gpl_f3_official',
        gpl_f4: 'gpl_f4_official',
      }).ending?.id
    ).toBe('curved');

    expect(
      resolveVerdict(s, {
        gpl_f1: 'gpl_f1_truth',
        gpl_f2: 'gpl_f2_truth',
        gpl_f3: 'doubt',
        gpl_f4: 'doubt',
      }).ending?.id
    ).toBe('partial');
  });

  it('32 张 gpl_ 美术图、专属 BGM 与满编 50/50 3.1 Flash TTS 物理 MP3 齐备（每条 > 5KB、零假路径）', async () => {
    const fsModuleName = 'node:fs';
    const fsMod = (await import(/* @vite-ignore */ fsModuleName)) as {
      existsSync: (p: URL) => boolean;
      statSync: (p: URL) => { size: number };
    };
    const artKeys = new Set<string>([
      GAOPINGLING_CASE.backdropKey || 'gpl_cover',
      ...GAOPINGLING_CASE.openingShots.map((x) => x.artKey),
      ...GAOPINGLING_CASE.timeSlots.map((x) => x.artKey),
      ...GAOPINGLING_CASE.evidences.map((x) => x.artKey),
      ...(GAOPINGLING_CASE.relatedFigures || []).map((x) => x.portraitKey),
      ...Object.values(GAOPINGLING_CASE.endings).map((x) => x.artKey),
      ...GAOPINGLING_CASE.npcs.flatMap((n) => ['calm', 'guarded', 'sweating', 'broken'].map((m) => `${n.portraitKey}_${m}`)),
    ]);
    expect(artKeys.size).toBe(32);
    for (const key of artKeys) {
      expect(key).toMatch(/^gpl_/);
      const fileUrl = new URL(`../public/art/${key}.jpg`, import.meta.url);
      expect(fsMod.existsSync(fileUrl), `missing art file: ${key}.jpg`).toBe(true);
      expect(fsMod.statSync(fileUrl).size, `art file too small: ${key}.jpg`).toBeGreaterThan(8000);
    }

    const bgmUrl = new URL('../public/audio/bgm/bgm_gaopingling.mp3', import.meta.url);
    expect(fsMod.existsSync(bgmUrl), 'missing bgm_gaopingling.mp3').toBe(true);
    expect(fsMod.statSync(bgmUrl).size).toBeGreaterThan(100_000);

    // 满编 50/50 条 3.1 Flash TTS 语音须与物理 MP3 一一对应（每条 > 5KB），杜绝假路径
    for (const s of GAOPINGLING_CASE.slips.filter((x) => !x.locked)) {
      const url = voiceEngine.resolveStaticUrl({ npcId: s.npcId, text: s.originalText });
      expect(url, `missing gaopingling slip voice: ${s.id}`).toMatch(/^\/audio\/voice\/gpl_.*\.mp3$/);
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `missing gaopingling mp3: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `gaopingling mp3 too small: ${url}`).toBeGreaterThan(5000);
    }
    const openingUrl = voiceEngine.resolveStaticUrl({
      npcId: 'narrator',
      text: 'x',
      cutsceneKey: `${GAOPINGLING_CASE.id}:opening:0`,
    });
    expect(openingUrl).toBe('/audio/voice/gpl_nar_open_0.mp3');
    const endingUrl = voiceEngine.resolveStaticUrl({
      npcId: 'narrator',
      text: 'x',
      cutsceneKey: `${GAOPINGLING_CASE.id}:ending:truth`,
    });
    expect(endingUrl).toBe('/audio/voice/gpl_nar_end_truth.mp3');
    const gplMappedUrls = new Set(
      [...Object.values(STATIC_VOICE_MAP), ...Object.values(STATIC_CUTSCENE_VOICE_MAP)].filter(
        (u) => u.includes('/gpl_') || u.includes('gaopingling')
      )
    );
    expect(gplMappedUrls.size).toBeGreaterThanOrEqual(50);
    for (const url of gplMappedUrls) {
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `phantom gpl voice url: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `gpl voice file too small: ${url}`).toBeGreaterThan(5000);
    }
  });

  it('四大门类一二阶配额 ≤2、易鼎秘档按阶梯与朝代纪年排序校验，以及新 5 阶 TTS 优先队列校验', () => {
    for (const cat of CASE_CATEGORIES) {
      const list = CATALOG_BY_CATEGORY[cat.id];
      expect(list.filter((c) => c.difficultyTier === 1).length).toBeLessThanOrEqual(MAX_TIER1_PER_CATEGORY);
      expect(list.filter((c) => c.difficultyTier === 2).length).toBeLessThanOrEqual(MAX_TIER2_PER_CATEGORY);
    }

    const yiding = CATALOG_BY_CATEGORY.yiding;
    const idxGanlu = yiding.findIndex((c) => c.id === 'ganlu-zhibian');
    const idxGpl = yiding.findIndex((c) => c.id === 'gaopingling');
    expect(idxGpl).toBeGreaterThan(idxGanlu); // 5 阶排在 4 阶之后
    expect(ALL_CASE_CATALOG.some((c) => c.id === 'gaopingling')).toBe(true);

    // TTS 锁定模型与 50 条定编作业（3 证人声线互异且区别于 Algenib 旁白）
    expect(LOCKED_MODEL).toBe('gemini-3.1-flash-tts-preview');
    const gplVoices = GAOPINGLING_CASE.npcs.map((n) => ROLE_ACTING[n.id]?.voice);
    expect(new Set(gplVoices).size).toBe(3);
    for (const v of gplVoices) {
      expect(v).toBeTruthy();
      expect(v).not.toBe(ROLE_ACTING.narrator.voice);
    }
    const gplJobs = buildJobsForCase(GAOPINGLING_CASE, STATIC_VOICE_MAP, STATIC_CUTSCENE_VOICE_MAP);
    expect(gplJobs).toHaveLength(50);

    // TTS 优先队列：gaopingling 自动排入新 5 阶队列（位于全部 4 阶卷宗之后）
    const ordered = orderCasesForTtsQueue(Object.values(PLAYABLE_CASES));
    const idxKongyinQueue = ordered.findIndex((c) => c.id === 'kongyin');
    const idxGplQueue = ordered.findIndex((c) => c.id === 'gaopingling');
    expect(idxGplQueue).toBeGreaterThan(idxKongyinQueue);
  });
});
