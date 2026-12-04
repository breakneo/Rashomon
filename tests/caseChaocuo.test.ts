import { describe, it, expect } from 'vitest';
import { ALL_CASE_CATALOG, CATALOG_BY_CATEGORY, CHAOCUO_CASE, PLAYABLE_CASES } from '../src/cases';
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

const startCase = (): GameState => ({ ...createInitialGameState(CHAOCUO_CASE), phase: 'playing' });
const startCaseTier2 = (): GameState => ({
  ...createInitialGameState({ ...CHAOCUO_CASE, difficultyTier: 2 }),
  phase: 'playing',
});
const clash = (s: GameState, a: string, b: string): GameState => applyClash(s, a, b, buildLocalProposal(s, a, b));

describe('新 1 阶朝堂大狱：西汉 · 《东市斩晁错案》全量黄金标准校验', () => {
  it('元数据、关中风雪天气、权威史料（≥4 部）、零出戏文案与 validateCaseGraph 防死局校验全部通过', () => {
    expect(CHAOCUO_CASE.id).toBe('chaocuo');
    expect(CHAOCUO_CASE.title).toBe('东市斩晁错案');
    expect(CHAOCUO_CASE.category).toBe('chaotang');
    expect(CHAOCUO_CASE.difficultyTier).toBe(1);
    expect(CHAOCUO_CASE.eraYear).toBe(-154);
    expect(CHAOCUO_CASE.weatherTheme).toBe('blizzard');
    expect(CHAOCUO_CASE.bgmTheme).toBe('chaocuo-snow');
    expect(CHAOCUO_CASE.candles).toBe(10);

    // 权威史料 >= 4 部
    expect(CHAOCUO_CASE.historicalRecords.length).toBeGreaterThanOrEqual(4);
    const titles = CHAOCUO_CASE.historicalRecords.map((r) => r.bookTitle).join(' ');
    expect(titles).toContain('史记·袁盎晁错列传');
    expect(titles).toContain('汉书·景帝纪');
    expect(titles).toContain('汉书·晁错传');
    expect(titles).toContain('资治通鉴');

    // 全卷反出戏文案守卫
    const fullText = JSON.stringify(CHAOCUO_CASE);
    for (const banned of ['AI', '模型', '系统', '玩家', '两段式', '防卡关', '假口供', '假改口', '强行圆谎']) {
      expect(fullText, `CHAOCUO_CASE must not contain "${banned}"`).not.toContain(banned);
    }

    // 三人防线与骨架硬约束
    expect(CHAOCUO_CASE.npcs).toHaveLength(3);
    expect(CHAOCUO_CASE.relatedFigures).toHaveLength(4);
    expect(CHAOCUO_CASE.slips).toHaveLength(12);
    expect(CHAOCUO_CASE.evidences).toHaveLength(3);
    expect(CHAOCUO_CASE.contradictions).toHaveLength(9);
    expect(CHAOCUO_CASE.facts).toHaveLength(4);

    for (const npc of CHAOCUO_CASE.npcs) {
      expect(npc.confessFacts).toHaveLength(1);
      expect(npc.secretUnlockFacts ?? []).toEqual([]);
      expect(npc.secretMotive.length).toBeGreaterThan(20);
    }

    const secretSlips = CHAOCUO_CASE.slips.filter((s) => s.locked);
    expect(secretSlips).toHaveLength(1);
    expect(secretSlips[0].id).toBe('chaocuo_slip_j4_secret');
    expect(CHAOCUO_CASE.contradictions.filter((r) => r.pair.includes(secretSlips[0].id)).length).toBeGreaterThanOrEqual(1);

    // 物证 0 孤儿、孤儿证词卡 <= 2 张
    const usedIds = new Set(CHAOCUO_CASE.contradictions.flatMap((r) => r.pair));
    const orphanEvs = CHAOCUO_CASE.evidences.filter((e) => !usedIds.has(e.id));
    expect(orphanEvs).toHaveLength(0);
    const orphanSlips = CHAOCUO_CASE.slips.filter((s) => !usedIds.has(s.id));
    expect(orphanSlips.length).toBeLessThanOrEqual(2);

    // 防死局图校验
    const pool = buildAssetPoolFromCases(Object.values(PLAYABLE_CASES));
    const res = validateCaseGraph(CHAOCUO_CASE, { assetPool: pool });
    expect(res.valid, `validateCaseGraph errors: ${res.errors.join('; ')}`).toBe(true);
    expect(res.metrics.reachableRuleIds).toHaveLength(9);
    expect(res.metrics.minStepsToAllTruths).not.toBeNull();
    expect(res.metrics.minStepsToAllTruths!).toBeLessThanOrEqual(6);

    // 四大门类一/二阶配额 <= 2 且同门类内朝代排序（西汉 -154 在南宋 1142 之前）
    for (const cat of CASE_CATEGORIES) {
      const list = CATALOG_BY_CATEGORY[cat.id];
      expect(list.filter((c) => c.difficultyTier === 1).length).toBeLessThanOrEqual(MAX_TIER1_PER_CATEGORY);
      expect(list.filter((c) => c.difficultyTier === 2).length).toBeLessThanOrEqual(MAX_TIER2_PER_CATEGORY);
    }
    const chaotangT1 = CATALOG_BY_CATEGORY.chaotang.filter((c) => c.difficultyTier === 1).map((c) => c.id);
    expect(chaotangT1.indexOf('chaocuo')).toBeGreaterThanOrEqual(0);
    expect(chaotangT1.indexOf('chaocuo')).toBeLessThan(chaotangT1.indexOf('fengboting'));
    expect(ALL_CASE_CATALOG.some((c) => c.id === 'chaocuo')).toBe(true);
  });

  it('2+1 门控资产（袁盎 2 + 中尉嘉 1）：一阶免门控直击；二阶及以上完整触发 3 轮门控与 0 烛击穿并余烛 ≥ 3 拿 4/4 甲上', () => {
    const bluffRules = CHAOCUO_CASE.contradictions.filter((r) => Boolean(r.bluff));
    expect(bluffRules.map((r) => `${r.speakerNpcId}:${r.id}`)).toEqual([
      'yuanang:chaocuo-yuan-wuli',
      'yuanang:chaocuo-yuan-edict',
      'zhongweijia:chaocuo-jia-edict',
    ]);
    // 1 音 2 用对齐检查（预留后续 3.1-Flash TTS 补录）
    for (const r of bluffRules) {
      expect(extractSpokenText(r.bluff!.newText).slice(0, 220)).toBe(
        extractSpokenText(r.bluff!.fallbackDialogue).slice(0, 220)
      );
    }

    // 1) 新 1 阶默认游玩：跳过 bluff 直接击穿并反咬解锁中尉嘉漆匣密档
    const sTier1 = startCase();
    expect(previewClash(sTier1, 'chaocuo_slip_y2', 'chaocuo_ev_edict').outcome).toBe('hit');
    const afterTier1 = clash(sTier1, 'chaocuo_slip_y2', 'chaocuo_ev_edict');
    expect(afterTier1.cutscene?.outcome).toBe('hit');
    expect(afterTier1.npcs.find((n) => n.id === 'zhongweijia')!.secretUnlocked).toBe(true);

    // 2) 二阶及以上：开局硬刚袁盎 -> bluff，原地复点 -> bluff_hold 防刷分
    let hold = startCaseTier2();
    expect(previewClash(hold, 'chaocuo_slip_y2', 'chaocuo_ev_edict').outcome).toBe('bluff');
    hold = clash(hold, 'chaocuo_slip_y2', 'chaocuo_ev_edict');
    expect(hold.cutscene?.outcome).toBe('bluff');
    expect(hold.cutscene?.bluffHint).toBeUndefined();
    expect(hold.cutscene?.newFacts).toHaveLength(0);
    expect(hold.npcs.find((n) => n.id === 'zhongweijia')!.secretUnlocked).toBe(false);
    expect(previewClash(hold, 'chaocuo_slip_y2', 'chaocuo_ev_edict').outcome).toBe('bluff_hold');
    hold = clash(hold, 'chaocuo_slip_y2', 'chaocuo_ev_edict');
    expect(hold.cutscene?.outcome).toBe('bluff_hold');
    expect(hold.npcs.find((n) => n.id === 'yuanang')!.crack).toBe(30);

    // 3) 二阶及以上：单局连踩全部 3 条门控后回头 0 烛免费击穿并余烛 >= 3 拿 4/4 甲上
    let s = startCaseTier2();
    s = clash(s, 'chaocuo_slip_j2', 'chaocuo_ev_edict'); // bluff #1 (中尉嘉)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'chaocuo_slip_y1', 'chaocuo_ev_wuli'); // bluff #2 (袁盎)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'chaocuo_slip_y2', 'chaocuo_ev_edict'); // bluff #3 (袁盎破门槛)
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.bluffedRuleIds).toEqual(['chaocuo-jia-edict', 'chaocuo-yuan-wuli', 'chaocuo-yuan-edict']);
    expect(s.candles).toBe(7);

    // 回头 0 烛击穿袁盎 y2 -> 反咬解锁中尉嘉漆匣密档并压破中尉嘉门控
    const ruleY2 = CHAOCUO_CASE.contradictions.find((r) => r.id === 'chaocuo-yuan-edict')!;
    expect(isBluffBlocked(ruleY2, s.npcs.find((n) => n.id === 'yuanang')!, 2)).toBe(false);
    s = clash(s, 'chaocuo_slip_y2', 'chaocuo_ev_edict');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.npcs.find((n) => n.id === 'zhongweijia')!.secretUnlocked).toBe(true);
    expect(factStatus(s, 'chaocuo_f3')).toBe('open'); // 密档不白送真相

    // 0 烛击穿袁盎 y1 -> 解锁替罪羊版本
    s = clash(s, 'chaocuo_slip_y1', 'chaocuo_ev_wuli');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.unlockedVersionIds).toContain('chaocuo_f2_scapegoat');

    // 0 烛击穿中尉嘉 j2 -> 中尉嘉招供解锁 f3
    s = clash(s, 'chaocuo_slip_j2', 'chaocuo_ev_edict');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.npcs.find((n) => n.id === 'zhongweijia')!.confessed).toBe(true);
    expect(factStatus(s, 'chaocuo_f3')).toBe('proven');

    // 审窦婴 d2 与 d4 -> 集齐 f2 与 f4（余 5 烛）
    s = clash(s, 'chaocuo_slip_d2', 'chaocuo_ev_edict');
    s = clash(s, 'chaocuo_slip_d4', 'chaocuo_ev_deng');
    expect(s.candles).toBe(5);
    expect(factStatus(s, 'chaocuo_f1')).toBe('proven');
    expect(factStatus(s, 'chaocuo_f2')).toBe('proven');
    expect(factStatus(s, 'chaocuo_f3')).toBe('proven');
    expect(factStatus(s, 'chaocuo_f4')).toBe('proven');

    // 补勘密档自证达 6/9 判甲上（余 4 烛 >= 3）
    s = clash(s, 'chaocuo_slip_j3', 'chaocuo_slip_j4_secret');
    expect(s.candles).toBe(4);
    const ended = resolveVerdict(s, {
      chaocuo_f1: 'chaocuo_f1_truth',
      chaocuo_f2: 'chaocuo_f2_truth',
      chaocuo_f3: 'chaocuo_f3_truth',
      chaocuo_f4: 'chaocuo_f4_truth',
    });
    expect(ended.ending?.id).toBe('truth');
    expect(ended.ending?.rulesCleared).toBe(6);
    expect(ended.ending?.grade).toBe('甲上 · 铁笔直书');
    const share = buildShareText(ended);
    expect(share).toContain('《东市斩晁错案》');
    expect(share).toContain('🔎 疑窦勘破：6/9（67%）');
  });

  it('三人防线独立铁律：跳过窦婴、袁盎或中尉嘉任意一人，均无法拿齐 4/4 真相', () => {
    // A: 跳过袁盎 -> chaocuo_f1 无法查实
    let skipYuan = startCase();
    skipYuan = clash(skipYuan, 'chaocuo_slip_d2', 'chaocuo_ev_edict');
    skipYuan = clash(skipYuan, 'chaocuo_slip_d1', 'chaocuo_ev_wuli');
    skipYuan = clash(skipYuan, 'chaocuo_slip_d4', 'chaocuo_ev_deng');
    skipYuan = clash(skipYuan, 'chaocuo_slip_j2', 'chaocuo_ev_edict');
    expect(skipYuan.npcs.find((n) => n.id === 'douying')!.confessed).toBe(true);
    expect(factStatus(skipYuan, 'chaocuo_f1')).toBe('open');

    // B: 跳过窦婴 -> chaocuo_f2 永远无法查实（仅有替罪羊口径，无真相）
    let skipDou = startCase();
    skipDou = clash(skipDou, 'chaocuo_slip_y1', 'chaocuo_ev_wuli');
    skipDou = clash(skipDou, 'chaocuo_slip_y2', 'chaocuo_ev_edict');
    skipDou = clash(skipDou, 'chaocuo_slip_y4', 'chaocuo_ev_deng');
    skipDou = clash(skipDou, 'chaocuo_slip_y3', 'chaocuo_slip_j4_secret');
    skipDou = clash(skipDou, 'chaocuo_slip_j2', 'chaocuo_ev_edict');
    skipDou = clash(skipDou, 'chaocuo_slip_j3', 'chaocuo_slip_j4_secret');
    expect(skipDou.npcs.find((n) => n.id === 'yuanang')!.confessed).toBe(true);
    expect(skipDou.npcs.find((n) => n.id === 'zhongweijia')!.confessed).toBe(true);
    expect(factStatus(skipDou, 'chaocuo_f2')).not.toBe('proven');
    expect(skipDou.unlockedVersionIds).not.toContain('chaocuo_f2_truth');

    // C: 跳过中尉嘉 -> chaocuo_f3 永远无法查实（即使逼出漆匣密档也不白送真相）
    let skipJia = startCase();
    skipJia = clash(skipJia, 'chaocuo_slip_d2', 'chaocuo_ev_edict');
    skipJia = clash(skipJia, 'chaocuo_slip_d1', 'chaocuo_ev_wuli');
    skipJia = clash(skipJia, 'chaocuo_slip_d4', 'chaocuo_ev_deng');
    skipJia = clash(skipJia, 'chaocuo_slip_y1', 'chaocuo_ev_wuli');
    skipJia = clash(skipJia, 'chaocuo_slip_y2', 'chaocuo_ev_edict');
    skipJia = clash(skipJia, 'chaocuo_slip_y4', 'chaocuo_ev_deng');
    skipJia = clash(skipJia, 'chaocuo_slip_y3', 'chaocuo_slip_j4_secret');
    expect(skipJia.npcs.find((n) => n.id === 'douying')!.confessed).toBe(true);
    expect(skipJia.npcs.find((n) => n.id === 'yuanang')!.confessed).toBe(true);
    expect(skipJia.npcs.find((n) => n.id === 'zhongweijia')!.secretUnlocked).toBe(true);
    expect(factStatus(skipJia, 'chaocuo_f3')).toBe('open');
  });

  it('全 9 条规则无死局可全部勘破（9/9 甲上 · 纤毫毕现），五结局 100% 真实可达', () => {
    // 1. sealed（0 查证全官方）
    const sealed = resolveVerdict(startCase(), {
      chaocuo_f1: 'chaocuo_f1_official',
      chaocuo_f2: 'chaocuo_f2_official',
      chaocuo_f3: 'chaocuo_f3_official',
      chaocuo_f4: 'chaocuo_f4_official',
    });
    expect(sealed.ending?.id).toBe('sealed');

    // 跑通全 9 条规则
    let s = startCase();
    const allPairs: [string, string][] = [
      ['chaocuo_slip_d2', 'chaocuo_ev_edict'],
      ['chaocuo_slip_d1', 'chaocuo_ev_wuli'],
      ['chaocuo_slip_d4', 'chaocuo_ev_deng'],
      ['chaocuo_slip_y1', 'chaocuo_ev_wuli'],
      ['chaocuo_slip_y2', 'chaocuo_ev_edict'],
      ['chaocuo_slip_y4', 'chaocuo_ev_deng'],
      ['chaocuo_slip_j2', 'chaocuo_ev_edict'],
      ['chaocuo_slip_j3', 'chaocuo_slip_j4_secret'],
      ['chaocuo_slip_y3', 'chaocuo_slip_j4_secret'],
    ];
    for (const [a, b] of allPairs) {
      s = clash(s, a, b);
      expect(s.cutscene?.outcome, `pair ${a} x ${b}`).toBe('hit');
    }
    expect(s.usedRuleIds).toHaveLength(9);
    expect(s.candles).toBe(1);

    // 2. truth 9/9 纤毫毕现
    const truth9 = resolveVerdict(s, {
      chaocuo_f1: 'chaocuo_f1_truth',
      chaocuo_f2: 'chaocuo_f2_truth',
      chaocuo_f3: 'chaocuo_f3_truth',
      chaocuo_f4: 'chaocuo_f4_truth',
    });
    expect(truth9.ending?.id).toBe('truth');
    expect(truth9.ending?.rulesCleared).toBe(9);
    expect(truth9.ending?.grade).toBe('甲上 · 纤毫毕现');

    // 3. scapegoat
    expect(s.unlockedVersionIds).toContain('chaocuo_f2_scapegoat');
    expect(
      resolveVerdict(s, {
        chaocuo_f1: 'chaocuo_f1_truth',
        chaocuo_f2: 'chaocuo_f2_scapegoat',
        chaocuo_f3: 'doubt',
        chaocuo_f4: 'doubt',
      }).ending?.id
    ).toBe('scapegoat');

    // 4. curved
    expect(
      resolveVerdict(s, {
        chaocuo_f1: 'chaocuo_f1_official',
        chaocuo_f2: 'chaocuo_f2_official',
        chaocuo_f3: 'chaocuo_f3_official',
        chaocuo_f4: 'chaocuo_f4_official',
      }).ending?.id
    ).toBe('curved');

    // 5. partial
    expect(
      resolveVerdict(s, {
        chaocuo_f1: 'chaocuo_f1_truth',
        chaocuo_f2: 'chaocuo_f2_truth',
        chaocuo_f3: 'doubt',
        chaocuo_f4: 'doubt',
      }).ending?.id
    ).toBe('partial');
  });

  it('32 张 chaocuo_ 美术图与专属 BGM 文件物理齐备，暂不录制语音且 staticVoiceMap 零假路径', async () => {
    const fsModuleName = 'node:fs';
    const fsMod = (await import(/* @vite-ignore */ fsModuleName)) as {
      existsSync: (p: URL) => boolean;
      statSync: (p: URL) => { size: number };
    };
    const artKeys = new Set<string>([
      CHAOCUO_CASE.backdropKey || 'chaocuo_cover',
      ...CHAOCUO_CASE.openingShots.map((x) => x.artKey),
      ...CHAOCUO_CASE.timeSlots.map((x) => x.artKey),
      ...CHAOCUO_CASE.evidences.map((x) => x.artKey),
      ...(CHAOCUO_CASE.relatedFigures || []).map((x) => x.portraitKey),
      ...Object.values(CHAOCUO_CASE.endings).map((x) => x.artKey),
      ...CHAOCUO_CASE.npcs.flatMap((n) => ['calm', 'guarded', 'sweating', 'broken'].map((m) => `${n.portraitKey}_${m}`)),
    ]);
    expect(artKeys.size).toBe(32);
    for (const key of artKeys) {
      expect(key).toMatch(/^chaocuo_/);
      const fileUrl = new URL(`../public/art/${key}.jpg`, import.meta.url);
      expect(fsMod.existsSync(fileUrl), `missing art file: ${key}.jpg`).toBe(true);
      expect(fsMod.statSync(fileUrl).size, `art file too small: ${key}.jpg`).toBeGreaterThan(8000);
    }

    const bgmUrl = new URL('../public/audio/bgm/bgm_chaocuo.mp3', import.meta.url);
    expect(fsMod.existsSync(bgmUrl), 'missing bgm_chaocuo.mp3').toBe(true);
    expect(fsMod.statSync(bgmUrl).size).toBeGreaterThan(100_000);

    // 所有已登记至 staticVoiceMap 的 chaocuo_ 语音均须在 public/ 物理存在（> 5KB），杜绝假路径
    for (const s of CHAOCUO_CASE.slips.filter((x) => !x.locked)) {
      const url = voiceEngine.resolveStaticUrl({ npcId: s.npcId, text: s.originalText });
      expect(url, `missing voice mapping for ${s.id}`).toMatch(/^\/audio\/voice\/chaocuo_.*\.mp3$/);
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `missing voice file: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `voice file too small: ${url}`).toBeGreaterThan(5000);
    }
    const openUrl = voiceEngine.resolveStaticUrl({
      npcId: 'narrator',
      text: 'x',
      cutsceneKey: `${CHAOCUO_CASE.id}:opening:0`,
    });
    expect(openUrl).toMatch(/^\/audio\/voice\/chaocuo_nar_open_0\.mp3$/);
    expect(fsMod.statSync(new URL(`../public${openUrl}`, import.meta.url)).size).toBeGreaterThan(5000);

    const chaocuoMappedUrls = [...Object.values(STATIC_VOICE_MAP), ...Object.values(STATIC_CUTSCENE_VOICE_MAP)].filter((u) =>
      u.includes('chaocuo')
    );
    expect(chaocuoMappedUrls.length).toBeGreaterThan(0);
    for (const url of chaocuoMappedUrls) {
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `phantom chaocuo voice url: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `chaocuo voice file too small: ${url}`).toBeGreaterThan(5000);
    }
  });
});
