import { describe, it, expect } from 'vitest';
import { FENGBOTING_CASE } from '../src/cases';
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
const clash = (s: GameState, a: string, b: string): GameState => applyClash(s, a, b, buildLocalProposal(s, a, b));

describe('路线 B：卷宗柒《风波亭狱案》假改口（万俟卨 2 + 周三畏 1）与三人防线收紧验证', () => {
  it('开局直接硬刚万俟卨触发假口供（微线索、无攻略剧透），且原地重复旧证会被 bluff_hold 挡住防刷分', () => {
    let s = start7();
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

  it('单局内可 100% 触发全部 3 条假改口（周三畏 1 + 万俟卨 2），之后仍可回头免费击穿并余烛 5 支拿下 4/4 甲上真结局', () => {
    let s = start7();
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
    expect(isBluffBlocked(ruleM3, s.npcs.find((n) => n.id === 'moqi')!)).toBe(false);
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
    expect(end.ending?.grade).toContain('甲上');
  });

  it('严格收紧三人防线：跳过王俊、万俟卨或周三畏任意一人，均无法拿齐 4/4 真相', () => {
    // 场景 A：审遍王俊与万俟卨，但 0 次审问周三畏 -> c7_f4 永远无法查实
    let skipZhou = start7();
    skipZhou = clash(skipZhou, 'c7_slip_w1', 'c7_ev_draft'); // 审王俊
    skipZhou = clash(skipZhou, 'c7_slip_w2', 'c7_ev_slip'); // 审王俊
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
    skipMoqi = clash(skipMoqi, 'c7_slip_w2', 'c7_ev_slip');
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
