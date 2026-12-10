import { describe, it, expect } from 'vitest';
import { ALL_CASE_CATALOG, BEIQUE_CASE, CATALOG_BY_CATEGORY, PLAYABLE_CASES } from '../src/cases';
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

const startBq = (): GameState => ({ ...createInitialGameState(BEIQUE_CASE), phase: 'playing' });
const clash = (s: GameState, a: string, b: string): GameState => applyClash(s, a, b, buildLocalProposal(s, a, b));

describe('郡县奇冤：西汉 · 始元五年《长安北阙假太子案》新 3 阶黄金标准与连锁门禁校验', () => {
  it('元数据、西汉始元五年雨雪气候、权威史料（≥4 部含异文张延年）、零出戏词与全 9 规则无死局校验全通过', () => {
    expect(BEIQUE_CASE.id).toBe('beique');
    expect(BEIQUE_CASE.title).toBe('长安北阙假太子案');
    expect(BEIQUE_CASE.category).toBe('junxian');
    expect(BEIQUE_CASE.difficultyTier).toBe(3);
    expect(BEIQUE_CASE.eraYear).toBe(-82);
    expect(BEIQUE_CASE.weatherTheme).toBe('sleet');
    expect(BEIQUE_CASE.bgmTheme).toBe('beique-sleet');
    expect(BEIQUE_CASE.candles).toBe(10);
    expect(BEIQUE_CASE.playerRole).toContain('隽不疑');

    // 权威史料 >= 4 部且保留成方遂 / 异文张延年
    expect(BEIQUE_CASE.historicalRecords.length).toBeGreaterThanOrEqual(4);
    const titles = BEIQUE_CASE.historicalRecords.map((r) => r.bookTitle).join(' ');
    expect(titles).toContain('隽不疑传');
    expect(titles).toContain('昭帝纪');
    expect(titles).toContain('武五子传');
    expect(titles).toContain('资治通鉴');
    const histDump = JSON.stringify(BEIQUE_CASE.historicalRecords);
    expect(histDump).toContain('成方遂');
    expect(histDump).toContain('张延年');

    // 骨架结构：3 证人、4 关联人物、12 证词卡、3 物证、9 规则、4 疑点
    expect(BEIQUE_CASE.npcs.length).toBe(3);
    expect(BEIQUE_CASE.relatedFigures?.length).toBe(4);
    expect(BEIQUE_CASE.slips.length).toBe(12);
    expect(BEIQUE_CASE.evidences.length).toBe(3);
    expect(BEIQUE_CASE.contradictions.length).toBe(9);
    expect(BEIQUE_CASE.facts.length).toBe(4);

    for (const npc of BEIQUE_CASE.npcs) {
      expect(npc.confessFacts.length).toBe(1);
      expect(npc.secretUnlockFacts ?? []).toEqual([]);
      expect(npc.secretMotive.length).toBeGreaterThan(15);
    }

    // 锁档密证唯一且参与 >= 2 条规则
    const secretSlips = BEIQUE_CASE.slips.filter((s) => s.locked);
    expect(secretSlips.length).toBe(1);
    expect(secretSlips[0].id).toBe('bq_slip_s4_secret');
    expect(BEIQUE_CASE.contradictions.filter((r) => r.pair.includes(secretSlips[0].id)).length).toBeGreaterThanOrEqual(2);

    // 物证 0 孤儿 & 孤儿证词卡 <= 2
    const usedIds = new Set(BEIQUE_CASE.contradictions.flatMap((r) => r.pair));
    for (const ev of BEIQUE_CASE.evidences) {
      expect(usedIds.has(ev.id), `evidence ${ev.id} is orphan`).toBe(true);
    }
    const orphanSlips = BEIQUE_CASE.slips.filter((s) => !usedIds.has(s.id));
    expect(orphanSlips.length).toBeLessThanOrEqual(2);

    // 全卷文案严禁出戏词
    const fullText = JSON.stringify(BEIQUE_CASE);
    expect(fullText).not.toMatch(/AI|模型|系统|玩家|两段式|防卡关|假口供|作弊|强行圆谎|假改口/);

    // 案头自拟防撞案校验
    expect(checkDuplicateCasePrompt('西汉长安北阙假太子案成方遂').ok).toBe(false);
    expect(checkDuplicateCasePrompt('隽不疑叱吏收缚假卫太子案').ok).toBe(false);
    expect(checkDuplicateCasePrompt('始元五年张延年乘黄犊车冒认太子').ok).toBe(false);

    // 全 9 规则无死局图校验 + >= 2 组同卡改口连锁识别
    const pool = buildAssetPoolFromCases(Object.values(PLAYABLE_CASES));
    const res = validateCaseGraph(BEIQUE_CASE, { assetPool: pool });
    expect(res.valid, `validateCaseGraph(T3) errors: ${res.errors.join('; ')}`).toBe(true);
    expect(res.metrics.reachableRuleIds).toHaveLength(9);
    expect(res.metrics.sameCardCascades.length).toBeGreaterThanOrEqual(2);
    expect(res.metrics.minStepsToAllTruths).not.toBeNull();
    expect(res.metrics.minStepsToAllTruths!).toBeLessThanOrEqual(5);
  });

  it('新 3 阶零提示 + 2 组「同卡改口后才产生新破绽」连锁反应严格生效', () => {
    // 1) 新 3 阶零提示（即便残烛 <= 2 或多次问偏也恒为 null），问偏扣 1 烛、口风 +12
    const lowCandleState = { ...startBq(), candles: 2 };
    expect(getStuckHint(lowCandleState)).toBeNull();
    const afterMiss = clash(startBq(), 'bq_slip_h4', 'bq_slip_c4');
    expect(afterMiss.cutscene?.outcome).toBe('miss');
    expect(afterMiss.candles).toBe(9);
    expect(afterMiss.npcs.find((n) => n.id === 'huxianli')!.guard).toBe(67);

    // 2) 连锁 #1（同卡 v1 -> v2 -> v3）：bq-cheng-census 改写 bq_slip_c1 抛出“忠仆替死”后，方触发 bq-cheng-c1-burial
    let s1 = startBq();
    // 未破前置前，点 bq_slip_c1 × bq_ev_burial 判 miss
    expect(findRule(s1, 'bq_slip_c1', 'bq_ev_burial')).toBeUndefined();
    expect(previewClash(s1, 'bq_slip_c1', 'bq_ev_burial').outcome).toBe('miss');
    // 先由赵里老砸松成方遂口风，再击穿 bq-cheng-census 使 c1 改口翻版为 v2
    s1 = clash(s1, 'bq_slip_h1', 'bq_ev_burial');
    s1 = clash(s1, 'bq_slip_c1', 'bq_ev_census');
    expect(s1.cutscene?.outcome).toBe('hit');
    const c1AfterR1 = s1.slips.find((x) => x.id === 'bq_slip_c1')!;
    expect(c1AfterR1.version).toBe(2);
    expect(c1AfterR1.currentText).toContain('忠仆');
    // 此时用《泉鸠里验尸葬录》再撞同卡 c1 -> 精准触发连锁击穿，c1 翻版至 v3 并解锁替罪羊版本
    expect(findRule(s1, 'bq_slip_c1', 'bq_ev_burial')?.id).toBe('bq-cheng-c1-burial');
    s1 = clash(s1, 'bq_slip_c1', 'bq_ev_burial');
    expect(s1.cutscene?.outcome).toBe('hit');
    expect(s1.cutscene?.ruleId).toBe('bq-cheng-c1-burial');
    expect(s1.slips.find((x) => x.id === 'bq_slip_c1')!.version).toBe(3);
    expect(s1.unlockedVersionIds).toContain('bq_f1_scapegoat');

    // 3) 连锁 #2：bq-hu-census 改写 bq_slip_h2 揭露去年秋见周舍人入卦摊递钱后，方触发 bq-she-s2-hu2
    let s2 = startBq();
    expect(findRule(s2, 'bq_slip_s2', 'bq_slip_h2')).toBeUndefined();
    expect(previewClash(s2, 'bq_slip_s2', 'bq_slip_h2').outcome).toBe('miss');
    s2 = clash(s2, 'bq_slip_h2', 'bq_ev_census');
    expect(s2.slips.find((x) => x.id === 'bq_slip_h2')!.version).toBe(2);
    expect(findRule(s2, 'bq_slip_s2', 'bq_slip_h2')?.id).toBe('bq-she-s2-hu2');
    s2 = clash(s2, 'bq_slip_s2', 'bq_slip_h2');
    expect(s2.cutscene?.outcome).toBe('hit');
    expect(s2.cutscene?.ruleId).toBe('bq-she-s2-hu2');
    expect(factStatus(s2, 'bq_f3')).toBe('proven');
  });

  it('新 3 阶路线 B 假改口（成方遂 2 + 周舍人 1）：bluff/bluff_hold 严密，单局连踩全部 3 处后仍可 0 烛击穿并余烛 ≥3 拿 4/4 甲上', () => {
    const bluffRules = BEIQUE_CASE.contradictions.filter((r) => Boolean(r.bluff));
    expect(bluffRules.map((r) => `${r.speakerNpcId}:${r.id}`)).toEqual([
      'chengfangsui:bq-cheng-census',
      'chengfangsui:bq-cheng-palace',
      'sheren:bq-she-s3-hu3',
    ]);
    // 预留后续 3.1 Flash TTS 1 音 2 用对齐检查
    for (const r of bluffRules) {
      expect(extractSpokenText(r.bluff!.newText).slice(0, 220)).toBe(
        extractSpokenText(r.bluff!.fallbackDialogue).slice(0, 220)
      );
    }

    // 1) 开局硬刚成方遂 -> bluff，原地重复触发 bluff_hold 防刷分，且绝不提前解锁周舍人密档或同卡连锁 R2
    let checkHold = startBq();
    expect(previewClash(checkHold, 'bq_slip_c1', 'bq_ev_census').outcome).toBe('bluff');
    checkHold = clash(checkHold, 'bq_slip_c1', 'bq_ev_census');
    expect(checkHold.cutscene?.outcome).toBe('bluff');
    expect(checkHold.cutscene?.bluffHint).toBeUndefined();
    expect(checkHold.cutscene?.newFacts).toHaveLength(0);
    expect(checkHold.npcs.find((n) => n.id === 'sheren')!.secretUnlocked).toBe(false);
    // 假改口状态下，同卡连锁 bq-cheng-c1-burial 绝对不得提前解锁！
    expect(findRule(checkHold, 'bq_slip_c1', 'bq_ev_burial')).toBeUndefined();
    expect(previewClash(checkHold, 'bq_slip_c1', 'bq_ev_census').outcome).toBe('bluff_hold');
    checkHold = clash(checkHold, 'bq_slip_c1', 'bq_ev_census');
    expect(checkHold.cutscene?.outcome).toBe('bluff_hold');
    expect(checkHold.npcs.find((n) => n.id === 'chengfangsui')!.crack).toBe(35);

    // 2) 单局连踩全部 3 条假改口 -> 0 烛免费击穿全部 3 条 -> 余烛 >= 3 拿 4/4 甲上
    let s = startBq();
    s = clash(s, 'bq_slip_s3', 'bq_slip_h3'); // bluff #1 (sheren: guard 60->50, crack 15->30)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'bq_slip_c1', 'bq_ev_census'); // bluff #2 (cheng: guard 60->50, crack 20->35)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'bq_slip_c3', 'bq_ev_palace'); // bluff #3 (cheng: guard 50->40, crack 35->50)
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.bluffedRuleIds).toEqual(['bq-she-s3-hu3', 'bq-cheng-census', 'bq-cheng-palace']);
    expect(s.candles).toBe(7);

    // 0 烛免费击穿成方遂 c3 -> 反咬砸穿周舍人口风解锁密档契约（不白送 f3）
    const ruleC3 = BEIQUE_CASE.contradictions.find((r) => r.id === 'bq-cheng-palace')!;
    expect(isBluffBlocked(ruleC3, s.npcs.find((n) => n.id === 'chengfangsui')!, 3)).toBe(false);
    s = clash(s, 'bq_slip_c3', 'bq_ev_palace');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.npcs.find((n) => n.id === 'sheren')!.secretUnlocked).toBe(true);
    expect(factStatus(s, 'bq_f3')).toBe('open'); // 锁档密证绝不白送真相

    // 0 烛免费击穿成方遂 c1 & 周舍人 s3
    s = clash(s, 'bq_slip_c1', 'bq_ev_census');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    s = clash(s, 'bq_slip_s3', 'bq_slip_h3');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(factStatus(s, 'bq_f3')).toBe('proven');

    // 审赵里老 h1 × 泉鸠里验尸葬录 -> 解锁 f1（余 6 烛 >= 3！）
    s = clash(s, 'bq_slip_h1', 'bq_ev_burial');
    expect(factStatus(s, 'bq_f1')).toBe('proven');
    expect(s.candles).toBe(6);

    // 补勘 2 处疑窦（同卡连锁 c1 × 葬录 + 周舍人密档自证自打）达 6/9 判甲上 · 铁笔直书（余 4 烛 >= 3）
    s = clash(s, 'bq_slip_c1', 'bq_ev_burial');
    s = clash(s, 'bq_slip_s1', 'bq_slip_s4_secret');
    expect(s.candles).toBe(4);
    expect(s.npcs.find((n) => n.id === 'sheren')!.confessed).toBe(true);
    const fullTruth = resolveVerdict(s, {
      bq_f1: 'bq_f1_truth',
      bq_f2: 'bq_f2_truth',
      bq_f3: 'bq_f3_truth',
      bq_f4: 'bq_f4_truth',
    });
    expect(fullTruth.ending?.id).toBe('truth');
    expect(fullTruth.ending?.rulesCleared).toBe(6);
    expect(fullTruth.ending?.grade).toBe('甲上 · 铁笔直书');
    const share = buildShareText(fullTruth);
    expect(share).toContain('《长安北阙假太子案》');
    expect(share).toContain('🔎 疑窦勘破：6/9（67%）');
  });

  it('三人防线独立铁律：跳过赵里老、成方遂或周舍人任意一人，均无法拿齐 4/4 真相', () => {
    // 场景 A：跳过周舍人 -> bq_f3 永远无法查实（即使被动逼出密档也不白送 f3）
    let skipSheren = startBq();
    skipSheren = clash(skipSheren, 'bq_slip_h1', 'bq_ev_burial');
    skipSheren = clash(skipSheren, 'bq_slip_h2', 'bq_ev_census');
    skipSheren = clash(skipSheren, 'bq_slip_c1', 'bq_ev_census');
    skipSheren = clash(skipSheren, 'bq_slip_c3', 'bq_ev_palace');
    skipSheren = clash(skipSheren, 'bq_slip_c2', 'bq_slip_s4_secret');
    expect(skipSheren.npcs.find((n) => n.id === 'huxianli')!.confessed).toBe(true);
    expect(skipSheren.npcs.find((n) => n.id === 'chengfangsui')!.confessed).toBe(true);
    expect(skipSheren.npcs.find((n) => n.id === 'sheren')!.secretUnlocked).toBe(true);
    expect(skipSheren.npcs.find((n) => n.id === 'sheren')!.confessed).toBe(false);
    expect(factStatus(skipSheren, 'bq_f3')).toBe('open');

    // 场景 B：跳过赵里老 -> bq_f1 永远无法查实
    let skipHu = startBq();
    skipHu = clash(skipHu, 'bq_slip_c1', 'bq_ev_census'); // bluff
    skipHu = clash(skipHu, 'bq_slip_c3', 'bq_ev_palace'); // bluff -> 破门槛
    skipHu = clash(skipHu, 'bq_slip_c3', 'bq_ev_palace'); // hit -> 解锁周舍人密档
    skipHu = clash(skipHu, 'bq_slip_c1', 'bq_ev_census'); // hit -> 成方遂招供
    skipHu = clash(skipHu, 'bq_slip_s3', 'bq_slip_h3'); // hit
    skipHu = clash(skipHu, 'bq_slip_s1', 'bq_slip_s4_secret'); // hit -> 周舍人招供
    expect(skipHu.npcs.find((n) => n.id === 'chengfangsui')!.confessed).toBe(true);
    expect(skipHu.npcs.find((n) => n.id === 'sheren')!.confessed).toBe(true);
    expect(factStatus(skipHu, 'bq_f1')).toBe('open');

    // 场景 C：跳过成方遂 -> bq_f2 与 bq_f4 永远无法查实，且周舍人密档无法解锁
    let skipCheng = startBq();
    skipCheng = clash(skipCheng, 'bq_slip_h1', 'bq_ev_burial');
    skipCheng = clash(skipCheng, 'bq_slip_h2', 'bq_ev_census');
    skipCheng = clash(skipCheng, 'bq_slip_s2', 'bq_slip_h2'); // 连锁 #2 审周舍人
    skipCheng = clash(skipCheng, 'bq_slip_s3', 'bq_slip_h3'); // 破门槛审周舍人
    expect(skipCheng.npcs.find((n) => n.id === 'sheren')!.secretUnlocked).toBe(false);
    expect(skipCheng.npcs.find((n) => n.id === 'chengfangsui')!.confessed).toBe(false);
    expect(factStatus(skipCheng, 'bq_f2')).toBe('open');
    expect(factStatus(skipCheng, 'bq_f4')).toBe('open');
  });

  it('五种结局（truth / scapegoat / curved / sealed / partial）100% 真实对局可达，0 查证全官方判 sealed', () => {
    const zeroOfficial = resolveVerdict(startBq(), {
      bq_f1: 'bq_f1_official',
      bq_f2: 'bq_f2_official',
      bq_f3: 'bq_f3_official',
      bq_f4: 'bq_f4_official',
    });
    expect(zeroOfficial.ending?.id).toBe('sealed');

    let s = startBq();
    s = clash(s, 'bq_slip_h1', 'bq_ev_burial'); // f1_truth + 成方遂 guard 60->30
    s = clash(s, 'bq_slip_c1', 'bq_ev_census'); // f2_truth + 周舍人 guard 60->30 解锁密档
    s = clash(s, 'bq_slip_c1', 'bq_ev_burial'); // 同卡连锁 + 解锁 f1_scapegoat
    s = clash(s, 'bq_slip_c3', 'bq_ev_palace'); // f4_truth
    s = clash(s, 'bq_slip_s3', 'bq_slip_h3'); // f3_truth

    expect(
      resolveVerdict(s, {
        bq_f1: 'bq_f1_truth',
        bq_f2: 'bq_f2_truth',
        bq_f3: 'bq_f3_truth',
        bq_f4: 'bq_f4_truth',
      }).ending?.id
    ).toBe('truth');

    expect(s.unlockedVersionIds).toContain('bq_f1_scapegoat');
    expect(
      resolveVerdict(s, {
        bq_f1: 'bq_f1_scapegoat',
        bq_f2: 'bq_f2_truth',
        bq_f3: 'bq_f3_truth',
        bq_f4: 'doubt',
      }).ending?.id
    ).toBe('scapegoat');

    expect(
      resolveVerdict(s, {
        bq_f1: 'bq_f1_official',
        bq_f2: 'bq_f2_official',
        bq_f3: 'bq_f3_official',
        bq_f4: 'bq_f4_official',
      }).ending?.id
    ).toBe('curved');

    expect(
      resolveVerdict(s, {
        bq_f1: 'bq_f1_truth',
        bq_f2: 'bq_f2_truth',
        bq_f3: 'doubt',
        bq_f4: 'doubt',
      }).ending?.id
    ).toBe('partial');
  });

  it('32 张 bq_ 美术图与专属 BGM 物理齐备，且无假语音路径写入 staticVoiceMap（保持自然静默）', async () => {
    const fsModuleName = 'node:fs';
    const fsMod = (await import(/* @vite-ignore */ fsModuleName)) as {
      existsSync: (p: URL) => boolean;
      statSync: (p: URL) => { size: number };
    };
    const artKeys = new Set<string>([
      BEIQUE_CASE.backdropKey || 'bq_cover',
      ...BEIQUE_CASE.openingShots.map((x) => x.artKey),
      ...BEIQUE_CASE.timeSlots.map((x) => x.artKey),
      ...BEIQUE_CASE.evidences.map((x) => x.artKey),
      ...(BEIQUE_CASE.relatedFigures || []).map((x) => x.portraitKey),
      ...Object.values(BEIQUE_CASE.endings).map((x) => x.artKey),
      ...BEIQUE_CASE.npcs.flatMap((n) => ['calm', 'guarded', 'sweating', 'broken'].map((m) => `${n.portraitKey}_${m}`)),
    ]);
    expect(artKeys.size).toBe(32);
    for (const key of artKeys) {
      expect(key).toMatch(/^bq_/);
      const fileUrl = new URL(`../public/art/${key}.jpg`, import.meta.url);
      expect(fsMod.existsSync(fileUrl), `missing art file: ${key}.jpg`).toBe(true);
      expect(fsMod.statSync(fileUrl).size, `art file too small: ${key}.jpg`).toBeGreaterThan(8000);
    }

    const bgmUrl = new URL('../public/audio/bgm/bgm_beique.mp3', import.meta.url);
    expect(fsMod.existsSync(bgmUrl), 'missing bgm_beique.mp3').toBe(true);
    expect(fsMod.statSync(bgmUrl).size).toBeGreaterThan(100_000);

    // 已录制的 3.1 Flash TTS 语音须与物理 MP3 一一对应（>=50 条、每条 > 5KB），杜绝假路径
    for (const s of BEIQUE_CASE.slips.filter((x) => !x.locked)) {
      const url = voiceEngine.resolveStaticUrl({ npcId: s.npcId, text: s.originalText });
      expect(url, `missing beique slip voice: ${s.id}`).toMatch(/^\/audio\/voice\/bq_.*\.mp3$/);
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `missing beique mp3: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `beique mp3 too small: ${url}`).toBeGreaterThan(5000);
    }
    const openingUrl = voiceEngine.resolveStaticUrl({
      npcId: 'narrator',
      text: 'x',
      cutsceneKey: `${BEIQUE_CASE.id}:opening:0`,
    });
    expect(openingUrl).toBe('/audio/voice/bq_nar_open_0.mp3');
    const bqMappedUrls = new Set(
      [...Object.values(STATIC_VOICE_MAP), ...Object.values(STATIC_CUTSCENE_VOICE_MAP)].filter(
        (u) => u.includes('/bq_') || u.includes('beique')
      )
    );
    expect(bqMappedUrls.size).toBeGreaterThanOrEqual(50);
    for (const url of bqMappedUrls) {
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `phantom bq voice url: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `bq voice file too small: ${url}`).toBeGreaterThan(5000);
    }
  });

  it('四大门类一二阶配额 ≤2、郡县奇冤排序与 TTS 新 3 阶优先队列（50 条定编）校验', () => {
    for (const cat of CASE_CATEGORIES) {
      const list = CATALOG_BY_CATEGORY[cat.id];
      expect(list.filter((c) => c.difficultyTier === 1).length).toBeLessThanOrEqual(MAX_TIER1_PER_CATEGORY);
      expect(list.filter((c) => c.difficultyTier === 2).length).toBeLessThanOrEqual(MAX_TIER2_PER_CATEGORY);
    }
    // 郡县奇冤：一阶东海(-70) -> 一阶同州(992) -> 二阶山阳(1808) -> 二阶镇平(1881) -> 三阶长安北阙(-82)
    const junxianIds = CATALOG_BY_CATEGORY.junxian.map((c) => c.id);
    expect(junxianIds.indexOf('donghai-xiaofu')).toBe(0);
    expect(junxianIds.indexOf('tongzhou')).toBe(1);
    expect(junxianIds.indexOf('shanyang')).toBe(2);
    expect(junxianIds.indexOf('zhenping')).toBe(3);
    expect(junxianIds.indexOf('beique')).toBe(4);
    expect(ALL_CASE_CATALOG.some((c) => c.id === 'beique')).toBe(true);

    // TTS 锁定模型与 50 条定编作业（3 证人声线互异且区别于 Algenib 旁白）
    expect(LOCKED_MODEL).toBe('gemini-3.1-flash-tts-preview');
    const bqVoices = BEIQUE_CASE.npcs.map((n) => ROLE_ACTING[n.id]?.voice);
    expect(new Set(bqVoices).size).toBe(3);
    for (const v of bqVoices) {
      expect(v).toBeTruthy();
      expect(v).not.toBe(ROLE_ACTING.narrator.voice);
    }
    const bqJobs = buildJobsForCase(BEIQUE_CASE, STATIC_VOICE_MAP, STATIC_CUTSCENE_VOICE_MAP);
    expect(bqJobs).toHaveLength(50);

    // TTS 优先队列：beique 自动排入新 3 阶队列（位于全部 2 阶之后、全部 4 阶之前）
    const ordered = orderCasesForTtsQueue(Object.values(PLAYABLE_CASES));
    const idxBq = ordered.findIndex((c) => c.id === 'beique');
    const lastTier2Idx = ordered.reduce((acc, c, i) => ((c.difficultyTier ?? 1) === 2 ? i : acc), -1);
    const firstTier4Idx = ordered.findIndex((c) => (c.difficultyTier ?? 1) === 4);
    expect(idxBq).toBeGreaterThan(lastTier2Idx);
    expect(idxBq).toBeLessThan(firstTier4Idx);
  });
});
