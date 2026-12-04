import { describe, it, expect } from 'vitest';
import { ALL_CASE_CATALOG, CATALOG_BY_CATEGORY, JINGLONG_CASE, PLAYABLE_CASES } from '../src/cases';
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
import { CASE_CATEGORIES, FIRST_CASE_ID, MAX_TIER1_PER_CATEGORY, MAX_TIER2_PER_CATEGORY } from '../src/engine/progression';
import type { GameState } from '../src/engine/types';
import { extractSpokenText, voiceEngine } from '../src/audio/voiceEngine';
import { STATIC_CUTSCENE_VOICE_MAP, STATIC_VOICE_MAP } from '../src/audio/staticVoiceMap';
import {
  LOCKED_MODEL,
  ROLE_ACTING,
  buildJobsForCase,
  orderCasesForTtsQueue,
} from '../scripts/remake_cases4_7_31flash.mjs';

const startJl = (): GameState => ({ ...createInitialGameState(JINGLONG_CASE), phase: 'playing' });
const startJlTier2 = (): GameState => ({
  ...createInitialGameState({ ...JINGLONG_CASE, difficultyTier: 2 }),
  phase: 'playing',
});
const clash = (s: GameState, a: string, b: string): GameState => applyClash(s, a, b, buildLocalProposal(s, a, b));

describe('易鼎秘档：唐 · 《景龙毒饼案》全量黄金标准与 TTS 队列升级校验', () => {
  it('元数据、盛夏大明宫气候、权威史料（≥4 部）、反出戏词与全 9 规则无死局校验全部通过', () => {
    expect(JINGLONG_CASE.id).toBe('jinglong');
    expect(JINGLONG_CASE.title).toBe('景龙毒饼案');
    expect(JINGLONG_CASE.category).toBe('yiding');
    expect(JINGLONG_CASE.difficultyTier).toBe(1);
    expect(JINGLONG_CASE.eraYear).toBe(710);
    expect(JINGLONG_CASE.weatherTheme).toBe('heat-dust');
    expect(JINGLONG_CASE.bgmTheme).toBe('jinglong-palace');
    expect(JINGLONG_CASE.candles).toBe(10);

    // 权威史料 >= 4 部（旧唐书、新唐书、资治通鉴、朝野佥载）
    expect(JINGLONG_CASE.historicalRecords.length).toBeGreaterThanOrEqual(4);
    const titles = JINGLONG_CASE.historicalRecords.map((r) => r.bookTitle).join(' ');
    expect(titles).toContain('旧唐书');
    expect(titles).toContain('新唐书');
    expect(titles).toContain('资治通鉴');
    expect(titles).toContain('朝野佥载');

    // 三人防线、锁档密证、物证 0 孤儿、孤儿证词卡 <= 2
    expect(JINGLONG_CASE.npcs.length).toBe(3);
    expect(JINGLONG_CASE.relatedFigures?.length).toBe(4);
    expect(JINGLONG_CASE.slips.length).toBe(12);
    expect(JINGLONG_CASE.evidences.length).toBe(3);
    expect(JINGLONG_CASE.contradictions.length).toBe(9);
    expect(JINGLONG_CASE.facts.length).toBe(4);

    for (const npc of JINGLONG_CASE.npcs) {
      expect(npc.confessFacts.length).toBe(1);
      expect(npc.secretUnlockFacts ?? []).toEqual([]);
      expect(npc.secretMotive.length).toBeGreaterThan(15);
    }

    const secretSlips = JINGLONG_CASE.slips.filter((s) => s.locked);
    expect(secretSlips.length).toBe(1);
    expect(secretSlips[0].id).toBe('jl_slip_x4_secret');
    expect(JINGLONG_CASE.contradictions.some((r) => r.pair.includes(secretSlips[0].id))).toBe(true);

    // 物证 0 孤儿 & 孤儿证词卡 <= 2
    const usedIds = new Set(JINGLONG_CASE.contradictions.flatMap((r) => r.pair));
    for (const ev of JINGLONG_CASE.evidences) {
      expect(usedIds.has(ev.id), `evidence ${ev.id} is orphan`).toBe(true);
    }
    const orphanSlips = JINGLONG_CASE.slips.filter((s) => !usedIds.has(s.id));
    expect(orphanSlips.length).toBeLessThanOrEqual(2);

    // 全卷文案严禁出戏词
    const fullText = JSON.stringify(JINGLONG_CASE);
    expect(fullText).not.toMatch(/AI|模型|系统|玩家|两段式|防卡关|假口供|作弊|强行圆谎/);

    // 全 9 规则无死局图校验（新 1 阶 & 二阶均需 9/9 规则可达）
    const pool = buildAssetPoolFromCases(Object.values(PLAYABLE_CASES));
    const resT1 = validateCaseGraph(JINGLONG_CASE, { assetPool: pool });
    expect(resT1.valid, `validateCaseGraph(T1) errors: ${resT1.errors.join('; ')}`).toBe(true);
    expect(resT1.metrics.reachableRuleIds).toHaveLength(9);
    expect(resT1.metrics.minStepsToAllTruths).not.toBeNull();
    expect(resT1.metrics.minStepsToAllTruths!).toBeLessThanOrEqual(6);

    const resT2 = validateCaseGraph({ ...JINGLONG_CASE, difficultyTier: 2 }, { assetPool: pool });
    expect(resT2.valid, `validateCaseGraph(T2) errors: ${resT2.errors.join('; ')}`).toBe(true);
    expect(resT2.metrics.reachableRuleIds).toHaveLength(9);
  });

  it('路线 B 假改口（宗晋卿 2 + 许太医 1）：新 1 阶默认跳过假改口直接 hit；二阶及以上动态启用 bluff/bluff_hold 并可 0 烛击穿拿 4/4', () => {
    const bluffRules = JINGLONG_CASE.contradictions.filter((r) => Boolean(r.bluff));
    expect(bluffRules.map((r) => `${r.speakerNpcId}:${r.id}`)).toEqual([
      'zongjinqing:jl-zong-bowl',
      'zongjinqing:jl-zong-order',
      'xutaiyi:jl-xu-x2-bowl',
    ]);
    // 预留后续 3.1 Flash TTS 1 音 2 用对齐检查
    for (const r of bluffRules) {
      expect(extractSpokenText(r.bluff!.newText).slice(0, 220)).toBe(
        extractSpokenText(r.bluff!.fallbackDialogue).slice(0, 220)
      );
    }

    // 0) 新 1 阶默认游玩：跳过假改口直接击穿并反咬解锁许太医密档
    const sTier1 = startJl();
    expect(previewClash(sTier1, 'jl_slip_z2', 'jl_ev_bowl').outcome).toBe('hit');
    const afterTier1 = clash(sTier1, 'jl_slip_z2', 'jl_ev_bowl');
    expect(afterTier1.cutscene?.outcome).toBe('hit');
    expect(afterTier1.npcs.find((n) => n.id === 'xutaiyi')!.secretUnlocked).toBe(true);

    // 1) 二阶及以上模式：开局直接硬刚宗晋卿 -> bluff，原地重复触发 bluff_hold 防刷分
    let checkHold = startJlTier2();
    expect(previewClash(checkHold, 'jl_slip_z2', 'jl_ev_bowl').outcome).toBe('bluff');
    checkHold = clash(checkHold, 'jl_slip_z2', 'jl_ev_bowl');
    expect(checkHold.cutscene?.outcome).toBe('bluff');
    expect(checkHold.cutscene?.bluffHint).toBeUndefined();
    expect(checkHold.cutscene?.newFacts).toHaveLength(0);
    expect(checkHold.npcs.find((n) => n.id === 'xutaiyi')!.secretUnlocked).toBe(false);
    expect(previewClash(checkHold, 'jl_slip_z2', 'jl_ev_bowl').outcome).toBe('bluff_hold');
    checkHold = clash(checkHold, 'jl_slip_z2', 'jl_ev_bowl');
    expect(checkHold.cutscene?.outcome).toBe('bluff_hold');
    expect(checkHold.npcs.find((n) => n.id === 'zongjinqing')!.crack).toBe(30);

    // 2) 二阶及以上模式：单局连踩全部 3 条假改口 -> 0 烛击穿并余烛 >= 3 拿 4/4 甲上
    let s = startJlTier2();
    s = clash(s, 'jl_slip_x2', 'jl_ev_bowl'); // bluff #1
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'jl_slip_z2', 'jl_ev_bowl'); // bluff #2
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'jl_slip_z3', 'jl_ev_order'); // bluff #3 (guard 50->40, crack 30->45)
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.bluffedRuleIds).toEqual(['jl-xu-x2-bowl', 'jl-zong-bowl', 'jl-zong-order']);
    expect(s.candles).toBe(7);

    // 0 烛免费击穿宗晋卿 z2 -> 反咬砸穿许太医口风解锁真脉案草稿
    const ruleZ2 = JINGLONG_CASE.contradictions.find((r) => r.id === 'jl-zong-bowl')!;
    expect(isBluffBlocked(ruleZ2, s.npcs.find((n) => n.id === 'zongjinqing')!, 2)).toBe(false);
    s = clash(s, 'jl_slip_z2', 'jl_ev_bowl');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.npcs.find((n) => n.id === 'xutaiyi')!.secretUnlocked).toBe(true);
    expect(factStatus(s, 'jl_f4')).toBe('open'); // 密档不白送 f4

    // 0 烛免费击穿宗晋卿 z3 & 许太医 x2
    s = clash(s, 'jl_slip_z3', 'jl_ev_order');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    s = clash(s, 'jl_slip_x2', 'jl_ev_bowl');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.npcs.find((n) => n.id === 'xutaiyi')!.confessed).toBe(true);
    expect(factStatus(s, 'jl_f4')).toBe('proven');

    // 审杨均 y1 × 进饼时辰簿 -> 解锁 f1（余 6 烛）
    s = clash(s, 'jl_slip_y1', 'jl_ev_ledger');
    expect(factStatus(s, 'jl_f1')).toBe('proven');
    expect(s.candles).toBe(6);

    // 补勘 2 处疑窦达 6/9 判甲上 · 铁笔直书（余 4 烛）
    s = clash(s, 'jl_slip_x3', 'jl_slip_x4_secret');
    s = clash(s, 'jl_slip_z4', 'jl_slip_x4_secret');
    expect(s.candles).toBe(4);
    const fullTruth = resolveVerdict(s, {
      jl_f1: 'jl_f1_truth',
      jl_f2: 'jl_f2_truth',
      jl_f3: 'jl_f3_truth',
      jl_f4: 'jl_f4_truth',
    });
    expect(fullTruth.ending?.id).toBe('truth');
    expect(fullTruth.ending?.rulesCleared).toBe(6);
    expect(fullTruth.ending?.grade).toBe('甲上 · 铁笔直书');
    const share = buildShareText(fullTruth);
    expect(share).toContain('《景龙毒饼案》');
    expect(share).toContain('🔎 疑窦勘破：6/9（67%）');
  });

  it('三人防线独立铁律：跳过杨均、宗晋卿或许太医任意一人，均无法拿齐 4/4 真相', () => {
    // 场景 A：跳过许太医 -> jl_f4 永远无法查实
    let skipXu = startJl();
    skipXu = clash(skipXu, 'jl_slip_y1', 'jl_ev_ledger');
    skipXu = clash(skipXu, 'jl_slip_y2', 'jl_ev_bowl');
    skipXu = clash(skipXu, 'jl_slip_y4', 'jl_ev_order');
    skipXu = clash(skipXu, 'jl_slip_z2', 'jl_ev_bowl'); // 逼出许太医密档
    skipXu = clash(skipXu, 'jl_slip_z3', 'jl_ev_order');
    skipXu = clash(skipXu, 'jl_slip_z4', 'jl_slip_x4_secret'); // 用密档审宗晋卿
    expect(skipXu.npcs.find((n) => n.id === 'yangjun')!.confessed).toBe(true);
    expect(skipXu.npcs.find((n) => n.id === 'zongjinqing')!.confessed).toBe(true);
    expect(skipXu.npcs.find((n) => n.id === 'xutaiyi')!.secretUnlocked).toBe(true);
    expect(factStatus(skipXu, 'jl_f4')).toBe('open');

    // 场景 B：跳过杨均 -> jl_f1 永远无法查实
    let skipYang = startJl();
    skipYang = clash(skipYang, 'jl_slip_z2', 'jl_ev_bowl');
    skipYang = clash(skipYang, 'jl_slip_z3', 'jl_ev_order');
    skipYang = clash(skipYang, 'jl_slip_x3', 'jl_slip_x4_secret');
    skipYang = clash(skipYang, 'jl_slip_x2', 'jl_ev_bowl');
    expect(skipYang.npcs.find((n) => n.id === 'zongjinqing')!.confessed).toBe(true);
    expect(skipYang.npcs.find((n) => n.id === 'xutaiyi')!.confessed).toBe(true);
    expect(factStatus(skipYang, 'jl_f1')).toBe('open');

    // 场景 C：跳过宗晋卿 -> jl_f3 永远无法查实且许太医密档无法解锁
    let skipZong = startJl();
    skipZong = clash(skipZong, 'jl_slip_y1', 'jl_ev_ledger');
    skipZong = clash(skipZong, 'jl_slip_y2', 'jl_ev_bowl');
    skipZong = clash(skipZong, 'jl_slip_y4', 'jl_ev_order');
    skipZong = clash(skipZong, 'jl_slip_x2', 'jl_ev_bowl');
    expect(skipZong.npcs.find((n) => n.id === 'xutaiyi')!.secretUnlocked).toBe(false);
    expect(factStatus(skipZong, 'jl_f3')).toBe('open');
    expect(factStatus(skipZong, 'jl_f4')).toBe('open');
  });

  it('五种结局（truth / scapegoat / curved / sealed / partial）100% 真实对局可达，0 查证全官方判 sealed', () => {
    const zeroOfficial = resolveVerdict(startJl(), {
      jl_f1: 'jl_f1_official',
      jl_f2: 'jl_f2_official',
      jl_f3: 'jl_f3_official',
      jl_f4: 'jl_f4_official',
    });
    expect(zeroOfficial.ending?.id).toBe('sealed');

    let s = startJl();
    s = clash(s, 'jl_slip_y1', 'jl_ev_ledger'); // f1_truth
    s = clash(s, 'jl_slip_z2', 'jl_ev_bowl'); // f2_truth + f2_scapegoat + 解锁密档
    s = clash(s, 'jl_slip_z3', 'jl_ev_order'); // f3_truth
    s = clash(s, 'jl_slip_x3', 'jl_slip_x4_secret'); // f4_truth

    expect(
      resolveVerdict(s, {
        jl_f1: 'jl_f1_truth',
        jl_f2: 'jl_f2_truth',
        jl_f3: 'jl_f3_truth',
        jl_f4: 'jl_f4_truth',
      }).ending?.id
    ).toBe('truth');

    expect(s.unlockedVersionIds).toContain('jl_f2_scapegoat');
    expect(
      resolveVerdict(s, {
        jl_f1: 'jl_f1_truth',
        jl_f2: 'jl_f2_scapegoat',
        jl_f3: 'doubt',
        jl_f4: 'doubt',
      }).ending?.id
    ).toBe('scapegoat');

    expect(
      resolveVerdict(s, {
        jl_f1: 'jl_f1_official',
        jl_f2: 'jl_f2_official',
        jl_f3: 'jl_f3_official',
        jl_f4: 'jl_f4_official',
      }).ending?.id
    ).toBe('curved');

    expect(
      resolveVerdict(s, {
        jl_f1: 'jl_f1_truth',
        jl_f2: 'jl_f2_truth',
        jl_f3: 'doubt',
        jl_f4: 'doubt',
      }).ending?.id
    ).toBe('partial');
  });

  it('32 张 jl_ 美术图与专属 BGM 物理齐备，且无假语音路径写入 staticVoiceMap（保持自然静默）', async () => {
    const fsModuleName = 'node:fs';
    const fsMod = (await import(/* @vite-ignore */ fsModuleName)) as {
      existsSync: (p: URL) => boolean;
      statSync: (p: URL) => { size: number };
    };
    const artKeys = new Set<string>([
      JINGLONG_CASE.backdropKey || 'jl_cover',
      ...JINGLONG_CASE.openingShots.map((x) => x.artKey),
      ...JINGLONG_CASE.timeSlots.map((x) => x.artKey),
      ...JINGLONG_CASE.evidences.map((x) => x.artKey),
      ...(JINGLONG_CASE.relatedFigures || []).map((x) => x.portraitKey),
      ...Object.values(JINGLONG_CASE.endings).map((x) => x.artKey),
      ...JINGLONG_CASE.npcs.flatMap((n) => ['calm', 'guarded', 'sweating', 'broken'].map((m) => `${n.portraitKey}_${m}`)),
    ]);
    expect(artKeys.size).toBe(32);
    for (const key of artKeys) {
      expect(key).toMatch(/^jl_/);
      const fileUrl = new URL(`../public/art/${key}.jpg`, import.meta.url);
      expect(fsMod.existsSync(fileUrl), `missing art file: ${key}.jpg`).toBe(true);
      expect(fsMod.statSync(fileUrl).size, `art file too small: ${key}.jpg`).toBeGreaterThan(8000);
    }

    const bgmUrl = new URL('../public/audio/bgm/bgm_jinglong.mp3', import.meta.url);
    expect(fsMod.existsSync(bgmUrl), 'missing bgm_jinglong.mp3').toBe(true);
    expect(fsMod.statSync(bgmUrl).size).toBeGreaterThan(100_000);

    // 已录制的 3.1 Flash TTS 语音须与物理 MP3 一一对应（> 5KB），严禁写入假路径
    for (const s of JINGLONG_CASE.slips.filter((x) => !x.locked)) {
      const url = voiceEngine.resolveStaticUrl({ npcId: s.npcId, text: s.originalText });
      expect(url, `missing voice mapping for ${s.id}`).toMatch(/^\/audio\/voice\/jl_.*\.mp3$/);
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `missing voice file: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `voice file too small: ${url}`).toBeGreaterThan(5000);
    }
    const openUrl = voiceEngine.resolveStaticUrl({
      npcId: 'narrator',
      text: 'x',
      cutsceneKey: `${JINGLONG_CASE.id}:opening:0`,
    });
    expect(openUrl).toMatch(/^\/audio\/voice\/jl_nar_open_0\.mp3$/);
    expect(fsMod.statSync(new URL(`../public${openUrl}`, import.meta.url)).size).toBeGreaterThan(5000);
  });

  it('四大门类一二阶配额 ≤2 与排序校验，以及 TTS 队列严格按新 1→5 阶动态排序校验', () => {
    // 1. 四大门类配额与易鼎秘档排位（烛影斧声首位，景龙毒饼案位列易鼎秘档一阶第 2 位）
    for (const cat of CASE_CATEGORIES) {
      const list = CATALOG_BY_CATEGORY[cat.id];
      expect(list.filter((c) => c.difficultyTier === 1).length).toBeLessThanOrEqual(MAX_TIER1_PER_CATEGORY);
      expect(list.filter((c) => c.difficultyTier === 2).length).toBeLessThanOrEqual(MAX_TIER2_PER_CATEGORY);
    }
    expect(CATALOG_BY_CATEGORY.yiding[0].id).toBe(FIRST_CASE_ID);
    expect(CATALOG_BY_CATEGORY.yiding[1].id).toBe('jinglong');
    expect(ALL_CASE_CATALOG.some((c) => c.id === 'jinglong')).toBe(true);

    // 2. TTS 锁定模型与 50 条定编作业（3 证人声线互异且区别于 Algenib 旁白）
    expect(LOCKED_MODEL).toBe('gemini-3.1-flash-tts-preview');
    const jlVoices = JINGLONG_CASE.npcs.map((n) => ROLE_ACTING[n.id]?.voice);
    expect(new Set(jlVoices).size).toBe(3);
    for (const v of jlVoices) {
      expect(v).toBeTruthy();
      expect(v).not.toBe(ROLE_ACTING.narrator.voice);
    }
    const jlJobs = buildJobsForCase(JINGLONG_CASE, STATIC_VOICE_MAP, STATIC_CUTSCENE_VOICE_MAP);
    expect(jlJobs).toHaveLength(50);

    // 3. TTS 优先队列严格按新 1→2→3→4→5 阶排序，且动态接纳未来新卷（chaocuo / tongzhou / kanpixue 等）
    const orderedCurrent = orderCasesForTtsQueue(Object.values(PLAYABLE_CASES));
    for (let i = 1; i < orderedCurrent.length; i++) {
      expect(orderedCurrent[i].difficultyTier ?? 1).toBeGreaterThanOrEqual(orderedCurrent[i - 1].difficultyTier ?? 1);
    }
    const tier1OrderedIds = orderedCurrent.filter((c) => (c.difficultyTier ?? 1) === 1).map((c) => c.id);
    const tier2OrderedIds = orderedCurrent.filter((c) => c.difficultyTier === 2).map((c) => c.id);
    const tier3OrderedIds = orderedCurrent.filter((c) => c.difficultyTier === 3).map((c) => c.id);
    const tier4OrderedIds = orderedCurrent.filter((c) => c.difficultyTier === 4).map((c) => c.id);
    expect(tier1OrderedIds.slice(0, 5)).toEqual([
      'zhuying-fusheng',
      'shiwuguan',
      'fengboting',
      'donghai-xiaofu',
      'jinglong',
    ]);
    expect(tier2OrderedIds.slice(0, 2)).toEqual(['hongwan', 'shaqiu-zhimou']);
    expect(tier3OrderedIds.slice(0, 3)).toEqual(['xuanwumen', 'chengyibo-poison', 'lianghuai-salt']);
    expect(tier4OrderedIds).toContain('ganlu-zhibian');

    // 验证未来新增 1 阶/5 阶卷宗自动落入对应阶梯队列
    const withFuture = orderCasesForTtsQueue([
      ...Object.values(PLAYABLE_CASES),
      { ...JINGLONG_CASE, id: 'tongzhou', difficultyTier: 1, eraYear: 1100 },
      { ...JINGLONG_CASE, id: 'kanpixue', difficultyTier: 1, eraYear: 1350 },
      { ...JINGLONG_CASE, id: 'future-tier5', difficultyTier: 5, eraYear: 1500 },
    ]);
    const idxJinglong = withFuture.findIndex((c) => c.id === 'jinglong');
    const idxTongzhou = withFuture.findIndex((c) => c.id === 'tongzhou');
    const idxHongwan = withFuture.findIndex((c) => c.id === 'hongwan');
    const idxGanlu = withFuture.findIndex((c) => c.id === 'ganlu-zhibian');
    const idxTier5 = withFuture.findIndex((c) => c.id === 'future-tier5');
    expect(idxTongzhou).toBeGreaterThan(idxJinglong);
    expect(idxTongzhou).toBeLessThan(idxHongwan);
    expect(idxTier5).toBeGreaterThan(idxGanlu);
  });
});
