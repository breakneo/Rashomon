import { describe, it, expect } from 'vitest';
import { ALL_CASE_CATALOG, CATALOG_BY_CATEGORY, PLAYABLE_CASES, SHANYANG_CASE } from '../src/cases';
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

const startSy = (): GameState => ({ ...createInitialGameState(SHANYANG_CASE), phase: 'playing' });
const clash = (s: GameState, a: string, b: string): GameState => applyClash(s, a, b, buildLocalProposal(s, a, b));

describe('郡县奇冤：清 · 嘉庆十三年《山阳查赈毒杀案》新 2 阶黄金标准与 TTS 队列校验', () => {
  it('元数据、嘉庆隆冬雪夜气候、权威史料（≥4 部）、反出戏词与全 9 规则无死局校验全部通过', () => {
    expect(SHANYANG_CASE.id).toBe('shanyang');
    expect(SHANYANG_CASE.title).toBe('山阳查赈毒杀案');
    expect(SHANYANG_CASE.category).toBe('junxian');
    expect(SHANYANG_CASE.difficultyTier).toBe(2);
    expect(SHANYANG_CASE.eraYear).toBe(1808);
    expect(SHANYANG_CASE.weatherTheme).toBe('snow');
    expect(SHANYANG_CASE.bgmTheme).toBe('shanyang-snow');
    expect(SHANYANG_CASE.candles).toBe(10);
    expect(SHANYANG_CASE.playerRole).toContain('朱锡爵');

    // 权威史料 >= 4 部（清仁宗实录、清史稿、啸亭杂录、清稗类抄）
    expect(SHANYANG_CASE.historicalRecords.length).toBeGreaterThanOrEqual(4);
    const titles = SHANYANG_CASE.historicalRecords.map((r) => r.bookTitle).join(' ');
    expect(titles).toContain('清仁宗实录');
    expect(titles).toContain('清史稿');
    expect(titles).toContain('啸亭杂录');
    expect(titles).toContain('清稗类抄');

    // 三人防线、锁档密证、物证 0 孤儿、孤儿证词卡 <= 2
    expect(SHANYANG_CASE.npcs.length).toBe(3);
    expect(SHANYANG_CASE.relatedFigures?.length).toBe(4);
    expect(SHANYANG_CASE.slips.length).toBe(12);
    expect(SHANYANG_CASE.evidences.length).toBe(3);
    expect(SHANYANG_CASE.contradictions.length).toBe(9);
    expect(SHANYANG_CASE.facts.length).toBe(4);

    for (const npc of SHANYANG_CASE.npcs) {
      expect(npc.confessFacts.length).toBe(1);
      expect(npc.secretUnlockFacts ?? []).toEqual([]);
      expect(npc.secretMotive.length).toBeGreaterThan(15);
    }

    const secretSlips = SHANYANG_CASE.slips.filter((s) => s.locked);
    expect(secretSlips.length).toBe(1);
    expect(secretSlips[0].id).toBe('sy_slip_g4_secret');
    expect(SHANYANG_CASE.contradictions.filter((r) => r.pair.includes(secretSlips[0].id)).length).toBeGreaterThanOrEqual(2);

    // 物证 0 孤儿 & 孤儿证词卡 <= 2
    const usedIds = new Set(SHANYANG_CASE.contradictions.flatMap((r) => r.pair));
    for (const ev of SHANYANG_CASE.evidences) {
      expect(usedIds.has(ev.id), `evidence ${ev.id} is orphan`).toBe(true);
    }
    const orphanSlips = SHANYANG_CASE.slips.filter((s) => !usedIds.has(s.id));
    expect(orphanSlips.length).toBeLessThanOrEqual(2);

    // 全卷文案严禁出戏词
    const fullText = JSON.stringify(SHANYANG_CASE);
    expect(fullText).not.toMatch(/AI|模型|系统|玩家|两段式|防卡关|假口供|作弊|强行圆谎/);

    // 案头自拟防撞案校验
    expect(checkDuplicateCasePrompt('清代嘉庆山阳查赈毒杀案').ok).toBe(false);
    expect(checkDuplicateCasePrompt('王伸汉毒杀查赈官李毓昌奇案').ok).toBe(false);

    // 全 9 规则无死局图校验（新 2 阶完整开启 bluff 门控仍 9/9 规则可达）
    const pool = buildAssetPoolFromCases(Object.values(PLAYABLE_CASES));
    const res = validateCaseGraph(SHANYANG_CASE, { assetPool: pool });
    expect(res.valid, `validateCaseGraph(T2) errors: ${res.errors.join('; ')}`).toBe(true);
    expect(res.metrics.reachableRuleIds).toHaveLength(9);
    expect(res.metrics.minStepsToAllTruths).not.toBeNull();
    expect(res.metrics.minStepsToAllTruths!).toBeLessThanOrEqual(6);
  });

  it('新 2 阶路线 B 假改口（王伸汉 2 + 王毂 1）：默认启用 bluff/bluff_hold，单局连踩全部 3 处后仍可 0 烛击穿并余烛 ≥3 拿 4/4 甲上', () => {
    const bluffRules = SHANYANG_CASE.contradictions.filter((r) => Boolean(r.bluff));
    expect(bluffRules.map((r) => `${r.speakerNpcId}:${r.id}`)).toEqual([
      'wangshenhan:sy-wang-note',
      'wangshenhan:sy-wang-corpse',
      'wanggu:sy-gu-corpse',
    ]);
    // 预留后续 3.1 Flash TTS 1 音 2 用对齐检查
    for (const r of bluffRules) {
      expect(extractSpokenText(r.bluff!.newText).slice(0, 220)).toBe(
        extractSpokenText(r.bluff!.fallbackDialogue).slice(0, 220)
      );
    }

    // 1) 开局硬刚王伸汉 -> bluff，原地重复触发 bluff_hold 防刷分，不泄露剧透门槛、不解锁王毂密匣
    let checkHold = startSy();
    expect(previewClash(checkHold, 'sy_slip_w1', 'sy_ev_note').outcome).toBe('bluff');
    checkHold = clash(checkHold, 'sy_slip_w1', 'sy_ev_note');
    expect(checkHold.cutscene?.outcome).toBe('bluff');
    expect(checkHold.cutscene?.bluffHint).toBeUndefined();
    expect(checkHold.cutscene?.newFacts).toHaveLength(0);
    expect(checkHold.npcs.find((n) => n.id === 'wanggu')!.secretUnlocked).toBe(false);
    expect(previewClash(checkHold, 'sy_slip_w1', 'sy_ev_note').outcome).toBe('bluff_hold');
    checkHold = clash(checkHold, 'sy_slip_w1', 'sy_ev_note');
    expect(checkHold.cutscene?.outcome).toBe('bluff_hold');
    expect(checkHold.npcs.find((n) => n.id === 'wangshenhan')!.crack).toBe(35);

    // 新 2 阶问偏扣 1 烛、口风 +12，二阶仅轻度方向眉批无精准配对
    const afterMiss = clash(startSy(), 'sy_slip_l4', 'sy_slip_g2');
    expect(afterMiss.cutscene?.outcome).toBe('miss');
    expect(afterMiss.candles).toBe(9);
    expect(afterMiss.npcs.find((n) => n.id === 'lixiang')!.guard).toBe(67);
    const tier2Hint = getStuckHint({ ...startSy(), candles: 3 });
    expect(tier2Hint?.level).toBe('direction');
    expect(tier2Hint?.exactText).toBeUndefined();

    // 2) 单局连踩全部 3 条假改口 -> 0 烛击穿全部 3 条 -> 仍余烛 >= 3 拿 4/4 甲上
    let s = startSy();
    s = clash(s, 'sy_slip_g3', 'sy_ev_corpse'); // bluff #1 (wanggu: guard 60->50, crack 15->30)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'sy_slip_w1', 'sy_ev_note'); // bluff #2 (wangshenhan: guard 60->50, crack 20->35)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'sy_slip_w3', 'sy_ev_corpse'); // bluff #3 (wangshenhan: guard 50->40, crack 35->50)
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.bluffedRuleIds).toEqual(['sy-gu-corpse', 'sy-wang-note', 'sy-wang-corpse']);
    expect(s.candles).toBe(7);

    // 0 烛免费击穿王伸汉 w3 -> 破防招供 + 反咬砸穿王毂口风解锁暗格密匣（不白送 f4）
    const ruleW3 = SHANYANG_CASE.contradictions.find((r) => r.id === 'sy-wang-corpse')!;
    expect(isBluffBlocked(ruleW3, s.npcs.find((n) => n.id === 'wangshenhan')!, 2)).toBe(false);
    s = clash(s, 'sy_slip_w3', 'sy_ev_corpse');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.npcs.find((n) => n.id === 'wanggu')!.secretUnlocked).toBe(true);
    expect(factStatus(s, 'sy_f4')).toBe('open'); // 密匣不白送 f4

    // 0 烛免费击穿王伸汉 w1 & 王毂 g3
    s = clash(s, 'sy_slip_w1', 'sy_ev_note');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    s = clash(s, 'sy_slip_g3', 'sy_ev_corpse');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.npcs.find((n) => n.id === 'wanggu')!.confessed).toBe(true);
    expect(factStatus(s, 'sy_f4')).toBe('proven');

    // 审李祥 l2 × 房梁麻绳与茶盏残渣 -> 解锁 f2（余 6 烛 >= 3！）
    s = clash(s, 'sy_slip_l2', 'sy_ev_rope');
    expect(factStatus(s, 'sy_f2')).toBe('proven');
    expect(s.candles).toBe(6);

    // 补勘 2 处疑窦达 6/9 判甲上 · 铁笔直书（余 4 烛 >= 3）
    s = clash(s, 'sy_slip_g1', 'sy_slip_g4_secret');
    s = clash(s, 'sy_slip_w4', 'sy_slip_g4_secret');
    expect(s.candles).toBe(4);
    const fullTruth = resolveVerdict(s, {
      sy_f1: 'sy_f1_truth',
      sy_f2: 'sy_f2_truth',
      sy_f3: 'sy_f3_truth',
      sy_f4: 'sy_f4_truth',
    });
    expect(fullTruth.ending?.id).toBe('truth');
    expect(fullTruth.ending?.rulesCleared).toBe(6);
    expect(fullTruth.ending?.grade).toBe('甲上 · 铁笔直书');
    const share = buildShareText(fullTruth);
    expect(share).toContain('《山阳查赈毒杀案》');
    expect(share).toContain('🔎 疑窦勘破：6/9（67%）');
  });

  it('三人防线独立铁律：跳过李祥、王伸汉或王毂任意一人，均无法拿齐 4/4 真相', () => {
    // 场景 A：跳过王毂 -> sy_f4 永远无法查实
    let skipGu = startSy();
    skipGu = clash(skipGu, 'sy_slip_l2', 'sy_ev_rope'); // 砸穿王伸汉口风 60->30
    skipGu = clash(skipGu, 'sy_slip_l1', 'sy_ev_note');
    skipGu = clash(skipGu, 'sy_slip_l3', 'sy_ev_corpse'); // 李祥招供
    skipGu = clash(skipGu, 'sy_slip_w1', 'sy_ev_note'); // 逼出王毂密匣
    skipGu = clash(skipGu, 'sy_slip_w3', 'sy_ev_corpse');
    skipGu = clash(skipGu, 'sy_slip_w4', 'sy_slip_g4_secret'); // 用密匣审王伸汉
    expect(skipGu.npcs.find((n) => n.id === 'lixiang')!.confessed).toBe(true);
    expect(skipGu.npcs.find((n) => n.id === 'wangshenhan')!.confessed).toBe(true);
    expect(skipGu.npcs.find((n) => n.id === 'wanggu')!.secretUnlocked).toBe(true);
    expect(skipGu.npcs.find((n) => n.id === 'wanggu')!.confessed).toBe(false);
    expect(factStatus(skipGu, 'sy_f4')).toBe('open');

    // 场景 B：跳过李祥 -> sy_f2 永远无法查实
    let skipLi = startSy();
    skipLi = clash(skipLi, 'sy_slip_w1', 'sy_ev_note'); // bluff
    skipLi = clash(skipLi, 'sy_slip_w3', 'sy_ev_corpse'); // bluff -> 破门槛
    skipLi = clash(skipLi, 'sy_slip_w1', 'sy_ev_note'); // hit -> 解锁王毂密匣
    skipLi = clash(skipLi, 'sy_slip_w3', 'sy_ev_corpse'); // hit -> 王伸汉招供
    skipLi = clash(skipLi, 'sy_slip_g3', 'sy_ev_corpse'); // hit
    skipLi = clash(skipLi, 'sy_slip_g1', 'sy_slip_g4_secret'); // hit -> 王毂招供
    expect(skipLi.npcs.find((n) => n.id === 'wangshenhan')!.confessed).toBe(true);
    expect(skipLi.npcs.find((n) => n.id === 'wanggu')!.confessed).toBe(true);
    expect(factStatus(skipLi, 'sy_f2')).toBe('open');

    // 场景 C：跳过王伸汉 -> sy_f1 与 sy_f3 永远无法查实，且王毂密匣无法解锁
    let skipWang = startSy();
    skipWang = clash(skipWang, 'sy_slip_l2', 'sy_ev_rope');
    skipWang = clash(skipWang, 'sy_slip_l1', 'sy_ev_note');
    skipWang = clash(skipWang, 'sy_slip_l3', 'sy_ev_corpse');
    skipWang = clash(skipWang, 'sy_slip_g3', 'sy_ev_corpse'); // 王毂口风未破仅 bluff
    expect(skipWang.npcs.find((n) => n.id === 'wanggu')!.secretUnlocked).toBe(false);
    expect(skipWang.npcs.find((n) => n.id === 'wangshenhan')!.confessed).toBe(false);
    expect(factStatus(skipWang, 'sy_f1')).toBe('open');
    expect(factStatus(skipWang, 'sy_f3')).toBe('open');
  });

  it('五种结局（truth / scapegoat / curved / sealed / partial）100% 真实对局可达，0 查证全官方判 sealed', () => {
    const zeroOfficial = resolveVerdict(startSy(), {
      sy_f1: 'sy_f1_official',
      sy_f2: 'sy_f2_official',
      sy_f3: 'sy_f3_official',
      sy_f4: 'sy_f4_official',
    });
    expect(zeroOfficial.ending?.id).toBe('sealed');

    // 先由李祥破口风，再用 4 步直通全部 4/4 真相与替罪羊口径
    let s = startSy();
    s = clash(s, 'sy_slip_l2', 'sy_ev_rope'); // f2_truth + 王伸汉 guard 60->30
    s = clash(s, 'sy_slip_w1', 'sy_ev_note'); // f1_truth + 解锁王毂密匣 + 王毂 guard 60->30
    s = clash(s, 'sy_slip_w3', 'sy_ev_corpse'); // f3_truth + f3_scapegoat
    s = clash(s, 'sy_slip_g3', 'sy_ev_corpse'); // f4_truth

    expect(
      resolveVerdict(s, {
        sy_f1: 'sy_f1_truth',
        sy_f2: 'sy_f2_truth',
        sy_f3: 'sy_f3_truth',
        sy_f4: 'sy_f4_truth',
      }).ending?.id
    ).toBe('truth');

    expect(s.unlockedVersionIds).toContain('sy_f3_scapegoat');
    expect(
      resolveVerdict(s, {
        sy_f1: 'sy_f1_truth',
        sy_f2: 'sy_f2_truth',
        sy_f3: 'sy_f3_scapegoat',
        sy_f4: 'doubt',
      }).ending?.id
    ).toBe('scapegoat');

    expect(
      resolveVerdict(s, {
        sy_f1: 'sy_f1_official',
        sy_f2: 'sy_f2_official',
        sy_f3: 'sy_f3_official',
        sy_f4: 'sy_f4_official',
      }).ending?.id
    ).toBe('curved');

    expect(
      resolveVerdict(s, {
        sy_f1: 'sy_f1_truth',
        sy_f2: 'sy_f2_truth',
        sy_f3: 'doubt',
        sy_f4: 'doubt',
      }).ending?.id
    ).toBe('partial');
  });

  it('32 张 sy_ 美术图与专属 BGM 物理齐备，且无假语音路径写入 staticVoiceMap（保持自然静默）', async () => {
    const fsModuleName = 'node:fs';
    const fsMod = (await import(/* @vite-ignore */ fsModuleName)) as {
      existsSync: (p: URL) => boolean;
      statSync: (p: URL) => { size: number };
    };
    const artKeys = new Set<string>([
      SHANYANG_CASE.backdropKey || 'sy_cover',
      ...SHANYANG_CASE.openingShots.map((x) => x.artKey),
      ...SHANYANG_CASE.timeSlots.map((x) => x.artKey),
      ...SHANYANG_CASE.evidences.map((x) => x.artKey),
      ...(SHANYANG_CASE.relatedFigures || []).map((x) => x.portraitKey),
      ...Object.values(SHANYANG_CASE.endings).map((x) => x.artKey),
      ...SHANYANG_CASE.npcs.flatMap((n) => ['calm', 'guarded', 'sweating', 'broken'].map((m) => `${n.portraitKey}_${m}`)),
    ]);
    expect(artKeys.size).toBe(32);
    for (const key of artKeys) {
      expect(key).toMatch(/^sy_/);
      const fileUrl = new URL(`../public/art/${key}.jpg`, import.meta.url);
      expect(fsMod.existsSync(fileUrl), `missing art file: ${key}.jpg`).toBe(true);
      expect(fsMod.statSync(fileUrl).size, `art file too small: ${key}.jpg`).toBeGreaterThan(8000);
    }

    const bgmUrl = new URL('../public/audio/bgm/bgm_shanyang.mp3', import.meta.url);
    expect(fsMod.existsSync(bgmUrl), 'missing bgm_shanyang.mp3').toBe(true);
    expect(fsMod.statSync(bgmUrl).size).toBeGreaterThan(100_000);

    // 已录制的 3.1 Flash TTS 语音须与物理 MP3 一一对应（> 5KB），杜绝假路径
    for (const s of SHANYANG_CASE.slips.filter((x) => !x.locked)) {
      const url = voiceEngine.resolveStaticUrl({ npcId: s.npcId, text: s.originalText });
      expect(url, `missing shanyang slip voice: ${s.id}`).toMatch(/^\/audio\/voice\/sy_.*\.mp3$/);
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `missing shanyang mp3: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `shanyang mp3 too small: ${url}`).toBeGreaterThan(5000);
    }
    const openingUrl = voiceEngine.resolveStaticUrl({
      npcId: 'narrator',
      text: 'x',
      cutsceneKey: `${SHANYANG_CASE.id}:opening:0`,
    });
    expect(openingUrl).toBe('/audio/voice/sy_nar_open_0.mp3');
    const syMappedUrls = new Set(
      [...Object.values(STATIC_VOICE_MAP), ...Object.values(STATIC_CUTSCENE_VOICE_MAP)].filter(
        (u) => u.includes('/sy_') || u.includes('shanyang')
      )
    );
    expect(syMappedUrls.size).toBeGreaterThanOrEqual(50);
    for (const url of syMappedUrls) {
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `phantom sy voice url: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `sy voice file too small: ${url}`).toBeGreaterThan(5000);
    }
  });

  it('四大门类一二阶配额 ≤2 与郡县奇冤排序校验，以及 TTS 新 2 阶优先队列校验', () => {
    for (const cat of CASE_CATEGORIES) {
      const list = CATALOG_BY_CATEGORY[cat.id];
      expect(list.filter((c) => c.difficultyTier === 1).length).toBeLessThanOrEqual(MAX_TIER1_PER_CATEGORY);
      expect(list.filter((c) => c.difficultyTier === 2).length).toBeLessThanOrEqual(MAX_TIER2_PER_CATEGORY);
    }
    // 郡县奇冤：一阶东海孝妇(-70) -> 一阶同州留狱(992) -> 二阶山阳查赈(1808)
    const junxianIds = CATALOG_BY_CATEGORY.junxian.map((c) => c.id);
    expect(junxianIds.indexOf('donghai-xiaofu')).toBe(0);
    expect(junxianIds.indexOf('tongzhou')).toBe(1);
    expect(junxianIds.indexOf('shanyang')).toBeGreaterThan(junxianIds.indexOf('tongzhou'));
    expect(ALL_CASE_CATALOG.some((c) => c.id === 'shanyang')).toBe(true);

    // TTS 锁定模型与 50 条定编作业（3 证人声线互异且区别于 Algenib 旁白）
    expect(LOCKED_MODEL).toBe('gemini-3.1-flash-tts-preview');
    const syVoices = SHANYANG_CASE.npcs.map((n) => ROLE_ACTING[n.id]?.voice);
    expect(new Set(syVoices).size).toBe(3);
    for (const v of syVoices) {
      expect(v).toBeTruthy();
      expect(v).not.toBe(ROLE_ACTING.narrator.voice);
    }
    const syJobs = buildJobsForCase(SHANYANG_CASE, STATIC_VOICE_MAP, STATIC_CUTSCENE_VOICE_MAP);
    expect(syJobs).toHaveLength(50);

    // TTS 优先队列：shanyang 自动排入新 2 阶队列（位于全部 1 阶之后、全部 3 阶之前）
    const ordered = orderCasesForTtsQueue(Object.values(PLAYABLE_CASES));
    const idxSy = ordered.findIndex((c) => c.id === 'shanyang');
    const lastTier1Idx = ordered.reduce((acc, c, i) => ((c.difficultyTier ?? 1) === 1 ? i : acc), -1);
    const firstTier3Idx = ordered.findIndex((c) => (c.difficultyTier ?? 1) === 3);
    expect(idxSy).toBeGreaterThan(lastTier1Idx);
    expect(idxSy).toBeLessThan(firstTier3Idx);
  });
});
