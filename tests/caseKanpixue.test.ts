import { describe, it, expect } from 'vitest';
import { ALL_CASE_CATALOG, CATALOG_BY_CATEGORY, KANPIXUE_CASE, PLAYABLE_CASES } from '../src/cases';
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

const startKpx = (): GameState => ({ ...createInitialGameState(KANPIXUE_CASE), phase: 'playing' });
const startKpxTier2 = (): GameState => ({
  ...createInitialGameState({ ...KANPIXUE_CASE, difficultyTier: 2 }),
  phase: 'playing',
});
const clash = (s: GameState, a: string, b: string): GameState => applyClash(s, a, b, buildLocalProposal(s, a, b));

describe('稗官公案：北宋 · 《勘皮靴单证二郎神》全量黄金标准与 TTS 队列校验', () => {
  it('元数据、宣和盛夏气候、权威典籍（≥4 部）、反出戏词与全 9 规则无死局校验全部通过', () => {
    expect(KANPIXUE_CASE.id).toBe('kanpixue');
    expect(KANPIXUE_CASE.title).toBe('勘皮靴单证二郎神');
    expect(KANPIXUE_CASE.category).toBe('baiguan');
    expect(KANPIXUE_CASE.difficultyTier).toBe(1);
    expect(KANPIXUE_CASE.eraYear).toBe(1121);
    expect(KANPIXUE_CASE.weatherTheme).toBe('heat-dust');
    expect(KANPIXUE_CASE.bgmTheme).toBe('bianjing-market');
    expect(KANPIXUE_CASE.candles).toBe(10);

    // 权威典籍 >= 4 部（醒世恒言、宝文堂书目、夷坚志、梦粱录）
    expect(KANPIXUE_CASE.historicalRecords.length).toBeGreaterThanOrEqual(4);
    const titles = KANPIXUE_CASE.historicalRecords.map((r) => r.bookTitle).join(' ');
    expect(titles).toContain('醒世恒言');
    expect(titles).toContain('宝文堂书目');
    expect(titles).toContain('夷坚志');
    expect(titles).toContain('梦粱录');

    // 三人防线、锁档密证、物证 0 孤儿、孤儿证词卡 <= 2
    expect(KANPIXUE_CASE.npcs.length).toBe(3);
    expect(KANPIXUE_CASE.relatedFigures?.length).toBe(4);
    expect(KANPIXUE_CASE.slips.length).toBe(12);
    expect(KANPIXUE_CASE.evidences.length).toBe(3);
    expect(KANPIXUE_CASE.contradictions.length).toBe(9);
    expect(KANPIXUE_CASE.facts.length).toBe(4);

    for (const npc of KANPIXUE_CASE.npcs) {
      expect(npc.confessFacts.length).toBe(1);
      expect(npc.secretUnlockFacts ?? []).toEqual([]);
      expect(npc.secretMotive.length).toBeGreaterThan(15);
    }

    const secretSlips = KANPIXUE_CASE.slips.filter((s) => s.locked);
    expect(secretSlips.length).toBe(1);
    expect(secretSlips[0].id).toBe('kpx_slip_z4_secret');
    expect(KANPIXUE_CASE.contradictions.some((r) => r.pair.includes(secretSlips[0].id))).toBe(true);

    // 物证 0 孤儿 & 孤儿证词卡 <= 2
    const usedIds = new Set(KANPIXUE_CASE.contradictions.flatMap((r) => r.pair));
    for (const ev of KANPIXUE_CASE.evidences) {
      expect(usedIds.has(ev.id), `evidence ${ev.id} is orphan`).toBe(true);
    }
    const orphanSlips = KANPIXUE_CASE.slips.filter((s) => !usedIds.has(s.id));
    expect(orphanSlips.length).toBeLessThanOrEqual(2);

    // 全卷文案严禁出戏词
    const fullText = JSON.stringify(KANPIXUE_CASE);
    expect(fullText).not.toMatch(/AI|模型|系统|玩家|两段式|防卡关|假口供|作弊|强行圆谎/);

    // 案头自拟防撞案校验
    expect(checkDuplicateCasePrompt('北宋宣和年间勘皮靴单证二郎神奇案').ok).toBe(false);
    expect(checkDuplicateCasePrompt('孙神通假扮二郎神夜潜杨府').ok).toBe(false);

    // 全 9 规则无死局图校验（新 1 阶 & 二阶均需 9/9 规则可达）
    const pool = buildAssetPoolFromCases(Object.values(PLAYABLE_CASES));
    const resT1 = validateCaseGraph(KANPIXUE_CASE, { assetPool: pool });
    expect(resT1.valid, `validateCaseGraph(T1) errors: ${resT1.errors.join('; ')}`).toBe(true);
    expect(resT1.metrics.reachableRuleIds).toHaveLength(9);
    expect(resT1.metrics.minStepsToAllTruths).not.toBeNull();
    expect(resT1.metrics.minStepsToAllTruths!).toBeLessThanOrEqual(6);

    const resT2 = validateCaseGraph({ ...KANPIXUE_CASE, difficultyTier: 2 }, { assetPool: pool });
    expect(resT2.valid, `validateCaseGraph(T2) errors: ${resT2.errors.join('; ')}`).toBe(true);
    expect(resT2.metrics.reachableRuleIds).toHaveLength(9);
  });

  it('路线 B 假改口（孙神通 2 + 张婆 1）：新 1 阶默认跳过假改口直接 hit；二阶及以上启用 bluff/bluff_hold 并可 0 烛击穿拿 4/4', () => {
    const bluffRules = KANPIXUE_CASE.contradictions.filter((r) => Boolean(r.bluff));
    expect(bluffRules.map((r) => `${r.speakerNpcId}:${r.id}`)).toEqual([
      'sunshentong:kpx-sun-boot',
      'sunshentong:kpx-sun-book',
      'zhangpo:kpx-zhang-z1-hairpin',
    ]);
    // 预留后续 3.1 Flash TTS 1 音 2 用对齐检查
    for (const r of bluffRules) {
      expect(extractSpokenText(r.bluff!.newText).slice(0, 220)).toBe(
        extractSpokenText(r.bluff!.fallbackDialogue).slice(0, 220)
      );
    }

    // 0) 新 1 阶默认游玩：跳过假改口直接击穿并反咬解锁张婆密档
    const sTier1 = startKpx();
    expect(previewClash(sTier1, 'kpx_slip_s3', 'kpx_ev_boot').outcome).toBe('hit');
    const afterTier1 = clash(sTier1, 'kpx_slip_s3', 'kpx_ev_boot');
    expect(afterTier1.cutscene?.outcome).toBe('hit');
    expect(afterTier1.npcs.find((n) => n.id === 'zhangpo')!.secretUnlocked).toBe(true);

    // 1) 二阶及以上模式：开局硬刚孙神通 -> bluff，原地重复触发 bluff_hold 防刷分
    let checkHold = startKpxTier2();
    expect(previewClash(checkHold, 'kpx_slip_s3', 'kpx_ev_boot').outcome).toBe('bluff');
    checkHold = clash(checkHold, 'kpx_slip_s3', 'kpx_ev_boot');
    expect(checkHold.cutscene?.outcome).toBe('bluff');
    expect(checkHold.cutscene?.bluffHint).toBeUndefined();
    expect(checkHold.cutscene?.newFacts).toHaveLength(0);
    expect(checkHold.npcs.find((n) => n.id === 'zhangpo')!.secretUnlocked).toBe(false);
    expect(previewClash(checkHold, 'kpx_slip_s3', 'kpx_ev_boot').outcome).toBe('bluff_hold');
    checkHold = clash(checkHold, 'kpx_slip_s3', 'kpx_ev_boot');
    expect(checkHold.cutscene?.outcome).toBe('bluff_hold');
    expect(checkHold.npcs.find((n) => n.id === 'sunshentong')!.crack).toBe(30);

    // 2) 二阶及以上模式：单局连踩全部 3 条假改口 -> 0 烛击穿并余烛 >= 3 拿 4/4 甲上
    let s = startKpxTier2();
    s = clash(s, 'kpx_slip_z1', 'kpx_ev_hairpin'); // bluff #1
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'kpx_slip_s3', 'kpx_ev_boot'); // bluff #2
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'kpx_slip_s2', 'kpx_ev_book'); // bluff #3 (guard 50->40, crack 30->45)
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.bluffedRuleIds).toEqual(['kpx-zhang-z1-hairpin', 'kpx-sun-boot', 'kpx-sun-book']);
    expect(s.candles).toBe(7);

    // 0 烛免费击穿孙神通 s3 -> 反咬砸穿张婆口风解锁约门字条与银票
    const ruleS3 = KANPIXUE_CASE.contradictions.find((r) => r.id === 'kpx-sun-boot')!;
    expect(isBluffBlocked(ruleS3, s.npcs.find((n) => n.id === 'sunshentong')!, 2)).toBe(false);
    s = clash(s, 'kpx_slip_s3', 'kpx_ev_boot');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.npcs.find((n) => n.id === 'zhangpo')!.secretUnlocked).toBe(true);
    expect(factStatus(s, 'kpx_f4')).toBe('open'); // 密档不白送 f4

    // 0 烛免费击穿孙神通 s2 & 张婆 z1
    s = clash(s, 'kpx_slip_s2', 'kpx_ev_book');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    s = clash(s, 'kpx_slip_z1', 'kpx_ev_hairpin');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.npcs.find((n) => n.id === 'zhangpo')!.confessed).toBe(true);
    expect(factStatus(s, 'kpx_f4')).toBe('proven');

    // 审冉贵 r4 × 金线钗环 -> 解锁 f1（余 6 烛）
    s = clash(s, 'kpx_slip_r4', 'kpx_ev_hairpin');
    expect(factStatus(s, 'kpx_f1')).toBe('proven');
    expect(s.candles).toBe(6);

    // 补勘 2 处疑窦达 6/9 判甲上 · 铁笔直书（余 4 烛）
    s = clash(s, 'kpx_slip_z2', 'kpx_slip_z4_secret');
    s = clash(s, 'kpx_slip_s1', 'kpx_slip_z4_secret');
    expect(s.candles).toBe(4);
    const fullTruth = resolveVerdict(s, {
      kpx_f1: 'kpx_f1_truth',
      kpx_f2: 'kpx_f2_truth',
      kpx_f3: 'kpx_f3_truth',
      kpx_f4: 'kpx_f4_truth',
    });
    expect(fullTruth.ending?.id).toBe('truth');
    expect(fullTruth.ending?.rulesCleared).toBe(6);
    expect(fullTruth.ending?.grade).toBe('甲上 · 铁笔直书');
    const share = buildShareText(fullTruth);
    expect(share).toContain('《勘皮靴单证二郎神》');
    expect(share).toContain('🔎 疑窦勘破：6/9（67%）');
  });

  it('三人防线独立铁律：跳过冉贵、孙神通或张婆任意一人，均无法拿齐 4/4 真相', () => {
    // 场景 A：跳过张婆 -> kpx_f4 永远无法查实
    let skipZhang = startKpx();
    skipZhang = clash(skipZhang, 'kpx_slip_r4', 'kpx_ev_hairpin');
    skipZhang = clash(skipZhang, 'kpx_slip_r3', 'kpx_ev_book');
    skipZhang = clash(skipZhang, 'kpx_slip_r1', 'kpx_ev_hairpin');
    skipZhang = clash(skipZhang, 'kpx_slip_s3', 'kpx_ev_boot'); // 逼出张婆密档
    skipZhang = clash(skipZhang, 'kpx_slip_s2', 'kpx_ev_book');
    skipZhang = clash(skipZhang, 'kpx_slip_s1', 'kpx_slip_z4_secret'); // 用密档审孙神通
    expect(skipZhang.npcs.find((n) => n.id === 'rangu')!.confessed).toBe(true);
    expect(skipZhang.npcs.find((n) => n.id === 'sunshentong')!.confessed).toBe(true);
    expect(skipZhang.npcs.find((n) => n.id === 'zhangpo')!.secretUnlocked).toBe(true);
    expect(factStatus(skipZhang, 'kpx_f4')).toBe('open');

    // 场景 B：跳过冉贵 -> kpx_f1 永远无法查实
    let skipRan = startKpx();
    skipRan = clash(skipRan, 'kpx_slip_s3', 'kpx_ev_boot');
    skipRan = clash(skipRan, 'kpx_slip_s2', 'kpx_ev_book');
    skipRan = clash(skipRan, 'kpx_slip_z2', 'kpx_slip_z4_secret');
    skipRan = clash(skipRan, 'kpx_slip_z1', 'kpx_ev_hairpin');
    expect(skipRan.npcs.find((n) => n.id === 'sunshentong')!.confessed).toBe(true);
    expect(skipRan.npcs.find((n) => n.id === 'zhangpo')!.confessed).toBe(true);
    expect(factStatus(skipRan, 'kpx_f1')).toBe('open');

    // 场景 C：跳过孙神通 -> kpx_f3 永远无法查实且张婆密档无法解锁
    let skipSun = startKpx();
    skipSun = clash(skipSun, 'kpx_slip_r4', 'kpx_ev_hairpin');
    skipSun = clash(skipSun, 'kpx_slip_r3', 'kpx_ev_book');
    skipSun = clash(skipSun, 'kpx_slip_r1', 'kpx_ev_hairpin');
    skipSun = clash(skipSun, 'kpx_slip_z1', 'kpx_ev_hairpin');
    expect(skipSun.npcs.find((n) => n.id === 'zhangpo')!.secretUnlocked).toBe(false);
    expect(factStatus(skipSun, 'kpx_f3')).toBe('open');
  });

  it('五种结局（truth / scapegoat / curved / sealed / partial）100% 真实对局可达，0 查证全官方判 sealed', () => {
    const zeroOfficial = resolveVerdict(startKpx(), {
      kpx_f1: 'kpx_f1_official',
      kpx_f2: 'kpx_f2_official',
      kpx_f3: 'kpx_f3_official',
      kpx_f4: 'kpx_f4_official',
    });
    expect(zeroOfficial.ending?.id).toBe('sealed');

    let s = startKpx();
    s = clash(s, 'kpx_slip_r4', 'kpx_ev_hairpin'); // f1_truth
    s = clash(s, 'kpx_slip_s3', 'kpx_ev_boot'); // f2_truth + f2_scapegoat + 解锁张婆密档
    s = clash(s, 'kpx_slip_s2', 'kpx_ev_book'); // f3_truth
    s = clash(s, 'kpx_slip_z2', 'kpx_slip_z4_secret'); // f4_truth

    expect(
      resolveVerdict(s, {
        kpx_f1: 'kpx_f1_truth',
        kpx_f2: 'kpx_f2_truth',
        kpx_f3: 'kpx_f3_truth',
        kpx_f4: 'kpx_f4_truth',
      }).ending?.id
    ).toBe('truth');

    expect(s.unlockedVersionIds).toContain('kpx_f2_scapegoat');
    expect(
      resolveVerdict(s, {
        kpx_f1: 'kpx_f1_truth',
        kpx_f2: 'kpx_f2_scapegoat',
        kpx_f3: 'doubt',
        kpx_f4: 'doubt',
      }).ending?.id
    ).toBe('scapegoat');

    expect(
      resolveVerdict(s, {
        kpx_f1: 'kpx_f1_official',
        kpx_f2: 'kpx_f2_official',
        kpx_f3: 'kpx_f3_official',
        kpx_f4: 'kpx_f4_official',
      }).ending?.id
    ).toBe('curved');

    expect(
      resolveVerdict(s, {
        kpx_f1: 'kpx_f1_truth',
        kpx_f2: 'kpx_f2_truth',
        kpx_f3: 'doubt',
        kpx_f4: 'doubt',
      }).ending?.id
    ).toBe('partial');
  });

  it('32 张 kpx_ 美术图与专属 BGM 物理齐备，且无假语音路径写入 staticVoiceMap（保持自然静默）', async () => {
    const fsModuleName = 'node:fs';
    const fsMod = (await import(/* @vite-ignore */ fsModuleName)) as {
      existsSync: (p: URL) => boolean;
      statSync: (p: URL) => { size: number };
    };
    const artKeys = new Set<string>([
      KANPIXUE_CASE.backdropKey || 'kpx_cover',
      ...KANPIXUE_CASE.openingShots.map((x) => x.artKey),
      ...KANPIXUE_CASE.timeSlots.map((x) => x.artKey),
      ...KANPIXUE_CASE.evidences.map((x) => x.artKey),
      ...(KANPIXUE_CASE.relatedFigures || []).map((x) => x.portraitKey),
      ...Object.values(KANPIXUE_CASE.endings).map((x) => x.artKey),
      ...KANPIXUE_CASE.npcs.flatMap((n) => ['calm', 'guarded', 'sweating', 'broken'].map((m) => `${n.portraitKey}_${m}`)),
    ]);
    expect(artKeys.size).toBe(32);
    for (const key of artKeys) {
      expect(key).toMatch(/^kpx_/);
      const fileUrl = new URL(`../public/art/${key}.jpg`, import.meta.url);
      expect(fsMod.existsSync(fileUrl), `missing art file: ${key}.jpg`).toBe(true);
      expect(fsMod.statSync(fileUrl).size, `art file too small: ${key}.jpg`).toBeGreaterThan(8000);
    }

    const bgmUrl = new URL('../public/audio/bgm/bgm_kanpixue.mp3', import.meta.url);
    expect(fsMod.existsSync(bgmUrl), 'missing bgm_kanpixue.mp3').toBe(true);
    expect(fsMod.statSync(bgmUrl).size).toBeGreaterThan(100_000);

    // 所有已登记至 staticVoiceMap 的 kpx_ 语音均须在 public/ 物理存在（> 5KB），杜绝假路径
    for (const s of KANPIXUE_CASE.slips.filter((x) => !x.locked)) {
      const url = voiceEngine.resolveStaticUrl({ npcId: s.npcId, text: s.originalText });
      expect(url, `missing voice mapping for ${s.id}`).toMatch(/^\/audio\/voice\/kpx_.*\.mp3$/);
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `missing voice file: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `voice file too small: ${url}`).toBeGreaterThan(5000);
    }
    const openUrl = voiceEngine.resolveStaticUrl({
      npcId: 'narrator',
      text: 'x',
      cutsceneKey: `${KANPIXUE_CASE.id}:opening:0`,
    });
    expect(openUrl).toMatch(/^\/audio\/voice\/kpx_nar_open_0\.mp3$/);
    expect(fsMod.statSync(new URL(`../public${openUrl}`, import.meta.url)).size).toBeGreaterThan(5000);

    const kpxMappedUrls = [...Object.values(STATIC_VOICE_MAP), ...Object.values(STATIC_CUTSCENE_VOICE_MAP)].filter(
      (u) => u.includes('kpx_') || u.includes('kanpixue')
    );
    expect(kpxMappedUrls.length).toBeGreaterThan(0);
    for (const url of kpxMappedUrls) {
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `phantom kpx voice url: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `kpx voice file too small: ${url}`).toBeGreaterThan(5000);
    }
  });

  it('四大门类一二阶配额 ≤2 与稗官公案按朝代纪年排序校验，以及 TTS 优先队列校验', () => {
    for (const cat of CASE_CATEGORIES) {
      const list = CATALOG_BY_CATEGORY[cat.id];
      expect(list.filter((c) => c.difficultyTier === 1).length).toBeLessThanOrEqual(MAX_TIER1_PER_CATEGORY);
      expect(list.filter((c) => c.difficultyTier === 2).length).toBeLessThanOrEqual(MAX_TIER2_PER_CATEGORY);
    }
    // 稗官公案：北宋 1121 《勘皮靴单证二郎神》排在明代 1430 《十五贯》之前
    expect(CATALOG_BY_CATEGORY.baiguan[0].id).toBe('kanpixue');
    expect(CATALOG_BY_CATEGORY.baiguan[1].id).toBe('shiwuguan');
    expect(ALL_CASE_CATALOG.some((c) => c.id === 'kanpixue')).toBe(true);

    // TTS 锁定模型与 50 条定编作业（3 证人声线互异且区别于 Algenib 旁白）
    expect(LOCKED_MODEL).toBe('gemini-3.1-flash-tts-preview');
    const kpxVoices = KANPIXUE_CASE.npcs.map((n) => ROLE_ACTING[n.id]?.voice);
    expect(new Set(kpxVoices).size).toBe(3);
    for (const v of kpxVoices) {
      expect(v).toBeTruthy();
      expect(v).not.toBe(ROLE_ACTING.narrator.voice);
    }
    const kpxJobs = buildJobsForCase(KANPIXUE_CASE, STATIC_VOICE_MAP, STATIC_CUTSCENE_VOICE_MAP);
    expect(kpxJobs).toHaveLength(50);

    // TTS 优先队列：kanpixue 自动排入新 1 阶队列（位于所有 2 阶卷宗之前）
    const ordered = orderCasesForTtsQueue(Object.values(PLAYABLE_CASES));
    const idxKpx = ordered.findIndex((c) => c.id === 'kanpixue');
    const idxHongwan = ordered.findIndex((c) => c.id === 'hongwan');
    expect(idxKpx).toBeGreaterThanOrEqual(0);
    expect(idxKpx).toBeLessThan(idxHongwan);
  });
});
