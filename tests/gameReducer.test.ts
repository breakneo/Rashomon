import { describe, it, expect } from 'vitest';
import { ZHUYING_CASE } from '../src/cases/zhuying';
import {
  applyClashResolution,
  buildLocalProposal,
  buildShareMatrix,
  createInitialGameState,
  resolveVerdict,
} from '../src/engine/gameReducer';

import type { GameState } from '../src/engine/types';

describe('《烛影斧声》完整对局状态流转', () => {
  it('默认从游戏首页启幕，且包含 4 部完整历史典籍考据记录', () => {
    const initial = createInitialGameState(ZHUYING_CASE);
    expect(initial.phase).toBe('home');
    expect(ZHUYING_CASE.historicalRecords.length).toBe(4);
    expect(ZHUYING_CASE.bgmTheme).toBe('snow-palace');
  });

  it('用雪地玉斧印痕对质贾琰亥时二刻证词：触发改口、反咬王继恩并解锁王继恩密档', () => {
    let state: GameState = createInitialGameState(ZHUYING_CASE);
    state = { ...state, phase: 'playing' };

    const prop = buildLocalProposal(state, 'j3', 'ev-axe', '松烟墨从何而来？');
    const next = applyClashResolution(state, 'j3', 'ev-axe', prop, '松烟墨从何而来？');

    const jia = next.npcs.find((n) => n.id === 'jia')!;
    const wang = next.npcs.find((n) => n.id === 'wang')!;
    const j3Slip = next.slips.find((s) => s.id === 'j3')!;
    const w4Slip = next.slips.find((s) => s.id === 'w4')!;

    expect(jia.reviseCount).toBe(1);
    expect(jia.crack).toBeGreaterThan(50);
    expect(jia.mood).toBe('sweating');
    expect(j3Slip.version).toBe(2);
    expect(j3Slip.currentText).not.toBe(j3Slip.originalText);

    // 反咬将王继恩防备从 62 压低至 34 (<=40)，规则层自动解锁王继恩私密格 w4
    expect(wang.guard).toBe(34);
    expect(wang.secretUnlocked).toBe(true);
    expect(w4Slip.locked).toBe(false);
  });

  it('连续击穿核心矛盾后选择直笔存信，应达成【直笔存信】结局并生成全中文战绩卡', () => {
    let state: GameState = { ...createInitialGameState(ZHUYING_CASE), phase: 'playing' };

    const step1 = buildLocalProposal(state, 'j3', 'ev-axe');
    state = applyClashResolution(state, 'j3', 'ev-axe', step1);

    const step2 = buildLocalProposal(state, 's4', 'ev-gate');
    state = applyClashResolution(state, 's4', 'ev-gate', step2);

    const ended = resolveVerdict(state, 'record-truth');
    expect(ended.phase).toBe('ended');
    expect(ended.ending?.id).toBe('truth');
    expect(ended.ending?.accuracy).toBeGreaterThanOrEqual(92);

    const share = buildShareMatrix(ended);
    expect(share).toContain('《罗生门》');
    expect(share).toContain('烛影斧声');
    expect(share).toContain('直笔存信');
  });

  it('采信王府口径落印应触发【罗生门·曲笔定本】专属结局', () => {
    let state: GameState = { ...createInitialGameState(ZHUYING_CASE), phase: 'playing' };
    const step1 = buildLocalProposal(state, 'j3', 'ev-axe');
    state = applyClashResolution(state, 'j3', 'ev-axe', step1);

    const ended = resolveVerdict(state, 'record-official');
    expect(ended.ending?.id).toBe('rashomon_power');
    expect(ended.ending?.stamp).toContain('曲笔');
  });
});
