import { describe, it, expect } from 'vitest';
import {
  FENGBOTING_CASE,
  GANLU_CASE,
  HONGWAN_CASE,
  SHAQIU_CASE,
  SHIWUGUAN_CASE,
  XUANWUMEN_CASE,
  ZHUYING_CASE,
} from '../src/cases';
import {
  applyClash,
  buildLocalProposal,
  createInitialGameState,
  factStatus,
  isBluffBlocked,
  previewClash,
  resolveVerdict,
} from '../src/engine/gameReducer';
import type { GameState } from '../src/engine/types';
import { extractSpokenText } from '../src/audio/voiceEngine';
import { STATIC_CUTSCENE_VOICE_MAP, STATIC_VOICE_MAP } from '../src/audio/staticVoiceMap';

const start7 = (): GameState => ({ ...createInitialGameState(FENGBOTING_CASE), phase: 'playing' });
const start7Tier2 = (): GameState => ({
  ...createInitialGameState({ ...FENGBOTING_CASE, difficultyTier: 2 }),
  phase: 'playing',
});
const clash = (s: GameState, a: string, b: string): GameState => applyClash(s, a, b, buildLocalProposal(s, a, b));

describe('路线 B：卷宗柒《风波亭狱案》假改口资产保留（一阶自动跳过、二阶及以上动态启用）与三人防线收紧验证', () => {
  it('一阶默认游玩跳过假改口直接 hit；二阶及以上模式硬刚万俟卨触发假口供，且原地重复旧证会被 bluff_hold 挡住防刷分', () => {
    // 方案 B 新 1 阶：保留 bluff 数据但引擎自动跳过，找对即破
    const sTier1 = start7();
    expect(previewClash(sTier1, 'c7_slip_m3', 'c7_ev_torture').outcome).toBe('hit');
    const afterTier1 = clash(sTier1, 'c7_slip_m3', 'c7_ev_torture');
    expect(afterTier1.cutscene?.outcome).toBe('hit');
    expect(afterTier1.usedRuleIds).toContain('c7-moqi-torture');
    expect(afterTier1.npcs.find((n) => n.id === 'zhou')!.secretUnlocked).toBe(true);

    // 二阶及以上动态开启 bluff 门控：完整复用保留的 bluff 数据资产
    let s = start7Tier2();
    expect(previewClash(s, 'c7_slip_m3', 'c7_ev_torture').outcome).toBe('bluff');
    s = clash(s, 'c7_slip_m3', 'c7_ev_torture');

    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.cutscene?.headline).toBe('万俟卨改口辩解');
    expect(s.cutscene?.bluffHint).toBeUndefined(); // 不直白剧透攻略或数值门槛
    expect(s.cutscene?.newFacts).toHaveLength(0);
    expect(s.bluffedRuleIds).toContain('c7-moqi-torture');
    expect(s.usedRuleIds).not.toContain('c7-moqi-torture');
    expect(factStatus(s, 'c7_f3')).toBe('open');
    expect(s.npcs.find((n) => n.id === 'zhou')!.secretUnlocked).toBe(false);

    const moqiAfter1 = s.npcs.find((n) => n.id === 'moqi')!;
    expect(moqiAfter1.guard).toBe(50);
    expect(moqiAfter1.crack).toBe(30);
    const slipM3 = s.slips.find((x) => x.id === 'c7_slip_m3')!;
    expect(slipM3.version).toBe(2);
    expect(slipM3.bluffed).toBe(true);
    expect(s.candles).toBe(9);

    // 原地再点同一对牌 -> bluff_hold，不重复涨破绽
    expect(previewClash(s, 'c7_slip_m3', 'c7_ev_torture').outcome).toBe('bluff_hold');
    s = clash(s, 'c7_slip_m3', 'c7_ev_torture');
    expect(s.cutscene?.outcome).toBe('bluff_hold');
    expect(s.npcs.find((n) => n.id === 'moqi')!.crack).toBe(30);
    expect(s.npcs.find((n) => n.id === 'moqi')!.guard).toBe(50);
  });

  it('二阶及以上模式下单局内可 100% 触发全部 3 条假改口（周三畏 1 + 万俟卨 2），之后仍可回头免费击穿并余烛 5 支拿下 4/4 甲上真结局', () => {
    let s = start7Tier2();
    // 1. 假改口 #1：周三畏 z3 × 狱籍残卷
    s = clash(s, 'c7_slip_z3', 'c7_ev_torture');
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.cutscene?.headline).toBe('周三畏改口辩解');
    expect(s.slips.find((x) => x.id === 'c7_slip_z3')?.bluffed).toBe(true);

    // 2. 假改口 #2：万俟卨 m3 × 狱籍残卷（guard 60->50, crack 15->30）
    s = clash(s, 'c7_slip_m3', 'c7_ev_torture');
    expect(s.cutscene?.outcome).toBe('bluff');

    // 3. 假改口 #3：万俟卨 m4 × 东厢小纸（guard 50->40 <=45, crack 30->45 >=40，硬逼破门槛！）
    s = clash(s, 'c7_slip_m4', 'c7_ev_slip');
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.bluffedRuleIds).toEqual(['c7-zhou-z3-torture', 'c7-moqi-torture', 'c7-moqi-slip']);
    expect(s.candles).toBe(7);

    // 4. 回头免费击穿万俟卨 m3 -> 不耗烛（仍 7 烛），反咬砸穿周三畏口风 50->20 交出密档
    const ruleM3 = FENGBOTING_CASE.contradictions.find((r) => r.id === 'c7-moqi-torture')!;
    expect(isBluffBlocked(ruleM3, s.npcs.find((n) => n.id === 'moqi')!, 2)).toBe(false);
    s = clash(s, 'c7_slip_m3', 'c7_ev_torture');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(s.npcs.find((n) => n.id === 'zhou')!.secretUnlocked).toBe(true);

    // 5. 回头免费击穿周三畏 z3 -> 不耗烛（仍 7 烛），二次翻面为 v3
    s = clash(s, 'c7_slip_z3', 'c7_ev_torture');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    const slipZ3 = s.slips.find((x) => x.id === 'c7_slip_z3')!;
    expect(slipZ3.version).toBe(3);
    expect(slipZ3.bluffed).toBe(false);

    // 6. 审周三畏 z2 × 密札抄本 -> 周三畏破防招供，解锁 f2 与 f4（6 烛）
    s = clash(s, 'c7_slip_z2', 'c7_slip_z4_secret');
    expect(s.npcs.find((n) => n.id === 'zhou')!.confessed).toBe(true);
    expect(factStatus(s, 'c7_f2')).toBe('proven');
    expect(factStatus(s, 'c7_f4')).toBe('proven');

    // 7. 审王俊 w1 × 首告状底稿 -> 解锁 f1（5 烛）
    s = clash(s, 'c7_slip_w1', 'c7_ev_draft');
    expect(factStatus(s, 'c7_f1')).toBe('proven');
    expect(s.candles).toBe(5);

    const end = resolveVerdict(s, {
      c7_f1: 'c7_f1_truth',
      c7_f2: 'c7_f2_truth',
      c7_f3: 'c7_f3_truth',
      c7_f4: 'c7_f4_truth',
    });
    expect(end.ending?.id).toBe('truth');
    expect(end.ending?.rulesCleared).toBe(4);
    expect(end.ending?.grade).toBe('甲中 · 实录得要');
  });

  it('严格收紧三人防线：跳过王俊、万俟卨或周三畏任意一人，均无法拿齐 4/4 真相', () => {
    // 场景 A：审遍王俊与万俟卨，但 0 次审问周三畏 -> c7_f4 永远无法查实
    let skipZhou = start7();
    skipZhou = clash(skipZhou, 'c7_slip_w1', 'c7_ev_draft'); // 审王俊
    skipZhou = clash(skipZhou, 'c7_slip_w4', 'c7_ev_slip'); // 审王俊（修复后的 w4）
    skipZhou = clash(skipZhou, 'c7_slip_w3', 'c7_ev_torture'); // 王俊招供
    skipZhou = clash(skipZhou, 'c7_slip_m3', 'c7_ev_torture'); // 审万俟卨（反咬出周三畏密档）
    skipZhou = clash(skipZhou, 'c7_slip_m2', 'c7_ev_torture'); // 审万俟卨
    skipZhou = clash(skipZhou, 'c7_slip_m4', 'c7_ev_slip'); // 万俟卨招供
    expect(skipZhou.npcs.find((n) => n.id === 'wangjun')!.confessed).toBe(true);
    expect(skipZhou.npcs.find((n) => n.id === 'moqi')!.confessed).toBe(true);
    expect(factStatus(skipZhou, 'c7_f4')).toBe('open'); // 没审周三畏就拿不到 f4

    // 场景 B：只审万俟卨与周三畏，0 次审问王俊 -> c7_f1 永远无法查实
    let skipWang = start7();
    skipWang = clash(skipWang, 'c7_slip_m3', 'c7_ev_torture'); // bluff
    skipWang = clash(skipWang, 'c7_slip_m4', 'c7_ev_slip'); // bluff -> 破门槛
    skipWang = clash(skipWang, 'c7_slip_m3', 'c7_ev_torture'); // hit -> 出周三畏密档
    skipWang = clash(skipWang, 'c7_slip_m2', 'c7_ev_torture'); // hit
    skipWang = clash(skipWang, 'c7_slip_z2', 'c7_slip_z4_secret'); // hit
    skipWang = clash(skipWang, 'c7_slip_z3', 'c7_ev_torture'); // hit -> 周三畏招供
    expect(factStatus(skipWang, 'c7_f1')).toBe('open'); // 没审王俊就拿不到 f1

    // 场景 C：只审王俊与周三畏，0 次审问万俟卨 -> 周三畏密档无法解锁，c7_f2 与 c7_f4 均无法查实
    let skipMoqi = start7();
    skipMoqi = clash(skipMoqi, 'c7_slip_w1', 'c7_ev_draft');
    skipMoqi = clash(skipMoqi, 'c7_slip_w4', 'c7_ev_slip');
    skipMoqi = clash(skipMoqi, 'c7_slip_w3', 'c7_ev_torture');
    skipMoqi = clash(skipMoqi, 'c7_slip_z3', 'c7_ev_torture'); // 周三畏口风未破，仅触发假口供
    expect(skipMoqi.npcs.find((n) => n.id === 'zhou')!.secretUnlocked).toBe(false);
    expect(factStatus(skipMoqi, 'c7_f2')).toBe('open');
    expect(factStatus(skipMoqi, 'c7_f4')).toBe('open');
  });

  it('卷宗柒 3 条假改口（万俟卨 2 + 周三畏 1）卡面与过场 1 音 2 用，且卷宗柒去重音频严格控制在 50 条', () => {
    const bluffRules = FENGBOTING_CASE.contradictions.filter((r) => Boolean(r.bluff));
    expect(bluffRules.map((r) => `${r.speakerNpcId}:${r.id}`)).toEqual([
      'moqi:c7-moqi-torture',
      'moqi:c7-moqi-slip',
      'zhou:c7-zhou-z3-torture',
    ]);

    for (const r of bluffRules) {
      const b = r.bluff!;
      const cardSpoken = extractSpokenText(b.newText).slice(0, 220);
      const cutSpoken = extractSpokenText(b.fallbackDialogue).slice(0, 220);
      expect(cardSpoken).toBe(cutSpoken);

      const cardUrl = STATIC_VOICE_MAP[`${r.speakerNpcId}:${cardSpoken}`];
      const cutUrl = STATIC_CUTSCENE_VOICE_MAP[`fengboting:bluff:${r.id}`];
      expect(cardUrl).toMatch(/^\/audio\/voice\/c7_bluff_.+\.mp3$/);
      expect(cutUrl).toBe(cardUrl);
    }

    const c7Urls = new Set(
      [...Object.values(STATIC_VOICE_MAP), ...Object.values(STATIC_CUTSCENE_VOICE_MAP)].filter((u) =>
        u.startsWith('/audio/voice/c7_')
      )
    );
    expect(c7Urls.size).toBe(50);
  });
});

const start6 = (): GameState => ({ ...createInitialGameState(GANLU_CASE), phase: 'playing' });

describe('路线 B：卷宗陆《甘露之变》假改口（仇士良 2 + 舒元舆 1）与三人防线收紧验证', () => {
  it('单局内可 100% 触发全部 3 条假改口（舒元舆 1 + 仇士良 2），之后回头免费击穿并余烛 6 支拿下 4/4 甲上真结局', () => {
    let s = start6();
    // 1. 假改口 #1：舒元舆 s1 × 蜜浆密约（guard 55->45, crack 15->30）
    s = clash(s, 'c6_slip_s1', 'c6_ev_dew');
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.cutscene?.headline).toBe('舒元舆改口辩解');
    expect(s.cutscene?.bluffHint).toBeUndefined();
    expect(s.cutscene?.newFacts).toHaveLength(0);

    // 2. 假改口 #2：仇士良 q3 × 劈裂帷角（guard 60->50, crack 20->35）
    s = clash(s, 'c6_slip_q3', 'c6_ev_armor');
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.cutscene?.headline).toBe('仇士良改口辩解');

    // 3. 假改口 #3：仇士良 q2 × 血渍供状（guard 50->40 <=45, crack 35->50 >=45，破门槛且交出密录！）
    s = clash(s, 'c6_slip_q2', 'c6_ev_confession');
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.bluffedRuleIds).toEqual(['c6-shu-dew', 'c6-qiu-armor', 'c6-qiu-confession']);
    expect(s.npcs.find((n) => n.id === 'qiu')!.secretUnlocked).toBe(true);
    expect(factStatus(s, 'c6_f2')).toBe('open'); // 被动交出密录不白送 f2
    expect(s.candles).toBe(7);

    // 4. 免费击穿仇士良 q3 -> 拿 f2，且反咬舒元舆口风 45->15
    s = clash(s, 'c6_slip_q3', 'c6_ev_armor');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(factStatus(s, 'c6_f2')).toBe('proven');

    // 5. 免费击穿仇士良 q2 -> 拿 f4
    s = clash(s, 'c6_slip_q2', 'c6_ev_confession');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(factStatus(s, 'c6_f4')).toBe('proven');

    // 6. 免费击穿舒元舆 s1 -> 拿 f3
    s = clash(s, 'c6_slip_s1', 'c6_ev_dew');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(7);
    expect(factStatus(s, 'c6_f3')).toBe('proven');

    // 7. 审韩约 h1 × 蜜浆密约 -> 拿 f1（余 6 烛）
    s = clash(s, 'c6_slip_h1', 'c6_ev_dew');
    expect(factStatus(s, 'c6_f1')).toBe('proven');
    expect(s.candles).toBe(6);

    const end = resolveVerdict(s, {
      c6_f1: 'c6_f1_truth',
      c6_f2: 'c6_f2_truth',
      c6_f3: 'c6_f3_truth',
      c6_f4: 'c6_f4_truth',
    });
    expect(end.ending?.id).toBe('truth');
    expect(end.ending?.rulesCleared).toBe(4);
    expect(end.ending?.grade).toBe('甲中 · 实录得要');
  });

  it('严格收紧三人防线：跳过韩约、仇士良或舒元舆任意一人，均无法拿齐 4/4 真相', () => {
    // 跳过韩约 -> c6_f1 永远无法查实
    let skipHan = start6();
    skipHan = clash(skipHan, 'c6_slip_s1', 'c6_ev_dew'); // bluff (guard 45)
    skipHan = clash(skipHan, 'c6_slip_s1', 'c6_ev_dew'); // hit -> 反咬仇士良出密录
    skipHan = clash(skipHan, 'c6_slip_q3', 'c6_ev_armor'); // hit -> f2
    skipHan = clash(skipHan, 'c6_slip_q2', 'c6_ev_confession'); // hit -> f4
    skipHan = clash(skipHan, 'c6_slip_s3', 'c6_slip_q4_secret'); // hit -> 舒元舆招供
    expect(factStatus(skipHan, 'c6_f1')).toBe('open');

    // 跳过舒元舆 -> c6_f3 永远无法查实
    let skipShu = start6();
    skipShu = clash(skipShu, 'c6_slip_h1', 'c6_ev_dew');
    skipShu = clash(skipShu, 'c6_slip_h2', 'c6_ev_armor'); // 反咬仇士良出密录
    skipShu = clash(skipShu, 'c6_slip_h4', 'c6_ev_dew'); // 韩约招供
    skipShu = clash(skipShu, 'c6_slip_q3', 'c6_ev_armor');
    skipShu = clash(skipShu, 'c6_slip_q2', 'c6_ev_confession');
    skipShu = clash(skipShu, 'c6_slip_q1', 'c6_slip_q4_secret'); // 仇士良招供
    expect(skipShu.npcs.find((n) => n.id === 'han')!.confessed).toBe(true);
    expect(skipShu.npcs.find((n) => n.id === 'qiu')!.confessed).toBe(true);
    expect(factStatus(skipShu, 'c6_f3')).not.toBe('proven'); // 仅有替罪羊说法(claims)，绝无真相
    expect(skipShu.unlockedVersionIds).not.toContain('c6_f3_truth');

    // 跳过仇士良 -> c6_f2 与 c6_f4 均无法查实
    let skipQiu = start6();
    skipQiu = clash(skipQiu, 'c6_slip_h1', 'c6_ev_dew');
    skipQiu = clash(skipQiu, 'c6_slip_h2', 'c6_ev_armor'); // 逼出仇士良密录
    skipQiu = clash(skipQiu, 'c6_slip_s1', 'c6_ev_dew');
    skipQiu = clash(skipQiu, 'c6_slip_s2', 'c6_slip_h1');
    skipQiu = clash(skipQiu, 'c6_slip_s3', 'c6_slip_q4_secret'); // 舒元舆招供
    expect(skipQiu.npcs.find((n) => n.id === 'shu')!.confessed).toBe(true);
    expect(factStatus(skipQiu, 'c6_f2')).toBe('open');
    expect(factStatus(skipQiu, 'c6_f4')).toBe('open');
  });

  it('卷宗陆 3 条假改口（仇士良 2 + 舒元舆 1）卡面与过场 1 音 2 用，且卷宗陆去重音频严格控制在 50 条', () => {
    const bluffRules = GANLU_CASE.contradictions.filter((r) => Boolean(r.bluff));
    expect(bluffRules.map((r) => `${r.speakerNpcId}:${r.id}`)).toEqual([
      'qiu:c6-qiu-armor',
      'shu:c6-shu-dew',
      'qiu:c6-qiu-confession',
    ]);

    for (const r of bluffRules) {
      const b = r.bluff!;
      const cardSpoken = extractSpokenText(b.newText).slice(0, 220);
      const cutSpoken = extractSpokenText(b.fallbackDialogue).slice(0, 220);
      expect(cardSpoken).toBe(cutSpoken);

      const cardUrl = STATIC_VOICE_MAP[`${r.speakerNpcId}:${cardSpoken}`];
      const cutUrl = STATIC_CUTSCENE_VOICE_MAP[`ganlu-zhibian:bluff:${r.id}`];
      expect(cardUrl).toMatch(/^\/audio\/voice\/c6_bluff_.+\.mp3$/);
      expect(cutUrl).toBe(cardUrl);
    }

    const c6Urls = new Set(
      [...Object.values(STATIC_VOICE_MAP), ...Object.values(STATIC_CUTSCENE_VOICE_MAP)].filter((u) =>
        u.startsWith('/audio/voice/c6_')
      )
    );
    expect(c6Urls.size).toBe(50);
  });
});

describe('全七卷宗黄金标准综合校验（路线 B 20 条假改口 + 一卷一天气 + 零查证封存 + 替罪羊可达 + 无孤岛密档）', () => {
  const ALL_CASES = [
    ZHUYING_CASE,
    SHIWUGUAN_CASE,
    HONGWAN_CASE,
    SHAQIU_CASE,
    XUANWUMEN_CASE,
    GANLU_CASE,
    FENGBOTING_CASE,
  ];

  it('七卷宗均配置专属天气主题、0 查证全官方均判 sealed、且每卷均有可达替罪羊与已启用密档', () => {
    expect(ALL_CASES.map((c) => c.weatherTheme)).toEqual([
      'snow',
      'rain',
      'autumn-rain',
      'heat-dust',
      'dawn-mist',
      'blizzard',
      'sleet',
    ]);

    let totalBluffs = 0;
    for (const c of ALL_CASES) {
      const bluffs = c.contradictions.filter((r) => Boolean(r.bluff));
      expect(bluffs.length).toBe(c.id === 'zhuying-fusheng' ? 2 : 3);
      totalBluffs += bluffs.length;

      // 密档不得白送真相，且必须在某条矛盾规则中被使用
      for (const npc of c.npcs) {
        expect(npc.secretUnlockFacts ?? []).toEqual([]);
      }
      const secretSlips = c.slips.filter((s) => s.locked);
      expect(secretSlips.length).toBe(1);
      const secretUsed = c.contradictions.some((r) => r.pair.includes(secretSlips[0].id));
      expect(secretUsed, `${c.id} secret slip is orphan`).toBe(true);

      // 替罪羊结局必须有规则实际解锁对应 versionId
      const scapeVersions = c.facts.flatMap((f) => f.versions.filter((v) => v.scapegoat).map((v) => v.id));
      const unlockedByRules = new Set(c.contradictions.flatMap((r) => r.unlockFacts));
      expect(
        scapeVersions.some((id) => unlockedByRules.has(id)),
        `${c.id} scapegoat unreachable`
      ).toBe(true);

      // 0 查证全选官方口径不得误判为 curved（应判 sealed）
      const s0: GameState = { ...createInitialGameState(c), phase: 'playing' };
      const allOfficial: Record<string, string> = {};
      for (const f of c.facts) {
        allOfficial[f.id] = f.versions.find((v) => v.isOfficial)!.id;
      }
      const res0 = resolveVerdict(s0, allOfficial);
      expect(res0.ending?.id, `${c.id} 0-truth all-official must be sealed`).toBe('sealed');
    }
    expect(totalBluffs).toBe(20);
  });

  it('卷宗壹~伍全部 14 条路线 B 假改口数据资产完整且 1 音 2 用：一阶默认直接 hit，二阶及以上开局触发 bluff', () => {
    const cases1to5 = [ZHUYING_CASE, SHIWUGUAN_CASE, HONGWAN_CASE, SHAQIU_CASE, XUANWUMEN_CASE];
    for (const c of cases1to5) {
      const bluffRules = c.contradictions.filter((r) => Boolean(r.bluff));
      const expectedOnDefaultTier = (c.difficultyTier ?? 1) === 1 ? 'hit' : 'bluff';
      for (const rule of bluffRules) {
        // 默认阶位行为校验：一阶跳过 bluff 直接 hit，二阶及以上触发 bluff
        const s0: GameState = { ...createInitialGameState(c), phase: 'playing' };
        const s1 = clash(s0, rule.pair[0], rule.pair[1]);
        expect(s1.cutscene?.outcome, `${c.id}:${rule.id} on tier ${c.difficultyTier}`).toBe(expectedOnDefaultTier);
        expect(s1.cutscene?.bluffHint).toBeUndefined();

        // 保留数据资产校验：以二阶及以上运行时，所有 14 条 bluff 仍可在首轮触发
        const sTier2: GameState = {
          ...createInitialGameState({ ...c, difficultyTier: Math.max(2, c.difficultyTier ?? 1) as 2 | 3 | 4 | 5 }),
          phase: 'playing',
        };
        const sTier2Res = clash(sTier2, rule.pair[0], rule.pair[1]);
        expect(sTier2Res.cutscene?.outcome, `${c.id}:${rule.id} should bluff when allowBluff enabled`).toBe('bluff');

        const cardSpoken = extractSpokenText(rule.bluff!.newText).slice(0, 220);
        const cutSpoken = extractSpokenText(rule.bluff!.fallbackDialogue).slice(0, 220);
        expect(cardSpoken).toBe(cutSpoken);
        const cardUrl = STATIC_VOICE_MAP[`${rule.speakerNpcId}:${cardSpoken}`];
        const cutUrl = STATIC_CUTSCENE_VOICE_MAP[`${c.id}:bluff:${rule.id}`];
        expect(cardUrl).toMatch(/^\/audio\/voice\/c[1-5]_bluff_.+\.mp3$/);
        expect(cutUrl).toBe(cardUrl);
      }
    }
  });
});
