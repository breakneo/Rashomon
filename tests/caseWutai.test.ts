import { describe, it, expect } from 'vitest';
import { ALL_CASE_CATALOG, CATALOG_BY_CATEGORY, PLAYABLE_CASES, WUTAI_CASE } from '../src/cases';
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

const startWt = (): GameState => ({ ...createInitialGameState(WUTAI_CASE), phase: 'playing' });
const clash = (s: GameState, a: string, b: string): GameState => applyClash(s, a, b, buildLocalProposal(s, a, b));

describe('朝堂大狱（新 2 阶）：北宋 · 《乌台诗案》全量黄金标准与 TTS 队列校验', () => {
  it('元数据、元丰秋雨气候、权威典籍（≥4 部）、反出戏词与全 9 规则无死局校验全部通过', () => {
    expect(WUTAI_CASE.id).toBe('wutai');
    expect(WUTAI_CASE.title).toBe('乌台诗案');
    expect(WUTAI_CASE.category).toBe('chaotang');
    expect(WUTAI_CASE.difficultyTier).toBe(2);
    expect(WUTAI_CASE.eraYear).toBe(1079);
    expect(WUTAI_CASE.weatherTheme).toBe('autumn-rain');
    expect(WUTAI_CASE.bgmTheme).toBe('wutai-rain');
    expect(WUTAI_CASE.candles).toBe(10);

    // 权威典籍 >= 4 部（续资治通鉴长编、宋史·苏轼传、东坡乌台诗案、挥麈录）
    expect(WUTAI_CASE.historicalRecords.length).toBeGreaterThanOrEqual(4);
    const titles = WUTAI_CASE.historicalRecords.map((r) => r.bookTitle).join(' ');
    expect(titles).toContain('续资治通鉴长编');
    expect(titles).toContain('宋史·苏轼传');
    expect(titles).toContain('东坡乌台诗案');
    expect(titles).toContain('挥麈录');

    // 三人防线、锁档密证、物证 0 孤儿、孤儿证词卡 <= 2
    expect(WUTAI_CASE.npcs.length).toBe(3);
    expect(WUTAI_CASE.relatedFigures?.length).toBe(4);
    expect(WUTAI_CASE.slips.length).toBe(12);
    expect(WUTAI_CASE.evidences.length).toBe(3);
    expect(WUTAI_CASE.contradictions.length).toBe(9);
    expect(WUTAI_CASE.facts.length).toBe(4);

    for (const npc of WUTAI_CASE.npcs) {
      expect(npc.confessFacts.length).toBe(1);
      expect(npc.secretUnlockFacts ?? []).toEqual([]);
      expect(npc.secretMotive.length).toBeGreaterThan(15);
    }

    const secretSlips = WUTAI_CASE.slips.filter((s) => s.locked);
    expect(secretSlips.length).toBe(1);
    expect(secretSlips[0].id).toBe('wutai_slip_s4_secret');
    expect(WUTAI_CASE.contradictions.some((r) => r.pair.includes(secretSlips[0].id))).toBe(true);

    // 物证 0 孤儿 & 孤儿证词卡 <= 2
    const usedIds = new Set(WUTAI_CASE.contradictions.flatMap((r) => r.pair));
    for (const ev of WUTAI_CASE.evidences) {
      expect(usedIds.has(ev.id), `evidence ${ev.id} is orphan`).toBe(true);
    }
    const orphanSlips = WUTAI_CASE.slips.filter((s) => !usedIds.has(s.id));
    expect(orphanSlips.length).toBeLessThanOrEqual(2);

    // 全卷文案严禁出戏词
    const fullText = JSON.stringify(WUTAI_CASE);
    expect(fullText).not.toMatch(/AI|模型|系统|玩家|两段式|防卡关|假口供|假改口|作弊|强行圆谎/);

    // 案头自拟防撞案校验
    expect(checkDuplicateCasePrompt('北宋元丰二年乌台诗案湖州拿问').ok).toBe(false);
    expect(checkDuplicateCasePrompt('苏轼上湖州谢上表遭李定舒亶弹劾').ok).toBe(false);

    // 全 9 规则无死局图校验
    const pool = buildAssetPoolFromCases(Object.values(PLAYABLE_CASES));
    const res = validateCaseGraph(WUTAI_CASE, { assetPool: pool });
    expect(res.valid, `validateCaseGraph errors: ${res.errors.join('; ')}`).toBe(true);
    expect(res.metrics.reachableRuleIds).toHaveLength(9);
    expect(res.metrics.minStepsToAllTruths).not.toBeNull();
    expect(res.metrics.minStepsToAllTruths!).toBeLessThanOrEqual(6);
  });

  it('新 2 阶路线 B 假改口（李定 2 + 舒亶 1）：开局触发 bluff 与 bluff_hold，单局连踩全部 3 处假改口仍余 ≥3 烛拿 4/4 并可达 9/9 甲上', () => {
    const bluffRules = WUTAI_CASE.contradictions.filter((r) => Boolean(r.bluff));
    expect(bluffRules.map((r) => `${r.speakerNpcId}:${r.id}`)).toEqual([
      'liding:wt-li-memorial',
      'liding:wt-li-box',
      'shudan:wt-shu-poems',
    ]);
    // 预留后续 3.1 Flash TTS 1 音 2 用对齐检查
    for (const r of bluffRules) {
      expect(extractSpokenText(r.bluff!.newText).slice(0, 220)).toBe(
        extractSpokenText(r.bluff!.fallbackDialogue).slice(0, 220)
      );
    }

    // 1) 开局直攻李定 -> 触发 bluff，原地重复触发 bluff_hold 防刷分
    let checkHold = startWt();
    expect(previewClash(checkHold, 'wutai_slip_l1', 'wutai_ev_memorial').outcome).toBe('bluff');
    checkHold = clash(checkHold, 'wutai_slip_l1', 'wutai_ev_memorial');
    expect(checkHold.cutscene?.outcome).toBe('bluff');
    expect(checkHold.cutscene?.bluffHint).toBeUndefined();
    expect(checkHold.cutscene?.newFacts).toHaveLength(0);
    expect(checkHold.npcs.find((n) => n.id === 'shudan')!.secretUnlocked).toBe(false);
    expect(previewClash(checkHold, 'wutai_slip_l1', 'wutai_ev_memorial').outcome).toBe('bluff_hold');
    checkHold = clash(checkHold, 'wutai_slip_l1', 'wutai_ev_memorial');
    expect(checkHold.cutscene?.outcome).toBe('bluff_hold');
    expect(checkHold.npcs.find((n) => n.id === 'liding')!.crack).toBe(35);

    // 2) 单局连踩全部 3 处假改口 -> 0 烛免费击穿 -> 4/4 真相余 6 烛（>=3），甚至可清全 9/9 疑窦
    let s = startWt();
    s = clash(s, 'wutai_slip_s3', 'wutai_ev_poems'); // bluff #1 (舒亶 guard 60->50, crack 15->30)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'wutai_slip_l1', 'wutai_ev_memorial'); // bluff #2 (李定 guard 60->50, crack 20->35)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'wutai_slip_l4', 'wutai_ev_box'); // bluff #3 (李定 guard 50->40<=45, crack 35->50>=45，破门槛)
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.bluffedRuleIds).toEqual(['wt-shu-poems', 'wt-li-memorial', 'wt-li-box']);
    expect(s.candles).toBe(7);

    // 0 烛免费击穿李定 l1 -> 反咬砸穿舒亶口风 50->20 解锁《元丰诗笺原抄删改底本》
    const ruleL1 = WUTAI_CASE.contradictions.find((r) => r.id === 'wt-li-memorial')!;
    expect(isBluffBlocked(ruleL1, s.npcs.find((n) => n.id === 'liding')!, 2)).toBe(false);
    s = clash(s, 'wutai_slip_l1', 'wutai_ev_memorial');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.npcs.find((n) => n.id === 'shudan')!.secretUnlocked).toBe(true);
    expect(factStatus(s, 'wt_f2')).toBe('open'); // 密档不白送 wt_f2

    // 0 烛免费击穿李定 l4 & 舒亶 s3
    s = clash(s, 'wutai_slip_l4', 'wutai_ev_box');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    s = clash(s, 'wutai_slip_s3', 'wutai_ev_poems');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(factStatus(s, 'wt_f2')).toBe('proven');

    // 审周文佐 z2 × 勘合 -> 解锁 wt_f3（余 6 烛 >= 3，4/4 真相齐备）
    s = clash(s, 'wutai_slip_z2', 'wutai_ev_box');
    expect(factStatus(s, 'wt_f3')).toBe('proven');
    expect(s.candles).toBe(6);

    // 继清余下 5 条规则至 9/9 全勘破（仍余 1 烛！）
    s = clash(s, 'wutai_slip_z3', 'wutai_ev_poems');
    s = clash(s, 'wutai_slip_z4', 'wutai_ev_box');
    s = clash(s, 'wutai_slip_s2', 'wutai_slip_z3');
    s = clash(s, 'wutai_slip_s1', 'wutai_slip_s4_secret');
    s = clash(s, 'wutai_slip_l3', 'wutai_slip_s4_secret');
    expect(s.candles).toBe(1);
    expect(s.usedRuleIds).toHaveLength(9);

    const fullTruth = resolveVerdict(s, {
      wt_f1: 'wt_f1_truth',
      wt_f2: 'wt_f2_truth',
      wt_f3: 'wt_f3_truth',
      wt_f4: 'wt_f4_truth',
    });
    expect(fullTruth.ending?.id).toBe('truth');
    expect(fullTruth.ending?.rulesCleared).toBe(9);
    expect(fullTruth.ending?.grade).toBe('甲上 · 纤毫毕现');
    const share = buildShareText(fullTruth);
    expect(share).toContain('《乌台诗案》');
    expect(share).toContain('🔎 疑窦勘破：9/9（100%）');
  });

  it('三人防线独立铁律：跳过周文佐、李定或舒亶任意一人，均无法拿齐 4/4 真相', () => {
    // 场景 A：跳过周文佐 -> wt_f3 永远无法查实（仅有替罪羊说法 claims）
    let skipZhou = startWt();
    skipZhou = clash(skipZhou, 'wutai_slip_l1', 'wutai_ev_memorial'); // bluff
    skipZhou = clash(skipZhou, 'wutai_slip_l4', 'wutai_ev_box'); // bluff -> 破李定门槛
    skipZhou = clash(skipZhou, 'wutai_slip_l1', 'wutai_ev_memorial'); // hit -> 解锁舒亶密档
    skipZhou = clash(skipZhou, 'wutai_slip_l4', 'wutai_ev_box'); // hit -> wt_f3_scapegoat
    skipZhou = clash(skipZhou, 'wutai_slip_s3', 'wutai_ev_poems'); // hit
    skipZhou = clash(skipZhou, 'wutai_slip_s1', 'wutai_slip_s4_secret'); // hit -> 舒亶招供
    skipZhou = clash(skipZhou, 'wutai_slip_l3', 'wutai_slip_s4_secret'); // hit -> 李定招供
    expect(skipZhou.npcs.find((n) => n.id === 'liding')!.confessed).toBe(true);
    expect(skipZhou.npcs.find((n) => n.id === 'shudan')!.confessed).toBe(true);
    expect(factStatus(skipZhou, 'wt_f3')).not.toBe('proven');
    expect(skipZhou.unlockedVersionIds).not.toContain('wt_f3_truth');

    // 场景 B：跳过舒亶 -> wt_f2 永远无法查实（即便密档已解锁且周/李均招供）
    let skipShu = startWt();
    skipShu = clash(skipShu, 'wutai_slip_z2', 'wutai_ev_box'); // 反咬李定
    skipShu = clash(skipShu, 'wutai_slip_z3', 'wutai_ev_poems'); // 反咬舒亶解锁密档
    skipShu = clash(skipShu, 'wutai_slip_z4', 'wutai_ev_box'); // 周文佐招供
    skipShu = clash(skipShu, 'wutai_slip_l1', 'wutai_ev_memorial'); // 李定直接 hit
    skipShu = clash(skipShu, 'wutai_slip_l4', 'wutai_ev_box'); // 李定招供
    skipShu = clash(skipShu, 'wutai_slip_l3', 'wutai_slip_s4_secret'); // 用舒亶密档审李定
    expect(skipShu.npcs.find((n) => n.id === 'zhouli')!.confessed).toBe(true);
    expect(skipShu.npcs.find((n) => n.id === 'liding')!.confessed).toBe(true);
    expect(skipShu.npcs.find((n) => n.id === 'shudan')!.secretUnlocked).toBe(true);
    expect(skipShu.npcs.find((n) => n.id === 'shudan')!.confessed).toBe(false);
    expect(factStatus(skipShu, 'wt_f2')).toBe('open');

    // 场景 C：跳过李定 -> wt_f1 永远无法查实
    let skipLi = startWt();
    skipLi = clash(skipLi, 'wutai_slip_z2', 'wutai_ev_box');
    skipLi = clash(skipLi, 'wutai_slip_z3', 'wutai_ev_poems'); // 解锁舒亶密档
    skipLi = clash(skipLi, 'wutai_slip_z4', 'wutai_ev_box'); // 周文佐招供
    skipLi = clash(skipLi, 'wutai_slip_s3', 'wutai_ev_poems'); // 舒亶口风已被压低直接 hit
    skipLi = clash(skipLi, 'wutai_slip_s2', 'wutai_slip_z3');
    skipLi = clash(skipLi, 'wutai_slip_s1', 'wutai_slip_s4_secret'); // 舒亶招供
    expect(skipLi.npcs.find((n) => n.id === 'zhouli')!.confessed).toBe(true);
    expect(skipLi.npcs.find((n) => n.id === 'shudan')!.confessed).toBe(true);
    expect(skipLi.npcs.find((n) => n.id === 'liding')!.confessed).toBe(false);
    expect(factStatus(skipLi, 'wt_f1')).toBe('open');
  });

  it('五种结局（truth / scapegoat / curved / sealed / partial）100% 真实对局可达，0 查证全官方判 sealed', () => {
    const zeroOfficial = resolveVerdict(startWt(), {
      wt_f1: 'wt_f1_official',
      wt_f2: 'wt_f2_official',
      wt_f3: 'wt_f3_official',
      wt_f4: 'wt_f4_official',
    });
    expect(zeroOfficial.ending?.id).toBe('sealed');

    let s = startWt();
    s = clash(s, 'wutai_slip_z2', 'wutai_ev_box'); // wt_f3_truth + 压低李定口风
    s = clash(s, 'wutai_slip_l1', 'wutai_ev_memorial'); // wt_f1_truth + 压低舒亶口风解锁密档
    s = clash(s, 'wutai_slip_l4', 'wutai_ev_box'); // wt_f4_truth + wt_f3_scapegoat
    s = clash(s, 'wutai_slip_s3', 'wutai_ev_poems'); // wt_f2_truth

    expect(
      resolveVerdict(s, {
        wt_f1: 'wt_f1_truth',
        wt_f2: 'wt_f2_truth',
        wt_f3: 'wt_f3_truth',
        wt_f4: 'wt_f4_truth',
      }).ending?.id
    ).toBe('truth');

    expect(s.unlockedVersionIds).toContain('wt_f3_scapegoat');
    expect(
      resolveVerdict(s, {
        wt_f1: 'wt_f1_truth',
        wt_f2: 'wt_f2_truth',
        wt_f3: 'wt_f3_scapegoat',
        wt_f4: 'doubt',
      }).ending?.id
    ).toBe('scapegoat');

    expect(
      resolveVerdict(s, {
        wt_f1: 'wt_f1_official',
        wt_f2: 'wt_f2_official',
        wt_f3: 'wt_f3_official',
        wt_f4: 'wt_f4_official',
      }).ending?.id
    ).toBe('curved');

    expect(
      resolveVerdict(s, {
        wt_f1: 'wt_f1_truth',
        wt_f2: 'wt_f2_truth',
        wt_f3: 'doubt',
        wt_f4: 'doubt',
      }).ending?.id
    ).toBe('partial');
  });

  it('32 张 wutai_ 美术图与专属 BGM 物理齐备，且无假语音路径写入 staticVoiceMap（保持自然静默）', async () => {
    const fsModuleName = 'node:fs';
    const fsMod = (await import(/* @vite-ignore */ fsModuleName)) as {
      existsSync: (p: URL) => boolean;
      statSync: (p: URL) => { size: number };
    };
    const artKeys = new Set<string>([
      WUTAI_CASE.backdropKey || 'wutai_cover',
      ...WUTAI_CASE.openingShots.map((x) => x.artKey),
      ...WUTAI_CASE.timeSlots.map((x) => x.artKey),
      ...WUTAI_CASE.evidences.map((x) => x.artKey),
      ...(WUTAI_CASE.relatedFigures || []).map((x) => x.portraitKey),
      ...Object.values(WUTAI_CASE.endings).map((x) => x.artKey),
      ...WUTAI_CASE.npcs.flatMap((n) => ['calm', 'guarded', 'sweating', 'broken'].map((m) => `${n.portraitKey}_${m}`)),
    ]);
    expect(artKeys.size).toBe(32);
    for (const key of artKeys) {
      expect(key).toMatch(/^wutai_/);
      const fileUrl = new URL(`../public/art/${key}.jpg`, import.meta.url);
      expect(fsMod.existsSync(fileUrl), `missing art file: ${key}.jpg`).toBe(true);
      expect(fsMod.statSync(fileUrl).size, `art file too small: ${key}.jpg`).toBeGreaterThan(8000);
    }

    const bgmUrl = new URL('../public/audio/bgm/bgm_wutai.mp3', import.meta.url);
    expect(fsMod.existsSync(bgmUrl), 'missing bgm_wutai.mp3').toBe(true);
    expect(fsMod.statSync(bgmUrl).size).toBeGreaterThan(100_000);

    // 已录制的 3.1 Flash TTS 语音须与物理 MP3 一一对应（> 5KB），杜绝假路径
    for (const s of WUTAI_CASE.slips.filter((x) => !x.locked)) {
      const url = voiceEngine.resolveStaticUrl({ npcId: s.npcId, text: s.originalText });
      expect(url, `missing voice mapping for ${s.id}`).toMatch(/^\/audio\/voice\/wt_.*\.mp3$/);
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `missing voice file: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `voice file too small: ${url}`).toBeGreaterThan(5000);
    }
    const openUrl = voiceEngine.resolveStaticUrl({
      npcId: 'narrator',
      text: 'x',
      cutsceneKey: `${WUTAI_CASE.id}:opening:0`,
    });
    expect(openUrl).toMatch(/^\/audio\/voice\/wt_nar_open_0\.mp3$/);
    expect(fsMod.statSync(new URL(`../public${openUrl}`, import.meta.url)).size).toBeGreaterThan(5000);

    const wtMappedUrls = [...Object.values(STATIC_VOICE_MAP), ...Object.values(STATIC_CUTSCENE_VOICE_MAP)].filter(
      (u) => u.includes('/wt_') || u.includes('wutai')
    );
    expect(wtMappedUrls.length).toBeGreaterThanOrEqual(50);
    for (const url of wtMappedUrls) {
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `phantom wt voice url: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `wt voice file too small: ${url}`).toBeGreaterThan(5000);
    }
  });

  it('四大门类一二阶配额 ≤2、朝堂大狱按阶梯与朝代纪年排序校验，以及新 2 阶 TTS 优先队列校验', () => {
    for (const cat of CASE_CATEGORIES) {
      const list = CATALOG_BY_CATEGORY[cat.id];
      expect(list.filter((c) => c.difficultyTier === 1).length).toBeLessThanOrEqual(MAX_TIER1_PER_CATEGORY);
      expect(list.filter((c) => c.difficultyTier === 2).length).toBeLessThanOrEqual(MAX_TIER2_PER_CATEGORY);
    }

    const chaotang = CATALOG_BY_CATEGORY.chaotang;
    const idxWutai = chaotang.findIndex((c) => c.id === 'wutai');
    const idxFengbo = chaotang.findIndex((c) => c.id === 'fengboting');
    const idxChengyibo = chaotang.findIndex((c) => c.id === 'chengyibo-poison');
    expect(idxWutai).toBeGreaterThan(idxFengbo); // 排在所有 1 阶之后
    expect(idxWutai).toBeLessThan(idxChengyibo); // 排在所有 3 阶之前
    expect(ALL_CASE_CATALOG.some((c) => c.id === 'wutai')).toBe(true);

    // TTS 锁定模型与 50 条定编作业（3 证人声线互异且区别于 Algenib 旁白）
    expect(LOCKED_MODEL).toBe('gemini-3.1-flash-tts-preview');
    const wtVoices = WUTAI_CASE.npcs.map((n) => ROLE_ACTING[n.id]?.voice);
    expect(new Set(wtVoices).size).toBe(3);
    for (const v of wtVoices) {
      expect(v).toBeTruthy();
      expect(v).not.toBe(ROLE_ACTING.narrator.voice);
    }
    const wtJobs = buildJobsForCase(WUTAI_CASE, STATIC_VOICE_MAP, STATIC_CUTSCENE_VOICE_MAP);
    expect(wtJobs).toHaveLength(50);

    // TTS 优先队列：wutai 自动排入新 2 阶队列（位于全部 1 阶卷宗之后、全部 3 阶卷宗之前）
    const ordered = orderCasesForTtsQueue(Object.values(PLAYABLE_CASES));
    const idxKpx = ordered.findIndex((c) => c.id === 'kanpixue');
    const idxWtQueue = ordered.findIndex((c) => c.id === 'wutai');
    const idxXwm = ordered.findIndex((c) => c.id === 'xuanwumen');
    expect(idxWtQueue).toBeGreaterThan(idxKpx);
    expect(idxWtQueue).toBeLessThan(idxXwm);
  });
});
