import { describe, it, expect } from 'vitest';
import { FENGBOTING_CASE } from '../src/cases';
import {
  applyClash,
  buildLocalProposal,
  createInitialGameState,
  factStatus,
  isBluffBlocked,
  previewClash,
} from '../src/engine/gameReducer';
import type { GameState } from '../src/engine/types';
import { extractSpokenText } from '../src/audio/voiceEngine';
import { STATIC_CUTSCENE_VOICE_MAP, STATIC_VOICE_MAP } from '../src/audio/staticVoiceMap';

const start7 = (): GameState => ({ ...createInitialGameState(FENGBOTING_CASE), phase: 'playing' });
const clash = (s: GameState, a: string, b: string): GameState => applyClash(s, a, b, buildLocalProposal(s, a, b));

describe('路线 B：卷宗柒《风波亭狱案》口风/破绽门控假改口原型', () => {
  it('开局直接硬刚万俟卨时触发假口供（bluff），不解锁真相、不反咬周三畏，且再次用同一旧证会被 bluff_hold 拦住防刷分', () => {
    let s = start7();
    const moqiBefore = s.npcs.find((n) => n.id === 'moqi')!;
    expect(moqiBefore.guard).toBe(60);
    expect(moqiBefore.crack).toBe(15);

    // 第 1 步：开局直接拿狱籍残卷硬刚万俟卨 -> 触发路线 B 假口供
    expect(previewClash(s, 'c7_slip_m3', 'c7_ev_torture').outcome).toBe('bluff');
    s = clash(s, 'c7_slip_m3', 'c7_ev_torture');

    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.cutscene?.headline).toBe('万俟卨改口辩解');
    expect(s.cutscene?.bluffHint).toBeUndefined(); // 不直白剧透攻略或数值门槛
    expect(s.cutscene?.newFacts).toHaveLength(0); // 无“查实”标签（微妙线索）
    expect(s.bluffedRuleIds).toContain('c7-moqi-torture');
    expect(s.usedRuleIds).not.toContain('c7-moqi-torture');
    expect(factStatus(s, 'c7_f3')).toBe('open'); // 未解锁真相
    expect(s.npcs.find((n) => n.id === 'zhou')!.secretUnlocked).toBe(false); // 未反咬周三畏

    const moqiAfter1 = s.npcs.find((n) => n.id === 'moqi')!;
    expect(moqiAfter1.guard).toBe(50);
    expect(moqiAfter1.crack).toBe(30);
    const slipM3 = s.slips.find((x) => x.id === 'c7_slip_m3')!;
    expect(slipM3.version).toBe(2);
    expect(slipM3.bluffed).toBe(true);
    expect(slipM3.history).toHaveLength(1);
    expect(s.candles).toBe(9);

    // 第 2 步：不压口风、不换新证，原地再点同一对牌 -> bluff_hold，不重复涨破绽
    expect(previewClash(s, 'c7_slip_m3', 'c7_ev_torture').outcome).toBe('bluff_hold');
    s = clash(s, 'c7_slip_m3', 'c7_ev_torture');
    expect(s.cutscene?.outcome).toBe('bluff_hold');
    expect(s.npcs.find((n) => n.id === 'moqi')!.crack).toBe(30);
    expect(s.npcs.find((n) => n.id === 'moqi')!.guard).toBe(50);
  });

  it('先吃假口供 → 借王俊反咬压低万俟卨口风至 ≤45 → 回头复审可免费击穿（乘胜追击不耗烛火）并二次翻面为 v3 真改口', () => {
    let s = start7();
    // 1. 硬刚吃假口供（10 -> 9 烛）
    s = clash(s, 'c7_slip_m3', 'c7_ev_torture');
    expect(s.cutscene?.outcome).toBe('bluff');
    expect(s.candles).toBe(9);

    // 2. 转审软柿子王俊反咬万俟卨（9 -> 8 烛），万俟卨口风 50 -> 20（<=45）
    s = clash(s, 'c7_slip_w1', 'c7_ev_draft');
    const moqiAfterAccuse = s.npcs.find((n) => n.id === 'moqi')!;
    expect(moqiAfterAccuse.guard).toBe(20);
    expect(s.candles).toBe(8);

    // 3. 回头复审 c7_slip_m3 × c7_ev_torture -> 击穿假口供，免耗烛火（保持 8 烛）
    expect(previewClash(s, 'c7_slip_m3', 'c7_ev_torture').outcome).toBe('hit');
    s = clash(s, 'c7_slip_m3', 'c7_ev_torture');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(8); // 乘胜追击不额外扣烛
    expect(s.usedRuleIds).toContain('c7-moqi-torture');
    expect(s.bluffedRuleIds).not.toContain('c7-moqi-torture');

    const slipM3 = s.slips.find((x) => x.id === 'c7_slip_m3')!;
    expect(slipM3.version).toBe(3); // 初始 -> 假口供 -> 真改口
    expect(slipM3.bluffed).toBe(false);
    expect(slipM3.history).toHaveLength(2);
    expect(factStatus(s, 'c7_f3')).toBe('proven');
    expect(s.npcs.find((n) => n.id === 'zhou')!.secretUnlocked).toBe(true);
  });

  it('不审王俊也能靠连续拿两件不同铁证硬逼万俟卨，累足破绽 ≥40 后强破门槛（无死局）', () => {
    let s = start7();
    // 1. 拿狱籍硬刚 m3 -> bluff (guard 50, crack 30)
    s = clash(s, 'c7_slip_m3', 'c7_ev_torture');
    expect(s.cutscene?.outcome).toBe('bluff');

    // 2. 拿狱籍硬刚 m2 -> 第二次 bluff (guard 40 <= 45 且 crack 45 >= 40，门槛彻底击穿！)
    s = clash(s, 'c7_slip_m2', 'c7_ev_torture');
    expect(s.cutscene?.outcome).toBe('bluff');
    const moqi = s.npcs.find((n) => n.id === 'moqi')!;
    expect(moqi.guard).toBe(40);
    expect(moqi.crack).toBe(45);

    // 3. 此时两条假口供均不再被门槛拦住，回头可直接免费击穿
    const ruleM3 = FENGBOTING_CASE.contradictions.find((r) => r.id === 'c7-moqi-torture')!;
    expect(isBluffBlocked(ruleM3, moqi)).toBe(false);
    const candlesBefore = s.candles;
    s = clash(s, 'c7_slip_m3', 'c7_ev_torture');
    expect(s.cutscene?.outcome).toBe('hit');
    expect(s.cutscene?.piercedBluff).toBe(true);
    expect(s.candles).toBe(candlesBefore);
    expect(factStatus(s, 'c7_f3')).toBe('proven');
  });

  it('卷宗柒全部 3 条路线 B 假口供卡面与过场共用 MP3、100% 命中静态语音表，且卷宗柒去重音频严格控制在 50 条', () => {
    const bluffRules = FENGBOTING_CASE.contradictions.filter((r) => Boolean(r.bluff));
    expect(bluffRules.map((r) => r.id)).toEqual(['c7-moqi-torture', 'c7-moqi-m2-torture', 'c7-moqi-slip']);

    for (const r of bluffRules) {
      const b = r.bluff!;
      const cardSpoken = extractSpokenText(b.newText).slice(0, 220);
      const cutSpoken = extractSpokenText(b.fallbackDialogue).slice(0, 220);
      expect(cardSpoken).toBe(cutSpoken);

      const cardUrl = STATIC_VOICE_MAP[`${r.speakerNpcId}:${cardSpoken}`];
      const cutUrl = STATIC_CUTSCENE_VOICE_MAP[`fengboting:bluff:${r.id}`];
      expect(cardUrl).toMatch(/^\/audio\/voice\/c7_bluff_.+\.mp3$/);
      expect(cutUrl).toBe(cardUrl); // 卡面与过场 1 音 2 用
    }

    // 校验卷宗柒去重后总音频严格控制在 50 条
    const c7Urls = new Set(
      [...Object.values(STATIC_VOICE_MAP), ...Object.values(STATIC_CUTSCENE_VOICE_MAP)].filter((u) =>
        u.startsWith('/audio/voice/c7_')
      )
    );
    expect(c7Urls.size).toBe(50);
  });
});
