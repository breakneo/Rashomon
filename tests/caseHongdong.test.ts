import { describe, it, expect } from 'vitest';
import { ALL_CASE_CATALOG, CATALOG_BY_CATEGORY, HONGDONG_CASE, PLAYABLE_CASES } from '../src/cases';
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
import {
  CASE_CATEGORIES,
  MAX_TIER1_PER_CATEGORY,
  MAX_TIER2_PER_CATEGORY,
  getStuckHint,
} from '../src/engine/progression';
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

const startHd = (): GameState => ({ ...createInitialGameState(HONGDONG_CASE), phase: 'playing' });
const clash = (s: GameState, a: string, b: string): GameState => applyClash(s, a, b, buildLocalProposal(s, a, b));

describe('稗官公案：明 · 正德年间《洪洞毒面案》新 2 阶黄金标准与 TTS 队列校验', () => {
  it('元数据、明正德晋地晨雾气候、权威典籍（≥4 部）、反出戏词与全 9 规则无死局校验全部通过', () => {
    expect(HONGDONG_CASE.id).toBe('hongdong');
    expect(HONGDONG_CASE.title).toBe('洪洞毒面案');
    expect(HONGDONG_CASE.category).toBe('baiguan');
    expect(HONGDONG_CASE.difficultyTier).toBe(2);
    expect(HONGDONG_CASE.eraYear).toBe(1520);
    expect(HONGDONG_CASE.weatherTheme).toBe('dawn-mist');
    expect(HONGDONG_CASE.bgmTheme).toBe('hongdong-mist');
    expect(HONGDONG_CASE.candles).toBe(10);
    expect(HONGDONG_CASE.playerRole).toContain('按察使司佥事');

    // 权威典籍与出处 >= 4 部
    expect(HONGDONG_CASE.historicalRecords.length).toBeGreaterThanOrEqual(4);
    const titles = HONGDONG_CASE.historicalRecords.map((r) => r.bookTitle).join(' ');
    expect(titles).toContain('警世通言');
    expect(titles).toContain('女起解');
    expect(titles).toContain('洪洞县志');
    expect(titles).toContain('源流考');

    // 三人防线、锁档密证、物证 0 孤儿、孤儿证词卡 <= 2
    expect(HONGDONG_CASE.npcs.length).toBe(3);
    expect(HONGDONG_CASE.relatedFigures?.length).toBe(4);
    expect(HONGDONG_CASE.slips.length).toBe(12);
    expect(HONGDONG_CASE.evidences.length).toBe(3);
    expect(HONGDONG_CASE.contradictions.length).toBe(9);
    expect(HONGDONG_CASE.facts.length).toBe(4);

    for (const npc of HONGDONG_CASE.npcs) {
      expect(npc.confessFacts.length).toBe(1);
      expect(npc.secretUnlockFacts ?? []).toEqual([]);
      expect(npc.secretMotive.length).toBeGreaterThan(15);
    }

    const secretSlips = HONGDONG_CASE.slips.filter((s) => s.locked);
    expect(secretSlips.length).toBe(1);
    expect(secretSlips[0].id).toBe('hd_slip_p4_secret');
    expect(HONGDONG_CASE.contradictions.filter((r) => r.pair.includes(secretSlips[0].id)).length).toBeGreaterThanOrEqual(2);

    // 物证 0 孤儿 & 孤儿证词卡 <= 2
    const usedIds = new Set(HONGDONG_CASE.contradictions.flatMap((r) => r.pair));
    for (const ev of HONGDONG_CASE.evidences) {
      expect(usedIds.has(ev.id), `evidence ${ev.id} is orphan`).toBe(true);
    }
    const orphanSlips = HONGDONG_CASE.slips.filter((s) => !usedIds.has(s.id));
    expect(orphanSlips.length).toBeLessThanOrEqual(2);

    // 全卷文案严禁出戏词
    const fullText = JSON.stringify(HONGDONG_CASE);
    expect(fullText).not.toMatch(/AI|模型|系统|玩家|两段式|防卡关|假口供|作弊|强行圆谎|假改口/);

    // 案头自拟防撞案校验
    expect(checkDuplicateCasePrompt('明代洪洞毒面案三堂会审').ok).toBe(false);
    expect(checkDuplicateCasePrompt('玉堂春落难逢夫苏三起解奇冤').ok).toBe(false);
    expect(checkDuplicateCasePrompt('皮氏毒面误杀沈燕林贿通洪洞王春').ok).toBe(false);

    // 全 9 规则无死局图校验（新 2 阶完整开启 bluff 门控仍 9/9 规则可达）
    const pool = buildAssetPoolFromCases(Object.values(PLAYABLE_CASES));
    const res = validateCaseGraph(HONGDONG_CASE, { assetPool: pool });
    expect(res.valid, `validateCaseGraph(T2) errors: ${res.errors.join('; ')}`).toBe(true);
    expect(res.metrics.reachableRuleIds).toHaveLength(9);
    expect(res.metrics.minStepsToAllTruths).not.toBeNull();
    expect(res.metrics.minStepsToAllTruths!).toBeLessThanOrEqual(6);
  });

  it('新 2 阶路线 B 假改口（王春 2 + 皮氏 1）：默认启用 bluff/bluff_hold，单局连踩全部 3 处后仍可 0 烛击穿并余烛 ≥3 拿 4/4 甲上', () => {
    const bluffRules = HONGDONG_CASE.contradictions.filter((r) => Boolean(r.bluff));
    expect(bluffRules.map((r) => `${r.speakerNpcId}:${r.id}`)).toEqual([
      'wangchun:hd-wang-bowl',
      'wangchun:hd-wang-bloodletter',
      'pishi:hd-pi-ledger',
    ]);
    // 预留后续 3.1 Flash TTS 1 音 2 用对齐检查
    for (const r of bluffRules) {
      expect(extractSpokenText(r.bluff!.newText).slice(0, 220)).toBe(
        extractSpokenText(r.bluff!.fallbackDialogue).slice(0, 220)
      );
    }

    // 1) 开局硬刚王春 -> bluff，原地重复触发 bluff_hold 防刷分，不泄露剧透门槛、不解锁皮氏密柬
    let checkHold = startHd();
    expect(previewClash(checkHold, 'hd_slip_w1', 'hd_ev_bowl').outcome).toBe('bluff');
    checkHold = clash(checkHold, 'hd_slip_w1', 'hd_ev_bowl');
    expect(checkHold.cutscene?.outcome).toBe('bluff');
    expect(checkHold.cutscene?.bluffHint).toBeUndefined();
    expect(checkHold.cutscene?.newFacts).toHaveLength(0);
    expect(checkHold.npcs.find((n) => n.id === 'pishi')!.secretUnlocked).toBe(false);
    expect(previewClash(checkHold, 'hd_slip_w1', 'hd_ev_bowl').outcome).toBe('bluff_hold');
    checkHold = clash(checkHold, 'hd_slip_w1', 'hd_ev_bowl');
    expect(checkHold.cutscene?.outcome).toBe('bluff_hold');
    expect(checkHold.npcs.find((n) => n.id === 'wangchun')!.crack).toBe(35);

    // 新 2 阶问偏扣 1 烛、口风 +12，二阶仅轻度方向眉批无精准配对
    const afterMiss = clash(startHd(), 'hd_slip_c4', 'hd_slip_p3');
    expect(afterMiss.cutscene?.outcome).toBe('miss');
    expect(afterMiss.candles).toBe(9);
    expect(afterMiss.npcs.find((n) => n.id === 'chonggongdao')!.guard).toBe(67);
    const tier2Hint = getStuckHint({ ...startHd(), candles: 3 });
    expect(tier2Hint?.level).toBe('direction');
    expect(tier2Hint?.exactText).toBeUndefined();

    // 2) 单局连踩全部 3 条假改口 -> 0 烛击穿全部 3 条 -> 仍余烛 >= 3 拿 4/4 甲上
    let s = startHd();
    s = clash(s, 'hd_slip_p2', 'hd_ev_ledger'); // bluff #1 (pishi: guard 60->50, crack 15->30)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'hd_slip_w1', 'hd_ev_bowl'); // bluff #2 (wangchun: guard 60->50, crack 20->35)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'hd_slip_w2', 'hd_ev_bloodletter'); // bluff #3 (wangchun: guard 50->40, crack 35->50)
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.bluffedRuleIds).toEqual(['hd-pi-ledger', 'hd-wang-bowl', 'hd-wang-bloodletter']);
    expect(s.candles).toBe(7);

    // 0 烛免费击穿王春 w2 -> 破防招供 + 反咬砸穿皮氏口风解锁妆匣密柬与贿单（不白送 f4）
    const ruleW2 = HONGDONG_CASE.contradictions.find((r) => r.id === 'hd-wang-bloodletter')!;
    expect(isBluffBlocked(ruleW2, s.npcs.find((n) => n.id === 'wangchun')!, 2)).toBe(false);
    s = clash(s, 'hd_slip_w2', 'hd_ev_bloodletter');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.npcs.find((n) => n.id === 'pishi')!.secretUnlocked).toBe(true);
    expect(factStatus(s, 'hd_f4')).toBe('open'); // 密柬不白送 f4

    // 0 烛免费击穿王春 w1 & 皮氏 p2
    s = clash(s, 'hd_slip_w1', 'hd_ev_bowl');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    s = clash(s, 'hd_slip_p2', 'hd_ev_ledger');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(factStatus(s, 'hd_f4')).toBe('proven');

    // 审崇公道 c1 × 毒面青花碗与残汤验单 -> 解锁 f2（余 6 烛 >= 3！）
    s = clash(s, 'hd_slip_c1', 'hd_ev_bowl');
    expect(factStatus(s, 'hd_f2')).toBe('proven');
    expect(s.candles).toBe(6);

    // 补勘 2 处疑窦达 6/9 判甲上 · 铁笔直书（余 4 烛 >= 3）
    s = clash(s, 'hd_slip_p1', 'hd_slip_p4_secret');
    s = clash(s, 'hd_slip_w4', 'hd_slip_p4_secret');
    expect(s.candles).toBe(4);
    expect(s.npcs.find((n) => n.id === 'pishi')!.confessed).toBe(true);
    const fullTruth = resolveVerdict(s, {
      hd_f1: 'hd_f1_truth',
      hd_f2: 'hd_f2_truth',
      hd_f3: 'hd_f3_truth',
      hd_f4: 'hd_f4_truth',
    });
    expect(fullTruth.ending?.id).toBe('truth');
    expect(fullTruth.ending?.rulesCleared).toBe(6);
    expect(fullTruth.ending?.grade).toBe('甲上 · 铁笔直书');
    const share = buildShareText(fullTruth);
    expect(share).toContain('《洪洞毒面案》');
    expect(share).toContain('🔎 疑窦勘破：6/9（67%）');
  });

  it('三人防线独立铁律：跳过崇公道、王春或皮氏任意一人，均无法拿齐 4/4 真相', () => {
    // 场景 A：跳过皮氏 -> hd_f4 永远无法查实
    let skipPi = startHd();
    skipPi = clash(skipPi, 'hd_slip_c1', 'hd_ev_bowl'); // 砸穿王春口风 60->30
    skipPi = clash(skipPi, 'hd_slip_c2', 'hd_ev_bloodletter'); // 崇公道招供
    skipPi = clash(skipPi, 'hd_slip_w1', 'hd_ev_bowl'); // 逼出皮氏密柬
    skipPi = clash(skipPi, 'hd_slip_w2', 'hd_ev_bloodletter'); // 王春招供
    skipPi = clash(skipPi, 'hd_slip_w4', 'hd_slip_p4_secret'); // 用密柬审王春
    expect(skipPi.npcs.find((n) => n.id === 'chonggongdao')!.confessed).toBe(true);
    expect(skipPi.npcs.find((n) => n.id === 'wangchun')!.confessed).toBe(true);
    expect(skipPi.npcs.find((n) => n.id === 'pishi')!.secretUnlocked).toBe(true);
    expect(skipPi.npcs.find((n) => n.id === 'pishi')!.confessed).toBe(false);
    expect(factStatus(skipPi, 'hd_f4')).toBe('open');

    // 场景 B：跳过崇公道 -> hd_f2 永远无法查实
    let skipChong = startHd();
    skipChong = clash(skipChong, 'hd_slip_w1', 'hd_ev_bowl'); // bluff
    skipChong = clash(skipChong, 'hd_slip_w2', 'hd_ev_bloodletter'); // bluff -> 破门槛
    skipChong = clash(skipChong, 'hd_slip_w1', 'hd_ev_bowl'); // hit -> 解锁皮氏密柬
    skipChong = clash(skipChong, 'hd_slip_w2', 'hd_ev_bloodletter'); // hit -> 王春招供
    skipChong = clash(skipChong, 'hd_slip_p2', 'hd_ev_ledger'); // hit
    skipChong = clash(skipChong, 'hd_slip_p1', 'hd_slip_p4_secret'); // hit -> 皮氏招供
    expect(skipChong.npcs.find((n) => n.id === 'wangchun')!.confessed).toBe(true);
    expect(skipChong.npcs.find((n) => n.id === 'pishi')!.confessed).toBe(true);
    expect(factStatus(skipChong, 'hd_f2')).toBe('open');

    // 场景 C：跳过王春 -> hd_f1 与 hd_f3 永远无法查实，且皮氏密柬无法解锁
    let skipWang = startHd();
    skipWang = clash(skipWang, 'hd_slip_c1', 'hd_ev_bowl');
    skipWang = clash(skipWang, 'hd_slip_c2', 'hd_ev_bloodletter');
    skipWang = clash(skipWang, 'hd_slip_p2', 'hd_ev_ledger'); // 皮氏口风未破仅 bluff
    expect(skipWang.npcs.find((n) => n.id === 'pishi')!.secretUnlocked).toBe(false);
    expect(skipWang.npcs.find((n) => n.id === 'wangchun')!.confessed).toBe(false);
    expect(factStatus(skipWang, 'hd_f1')).toBe('open');
    expect(factStatus(skipWang, 'hd_f3')).toBe('open');
  });

  it('五种结局（truth / scapegoat / curved / sealed / partial）100% 真实对局可达，0 查证全官方判 sealed', () => {
    const zeroOfficial = resolveVerdict(startHd(), {
      hd_f1: 'hd_f1_official',
      hd_f2: 'hd_f2_official',
      hd_f3: 'hd_f3_official',
      hd_f4: 'hd_f4_official',
    });
    expect(zeroOfficial.ending?.id).toBe('sealed');

    // 先由崇公道破口风，再用 4 步直通全部 4/4 真相与替罪羊口径
    let s = startHd();
    s = clash(s, 'hd_slip_c1', 'hd_ev_bowl'); // f2_truth + 王春 guard 60->30
    s = clash(s, 'hd_slip_w1', 'hd_ev_bowl'); // f1_truth + 解锁皮氏密柬 + 皮氏 guard 60->30
    s = clash(s, 'hd_slip_w2', 'hd_ev_bloodletter'); // f3_truth + f3_scapegoat
    s = clash(s, 'hd_slip_p2', 'hd_ev_ledger'); // f4_truth

    expect(
      resolveVerdict(s, {
        hd_f1: 'hd_f1_truth',
        hd_f2: 'hd_f2_truth',
        hd_f3: 'hd_f3_truth',
        hd_f4: 'hd_f4_truth',
      }).ending?.id
    ).toBe('truth');

    expect(s.unlockedVersionIds).toContain('hd_f3_scapegoat');
    expect(
      resolveVerdict(s, {
        hd_f1: 'hd_f1_truth',
        hd_f2: 'hd_f2_truth',
        hd_f3: 'hd_f3_scapegoat',
        hd_f4: 'doubt',
      }).ending?.id
    ).toBe('scapegoat');

    expect(
      resolveVerdict(s, {
        hd_f1: 'hd_f1_official',
        hd_f2: 'hd_f2_official',
        hd_f3: 'hd_f3_official',
        hd_f4: 'hd_f4_official',
      }).ending?.id
    ).toBe('curved');

    expect(
      resolveVerdict(s, {
        hd_f1: 'hd_f1_truth',
        hd_f2: 'hd_f2_truth',
        hd_f3: 'doubt',
        hd_f4: 'doubt',
      }).ending?.id
    ).toBe('partial');
  });

  it('32 张 hd_ 美术图与专属 BGM 物理齐备，且无假语音路径写入 staticVoiceMap（保持自然静默）', async () => {
    const fsModuleName = 'node:fs';
    const fsMod = (await import(/* @vite-ignore */ fsModuleName)) as {
      existsSync: (p: URL) => boolean;
      statSync: (p: URL) => { size: number };
    };
    const artKeys = new Set<string>([
      HONGDONG_CASE.backdropKey || 'hd_cover',
      ...HONGDONG_CASE.openingShots.map((x) => x.artKey),
      ...HONGDONG_CASE.timeSlots.map((x) => x.artKey),
      ...HONGDONG_CASE.evidences.map((x) => x.artKey),
      ...(HONGDONG_CASE.relatedFigures || []).map((x) => x.portraitKey),
      ...Object.values(HONGDONG_CASE.endings).map((x) => x.artKey),
      ...HONGDONG_CASE.npcs.flatMap((n) => ['calm', 'guarded', 'sweating', 'broken'].map((m) => `${n.portraitKey}_${m}`)),
    ]);
    expect(artKeys.size).toBe(32);
    for (const key of artKeys) {
      expect(key).toMatch(/^hd_/);
      const fileUrl = new URL(`../public/art/${key}.jpg`, import.meta.url);
      expect(fsMod.existsSync(fileUrl), `missing art file: ${key}.jpg`).toBe(true);
      expect(fsMod.statSync(fileUrl).size, `art file too small: ${key}.jpg`).toBeGreaterThan(8000);
    }

    const bgmUrl = new URL('../public/audio/bgm/bgm_hongdong.mp3', import.meta.url);
    expect(fsMod.existsSync(bgmUrl), 'missing bgm_hongdong.mp3').toBe(true);
    expect(fsMod.statSync(bgmUrl).size).toBeGreaterThan(100_000);

    // 已录制的 3.1 Flash TTS 语音须与物理 MP3 一一对应（> 5KB），杜绝假路径
    for (const s of HONGDONG_CASE.slips.filter((x) => !x.locked)) {
      const url = voiceEngine.resolveStaticUrl({ npcId: s.npcId, text: s.originalText });
      expect(url, `missing hongdong slip voice: ${s.id}`).toMatch(/^\/audio\/voice\/hd_.*\.mp3$/);
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `missing hongdong mp3: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `hongdong mp3 too small: ${url}`).toBeGreaterThan(5000);
    }
    const openingUrl = voiceEngine.resolveStaticUrl({
      npcId: 'narrator',
      text: 'x',
      cutsceneKey: `${HONGDONG_CASE.id}:opening:0`,
    });
    expect(openingUrl).toBe('/audio/voice/hd_nar_open_0.mp3');
    const hdMappedUrls = new Set(
      [...Object.values(STATIC_VOICE_MAP), ...Object.values(STATIC_CUTSCENE_VOICE_MAP)].filter(
        (u) => u.includes('/hd_') || u.includes('hongdong')
      )
    );
    expect(hdMappedUrls.size).toBeGreaterThanOrEqual(50);
    for (const url of hdMappedUrls) {
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `phantom hd voice url: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `hd voice file too small: ${url}`).toBeGreaterThan(5000);
    }
  });

  it('四大门类一二阶配额 ≤2 与稗官公案排序校验，以及 TTS 新 2 阶优先队列校验', () => {
    for (const cat of CASE_CATEGORIES) {
      const list = CATALOG_BY_CATEGORY[cat.id];
      expect(list.filter((c) => c.difficultyTier === 1).length).toBeLessThanOrEqual(MAX_TIER1_PER_CATEGORY);
      expect(list.filter((c) => c.difficultyTier === 2).length).toBeLessThanOrEqual(MAX_TIER2_PER_CATEGORY);
    }
    // 稗官公案：一阶勘皮靴(1121) -> 一阶十五贯(1430) -> 二阶洪福院停棺案(1032) -> 二阶洪洞毒面案(1520)
    const baiguanIds = CATALOG_BY_CATEGORY.baiguan.map((c) => c.id);
    expect(baiguanIds.indexOf('kanpixue')).toBe(0);
    expect(baiguanIds.indexOf('shiwuguan')).toBe(1);
    expect(baiguanIds.indexOf('hongfuyuan')).toBe(2);
    expect(baiguanIds.indexOf('hongdong')).toBe(3);
    expect(ALL_CASE_CATALOG.some((c) => c.id === 'hongdong')).toBe(true);

    // TTS 锁定模型与 50 条定编作业（皮氏女声 Leda，3 证人声线互异且区别于 Algenib 旁白）
    expect(LOCKED_MODEL).toBe('gemini-3.1-flash-tts-preview');
    expect(ROLE_ACTING.pishi.voice).toBe('Leda');
    const hdVoices = HONGDONG_CASE.npcs.map((n) => ROLE_ACTING[n.id]?.voice);
    expect(new Set(hdVoices).size).toBe(3);
    for (const v of hdVoices) {
      expect(v).toBeTruthy();
      expect(v).not.toBe(ROLE_ACTING.narrator.voice);
    }
    const hdJobs = buildJobsForCase(HONGDONG_CASE, STATIC_VOICE_MAP, STATIC_CUTSCENE_VOICE_MAP);
    expect(hdJobs).toHaveLength(50);

    // TTS 优先队列：hongdong 自动排入新 2 阶队列（位于全部 1 阶之后、全部 3 阶之前）
    const ordered = orderCasesForTtsQueue(Object.values(PLAYABLE_CASES));
    const idxHd = ordered.findIndex((c) => c.id === 'hongdong');
    const lastTier1Idx = ordered.reduce((acc, c, i) => ((c.difficultyTier ?? 1) === 1 ? i : acc), -1);
    const firstTier3Idx = ordered.findIndex((c) => (c.difficultyTier ?? 1) === 3);
    expect(idxHd).toBeGreaterThan(lastTier1Idx);
    expect(idxHd).toBeLessThan(firstTier3Idx);
  });
});
