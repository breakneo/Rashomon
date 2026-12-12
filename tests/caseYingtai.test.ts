import { describe, it, expect } from 'vitest';
import { ALL_CASE_CATALOG, CATALOG_BY_CATEGORY, PLAYABLE_CASES, YINGTAI_CASE } from '../src/cases';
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
import {
  LOCKED_MODEL,
  ROLE_ACTING,
  buildJobsForCase,
  orderCasesForTtsQueue,
} from '../scripts/remake_cases4_7_31flash.mjs';

const startYt = (): GameState => ({ ...createInitialGameState(YINGTAI_CASE), phase: 'playing' });
const clash = (s: GameState, a: string, b: string): GameState => applyClash(s, a, b, buildLocalProposal(s, a, b));

describe('易鼎秘档（新 3 阶）：清 · 《瀛台暴崩案》全量黄金标准、同卡连锁与 TTS 队列校验', () => {
  it('元数据、光绪三十四年冷雨气候、权威典籍（≥4 部）、反出戏词与全 9 规则无死局校验全部通过', () => {
    expect(YINGTAI_CASE.id).toBe('yingtai');
    expect(YINGTAI_CASE.title).toBe('瀛台暴崩案');
    expect(YINGTAI_CASE.category).toBe('yiding');
    expect(YINGTAI_CASE.difficultyTier).toBe(3);
    expect(YINGTAI_CASE.eraYear).toBe(1908);
    expect(YINGTAI_CASE.weatherTheme).toBe('autumn-rain');
    expect(YINGTAI_CASE.bgmTheme).toBe('yingtai-rain');
    expect(YINGTAI_CASE.candles).toBe(10);

    // 权威典籍 >= 4 部（清史稿·德宗本纪、崇陵传信录、诊治光绪帝秘记、清宫御医药档/清代宫廷医案）
    expect(YINGTAI_CASE.historicalRecords.length).toBeGreaterThanOrEqual(4);
    const titles = YINGTAI_CASE.historicalRecords.map((r) => r.bookTitle).join(' ');
    expect(titles).toContain('清史稿·德宗本纪');
    expect(titles).toContain('崇陵传信录');
    expect(titles).toContain('诊治光绪帝秘记');
    expect(titles).toContain('清宫御医药档');
    expect(titles).toContain('清代宫廷医案');

    // 三人防线、锁档密证、物证 0 孤儿、孤儿证词卡 <= 2
    expect(YINGTAI_CASE.npcs.length).toBe(3);
    expect(YINGTAI_CASE.relatedFigures?.length).toBe(4);
    expect(YINGTAI_CASE.slips.length).toBe(12);
    expect(YINGTAI_CASE.evidences.length).toBe(3);
    expect(YINGTAI_CASE.contradictions.length).toBe(9);
    expect(YINGTAI_CASE.facts.length).toBe(4);

    for (const npc of YINGTAI_CASE.npcs) {
      expect(npc.confessFacts.length).toBe(1);
      expect(npc.secretUnlockFacts ?? []).toEqual([]);
      expect(npc.secretMotive.length).toBeGreaterThan(15);
    }

    const secretSlips = YINGTAI_CASE.slips.filter((s) => s.locked);
    expect(secretSlips.length).toBe(1);
    expect(secretSlips[0].id).toBe('yt_slip_y4_secret');
    expect(YINGTAI_CASE.contradictions.some((r) => r.pair.includes(secretSlips[0].id))).toBe(true);

    // 物证 0 孤儿 & 孤儿证词卡 <= 2
    const usedIds = new Set(YINGTAI_CASE.contradictions.flatMap((r) => r.pair));
    for (const ev of YINGTAI_CASE.evidences) {
      expect(usedIds.has(ev.id), `evidence ${ev.id} is orphan`).toBe(true);
    }
    const orphanSlips = YINGTAI_CASE.slips.filter((s) => !usedIds.has(s.id));
    expect(orphanSlips.length).toBeLessThanOrEqual(2);

    // 全卷文案严禁出戏词
    const fullText = JSON.stringify(YINGTAI_CASE);
    expect(fullText).not.toMatch(/AI|模型|系统|玩家|两段式|防卡关|假口供|假改口|作弊|强行圆谎/);

    // 案头自拟防撞案校验
    expect(checkDuplicateCasePrompt('清光绪三十四年瀛台暴崩案光绪帝砒霜毒死').ok).toBe(false);
    expect(checkDuplicateCasePrompt('光绪帝塌喇中毒涵元殿暴崩').ok).toBe(false);

    // 全 9 规则无死局图校验（且必含同卡改口连锁）
    const pool = buildAssetPoolFromCases(Object.values(PLAYABLE_CASES));
    const res = validateCaseGraph(YINGTAI_CASE, { assetPool: pool });
    expect(res.valid, `validateCaseGraph errors: ${res.errors.join('; ')}`).toBe(true);
    expect(res.metrics.reachableRuleIds).toHaveLength(9);
    expect(res.metrics.sameCardCascades.length).toBeGreaterThanOrEqual(1);
    expect(res.metrics.sameCardCascades).toContainEqual({
      preRuleId: 'yt-cui-tally',
      revisedSlipId: 'yt_slip_c2',
      cascadeRuleId: 'yt-cui-c2-bowl',
    });
    expect(res.metrics.minStepsToAllTruths).not.toBeNull();
    expect(res.metrics.minStepsToAllTruths!).toBeLessThanOrEqual(6);
  });

  it('新 3 阶核心：「同卡改口后才产生新破绽」连锁反应（yt-cui-tally -> yt_slip_c2 v1→v2 -> yt-cui-c2-bowl v2→v3）严谨运行', () => {
    // 1) 未击穿 yt-cui-tally 前，点选 [yt_slip_c2, yt_ev_bowl] 正反序均走常规问偏 miss（扣 1 烛）
    const s0 = startYt();
    expect(findRule(s0, 'yt_slip_c2', 'yt_ev_bowl')).toBeUndefined();
    expect(previewClash(s0, 'yt_slip_c2', 'yt_ev_bowl').outcome).toBe('miss');
    expect(previewClash(s0, 'yt_ev_bowl', 'yt_slip_c2').outcome).toBe('miss');
    const missRes = clash(s0, 'yt_slip_c2', 'yt_ev_bowl');
    expect(missRes.cutscene?.outcome).toBe('miss');
    expect(missRes.candles).toBe(9);

    // 2) 若 yt-cui-tally 仅触发路线 B 假改口（bluff）而未真击穿，后序连锁 yt-cui-c2-bowl 绝不得提前解锁
    const afterBluff = clash(s0, 'yt_slip_c2', 'yt_ev_tally');
    expect(afterBluff.cutscene?.outcome).toBe('bluff');
    expect(afterBluff.bluffedRuleIds).toContain('yt-cui-tally');
    expect(afterBluff.usedRuleIds).not.toContain('yt-cui-tally');
    expect(previewClash(afterBluff, 'yt_slip_c2', 'yt_ev_bowl').outcome).toBe('miss');

    // 3) 先用小德禄反咬压松崔玉贵口风，再真击穿 yt-cui-tally（yt_slip_c2 翻版至 v2 辩称塌喇净甜无毒），随即同卡反杀 yt-cui-c2-bowl（v2 -> v3）
    let s = startYt();
    s = clash(s, 'yt_slip_d2', 'yt_ev_tally'); // 反咬崔玉贵，guard 60->30
    s = clash(s, 'yt_slip_c2', 'yt_ev_tally'); // 真击穿 R1 -> yt_slip_c2 翻版 v2
    expect(s.cutscene?.outcome).toBe('hit');
    const slipV2 = s.slips.find((x) => x.id === 'yt_slip_c2')!;
    expect(slipV2.version).toBe(2);
    expect(slipV2.currentText).toContain('净甜无毒');

    expect(findRule(s, 'yt_slip_c2', 'yt_ev_bowl')?.id).toBe('yt-cui-c2-bowl');
    expect(previewClash(s, 'yt_slip_c2', 'yt_ev_bowl').outcome).toBe('hit');
    s = clash(s, 'yt_slip_c2', 'yt_ev_bowl'); // 连锁击穿 R2 -> 同卡 yt_slip_c2 翻版 v3
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.ruleId).toBe('yt-cui-c2-bowl');
    const slipV3 = s.slips.find((x) => x.id === 'yt_slip_c2')!;
    expect(slipV3.version).toBe(3);
    expect(slipV3.currentText).toContain('砒霜烈毒');
    expect(s.unlockedVersionIds).toContain('yt_f3_scapegoat');
  });

  it('新 3 阶路线 B 假改口（崔玉贵 2 + 陈秉钧 1）：开局触发 bluff 与 bluff_hold，单局连踩全部 3 处假改口仍余 ≥3 烛拿 4/4 并可达 9/9 甲上', () => {
    const bluffRules = YINGTAI_CASE.contradictions.filter((r) => Boolean(r.bluff));
    expect(bluffRules.map((r) => `${r.speakerNpcId}:${r.id}`)).toEqual([
      'cuiyugui:yt-cui-tally',
      'cuiyugui:yt-cui-pulse',
      'chenbingjun:yt-chen-pulse',
    ]);
    // 预留后续 3.1 Flash TTS 1 音 2 用对齐检查
    for (const r of bluffRules) {
      expect(extractSpokenText(r.bluff!.newText).slice(0, 220)).toBe(
        extractSpokenText(r.bluff!.fallbackDialogue).slice(0, 220)
      );
    }

    // 1) 开局直攻崔玉贵 -> 触发 bluff，原地重复触发 bluff_hold 防刷分
    let checkHold = startYt();
    expect(previewClash(checkHold, 'yt_slip_c2', 'yt_ev_tally').outcome).toBe('bluff');
    checkHold = clash(checkHold, 'yt_slip_c2', 'yt_ev_tally');
    expect(checkHold.cutscene?.outcome).toBe('bluff');
    expect(checkHold.cutscene?.bluffHint).toBeUndefined();
    expect(checkHold.cutscene?.newFacts).toHaveLength(0);
    expect(checkHold.npcs.find((n) => n.id === 'chenbingjun')!.secretUnlocked).toBe(false);
    expect(previewClash(checkHold, 'yt_slip_c2', 'yt_ev_tally').outcome).toBe('bluff_hold');
    checkHold = clash(checkHold, 'yt_slip_c2', 'yt_ev_tally');
    expect(checkHold.cutscene?.outcome).toBe('bluff_hold');
    expect(checkHold.npcs.find((n) => n.id === 'cuiyugui')!.crack).toBe(35);

    // 2) 单局连踩全部 3 处假改口 -> 0 烛免费击穿 -> 4/4 真相余 5 烛（>=3），继清全 9/9 仍余 1 烛
    let s = startYt();
    s = clash(s, 'yt_slip_y1', 'yt_ev_pulse'); // bluff #1 (陈秉钧 guard 60->50, crack 15->30)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'yt_slip_c2', 'yt_ev_tally'); // bluff #2 (崔玉贵 guard 60->50, crack 20->35)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'yt_slip_c1', 'yt_ev_pulse'); // bluff #3 (崔玉贵 guard 50->40<=45, crack 35->50>=45，破门槛)
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.bluffedRuleIds).toEqual(['yt-chen-pulse', 'yt-cui-tally', 'yt-cui-pulse']);
    expect(s.candles).toBe(7);

    // 0 烛免费击穿崔玉贵 c2 -> 反咬砸穿陈秉钧口风 50->20 解锁《十月十九日涵元殿急诊异症私录脉案》
    const ruleC2 = YINGTAI_CASE.contradictions.find((r) => r.id === 'yt-cui-tally')!;
    expect(isBluffBlocked(ruleC2, s.npcs.find((n) => n.id === 'cuiyugui')!, 3)).toBe(false);
    s = clash(s, 'yt_slip_c2', 'yt_ev_tally');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.npcs.find((n) => n.id === 'chenbingjun')!.secretUnlocked).toBe(true);
    expect(factStatus(s, 'yt_f2')).toBe('open'); // 密档不白送 yt_f2

    // 0 烛免费击穿崔玉贵 c1 & 陈秉钧 y1
    s = clash(s, 'yt_slip_c1', 'yt_ev_pulse');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    s = clash(s, 'yt_slip_y1', 'yt_ev_pulse');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(factStatus(s, 'yt_f2')).toBe('proven');

    // 审陈秉钧密档 & 小德禄 d2 -> 4/4 真相齐备，余 5 烛（>= 3）
    s = clash(s, 'yt_slip_y3', 'yt_slip_y4_secret');
    expect(factStatus(s, 'yt_f4')).toBe('proven');
    s = clash(s, 'yt_slip_d2', 'yt_ev_tally');
    expect(factStatus(s, 'yt_f3')).toBe('proven');
    expect(s.candles).toBe(5);

    // 继清余下 4 条规则（含同卡二次改口连锁 yt-cui-c2-bowl）至 9/9 全勘破，仍余 1 烛！
    s = clash(s, 'yt_slip_d3', 'yt_ev_bowl');
    s = clash(s, 'yt_slip_c2', 'yt_ev_bowl');
    s = clash(s, 'yt_slip_c3', 'yt_slip_d4');
    s = clash(s, 'yt_slip_c4', 'yt_slip_y4_secret');
    expect(s.candles).toBe(1);
    expect(s.usedRuleIds).toHaveLength(9);

    const fullTruth = resolveVerdict(s, {
      yt_f1: 'yt_f1_truth',
      yt_f2: 'yt_f2_truth',
      yt_f3: 'yt_f3_truth',
      yt_f4: 'yt_f4_truth',
    });
    expect(fullTruth.ending?.id).toBe('truth');
    expect(fullTruth.ending?.rulesCleared).toBe(9);
    expect(fullTruth.ending?.grade).toBe('甲上 · 纤毫毕现');
    const share = buildShareText(fullTruth);
    expect(share).toContain('《瀛台暴崩案》');
    expect(share).toContain('🔎 疑窦勘破：9/9（100%）');
  });

  it('三人防线独立铁律：跳过小德禄、崔玉贵或陈秉钧任意一人，均无法拿齐 4/4 真相', () => {
    // 场景 A：跳过小德禄 -> yt_f3 永远无法查实（仅有替罪羊说法）
    let skipDe = startYt();
    skipDe = clash(skipDe, 'yt_slip_c2', 'yt_ev_tally'); // bluff
    skipDe = clash(skipDe, 'yt_slip_c1', 'yt_ev_pulse'); // bluff -> 破崔玉贵门槛
    skipDe = clash(skipDe, 'yt_slip_c2', 'yt_ev_tally'); // hit -> 解锁陈秉钧密档
    skipDe = clash(skipDe, 'yt_slip_c2', 'yt_ev_bowl'); // hit -> 同卡连锁，解 yt_f3_scapegoat
    skipDe = clash(skipDe, 'yt_slip_y1', 'yt_ev_pulse'); // hit -> 陈秉钧直接击穿
    skipDe = clash(skipDe, 'yt_slip_y3', 'yt_slip_y4_secret'); // hit -> 陈秉钧招供
    skipDe = clash(skipDe, 'yt_slip_c4', 'yt_slip_y4_secret'); // hit -> 崔玉贵招供
    expect(skipDe.npcs.find((n) => n.id === 'cuiyugui')!.confessed).toBe(true);
    expect(skipDe.npcs.find((n) => n.id === 'chenbingjun')!.confessed).toBe(true);
    expect(skipDe.npcs.find((n) => n.id === 'xiaodelu')!.confessed).toBe(false);
    expect(factStatus(skipDe, 'yt_f3')).not.toBe('proven');
    expect(skipDe.unlockedVersionIds).not.toContain('yt_f3_truth');

    // 场景 B：跳过陈秉钧 -> yt_f2 永远无法查实（即便密档已解锁且小德禄/崔玉贵均招供）
    let skipChen = startYt();
    skipChen = clash(skipChen, 'yt_slip_d2', 'yt_ev_tally'); // 反咬崔玉贵
    skipChen = clash(skipChen, 'yt_slip_d3', 'yt_ev_bowl'); // 小德禄招供 + 反咬陈秉钧解锁密档
    skipChen = clash(skipChen, 'yt_slip_c2', 'yt_ev_tally'); // 崔玉贵直接 hit
    skipChen = clash(skipChen, 'yt_slip_c2', 'yt_ev_bowl'); // 同卡连锁 hit
    skipChen = clash(skipChen, 'yt_slip_c4', 'yt_slip_y4_secret'); // 崔玉贵招供
    expect(skipChen.npcs.find((n) => n.id === 'xiaodelu')!.confessed).toBe(true);
    expect(skipChen.npcs.find((n) => n.id === 'cuiyugui')!.confessed).toBe(true);
    expect(skipChen.npcs.find((n) => n.id === 'chenbingjun')!.secretUnlocked).toBe(true);
    expect(skipChen.npcs.find((n) => n.id === 'chenbingjun')!.confessed).toBe(false);
    expect(factStatus(skipChen, 'yt_f2')).toBe('open');

    // 场景 C：跳过崔玉贵 -> yt_f1 永远无法查实
    let skipCui = startYt();
    skipCui = clash(skipCui, 'yt_slip_d2', 'yt_ev_tally');
    skipCui = clash(skipCui, 'yt_slip_d3', 'yt_ev_bowl'); // 小德禄招供 + 解锁陈秉钧密档
    skipCui = clash(skipCui, 'yt_slip_y1', 'yt_ev_pulse'); // 陈秉钧直接 hit
    skipCui = clash(skipCui, 'yt_slip_y3', 'yt_slip_y4_secret'); // 陈秉钧招供
    expect(skipCui.npcs.find((n) => n.id === 'xiaodelu')!.confessed).toBe(true);
    expect(skipCui.npcs.find((n) => n.id === 'chenbingjun')!.confessed).toBe(true);
    expect(skipCui.npcs.find((n) => n.id === 'cuiyugui')!.confessed).toBe(false);
    expect(factStatus(skipCui, 'yt_f1')).toBe('open');
  });

  it('五种结局（truth / scapegoat / curved / sealed / partial）100% 真实对局可达，0 查证全官方判 sealed', () => {
    const zeroOfficial = resolveVerdict(startYt(), {
      yt_f1: 'yt_f1_official',
      yt_f2: 'yt_f2_official',
      yt_f3: 'yt_f3_official',
      yt_f4: 'yt_f4_official',
    });
    expect(zeroOfficial.ending?.id).toBe('sealed');

    let s = startYt();
    s = clash(s, 'yt_slip_d2', 'yt_ev_tally'); // yt_f3_truth + 压低崔玉贵口风
    s = clash(s, 'yt_slip_c2', 'yt_ev_tally'); // yt_f1_truth + 解锁陈秉钧密档
    s = clash(s, 'yt_slip_c2', 'yt_ev_bowl'); // 同卡连锁 -> yt_f3_scapegoat
    s = clash(s, 'yt_slip_y1', 'yt_ev_pulse'); // yt_f2_truth
    s = clash(s, 'yt_slip_y3', 'yt_slip_y4_secret'); // yt_f4_truth

    expect(
      resolveVerdict(s, {
        yt_f1: 'yt_f1_truth',
        yt_f2: 'yt_f2_truth',
        yt_f3: 'yt_f3_truth',
        yt_f4: 'yt_f4_truth',
      }).ending?.id
    ).toBe('truth');

    expect(s.unlockedVersionIds).toContain('yt_f3_scapegoat');
    expect(
      resolveVerdict(s, {
        yt_f1: 'yt_f1_truth',
        yt_f2: 'yt_f2_truth',
        yt_f3: 'yt_f3_scapegoat',
        yt_f4: 'doubt',
      }).ending?.id
    ).toBe('scapegoat');

    expect(
      resolveVerdict(s, {
        yt_f1: 'yt_f1_official',
        yt_f2: 'yt_f2_official',
        yt_f3: 'yt_f3_official',
        yt_f4: 'yt_f4_official',
      }).ending?.id
    ).toBe('curved');

    expect(
      resolveVerdict(s, {
        yt_f1: 'yt_f1_truth',
        yt_f2: 'yt_f2_truth',
        yt_f3: 'doubt',
        yt_f4: 'doubt',
      }).ending?.id
    ).toBe('partial');
  });

  it('32 张 yt_ 美术图与专属 BGM 物理齐备，且无假语音路径写入 staticVoiceMap（保持自然静默）', async () => {
    const fsModuleName = 'node:fs';
    const fsMod = (await import(/* @vite-ignore */ fsModuleName)) as {
      existsSync: (p: URL) => boolean;
      statSync: (p: URL) => { size: number };
    };
    const artKeys = new Set<string>([
      YINGTAI_CASE.backdropKey || 'yt_cover',
      ...YINGTAI_CASE.openingShots.map((x) => x.artKey),
      ...YINGTAI_CASE.timeSlots.map((x) => x.artKey),
      ...YINGTAI_CASE.evidences.map((x) => x.artKey),
      ...(YINGTAI_CASE.relatedFigures || []).map((x) => x.portraitKey),
      ...Object.values(YINGTAI_CASE.endings).map((x) => x.artKey),
      ...YINGTAI_CASE.npcs.flatMap((n) => ['calm', 'guarded', 'sweating', 'broken'].map((m) => `${n.portraitKey}_${m}`)),
    ]);
    expect(artKeys.size).toBe(32);
    for (const key of artKeys) {
      expect(key).toMatch(/^yt_/);
      const fileUrl = new URL(`../public/art/${key}.jpg`, import.meta.url);
      expect(fsMod.existsSync(fileUrl), `missing art file: ${key}.jpg`).toBe(true);
      expect(fsMod.statSync(fileUrl).size, `art file too small: ${key}.jpg`).toBeGreaterThan(8000);
    }

    const bgmUrl = new URL('../public/audio/bgm/bgm_yingtai.mp3', import.meta.url);
    expect(fsMod.existsSync(bgmUrl), 'missing bgm_yingtai.mp3').toBe(true);
    expect(fsMod.statSync(bgmUrl).size).toBeGreaterThan(100_000);

    // 已录制的 3.1 Flash TTS 语音须与物理 MP3 一一对应（>=50 条、每条 > 5KB），杜绝假路径
    for (const s of YINGTAI_CASE.slips.filter((x) => !x.locked)) {
      const url = voiceEngine.resolveStaticUrl({ npcId: s.npcId, text: s.originalText });
      expect(url, `missing yingtai slip voice: ${s.id}`).toMatch(/^\/audio\/voice\/yt_.*\.mp3$/);
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `missing yingtai mp3: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `yingtai mp3 too small: ${url}`).toBeGreaterThan(5000);
    }
    const openingUrl = voiceEngine.resolveStaticUrl({
      npcId: 'narrator',
      text: 'x',
      cutsceneKey: `${YINGTAI_CASE.id}:opening:0`,
    });
    expect(openingUrl).toBe('/audio/voice/yt_nar_open_0.mp3');
    const ytMappedUrls = new Set(
      [...Object.values(STATIC_VOICE_MAP), ...Object.values(STATIC_CUTSCENE_VOICE_MAP)].filter(
        (u) => u.includes('/yt_') || u.includes('yingtai')
      )
    );
    expect(ytMappedUrls.size).toBeGreaterThanOrEqual(50);
    for (const url of ytMappedUrls) {
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `phantom yt voice url: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `yt voice file too small: ${url}`).toBeGreaterThan(5000);
    }
  });

  it('四大门类一二阶配额 ≤2、易鼎秘档按阶梯与朝代纪年排序校验，以及新 3 阶 TTS 优先队列校验', () => {
    for (const cat of CASE_CATEGORIES) {
      const list = CATALOG_BY_CATEGORY[cat.id];
      expect(list.filter((c) => c.difficultyTier === 1).length).toBeLessThanOrEqual(MAX_TIER1_PER_CATEGORY);
      expect(list.filter((c) => c.difficultyTier === 2).length).toBeLessThanOrEqual(MAX_TIER2_PER_CATEGORY);
    }

    const yiding = CATALOG_BY_CATEGORY.yiding;
    const idxXuanwumen = yiding.findIndex((c) => c.id === 'xuanwumen');
    const idxYingtai = yiding.findIndex((c) => c.id === 'yingtai');
    const idxGanlu = yiding.findIndex((c) => c.id === 'ganlu-zhibian');
    expect(idxYingtai).toBeGreaterThan(idxXuanwumen); // 同 3 阶内 1908 排在 626 之后
    expect(idxYingtai).toBeLessThan(idxGanlu); // 排在 4 阶甘露之变之前
    expect(ALL_CASE_CATALOG.some((c) => c.id === 'yingtai')).toBe(true);

    // TTS 锁定模型与 50 条定编作业（3 证人声线互异且区别于 Algenib 旁白）
    expect(LOCKED_MODEL).toBe('gemini-3.1-flash-tts-preview');
    const ytVoices = YINGTAI_CASE.npcs.map((n) => ROLE_ACTING[n.id]?.voice);
    expect(new Set(ytVoices).size).toBe(3);
    for (const v of ytVoices) {
      expect(v).toBeTruthy();
      expect(v).not.toBe(ROLE_ACTING.narrator.voice);
    }
    const ytJobs = buildJobsForCase(YINGTAI_CASE, STATIC_VOICE_MAP, STATIC_CUTSCENE_VOICE_MAP);
    expect(ytJobs).toHaveLength(50);

    // TTS 优先队列：yingtai 自动排入新 3 阶队列（位于全部 2 阶卷宗之后、4 阶卷宗之前）
    const ordered = orderCasesForTtsQueue(Object.values(PLAYABLE_CASES));
    const idxZhenping = ordered.findIndex((c) => c.id === 'zhenping');
    const idxYtQueue = ordered.findIndex((c) => c.id === 'yingtai');
    const idxGanluQueue = ordered.findIndex((c) => c.id === 'ganlu-zhibian');
    expect(idxYtQueue).toBeGreaterThan(idxZhenping);
    expect(idxYtQueue).toBeLessThan(idxGanluQueue);
  });
});
