import { describe, it, expect } from 'vitest';
import { ALL_CASE_CATALOG, CATALOG_BY_CATEGORY, PLAYABLE_CASES, YANZHI_CASE } from '../src/cases';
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

const startYz = (): GameState => ({ ...createInitialGameState(YANZHI_CASE), phase: 'playing' });
const clash = (s: GameState, a: string, b: string): GameState => applyClash(s, a, b, buildLocalProposal(s, a, b));

describe('稗官公案：清 · 顺治末年《胭脂绣鞋冤案》新 3 阶黄金标准与连锁门禁校验', () => {
  it('元数据、清初东昌晨雾气候、权威典籍评点（≥4 部）、零出戏词与全 9 规则无死局校验全通过', () => {
    expect(YANZHI_CASE.id).toBe('yanzhi');
    expect(YANZHI_CASE.title).toBe('胭脂绣鞋冤案');
    expect(YANZHI_CASE.category).toBe('baiguan');
    expect(YANZHI_CASE.difficultyTier).toBe(3);
    expect(YANZHI_CASE.eraYear).toBe(1661);
    expect(YANZHI_CASE.weatherTheme).toBe('dawn-mist');
    expect(YANZHI_CASE.bgmTheme).toBe('yanzhi-mist');
    expect(YANZHI_CASE.candles).toBe(10);
    expect(YANZHI_CASE.playerRole).toContain('施闰章');

    // 权威典籍与评点 >= 4 部
    expect(YANZHI_CASE.historicalRecords.length).toBeGreaterThanOrEqual(4);
    const titles = YANZHI_CASE.historicalRecords.map((r) => r.bookTitle).join(' ');
    expect(titles).toContain('聊斋志异·胭脂');
    expect(titles).toContain('冯评本');
    expect(titles).toContain('新评');
    expect(titles).toContain('辑注');
    const histDump = JSON.stringify(YANZHI_CASE.historicalRecords);
    expect(histDump).toContain('施闰章');
    expect(histDump).toContain('吴南岱');
    expect(histDump).toContain('鄂秋隼');
    expect(histDump).toContain('毛大');

    // 骨架结构：3 证人、4 关联人物、12 证词卡、3 物证、9 规则、4 疑点
    expect(YANZHI_CASE.npcs.length).toBe(3);
    expect(YANZHI_CASE.relatedFigures?.length).toBe(4);
    expect(YANZHI_CASE.slips.length).toBe(12);
    expect(YANZHI_CASE.evidences.length).toBe(3);
    expect(YANZHI_CASE.contradictions.length).toBe(9);
    expect(YANZHI_CASE.facts.length).toBe(4);

    for (const npc of YANZHI_CASE.npcs) {
      expect(npc.confessFacts.length).toBe(1);
      expect(npc.secretUnlockFacts ?? []).toEqual([]);
      expect(npc.secretMotive.length).toBeGreaterThan(15);
    }

    // 锁档密证唯一且参与 >= 2 条规则
    const secretSlips = YANZHI_CASE.slips.filter((s) => s.locked);
    expect(secretSlips.length).toBe(1);
    expect(secretSlips[0].id).toBe('yz_slip_s4_secret');
    expect(YANZHI_CASE.contradictions.filter((r) => r.pair.includes(secretSlips[0].id)).length).toBeGreaterThanOrEqual(2);

    // 物证 0 孤儿 & 孤儿证词卡 <= 2
    const usedIds = new Set(YANZHI_CASE.contradictions.flatMap((r) => r.pair));
    for (const ev of YANZHI_CASE.evidences) {
      expect(usedIds.has(ev.id), `evidence ${ev.id} is orphan`).toBe(true);
    }
    const orphanSlips = YANZHI_CASE.slips.filter((s) => !usedIds.has(s.id));
    expect(orphanSlips.length).toBeLessThanOrEqual(2);

    // 全卷文案严禁出戏词
    const fullText = JSON.stringify(YANZHI_CASE);
    expect(fullText).not.toMatch(/AI|模型|系统|玩家|两段式|防卡关|假口供|作弊|强行圆谎|假改口/);

    // 案头自拟防撞案校验
    expect(checkDuplicateCasePrompt('清顺治末年东昌府胭脂绣鞋冤案').ok).toBe(false);
    expect(checkDuplicateCasePrompt('施闰章复勘聊斋胭脂冤狱平反鄂秋隼').ok).toBe(false);
    expect(checkDuplicateCasePrompt('宿介冒名脱绣鞋毛大行凶案').ok).toBe(false);

    // 全 9 规则无死局图校验 + >= 2 组同卡改口连锁识别
    const pool = buildAssetPoolFromCases(Object.values(PLAYABLE_CASES));
    const res = validateCaseGraph(YANZHI_CASE, { assetPool: pool });
    expect(res.valid, `validateCaseGraph(T3) errors: ${res.errors.join('; ')}`).toBe(true);
    expect(res.metrics.reachableRuleIds).toHaveLength(9);
    expect(res.metrics.sameCardCascades.length).toBeGreaterThanOrEqual(2);
    expect(res.metrics.minStepsToAllTruths).not.toBeNull();
    expect(res.metrics.minStepsToAllTruths!).toBeLessThanOrEqual(5);
  });

  it('新 3 阶零提示 + 2 组「同卡改口后才产生新破绽」连锁反应严格生效', () => {
    // 1) 新 3 阶零提示（即便残烛 <= 2 或多次问偏也恒为 null），问偏扣 1 烛、口风 +12
    const lowCandleState = { ...startYz(), candles: 2 };
    expect(getStuckHint(lowCandleState)).toBeNull();
    const afterMiss = clash(startYz(), 'yz_slip_w4', 'yz_slip_m4');
    expect(afterMiss.cutscene?.outcome).toBe('miss');
    expect(afterMiss.candles).toBe(9);
    expect(afterMiss.npcs.find((n) => n.id === 'wangshi')!.guard).toBe(67);

    // 2) 连锁 #1（同卡 v1 -> v2 -> v3）：yz-mao-wall 改写 yz_slip_m1 抛出“外巷拾鞋随手丢墙根未入卞宅”后，方触发 yz-mao-m1-shoe
    let s1 = startYz();
    // 未破前置前，点 yz_slip_m1 × yz_ev_shoe 判 miss
    expect(findRule(s1, 'yz_slip_m1', 'yz_ev_shoe')).toBeUndefined();
    expect(previewClash(s1, 'yz_slip_m1', 'yz_ev_shoe').outcome).toBe('miss');
    // 先由王氏砸松毛大口风，再击穿 yz-mao-wall 使 m1 改口翻版为 v2
    s1 = clash(s1, 'yz_slip_w1', 'yz_ev_wall');
    s1 = clash(s1, 'yz_slip_m1', 'yz_ev_wall');
    expect(s1.cutscene?.outcome).toBe('hit');
    const m1AfterR1 = s1.slips.find((x) => x.id === 'yz_slip_m1')!;
    expect(m1AfterR1.version).toBe(2);
    expect(m1AfterR1.currentText).toContain('随手丢进外巷墙根');
    // 此时用《卞宅凶案遗落红缎绣鞋与鞋底泥痕》再撞同卡 m1 -> 精准触发连锁击穿，m1 翻版至 v3 并解锁替罪羊版本
    expect(findRule(s1, 'yz_slip_m1', 'yz_ev_shoe')?.id).toBe('yz-mao-m1-shoe');
    s1 = clash(s1, 'yz_slip_m1', 'yz_ev_shoe');
    expect(s1.cutscene?.outcome).toBe('hit');
    expect(s1.cutscene?.ruleId).toBe('yz-mao-m1-shoe');
    expect(s1.slips.find((x) => x.id === 'yz_slip_m1')!.version).toBe(3);
    expect(s1.unlockedVersionIds).toContain('yz_f1_scapegoat');

    // 3) 连锁 #2：yz-wang-shoe 改写 yz_slip_w2 揭露三更宿介冒名脱鞋并绕窗炫耀后，方触发 yz-su-s2-wang2
    let s2 = startYz();
    expect(findRule(s2, 'yz_slip_s2', 'yz_slip_w2')).toBeUndefined();
    expect(previewClash(s2, 'yz_slip_s2', 'yz_slip_w2').outcome).toBe('miss');
    s2 = clash(s2, 'yz_slip_w2', 'yz_ev_shoe');
    expect(s2.slips.find((x) => x.id === 'yz_slip_w2')!.version).toBe(2);
    expect(findRule(s2, 'yz_slip_s2', 'yz_slip_w2')?.id).toBe('yz-su-s2-wang2');
    s2 = clash(s2, 'yz_slip_s2', 'yz_slip_w2');
    expect(s2.cutscene?.outcome).toBe('hit');
    expect(s2.cutscene?.ruleId).toBe('yz-su-s2-wang2');
    expect(factStatus(s2, 'yz_f3')).toBe('proven');
  });

  it('新 3 阶路线 B 假改口（毛大 2 + 宿介 1）：bluff/bluff_hold 严密，单局连踩全部 3 处后仍可 0 烛击穿并余烛 ≥3 拿 4/4 甲上', () => {
    const bluffRules = YANZHI_CASE.contradictions.filter((r) => Boolean(r.bluff));
    expect(bluffRules.map((r) => `${r.speakerNpcId}:${r.id}`)).toEqual([
      'maoda:yz-mao-wall',
      'maoda:yz-mao-coroner',
      'sujie:yz-su-s3-wang3',
    ]);
    // 预留后续 3.1 Flash TTS 1 音 2 用对齐检查
    for (const r of bluffRules) {
      expect(extractSpokenText(r.bluff!.newText).slice(0, 220)).toBe(
        extractSpokenText(r.bluff!.fallbackDialogue).slice(0, 220)
      );
    }

    // 1) 开局硬刚毛大 -> bluff，原地重复触发 bluff_hold 防刷分，且绝不提前解锁宿介密档或同卡连锁 R2
    let checkHold = startYz();
    expect(previewClash(checkHold, 'yz_slip_m1', 'yz_ev_wall').outcome).toBe('bluff');
    checkHold = clash(checkHold, 'yz_slip_m1', 'yz_ev_wall');
    expect(checkHold.cutscene?.outcome).toBe('bluff');
    expect(checkHold.cutscene?.bluffHint).toBeUndefined();
    expect(checkHold.cutscene?.newFacts).toHaveLength(0);
    expect(checkHold.npcs.find((n) => n.id === 'sujie')!.secretUnlocked).toBe(false);
    // 假改口状态下，同卡连锁 yz-mao-m1-shoe 绝对不得提前解锁！
    expect(findRule(checkHold, 'yz_slip_m1', 'yz_ev_shoe')).toBeUndefined();
    expect(previewClash(checkHold, 'yz_slip_m1', 'yz_ev_wall').outcome).toBe('bluff_hold');
    checkHold = clash(checkHold, 'yz_slip_m1', 'yz_ev_wall');
    expect(checkHold.cutscene?.outcome).toBe('bluff_hold');
    expect(checkHold.npcs.find((n) => n.id === 'maoda')!.crack).toBe(35);

    // 2) 单局连踩全部 3 条假改口 -> 0 烛免费击穿全部 3 条 -> 余烛 >= 3 拿 4/4 甲上
    let s = startYz();
    s = clash(s, 'yz_slip_s3', 'yz_slip_w3'); // bluff #1 (sujie: guard 60->50, crack 15->30)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'yz_slip_m1', 'yz_ev_wall'); // bluff #2 (maoda: guard 60->50, crack 20->35)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'yz_slip_m3', 'yz_ev_coroner'); // bluff #3 (maoda: guard 50->40, crack 35->50)
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.bluffedRuleIds).toEqual(['yz-su-s3-wang3', 'yz-mao-wall', 'yz-mao-coroner']);
    expect(s.candles).toBe(7);

    // 0 烛免费击穿毛大 m3 -> 反咬砸穿宿介口风解锁密档自供（不白送 f3）
    const ruleM3 = YANZHI_CASE.contradictions.find((r) => r.id === 'yz-mao-coroner')!;
    expect(isBluffBlocked(ruleM3, s.npcs.find((n) => n.id === 'maoda')!, 3)).toBe(false);
    s = clash(s, 'yz_slip_m3', 'yz_ev_coroner');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.npcs.find((n) => n.id === 'sujie')!.secretUnlocked).toBe(true);
    expect(factStatus(s, 'yz_f3')).toBe('open'); // 锁档密证绝不白送真相

    // 0 烛免费击穿毛大 m1 & 宿介 s3
    s = clash(s, 'yz_slip_m1', 'yz_ev_wall');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    s = clash(s, 'yz_slip_s3', 'yz_slip_w3');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(factStatus(s, 'yz_f3')).toBe('proven');

    // 审王氏 w1 × 墙外铜钱与脚印 -> 解锁 f1（余 6 烛 >= 3！）
    s = clash(s, 'yz_slip_w1', 'yz_ev_wall');
    expect(factStatus(s, 'yz_f1')).toBe('proven');
    expect(s.candles).toBe(6);

    // 补勘 2 处疑窦（同卡连锁 m1 × 绣鞋 + 宿介密档自证自打）达 6/9 判甲上 · 铁笔直书（余 4 烛 >= 3）
    s = clash(s, 'yz_slip_m1', 'yz_ev_shoe');
    s = clash(s, 'yz_slip_s1', 'yz_slip_s4_secret');
    expect(s.candles).toBe(4);
    expect(s.npcs.find((n) => n.id === 'sujie')!.confessed).toBe(true);
    const fullTruth = resolveVerdict(s, {
      yz_f1: 'yz_f1_truth',
      yz_f2: 'yz_f2_truth',
      yz_f3: 'yz_f3_truth',
      yz_f4: 'yz_f4_truth',
    });
    expect(fullTruth.ending?.id).toBe('truth');
    expect(fullTruth.ending?.rulesCleared).toBe(6);
    expect(fullTruth.ending?.grade).toBe('甲上 · 铁笔直书');
    const share = buildShareText(fullTruth);
    expect(share).toContain('《胭脂绣鞋冤案》');
    expect(share).toContain('🔎 疑窦勘破：6/9（67%）');
  });

  it('三人防线独立铁律：跳过王氏、毛大或宿介任意一人，均无法拿齐 4/4 真相', () => {
    // 场景 A：跳过宿介 -> yz_f3 永远无法查实（即使被动逼出密档也不白送 f3）
    let skipSujie = startYz();
    skipSujie = clash(skipSujie, 'yz_slip_w1', 'yz_ev_wall');
    skipSujie = clash(skipSujie, 'yz_slip_w2', 'yz_ev_shoe');
    skipSujie = clash(skipSujie, 'yz_slip_m1', 'yz_ev_wall');
    skipSujie = clash(skipSujie, 'yz_slip_m3', 'yz_ev_coroner');
    skipSujie = clash(skipSujie, 'yz_slip_m2', 'yz_slip_s4_secret');
    expect(skipSujie.npcs.find((n) => n.id === 'wangshi')!.confessed).toBe(true);
    expect(skipSujie.npcs.find((n) => n.id === 'maoda')!.confessed).toBe(true);
    expect(skipSujie.npcs.find((n) => n.id === 'sujie')!.secretUnlocked).toBe(true);
    expect(skipSujie.npcs.find((n) => n.id === 'sujie')!.confessed).toBe(false);
    expect(factStatus(skipSujie, 'yz_f3')).toBe('open');

    // 场景 B：跳过王氏 -> yz_f1 永远无法查实
    let skipWang = startYz();
    skipWang = clash(skipWang, 'yz_slip_m1', 'yz_ev_wall'); // bluff
    skipWang = clash(skipWang, 'yz_slip_m3', 'yz_ev_coroner'); // bluff -> 破门槛
    skipWang = clash(skipWang, 'yz_slip_m3', 'yz_ev_coroner'); // hit -> 解锁宿介密档
    skipWang = clash(skipWang, 'yz_slip_m1', 'yz_ev_wall'); // hit -> 毛大招供
    skipWang = clash(skipWang, 'yz_slip_s3', 'yz_slip_w3'); // hit
    skipWang = clash(skipWang, 'yz_slip_s1', 'yz_slip_s4_secret'); // hit -> 宿介招供
    expect(skipWang.npcs.find((n) => n.id === 'maoda')!.confessed).toBe(true);
    expect(skipWang.npcs.find((n) => n.id === 'sujie')!.confessed).toBe(true);
    expect(factStatus(skipWang, 'yz_f1')).toBe('open');

    // 场景 C：跳过毛大 -> yz_f2 与 yz_f4 永远无法查实，且宿介密档无法解锁
    let skipMao = startYz();
    skipMao = clash(skipMao, 'yz_slip_w1', 'yz_ev_wall');
    skipMao = clash(skipMao, 'yz_slip_w2', 'yz_ev_shoe');
    skipMao = clash(skipMao, 'yz_slip_s2', 'yz_slip_w2'); // 连锁 #2 审宿介
    skipMao = clash(skipMao, 'yz_slip_s3', 'yz_slip_w3'); // 破门槛审宿介
    expect(skipMao.npcs.find((n) => n.id === 'sujie')!.secretUnlocked).toBe(false);
    expect(skipMao.npcs.find((n) => n.id === 'maoda')!.confessed).toBe(false);
    expect(factStatus(skipMao, 'yz_f2')).toBe('open');
    expect(factStatus(skipMao, 'yz_f4')).toBe('open');
  });

  it('五种结局（truth / scapegoat / curved / sealed / partial）100% 真实对局可达，0 查证全官方判 sealed', () => {
    const zeroOfficial = resolveVerdict(startYz(), {
      yz_f1: 'yz_f1_official',
      yz_f2: 'yz_f2_official',
      yz_f3: 'yz_f3_official',
      yz_f4: 'yz_f4_official',
    });
    expect(zeroOfficial.ending?.id).toBe('sealed');

    let s = startYz();
    s = clash(s, 'yz_slip_w1', 'yz_ev_wall'); // f1_truth + 毛大 guard 60->30
    s = clash(s, 'yz_slip_m1', 'yz_ev_wall'); // f2_truth + 宿介 guard 60->30 解锁密档
    s = clash(s, 'yz_slip_m1', 'yz_ev_shoe'); // 同卡连锁 + 解锁 f1_scapegoat
    s = clash(s, 'yz_slip_m3', 'yz_ev_coroner'); // f4_truth
    s = clash(s, 'yz_slip_s3', 'yz_slip_w3'); // f3_truth

    expect(
      resolveVerdict(s, {
        yz_f1: 'yz_f1_truth',
        yz_f2: 'yz_f2_truth',
        yz_f3: 'yz_f3_truth',
        yz_f4: 'yz_f4_truth',
      }).ending?.id
    ).toBe('truth');

    expect(s.unlockedVersionIds).toContain('yz_f1_scapegoat');
    expect(
      resolveVerdict(s, {
        yz_f1: 'yz_f1_scapegoat',
        yz_f2: 'yz_f2_truth',
        yz_f3: 'yz_f3_truth',
        yz_f4: 'doubt',
      }).ending?.id
    ).toBe('scapegoat');

    expect(
      resolveVerdict(s, {
        yz_f1: 'yz_f1_official',
        yz_f2: 'yz_f2_official',
        yz_f3: 'yz_f3_official',
        yz_f4: 'yz_f4_official',
      }).ending?.id
    ).toBe('curved');

    expect(
      resolveVerdict(s, {
        yz_f1: 'yz_f1_truth',
        yz_f2: 'yz_f2_truth',
        yz_f3: 'doubt',
        yz_f4: 'doubt',
      }).ending?.id
    ).toBe('partial');
  });

  it('32 张 yz_ 美术图与专属 BGM 物理齐备，且无假语音路径写入 staticVoiceMap（保持自然静默）', async () => {
    const fsModuleName = 'node:fs';
    const fsMod = (await import(/* @vite-ignore */ fsModuleName)) as {
      existsSync: (p: URL) => boolean;
      statSync: (p: URL) => { size: number };
    };
    const artKeys = new Set<string>([
      YANZHI_CASE.backdropKey || 'yz_cover',
      ...YANZHI_CASE.openingShots.map((x) => x.artKey),
      ...YANZHI_CASE.timeSlots.map((x) => x.artKey),
      ...YANZHI_CASE.evidences.map((x) => x.artKey),
      ...(YANZHI_CASE.relatedFigures || []).map((x) => x.portraitKey),
      ...Object.values(YANZHI_CASE.endings).map((x) => x.artKey),
      ...YANZHI_CASE.npcs.flatMap((n) => ['calm', 'guarded', 'sweating', 'broken'].map((m) => `${n.portraitKey}_${m}`)),
    ]);
    expect(artKeys.size).toBe(32);
    for (const key of artKeys) {
      expect(key).toMatch(/^yz_/);
      const fileUrl = new URL(`../public/art/${key}.jpg`, import.meta.url);
      expect(fsMod.existsSync(fileUrl), `missing art file: ${key}.jpg`).toBe(true);
      expect(fsMod.statSync(fileUrl).size, `art file too small: ${key}.jpg`).toBeGreaterThan(8000);
    }

    const bgmUrl = new URL('../public/audio/bgm/bgm_yanzhi.mp3', import.meta.url);
    expect(fsMod.existsSync(bgmUrl), 'missing bgm_yanzhi.mp3').toBe(true);
    expect(fsMod.statSync(bgmUrl).size).toBeGreaterThan(100_000);

    // 已录制的 3.1 Flash TTS 语音须与物理 MP3 一一对应（>=50 条、每条 > 5KB），杜绝假路径
    for (const s of YANZHI_CASE.slips.filter((x) => !x.locked)) {
      const url = voiceEngine.resolveStaticUrl({ npcId: s.npcId, text: s.originalText });
      expect(url, `missing yanzhi slip voice: ${s.id}`).toMatch(/^\/audio\/voice\/yz_.*\.mp3$/);
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `missing yanzhi mp3: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `yanzhi mp3 too small: ${url}`).toBeGreaterThan(5000);
    }
    const openingUrl = voiceEngine.resolveStaticUrl({
      npcId: 'narrator',
      text: 'x',
      cutsceneKey: `${YANZHI_CASE.id}:opening:0`,
    });
    expect(openingUrl).toBe('/audio/voice/yz_nar_open_0.mp3');
    const yzMappedUrls = new Set(
      [...Object.values(STATIC_VOICE_MAP), ...Object.values(STATIC_CUTSCENE_VOICE_MAP)].filter(
        (u) => u.includes('/yz_') || u.includes('yanzhi')
      )
    );
    expect(yzMappedUrls.size).toBeGreaterThanOrEqual(50);
    for (const url of yzMappedUrls) {
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `phantom yz voice url: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `yz voice file too small: ${url}`).toBeGreaterThan(5000);
    }
  });

  it('四大门类一二阶配额 ≤2、稗官公案排序与 TTS 新 3 阶优先队列（50 条定编）校验', () => {
    for (const cat of CASE_CATEGORIES) {
      const list = CATALOG_BY_CATEGORY[cat.id];
      expect(list.filter((c) => c.difficultyTier === 1).length).toBeLessThanOrEqual(MAX_TIER1_PER_CATEGORY);
      expect(list.filter((c) => c.difficultyTier === 2).length).toBeLessThanOrEqual(MAX_TIER2_PER_CATEGORY);
    }
    // 稗官公案：一阶勘皮靴(1121) -> 一阶十五贯(1430) -> 二阶洪福院(1032) -> 二阶洪洞(1520) -> 三阶胭脂绣鞋(1661)
    const baiguanIds = CATALOG_BY_CATEGORY.baiguan.map((c) => c.id);
    expect(baiguanIds.indexOf('kanpixue')).toBe(0);
    expect(baiguanIds.indexOf('shiwuguan')).toBe(1);
    expect(baiguanIds.indexOf('hongfuyuan')).toBe(2);
    expect(baiguanIds.indexOf('hongdong')).toBe(3);
    expect(baiguanIds.indexOf('yanzhi')).toBe(4);
    expect(ALL_CASE_CATALOG.some((c) => c.id === 'yanzhi')).toBe(true);

    // TTS 锁定模型与 50 条定编作业（3 证人声线互异且区别于 Algenib 旁白，王氏女声 Leda）
    expect(LOCKED_MODEL).toBe('gemini-3.1-flash-tts-preview');
    expect(ROLE_ACTING.wangshi?.voice).toBe('Leda');
    const yzVoices = YANZHI_CASE.npcs.map((n) => ROLE_ACTING[n.id]?.voice);
    expect(new Set(yzVoices).size).toBe(3);
    for (const v of yzVoices) {
      expect(v).toBeTruthy();
      expect(v).not.toBe(ROLE_ACTING.narrator.voice);
    }
    const yzJobs = buildJobsForCase(YANZHI_CASE, STATIC_VOICE_MAP, STATIC_CUTSCENE_VOICE_MAP);
    expect(yzJobs).toHaveLength(50);

    // TTS 优先队列：yanzhi 自动排入新 3 阶队列（位于全部 2 阶之后、全部 4 阶之前）
    const ordered = orderCasesForTtsQueue(Object.values(PLAYABLE_CASES));
    const idxYz = ordered.findIndex((c) => c.id === 'yanzhi');
    const lastTier2Idx = ordered.reduce((acc, c, i) => ((c.difficultyTier ?? 1) === 2 ? i : acc), -1);
    const firstTier4Idx = ordered.findIndex((c) => (c.difficultyTier ?? 1) === 4);
    expect(idxYz).toBeGreaterThan(lastTier2Idx);
    expect(idxYz).toBeLessThan(firstTier4Idx);
  });
});
