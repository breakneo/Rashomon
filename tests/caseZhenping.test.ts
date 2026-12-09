import { describe, it, expect } from 'vitest';
import { ALL_CASE_CATALOG, CATALOG_BY_CATEGORY, PLAYABLE_CASES, ZHENPING_CASE } from '../src/cases';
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

const startZp = (): GameState => ({ ...createInitialGameState(ZHENPING_CASE), phase: 'playing' });
const clash = (s: GameState, a: string, b: string): GameState => applyClash(s, a, b, buildLocalProposal(s, a, b));

describe('郡县奇冤（新 2 阶）：清 · 《镇平顶凶冤案》全量黄金标准与 TTS 队列校验', () => {
  it('元数据、光绪秋雨气候、权威典籍（≥4 部）、反出戏词与全 9 规则无死局校验全部通过', () => {
    expect(ZHENPING_CASE.id).toBe('zhenping');
    expect(ZHENPING_CASE.title).toBe('镇平顶凶冤案');
    expect(ZHENPING_CASE.category).toBe('junxian');
    expect(ZHENPING_CASE.difficultyTier).toBe(2);
    expect(ZHENPING_CASE.eraYear).toBe(1881);
    expect(ZHENPING_CASE.weatherTheme).toBe('autumn-rain');
    expect(ZHENPING_CASE.bgmTheme).toBe('zhenping-rain');
    expect(ZHENPING_CASE.candles).toBe(10);

    // 权威典籍 >= 4 部（清德宗实录、清史稿·赵舒翘传、清史稿·循吏传·朱光第、清史稿·李鹤年传）
    expect(ZHENPING_CASE.historicalRecords.length).toBeGreaterThanOrEqual(4);
    const titles = ZHENPING_CASE.historicalRecords.map((r) => r.bookTitle).join(' ');
    expect(titles).toContain('清德宗实录');
    expect(titles).toContain('清史稿·赵舒翘传');
    expect(titles).toContain('清史稿·循吏传·朱光第');
    expect(titles).toContain('清史稿·李鹤年传');

    // 三人防线、锁档密证、物证 0 孤儿、孤儿证词卡 <= 2
    expect(ZHENPING_CASE.npcs.length).toBe(3);
    expect(ZHENPING_CASE.relatedFigures?.length).toBe(4);
    expect(ZHENPING_CASE.slips.length).toBe(12);
    expect(ZHENPING_CASE.evidences.length).toBe(3);
    expect(ZHENPING_CASE.contradictions.length).toBe(9);
    expect(ZHENPING_CASE.facts.length).toBe(4);

    for (const npc of ZHENPING_CASE.npcs) {
      expect(npc.confessFacts.length).toBe(1);
      expect(npc.secretUnlockFacts ?? []).toEqual([]);
      expect(npc.secretMotive.length).toBeGreaterThan(15);
    }

    const secretSlips = ZHENPING_CASE.slips.filter((s) => s.locked);
    expect(secretSlips.length).toBe(1);
    expect(secretSlips[0].id).toBe('zp_slip_q4_secret');
    expect(ZHENPING_CASE.contradictions.some((r) => r.pair.includes(secretSlips[0].id))).toBe(true);

    // 物证 0 孤儿 & 孤儿证词卡 <= 2
    const usedIds = new Set(ZHENPING_CASE.contradictions.flatMap((r) => r.pair));
    for (const ev of ZHENPING_CASE.evidences) {
      expect(usedIds.has(ev.id), `evidence ${ev.id} is orphan`).toBe(true);
    }
    const orphanSlips = ZHENPING_CASE.slips.filter((s) => !usedIds.has(s.id));
    expect(orphanSlips.length).toBeLessThanOrEqual(2);

    // 全卷文案严禁出戏词
    const fullText = JSON.stringify(ZHENPING_CASE);
    expect(fullText).not.toMatch(/AI|模型|系统|玩家|两段式|防卡关|假口供|假改口|作弊|强行圆谎/);

    // 案头自拟防撞案校验
    expect(checkDuplicateCasePrompt('清光绪七年河南镇平顶凶冤案王树汶').ok).toBe(false);
    expect(checkDuplicateCasePrompt('马翥非刑逼供王树汶顶替胡体安').ok).toBe(false);

    // 全 9 规则无死局图校验
    const pool = buildAssetPoolFromCases(Object.values(PLAYABLE_CASES));
    const res = validateCaseGraph(ZHENPING_CASE, { assetPool: pool });
    expect(res.valid, `validateCaseGraph errors: ${res.errors.join('; ')}`).toBe(true);
    expect(res.metrics.reachableRuleIds).toHaveLength(9);
    expect(res.metrics.minStepsToAllTruths).not.toBeNull();
    expect(res.metrics.minStepsToAllTruths!).toBeLessThanOrEqual(6);
  });

  it('新 2 阶路线 B 假改口（马翥 2 + 钱德 1）：开局触发 bluff 与 bluff_hold，单局连踩全部 3 处假改口仍余 ≥3 烛拿 4/4 并可达 9/9 甲上', () => {
    const bluffRules = ZHENPING_CASE.contradictions.filter((r) => Boolean(r.bluff));
    expect(bluffRules.map((r) => `${r.speakerNpcId}:${r.id}`)).toEqual([
      'mazhu:zp-ma-household',
      'mazhu:zp-ma-dossier',
      'qiande:zp-qian-dossier',
    ]);
    // 预留后续 3.1 Flash TTS 1 音 2 用对齐检查
    for (const r of bluffRules) {
      expect(extractSpokenText(r.bluff!.newText).slice(0, 220)).toBe(
        extractSpokenText(r.bluff!.fallbackDialogue).slice(0, 220)
      );
    }

    // 1) 开局直攻马翥 -> 触发 bluff，原地重复触发 bluff_hold 防刷分
    let checkHold = startZp();
    expect(previewClash(checkHold, 'zp_slip_m1', 'zp_ev_household').outcome).toBe('bluff');
    checkHold = clash(checkHold, 'zp_slip_m1', 'zp_ev_household');
    expect(checkHold.cutscene?.outcome).toBe('bluff');
    expect(checkHold.cutscene?.bluffHint).toBeUndefined();
    expect(checkHold.cutscene?.newFacts).toHaveLength(0);
    expect(checkHold.npcs.find((n) => n.id === 'qiande')!.secretUnlocked).toBe(false);
    expect(previewClash(checkHold, 'zp_slip_m1', 'zp_ev_household').outcome).toBe('bluff_hold');
    checkHold = clash(checkHold, 'zp_slip_m1', 'zp_ev_household');
    expect(checkHold.cutscene?.outcome).toBe('bluff_hold');
    expect(checkHold.npcs.find((n) => n.id === 'mazhu')!.crack).toBe(35);

    // 2) 单局连踩全部 3 处假改口 -> 0 烛免费击穿 -> 4/4 真相余 6 烛（>=3），甚至可清全 9/9 疑窦
    let s = startZp();
    s = clash(s, 'zp_slip_q2', 'zp_ev_dossier'); // bluff #1 (钱德 guard 60->50, crack 15->30)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'zp_slip_m1', 'zp_ev_household'); // bluff #2 (马翥 guard 60->50, crack 20->35)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'zp_slip_m2', 'zp_ev_dossier'); // bluff #3 (马翥 guard 50->40<=45, crack 35->50>=45，破门槛)
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.bluffedRuleIds).toEqual(['zp-qian-dossier', 'zp-ma-household', 'zp-ma-dossier']);
    expect(s.candles).toBe(7);

    // 0 烛免费击穿马翥 m1 -> 反咬砸穿钱德口风 50->20 解锁《光绪五年原发缉捕胡体安年貌画影密札》
    const ruleM1 = ZHENPING_CASE.contradictions.find((r) => r.id === 'zp-ma-household')!;
    expect(isBluffBlocked(ruleM1, s.npcs.find((n) => n.id === 'mazhu')!, 2)).toBe(false);
    s = clash(s, 'zp_slip_m1', 'zp_ev_household');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.npcs.find((n) => n.id === 'qiande')!.secretUnlocked).toBe(true);
    expect(factStatus(s, 'zp_f2')).toBe('open'); // 密档不白送 zp_f2

    // 0 烛免费击穿马翥 m2 & 钱德 q2
    s = clash(s, 'zp_slip_m2', 'zp_ev_dossier');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    s = clash(s, 'zp_slip_q2', 'zp_ev_dossier');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(factStatus(s, 'zp_f2')).toBe('proven');

    // 审程彪 c3 × 暂停行刑禀帖 -> 解锁 zp_f3（余 6 烛 >= 3，4/4 真相齐备）
    s = clash(s, 'zp_slip_c3', 'zp_ev_stay');
    expect(factStatus(s, 'zp_f3')).toBe('proven');
    expect(s.candles).toBe(6);

    // 继清余下 5 条规则至 9/9 全勘破（仍余 1 烛！）
    s = clash(s, 'zp_slip_c1', 'zp_ev_household');
    s = clash(s, 'zp_slip_c2', 'zp_ev_dossier');
    s = clash(s, 'zp_slip_q3', 'zp_slip_c3');
    s = clash(s, 'zp_slip_q1', 'zp_slip_q4_secret');
    s = clash(s, 'zp_slip_m4', 'zp_slip_q4_secret');
    expect(s.candles).toBe(1);
    expect(s.usedRuleIds).toHaveLength(9);

    const fullTruth = resolveVerdict(s, {
      zp_f1: 'zp_f1_truth',
      zp_f2: 'zp_f2_truth',
      zp_f3: 'zp_f3_truth',
      zp_f4: 'zp_f4_truth',
    });
    expect(fullTruth.ending?.id).toBe('truth');
    expect(fullTruth.ending?.rulesCleared).toBe(9);
    expect(fullTruth.ending?.grade).toBe('甲上 · 纤毫毕现');
    const share = buildShareText(fullTruth);
    expect(share).toContain('《镇平顶凶冤案》');
    expect(share).toContain('🔎 疑窦勘破：9/9（100%）');
  });

  it('三人防线独立铁律：跳过程彪、马翥或钱德任意一人，均无法拿齐 4/4 真相', () => {
    // 场景 A：跳过程彪 -> zp_f3 永远无法查实（仅有替罪羊说法）
    let skipCheng = startZp();
    skipCheng = clash(skipCheng, 'zp_slip_m1', 'zp_ev_household'); // bluff
    skipCheng = clash(skipCheng, 'zp_slip_m2', 'zp_ev_dossier'); // bluff -> 破马翥门槛
    skipCheng = clash(skipCheng, 'zp_slip_m1', 'zp_ev_household'); // hit -> 解锁钱德密档
    skipCheng = clash(skipCheng, 'zp_slip_m2', 'zp_ev_dossier'); // hit -> zp_f3_scapegoat
    skipCheng = clash(skipCheng, 'zp_slip_q2', 'zp_ev_dossier'); // hit
    skipCheng = clash(skipCheng, 'zp_slip_q1', 'zp_slip_q4_secret'); // hit -> 钱德招供
    skipCheng = clash(skipCheng, 'zp_slip_m4', 'zp_slip_q4_secret'); // hit -> 马翥招供
    expect(skipCheng.npcs.find((n) => n.id === 'mazhu')!.confessed).toBe(true);
    expect(skipCheng.npcs.find((n) => n.id === 'qiande')!.confessed).toBe(true);
    expect(factStatus(skipCheng, 'zp_f3')).not.toBe('proven');
    expect(skipCheng.unlockedVersionIds).not.toContain('zp_f3_truth');

    // 场景 B：跳过钱德 -> zp_f2 永远无法查实（即便密档已解锁且程/马均招供）
    let skipQian = startZp();
    skipQian = clash(skipQian, 'zp_slip_c3', 'zp_ev_stay'); // 反咬马翥
    skipQian = clash(skipQian, 'zp_slip_c1', 'zp_ev_household'); // 反咬钱德解锁密档
    skipQian = clash(skipQian, 'zp_slip_c2', 'zp_ev_dossier'); // 程彪招供
    skipQian = clash(skipQian, 'zp_slip_m1', 'zp_ev_household'); // 马翥直接 hit
    skipQian = clash(skipQian, 'zp_slip_m2', 'zp_ev_dossier'); // 马翥招供
    skipQian = clash(skipQian, 'zp_slip_m4', 'zp_slip_q4_secret'); // 用钱德密档审马翥
    expect(skipQian.npcs.find((n) => n.id === 'chengbiao')!.confessed).toBe(true);
    expect(skipQian.npcs.find((n) => n.id === 'mazhu')!.confessed).toBe(true);
    expect(skipQian.npcs.find((n) => n.id === 'qiande')!.secretUnlocked).toBe(true);
    expect(skipQian.npcs.find((n) => n.id === 'qiande')!.confessed).toBe(false);
    expect(factStatus(skipQian, 'zp_f2')).toBe('open');

    // 场景 C：跳过马翥 -> zp_f1 永远无法查实
    let skipMa = startZp();
    skipMa = clash(skipMa, 'zp_slip_c3', 'zp_ev_stay');
    skipMa = clash(skipMa, 'zp_slip_c1', 'zp_ev_household'); // 解锁钱德密档
    skipMa = clash(skipMa, 'zp_slip_c2', 'zp_ev_dossier'); // 程彪招供
    skipMa = clash(skipMa, 'zp_slip_q2', 'zp_ev_dossier'); // 钱德口风已被压低直接 hit
    skipMa = clash(skipMa, 'zp_slip_q3', 'zp_slip_c3');
    skipMa = clash(skipMa, 'zp_slip_q1', 'zp_slip_q4_secret'); // 钱德招供
    expect(skipMa.npcs.find((n) => n.id === 'chengbiao')!.confessed).toBe(true);
    expect(skipMa.npcs.find((n) => n.id === 'qiande')!.confessed).toBe(true);
    expect(skipMa.npcs.find((n) => n.id === 'mazhu')!.confessed).toBe(false);
    expect(factStatus(skipMa, 'zp_f1')).toBe('open');
  });

  it('五种结局（truth / scapegoat / curved / sealed / partial）100% 真实对局可达，0 查证全官方判 sealed', () => {
    const zeroOfficial = resolveVerdict(startZp(), {
      zp_f1: 'zp_f1_official',
      zp_f2: 'zp_f2_official',
      zp_f3: 'zp_f3_official',
      zp_f4: 'zp_f4_official',
    });
    expect(zeroOfficial.ending?.id).toBe('sealed');

    let s = startZp();
    s = clash(s, 'zp_slip_c3', 'zp_ev_stay'); // zp_f3_truth + 压低马翥口风
    s = clash(s, 'zp_slip_m1', 'zp_ev_household'); // zp_f1_truth + 压低钱德口风解锁密档
    s = clash(s, 'zp_slip_m2', 'zp_ev_dossier'); // zp_f4_truth + zp_f3_scapegoat
    s = clash(s, 'zp_slip_q2', 'zp_ev_dossier'); // zp_f2_truth

    expect(
      resolveVerdict(s, {
        zp_f1: 'zp_f1_truth',
        zp_f2: 'zp_f2_truth',
        zp_f3: 'zp_f3_truth',
        zp_f4: 'zp_f4_truth',
      }).ending?.id
    ).toBe('truth');

    expect(s.unlockedVersionIds).toContain('zp_f3_scapegoat');
    expect(
      resolveVerdict(s, {
        zp_f1: 'zp_f1_truth',
        zp_f2: 'zp_f2_truth',
        zp_f3: 'zp_f3_scapegoat',
        zp_f4: 'doubt',
      }).ending?.id
    ).toBe('scapegoat');

    expect(
      resolveVerdict(s, {
        zp_f1: 'zp_f1_official',
        zp_f2: 'zp_f2_official',
        zp_f3: 'zp_f3_official',
        zp_f4: 'zp_f4_official',
      }).ending?.id
    ).toBe('curved');

    expect(
      resolveVerdict(s, {
        zp_f1: 'zp_f1_truth',
        zp_f2: 'zp_f2_truth',
        zp_f3: 'doubt',
        zp_f4: 'doubt',
      }).ending?.id
    ).toBe('partial');
  });

  it('32 张 zp_ 美术图与专属 BGM 物理齐备，且无假语音路径写入 staticVoiceMap（保持自然静默）', async () => {
    const fsModuleName = 'node:fs';
    const fsMod = (await import(/* @vite-ignore */ fsModuleName)) as {
      existsSync: (p: URL) => boolean;
      statSync: (p: URL) => { size: number };
    };
    const artKeys = new Set<string>([
      ZHENPING_CASE.backdropKey || 'zp_cover',
      ...ZHENPING_CASE.openingShots.map((x) => x.artKey),
      ...ZHENPING_CASE.timeSlots.map((x) => x.artKey),
      ...ZHENPING_CASE.evidences.map((x) => x.artKey),
      ...(ZHENPING_CASE.relatedFigures || []).map((x) => x.portraitKey),
      ...Object.values(ZHENPING_CASE.endings).map((x) => x.artKey),
      ...ZHENPING_CASE.npcs.flatMap((n) => ['calm', 'guarded', 'sweating', 'broken'].map((m) => `${n.portraitKey}_${m}`)),
    ]);
    expect(artKeys.size).toBe(32);
    for (const key of artKeys) {
      expect(key).toMatch(/^zp_/);
      const fileUrl = new URL(`../public/art/${key}.jpg`, import.meta.url);
      expect(fsMod.existsSync(fileUrl), `missing art file: ${key}.jpg`).toBe(true);
      expect(fsMod.statSync(fileUrl).size, `art file too small: ${key}.jpg`).toBeGreaterThan(8000);
    }

    const bgmUrl = new URL('../public/audio/bgm/bgm_zhenping.mp3', import.meta.url);
    expect(fsMod.existsSync(bgmUrl), 'missing bgm_zhenping.mp3').toBe(true);
    expect(fsMod.statSync(bgmUrl).size).toBeGreaterThan(100_000);

    // 已录制的 3.1 Flash TTS 语音须与物理 MP3 一一对应（> 5KB），杜绝假路径
    for (const s of ZHENPING_CASE.slips.filter((x) => !x.locked)) {
      const url = voiceEngine.resolveStaticUrl({ npcId: s.npcId, text: s.originalText });
      expect(url, `missing zhenping slip voice: ${s.id}`).toMatch(/^\/audio\/voice\/zp_.*\.mp3$/);
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `missing zhenping mp3: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `zhenping mp3 too small: ${url}`).toBeGreaterThan(5000);
    }
    const openingUrl = voiceEngine.resolveStaticUrl({
      npcId: 'narrator',
      text: 'x',
      cutsceneKey: `${ZHENPING_CASE.id}:opening:0`,
    });
    expect(openingUrl).toBe('/audio/voice/zp_nar_open_0.mp3');
    const zpMappedUrls = new Set(
      [...Object.values(STATIC_VOICE_MAP), ...Object.values(STATIC_CUTSCENE_VOICE_MAP)].filter(
        (u) => u.includes('/zp_') || u.includes('zhenping')
      )
    );
    expect(zpMappedUrls.size).toBeGreaterThanOrEqual(50);
    for (const url of zpMappedUrls) {
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `phantom zp voice url: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `zp voice file too small: ${url}`).toBeGreaterThan(5000);
    }
  });

  it('四大门类一二阶配额 ≤2、郡县奇冤按阶梯与朝代纪年排序校验，以及新 2 阶 TTS 优先队列校验', () => {
    for (const cat of CASE_CATEGORIES) {
      const list = CATALOG_BY_CATEGORY[cat.id];
      expect(list.filter((c) => c.difficultyTier === 1).length).toBeLessThanOrEqual(MAX_TIER1_PER_CATEGORY);
      expect(list.filter((c) => c.difficultyTier === 2).length).toBeLessThanOrEqual(MAX_TIER2_PER_CATEGORY);
    }

    const junxian = CATALOG_BY_CATEGORY.junxian;
    const idxTongzhou = junxian.findIndex((c) => c.id === 'tongzhou');
    const idxShanyang = junxian.findIndex((c) => c.id === 'shanyang');
    const idxZhenping = junxian.findIndex((c) => c.id === 'zhenping');
    expect(idxShanyang).toBeGreaterThan(idxTongzhou); // 排在所有 1 阶之后
    expect(idxZhenping).toBeGreaterThan(idxShanyang); // 同 2 阶内 1881 排在 1808 之后
    expect(ALL_CASE_CATALOG.some((c) => c.id === 'zhenping')).toBe(true);

    // TTS 锁定模型与 50 条定编作业（3 证人声线互异且区别于 Algenib 旁白）
    expect(LOCKED_MODEL).toBe('gemini-3.1-flash-tts-preview');
    const zpVoices = ZHENPING_CASE.npcs.map((n) => ROLE_ACTING[n.id]?.voice);
    expect(new Set(zpVoices).size).toBe(3);
    for (const v of zpVoices) {
      expect(v).toBeTruthy();
      expect(v).not.toBe(ROLE_ACTING.narrator.voice);
    }
    const zpJobs = buildJobsForCase(ZHENPING_CASE, STATIC_VOICE_MAP, STATIC_CUTSCENE_VOICE_MAP);
    expect(zpJobs).toHaveLength(50);

    // TTS 优先队列：zhenping 自动排入新 2 阶队列（位于全部 1 阶卷宗之后、全部 3 阶卷宗之前）
    const ordered = orderCasesForTtsQueue(Object.values(PLAYABLE_CASES));
    const idxKpx = ordered.findIndex((c) => c.id === 'kanpixue');
    const idxZpQueue = ordered.findIndex((c) => c.id === 'zhenping');
    const idxXwm = ordered.findIndex((c) => c.id === 'xuanwumen');
    expect(idxZpQueue).toBeGreaterThan(idxKpx);
    expect(idxZpQueue).toBeLessThan(idxXwm);
  });
});
