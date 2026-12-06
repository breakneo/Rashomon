import { describe, it, expect } from 'vitest';
import { ALL_CASE_CATALOG, CATALOG_BY_CATEGORY, HONGFUYUAN_CASE, PLAYABLE_CASES } from '../src/cases';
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

const startHfy = (): GameState => ({ ...createInitialGameState(HONGFUYUAN_CASE), phase: 'playing' });
const clash = (s: GameState, a: string, b: string): GameState => applyClash(s, a, b, buildLocalProposal(s, a, b));

describe('稗官公案：北宋 · 明道元年《洪福院停棺案》新 2 阶黄金标准与 TTS 队列校验', () => {
  it('元数据、北宋明道春雨气候、权威史料（≥4 部）、反出戏词与全 9 规则无死局校验全部通过', () => {
    expect(HONGFUYUAN_CASE.id).toBe('hongfuyuan');
    expect(HONGFUYUAN_CASE.title).toBe('洪福院停棺案');
    expect(HONGFUYUAN_CASE.category).toBe('baiguan');
    expect(HONGFUYUAN_CASE.difficultyTier).toBe(2);
    expect(HONGFUYUAN_CASE.eraYear).toBe(1032);
    expect(HONGFUYUAN_CASE.weatherTheme).toBe('rain');
    expect(HONGFUYUAN_CASE.bgmTheme).toBe('hongfuyuan-rain');
    expect(HONGFUYUAN_CASE.candles).toBe(10);
    expect(HONGFUYUAN_CASE.playerRole).toContain('御史中丞');

    // 权威史料与典籍 >= 4 部（宋史·李宸妃传、续资治通鉴长编、涑水记闻、三侠五义/狸猫换太子源流考）
    expect(HONGFUYUAN_CASE.historicalRecords.length).toBeGreaterThanOrEqual(4);
    const titles = HONGFUYUAN_CASE.historicalRecords.map((r) => r.bookTitle).join(' ');
    expect(titles).toContain('宋史');
    expect(titles).toContain('续资治通鉴长编');
    expect(titles).toContain('涑水记闻');
    expect(titles).toContain('三侠五义');

    // 三人防线、锁档密证、物证 0 孤儿、孤儿证词卡 <= 2
    expect(HONGFUYUAN_CASE.npcs.length).toBe(3);
    expect(HONGFUYUAN_CASE.relatedFigures?.length).toBe(4);
    expect(HONGFUYUAN_CASE.slips.length).toBe(12);
    expect(HONGFUYUAN_CASE.evidences.length).toBe(3);
    expect(HONGFUYUAN_CASE.contradictions.length).toBe(9);
    expect(HONGFUYUAN_CASE.facts.length).toBe(4);

    for (const npc of HONGFUYUAN_CASE.npcs) {
      expect(npc.confessFacts.length).toBe(1);
      expect(npc.secretUnlockFacts ?? []).toEqual([]);
      expect(npc.secretMotive.length).toBeGreaterThan(15);
    }

    const secretSlips = HONGFUYUAN_CASE.slips.filter((s) => s.locked);
    expect(secretSlips.length).toBe(1);
    expect(secretSlips[0].id).toBe('hfy_slip_c4_secret');
    expect(HONGFUYUAN_CASE.contradictions.filter((r) => r.pair.includes(secretSlips[0].id)).length).toBeGreaterThanOrEqual(2);

    // 物证 0 孤儿 & 孤儿证词卡 <= 2
    const usedIds = new Set(HONGFUYUAN_CASE.contradictions.flatMap((r) => r.pair));
    for (const ev of HONGFUYUAN_CASE.evidences) {
      expect(usedIds.has(ev.id), `evidence ${ev.id} is orphan`).toBe(true);
    }
    const orphanSlips = HONGFUYUAN_CASE.slips.filter((s) => !usedIds.has(s.id));
    expect(orphanSlips.length).toBeLessThanOrEqual(2);

    // 全卷文案严禁出戏词
    const fullText = JSON.stringify(HONGFUYUAN_CASE);
    expect(fullText).not.toMatch(/AI|模型|系统|玩家|两段式|防卡关|假口供|作弊|强行圆谎/);

    // 案头自拟防撞案校验
    expect(checkDuplicateCasePrompt('北宋明道洪福院停棺案').ok).toBe(false);
    expect(checkDuplicateCasePrompt('宋仁宗狸猫换太子真相大案').ok).toBe(false);
    expect(checkDuplicateCasePrompt('吕夷简力争李宸妃水银实棺').ok).toBe(false);

    // 全 9 规则无死局图校验（新 2 阶完整开启 bluff 门控仍 9/9 规则可达）
    const pool = buildAssetPoolFromCases(Object.values(PLAYABLE_CASES));
    const res = validateCaseGraph(HONGFUYUAN_CASE, { assetPool: pool });
    expect(res.valid, `validateCaseGraph(T2) errors: ${res.errors.join('; ')}`).toBe(true);
    expect(res.metrics.reachableRuleIds).toHaveLength(9);
    expect(res.metrics.minStepsToAllTruths).not.toBeNull();
    expect(res.metrics.minStepsToAllTruths!).toBeLessThanOrEqual(6);
  });

  it('新 2 阶路线 B 假改口（罗崇勋 2 + 陈靖 1）：默认启用 bluff/bluff_hold，单局连踩全部 3 处后仍可 0 烛击穿并余烛 ≥3 拿 4/4 甲上', () => {
    const bluffRules = HONGFUYUAN_CASE.contradictions.filter((r) => Boolean(r.bluff));
    expect(bluffRules.map((r) => `${r.speakerNpcId}:${r.id}`)).toEqual([
      'luochongxun:hfy-luo-birth',
      'luochongxun:hfy-luo-coffin',
      'chentaiyi:hfy-chen-coffin',
    ]);
    // 预留后续 3.1 Flash TTS 1 音 2 用对齐检查
    for (const r of bluffRules) {
      expect(extractSpokenText(r.bluff!.newText).slice(0, 220)).toBe(
        extractSpokenText(r.bluff!.fallbackDialogue).slice(0, 220)
      );
    }

    // 1) 开局硬刚罗崇勋 -> bluff，原地重复触发 bluff_hold 防刷分，不泄露剧透门槛、不解锁陈靖暗匣
    let checkHold = startHfy();
    expect(previewClash(checkHold, 'hfy_slip_l1', 'hfy_ev_birth').outcome).toBe('bluff');
    checkHold = clash(checkHold, 'hfy_slip_l1', 'hfy_ev_birth');
    expect(checkHold.cutscene?.outcome).toBe('bluff');
    expect(checkHold.cutscene?.bluffHint).toBeUndefined();
    expect(checkHold.cutscene?.newFacts).toHaveLength(0);
    expect(checkHold.npcs.find((n) => n.id === 'chentaiyi')!.secretUnlocked).toBe(false);
    expect(previewClash(checkHold, 'hfy_slip_l1', 'hfy_ev_birth').outcome).toBe('bluff_hold');
    checkHold = clash(checkHold, 'hfy_slip_l1', 'hfy_ev_birth');
    expect(checkHold.cutscene?.outcome).toBe('bluff_hold');
    expect(checkHold.npcs.find((n) => n.id === 'luochongxun')!.crack).toBe(35);

    // 新 2 阶问偏扣 2 烛、口风 +12，二阶仅轻度方向眉批无精准配对
    const afterMiss = clash(startHfy(), 'hfy_slip_z2', 'hfy_slip_c1');
    expect(afterMiss.cutscene?.outcome).toBe('miss');
    expect(afterMiss.candles).toBe(8);
    expect(afterMiss.npcs.find((n) => n.id === 'zhangzhong')!.guard).toBe(67);
    const tier2Hint = getStuckHint({ ...startHfy(), candles: 3 });
    expect(tier2Hint?.level).toBe('direction');
    expect(tier2Hint?.exactText).toBeUndefined();

    // 2) 单局连踩全部 3 条假改口 -> 0 烛击穿全部 3 条 -> 仍余烛 >= 3 拿 4/4 甲上
    let s = startHfy();
    s = clash(s, 'hfy_slip_c3', 'hfy_ev_coffin'); // bluff #1 (chentaiyi: guard 60->50, crack 15->30)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'hfy_slip_l1', 'hfy_ev_birth'); // bluff #2 (luochongxun: guard 60->50, crack 20->35)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'hfy_slip_l2', 'hfy_ev_coffin'); // bluff #3 (luochongxun: guard 50->40, crack 35->50)
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.bluffedRuleIds).toEqual(['hfy-chen-coffin', 'hfy-luo-birth', 'hfy-luo-coffin']);
    expect(s.candles).toBe(7);

    // 0 烛免费击穿罗崇勋 l2 -> 破防招供 + 反咬砸穿陈靖口风解锁暗匣密录（不白送 f4）
    const ruleL2 = HONGFUYUAN_CASE.contradictions.find((r) => r.id === 'hfy-luo-coffin')!;
    expect(isBluffBlocked(ruleL2, s.npcs.find((n) => n.id === 'luochongxun')!, 2)).toBe(false);
    s = clash(s, 'hfy_slip_l2', 'hfy_ev_coffin');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.npcs.find((n) => n.id === 'chentaiyi')!.secretUnlocked).toBe(true);
    expect(factStatus(s, 'hfy_f4')).toBe('open'); // 密录不白送 f4

    // 0 烛免费击穿罗崇勋 l1 & 陈靖 c3
    s = clash(s, 'hfy_slip_l1', 'hfy_ev_birth');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    s = clash(s, 'hfy_slip_c3', 'hfy_ev_coffin');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(factStatus(s, 'hfy_f4')).toBe('proven');

    // 审张忠 z3 × 皇城司夜拆宫墙记档 -> 解锁 f2（余 6 烛 >= 3！）
    s = clash(s, 'hfy_slip_z3', 'hfy_ev_wall');
    expect(factStatus(s, 'hfy_f2')).toBe('proven');
    expect(s.candles).toBe(6);

    // 补勘 2 处疑窦达 6/9 判甲上 · 铁笔直书（余 4 烛 >= 3）
    s = clash(s, 'hfy_slip_c2', 'hfy_slip_c4_secret');
    s = clash(s, 'hfy_slip_l4', 'hfy_slip_c4_secret');
    expect(s.candles).toBe(4);
    expect(s.npcs.find((n) => n.id === 'chentaiyi')!.confessed).toBe(true);
    const fullTruth = resolveVerdict(s, {
      hfy_f1: 'hfy_f1_truth',
      hfy_f2: 'hfy_f2_truth',
      hfy_f3: 'hfy_f3_truth',
      hfy_f4: 'hfy_f4_truth',
    });
    expect(fullTruth.ending?.id).toBe('truth');
    expect(fullTruth.ending?.rulesCleared).toBe(6);
    expect(fullTruth.ending?.grade).toBe('甲上 · 铁笔直书');
    const share = buildShareText(fullTruth);
    expect(share).toContain('《洪福院停棺案》');
    expect(share).toContain('🔎 疑窦勘破：6/9（67%）');
  });

  it('三人防线独立铁律：跳过张忠、罗崇勋或陈靖任意一人，均无法拿齐 4/4 真相', () => {
    // 场景 A：跳过陈靖 -> hfy_f4 永远无法查实
    let skipChen = startHfy();
    skipChen = clash(skipChen, 'hfy_slip_z3', 'hfy_ev_wall'); // 砸穿罗崇勋口风 60->30
    skipChen = clash(skipChen, 'hfy_slip_z1', 'hfy_ev_birth');
    skipChen = clash(skipChen, 'hfy_slip_z4', 'hfy_ev_coffin'); // 张忠招供
    skipChen = clash(skipChen, 'hfy_slip_l1', 'hfy_ev_birth'); // 逼出陈靖密录
    skipChen = clash(skipChen, 'hfy_slip_l2', 'hfy_ev_coffin');
    skipChen = clash(skipChen, 'hfy_slip_l4', 'hfy_slip_c4_secret'); // 用密录审罗崇勋
    expect(skipChen.npcs.find((n) => n.id === 'zhangzhong')!.confessed).toBe(true);
    expect(skipChen.npcs.find((n) => n.id === 'luochongxun')!.confessed).toBe(true);
    expect(skipChen.npcs.find((n) => n.id === 'chentaiyi')!.secretUnlocked).toBe(true);
    expect(skipChen.npcs.find((n) => n.id === 'chentaiyi')!.confessed).toBe(false);
    expect(factStatus(skipChen, 'hfy_f4')).toBe('open');

    // 场景 B：跳过张忠 -> hfy_f2 永远无法查实
    let skipZhang = startHfy();
    skipZhang = clash(skipZhang, 'hfy_slip_l1', 'hfy_ev_birth'); // bluff
    skipZhang = clash(skipZhang, 'hfy_slip_l2', 'hfy_ev_coffin'); // bluff -> 破门槛
    skipZhang = clash(skipZhang, 'hfy_slip_l1', 'hfy_ev_birth'); // hit -> 解锁陈靖密录
    skipZhang = clash(skipZhang, 'hfy_slip_l2', 'hfy_ev_coffin'); // hit -> 罗崇勋招供
    skipZhang = clash(skipZhang, 'hfy_slip_c3', 'hfy_ev_coffin'); // hit
    skipZhang = clash(skipZhang, 'hfy_slip_c2', 'hfy_slip_c4_secret'); // hit -> 陈靖招供
    expect(skipZhang.npcs.find((n) => n.id === 'luochongxun')!.confessed).toBe(true);
    expect(skipZhang.npcs.find((n) => n.id === 'chentaiyi')!.confessed).toBe(true);
    expect(factStatus(skipZhang, 'hfy_f2')).toBe('open');

    // 场景 C：跳过罗崇勋 -> hfy_f1 与 hfy_f3 永远无法查实，且陈靖密录无法解锁
    let skipLuo = startHfy();
    skipLuo = clash(skipLuo, 'hfy_slip_z3', 'hfy_ev_wall');
    skipLuo = clash(skipLuo, 'hfy_slip_z1', 'hfy_ev_birth');
    skipLuo = clash(skipLuo, 'hfy_slip_z4', 'hfy_ev_coffin');
    skipLuo = clash(skipLuo, 'hfy_slip_c3', 'hfy_ev_coffin'); // 陈靖口风未破仅 bluff
    expect(skipLuo.npcs.find((n) => n.id === 'chentaiyi')!.secretUnlocked).toBe(false);
    expect(skipLuo.npcs.find((n) => n.id === 'luochongxun')!.confessed).toBe(false);
    expect(factStatus(skipLuo, 'hfy_f1')).toBe('open');
    expect(factStatus(skipLuo, 'hfy_f3')).toBe('open');
  });

  it('五种结局（truth / scapegoat / curved / sealed / partial）100% 真实对局可达，0 查证全官方判 sealed', () => {
    const zeroOfficial = resolveVerdict(startHfy(), {
      hfy_f1: 'hfy_f1_official',
      hfy_f2: 'hfy_f2_official',
      hfy_f3: 'hfy_f3_official',
      hfy_f4: 'hfy_f4_official',
    });
    expect(zeroOfficial.ending?.id).toBe('sealed');

    // 先由张忠破口风，再用 4 步直通全部 4/4 真相与替罪羊口径
    let s = startHfy();
    s = clash(s, 'hfy_slip_z3', 'hfy_ev_wall'); // f2_truth + 罗崇勋 guard 60->30
    s = clash(s, 'hfy_slip_l1', 'hfy_ev_birth'); // f1_truth + 解锁陈靖密录 + 陈靖 guard 60->30
    s = clash(s, 'hfy_slip_l2', 'hfy_ev_coffin'); // f3_truth + f3_scapegoat
    s = clash(s, 'hfy_slip_c3', 'hfy_ev_coffin'); // f4_truth

    expect(
      resolveVerdict(s, {
        hfy_f1: 'hfy_f1_truth',
        hfy_f2: 'hfy_f2_truth',
        hfy_f3: 'hfy_f3_truth',
        hfy_f4: 'hfy_f4_truth',
      }).ending?.id
    ).toBe('truth');

    expect(s.unlockedVersionIds).toContain('hfy_f3_scapegoat');
    expect(
      resolveVerdict(s, {
        hfy_f1: 'hfy_f1_truth',
        hfy_f2: 'hfy_f2_truth',
        hfy_f3: 'hfy_f3_scapegoat',
        hfy_f4: 'doubt',
      }).ending?.id
    ).toBe('scapegoat');

    expect(
      resolveVerdict(s, {
        hfy_f1: 'hfy_f1_official',
        hfy_f2: 'hfy_f2_official',
        hfy_f3: 'hfy_f3_official',
        hfy_f4: 'hfy_f4_official',
      }).ending?.id
    ).toBe('curved');

    expect(
      resolveVerdict(s, {
        hfy_f1: 'hfy_f1_truth',
        hfy_f2: 'hfy_f2_truth',
        hfy_f3: 'doubt',
        hfy_f4: 'doubt',
      }).ending?.id
    ).toBe('partial');
  });

  it('32 张 hfy_ 美术图与专属 BGM 物理齐备，且无假语音路径写入 staticVoiceMap（保持自然静默）', async () => {
    const fsModuleName = 'node:fs';
    const fsMod = (await import(/* @vite-ignore */ fsModuleName)) as {
      existsSync: (p: URL) => boolean;
      statSync: (p: URL) => { size: number };
    };
    const artKeys = new Set<string>([
      HONGFUYUAN_CASE.backdropKey || 'hfy_cover',
      ...HONGFUYUAN_CASE.openingShots.map((x) => x.artKey),
      ...HONGFUYUAN_CASE.timeSlots.map((x) => x.artKey),
      ...HONGFUYUAN_CASE.evidences.map((x) => x.artKey),
      ...(HONGFUYUAN_CASE.relatedFigures || []).map((x) => x.portraitKey),
      ...Object.values(HONGFUYUAN_CASE.endings).map((x) => x.artKey),
      ...HONGFUYUAN_CASE.npcs.flatMap((n) => ['calm', 'guarded', 'sweating', 'broken'].map((m) => `${n.portraitKey}_${m}`)),
    ]);
    expect(artKeys.size).toBe(32);
    for (const key of artKeys) {
      expect(key).toMatch(/^hfy_/);
      const fileUrl = new URL(`../public/art/${key}.jpg`, import.meta.url);
      expect(fsMod.existsSync(fileUrl), `missing art file: ${key}.jpg`).toBe(true);
      expect(fsMod.statSync(fileUrl).size, `art file too small: ${key}.jpg`).toBeGreaterThan(8000);
    }

    const bgmUrl = new URL('../public/audio/bgm/bgm_hongfuyuan.mp3', import.meta.url);
    expect(fsMod.existsSync(bgmUrl), 'missing bgm_hongfuyuan.mp3').toBe(true);
    expect(fsMod.statSync(bgmUrl).size).toBeGreaterThan(100_000);

    // 已录制的 3.1 Flash TTS 语音须与物理 MP3 一一对应（> 5KB），杜绝假路径
    for (const s of HONGFUYUAN_CASE.slips.filter((x) => !x.locked)) {
      const url = voiceEngine.resolveStaticUrl({ npcId: s.npcId, text: s.originalText });
      expect(url, `missing voice mapping for ${s.id}`).toMatch(/^\/audio\/voice\/hfy_.*\.mp3$/);
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `missing voice file: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `voice file too small: ${url}`).toBeGreaterThan(5000);
    }
    const openUrl = voiceEngine.resolveStaticUrl({
      npcId: 'narrator',
      text: 'x',
      cutsceneKey: `${HONGFUYUAN_CASE.id}:opening:0`,
    });
    expect(openUrl).toMatch(/^\/audio\/voice\/hfy_nar_open_0\.mp3$/);
    expect(fsMod.statSync(new URL(`../public${openUrl}`, import.meta.url)).size).toBeGreaterThan(5000);

    const hfyMappedUrls = [...Object.values(STATIC_VOICE_MAP), ...Object.values(STATIC_CUTSCENE_VOICE_MAP)].filter(
      (u) => u.includes('/hfy_') || u.includes('hongfuyuan')
    );
    expect(hfyMappedUrls.length).toBeGreaterThanOrEqual(50);
    for (const url of hfyMappedUrls) {
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `phantom hfy voice url: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `hfy voice file too small: ${url}`).toBeGreaterThan(5000);
    }
  });

  it('四大门类一二阶配额 ≤2 与稗官公案排序校验，以及 TTS 新 2 阶优先队列校验', () => {
    for (const cat of CASE_CATEGORIES) {
      const list = CATALOG_BY_CATEGORY[cat.id];
      expect(list.filter((c) => c.difficultyTier === 1).length).toBeLessThanOrEqual(MAX_TIER1_PER_CATEGORY);
      expect(list.filter((c) => c.difficultyTier === 2).length).toBeLessThanOrEqual(MAX_TIER2_PER_CATEGORY);
    }
    // 稗官公案：一阶勘皮靴(1121) -> 一阶十五贯(1430) -> 二阶洪福院停棺案(1032)
    const baiguanIds = CATALOG_BY_CATEGORY.baiguan.map((c) => c.id);
    expect(baiguanIds.indexOf('kanpixue')).toBe(0);
    expect(baiguanIds.indexOf('shiwuguan')).toBe(1);
    expect(baiguanIds.indexOf('hongfuyuan')).toBeGreaterThan(baiguanIds.indexOf('shiwuguan'));
    expect(ALL_CASE_CATALOG.some((c) => c.id === 'hongfuyuan')).toBe(true);

    // TTS 锁定模型与 50 条定编作业（3 证人声线互异且区别于 Algenib 旁白）
    expect(LOCKED_MODEL).toBe('gemini-3.1-flash-tts-preview');
    const hfyVoices = HONGFUYUAN_CASE.npcs.map((n) => ROLE_ACTING[n.id]?.voice);
    expect(new Set(hfyVoices).size).toBe(3);
    for (const v of hfyVoices) {
      expect(v).toBeTruthy();
      expect(v).not.toBe(ROLE_ACTING.narrator.voice);
    }
    const hfyJobs = buildJobsForCase(HONGFUYUAN_CASE, STATIC_VOICE_MAP, STATIC_CUTSCENE_VOICE_MAP);
    expect(hfyJobs).toHaveLength(50);

    // TTS 优先队列：hongfuyuan 自动排入新 2 阶队列（位于全部 1 阶之后、全部 3 阶之前）
    const ordered = orderCasesForTtsQueue(Object.values(PLAYABLE_CASES));
    const idxHfy = ordered.findIndex((c) => c.id === 'hongfuyuan');
    const lastTier1Idx = ordered.reduce((acc, c, i) => ((c.difficultyTier ?? 1) === 1 ? i : acc), -1);
    const firstTier3Idx = ordered.findIndex((c) => (c.difficultyTier ?? 1) === 3);
    expect(idxHfy).toBeGreaterThan(lastTier1Idx);
    expect(idxHfy).toBeLessThan(firstTier3Idx);
  });
});
