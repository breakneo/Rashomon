import { describe, it, expect } from 'vitest';
import { ALL_CASE_CATALOG, CATALOG_BY_CATEGORY, PLAYABLE_CASES, SHENXIAOXIA_CASE } from '../src/cases';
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
import { assembleChronicle, resolveChronicleMaterial } from '../src/engine/chronicle';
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

const startSxx = (): GameState => ({ ...createInitialGameState(SHENXIAOXIA_CASE), phase: 'playing' });
const clash = (s: GameState, a: string, b: string): GameState => applyClash(s, a, b, buildLocalProposal(s, a, b));

describe('稗官公案（新 5 阶 · 铁笔问心）：明嘉靖三十六年冬 · 《沈小霞相会出师表》全量黄金标准、多处同卡连锁与 TTS 队列校验', () => {
  it('元数据、严冬飞雪气候、权威史料典籍（≥4 部）、反出戏词与全 9 规则无死局校验全部通过', () => {
    expect(SHENXIAOXIA_CASE.id).toBe('shenxiaoxia');
    expect(SHENXIAOXIA_CASE.title).toBe('沈小霞相会出师表');
    expect(SHENXIAOXIA_CASE.category).toBe('baiguan');
    expect(SHENXIAOXIA_CASE.difficultyTier).toBe(5);
    expect(SHENXIAOXIA_CASE.eraYear).toBe(1557);
    expect(SHENXIAOXIA_CASE.weatherTheme).toBe('snow');
    expect(SHENXIAOXIA_CASE.bgmTheme).toBe('shenxiaoxia-snow');
    expect(SHENXIAOXIA_CASE.candles).toBe(10);

    // 权威史料与典籍 >= 4 部（喻世明言、明史·沈炼传、明世宗实录、明史·杨顺传、四部稿·沈经历墓志铭）
    expect(SHENXIAOXIA_CASE.historicalRecords.length).toBeGreaterThanOrEqual(4);
    const titles = SHENXIAOXIA_CASE.historicalRecords.map((r) => r.bookTitle).join(' ');
    expect(titles).toContain('喻世明言');
    expect(titles).toContain('明史·沈炼传');
    expect(titles).toContain('明世宗实录');
    expect(titles).toContain('明史·杨顺传');
    expect(titles).toContain('沈经历墓志铭');

    // 三人防线、锁档密证、物证 0 孤儿、孤儿证词卡 <= 2
    expect(SHENXIAOXIA_CASE.npcs.length).toBe(3);
    expect(SHENXIAOXIA_CASE.relatedFigures?.length).toBe(4);
    expect(SHENXIAOXIA_CASE.slips.length).toBe(12);
    expect(SHENXIAOXIA_CASE.evidences.length).toBe(3);
    expect(SHENXIAOXIA_CASE.contradictions.length).toBe(9);
    expect(SHENXIAOXIA_CASE.facts.length).toBe(4);

    for (const npc of SHENXIAOXIA_CASE.npcs) {
      expect(npc.confessFacts.length).toBe(1);
      expect(npc.secretUnlockFacts ?? []).toEqual([]);
      expect(npc.secretMotive.length).toBeGreaterThan(15);
    }

    const secretSlips = SHENXIAOXIA_CASE.slips.filter((s) => s.locked);
    expect(secretSlips.length).toBe(1);
    expect(secretSlips[0].id).toBe('sxx_slip_j4_secret');
    expect(SHENXIAOXIA_CASE.contradictions.some((r) => r.pair.includes(secretSlips[0].id))).toBe(true);

    // 物证 0 孤儿 & 孤儿证词卡 <= 2
    const usedIds = new Set(SHENXIAOXIA_CASE.contradictions.flatMap((r) => r.pair));
    for (const ev of SHENXIAOXIA_CASE.evidences) {
      expect(usedIds.has(ev.id), `evidence ${ev.id} is orphan`).toBe(true);
    }
    const orphanSlips = SHENXIAOXIA_CASE.slips.filter((s) => !usedIds.has(s.id));
    expect(orphanSlips.length).toBeLessThanOrEqual(2);

    // 全卷文案严禁出戏词
    const fullText = JSON.stringify(SHENXIAOXIA_CASE);
    expect(fullText).not.toMatch(/AI|模型|系统|玩家|两段式|防卡关|假口供|假改口|作弊|强行圆谎/);

    // 案头自拟防撞案校验
    expect(checkDuplicateCasePrompt('明嘉靖年间沈小霞相会出师表保安州奇冤').ok).toBe(false);
    expect(checkDuplicateCasePrompt('杨顺借白莲教诬杀沈炼闻淑女救沈襄').ok).toBe(false);

    // 古籍载体明代棉连簿路由与精修定稿
    expect(resolveChronicleMaterial(SHENXIAOXIA_CASE)).toBe('ming');
    const doc = assembleChronicle(
      resolveVerdict(startSxx(), {
        sxx_f1: 'sxx_f1_truth',
        sxx_f2: 'sxx_f2_truth',
        sxx_f3: 'sxx_f3_truth',
        sxx_f4: 'sxx_f4_truth',
      })
    );
    expect(doc.isCurated).toBe(true);
    expect(doc.material.id).toBe('ming');
    expect(doc.redGloss).toBe('着即平反');

    // 全 9 规则无死局图校验（且含 >= 2 组同卡改口连锁，实含 3 组！）
    const pool = buildAssetPoolFromCases(Object.values(PLAYABLE_CASES));
    const res = validateCaseGraph(SHENXIAOXIA_CASE, { assetPool: pool });
    expect(res.valid, `validateCaseGraph errors: ${res.errors.join('; ')}`).toBe(true);
    expect(res.metrics.reachableRuleIds).toHaveLength(9);
    expect(res.metrics.sameCardCascades.length).toBeGreaterThanOrEqual(2);
    expect(res.metrics.sameCardCascades).toContainEqual({
      preRuleId: 'sxx-zhou-roster',
      revisedSlipId: 'sxx_slip_w1',
      cascadeRuleId: 'sxx-zhou-w1-scroll',
    });
    expect(res.metrics.sameCardCascades).toContainEqual({
      preRuleId: 'sxx-jia-corpse',
      revisedSlipId: 'sxx_slip_j2',
      cascadeRuleId: 'sxx-jia-j2-scroll',
    });
    expect(res.metrics.sameCardCascades).toContainEqual({
      preRuleId: 'sxx-zhang-q3-j1',
      revisedSlipId: 'sxx_slip_q3',
      cascadeRuleId: 'sxx-zhou-w3-q3',
    });
    expect(res.metrics.minStepsToAllTruths).not.toBeNull();
    expect(res.metrics.minStepsToAllTruths!).toBeLessThanOrEqual(6);
  });

  it('新 5 阶巅峰逻辑：三处「同卡改口后才产生新破绽」连锁（周文宪 w1 妖书旧印反杀 + 贾石 j2 松烟新浆反杀 + 张千 q3 跨人反杀周文宪 w3）严谨运行', () => {
    const s0 = startSxx();

    // === 连锁 #1：sxx-zhou-roster -> sxx_slip_w1 (v1->v2) -> sxx-zhou-w1-scroll (v2->v3) ===
    expect(findRule(s0, 'sxx_slip_w1', 'sxx_ev_scroll')).toBeUndefined();
    expect(previewClash(s0, 'sxx_slip_w1', 'sxx_ev_scroll').outcome).toBe('miss');
    expect(previewClash(s0, 'sxx_ev_scroll', 'sxx_slip_w1').outcome).toBe('miss');
    expect(clash(s0, 'sxx_slip_w1', 'sxx_ev_scroll').candles).toBe(9);

    // 仅触发 bluff 时，连锁后序绝不得提前解锁
    const afterZhouBluff = clash(s0, 'sxx_slip_w1', 'sxx_ev_roster');
    expect(afterZhouBluff.cutscene?.outcome).toBe('bluff');
    expect(previewClash(afterZhouBluff, 'sxx_slip_w1', 'sxx_ev_scroll').outcome).toBe('miss');

    // 先由张千反咬压松周文宪口风，真击穿 sxx-zhou-roster -> w1 翻版 v2 退守“三十六年新刻教印妖书”，再以《出师表》旧印勘单同卡反杀
    let s1 = startSxx();
    s1 = clash(s1, 'sxx_slip_q3', 'sxx_slip_j1'); // 反咬周文宪，guard 60->30
    s1 = clash(s1, 'sxx_slip_w1', 'sxx_ev_roster'); // 真击穿 R1 -> w1 v2
    expect(s1.cutscene?.outcome).toBe('hit');
    const w1v2 = s1.slips.find((x) => x.id === 'sxx_slip_w1')!;
    expect(w1v2.version).toBe(2);
    expect(w1v2.currentText).toContain('嘉靖三十六年秋刚刻的新教匪木印');

    expect(findRule(s1, 'sxx_slip_w1', 'sxx_ev_scroll')?.id).toBe('sxx-zhou-w1-scroll');
    s1 = clash(s1, 'sxx_slip_w1', 'sxx_ev_scroll'); // 同卡连锁反杀 R2 -> v3
    expect(s1.cutscene?.outcome).toBe('hit');
    expect(s1.cutscene?.ruleId).toBe('sxx-zhou-w1-scroll');
    const w1v3 = s1.slips.find((x) => x.id === 'sxx_slip_w1')!;
    expect(w1v3.version).toBe(3);
    expect(w1v3.currentText).toContain('青霞山人');
    expect(s1.unlockedVersionIds).toContain('sxx_f1_scapegoat');

    // === 连锁 #2：sxx-jia-corpse -> sxx_slip_j2 (v1->v2) -> sxx-jia-j2-scroll (v2->v3) ===
    expect(findRule(s0, 'sxx_slip_j2', 'sxx_ev_scroll')).toBeUndefined();
    expect(previewClash(s0, 'sxx_slip_j2', 'sxx_ev_scroll').outcome).toBe('miss');
    const afterJiaBluff = clash(s0, 'sxx_slip_j2', 'sxx_ev_corpse');
    expect(afterJiaBluff.cutscene?.outcome).toBe('bluff');
    expect(previewClash(afterJiaBluff, 'sxx_slip_j2', 'sxx_ev_scroll').outcome).toBe('miss');

    let s2 = startSxx();
    s2 = clash(s2, 'sxx_slip_q2', 'sxx_ev_corpse'); // 反咬贾石，guard 60->30
    s2 = clash(s2, 'sxx_slip_j2', 'sxx_ev_corpse'); // 真击穿 R3 -> j2 v2
    expect(s2.cutscene?.outcome).toBe('hit');
    const j2v2 = s2.slips.find((x) => x.id === 'sxx_slip_j2')!;
    expect(j2v2.version).toBe(2);
    expect(j2v2.currentText).toContain('远遁关外');

    expect(findRule(s2, 'sxx_slip_j2', 'sxx_ev_scroll')?.id).toBe('sxx-jia-j2-scroll');
    s2 = clash(s2, 'sxx_slip_j2', 'sxx_ev_scroll'); // 同卡连锁反杀 R4 -> v3
    expect(s2.cutscene?.outcome).toBe('hit');
    expect(s2.cutscene?.ruleId).toBe('sxx-jia-j2-scroll');
    const j2v3 = s2.slips.find((x) => x.id === 'sxx_slip_j2')!;
    expect(j2v3.version).toBe(3);
    expect(j2v3.currentText).toContain('松云斋独门松烟新浆');

    // === 连锁 #3（跨人三角反杀）：sxx-zhang-q3-j1 -> sxx_slip_q3 (v1->v2) -> sxx-zhou-w3-q3 ===
    expect(findRule(s0, 'sxx_slip_w3', 'sxx_slip_q3')).toBeUndefined();
    expect(previewClash(s0, 'sxx_slip_w3', 'sxx_slip_q3').outcome).toBe('miss');
    let s3 = startSxx();
    s3 = clash(s3, 'sxx_slip_q3', 'sxx_slip_j1');
    expect(s3.cutscene?.outcome).toBe('hit');
    expect(findRule(s3, 'sxx_slip_w3', 'sxx_slip_q3')?.id).toBe('sxx-zhou-w3-q3');
    s3 = clash(s3, 'sxx_slip_w3', 'sxx_slip_q3');
    expect(s3.cutscene?.outcome).toBe('hit');
    expect(s3.cutscene?.ruleId).toBe('sxx-zhou-w3-q3');
    expect(s3.slips.find((x) => x.id === 'sxx_slip_w3')!.version).toBe(2);
  });

  it('新 5 阶路线 B 假改口（周文宪 2 + 贾石 1）：触发 bluff 与 bluff_hold，单局连踩全部 3 处假改口仍余 ≥3 烛拿 4/4 并可达 9/9 甲上', () => {
    const bluffRules = SHENXIAOXIA_CASE.contradictions.filter((r) => Boolean(r.bluff));
    expect(bluffRules.map((r) => `${r.speakerNpcId}:${r.id}`)).toEqual([
      'sxx_zhouwenxian:sxx-zhou-roster',
      'sxx_zhouwenxian:sxx-zhou-w2-q4',
      'sxx_jiashi:sxx-jia-corpse',
    ]);
    // 预留后续 3.1 Flash TTS 1 音 2 用对齐检查
    for (const r of bluffRules) {
      expect(extractSpokenText(r.bluff!.newText).slice(0, 220)).toBe(
        extractSpokenText(r.bluff!.fallbackDialogue).slice(0, 220)
      );
    }

    // 1) 开局直攻周文宪 -> bluff，原地重复触发 bluff_hold 防刷分
    let checkHold = startSxx();
    expect(previewClash(checkHold, 'sxx_slip_w1', 'sxx_ev_roster').outcome).toBe('bluff');
    checkHold = clash(checkHold, 'sxx_slip_w1', 'sxx_ev_roster');
    expect(checkHold.cutscene?.outcome).toBe('bluff');
    expect(checkHold.cutscene?.bluffHint).toBeUndefined();
    expect(checkHold.cutscene?.newFacts).toHaveLength(0);
    expect(checkHold.npcs.find((n) => n.id === 'sxx_jiashi')!.secretUnlocked).toBe(false);
    expect(previewClash(checkHold, 'sxx_slip_w1', 'sxx_ev_roster').outcome).toBe('bluff_hold');
    checkHold = clash(checkHold, 'sxx_slip_w1', 'sxx_ev_roster');
    expect(checkHold.cutscene?.outcome).toBe('bluff_hold');
    expect(checkHold.npcs.find((n) => n.id === 'sxx_zhouwenxian')!.crack).toBe(35);

    // 2) 单局连踩全部 3 处假改口 -> 0 烛免费击穿 -> 4/4 真相余 5 烛（>=3），继清全 9/9 仍余 1 烛
    let s = startSxx();
    s = clash(s, 'sxx_slip_j2', 'sxx_ev_corpse'); // bluff #1 (贾石 guard 60->50, crack 15->30)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'sxx_slip_w1', 'sxx_ev_roster'); // bluff #2 (周文宪 guard 60->50, crack 20->35)
    expect(s.cutscene?.outcome).toBe('bluff');
    s = clash(s, 'sxx_slip_w2', 'sxx_slip_q4'); // bluff #3 (周文宪 guard 50->40<=45, crack 35->50>=45，破门槛)
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.bluffedRuleIds).toEqual(['sxx-jia-corpse', 'sxx-zhou-roster', 'sxx-zhou-w2-q4']);
    expect(s.candles).toBe(7);

    // 0 烛免费击穿周文宪 w2 -> 反咬砸穿贾石口风 50->20 解锁乌木画筒暗管密档
    const ruleW2 = SHENXIAOXIA_CASE.contradictions.find((r) => r.id === 'sxx-zhou-w2-q4')!;
    expect(isBluffBlocked(ruleW2, s.npcs.find((n) => n.id === 'sxx_zhouwenxian')!, 5)).toBe(false);
    s = clash(s, 'sxx_slip_w2', 'sxx_slip_q4');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.npcs.find((n) => n.id === 'sxx_jiashi')!.secretUnlocked).toBe(true);
    expect(factStatus(s, 'sxx_f4')).toBe('open'); // 密档不白送 sxx_f4

    // 0 烛免费击穿周文宪 w1 & 贾石 j2
    s = clash(s, 'sxx_slip_w1', 'sxx_ev_roster');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    s = clash(s, 'sxx_slip_j2', 'sxx_ev_corpse');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(factStatus(s, 'sxx_f3')).toBe('proven');

    // 审贾石密档 & 张千 q2 -> 4/4 真相齐备，余 5 烛（>=3）
    s = clash(s, 'sxx_slip_j3', 'sxx_slip_j4_secret');
    expect(factStatus(s, 'sxx_f4')).toBe('proven');
    s = clash(s, 'sxx_slip_q2', 'sxx_ev_corpse');
    expect(factStatus(s, 'sxx_f2')).toBe('proven');
    expect(s.candles).toBe(5);

    // 继清余下 4 条规则（含全部 3 处同卡连锁反杀）至 9/9 全勘破，仍余 1 烛！
    s = clash(s, 'sxx_slip_w1', 'sxx_ev_scroll');
    s = clash(s, 'sxx_slip_j2', 'sxx_ev_scroll');
    s = clash(s, 'sxx_slip_q3', 'sxx_slip_j1');
    s = clash(s, 'sxx_slip_w3', 'sxx_slip_q3');
    expect(s.candles).toBe(1);
    expect(s.usedRuleIds).toHaveLength(9);

    const fullTruth = resolveVerdict(s, {
      sxx_f1: 'sxx_f1_truth',
      sxx_f2: 'sxx_f2_truth',
      sxx_f3: 'sxx_f3_truth',
      sxx_f4: 'sxx_f4_truth',
    });
    expect(fullTruth.ending?.id).toBe('truth');
    expect(fullTruth.ending?.rulesCleared).toBe(9);
    expect(fullTruth.ending?.grade).toBe('甲上 · 纤毫毕现');
    const share = buildShareText(fullTruth);
    expect(share).toContain('《沈小霞相会出师表》');
    expect(share).toContain('🔎 疑窦勘破：9/9（100%）');
  });

  it('三人防线独立铁律：跳过张千、周文宪或贾石任意一人，均无法拿齐 4/4 真相', () => {
    // 场景 A：跳过张千 -> sxx_f2 永远无法查实
    let skipZhang = startSxx();
    skipZhang = clash(skipZhang, 'sxx_slip_w1', 'sxx_ev_roster'); // bluff
    skipZhang = clash(skipZhang, 'sxx_slip_w2', 'sxx_slip_q4'); // bluff -> 破周文宪门槛
    skipZhang = clash(skipZhang, 'sxx_slip_w2', 'sxx_slip_q4'); // hit -> 解锁贾石密档
    skipZhang = clash(skipZhang, 'sxx_slip_w1', 'sxx_ev_roster'); // hit -> 周文宪招供
    skipZhang = clash(skipZhang, 'sxx_slip_w1', 'sxx_ev_scroll'); // 同卡连锁 hit
    skipZhang = clash(skipZhang, 'sxx_slip_j2', 'sxx_ev_corpse'); // hit
    skipZhang = clash(skipZhang, 'sxx_slip_j2', 'sxx_ev_scroll'); // 同卡连锁 hit
    skipZhang = clash(skipZhang, 'sxx_slip_j3', 'sxx_slip_j4_secret'); // 贾石招供
    expect(skipZhang.npcs.find((n) => n.id === 'sxx_zhouwenxian')!.confessed).toBe(true);
    expect(skipZhang.npcs.find((n) => n.id === 'sxx_jiashi')!.confessed).toBe(true);
    expect(skipZhang.npcs.find((n) => n.id === 'sxx_zhangqian')!.confessed).toBe(false);
    expect(factStatus(skipZhang, 'sxx_f2')).toBe('open');
    expect(skipZhang.unlockedVersionIds).not.toContain('sxx_f2_truth');

    // 场景 B：跳过周文宪 -> sxx_f1 永远无法查实
    let skipZhou = startSxx();
    skipZhou = clash(skipZhou, 'sxx_slip_q2', 'sxx_ev_corpse'); // 压松贾石口风并解锁密档
    skipZhou = clash(skipZhou, 'sxx_slip_q3', 'sxx_slip_j1'); // 张千招供
    skipZhou = clash(skipZhou, 'sxx_slip_j2', 'sxx_ev_corpse'); // 贾石直接 hit
    skipZhou = clash(skipZhou, 'sxx_slip_j2', 'sxx_ev_scroll'); // 同卡连锁 hit
    skipZhou = clash(skipZhou, 'sxx_slip_j3', 'sxx_slip_j4_secret'); // 贾石招供
    expect(skipZhou.npcs.find((n) => n.id === 'sxx_zhangqian')!.confessed).toBe(true);
    expect(skipZhou.npcs.find((n) => n.id === 'sxx_jiashi')!.confessed).toBe(true);
    expect(skipZhou.npcs.find((n) => n.id === 'sxx_zhouwenxian')!.confessed).toBe(false);
    expect(factStatus(skipZhou, 'sxx_f1')).toBe('open');
    expect(skipZhou.unlockedVersionIds).not.toContain('sxx_f1_truth');

    // 场景 C：跳过贾石 -> sxx_f3 与 sxx_f4 均无法查实
    let skipJia = startSxx();
    skipJia = clash(skipJia, 'sxx_slip_q2', 'sxx_ev_corpse'); // 解锁贾石密档但不审贾石
    skipJia = clash(skipJia, 'sxx_slip_q3', 'sxx_slip_j1'); // 张千招供并压松周文宪口风
    skipJia = clash(skipJia, 'sxx_slip_w1', 'sxx_ev_roster'); // 周文宪直接 hit
    skipJia = clash(skipJia, 'sxx_slip_w1', 'sxx_ev_scroll'); // 同卡连锁 hit
    skipJia = clash(skipJia, 'sxx_slip_w2', 'sxx_slip_q4'); // 周文宪招供
    expect(skipJia.npcs.find((n) => n.id === 'sxx_zhangqian')!.confessed).toBe(true);
    expect(skipJia.npcs.find((n) => n.id === 'sxx_zhouwenxian')!.confessed).toBe(true);
    expect(skipJia.npcs.find((n) => n.id === 'sxx_jiashi')!.secretUnlocked).toBe(true);
    expect(skipJia.npcs.find((n) => n.id === 'sxx_jiashi')!.confessed).toBe(false);
    expect(skipJia.unlockedVersionIds).not.toContain('sxx_f3_truth');
    expect(skipJia.unlockedVersionIds).not.toContain('sxx_f4_truth');
  });

  it('五种结局（truth / scapegoat / curved / sealed / partial）100% 真实对局可达，0 查证全官方判 sealed', () => {
    const zeroOfficial = resolveVerdict(startSxx(), {
      sxx_f1: 'sxx_f1_official',
      sxx_f2: 'sxx_f2_official',
      sxx_f3: 'sxx_f3_official',
      sxx_f4: 'sxx_f4_official',
    });
    expect(zeroOfficial.ending?.id).toBe('sealed');

    let s = startSxx();
    s = clash(s, 'sxx_slip_q2', 'sxx_ev_corpse'); // sxx_f2_truth + 解锁贾石密档
    s = clash(s, 'sxx_slip_q3', 'sxx_slip_j1'); // 压低周文宪口风
    s = clash(s, 'sxx_slip_w1', 'sxx_ev_roster'); // sxx_f1_truth
    s = clash(s, 'sxx_slip_w1', 'sxx_ev_scroll'); // 同卡连锁 -> sxx_f1_scapegoat
    s = clash(s, 'sxx_slip_j2', 'sxx_ev_corpse'); // sxx_f3_truth
    s = clash(s, 'sxx_slip_j3', 'sxx_slip_j4_secret'); // sxx_f4_truth

    expect(
      resolveVerdict(s, {
        sxx_f1: 'sxx_f1_truth',
        sxx_f2: 'sxx_f2_truth',
        sxx_f3: 'sxx_f3_truth',
        sxx_f4: 'sxx_f4_truth',
      }).ending?.id
    ).toBe('truth');

    expect(s.unlockedVersionIds).toContain('sxx_f1_scapegoat');
    expect(
      resolveVerdict(s, {
        sxx_f1: 'sxx_f1_scapegoat',
        sxx_f2: 'sxx_f2_truth',
        sxx_f3: 'sxx_f3_truth',
        sxx_f4: 'doubt',
      }).ending?.id
    ).toBe('scapegoat');

    expect(
      resolveVerdict(s, {
        sxx_f1: 'sxx_f1_official',
        sxx_f2: 'sxx_f2_official',
        sxx_f3: 'sxx_f3_official',
        sxx_f4: 'sxx_f4_official',
      }).ending?.id
    ).toBe('curved');

    expect(
      resolveVerdict(s, {
        sxx_f1: 'sxx_f1_truth',
        sxx_f2: 'sxx_f2_truth',
        sxx_f3: 'doubt',
        sxx_f4: 'doubt',
      }).ending?.id
    ).toBe('partial');
  });

  it('32 张 sxx_ 美术图、专属 BGM 与满编 50/50 3.1 Flash TTS 物理 MP3 齐备（每条 > 5KB、零假路径）', async () => {
    const fsModuleName = 'node:fs';
    const fsMod = (await import(/* @vite-ignore */ fsModuleName)) as {
      existsSync: (p: URL) => boolean;
      statSync: (p: URL) => { size: number };
    };
    const artKeys = new Set<string>([
      SHENXIAOXIA_CASE.backdropKey || 'sxx_cover',
      ...SHENXIAOXIA_CASE.openingShots.map((x) => x.artKey),
      ...SHENXIAOXIA_CASE.timeSlots.map((x) => x.artKey),
      ...SHENXIAOXIA_CASE.evidences.map((x) => x.artKey),
      ...(SHENXIAOXIA_CASE.relatedFigures || []).map((x) => x.portraitKey),
      ...Object.values(SHENXIAOXIA_CASE.endings).map((x) => x.artKey),
      ...SHENXIAOXIA_CASE.npcs.flatMap((n) => ['calm', 'guarded', 'sweating', 'broken'].map((m) => `${n.portraitKey}_${m}`)),
    ]);
    expect(artKeys.size).toBe(32);
    for (const key of artKeys) {
      expect(key).toMatch(/^sxx_/);
      const fileUrl = new URL(`../public/art/${key}.jpg`, import.meta.url);
      expect(fsMod.existsSync(fileUrl), `missing art file: ${key}.jpg`).toBe(true);
      expect(fsMod.statSync(fileUrl).size, `art file too small: ${key}.jpg`).toBeGreaterThan(8000);
    }

    const bgmUrl = new URL('../public/audio/bgm/bgm_shenxiaoxia.mp3', import.meta.url);
    expect(fsMod.existsSync(bgmUrl), 'missing bgm_shenxiaoxia.mp3').toBe(true);
    expect(fsMod.statSync(bgmUrl).size).toBeGreaterThan(100_000);

    // 满编 50/50 条 3.1 Flash TTS 语音须与物理 MP3 一一对应（每条 > 5KB），杜绝假路径
    for (const s of SHENXIAOXIA_CASE.slips.filter((x) => !x.locked)) {
      const url = voiceEngine.resolveStaticUrl({ npcId: s.npcId, text: s.originalText });
      expect(url, `missing shenxiaoxia slip voice: ${s.id}`).toMatch(/^\/audio\/voice\/sxx_.*\.mp3$/);
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `missing shenxiaoxia mp3: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `shenxiaoxia mp3 too small: ${url}`).toBeGreaterThan(5000);
    }
    const openingUrl = voiceEngine.resolveStaticUrl({
      npcId: 'narrator',
      text: 'x',
      cutsceneKey: `${SHENXIAOXIA_CASE.id}:opening:0`,
    });
    expect(openingUrl).toBe('/audio/voice/sxx_nar_open_0.mp3');
    const endingUrl = voiceEngine.resolveStaticUrl({
      npcId: 'narrator',
      text: 'x',
      cutsceneKey: `${SHENXIAOXIA_CASE.id}:ending:truth`,
    });
    expect(endingUrl).toBe('/audio/voice/sxx_nar_end_truth.mp3');
    const sxxMappedUrls = new Set(
      [...Object.values(STATIC_VOICE_MAP), ...Object.values(STATIC_CUTSCENE_VOICE_MAP)].filter(
        (u) => u.includes('/sxx_') || u.includes('shenxiaoxia')
      )
    );
    expect(sxxMappedUrls.size).toBeGreaterThanOrEqual(50);
    for (const url of sxxMappedUrls) {
      const mp3Url = new URL(`../public${url}`, import.meta.url);
      expect(fsMod.existsSync(mp3Url), `phantom sxx voice url: ${url}`).toBe(true);
      expect(fsMod.statSync(mp3Url).size, `sxx voice file too small: ${url}`).toBeGreaterThan(5000);
    }
  });

  it('四大门类一二阶配额 ≤2、稗官公案按阶梯与朝代纪年排序校验，以及新 5 阶 TTS 优先队列校验', () => {
    for (const cat of CASE_CATEGORIES) {
      const list = CATALOG_BY_CATEGORY[cat.id];
      expect(list.filter((c) => c.difficultyTier === 1).length).toBeLessThanOrEqual(MAX_TIER1_PER_CATEGORY);
      expect(list.filter((c) => c.difficultyTier === 2).length).toBeLessThanOrEqual(MAX_TIER2_PER_CATEGORY);
    }

    const baiguan = CATALOG_BY_CATEGORY.baiguan;
    const idxWupenji = baiguan.findIndex((c) => c.id === 'wupenji');
    const idxShenxiaoxia = baiguan.findIndex((c) => c.id === 'shenxiaoxia');
    expect(idxShenxiaoxia).toBeGreaterThan(idxWupenji); // 新 5 阶排在 4 阶乌盆记之后
    expect(ALL_CASE_CATALOG.some((c) => c.id === 'shenxiaoxia')).toBe(true);

    // TTS 锁定模型与 50 条定编作业（3 证人声线互异且区别于 Algenib 旁白）
    expect(LOCKED_MODEL).toBe('gemini-3.1-flash-tts-preview');
    const sxxVoices = SHENXIAOXIA_CASE.npcs.map((n) => ROLE_ACTING[n.id]?.voice);
    expect(new Set(sxxVoices).size).toBe(3);
    for (const v of sxxVoices) {
      expect(v).toBeTruthy();
      expect(v).not.toBe(ROLE_ACTING.narrator.voice);
    }
    const sxxJobs = buildJobsForCase(SHENXIAOXIA_CASE, STATIC_VOICE_MAP, STATIC_CUTSCENE_VOICE_MAP);
    expect(sxxJobs).toHaveLength(50);

    // TTS 优先队列：shenxiaoxia 自动排入新 5 阶队列（位于全部 4 阶卷宗之后）
    const ordered = orderCasesForTtsQueue(Object.values(PLAYABLE_CASES));
    const lastTier4Idx = ordered.reduce((acc, c, idx) => ((c.difficultyTier ?? 1) === 4 ? idx : acc), -1);
    const idxSxxQueue = ordered.findIndex((c) => c.id === 'shenxiaoxia');
    expect(idxSxxQueue).toBeGreaterThan(lastTier4Idx);
  });
});
