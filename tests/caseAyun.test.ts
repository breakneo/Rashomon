import { describe, it, expect } from 'vitest';
import { ALL_CASE_CATALOG, CATALOG_BY_CATEGORY, PLAYABLE_CASES, AYUN_CASE } from '../src/cases';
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

const startAy = (): GameState => ({ ...createInitialGameState(AYUN_CASE), phase: 'playing' });
const clash = (s: GameState, a: string, b: string): GameState => applyClash(s, a, b, buildLocalProposal(s, a, b));

describe('郡县奇冤（新 3 阶）：北宋 · 《阿云之狱》全量黄金标准、同卡连锁与 TTS 队列校验', () => {
  it('元数据、熙宁元年登州冷雨气候、权威典籍（≥4 部）、反出戏词与全 9 规则无死局校验全部通过', () => {
    expect(AYUN_CASE.id).toBe('ayun');
    expect(AYUN_CASE.title).toBe('阿云之狱');
    expect(AYUN_CASE.category).toBe('junxian');
    expect(AYUN_CASE.difficultyTier).toBe(3);
    expect(AYUN_CASE.eraYear).toBe(1068);
    expect(AYUN_CASE.weatherTheme).toBe('rain');
    expect(AYUN_CASE.bgmTheme).toBe('ayun-rain');
    expect(AYUN_CASE.candles).toBe(10);

    // 权威典籍 >= 4 部（续资治通鉴长编、宋史·刑法志、宋史·许遵传、文献通考·刑考）
    expect(AYUN_CASE.historicalRecords.length).toBeGreaterThanOrEqual(4);
    const titles = AYUN_CASE.historicalRecords.map((r) => r.bookTitle).join(' ');
    expect(titles).toContain('续资治通鉴长编');
    expect(titles).toContain('宋史·刑法志');
    expect(titles).toContain('宋史·许遵传');
    expect(titles).toContain('文献通考·刑考');

    // 三人防线、锁档密证、物证 0 孤儿、孤儿证词卡 <= 2
    expect(AYUN_CASE.npcs.length).toBe(3);
    expect(AYUN_CASE.relatedFigures?.length).toBe(4);
    expect(AYUN_CASE.slips.length).toBe(12);
    expect(AYUN_CASE.evidences.length).toBe(3);
    expect(AYUN_CASE.contradictions.length).toBe(9);
    expect(AYUN_CASE.facts.length).toBe(4);

    for (const npc of AYUN_CASE.npcs) {
      expect(npc.confessFacts.length).toBe(1);
      expect(npc.secretUnlockFacts ?? []).toEqual([]);
      expect(npc.secretMotive.length).toBeGreaterThan(15);
    }

    const secretSlips = AYUN_CASE.slips.filter((s) => s.locked);
    expect(secretSlips.length).toBe(1);
    expect(secretSlips[0].id).toBe('ay_slip_s4_secret');
    expect(AYUN_CASE.contradictions.some((r) => r.pair.includes(secretSlips[0].id))).toBe(true);

    // 物证 0 孤儿 & 孤儿证词卡 <= 2
    const usedIds = new Set(AYUN_CASE.contradictions.flatMap((r) => r.pair));
    for (const ev of AYUN_CASE.evidences) {
      expect(usedIds.has(ev.id), `evidence ${ev.id} is orphan`).toBe(true);
    }
    const orphanSlips = AYUN_CASE.slips.filter((s) => !usedIds.has(s.id));
    expect(orphanSlips.length).toBeLessThanOrEqual(2);

    // 全卷文案严禁出戏词
    const fullText = JSON.stringify(AYUN_CASE);
    expect(fullText).not.toMatch(/AI|模型|系统|玩家|两段式|防卡关|假口供|假改口|作弊|强行圆谎/);

    // 案头自拟防撞案校验
    expect(checkDuplicateCasePrompt('北宋熙宁元年登州阿云之狱谋杀夫自首案').ok).toBe(false);
    expect(checkDuplicateCasePrompt('阿云夜砍韦阿大许遵按问欲举自首').ok).toBe(false);

    // 全 9 规则无死局图校验（且必含同卡改口连锁）
    const pool = buildAssetPoolFromCases(Object.values(PLAYABLE_CASES));
    const res = validateCaseGraph(AYUN_CASE, { assetPool: pool });
    expect(res.valid, `validateCaseGraph errors: ${res.errors.join('; ')}`).toBe(true);
    expect(res.metrics.reachableRuleIds).toHaveLength(9);
    expect(res.metrics.sameCardCascades.length).toBeGreaterThanOrEqual(1);
    expect(res.metrics.sameCardCascades).toContainEqual({
      preRuleId: 'ay-liu-record',
      revisedSlipId: 'ay_slip_l2',
      cascadeRuleId: 'ay-liu-l2-betrothal',
    });
    expect(res.metrics.minStepsToAllTruths).not.toBeNull();
    expect(res.metrics.minStepsToAllTruths!).toBeLessThanOrEqual(6);
  });

  it('新 3 阶核心：「同卡改口后才产生新破绽」连锁反应（ay-liu-record -> ay_slip_l2 v1→v2 -> ay-liu-l2-betrothal v2→v3）严谨运行', () => {
    // 1) 未击穿 ay-liu-record 前，点选 [ay_slip_l2, ay_ev_betrothal] 正反序均走常规问偏 miss（扣 1 烛）
    const s0 = startAy();
    expect(findRule(s0, 'ay_slip_l2', 'ay_ev_betrothal')).toBeUndefined();
    expect(previewClash(s0, 'ay_slip_l2', 'ay_ev_betrothal').outcome).toBe('miss');
    expect(previewClash(s0, 'ay_ev_betrothal', 'ay_slip_l2').outcome).toBe('miss');
    const missRes = clash(s0, 'ay_slip_l2', 'ay_ev_betrothal');
    expect(missRes.cutscene?.outcome).toBe('miss');
    expect(missRes.candles).toBe(9);

    // 2) 若 ay-liu-record 仅触发路线 B 假改口（bluff）而未真击穿，后序连锁 ay-liu-l2-betrothal 绝不得提前解锁
    const afterBluff = clash(s0, 'ay_slip_l2', 'ay_ev_record');
    expect(afterBluff.cutscene?.outcome).toBe('bluff');
    expect(afterBluff.bluffedRuleIds).toContain('ay-liu-record');
    expect(afterBluff.usedRuleIds).not.toContain('ay-liu-record');
    expect(previewClash(afterBluff, 'ay_slip_l2', 'ay_ev_betrothal').outcome).toBe('miss');

    // 3) 先用周德反咬压松刘述口风，再真击穿 ay-liu-record（ay_slip_l2 翻版至 v2 退守辩称“既定婚即为夫妇、以妻谋夫按律必绞”），随即同卡反杀 ay-liu-l2-betrothal（v2 -> v3）
    let s = startAy();
    s = clash(s, 'ay_slip_z2', 'ay_ev_record'); // 反咬刘述，guard 60->30
    s = clash(s, 'ay_slip_l2', 'ay_ev_record'); // 真击穿 R1 -> ay_slip_l2 翻版 v2
    expect(s.cutscene?.outcome).toBe('hit');
    const slipV2 = s.slips.find((x) => x.id === 'ay_slip_l2')!;
    expect(slipV2.version).toBe(2);
    expect(slipV2.currentText).toContain('既与韦阿大定下媒聘红契，便是已定名分之夫妇');

    expect(findRule(s, 'ay_slip_l2', 'ay_ev_betrothal')?.id).toBe('ay-liu-l2-betrothal');
    expect(previewClash(s, 'ay_slip_l2', 'ay_ev_betrothal').outcome).toBe('hit');
    s = clash(s, 'ay_slip_l2', 'ay_ev_betrothal'); // 连锁击穿 R2 -> 同卡 ay_slip_l2 翻版 v3
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.ruleId).toBe('ay-liu-l2-betrothal');
    const slipV3 = s.slips.find((x) => x.id === 'ay_slip_l2')!;
    expect(slipV3.version).toBe(3);
    expect(slipV3.currentText).toContain('居丧嫁娶本属违律无效');
    expect(s.unlockedVersionIds).toContain('ay_f3_scapegoat');
  });

  it('新 3 阶路线 B 假改口（刘述 2 + 孙明 1）：开局触发 bluff 与 bluff_hold，单局连踩全部 3 处假改口仍余 ≥3 烛拿 4/4 并可达 9/9 甲上', () => {
    const bluffRules = AYUN_CASE.contradictions.filter((r) => Boolean(r.bluff));
    expect(bluffRules.map((r) => `${r.speakerNpcId}:${r.id}`)).toEqual([
      'liushu:ay-liu-record',
      'liushu:ay-liu-edict',
      'sunming:ay-sun-betrothal',
    ]);
    // 预留后续 3.1 Flash TTS 1 音 2 用对齐检查
    for (const r of bluffRules) {
      expect(extractSpokenText(r.bluff!.newText).slice(0, 220)).toBe(
        extractSpokenText(r.bluff!.fallbackDialogue).slice(0, 220)
      );
    }

    // 1) 开局直攻刘述 -> 触发 bluff，原地重复触发 bluff_hold 防刷分
    let checkHold = startAy();
    expect(previewClash(checkHold, 'ay_slip_l2', 'ay_ev_record').outcome).toBe('bluff');
    checkHold = clash(checkHold, 'ay_slip_l2', 'ay_ev_record');
    expect(checkHold.cutscene?.outcome).toBe('bluff');
    expect(checkHold.cutscene?.bluffHint).toBeUndefined();
    expect(checkHold.cutscene?.newFacts).toHaveLength(0);
    expect(checkHold.npcs.find((n) => n.id === 'sunming')!.secretUnlocked).toBe(false);
    expect(previewClash(checkHold, 'ay_slip_l2', 'ay_ev_record').outcome).toBe('bluff_hold');
    checkHold = clash(checkHold, 'ay_slip_l2', 'ay_ev_record');
    expect(checkHold.cutscene?.outcome).toBe('bluff_hold');
    expect(checkHold.npcs.find((n) => n.id === 'liushu')!.crack).toBe(35);

    // 2) 单局连踩全部 3 处假改口 -> 0 烛免费击穿 -> 4/4 真相余 5 烛（>=3），继清全 9/9 仍余 1 烛
    let s = startAy();
    s = clash(s, 'ay_slip_s1', 'ay_ev_betrothal'); // bluff #1 (孙明 guard 60->50, crack 15->30)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'ay_slip_l2', 'ay_ev_record'); // bluff #2 (刘述 guard 60->50, crack 20->35)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'ay_slip_l3', 'ay_ev_edict'); // bluff #3 (刘述 guard 50->40<=45, crack 35->50>=45，破门槛)
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.bluffedRuleIds).toEqual(['ay-sun-betrothal', 'ay-liu-record', 'ay-liu-edict']);
    expect(s.candles).toBe(7);

    // 0 烛免费击穿刘述 l2 -> 反咬砸穿孙明口风 50->20 解锁《熙宁元年七月登州初讯原卷与母丧违礼聘书核验单》
    const ruleL2 = AYUN_CASE.contradictions.find((r) => r.id === 'ay-liu-record')!;
    expect(isBluffBlocked(ruleL2, s.npcs.find((n) => n.id === 'liushu')!, 3)).toBe(false);
    s = clash(s, 'ay_slip_l2', 'ay_ev_record');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.npcs.find((n) => n.id === 'sunming')!.secretUnlocked).toBe(true);
    expect(factStatus(s, 'ay_f2')).toBe('open'); // 密档不白送 ay_f2

    // 0 烛免费击穿刘述 l3 & 孙明 s1
    s = clash(s, 'ay_slip_l3', 'ay_ev_edict');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    s = clash(s, 'ay_slip_s1', 'ay_ev_betrothal');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(factStatus(s, 'ay_f2')).toBe('proven');

    // 审孙明密档 & 周德 z2 -> 4/4 真相齐备，余 5 烛（>= 3）
    s = clash(s, 'ay_slip_s3', 'ay_slip_s4_secret');
    expect(factStatus(s, 'ay_f4')).toBe('proven');
    s = clash(s, 'ay_slip_z2', 'ay_ev_record');
    expect(factStatus(s, 'ay_f3')).toBe('proven');
    expect(s.candles).toBe(5);

    // 继清余下 4 条规则（含同卡二次改口连锁 ay-liu-l2-betrothal）至 9/9 全勘破，仍余 1 烛！
    s = clash(s, 'ay_slip_z1', 'ay_ev_betrothal');
    s = clash(s, 'ay_slip_l2', 'ay_ev_betrothal');
    s = clash(s, 'ay_slip_l4', 'ay_slip_z4');
    s = clash(s, 'ay_slip_l1', 'ay_slip_s4_secret');
    expect(s.candles).toBe(1);
    expect(s.usedRuleIds).toHaveLength(9);

    const fullTruth = resolveVerdict(s, {
      ay_f1: 'ay_f1_truth',
      ay_f2: 'ay_f2_truth',
      ay_f3: 'ay_f3_truth',
      ay_f4: 'ay_f4_truth',
    });
    expect(fullTruth.ending?.id).toBe('truth');
    expect(fullTruth.ending?.rulesCleared).toBe(9);
    expect(fullTruth.ending?.grade).toBe('甲上 · 纤毫毕现');
    const share = buildShareText(fullTruth);
    expect(share).toContain('《阿云之狱》');
    expect(share).toContain('🔎 疑窦勘破：9/9（100%）');
  });

  it('三人防线独立铁律：跳过周德、刘述或孙明任意一人，均无法拿齐 4/4 真相', () => {
    // 场景 A：跳过周德 -> ay_f3 永远无法查实（仅有替罪羊说法）
    let skipZhou = startAy();
    skipZhou = clash(skipZhou, 'ay_slip_l2', 'ay_ev_record'); // bluff
    skipZhou = clash(skipZhou, 'ay_slip_l3', 'ay_ev_edict'); // bluff -> 破刘述门槛
    skipZhou = clash(skipZhou, 'ay_slip_l2', 'ay_ev_record'); // hit -> 解锁孙明密档
    skipZhou = clash(skipZhou, 'ay_slip_l2', 'ay_ev_betrothal'); // hit -> 同卡连锁，解 ay_f3_scapegoat
    skipZhou = clash(skipZhou, 'ay_slip_s1', 'ay_ev_betrothal'); // hit -> 孙明直接击穿
    skipZhou = clash(skipZhou, 'ay_slip_s3', 'ay_slip_s4_secret'); // hit -> 孙明招供
    skipZhou = clash(skipZhou, 'ay_slip_l1', 'ay_slip_s4_secret'); // hit -> 刘述招供
    expect(skipZhou.npcs.find((n) => n.id === 'liushu')!.confessed).toBe(true);
    expect(skipZhou.npcs.find((n) => n.id === 'sunming')!.confessed).toBe(true);
    expect(skipZhou.npcs.find((n) => n.id === 'zhoude')!.confessed).toBe(false);
    expect(factStatus(skipZhou, 'ay_f3')).not.toBe('proven');
    expect(skipZhou.unlockedVersionIds).not.toContain('ay_f3_truth');

    // 场景 B：跳过孙明 -> ay_f2 永远无法查实（即便密档已解锁且周德/刘述均招供）
    let skipSun = startAy();
    skipSun = clash(skipSun, 'ay_slip_z2', 'ay_ev_record'); // 反咬刘述
    skipSun = clash(skipSun, 'ay_slip_z1', 'ay_ev_betrothal'); // 周德招供 + 反咬孙明解锁密档
    skipSun = clash(skipSun, 'ay_slip_l2', 'ay_ev_record'); // 刘述直接 hit
    skipSun = clash(skipSun, 'ay_slip_l2', 'ay_ev_betrothal'); // 同卡连锁 hit
    skipSun = clash(skipSun, 'ay_slip_l1', 'ay_slip_s4_secret'); // 刘述招供
    expect(skipSun.npcs.find((n) => n.id === 'zhoude')!.confessed).toBe(true);
    expect(skipSun.npcs.find((n) => n.id === 'liushu')!.confessed).toBe(true);
    expect(skipSun.npcs.find((n) => n.id === 'sunming')!.secretUnlocked).toBe(true);
    expect(skipSun.npcs.find((n) => n.id === 'sunming')!.confessed).toBe(false);
    expect(factStatus(skipSun, 'ay_f2')).toBe('open');

    // 场景 C：跳过刘述 -> ay_f1 永远无法查实
    let skipLiu = startAy();
    skipLiu = clash(skipLiu, 'ay_slip_z2', 'ay_ev_record');
    skipLiu = clash(skipLiu, 'ay_slip_z1', 'ay_ev_betrothal'); // 周德招供 + 解锁孙明密档
    skipLiu = clash(skipLiu, 'ay_slip_s1', 'ay_ev_betrothal'); // 孙明直接 hit
    skipLiu = clash(skipLiu, 'ay_slip_s3', 'ay_slip_s4_secret'); // 孙明招供
    expect(skipLiu.npcs.find((n) => n.id === 'zhoude')!.confessed).toBe(true);
    expect(skipLiu.npcs.find((n) => n.id === 'sunming')!.confessed).toBe(true);
    expect(skipLiu.npcs.find((n) => n.id === 'liushu')!.confessed).toBe(false);
    expect(factStatus(skipLiu, 'ay_f1')).toBe('open');
  });

  it('五种结局（truth / scapegoat / curved / sealed / partial）100% 真实对局可达，0 查证全官方判 sealed', () => {
    const zeroOfficial = resolveVerdict(startAy(), {
      ay_f1: 'ay_f1_official',
      ay_f2: 'ay_f2_official',
      ay_f3: 'ay_f3_official',
      ay_f4: 'ay_f4_official',
    });
    expect(zeroOfficial.ending?.id).toBe('sealed');

    let s = startAy();
    s = clash(s, 'ay_slip_z2', 'ay_ev_record'); // ay_f3_truth + 压低刘述口风
    s = clash(s, 'ay_slip_l2', 'ay_ev_record'); // ay_f1_truth + 解锁孙明密档
    s = clash(s, 'ay_slip_l2', 'ay_ev_betrothal'); // 同卡连锁 -> ay_f3_scapegoat
    s = clash(s, 'ay_slip_s1', 'ay_ev_betrothal'); // ay_f2_truth
    s = clash(s, 'ay_slip_s3', 'ay_slip_s4_secret'); // ay_f4_truth

    expect(
      resolveVerdict(s, {
        ay_f1: 'ay_f1_truth',
        ay_f2: 'ay_f2_truth',
        ay_f3: 'ay_f3_truth',
        ay_f4: 'ay_f4_truth',
      }).ending?.id
    ).toBe('truth');

    expect(s.unlockedVersionIds).toContain('ay_f3_scapegoat');
    expect(
      resolveVerdict(s, {
        ay_f1: 'ay_f1_truth',
        ay_f2: 'ay_f2_truth',
        ay_f3: 'ay_f3_scapegoat',
        ay_f4: 'doubt',
      }).ending?.id
    ).toBe('scapegoat');

    expect(
      resolveVerdict(s, {
        ay_f1: 'ay_f1_official',
        ay_f2: 'ay_f2_official',
        ay_f3: 'ay_f3_official',
        ay_f4: 'ay_f4_official',
      }).ending?.id
    ).toBe('curved');

    expect(
      resolveVerdict(s, {
        ay_f1: 'ay_f1_truth',
        ay_f2: 'ay_f2_truth',
        ay_f3: 'doubt',
        ay_f4: 'doubt',
      }).ending?.id
    ).toBe('partial');
  });

  it('32 张 ay_ 美术图与专属 BGM 物理齐备，且无假语音路径写入 staticVoiceMap（保持自然静默）', async () => {
    const fsModuleName = 'node:fs';
    const fsMod = (await import(/* @vite-ignore */ fsModuleName)) as {
      existsSync: (p: URL) => boolean;
      statSync: (p: URL) => { size: number };
    };
    const artKeys = new Set<string>([
      AYUN_CASE.backdropKey || 'ay_cover',
      ...AYUN_CASE.openingShots.map((x) => x.artKey),
      ...AYUN_CASE.timeSlots.map((x) => x.artKey),
      ...AYUN_CASE.evidences.map((x) => x.artKey),
      ...(AYUN_CASE.relatedFigures || []).map((x) => x.portraitKey),
      ...Object.values(AYUN_CASE.endings).map((x) => x.artKey),
      ...AYUN_CASE.npcs.flatMap((n) => ['calm', 'guarded', 'sweating', 'broken'].map((m) => `${n.portraitKey}_${m}`)),
    ]);
    expect(artKeys.size).toBe(32);
    for (const key of artKeys) {
      expect(key).toMatch(/^ay_/);
      const fileUrl = new URL(`../public/art/${key}.jpg`, import.meta.url);
      expect(fsMod.existsSync(fileUrl), `missing art file: ${key}.jpg`).toBe(true);
      expect(fsMod.statSync(fileUrl).size, `art file too small: ${key}.jpg`).toBeGreaterThan(8000);
    }

    const bgmUrl = new URL('../public/audio/bgm/bgm_ayun.mp3', import.meta.url);
    expect(fsMod.existsSync(bgmUrl), 'missing bgm_ayun.mp3').toBe(true);
    expect(fsMod.statSync(bgmUrl).size).toBeGreaterThan(100_000);

    // 已录制的 3.1 Flash TTS 语音须与物理 MP3 一一对应（当前 >=49 条、每条 > 5KB），杜绝假路径
    for (const s of AYUN_CASE.slips.filter((x) => !x.locked)) {
      const url = voiceEngine.resolveStaticUrl({ npcId: s.npcId, text: s.originalText });
      expect(url, `missing ayun slip voice: ${s.id}`).toMatch(/^\/audio\/voice\/ay_.*\.mp3$/);
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `missing ayun mp3: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `ayun mp3 too small: ${url}`).toBeGreaterThan(5000);
    }
    const openingUrl = voiceEngine.resolveStaticUrl({
      npcId: 'narrator',
      text: 'x',
      cutsceneKey: `${AYUN_CASE.id}:opening:0`,
    });
    expect(openingUrl).toBe('/audio/voice/ay_nar_open_0.mp3');
    const ayMappedUrls = new Set(
      [...Object.values(STATIC_VOICE_MAP), ...Object.values(STATIC_CUTSCENE_VOICE_MAP)].filter(
        (u) => u.includes('/ay_') || u.includes('ayun')
      )
    );
    expect(ayMappedUrls.size).toBeGreaterThanOrEqual(49);
    for (const url of ayMappedUrls) {
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `phantom ay voice url: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `ay voice file too small: ${url}`).toBeGreaterThan(5000);
    }
  });

  it('四大门类一二阶配额 ≤2、郡县奇冤按阶梯与朝代纪年排序校验，以及新 3 阶 TTS 优先队列校验', () => {
    for (const cat of CASE_CATEGORIES) {
      const list = CATALOG_BY_CATEGORY[cat.id];
      expect(list.filter((c) => c.difficultyTier === 1).length).toBeLessThanOrEqual(MAX_TIER1_PER_CATEGORY);
      expect(list.filter((c) => c.difficultyTier === 2).length).toBeLessThanOrEqual(MAX_TIER2_PER_CATEGORY);
    }

    const junxian = CATALOG_BY_CATEGORY.junxian;
    const idxZhenping = junxian.findIndex((c) => c.id === 'zhenping');
    const idxAyun = junxian.findIndex((c) => c.id === 'ayun');
    expect(idxAyun).toBeGreaterThan(idxZhenping); // 新 3 阶排在 2 阶镇平顶凶冤案之后
    expect(ALL_CASE_CATALOG.some((c) => c.id === 'ayun')).toBe(true);

    // TTS 锁定模型与 50 条定编作业（3 证人声线互异且区别于 Algenib 旁白）
    expect(LOCKED_MODEL).toBe('gemini-3.1-flash-tts-preview');
    const ayVoices = AYUN_CASE.npcs.map((n) => ROLE_ACTING[n.id]?.voice);
    expect(new Set(ayVoices).size).toBe(3);
    for (const v of ayVoices) {
      expect(v).toBeTruthy();
      expect(v).not.toBe(ROLE_ACTING.narrator.voice);
    }
    const ayJobs = buildJobsForCase(AYUN_CASE, STATIC_VOICE_MAP, STATIC_CUTSCENE_VOICE_MAP);
    expect(ayJobs).toHaveLength(50);

    // TTS 优先队列：ayun 自动排入新 3 阶队列（位于全部 2 阶卷宗之后、4 阶卷宗之前）
    const ordered = orderCasesForTtsQueue(Object.values(PLAYABLE_CASES));
    const idxHongdong = ordered.findIndex((c) => c.id === 'hongdong');
    const idxAyQueue = ordered.findIndex((c) => c.id === 'ayun');
    const idxGanluQueue = ordered.findIndex((c) => c.id === 'ganlu-zhibian');
    expect(idxAyQueue).toBeGreaterThan(idxHongdong);
    expect(idxAyQueue).toBeLessThan(idxGanluQueue);
  });
});
