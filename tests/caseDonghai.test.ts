import { describe, it, expect } from 'vitest';
import { DONGHAI_CASE, PLAYABLE_CASES } from '../src/cases';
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
import type { GameState } from '../src/engine/types';
import { extractSpokenText, voiceEngine } from '../src/audio/voiceEngine';

const start9 = (): GameState => ({ ...createInitialGameState(DONGHAI_CASE), phase: 'playing' });
const start9Tier2 = (): GameState => ({
  ...createInitialGameState({ ...DONGHAI_CASE, difficultyTier: 2 }),
  phase: 'playing',
});
const clash = (s: GameState, a: string, b: string): GameState => applyClash(s, a, b, buildLocalProposal(s, a, b));

describe('卷宗玖：西汉 · 《东海孝妇案》全量黄金标准校验', () => {
  it('元数据、盛夏亢旱天气、权威史料（≥4 部）与 validateCaseGraph 防死局校验全部通过', () => {
    expect(DONGHAI_CASE.id).toBe('donghai-xiaofu');
    expect(DONGHAI_CASE.orderLabel).toBe('卷宗玖');
    expect(DONGHAI_CASE.title).toBe('东海孝妇案');
    expect(DONGHAI_CASE.weatherTheme).toBe('heat-dust');
    expect(DONGHAI_CASE.bgmTheme).toBe('donghai-drought');
    expect(DONGHAI_CASE.candles).toBe(10);

    // 权威史料 >= 4 部且覆盖正史/汉代实录/志怪/编年
    expect(DONGHAI_CASE.historicalRecords.length).toBeGreaterThanOrEqual(4);
    const titles = DONGHAI_CASE.historicalRecords.map((r) => r.bookTitle).join(' ');
    expect(titles).toContain('汉书');
    expect(titles).toContain('说苑');
    expect(titles).toContain('搜神记');
    expect(titles).toContain('资治通鉴');

    // 三人防线静态结构硬约束
    expect(DONGHAI_CASE.npcs.length).toBe(3);
    for (const npc of DONGHAI_CASE.npcs) {
      expect(npc.confessFacts.length).toBe(1);
      expect(npc.secretUnlockFacts ?? []).toEqual([]);
    }
    const secretSlips = DONGHAI_CASE.slips.filter((s) => s.locked);
    expect(secretSlips.length).toBe(1);
    expect(secretSlips[0].id).toBe('c9_slip_z4_secret');
    expect(DONGHAI_CASE.contradictions.some((r) => r.pair.includes(secretSlips[0].id))).toBe(true);

    // 防死局图校验
    const pool = buildAssetPoolFromCases(Object.values(PLAYABLE_CASES));
    const res = validateCaseGraph(DONGHAI_CASE, { assetPool: pool });
    expect(res.valid, `validateCaseGraph errors: ${res.errors.join('; ')}`).toBe(true);
    expect(res.metrics.minStepsToAllTruths).not.toBeNull();
    expect(res.metrics.minStepsToAllTruths!).toBeLessThanOrEqual(6);
  });

  it('路线 B 假改口（王郡丞 2 + 赵狱掾 1）：一阶默认跳过假改口直接 hit；二阶及以上动态启用 bluff/bluff_hold 并可 0 烛免费击穿拿 4/4', () => {
    const bluffRules = DONGHAI_CASE.contradictions.filter((r) => Boolean(r.bluff));
    expect(bluffRules.map((r) => `${r.speakerNpcId}:${r.id}`)).toEqual([
      'wangcheng:c9-wang-torture',
      'wangcheng:c9-wang-petition',
      'zhaoyuyuan:c9-zhao-z2-torture',
    ]);
    // 预留后续 3.1 Flash TTS 1 音 2 用对齐检查
    for (const r of bluffRules) {
      expect(extractSpokenText(r.bluff!.newText).slice(0, 220)).toBe(
        extractSpokenText(r.bluff!.fallbackDialogue).slice(0, 220)
      );
    }

    // 0) 方案 B 新 1 阶默认游玩：跳过假改口直接击穿并反咬解锁赵狱掾密档
    const sTier1 = start9();
    expect(previewClash(sTier1, 'c9_slip_w2', 'c9_ev_torture').outcome).toBe('hit');
    const afterTier1 = clash(sTier1, 'c9_slip_w2', 'c9_ev_torture');
    expect(afterTier1.cutscene?.outcome).toBe('hit');
    expect(afterTier1.npcs.find((n) => n.id === 'zhaoyuyuan')!.secretUnlocked).toBe(true);

    // 1) 二阶及以上模式：开局直接硬刚王郡丞 -> bluff，且原地重复触发 bluff_hold
    let checkHold = start9Tier2();
    expect(previewClash(checkHold, 'c9_slip_w2', 'c9_ev_torture').outcome).toBe('bluff');
    checkHold = clash(checkHold, 'c9_slip_w2', 'c9_ev_torture');
    expect(checkHold.cutscene?.outcome).toBe('bluff');
    expect(checkHold.cutscene?.bluffHint).toBeUndefined();
    expect(checkHold.cutscene?.newFacts).toHaveLength(0);
    expect(checkHold.npcs.find((n) => n.id === 'zhaoyuyuan')!.secretUnlocked).toBe(false);
    expect(previewClash(checkHold, 'c9_slip_w2', 'c9_ev_torture').outcome).toBe('bluff_hold');
    checkHold = clash(checkHold, 'c9_slip_w2', 'c9_ev_torture');
    expect(checkHold.cutscene?.outcome).toBe('bluff_hold');
    expect(checkHold.npcs.find((n) => n.id === 'wangcheng')!.crack).toBe(30);

    // 2) 二阶及以上模式：单局内连踩全部 3 条假改口 -> 随后 0 烛免费击穿并余烛 >= 3 拿 4/4 甲上
    let s = start9Tier2();
    // 假改口 #1：赵狱掾 z2 × 刑具勘验简
    s = clash(s, 'c9_slip_z2', 'c9_ev_torture');
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.slips.find((x) => x.id === 'c9_slip_z2')?.bluffed).toBe(true);

    // 假改口 #2：王郡丞 w2 × 刑具勘验简（guard 60->50, crack 15->30）
    s = clash(s, 'c9_slip_w2', 'c9_ev_torture');
    expect(s.cutscene?.outcome).toBe('bluff');

    // 假改口 #3：王郡丞 w3 × 于公生祠碑拓（guard 50->40 <=45, crack 30->45 >=40 破门槛）
    s = clash(s, 'c9_slip_w3', 'c9_ev_petition');
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.bluffedRuleIds).toEqual(['c9-zhao-z2-torture', 'c9-wang-torture', 'c9-wang-petition']);
    expect(s.candles).toBe(7);

    // 回头 0 烛免费击穿王郡丞 w2 -> 反咬压穿赵狱掾口风 50->20 交出密档（且破赵狱掾假改口门槛）
    const ruleW2 = DONGHAI_CASE.contradictions.find((r) => r.id === 'c9-wang-torture')!;
    expect(isBluffBlocked(ruleW2, s.npcs.find((n) => n.id === 'wangcheng')!, 2)).toBe(false);
    s = clash(s, 'c9_slip_w2', 'c9_ev_torture');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.npcs.find((n) => n.id === 'zhaoyuyuan')!.secretUnlocked).toBe(true);
    expect(factStatus(s, 'c9_f4')).toBe('open'); // 密档不白送 f4

    // 回头 0 烛免费击穿王郡丞 w3 -> 仍 7 烛
    s = clash(s, 'c9_slip_w3', 'c9_ev_petition');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);

    // 回头 0 烛免费击穿赵狱掾 z2 -> 仍 7 烛，破绽 >=75 招供解锁 f4
    s = clash(s, 'c9_slip_z2', 'c9_ev_torture');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.npcs.find((n) => n.id === 'zhaoyuyuan')!.confessed).toBe(true);
    expect(factStatus(s, 'c9_f4')).toBe('proven');

    // 审陈氏女 c1 × 东里三老竹简 -> 解锁 f1（余 6 烛）
    s = clash(s, 'c9_slip_c1', 'c9_ev_neighbor');
    expect(factStatus(s, 'c9_f1')).toBe('proven');
    expect(s.candles).toBe(6);

    // 速通 4/9 规则判甲中
    const fastTruth = resolveVerdict(s, {
      c9_f1: 'c9_f1_truth',
      c9_f2: 'c9_f2_truth',
      c9_f3: 'c9_f3_truth',
      c9_f4: 'c9_f4_truth',
    });
    expect(fastTruth.ending?.id).toBe('truth');
    expect(fastTruth.ending?.grade).toBe('甲中 · 实录得要');

    // 补勘 2 处疑窦达 6/9 判甲上 · 铁笔直书（余 4 烛）
    s = clash(s, 'c9_slip_z3', 'c9_slip_z4_secret');
    s = clash(s, 'c9_slip_w4', 'c9_slip_z4_secret');
    expect(s.candles).toBe(4);
    const fullTruth = resolveVerdict(s, {
      c9_f1: 'c9_f1_truth',
      c9_f2: 'c9_f2_truth',
      c9_f3: 'c9_f3_truth',
      c9_f4: 'c9_f4_truth',
    });
    expect(fullTruth.ending?.id).toBe('truth');
    expect(fullTruth.ending?.rulesCleared).toBe(6);
    expect(fullTruth.ending?.grade).toBe('甲上 · 铁笔直书');
    const share = buildShareText(fullTruth);
    expect(share).toContain('卷宗玖《东海孝妇案》');
    expect(share).toContain('🔎 疑窦勘破：6/9（67%）');
  });

  it('三人防线独立铁律：跳过陈氏女、王郡丞或赵狱掾任意一人，均无法拿齐 4/4 真相', () => {
    // 场景 A：跳过赵狱掾 -> c9_f4 永远无法查实
    let skipZhao = start9();
    skipZhao = clash(skipZhao, 'c9_slip_c1', 'c9_ev_neighbor'); // 审陈氏女
    skipZhao = clash(skipZhao, 'c9_slip_c2', 'c9_ev_torture'); // 审陈氏女
    skipZhao = clash(skipZhao, 'c9_slip_c3', 'c9_ev_petition'); // 陈氏女招供
    skipZhao = clash(skipZhao, 'c9_slip_w2', 'c9_ev_torture'); // 审王郡丞 -> 逼出赵狱掾密档
    skipZhao = clash(skipZhao, 'c9_slip_w3', 'c9_ev_petition'); // 王郡丞招供
    skipZhao = clash(skipZhao, 'c9_slip_w4', 'c9_slip_z4_secret'); // 用密档审王郡丞
    expect(skipZhao.npcs.find((n) => n.id === 'chennu')!.confessed).toBe(true);
    expect(skipZhao.npcs.find((n) => n.id === 'wangcheng')!.confessed).toBe(true);
    expect(skipZhao.npcs.find((n) => n.id === 'zhaoyuyuan')!.secretUnlocked).toBe(true);
    expect(factStatus(skipZhao, 'c9_f4')).toBe('open');

    // 场景 B：跳过陈氏女 -> c9_f1 永远无法查实
    let skipChen = start9();
    skipChen = clash(skipChen, 'c9_slip_w2', 'c9_ev_torture'); // bluff
    skipChen = clash(skipChen, 'c9_slip_w3', 'c9_ev_petition'); // bluff -> 破门槛
    skipChen = clash(skipChen, 'c9_slip_w2', 'c9_ev_torture'); // hit -> 出赵狱掾密档
    skipChen = clash(skipChen, 'c9_slip_w3', 'c9_ev_petition'); // hit -> 王郡丞招供
    skipChen = clash(skipChen, 'c9_slip_z3', 'c9_slip_z4_secret'); // hit -> f4
    skipChen = clash(skipChen, 'c9_slip_z2', 'c9_ev_torture'); // hit -> 赵狱掾招供
    expect(skipChen.npcs.find((n) => n.id === 'wangcheng')!.confessed).toBe(true);
    expect(skipChen.npcs.find((n) => n.id === 'zhaoyuyuan')!.confessed).toBe(true);
    expect(factStatus(skipChen, 'c9_f1')).toBe('open');

    // 场景 C：跳过王郡丞 -> c9_f3 永远无法查实且赵狱掾密档无法解锁
    let skipWang = start9();
    skipWang = clash(skipWang, 'c9_slip_c1', 'c9_ev_neighbor');
    skipWang = clash(skipWang, 'c9_slip_c2', 'c9_ev_torture');
    skipWang = clash(skipWang, 'c9_slip_c3', 'c9_ev_petition');
    skipWang = clash(skipWang, 'c9_slip_z2', 'c9_ev_torture'); // 口风未破仅 bluff
    expect(skipWang.npcs.find((n) => n.id === 'zhaoyuyuan')!.secretUnlocked).toBe(false);
    expect(factStatus(skipWang, 'c9_f3')).toBe('open');
    expect(factStatus(skipWang, 'c9_f4')).toBe('open');
  });

  it('五种结局（truth / scapegoat / curved / sealed / partial）100% 真实对局可达，0 查证全官方判 sealed', () => {
    // 1. sealed：0 查证全选官方或全选存疑
    const zeroOfficial = resolveVerdict(start9(), {
      c9_f1: 'c9_f1_official',
      c9_f2: 'c9_f2_official',
      c9_f3: 'c9_f3_official',
      c9_f4: 'c9_f4_official',
    });
    expect(zeroOfficial.ending?.id).toBe('sealed');

    // 跑出核心真相状态
    let s = start9();
    s = clash(s, 'c9_slip_c1', 'c9_ev_neighbor'); // f1_truth
    s = clash(s, 'c9_slip_w2', 'c9_ev_torture'); // f2_truth + f2_scapegoat + 解锁密档
    s = clash(s, 'c9_slip_w3', 'c9_ev_petition'); // f3_truth
    s = clash(s, 'c9_slip_z3', 'c9_slip_z4_secret'); // f4_truth

    // 2. truth
    expect(
      resolveVerdict(s, {
        c9_f1: 'c9_f1_truth',
        c9_f2: 'c9_f2_truth',
        c9_f3: 'c9_f3_truth',
        c9_f4: 'c9_f4_truth',
      }).ending?.id
    ).toBe('truth');

    // 3. scapegoat（真实解锁 c9_f2_scapegoat）
    expect(s.unlockedVersionIds).toContain('c9_f2_scapegoat');
    expect(
      resolveVerdict(s, {
        c9_f1: 'c9_f1_truth',
        c9_f2: 'c9_f2_scapegoat',
        c9_f3: 'doubt',
        c9_f4: 'doubt',
      }).ending?.id
    ).toBe('scapegoat');

    // 4. curved（明知真相仍选 ≥2 官方口径）
    expect(
      resolveVerdict(s, {
        c9_f1: 'c9_f1_official',
        c9_f2: 'c9_f2_official',
        c9_f3: 'c9_f3_official',
        c9_f4: 'c9_f4_official',
      }).ending?.id
    ).toBe('curved');

    // 5. partial（部分真相 + 其余存疑）
    expect(
      resolveVerdict(s, {
        c9_f1: 'c9_f1_truth',
        c9_f2: 'c9_f2_truth',
        c9_f3: 'doubt',
        c9_f4: 'doubt',
      }).ending?.id
    ).toBe('partial');
  });

  it('32 张 c9_ 美术图与专属 BGM 文件物理齐备，且本批次无预录语音时自然静默', async () => {
    const fsModuleName = 'node:fs';
    const fsMod = (await import(/* @vite-ignore */ fsModuleName)) as {
      existsSync: (p: URL) => boolean;
      statSync: (p: URL) => { size: number };
    };
    const artKeys = new Set<string>([
      DONGHAI_CASE.backdropKey || 'c9_cover',
      ...DONGHAI_CASE.openingShots.map((x) => x.artKey),
      ...DONGHAI_CASE.timeSlots.map((x) => x.artKey),
      ...DONGHAI_CASE.evidences.map((x) => x.artKey),
      ...(DONGHAI_CASE.relatedFigures || []).map((x) => x.portraitKey),
      ...Object.values(DONGHAI_CASE.endings).map((x) => x.artKey),
      ...DONGHAI_CASE.npcs.flatMap((n) => ['calm', 'guarded', 'sweating', 'broken'].map((m) => `${n.portraitKey}_${m}`)),
    ]);
    expect(artKeys.size).toBe(32);
    for (const key of artKeys) {
      expect(key).toMatch(/^c9_/);
      const fileUrl = new URL(`../public/art/${key}.jpg`, import.meta.url);
      expect(fsMod.existsSync(fileUrl), `missing art file: ${key}.jpg`).toBe(true);
      expect(fsMod.statSync(fileUrl).size, `art file too small: ${key}.jpg`).toBeGreaterThan(8000);
    }

    const bgmUrl = new URL('../public/audio/bgm/bgm_donghai.mp3', import.meta.url);
    expect(fsMod.existsSync(bgmUrl), 'missing bgm_donghai.mp3').toBe(true);
    expect(fsMod.statSync(bgmUrl).size).toBeGreaterThan(100_000);

    // 已补录语音须全部对应真实物理 MP3 文件（绝无假路径），未录条目自然静默返回 null
    for (const s of DONGHAI_CASE.slips.filter((x) => !x.locked)) {
      const url = voiceEngine.resolveStaticUrl({ npcId: s.npcId, text: s.originalText });
      expect(url, `expected recorded slip mp3 for ${s.id}`).toMatch(/^\/audio\/voice\/c9_.+\.mp3$/);
      const mp3File = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3File), `missing voice file: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3File).size, `voice file too small: ${url}`).toBeGreaterThan(5000);
    }
    const openUrl = voiceEngine.resolveStaticUrl({
      npcId: 'narrator',
      text: 'x',
      cutsceneKey: `${DONGHAI_CASE.id}:opening:0`,
    });
    expect(openUrl).toMatch(/^\/audio\/voice\/c9_nar_open_0\.mp3$/);
    expect(fsMod.existsSync(new URL(`../public${openUrl}`, import.meta.url))).toBe(true);
  });
});
