import { describe, it, expect } from 'vitest';
import { ALL_CASE_CATALOG, CATALOG_BY_CATEGORY, PLAYABLE_CASES, YUQIAN_CASE } from '../src/cases';
import { buildAssetPoolFromCases } from '../server/assetPoolCore.mjs';
import { validateCaseGraph } from '../server/caseValidator.mjs';
import {
  applyClash,
  buildLocalProposal,
  buildShareText,
  createInitialGameState,
  factStatus,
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

const startYq = (): GameState => ({ ...createInitialGameState(YUQIAN_CASE), phase: 'playing' });
const clash = (s: GameState, a: string, b: string): GameState => applyClash(s, a, b, buildLocalProposal(s, a, b));

describe('朝堂大狱（新 2 阶）：明 · 《于谦「意欲」案》全量黄金标准与 TTS 队列校验', () => {
  it('元数据、天顺雨雪气候、权威典籍（≥4 部）、反出戏词与全 9 规则无死局校验全部通过', () => {
    expect(YUQIAN_CASE.id).toBe('yuqian');
    expect(YUQIAN_CASE.title).toBe('于谦「意欲」案');
    expect(YUQIAN_CASE.category).toBe('chaotang');
    expect(YUQIAN_CASE.difficultyTier).toBe(2);
    expect(YUQIAN_CASE.eraYear).toBe(1457);
    expect(YUQIAN_CASE.weatherTheme).toBe('sleet');
    expect(YUQIAN_CASE.bgmTheme).toBe('yuqian-sleet');
    expect(YUQIAN_CASE.candles).toBe(10);

    // 权威典籍 >= 4 部（明史·于谦传、明英宗实录、否泰录、国榷）
    expect(YUQIAN_CASE.historicalRecords.length).toBeGreaterThanOrEqual(4);
    const titles = YUQIAN_CASE.historicalRecords.map((r) => r.bookTitle).join(' ');
    expect(titles).toContain('明史·于谦传');
    expect(titles).toContain('明英宗实录');
    expect(titles).toContain('否泰录');
    expect(titles).toContain('国榷');

    // 三人防线、锁档密证、物证 0 孤儿、孤儿证词卡 <= 2
    expect(YUQIAN_CASE.npcs.length).toBe(3);
    expect(YUQIAN_CASE.relatedFigures?.length).toBe(4);
    expect(YUQIAN_CASE.slips.length).toBe(12);
    expect(YUQIAN_CASE.evidences.length).toBe(3);
    expect(YUQIAN_CASE.contradictions.length).toBe(9);
    expect(YUQIAN_CASE.facts.length).toBe(4);

    for (const npc of YUQIAN_CASE.npcs) {
      expect(npc.confessFacts.length).toBe(1);
      expect(npc.secretUnlockFacts ?? []).toEqual([]);
      expect(npc.secretMotive.length).toBeGreaterThan(15);
    }

    const secretSlips = YUQIAN_CASE.slips.filter((s) => s.locked);
    expect(secretSlips.length).toBe(1);
    expect(secretSlips[0].id).toBe('yuqian_slip_s4_secret');
    expect(YUQIAN_CASE.contradictions.some((r) => r.pair.includes(secretSlips[0].id))).toBe(true);

    // 物证 0 孤儿 & 孤儿证词卡 <= 2
    const usedIds = new Set(YUQIAN_CASE.contradictions.flatMap((r) => r.pair));
    for (const ev of YUQIAN_CASE.evidences) {
      expect(usedIds.has(ev.id), `evidence ${ev.id} is orphan`).toBe(true);
    }
    const orphanSlips = YUQIAN_CASE.slips.filter((s) => !usedIds.has(s.id));
    expect(orphanSlips.length).toBeLessThanOrEqual(2);

    // 全卷文案严禁出戏词
    const fullText = JSON.stringify(YUQIAN_CASE);
    expect(fullText).not.toMatch(/AI|模型|系统|玩家|两段式|防卡关|假口供|假改口|作弊|强行圆谎/);

    // 案头自拟防撞案校验
    expect(checkDuplicateCasePrompt('明天顺元年夺门之变于谦意欲案').ok).toBe(false);
    expect(checkDuplicateCasePrompt('徐有贞以虽无显迹意有之构陷于谦').ok).toBe(false);

    // 全 9 规则无死局图校验
    const pool = buildAssetPoolFromCases(Object.values(PLAYABLE_CASES));
    const res = validateCaseGraph(YUQIAN_CASE, { assetPool: pool });
    expect(res.valid, `validateCaseGraph errors: ${res.errors.join('; ')}`).toBe(true);
    expect(res.metrics.reachableRuleIds).toHaveLength(9);
    expect(res.metrics.minStepsToAllTruths).not.toBeNull();
    expect(res.metrics.minStepsToAllTruths!).toBeLessThanOrEqual(6);
  });

  it('新 2 阶路线 B 假改口（徐有贞 2 + 石亨 1）：开局触发 bluff 与 bluff_hold，单局连踩全部 3 处假改口仍余 ≥3 烛拿 4/4 并可达 9/9 甲上', () => {
    const bluffRules = YUQIAN_CASE.contradictions.filter((r) => Boolean(r.bluff));
    expect(bluffRules.map((r) => `${r.speakerNpcId}:${r.id}`)).toEqual([
      'xuyouzhen:yq-xu-memorial',
      'xuyouzhen:yq-xu-tally',
      'shiheng:yq-shi-tally',
    ]);
    // 预留后续 3.1 Flash TTS 1 音 2 用对齐检查
    for (const r of bluffRules) {
      expect(extractSpokenText(r.bluff!.newText).slice(0, 220)).toBe(
        extractSpokenText(r.bluff!.fallbackDialogue).slice(0, 220)
      );
    }

    // 1) 开局直攻徐有贞 -> 触发 bluff，原地重复触发 bluff_hold 防刷分
    let checkHold = startYq();
    expect(previewClash(checkHold, 'yuqian_slip_x1', 'yuqian_ev_memorial').outcome).toBe('bluff');
    checkHold = clash(checkHold, 'yuqian_slip_x1', 'yuqian_ev_memorial');
    expect(checkHold.cutscene?.outcome).toBe('bluff');
    expect(checkHold.cutscene?.bluffHint).toBeUndefined();
    expect(checkHold.cutscene?.newFacts).toHaveLength(0);
    expect(checkHold.npcs.find((n) => n.id === 'shiheng')!.secretUnlocked).toBe(false);
    expect(previewClash(checkHold, 'yuqian_slip_x1', 'yuqian_ev_memorial').outcome).toBe('bluff_hold');
    checkHold = clash(checkHold, 'yuqian_slip_x1', 'yuqian_ev_memorial');
    expect(checkHold.cutscene?.outcome).toBe('bluff_hold');
    expect(checkHold.npcs.find((n) => n.id === 'xuyouzhen')!.crack).toBe(35);

    // 2) 单局连踩全部 3 处假改口 -> 0 烛免费击穿 -> 4/4 真相余 6 烛（>=3），甚至可清全 9/9 疑窦
    let s = startYq();
    s = clash(s, 'yuqian_slip_s2', 'yuqian_ev_tally'); // bluff #1 (石亨 guard 60->50, crack 15->30)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'yuqian_slip_x1', 'yuqian_ev_memorial'); // bluff #2 (徐有贞 guard 60->50, crack 20->35)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'yuqian_slip_x4', 'yuqian_ev_tally'); // bluff #3 (徐有贞 guard 50->40<=45, crack 35->50>=45，破门槛)
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.bluffedRuleIds).toEqual(['yq-shi-tally', 'yq-xu-memorial', 'yq-xu-tally']);
    expect(s.candles).toBe(7);

    // 0 烛免费击穿徐有贞 x1 -> 反咬砸穿石亨口风 50->20 解锁《正月十六夜东华门擅调营兵密帖》
    const ruleX1 = YUQIAN_CASE.contradictions.find((r) => r.id === 'yq-xu-memorial')!;
    expect(isBluffBlocked(ruleX1, s.npcs.find((n) => n.id === 'xuyouzhen')!, 2)).toBe(false);
    s = clash(s, 'yuqian_slip_x1', 'yuqian_ev_memorial');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.npcs.find((n) => n.id === 'shiheng')!.secretUnlocked).toBe(true);
    expect(factStatus(s, 'yq_f2')).toBe('open'); // 密档不白送 yq_f2

    // 0 烛免费击穿徐有贞 x4 & 石亨 s2
    s = clash(s, 'yuqian_slip_x4', 'yuqian_ev_tally');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    s = clash(s, 'yuqian_slip_s2', 'yuqian_ev_tally');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(factStatus(s, 'yq_f2')).toBe('proven');

    // 审林镇 l3 × 清册 -> 解锁 yq_f3（余 6 烛 >= 3，4/4 真相齐备）
    s = clash(s, 'yuqian_slip_l3', 'yuqian_ev_inventory');
    expect(factStatus(s, 'yq_f3')).toBe('proven');
    expect(s.candles).toBe(6);

    // 继清余下 5 条规则至 9/9 全勘破（仍余 1 烛！）
    s = clash(s, 'yuqian_slip_l4', 'yuqian_ev_tally');
    s = clash(s, 'yuqian_slip_l2', 'yuqian_ev_memorial');
    s = clash(s, 'yuqian_slip_s3', 'yuqian_slip_l3');
    s = clash(s, 'yuqian_slip_s1', 'yuqian_slip_s4_secret');
    s = clash(s, 'yuqian_slip_x3', 'yuqian_slip_s4_secret');
    expect(s.candles).toBe(1);
    expect(s.usedRuleIds).toHaveLength(9);

    const fullTruth = resolveVerdict(s, {
      yq_f1: 'yq_f1_truth',
      yq_f2: 'yq_f2_truth',
      yq_f3: 'yq_f3_truth',
      yq_f4: 'yq_f4_truth',
    });
    expect(fullTruth.ending?.id).toBe('truth');
    expect(fullTruth.ending?.rulesCleared).toBe(9);
    expect(fullTruth.ending?.grade).toBe('甲上 · 纤毫毕现');
    const share = buildShareText(fullTruth);
    expect(share).toContain('《于谦「意欲」案》');
    expect(share).toContain('🔎 疑窦勘破：9/9（100%）');
  });

  it('三人防线独立铁律：跳过林镇、徐有贞或石亨任意一人，均无法拿齐 4/4 真相', () => {
    // 场景 A：跳过林镇 -> yq_f3 永远无法查实（仅有替罪羊说法）
    let skipLin = startYq();
    skipLin = clash(skipLin, 'yuqian_slip_x1', 'yuqian_ev_memorial'); // bluff
    skipLin = clash(skipLin, 'yuqian_slip_x4', 'yuqian_ev_tally'); // bluff -> 破徐有贞门槛
    skipLin = clash(skipLin, 'yuqian_slip_x1', 'yuqian_ev_memorial'); // hit -> 解锁石亨密档
    skipLin = clash(skipLin, 'yuqian_slip_x4', 'yuqian_ev_tally'); // hit -> yq_f3_scapegoat
    skipLin = clash(skipLin, 'yuqian_slip_s2', 'yuqian_ev_tally'); // hit
    skipLin = clash(skipLin, 'yuqian_slip_s1', 'yuqian_slip_s4_secret'); // hit -> 石亨招供
    skipLin = clash(skipLin, 'yuqian_slip_x3', 'yuqian_slip_s4_secret'); // hit -> 徐有贞招供
    expect(skipLin.npcs.find((n) => n.id === 'xuyouzhen')!.confessed).toBe(true);
    expect(skipLin.npcs.find((n) => n.id === 'shiheng')!.confessed).toBe(true);
    expect(factStatus(skipLin, 'yq_f3')).not.toBe('proven');
    expect(skipLin.unlockedVersionIds).not.toContain('yq_f3_truth');

    // 场景 B：跳过石亨 -> yq_f2 永远无法查实（即便密档已解锁且林/徐均招供）
    let skipShi = startYq();
    skipShi = clash(skipShi, 'yuqian_slip_l3', 'yuqian_ev_inventory'); // 反咬徐有贞
    skipShi = clash(skipShi, 'yuqian_slip_l4', 'yuqian_ev_tally'); // 反咬石亨解锁密档
    skipShi = clash(skipShi, 'yuqian_slip_l2', 'yuqian_ev_memorial'); // 林镇招供
    skipShi = clash(skipShi, 'yuqian_slip_x1', 'yuqian_ev_memorial'); // 徐有贞直接 hit
    skipShi = clash(skipShi, 'yuqian_slip_x4', 'yuqian_ev_tally'); // 徐有贞招供
    skipShi = clash(skipShi, 'yuqian_slip_x3', 'yuqian_slip_s4_secret'); // 用石亨密档审徐有贞
    expect(skipShi.npcs.find((n) => n.id === 'linzhen')!.confessed).toBe(true);
    expect(skipShi.npcs.find((n) => n.id === 'xuyouzhen')!.confessed).toBe(true);
    expect(skipShi.npcs.find((n) => n.id === 'shiheng')!.secretUnlocked).toBe(true);
    expect(skipShi.npcs.find((n) => n.id === 'shiheng')!.confessed).toBe(false);
    expect(factStatus(skipShi, 'yq_f2')).toBe('open');

    // 场景 C：跳过徐有贞 -> yq_f1 永远无法查实
    let skipXu = startYq();
    skipXu = clash(skipXu, 'yuqian_slip_l3', 'yuqian_ev_inventory');
    skipXu = clash(skipXu, 'yuqian_slip_l4', 'yuqian_ev_tally'); // 解锁石亨密档
    skipXu = clash(skipXu, 'yuqian_slip_l2', 'yuqian_ev_memorial'); // 林镇招供
    skipXu = clash(skipXu, 'yuqian_slip_s2', 'yuqian_ev_tally'); // 石亨口风已被压低直接 hit
    skipXu = clash(skipXu, 'yuqian_slip_s3', 'yuqian_slip_l3');
    skipXu = clash(skipXu, 'yuqian_slip_s1', 'yuqian_slip_s4_secret'); // 石亨招供
    expect(skipXu.npcs.find((n) => n.id === 'linzhen')!.confessed).toBe(true);
    expect(skipXu.npcs.find((n) => n.id === 'shiheng')!.confessed).toBe(true);
    expect(skipXu.npcs.find((n) => n.id === 'xuyouzhen')!.confessed).toBe(false);
    expect(factStatus(skipXu, 'yq_f1')).toBe('open');
  });

  it('五种结局（truth / scapegoat / curved / sealed / partial）100% 真实对局可达，0 查证全官方判 sealed', () => {
    const zeroOfficial = resolveVerdict(startYq(), {
      yq_f1: 'yq_f1_official',
      yq_f2: 'yq_f2_official',
      yq_f3: 'yq_f3_official',
      yq_f4: 'yq_f4_official',
    });
    expect(zeroOfficial.ending?.id).toBe('sealed');

    let s = startYq();
    s = clash(s, 'yuqian_slip_l3', 'yuqian_ev_inventory'); // yq_f3_truth + 压低徐有贞口风
    s = clash(s, 'yuqian_slip_x1', 'yuqian_ev_memorial'); // yq_f1_truth + 压低石亨口风解锁密档
    s = clash(s, 'yuqian_slip_x4', 'yuqian_ev_tally'); // yq_f4_truth + yq_f3_scapegoat
    s = clash(s, 'yuqian_slip_s2', 'yuqian_ev_tally'); // yq_f2_truth

    expect(
      resolveVerdict(s, {
        yq_f1: 'yq_f1_truth',
        yq_f2: 'yq_f2_truth',
        yq_f3: 'yq_f3_truth',
        yq_f4: 'yq_f4_truth',
      }).ending?.id
    ).toBe('truth');

    expect(s.unlockedVersionIds).toContain('yq_f3_scapegoat');
    expect(
      resolveVerdict(s, {
        yq_f1: 'yq_f1_truth',
        yq_f2: 'yq_f2_truth',
        yq_f3: 'yq_f3_scapegoat',
        yq_f4: 'doubt',
      }).ending?.id
    ).toBe('scapegoat');

    expect(
      resolveVerdict(s, {
        yq_f1: 'yq_f1_official',
        yq_f2: 'yq_f2_official',
        yq_f3: 'yq_f3_official',
        yq_f4: 'yq_f4_official',
      }).ending?.id
    ).toBe('curved');

    expect(
      resolveVerdict(s, {
        yq_f1: 'yq_f1_truth',
        yq_f2: 'yq_f2_truth',
        yq_f3: 'doubt',
        yq_f4: 'doubt',
      }).ending?.id
    ).toBe('partial');
  });

  it('32 张 yuqian_ 美术图与专属 BGM 物理齐备，且无假语音路径写入 staticVoiceMap（保持自然静默）', async () => {
    const fsModuleName = 'node:fs';
    const fsMod = (await import(/* @vite-ignore */ fsModuleName)) as {
      existsSync: (p: URL) => boolean;
      statSync: (p: URL) => { size: number };
    };
    const artKeys = new Set<string>([
      YUQIAN_CASE.backdropKey || 'yuqian_cover',
      ...YUQIAN_CASE.openingShots.map((x) => x.artKey),
      ...YUQIAN_CASE.timeSlots.map((x) => x.artKey),
      ...YUQIAN_CASE.evidences.map((x) => x.artKey),
      ...(YUQIAN_CASE.relatedFigures || []).map((x) => x.portraitKey),
      ...Object.values(YUQIAN_CASE.endings).map((x) => x.artKey),
      ...YUQIAN_CASE.npcs.flatMap((n) => ['calm', 'guarded', 'sweating', 'broken'].map((m) => `${n.portraitKey}_${m}`)),
    ]);
    expect(artKeys.size).toBe(32);
    for (const key of artKeys) {
      expect(key).toMatch(/^yuqian_/);
      const fileUrl = new URL(`../public/art/${key}.jpg`, import.meta.url);
      expect(fsMod.existsSync(fileUrl), `missing art file: ${key}.jpg`).toBe(true);
      expect(fsMod.statSync(fileUrl).size, `art file too small: ${key}.jpg`).toBeGreaterThan(8000);
    }

    const bgmUrl = new URL('../public/audio/bgm/bgm_yuqian.mp3', import.meta.url);
    expect(fsMod.existsSync(bgmUrl), 'missing bgm_yuqian.mp3').toBe(true);
    expect(fsMod.statSync(bgmUrl).size).toBeGreaterThan(100_000);

    // 已录制的 3.1 Flash TTS 语音须与物理 MP3 一一对应（> 5KB），杜绝假路径
    for (const s of YUQIAN_CASE.slips.filter((x) => !x.locked)) {
      const url = voiceEngine.resolveStaticUrl({ npcId: s.npcId, text: s.originalText });
      expect(url, `missing yuqian slip voice: ${s.id}`).toMatch(/^\/audio\/voice\/yq_.*\.mp3$/);
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `missing yuqian mp3: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `yuqian mp3 too small: ${url}`).toBeGreaterThan(5000);
    }
    const openingUrl = voiceEngine.resolveStaticUrl({
      npcId: 'narrator',
      text: 'x',
      cutsceneKey: `${YUQIAN_CASE.id}:opening:0`,
    });
    expect(openingUrl).toBe('/audio/voice/yq_nar_open_0.mp3');
    const yqMappedUrls = new Set(
      [...Object.values(STATIC_VOICE_MAP), ...Object.values(STATIC_CUTSCENE_VOICE_MAP)].filter(
        (u) => u.includes('/yq_') || u.includes('yuqian')
      )
    );
    expect(yqMappedUrls.size).toBeGreaterThanOrEqual(50);
    for (const url of yqMappedUrls) {
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `phantom yq voice url: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `yq voice file too small: ${url}`).toBeGreaterThan(5000);
    }
  });

  it('四大门类一二阶配额 ≤2、朝堂大狱按阶梯与朝代纪年排序校验，以及新 2 阶 TTS 优先队列校验', () => {
    for (const cat of CASE_CATEGORIES) {
      const list = CATALOG_BY_CATEGORY[cat.id];
      expect(list.filter((c) => c.difficultyTier === 1).length).toBeLessThanOrEqual(MAX_TIER1_PER_CATEGORY);
      expect(list.filter((c) => c.difficultyTier === 2).length).toBeLessThanOrEqual(MAX_TIER2_PER_CATEGORY);
    }

    const chaotang = CATALOG_BY_CATEGORY.chaotang;
    const idxFengbo = chaotang.findIndex((c) => c.id === 'fengboting');
    const idxWutai = chaotang.findIndex((c) => c.id === 'wutai');
    const idxYuqian = chaotang.findIndex((c) => c.id === 'yuqian');
    const idxChengyibo = chaotang.findIndex((c) => c.id === 'chengyibo-poison');
    expect(idxWutai).toBeGreaterThan(idxFengbo); // 排在所有 1 阶之后
    expect(idxYuqian).toBeGreaterThan(idxWutai); // 同 2 阶内 1457 排在 1079 之后
    expect(idxYuqian).toBeLessThan(idxChengyibo); // 排在所有 3 阶之前
    expect(ALL_CASE_CATALOG.some((c) => c.id === 'yuqian')).toBe(true);

    // TTS 锁定模型与 50 条定编作业（3 证人声线互异且区别于 Algenib 旁白）
    expect(LOCKED_MODEL).toBe('gemini-3.1-flash-tts-preview');
    const yqVoices = YUQIAN_CASE.npcs.map((n) => ROLE_ACTING[n.id]?.voice);
    expect(new Set(yqVoices).size).toBe(3);
    for (const v of yqVoices) {
      expect(v).toBeTruthy();
      expect(v).not.toBe(ROLE_ACTING.narrator.voice);
    }
    const yqJobs = buildJobsForCase(YUQIAN_CASE, STATIC_VOICE_MAP, STATIC_CUTSCENE_VOICE_MAP);
    expect(yqJobs).toHaveLength(50);

    // TTS 优先队列：yuqian 自动排入新 2 阶队列（位于全部 1 阶卷宗之后、全部 3 阶卷宗之前）
    const ordered = orderCasesForTtsQueue(Object.values(PLAYABLE_CASES));
    const idxKpx = ordered.findIndex((c) => c.id === 'kanpixue');
    const idxYqQueue = ordered.findIndex((c) => c.id === 'yuqian');
    const idxXwm = ordered.findIndex((c) => c.id === 'xuanwumen');
    expect(idxYqQueue).toBeGreaterThan(idxKpx);
    expect(idxYqQueue).toBeLessThan(idxXwm);
  });
});
