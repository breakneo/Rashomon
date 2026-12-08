import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HONGWAN_CASE, ZHUYING_CASE } from '../src/cases';
import {
  applyClash,
  buildLocalProposal,
  createInitialGameState,
  resolveVerdict,
} from '../src/engine/gameReducer';
import {
  applyReverseTurn,
  createReverseState,
  evaluateReverseTurnLocal,
} from '../src/engine/reverseMode';
import type { GameState } from '../src/engine/types';
import {
  ACTIVE_SESSIONS_STORAGE_KEY,
  REVERSE_SESSION_STORAGE_KEY,
  buildReverseCheckpoint,
  buildSessionCheckpoint,
  clearActiveSession,
  clearReverseSession,
  getCheckpointProvenCount,
  hasMeaningfulProgress,
  loadActiveSession,
  loadAllCaseCheckpoints,
  loadReverseSession,
  removeCaseCheckpoint,
  restoreGameStateFromCheckpoint,
  restoreReverseStateFromCheckpoint,
  saveActiveSession,
  saveCaseCheckpoint,
  saveReverseSession,
  type StorageLike,
} from '../src/services/sessionCheckpointStore';
import { HomeCover } from '../src/ui/HomeCover';
import { getDailyChallenge } from '../src/services/dailyChallenge';

function createMemoryStorage(): StorageLike & { dump: () => Record<string, string> } {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    dump: () => Object.fromEntries(map.entries()),
  };
}

const clash = (s: GameState, a: string, b: string) =>
  applyClash(s, a, b, buildLocalProposal(s, a, b));

describe('对质中途进度自动持久化与断点续审（sessionCheckpointStore）', () => {
  it('连续消耗多根蜡烛（含命中改口、解锁隐秘证词、问偏、招供变化）后序列化与反序列化 100% 无损还原', () => {
    const storage = createMemoryStorage();
    let s: GameState = { ...createInitialGameState(ZHUYING_CASE), phase: 'playing' };
    expect(hasMeaningfulProgress(s)).toBe(false);

    // 连续 4 步推进：1) 命中反咬解锁王继恩密档 2) 问偏消耗 1 烛 3) 连环命中查实真相 4) 再命中逼至贾琰招供
    s = clash(s, 'j3', 'ev-axe'); // 改口 + 反咬王继恩口风骤降解锁密档 w4
    s = clash(s, 'j1', 's1'); // 问偏 -1 烛
    s = clash(s, 'w2', 'j3'); // 命中改口并解锁 b_truth
    s = clash(s, 'j3', 'ev-gate'); // 再命中解锁 a_truth 且贾琰破绽跨过招供线

    expect(s.candles).toBe(6);
    expect(s.turn).toBe(4);
    expect(s.npcs.find((n) => n.id === 'jia')!.confessed).toBe(true);
    expect(s.npcs.find((n) => n.id === 'wang')!.secretUnlocked).toBe(true);
    expect(hasMeaningfulProgress(s)).toBe(true);

    const cp = buildSessionCheckpoint(s, {
      isDailyRun: false,
      pausedAtHome: true,
      mobileTab: 'wang',
      hintSeen: true,
    });
    expect(cp).not.toBeNull();
    saveCaseCheckpoint(cp!, storage);

    // 模拟浏览器刷新重新加载
    const bucket = loadAllCaseCheckpoints(storage);
    expect(bucket.latestCaseId).toBe(ZHUYING_CASE.id);
    const loaded = bucket.sessions[ZHUYING_CASE.id];
    expect(loaded).toBeDefined();
    expect(loaded.candles).toBe(6);
    expect(loaded.turn).toBe(4);
    expect(loaded.mobileTab).toBe('wang');
    expect(getCheckpointProvenCount(loaded, ZHUYING_CASE).provenCount).toBeGreaterThanOrEqual(1);

    const restored = restoreGameStateFromCheckpoint(ZHUYING_CASE, loaded);
    expect(restored.phase).toBe('playing');
    expect(restored.candles).toBe(s.candles);
    expect(restored.turn).toBe(s.turn);
    expect(restored.usedRuleIds).toEqual(s.usedRuleIds);
    expect(restored.bluffedRuleIds).toEqual(s.bluffedRuleIds);
    expect(restored.unlockedVersionIds).toEqual(s.unlockedVersionIds);
    expect(restored.notes).toEqual(s.notes);
    expect(restored.log).toEqual(s.log);

    // 逐 NPC 核对破绽、口风、密档、招供、神态、记忆
    for (const origNpc of s.npcs) {
      const rNpc = restored.npcs.find((n) => n.id === origNpc.id)!;
      expect(rNpc.crack).toBe(origNpc.crack);
      expect(rNpc.guard).toBe(origNpc.guard);
      expect(rNpc.secretUnlocked).toBe(origNpc.secretUnlocked);
      expect(rNpc.confessed).toBe(origNpc.confessed);
      expect(rNpc.mood).toBe(origNpc.mood);
      expect(rNpc.memory).toEqual(origNpc.memory);
    }

    // 逐证词卡核对版本、改口文本、历史、锁态与回应摘要
    for (const origSlip of s.slips) {
      const rSlip = restored.slips.find((x) => x.id === origSlip.id)!;
      expect(rSlip.version).toBe(origSlip.version);
      expect(rSlip.summary).toBe(origSlip.summary);
      expect(rSlip.currentText).toBe(origSlip.currentText);
      expect(rSlip.history).toEqual(origSlip.history);
      expect(rSlip.locked).toBe(origSlip.locked);
      expect(rSlip.lastReply).toBe(origSlip.lastReply);
    }
  });

  it('多卷宗断点互不覆盖：开审或结案清理单卷，不影响其他进行中卷宗存档', () => {
    const storage = createMemoryStorage();
    const s1 = clash({ ...createInitialGameState(ZHUYING_CASE), phase: 'playing' }, 'j3', 'ev-axe');
    const s2 = clash({ ...createInitialGameState(HONGWAN_CASE), phase: 'playing' }, 'c3_slip_l1', 'c3_slip_f1');

    saveCaseCheckpoint(buildSessionCheckpoint(s1)!, storage);
    saveCaseCheckpoint(buildSessionCheckpoint(s2)!, storage);

    const bBoth = loadAllCaseCheckpoints(storage);
    expect(Object.keys(bBoth.sessions).sort()).toEqual([HONGWAN_CASE.id, ZHUYING_CASE.id].sort());
    expect(bBoth.latestCaseId).toBe(HONGWAN_CASE.id);

    // 结案或重开红丸案仅移除红丸案断点，《烛影斧声》断点完好保留
    const ended2 = resolveVerdict(s2, {});
    expect(ended2.phase).toBe('ended');
    expect(buildSessionCheckpoint(ended2)).toBeNull();
    const bAfterRemove = removeCaseCheckpoint(HONGWAN_CASE.id, storage);
    expect(bAfterRemove.sessions[HONGWAN_CASE.id]).toBeUndefined();
    expect(bAfterRemove.sessions[ZHUYING_CASE.id]).toBeDefined();
    expect(bAfterRemove.latestCaseId).toBe(ZHUYING_CASE.id);

    // 全部清理
    clearActiveSession(storage);
    expect(loadActiveSession(storage)).toBeNull();
    expect(loadAllCaseCheckpoints(storage).sessions).toEqual({});
  });

  it('损坏 JSON 或非法字段安全降级并自动清理损坏键，绝不抛错或导致白屏', () => {
    const storage = createMemoryStorage();

    // 1) 非法 JSON 文本
    storage.setItem(ACTIVE_SESSIONS_STORAGE_KEY, '{broken_json:::');
    const b1 = loadAllCaseCheckpoints(storage);
    expect(b1.sessions).toEqual({});
    expect(b1.latestCaseId).toBeNull();
    expect(storage.getItem(ACTIVE_SESSIONS_STORAGE_KEY)).toBeNull();

    // 2) 版本号不匹配或缺少必要数组字段
    storage.setItem(
      ACTIVE_SESSIONS_STORAGE_KEY,
      JSON.stringify({ version: 99, latestCaseId: 'zhuying-fusheng', sessions: {} })
    );
    expect(loadAllCaseCheckpoints(storage).sessions).toEqual({});
    expect(storage.getItem(ACTIVE_SESSIONS_STORAGE_KEY)).toBeNull();

    // 3) 混合有效与损坏单条记录：自动剔除坏记录并保留健康记录
    const s1 = clash({ ...createInitialGameState(ZHUYING_CASE), phase: 'playing' }, 'j3', 'ev-axe');
    const goodCp = buildSessionCheckpoint(s1)!;
    storage.setItem(
      ACTIVE_SESSIONS_STORAGE_KEY,
      JSON.stringify({
        version: 2,
        latestCaseId: 'corrupted-case',
        sessions: {
          [ZHUYING_CASE.id]: goodCp,
          'corrupted-case': { version: 1, caseId: 'corrupted-case', candles: 'NaN' },
        },
      })
    );
    const b3 = loadAllCaseCheckpoints(storage);
    expect(Object.keys(b3.sessions)).toEqual([ZHUYING_CASE.id]);
    expect(b3.latestCaseId).toBe(ZHUYING_CASE.id);

    // 4) 旧版单键 v1 损坏自动清理，合法 v1 自动兼容迁移
    storage.removeItem(ACTIVE_SESSIONS_STORAGE_KEY);
    storage.setItem('rashomon_active_session_v1', 'not-json');
    expect(loadActiveSession(storage)).toBeNull();
    expect(storage.getItem('rashomon_active_session_v1')).toBeNull();

    saveActiveSession(goodCp, storage);
    expect(loadActiveSession(storage)?.caseId).toBe(ZHUYING_CASE.id);
  });

  it('易位自辩进行中状态自动持久化、刷新恢复、损坏 JSON 清理与结案清理', () => {
    const storage = createMemoryStorage();
    let rev = createReverseState(ZHUYING_CASE, 'jia');
    expect(buildReverseCheckpoint(rev)).toBeNull();

    const ch = rev.challenges[0];
    const def = `大人明鉴，${ch.mySlipTimeLabel}时局匆忙，绝非下官有意欺瞒。`;
    const res = evaluateReverseTurnLocal(rev, 'excuse', def, rev.allies[0].npcId);
    rev = applyReverseTurn(rev, {
      tactic: 'excuse',
      playerDefense: def,
      targetNpcId: rev.allies[0].npcId,
      result: res,
    });

    const cp = buildReverseCheckpoint(rev);
    expect(cp).not.toBeNull();
    saveReverseSession(cp!, storage);

    const loaded = loadReverseSession(storage);
    expect(loaded).not.toBeNull();
    expect(loaded!.roundIndex).toBe(1);
    const restored = restoreReverseStateFromCheckpoint(ZHUYING_CASE, loaded!);
    expect(restored).not.toBeNull();
    expect(restored!.roundIndex).toBe(rev.roundIndex);
    expect(restored!.suspicion).toBe(rev.suspicion);
    expect(restored!.poise).toBe(rev.poise);
    expect(restored!.history).toHaveLength(1);

    // 损坏数据自动清理
    storage.setItem(REVERSE_SESSION_STORAGE_KEY, '{corrupt');
    expect(loadReverseSession(storage)).toBeNull();
    expect(storage.getItem(REVERSE_SESSION_STORAGE_KEY)).toBeNull();

    saveReverseSession(cp!, storage);
    clearReverseSession(storage);
    expect(loadReverseSession(storage)).toBeNull();
  });

  it('首页 HomeCover 展示「续审旧案」恢复卡片、「继续审案」主按钮与卷宗列表「审理中·余 X 烛」徽标', () => {
    let s: GameState = { ...createInitialGameState(ZHUYING_CASE), phase: 'playing' };
    s = clash(s, 'j3', 'ev-axe');
    s = clash(s, 'j1', 's1');
    const cp = buildSessionCheckpoint(s, { pausedAtHome: true })!;
    const dailySpec = getDailyChallenge('2026-12-08', {}, { revealedDate: null, completions: {} });

    const html = renderToStaticMarkup(
      React.createElement(HomeCover, {
        selectedCase: ZHUYING_CASE,
        customCases: [],
        caseRecords: {},
        dailySpec,
        dailyRevealed: false,
        dailyStreak: 0,
        reverseUnlock: { unlocked: false, reason: '未解锁', tier1Cleared: 0, tier1Total: 3 },
        caseCheckpoints: { [ZHUYING_CASE.id]: cp },
        latestCheckpointId: ZHUYING_CASE.id,
        onResumeCheckpoint: () => {},
        onRestartCase: () => {},
        onDiscardCheckpoint: () => {},
        onRevealDaily: () => {},
        onStartDaily: () => {},
        onSelectCase: () => {},
        onStart: () => {},
        onStartReverse: () => {},
        onHistory: () => {},
        onOpenStudio: () => {},
        onOpenSettings: () => {},
      })
    );

    expect(html).toContain('续审旧案');
    expect(html).toContain('继续审案');
    expect(html).toContain('重开本案');
    expect(html).toContain(`余烛 ${cp.candles}/${cp.maxCandles} 支`);
    expect(html).toContain('已查实');
    expect(html).toContain(`审理中·余 ${cp.candles} 烛`);
    expect(html).toContain('has-checkpoint');
    expect(html).toContain(`继续审案 · ${ZHUYING_CASE.title}（余 ${cp.candles} 烛）`);
  });
});
