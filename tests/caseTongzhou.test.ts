import { describe, it, expect } from 'vitest';
import { ALL_CASE_CATALOG, CATALOG_BY_CATEGORY, PLAYABLE_CASES, TONGZHOU_CASE } from '../src/cases';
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

const startCase = (): GameState => ({ ...createInitialGameState(TONGZHOU_CASE), phase: 'playing' });
const startCaseTier2 = (): GameState => ({
  ...createInitialGameState({ ...TONGZHOU_CASE, difficultyTier: 2 }),
  phase: 'playing',
});
const clash = (s: GameState, a: string, b: string): GameState => applyClash(s, a, b, buildLocalProposal(s, a, b));

describe('新 1 阶郡县奇冤：北宋 · 《同州留狱辨奴案》全量黄金标准校验', () => {
  it('元数据、暮春细雨天气、权威史料（≥4 部）、零出戏文案与 validateCaseGraph 防死局校验全部通过', () => {
    expect(TONGZHOU_CASE.id).toBe('tongzhou');
    expect(TONGZHOU_CASE.title).toBe('同州留狱辨奴案');
    expect(TONGZHOU_CASE.category).toBe('junxian');
    expect(TONGZHOU_CASE.difficultyTier).toBe(1);
    expect(TONGZHOU_CASE.eraYear).toBe(992);
    expect(TONGZHOU_CASE.weatherTheme).toBe('rain');
    expect(TONGZHOU_CASE.bgmTheme).toBe('tongzhou-rain');
    expect(TONGZHOU_CASE.candles).toBe(10);

    // 权威史料 >= 4 部
    expect(TONGZHOU_CASE.historicalRecords.length).toBeGreaterThanOrEqual(4);
    const titles = TONGZHOU_CASE.historicalRecords.map((r) => r.bookTitle).join(' ');
    expect(titles).toContain('宋史·钱若水传');
    expect(titles).toContain('涑水记闻');
    expect(titles).toContain('续资治通鉴长编');
    expect(titles).toContain('折狱龟鉴');

    // 全卷反出戏文案守卫
    const fullText = JSON.stringify(TONGZHOU_CASE);
    for (const banned of ['AI', '模型', '系统', '玩家', '两段式', '防卡关', '假口供', '假改口', '强行圆谎']) {
      expect(fullText, `TONGZHOU_CASE must not contain "${banned}"`).not.toContain(banned);
    }

    // 三人防线与骨架硬约束
    expect(TONGZHOU_CASE.npcs).toHaveLength(3);
    expect(TONGZHOU_CASE.relatedFigures).toHaveLength(4);
    expect(TONGZHOU_CASE.slips).toHaveLength(12);
    expect(TONGZHOU_CASE.evidences).toHaveLength(3);
    expect(TONGZHOU_CASE.contradictions).toHaveLength(9);
    expect(TONGZHOU_CASE.facts).toHaveLength(4);

    for (const npc of TONGZHOU_CASE.npcs) {
      expect(npc.confessFacts).toHaveLength(1);
      expect(npc.secretUnlockFacts ?? []).toEqual([]);
      expect(npc.secretMotive.length).toBeGreaterThan(20);
    }

    const secretSlips = TONGZHOU_CASE.slips.filter((s) => s.locked);
    expect(secretSlips).toHaveLength(1);
    expect(secretSlips[0].id).toBe('tongzhou_slip_n4_secret');
    expect(TONGZHOU_CASE.contradictions.filter((r) => r.pair.includes(secretSlips[0].id)).length).toBeGreaterThanOrEqual(1);

    // 物证 0 孤儿、孤儿证词卡 <= 2 张
    const usedIds = new Set(TONGZHOU_CASE.contradictions.flatMap((r) => r.pair));
    const orphanEvs = TONGZHOU_CASE.evidences.filter((e) => !usedIds.has(e.id));
    expect(orphanEvs).toHaveLength(0);
    const orphanSlips = TONGZHOU_CASE.slips.filter((s) => !usedIds.has(s.id));
    expect(orphanSlips.length).toBeLessThanOrEqual(2);

    // 防死局图校验
    const pool = buildAssetPoolFromCases(Object.values(PLAYABLE_CASES));
    const res = validateCaseGraph(TONGZHOU_CASE, { assetPool: pool });
    expect(res.valid, `validateCaseGraph errors: ${res.errors.join('; ')}`).toBe(true);
    expect(res.metrics.reachableRuleIds).toHaveLength(9);
    expect(res.metrics.minStepsToAllTruths).not.toBeNull();
    expect(res.metrics.minStepsToAllTruths!).toBeLessThanOrEqual(6);

    // 四大门类一/二阶配额 <= 2 且同门类内朝代排序（西汉东海孝妇 -70 在北宋同州 992 之前）
    for (const cat of CASE_CATEGORIES) {
      const list = CATALOG_BY_CATEGORY[cat.id];
      expect(list.filter((c) => c.difficultyTier === 1).length).toBeLessThanOrEqual(MAX_TIER1_PER_CATEGORY);
      expect(list.filter((c) => c.difficultyTier === 2).length).toBeLessThanOrEqual(MAX_TIER2_PER_CATEGORY);
    }
    const junxianT1 = CATALOG_BY_CATEGORY.junxian.filter((c) => c.difficultyTier === 1).map((c) => c.id);
    expect(junxianT1.indexOf('donghai-xiaofu')).toBeGreaterThanOrEqual(0);
    expect(junxianT1.indexOf('tongzhou')).toBeGreaterThan(junxianT1.indexOf('donghai-xiaofu'));
    expect(ALL_CASE_CATALOG.some((c) => c.id === 'tongzhou')).toBe(true);
  });

  it('2+1 门控资产（录事参军 2 + 女奴之父 1）：一阶免门控直击；二阶及以上完整触发 3 轮门控与 0 烛击穿并余烛 ≥ 3 拿 4/4 甲上', () => {
    const bluffRules = TONGZHOU_CASE.contradictions.filter((r) => Boolean(r.bluff));
    expect(bluffRules.map((r) => `${r.speakerNpcId}:${r.id}`)).toEqual([
      'lushi:tongzhou-lushi-debt',
      'lushi:tongzhou-lushi-torture',
      'nufu:tongzhou-nufu-torture',
    ]);
    // 1 音 2 用对齐检查（预留后续 3.1-Flash TTS 补录）
    for (const r of bluffRules) {
      expect(extractSpokenText(r.bluff!.newText).slice(0, 220)).toBe(
        extractSpokenText(r.bluff!.fallbackDialogue).slice(0, 220)
      );
    }

    // 1) 新 1 阶默认游玩：跳过 bluff 直接击穿并反咬解锁女奴之父袖囊密证
    const sTier1 = startCase();
    expect(previewClash(sTier1, 'tongzhou_slip_l2', 'tongzhou_ev_torture').outcome).toBe('hit');
    const afterTier1 = clash(sTier1, 'tongzhou_slip_l2', 'tongzhou_ev_torture');
    expect(afterTier1.cutscene?.outcome).toBe('hit');
    expect(afterTier1.npcs.find((n) => n.id === 'nufu')!.secretUnlocked).toBe(true);

    // 2) 二阶及以上：开局硬刚录事参军 -> bluff，原地复点 -> bluff_hold 防刷分
    let hold = startCaseTier2();
    expect(previewClash(hold, 'tongzhou_slip_l2', 'tongzhou_ev_torture').outcome).toBe('bluff');
    hold = clash(hold, 'tongzhou_slip_l2', 'tongzhou_ev_torture');
    expect(hold.cutscene?.outcome).toBe('bluff');
    expect(hold.cutscene?.bluffHint).toBeUndefined();
    expect(hold.cutscene?.newFacts).toHaveLength(0);
    expect(hold.npcs.find((n) => n.id === 'nufu')!.secretUnlocked).toBe(false);
    expect(previewClash(hold, 'tongzhou_slip_l2', 'tongzhou_ev_torture').outcome).toBe('bluff_hold');
    hold = clash(hold, 'tongzhou_slip_l2', 'tongzhou_ev_torture');
    expect(hold.cutscene?.outcome).toBe('bluff_hold');
    expect(hold.npcs.find((n) => n.id === 'lushi')!.crack).toBe(30);

    // 3) 二阶及以上：单局连踩全部 3 条门控后回头 0 烛免费击穿并余烛 >= 3 拿 4/4 甲上
    let s = startCaseTier2();
    s = clash(s, 'tongzhou_slip_n2', 'tongzhou_ev_torture'); // bluff #1 (女奴之父)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'tongzhou_slip_l1', 'tongzhou_ev_debt'); // bluff #2 (录事参军)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'tongzhou_slip_l2', 'tongzhou_ev_torture'); // bluff #3 (录事参军破门槛)
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.bluffedRuleIds).toEqual(['tongzhou-nufu-torture', 'tongzhou-lushi-debt', 'tongzhou-lushi-torture']);
    expect(s.candles).toBe(7);

    // 回头 0 烛击穿录事参军 l2 -> 反咬解锁女奴之父袖囊密证并压破女奴之父门控
    const ruleL2 = TONGZHOU_CASE.contradictions.find((r) => r.id === 'tongzhou-lushi-torture')!;
    expect(isBluffBlocked(ruleL2, s.npcs.find((n) => n.id === 'lushi')!, 2)).toBe(false);
    s = clash(s, 'tongzhou_slip_l2', 'tongzhou_ev_torture');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.npcs.find((n) => n.id === 'nufu')!.secretUnlocked).toBe(true);
    expect(factStatus(s, 'tongzhou_f3')).toBe('open'); // 密档不白送真相

    // 0 烛击穿录事参军 l1 -> 解锁替罪羊版本
    s = clash(s, 'tongzhou_slip_l1', 'tongzhou_ev_debt');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.unlockedVersionIds).toContain('tongzhou_f2_scapegoat');

    // 0 烛击穿女奴之父 n2 -> 女奴之父招供解锁 f3
    s = clash(s, 'tongzhou_slip_n2', 'tongzhou_ev_torture');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.npcs.find((n) => n.id === 'nufu')!.confessed).toBe(true);
    expect(factStatus(s, 'tongzhou_f3')).toBe('proven');

    // 审富民家主 f1 与 f4 -> 集齐 f2 与 f4（余 5 烛）
    s = clash(s, 'tongzhou_slip_f1', 'tongzhou_ev_debt');
    s = clash(s, 'tongzhou_slip_f4', 'tongzhou_ev_ferry');
    expect(s.candles).toBe(5);
    expect(factStatus(s, 'tongzhou_f1')).toBe('proven');
    expect(factStatus(s, 'tongzhou_f2')).toBe('proven');
    expect(factStatus(s, 'tongzhou_f3')).toBe('proven');
    expect(factStatus(s, 'tongzhou_f4')).toBe('proven');

    // 补勘密档自证达 6/9 判甲上（余 4 烛 >= 3）
    s = clash(s, 'tongzhou_slip_n3', 'tongzhou_slip_n4_secret');
    expect(s.candles).toBe(4);
    const ended = resolveVerdict(s, {
      tongzhou_f1: 'tongzhou_f1_truth',
      tongzhou_f2: 'tongzhou_f2_truth',
      tongzhou_f3: 'tongzhou_f3_truth',
      tongzhou_f4: 'tongzhou_f4_truth',
    });
    expect(ended.ending?.id).toBe('truth');
    expect(ended.ending?.rulesCleared).toBe(6);
    expect(ended.ending?.grade).toBe('甲上 · 铁笔直书');
    const share = buildShareText(ended);
    expect(share).toContain('《同州留狱辨奴案》');
    expect(share).toContain('🔎 疑窦勘破：6/9（67%）');
  });

  it('三人防线独立铁律：跳过富民家主、录事参军或女奴之父任意一人，均无法拿齐 4/4 真相', () => {
    // A: 跳过录事参军 -> tongzhou_f1 无法查实
    let skipLushi = startCase();
    skipLushi = clash(skipLushi, 'tongzhou_slip_f1', 'tongzhou_ev_debt');
    skipLushi = clash(skipLushi, 'tongzhou_slip_f2', 'tongzhou_ev_torture');
    skipLushi = clash(skipLushi, 'tongzhou_slip_f4', 'tongzhou_ev_ferry');
    skipLushi = clash(skipLushi, 'tongzhou_slip_n2', 'tongzhou_ev_torture');
    expect(skipLushi.npcs.find((n) => n.id === 'fumin')!.confessed).toBe(true);
    expect(factStatus(skipLushi, 'tongzhou_f1')).toBe('open');

    // B: 跳过富民家主 -> tongzhou_f2 永远无法查实（仅有替罪羊口径，无真相）
    let skipFumin = startCase();
    skipFumin = clash(skipFumin, 'tongzhou_slip_l1', 'tongzhou_ev_debt');
    skipFumin = clash(skipFumin, 'tongzhou_slip_l2', 'tongzhou_ev_torture');
    skipFumin = clash(skipFumin, 'tongzhou_slip_l4', 'tongzhou_ev_ferry');
    skipFumin = clash(skipFumin, 'tongzhou_slip_l3', 'tongzhou_slip_n4_secret');
    skipFumin = clash(skipFumin, 'tongzhou_slip_n2', 'tongzhou_ev_torture');
    skipFumin = clash(skipFumin, 'tongzhou_slip_n3', 'tongzhou_slip_n4_secret');
    expect(skipFumin.npcs.find((n) => n.id === 'lushi')!.confessed).toBe(true);
    expect(skipFumin.npcs.find((n) => n.id === 'nufu')!.confessed).toBe(true);
    expect(factStatus(skipFumin, 'tongzhou_f2')).not.toBe('proven');
    expect(skipFumin.unlockedVersionIds).not.toContain('tongzhou_f2_truth');

    // C: 跳过女奴之父 -> tongzhou_f3 永远无法查实（即使逼出袖囊密证也不白送真相）
    let skipNufu = startCase();
    skipNufu = clash(skipNufu, 'tongzhou_slip_f1', 'tongzhou_ev_debt');
    skipNufu = clash(skipNufu, 'tongzhou_slip_f2', 'tongzhou_ev_torture');
    skipNufu = clash(skipNufu, 'tongzhou_slip_f4', 'tongzhou_ev_ferry');
    skipNufu = clash(skipNufu, 'tongzhou_slip_l1', 'tongzhou_ev_debt');
    skipNufu = clash(skipNufu, 'tongzhou_slip_l2', 'tongzhou_ev_torture');
    skipNufu = clash(skipNufu, 'tongzhou_slip_l4', 'tongzhou_ev_ferry');
    skipNufu = clash(skipNufu, 'tongzhou_slip_l3', 'tongzhou_slip_n4_secret');
    expect(skipNufu.npcs.find((n) => n.id === 'fumin')!.confessed).toBe(true);
    expect(skipNufu.npcs.find((n) => n.id === 'lushi')!.confessed).toBe(true);
    expect(skipNufu.npcs.find((n) => n.id === 'nufu')!.secretUnlocked).toBe(true);
    expect(factStatus(skipNufu, 'tongzhou_f3')).toBe('open');
  });

  it('全 9 条规则无死局可全部勘破（9/9 甲上 · 纤毫毕现），五结局 100% 真实可达', () => {
    // 1. sealed（0 查证全官方）
    const sealed = resolveVerdict(startCase(), {
      tongzhou_f1: 'tongzhou_f1_official',
      tongzhou_f2: 'tongzhou_f2_official',
      tongzhou_f3: 'tongzhou_f3_official',
      tongzhou_f4: 'tongzhou_f4_official',
    });
    expect(sealed.ending?.id).toBe('sealed');

    // 跑通全 9 条规则
    let s = startCase();
    const allPairs: [string, string][] = [
      ['tongzhou_slip_f1', 'tongzhou_ev_debt'],
      ['tongzhou_slip_f2', 'tongzhou_ev_torture'],
      ['tongzhou_slip_f4', 'tongzhou_ev_ferry'],
      ['tongzhou_slip_l1', 'tongzhou_ev_debt'],
      ['tongzhou_slip_l2', 'tongzhou_ev_torture'],
      ['tongzhou_slip_l4', 'tongzhou_ev_ferry'],
      ['tongzhou_slip_n2', 'tongzhou_ev_torture'],
      ['tongzhou_slip_n3', 'tongzhou_slip_n4_secret'],
      ['tongzhou_slip_l3', 'tongzhou_slip_n4_secret'],
    ];
    for (const [a, b] of allPairs) {
      s = clash(s, a, b);
      expect(s.cutscene?.outcome, `pair ${a} x ${b}`).toBe('hit');
    }
    expect(s.usedRuleIds).toHaveLength(9);
    expect(s.candles).toBe(1);

    // 2. truth 9/9 纤毫毕现
    const truth9 = resolveVerdict(s, {
      tongzhou_f1: 'tongzhou_f1_truth',
      tongzhou_f2: 'tongzhou_f2_truth',
      tongzhou_f3: 'tongzhou_f3_truth',
      tongzhou_f4: 'tongzhou_f4_truth',
    });
    expect(truth9.ending?.id).toBe('truth');
    expect(truth9.ending?.rulesCleared).toBe(9);
    expect(truth9.ending?.grade).toBe('甲上 · 纤毫毕现');

    // 3. scapegoat
    expect(s.unlockedVersionIds).toContain('tongzhou_f2_scapegoat');
    expect(
      resolveVerdict(s, {
        tongzhou_f1: 'tongzhou_f1_truth',
        tongzhou_f2: 'tongzhou_f2_scapegoat',
        tongzhou_f3: 'doubt',
        tongzhou_f4: 'doubt',
      }).ending?.id
    ).toBe('scapegoat');

    // 4. curved
    expect(
      resolveVerdict(s, {
        tongzhou_f1: 'tongzhou_f1_official',
        tongzhou_f2: 'tongzhou_f2_official',
        tongzhou_f3: 'tongzhou_f3_official',
        tongzhou_f4: 'tongzhou_f4_official',
      }).ending?.id
    ).toBe('curved');

    // 5. partial
    expect(
      resolveVerdict(s, {
        tongzhou_f1: 'tongzhou_f1_truth',
        tongzhou_f2: 'tongzhou_f2_truth',
        tongzhou_f3: 'doubt',
        tongzhou_f4: 'doubt',
      }).ending?.id
    ).toBe('partial');
  });

  it('32 张 tongzhou_ 美术图与专属 BGM 文件物理齐备，暂不录制语音且 staticVoiceMap 零假路径', async () => {
    const fsModuleName = 'node:fs';
    const fsMod = (await import(/* @vite-ignore */ fsModuleName)) as {
      existsSync: (p: URL) => boolean;
      statSync: (p: URL) => { size: number };
    };
    const artKeys = new Set<string>([
      TONGZHOU_CASE.backdropKey || 'tongzhou_cover',
      ...TONGZHOU_CASE.openingShots.map((x) => x.artKey),
      ...TONGZHOU_CASE.timeSlots.map((x) => x.artKey),
      ...TONGZHOU_CASE.evidences.map((x) => x.artKey),
      ...(TONGZHOU_CASE.relatedFigures || []).map((x) => x.portraitKey),
      ...Object.values(TONGZHOU_CASE.endings).map((x) => x.artKey),
      ...TONGZHOU_CASE.npcs.flatMap((n) => ['calm', 'guarded', 'sweating', 'broken'].map((m) => `${n.portraitKey}_${m}`)),
    ]);
    expect(artKeys.size).toBe(32);
    for (const key of artKeys) {
      expect(key).toMatch(/^tongzhou_/);
      const fileUrl = new URL(`../public/art/${key}.jpg`, import.meta.url);
      expect(fsMod.existsSync(fileUrl), `missing art file: ${key}.jpg`).toBe(true);
      expect(fsMod.statSync(fileUrl).size, `art file too small: ${key}.jpg`).toBeGreaterThan(8000);
    }

    const bgmUrl = new URL('../public/audio/bgm/bgm_tongzhou.mp3', import.meta.url);
    expect(fsMod.existsSync(bgmUrl), 'missing bgm_tongzhou.mp3').toBe(true);
    expect(fsMod.statSync(bgmUrl).size).toBeGreaterThan(100_000);

    // 所有已登记至 staticVoiceMap 的 tongzhou_ 语音均须在 public/ 物理存在（> 5KB），杜绝假路径
    for (const s of TONGZHOU_CASE.slips.filter((x) => !x.locked)) {
      const url = voiceEngine.resolveStaticUrl({ npcId: s.npcId, text: s.originalText });
      expect(url, `missing voice mapping for ${s.id}`).toMatch(/^\/audio\/voice\/tongzhou_.*\.mp3$/);
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `missing voice file: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `voice file too small: ${url}`).toBeGreaterThan(5000);
    }
    const openUrl = voiceEngine.resolveStaticUrl({
      npcId: 'narrator',
      text: 'x',
      cutsceneKey: `${TONGZHOU_CASE.id}:opening:0`,
    });
    expect(openUrl).toMatch(/^\/audio\/voice\/tongzhou_nar_open_0\.mp3$/);
    expect(fsMod.statSync(new URL(`../public${openUrl}`, import.meta.url)).size).toBeGreaterThan(5000);

    const tongzhouMappedUrls = [...Object.values(STATIC_VOICE_MAP), ...Object.values(STATIC_CUTSCENE_VOICE_MAP)].filter((u) =>
      u.includes('tongzhou')
    );
    expect(tongzhouMappedUrls.length).toBeGreaterThanOrEqual(50);
    for (const url of tongzhouMappedUrls) {
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `phantom tongzhou voice url: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `tongzhou voice file too small: ${url}`).toBeGreaterThan(5000);
    }
  });
});
