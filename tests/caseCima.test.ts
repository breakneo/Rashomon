import { describe, it, expect } from 'vitest';
import { ALL_CASE_CATALOG, CATALOG_BY_CATEGORY, CIMA_CASE, PLAYABLE_CASES } from '../src/cases';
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

const startCm = (): GameState => ({ ...createInitialGameState(CIMA_CASE), phase: 'playing' });
const clash = (s: GameState, a: string, b: string): GameState => applyClash(s, a, b, buildLocalProposal(s, a, b));

describe('郡县奇冤（新 5 阶 · 开源封顶压轴）：清 · 《刺马案》全量黄金标准、双同卡连锁与 TTS T5 队列校验', () => {
  it('元数据、同治九年秋江宁秋雨气候、权威史料（≥4 部）、反出戏词、古籍红格奏折与全 9 规则无死局校验全部通过', () => {
    expect(CIMA_CASE.id).toBe('cima');
    expect(CIMA_CASE.title).toBe('刺马案');
    expect(CIMA_CASE.category).toBe('junxian');
    expect(CIMA_CASE.difficultyTier).toBe(5);
    expect(CIMA_CASE.eraYear).toBe(1870);
    expect(CIMA_CASE.weatherTheme).toBe('autumn-rain');
    expect(CIMA_CASE.bgmTheme).toBe('cima-rain');
    expect(CIMA_CASE.candles).toBe(10);

    // 权威典籍 >= 4 部（清穆宗实录、清史稿·马新贻传、曾国藩郑敦谨案折原档、清稗类抄、十叶野闻与申报）
    expect(CIMA_CASE.historicalRecords.length).toBeGreaterThanOrEqual(4);
    const titles = CIMA_CASE.historicalRecords.map((r) => r.bookTitle).join(' ');
    expect(titles).toContain('清穆宗实录');
    expect(titles).toContain('清史稿·马新贻传');
    expect(titles).toContain('审明刺杀总督张文祥案折');
    expect(titles).toContain('清稗类抄');
    expect(titles).toContain('十叶野闻');
    expect(titles).toContain('申报');

    // 三人防线、锁档密证、物证 0 孤儿、孤儿证词卡 <= 2
    expect(CIMA_CASE.npcs.length).toBe(3);
    expect(CIMA_CASE.relatedFigures?.length).toBe(4);
    expect(CIMA_CASE.slips.length).toBe(12);
    expect(CIMA_CASE.evidences.length).toBe(3);
    expect(CIMA_CASE.contradictions.length).toBe(9);
    expect(CIMA_CASE.facts.length).toBe(4);

    for (const npc of CIMA_CASE.npcs) {
      expect(npc.confessFacts.length).toBe(1);
      expect(npc.secretUnlockFacts ?? []).toEqual([]);
      expect(npc.secretMotive.length).toBeGreaterThan(15);
    }

    const secretSlips = CIMA_CASE.slips.filter((s) => s.locked);
    expect(secretSlips.length).toBe(1);
    expect(secretSlips[0].id).toBe('cm_slip_c4_secret');
    expect(CIMA_CASE.contradictions.some((r) => r.pair.includes(secretSlips[0].id))).toBe(true);

    // 物证 0 孤儿 & 孤儿证词卡 <= 2
    const usedIds = new Set(CIMA_CASE.contradictions.flatMap((r) => r.pair));
    for (const ev of CIMA_CASE.evidences) {
      expect(usedIds.has(ev.id), `evidence ${ev.id} is orphan`).toBe(true);
    }
    const orphanSlips = CIMA_CASE.slips.filter((s) => !usedIds.has(s.id));
    expect(orphanSlips.length).toBeLessThanOrEqual(2);

    // 全卷文案严禁出戏词 & 真机 QA 四项硬门禁
    const fullText = JSON.stringify(CIMA_CASE);
    expect(fullText).not.toMatch(/AI|模型|系统|玩家|两段式|防卡关|假口供|假改口|作弊|强行圆谎/);
    expect(CIMA_CASE.mission.length).toBeLessThanOrEqual(24);
    for (const slot of CIMA_CASE.timeSlots) {
      expect(slot.label.length).toBeLessThanOrEqual(8);
      expect(slot.clock.length).toBeLessThanOrEqual(8);
    }
    const spokenFields = [
      ...CIMA_CASE.npcs.flatMap((n) => [n.confessText, n.secretUnlockText ?? '']),
      ...CIMA_CASE.slips.map((s) => s.originalText),
      ...CIMA_CASE.contradictions.flatMap((r) => [
        r.newText,
        r.fallbackDialogue,
        r.bluff?.newText ?? '',
        r.bluff?.fallbackDialogue ?? '',
      ]),
    ].filter(Boolean);
    for (const line of spokenFields) {
      expect(line, `台词不应带外层引号或括号舞台指示: ${line.slice(0, 24)}`).not.toMatch(/^[“”「」『』（）()]|[“”]$|[（(][^）)]*[）)]/);
    }

    // 案头自拟防撞案校验
    expect(checkDuplicateCasePrompt('晚清同治九年江宁张文祥刺杀两江总督马新贻刺马案').ok).toBe(false);
    expect(checkDuplicateCasePrompt('曾国藩郑敦谨复审张文祥刺马悬案').ok).toBe(false);

    // 古籍定稿系统清代红格奏折适配校验
    expect(resolveChronicleMaterial(CIMA_CASE)).toBe('qing');
    const endedSample = resolveVerdict(startCm(), {
      cm_f1: 'cm_f1_truth',
      cm_f2: 'cm_f2_truth',
      cm_f3: 'cm_f3_truth',
      cm_f4: 'cm_f4_truth',
    });
    const doc = assembleChronicle(endedSample);
    expect(doc.isCurated).toBe(true);
    expect(doc.material.id).toBe('qing');
    expect(doc.redGloss).toBe('着即严究');

    // 全 9 规则无死局图校验（含 2 组同卡改口连锁）
    const pool = buildAssetPoolFromCases(Object.values(PLAYABLE_CASES));
    const res = validateCaseGraph(CIMA_CASE, { assetPool: pool });
    expect(res.valid, `validateCaseGraph errors: ${res.errors.join('; ')}`).toBe(true);
    expect(res.metrics.reachableRuleIds).toHaveLength(9);
    expect(res.metrics.sameCardCascades.length).toBeGreaterThanOrEqual(2);
    expect(res.metrics.sameCardCascades).toContainEqual({
      preRuleId: 'cm-zhang-blade',
      revisedSlipId: 'cm_slip_z3',
      cascadeRuleId: 'cm-yu-y3-z3',
    });
    expect(res.metrics.sameCardCascades).toContainEqual({
      preRuleId: 'cm-yu-roster',
      revisedSlipId: 'cm_slip_y2',
      cascadeRuleId: 'cm-yu-y2-draft',
    });
    expect(res.metrics.minStepsToAllTruths).not.toBeNull();
    expect(res.metrics.minStepsToAllTruths!).toBeLessThanOrEqual(6);
  });

  it('新 5 阶双「同卡改口后才产生新破绽」连锁实证：连锁一破现场双人伪证闭环（z3 v1→v2 联杀 y3），连锁二同卡二次反杀（y2 v1→v2→v3）', () => {
    const s0 = startCm();

    // --- 连锁一：cm-zhang-blade -> cm_slip_z3 (v1→v2) -> cm-yu-y3-z3 ---
    // 未击穿前 [cm_slip_y3, cm_slip_z3] 正反序皆 miss（5 阶扣 1 烛）
    expect(findRule(s0, 'cm_slip_y3', 'cm_slip_z3')).toBeUndefined();
    expect(previewClash(s0, 'cm_slip_y3', 'cm_slip_z3').outcome).toBe('miss');
    expect(previewClash(s0, 'cm_slip_z3', 'cm_slip_y3').outcome).toBe('miss');
    const miss1 = clash(s0, 'cm_slip_y3', 'cm_slip_z3');
    expect(miss1.cutscene?.outcome).toBe('miss');
    expect(miss1.candles).toBe(9);

    // 击穿 cm-zhang-blade -> cm_slip_z3 翻版 v2 供出喻吉三回署刻意滞后使眼色放行 -> 精准反杀喻吉三 cm_slip_y3
    let s1 = clash(s0, 'cm_slip_z3', 'cm_ev_blade');
    expect(s1.cutscene?.outcome).toBe('hit');
    expect(s1.slips.find((x) => x.id === 'cm_slip_z3')!.version).toBe(2);
    expect(s1.slips.find((x) => x.id === 'cm_slip_z3')!.currentText).toContain('回署途中他本人更刻意滞后半箭地');
    expect(findRule(s1, 'cm_slip_y3', 'cm_slip_z3')?.id).toBe('cm-yu-y3-z3');
    s1 = clash(s1, 'cm_slip_y3', 'cm_slip_z3');
    expect(s1.cutscene?.outcome).toBe('hit');
    expect(s1.cutscene?.ruleId).toBe('cm-yu-y3-z3');
    expect(s1.slips.find((x) => x.id === 'cm_slip_y3')!.version).toBe(2);

    // --- 连锁二：cm-yu-roster (带 bluff) -> cm_slip_y2 (v1→v2) -> cm-yu-y2-draft (v2→v3) ---
    // 1) 未击穿前 [cm_slip_y2, cm_ev_draft] 正反序皆 miss
    expect(findRule(s0, 'cm_slip_y2', 'cm_ev_draft')).toBeUndefined();
    expect(previewClash(s0, 'cm_slip_y2', 'cm_ev_draft').outcome).toBe('miss');
    expect(previewClash(s0, 'cm_ev_draft', 'cm_slip_y2').outcome).toBe('miss');

    // 2) 若 cm-yu-roster 仅触发路线 B 假改口（bluff），后序连锁 cm-yu-y2-draft 绝不得提前解锁
    const afterBluff = clash(s0, 'cm_slip_y2', 'cm_ev_roster');
    expect(afterBluff.cutscene?.outcome).toBe('bluff');
    expect(afterBluff.bluffedRuleIds).toContain('cm-yu-roster');
    expect(afterBluff.usedRuleIds).not.toContain('cm-yu-roster');
    expect(previewClash(afterBluff, 'cm_slip_y2', 'cm_ev_draft').outcome).toBe('miss');

    // 3) 经张文祥反咬压松喻吉三口风后，真击穿 cm-yu-roster（y2 翻版 v2 退守“无人给银买凶、与清查厘金无关”），再用钱庄汇票底簿同卡二次反杀（y2 v2→v3）
    let s2 = clash(s0, 'cm_slip_z3', 'cm_ev_blade'); // 压低喻吉三口风 60->30
    s2 = clash(s2, 'cm_slip_y2', 'cm_ev_roster'); // R1b 真击穿 -> y2 v2
    expect(s2.cutscene?.outcome).toBe('hit');
    const y2v2 = s2.slips.find((x) => x.id === 'cm_slip_y2')!;
    expect(y2v2.version).toBe(2);
    expect(y2v2.currentText).toContain('压根没人给过他分文银子买命');

    expect(findRule(s2, 'cm_slip_y2', 'cm_ev_draft')?.id).toBe('cm-yu-y2-draft');
    s2 = clash(s2, 'cm_slip_y2', 'cm_ev_draft'); // R2b 同卡二次击穿 -> y2 v3
    expect(s2.cutscene?.outcome).toBe('hit');
    expect(s2.cutscene?.ruleId).toBe('cm-yu-y2-draft');
    const y2v3 = s2.slips.find((x) => x.id === 'cm_slip_y2')!;
    expect(y2v3.version).toBe(3);
    expect(y2v3.currentText).toContain('真正怀揣利刃当众刺杀总督的终归是游勇张文祥那悍匪一人逞凶');
    expect(s2.unlockedVersionIds).toContain('cm_f1_scapegoat');
  });

  it('新 5 阶路线 B 假改口（喻吉三 2 + 曹万春 1）：开局触发 bluff 与 bluff_hold，单局连踩全部 3 处假改口仍余 ≥3 烛拿 4/4 并可达 9/9 甲上', () => {
    const bluffRules = CIMA_CASE.contradictions.filter((r) => Boolean(r.bluff));
    expect(bluffRules.map((r) => `${r.speakerNpcId}:${r.id}`)).toEqual([
      'yujisan:cm-yu-roster',
      'yujisan:cm-yu-y1-draft',
      'caowanchun:cm-cao-draft',
    ]);
    // 预留后续 3.1 Flash TTS 1 音 2 用对齐检查
    for (const r of bluffRules) {
      expect(extractSpokenText(r.bluff!.newText).slice(0, 220)).toBe(
        extractSpokenText(r.bluff!.fallbackDialogue).slice(0, 220)
      );
    }

    // 1) 开局直攻喻吉三 -> 触发 bluff，原地重复触发 bluff_hold 防刷分
    let checkHold = startCm();
    expect(previewClash(checkHold, 'cm_slip_y2', 'cm_ev_roster').outcome).toBe('bluff');
    checkHold = clash(checkHold, 'cm_slip_y2', 'cm_ev_roster');
    expect(checkHold.cutscene?.outcome).toBe('bluff');
    expect(checkHold.cutscene?.bluffHint).toBeUndefined();
    expect(checkHold.cutscene?.newFacts).toHaveLength(0);
    expect(checkHold.npcs.find((n) => n.id === 'caowanchun')!.secretUnlocked).toBe(false);
    expect(previewClash(checkHold, 'cm_slip_y2', 'cm_ev_roster').outcome).toBe('bluff_hold');
    checkHold = clash(checkHold, 'cm_slip_y2', 'cm_ev_roster');
    expect(checkHold.cutscene?.outcome).toBe('bluff_hold');
    expect(checkHold.npcs.find((n) => n.id === 'yujisan')!.crack).toBe(35);

    // 2) 单局连踩全部 3 处假改口 -> 0 烛免费击穿 -> 4/4 真相余 5 烛（>=3），继清全 9/9 仍余 1 烛
    let s = startCm();
    s = clash(s, 'cm_slip_c1', 'cm_ev_draft'); // bluff #1 (曹万春 guard 60->50, crack 15->30)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'cm_slip_y2', 'cm_ev_roster'); // bluff #2 (喻吉三 guard 60->50, crack 20->35)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'cm_slip_y1', 'cm_ev_draft'); // bluff #3 (喻吉三 guard 50->40<=45, crack 35->50>=45，破门槛)
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.bluffedRuleIds).toEqual(['cm-cao-draft', 'cm-yu-roster', 'cm-yu-y1-draft']);
    expect(s.candles).toBe(7);

    // 0 烛免费击穿喻吉三 y2 -> 反咬砸穿曹万春口风 50->20 解锁官靴夹底密笺
    const ruleY2 = CIMA_CASE.contradictions.find((r) => r.id === 'cm-yu-roster')!;
    expect(isBluffBlocked(ruleY2, s.npcs.find((n) => n.id === 'yujisan')!, 5)).toBe(false);
    s = clash(s, 'cm_slip_y2', 'cm_ev_roster');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.npcs.find((n) => n.id === 'caowanchun')!.secretUnlocked).toBe(true);
    expect(factStatus(s, 'cm_f3')).toBe('open'); // 密档不白送 cm_f3

    // 0 烛免费击穿喻吉三 y1 & 曹万春 c1
    s = clash(s, 'cm_slip_y1', 'cm_ev_draft');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    s = clash(s, 'cm_slip_c1', 'cm_ev_draft');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(factStatus(s, 'cm_f3')).toBe('proven');

    // 审曹万春密档 & 张文祥 z3 -> 4/4 真相齐备，余 5 烛（>= 3）
    s = clash(s, 'cm_slip_c3', 'cm_slip_c4_secret');
    expect(factStatus(s, 'cm_f4')).toBe('proven');
    s = clash(s, 'cm_slip_z3', 'cm_ev_blade');
    expect(factStatus(s, 'cm_f1')).toBe('proven');
    expect(s.candles).toBe(5);

    // 继清余下 4 条规则（含双同卡连锁 cm-yu-y3-z3 与 cm-yu-y2-draft）至 9/9 全勘破，仍余 1 烛！
    s = clash(s, 'cm_slip_y3', 'cm_slip_z3');
    s = clash(s, 'cm_slip_z2', 'cm_slip_c2');
    s = clash(s, 'cm_slip_y2', 'cm_ev_draft');
    s = clash(s, 'cm_slip_y4', 'cm_slip_c4_secret');
    expect(s.candles).toBe(1);
    expect(s.usedRuleIds).toHaveLength(9);

    const fullTruth = resolveVerdict(s, {
      cm_f1: 'cm_f1_truth',
      cm_f2: 'cm_f2_truth',
      cm_f3: 'cm_f3_truth',
      cm_f4: 'cm_f4_truth',
    });
    expect(fullTruth.ending?.id).toBe('truth');
    expect(fullTruth.ending?.rulesCleared).toBe(9);
    expect(fullTruth.ending?.grade).toBe('甲上 · 纤毫毕现');
    const share = buildShareText(fullTruth);
    expect(share).toContain('《刺马案》');
    expect(share).toContain('🔎 疑窦勘破：9/9（100%）');
  });

  it('三人防线独立铁律：跳过张文祥、喻吉三或曹万春任意一人，均无法拿齐 4/4 真相', () => {
    // 场景 A：跳过张文祥 -> cm_f1 永远无法查实（仅有替罪羊说法）
    let skipZhang = startCm();
    skipZhang = clash(skipZhang, 'cm_slip_y2', 'cm_ev_roster'); // bluff
    skipZhang = clash(skipZhang, 'cm_slip_y1', 'cm_ev_draft'); // bluff -> 破喻吉三门槛
    skipZhang = clash(skipZhang, 'cm_slip_y2', 'cm_ev_roster'); // hit -> 解锁曹万春密档
    skipZhang = clash(skipZhang, 'cm_slip_y2', 'cm_ev_draft'); // hit -> 同卡连锁，解 cm_f1_scapegoat
    skipZhang = clash(skipZhang, 'cm_slip_c1', 'cm_ev_draft'); // hit -> 曹万春直接击穿
    skipZhang = clash(skipZhang, 'cm_slip_c3', 'cm_slip_c4_secret'); // hit -> 曹万春招供
    skipZhang = clash(skipZhang, 'cm_slip_y4', 'cm_slip_c4_secret'); // hit -> 喻吉三招供
    expect(skipZhang.npcs.find((n) => n.id === 'yujisan')!.confessed).toBe(true);
    expect(skipZhang.npcs.find((n) => n.id === 'caowanchun')!.confessed).toBe(true);
    expect(skipZhang.npcs.find((n) => n.id === 'zhangwenxiang')!.confessed).toBe(false);
    expect(factStatus(skipZhang, 'cm_f1')).not.toBe('proven');
    expect(skipZhang.unlockedVersionIds).not.toContain('cm_f1_truth');

    // 场景 B：跳过曹万春 -> cm_f3 永远无法查实（即便密档已解锁且张文祥/喻吉三均招供）
    let skipCao = startCm();
    skipCao = clash(skipCao, 'cm_slip_z3', 'cm_ev_blade'); // 反咬喻吉三
    skipCao = clash(skipCao, 'cm_slip_z2', 'cm_slip_c2'); // 张文祥招供 + 反咬曹万春解锁密档
    skipCao = clash(skipCao, 'cm_slip_y2', 'cm_ev_roster'); // 喻吉三直接 hit
    skipCao = clash(skipCao, 'cm_slip_y2', 'cm_ev_draft'); // 同卡连锁 hit
    skipCao = clash(skipCao, 'cm_slip_y4', 'cm_slip_c4_secret'); // 喻吉三招供
    expect(skipCao.npcs.find((n) => n.id === 'zhangwenxiang')!.confessed).toBe(true);
    expect(skipCao.npcs.find((n) => n.id === 'yujisan')!.confessed).toBe(true);
    expect(skipCao.npcs.find((n) => n.id === 'caowanchun')!.secretUnlocked).toBe(true);
    expect(skipCao.npcs.find((n) => n.id === 'caowanchun')!.confessed).toBe(false);
    expect(factStatus(skipCao, 'cm_f3')).toBe('open');

    // 场景 C：跳过喻吉三 -> cm_f2 永远无法查实
    let skipYu = startCm();
    skipYu = clash(skipYu, 'cm_slip_z3', 'cm_ev_blade');
    skipYu = clash(skipYu, 'cm_slip_z2', 'cm_slip_c2'); // 张文祥招供 + 解锁曹万春密档
    skipYu = clash(skipYu, 'cm_slip_c1', 'cm_ev_draft'); // 曹万春直接 hit
    skipYu = clash(skipYu, 'cm_slip_c3', 'cm_slip_c4_secret'); // 曹万春招供
    expect(skipYu.npcs.find((n) => n.id === 'zhangwenxiang')!.confessed).toBe(true);
    expect(skipYu.npcs.find((n) => n.id === 'caowanchun')!.confessed).toBe(true);
    expect(skipYu.npcs.find((n) => n.id === 'yujisan')!.confessed).toBe(false);
    expect(factStatus(skipYu, 'cm_f2')).toBe('open');
  });

  it('五种结局（truth / scapegoat / curved / sealed / partial）100% 真实对局可达，0 查证全官方判 sealed', () => {
    const zeroOfficial = resolveVerdict(startCm(), {
      cm_f1: 'cm_f1_official',
      cm_f2: 'cm_f2_official',
      cm_f3: 'cm_f3_official',
      cm_f4: 'cm_f4_official',
    });
    expect(zeroOfficial.ending?.id).toBe('sealed');

    let s = startCm();
    s = clash(s, 'cm_slip_z3', 'cm_ev_blade'); // cm_f1_truth + 压低喻吉三口风
    s = clash(s, 'cm_slip_y2', 'cm_ev_roster'); // cm_f2_truth + 解锁曹万春密档
    s = clash(s, 'cm_slip_y2', 'cm_ev_draft'); // 同卡连锁 -> cm_f1_scapegoat
    s = clash(s, 'cm_slip_c1', 'cm_ev_draft'); // cm_f3_truth
    s = clash(s, 'cm_slip_c3', 'cm_slip_c4_secret'); // cm_f4_truth

    expect(
      resolveVerdict(s, {
        cm_f1: 'cm_f1_truth',
        cm_f2: 'cm_f2_truth',
        cm_f3: 'cm_f3_truth',
        cm_f4: 'cm_f4_truth',
      }).ending?.id
    ).toBe('truth');

    expect(s.unlockedVersionIds).toContain('cm_f1_scapegoat');
    expect(
      resolveVerdict(s, {
        cm_f1: 'cm_f1_scapegoat',
        cm_f2: 'cm_f2_truth',
        cm_f3: 'cm_f3_truth',
        cm_f4: 'doubt',
      }).ending?.id
    ).toBe('scapegoat');

    expect(
      resolveVerdict(s, {
        cm_f1: 'cm_f1_official',
        cm_f2: 'cm_f2_official',
        cm_f3: 'cm_f3_official',
        cm_f4: 'cm_f4_official',
      }).ending?.id
    ).toBe('curved');

    expect(
      resolveVerdict(s, {
        cm_f1: 'cm_f1_truth',
        cm_f2: 'cm_f2_truth',
        cm_f3: 'doubt',
        cm_f4: 'doubt',
      }).ending?.id
    ).toBe('partial');
  });

  it('32 张 cm_ 美术图、专属 BGM 与满编 50/50 3.1 Flash TTS 物理 MP3 齐备（每条 > 5KB、零假路径）', async () => {
    const fsModuleName = 'node:fs';
    const fsMod = (await import(/* @vite-ignore */ fsModuleName)) as {
      existsSync: (p: URL) => boolean;
      statSync: (p: URL) => { size: number };
    };
    const artKeys = new Set<string>([
      CIMA_CASE.backdropKey || 'cm_cover',
      ...CIMA_CASE.openingShots.map((x) => x.artKey),
      ...CIMA_CASE.timeSlots.map((x) => x.artKey),
      ...CIMA_CASE.evidences.map((x) => x.artKey),
      ...(CIMA_CASE.relatedFigures || []).map((x) => x.portraitKey),
      ...Object.values(CIMA_CASE.endings).map((x) => x.artKey),
      ...CIMA_CASE.npcs.flatMap((n) => ['calm', 'guarded', 'sweating', 'broken'].map((m) => `${n.portraitKey}_${m}`)),
    ]);
    expect(artKeys.size).toBe(32);
    for (const key of artKeys) {
      expect(key).toMatch(/^cm_/);
      const fileUrl = new URL(`../public/art/${key}.jpg`, import.meta.url);
      expect(fsMod.existsSync(fileUrl), `missing art file: ${key}.jpg`).toBe(true);
      expect(fsMod.statSync(fileUrl).size, `art file too small: ${key}.jpg`).toBeGreaterThan(8000);
    }

    const bgmUrl = new URL('../public/audio/bgm/bgm_cima.mp3', import.meta.url);
    expect(fsMod.existsSync(bgmUrl), 'missing bgm_cima.mp3').toBe(true);
    expect(fsMod.statSync(bgmUrl).size).toBeGreaterThan(100_000);

    // 满编 50/50 条 3.1 Flash TTS 语音须与物理 MP3 一一对应（每条 > 5KB），杜绝假路径
    for (const s of CIMA_CASE.slips.filter((x) => !x.locked)) {
      const url = voiceEngine.resolveStaticUrl({ npcId: s.npcId, text: s.originalText });
      expect(url, `missing cima slip voice: ${s.id}`).toMatch(/^\/audio\/voice\/cm_.*\.mp3$/);
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `missing cima mp3: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `cima mp3 too small: ${url}`).toBeGreaterThan(5000);
    }
    const openingUrl = voiceEngine.resolveStaticUrl({
      npcId: 'narrator',
      text: 'x',
      cutsceneKey: `${CIMA_CASE.id}:opening:0`,
    });
    expect(openingUrl).toBe('/audio/voice/cm_nar_open_0.mp3');
    const endingUrl = voiceEngine.resolveStaticUrl({
      npcId: 'narrator',
      text: 'x',
      cutsceneKey: `${CIMA_CASE.id}:ending:truth`,
    });
    expect(endingUrl).toBe('/audio/voice/cm_nar_end_truth.mp3');
    const cmMappedUrls = new Set(
      [...Object.values(STATIC_VOICE_MAP), ...Object.values(STATIC_CUTSCENE_VOICE_MAP)].filter(
        (u) => u.includes('/cm_') || u.includes('cima')
      )
    );
    expect(cmMappedUrls.size).toBeGreaterThanOrEqual(50);
    for (const url of cmMappedUrls) {
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `phantom cm voice url: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `cm voice file too small: ${url}`).toBeGreaterThan(5000);
    }
  });

  it('四大门类一二阶配额 ≤2、郡县奇冤按阶梯排序校验，以及新 5 阶 TTS 优先队列校验', () => {
    for (const cat of CASE_CATEGORIES) {
      const list = CATALOG_BY_CATEGORY[cat.id];
      expect(list.filter((c) => c.difficultyTier === 1).length).toBeLessThanOrEqual(MAX_TIER1_PER_CATEGORY);
      expect(list.filter((c) => c.difficultyTier === 2).length).toBeLessThanOrEqual(MAX_TIER2_PER_CATEGORY);
    }

    const junxian = CATALOG_BY_CATEGORY.junxian;
    const idxYnw = junxian.findIndex((c) => c.id === 'yangnaiwu');
    const idxCm = junxian.findIndex((c) => c.id === 'cima');
    expect(idxCm).toBeGreaterThan(idxYnw); // 新 5 阶排在 4 阶杨乃武之后
    expect(ALL_CASE_CATALOG.some((c) => c.id === 'cima')).toBe(true);

    // TTS 锁定模型与 50 条定编作业（3 证人声线互异且区别于 Algenib 旁白）
    expect(LOCKED_MODEL).toBe('gemini-3.1-flash-tts-preview');
    const cmVoices = CIMA_CASE.npcs.map((n) => ROLE_ACTING[n.id]?.voice);
    expect(new Set(cmVoices).size).toBe(3);
    for (const v of cmVoices) {
      expect(v).toBeTruthy();
      expect(v).not.toBe(ROLE_ACTING.narrator.voice);
    }
    const cmJobs = buildJobsForCase(CIMA_CASE, STATIC_VOICE_MAP, STATIC_CUTSCENE_VOICE_MAP);
    expect(cmJobs).toHaveLength(50);

    // TTS 优先队列：cima 自动排入新 5 阶队列（位于全部 4 阶卷宗之后）
    const ordered = orderCasesForTtsQueue(Object.values(PLAYABLE_CASES));
    const idxYnwQueue = ordered.findIndex((c) => c.id === 'yangnaiwu');
    const idxCmQueue = ordered.findIndex((c) => c.id === 'cima');
    expect(idxCmQueue).toBeGreaterThan(idxYnwQueue);
  });
});
