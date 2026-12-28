import type { CaseDefinition, GameState, NpcState, TestimonySlip } from '../engine/types';
import type { ReverseGameState } from '../engine/reverseMode';
import { countCoreRulesCleared, createInitialGameState, factStatus } from '../engine/gameReducer';
import { createReverseState } from '../engine/reverseMode';
import {
  isFiniteNumber,
  type ActiveSessionCheckpoint,
  type ReverseSessionCheckpoint,
} from './sessionCheckpointStorage';

export {
  ACTIVE_SESSIONS_STORAGE_KEY,
  REVERSE_SESSION_STORAGE_KEY,
  clearActiveSession,
  clearReverseSession,
  getCheckpointProvenCount,
  loadActiveSession,
  loadAllCaseCheckpoints,
  loadReverseSession,
  removeCaseCheckpoint,
  saveActiveSession,
  saveCaseCheckpoint,
  saveReverseSession,
  type ActiveSessionCheckpoint,
  type ActiveSessionsBucket,
  type ReverseSessionCheckpoint,
  type StorageLike,
} from './sessionCheckpointStorage';

/** 判定当前局是否已有不可丢弃的实际勘问进度 */
export function hasMeaningfulProgress(state: GameState): boolean {
  if (state.phase !== 'playing' && state.phase !== 'verdict') return false;
  return (
    state.turn > 0 ||
    state.candles < state.caseDef.candles ||
    state.usedRuleIds.length > 0 ||
    state.bluffedRuleIds.length > 0 ||
    state.notes.length > 0 ||
    state.phase === 'verdict'
  );
}

export function buildSessionCheckpoint(
  state: GameState,
  opts: {
    isDailyRun?: boolean;
    dailyDateStr?: string;
    pausedAtHome?: boolean;
    mobileTab?: string;
    hintSeen?: boolean;
  } = {}
): ActiveSessionCheckpoint | null {
  if (state.phase !== 'briefing' && state.phase !== 'playing' && state.phase !== 'verdict') {
    return null;
  }
  const provenCount = state.caseDef.facts.filter((f) => factStatus(state, f.id) === 'proven').length;
  return {
    version: 1,
    caseId: state.caseDef.id,
    caseTitle: state.caseDef.title,
    phase: state.phase,
    candles: state.candles,
    maxCandles: state.caseDef.candles,
    turn: state.turn,
    provenCount,
    totalFacts: state.caseDef.facts.length,
    rulesCleared: countCoreRulesCleared(state),
    totalRules: state.caseDef.contradictions.length,
    mobileTab: opts.mobileTab,
    hintSeen: opts.hintSeen,
    isDailyRun: Boolean(opts.isDailyRun),
    dailyDateStr: opts.dailyDateStr,
    savedAt: Date.now(),
    pausedAtHome: Boolean(opts.pausedAtHome),
    npcs: state.npcs.map((n) => ({
      id: n.id,
      crack: n.crack,
      guard: n.guard,
      secretUnlocked: n.secretUnlocked,
      confessed: n.confessed,
      reviseCount: n.reviseCount,
      memory: [...n.memory],
      mood: n.mood,
    })),
    slips: state.slips.map((s) => ({
      id: s.id,
      version: s.version,
      summary: s.summary,
      history: [...s.history],
      currentText: s.currentText,
      lastReply: s.lastReply,
      bluffed: s.bluffed,
      locked: s.locked,
    })),
    usedRuleIds: [...state.usedRuleIds],
    bluffedRuleIds: [...state.bluffedRuleIds],
    unlockedVersionIds: [...state.unlockedVersionIds],
    notes: [...state.notes],
    log: [...state.log],
    verdictChoices: { ...state.verdictChoices },
  };
}

export function restoreGameStateFromCheckpoint(
  caseDef: CaseDefinition,
  cp: ActiveSessionCheckpoint
): GameState {
  const base = createInitialGameState(caseDef);
  const npcMap = new Map(cp.npcs.map((n) => [n.id, n]));
  const slipMap = new Map(cp.slips.map((s) => [s.id, s]));

  const npcs: NpcState[] = base.npcs.map((n) => {
    const saved = npcMap.get(n.id);
    if (!saved) return n;
    return {
      ...n,
      crack: isFiniteNumber(saved.crack) ? Math.max(0, Math.min(100, saved.crack)) : n.crack,
      guard: isFiniteNumber(saved.guard) ? Math.max(0, Math.min(100, saved.guard)) : n.guard,
      secretUnlocked: Boolean(saved.secretUnlocked),
      confessed: Boolean(saved.confessed),
      reviseCount: isFiniteNumber(saved.reviseCount) ? Math.max(0, saved.reviseCount) : 0,
      memory: Array.isArray(saved.memory) ? saved.memory.filter((m) => typeof m === 'string') : [],
      mood:
        saved.mood === 'calm' || saved.mood === 'guarded' || saved.mood === 'sweating' || saved.mood === 'broken'
          ? saved.mood
          : n.mood,
    };
  });

  const slips: TestimonySlip[] = base.slips.map((s) => {
    const saved = slipMap.get(s.id);
    if (!saved) return s;
    return {
      ...s,
      version: isFiniteNumber(saved.version) && saved.version >= 1 ? saved.version : s.version,
      summary: typeof saved.summary === 'string' && saved.summary ? saved.summary : s.summary,
      history: Array.isArray(saved.history) ? saved.history.filter((h) => typeof h === 'string') : [],
      currentText: typeof saved.currentText === 'string' && saved.currentText ? saved.currentText : s.currentText,
      lastReply: typeof saved.lastReply === 'string' ? saved.lastReply : undefined,
      bluffed: Boolean(saved.bluffed),
      locked: typeof saved.locked === 'boolean' ? saved.locked : s.locked,
    };
  });

  const validPhase = cp.phase === 'briefing' || cp.phase === 'playing' || cp.phase === 'verdict' ? cp.phase : 'playing';

  return {
    ...base,
    phase: validPhase,
    candles: Math.max(0, Math.min(caseDef.candles, Math.round(isFiniteNumber(cp.candles) ? cp.candles : caseDef.candles))),
    turn: Math.max(0, Math.round(isFiniteNumber(cp.turn) ? cp.turn : 0)),
    npcs,
    slips,
    selectedIds: [],
    focusedCardId: null,
    usedRuleIds: Array.isArray(cp.usedRuleIds) ? cp.usedRuleIds.filter((id) => typeof id === 'string') : [],
    bluffedRuleIds: Array.isArray(cp.bluffedRuleIds) ? cp.bluffedRuleIds.filter((id) => typeof id === 'string') : [],
    unlockedVersionIds: Array.isArray(cp.unlockedVersionIds)
      ? cp.unlockedVersionIds.filter((id) => typeof id === 'string')
      : base.unlockedVersionIds,
    notes: Array.isArray(cp.notes) ? cp.notes.filter((n) => typeof n === 'string') : [],
    log: Array.isArray(cp.log) ? cp.log : [],
    cutscene: null,
    verdictChoices: cp.verdictChoices && typeof cp.verdictChoices === 'object' ? { ...cp.verdictChoices } : {},
    ending: null,
    busy: false,
  };
}

/** 构建易位自辩进行中断点 */
export function buildReverseCheckpoint(rev: ReverseGameState): ReverseSessionCheckpoint | null {
  if (rev.ending) return null;
  if (rev.history.length === 0 && rev.roundIndex === 0) return null;
  return {
    version: 1,
    caseId: rev.caseDef.id,
    caseTitle: rev.caseDef.title,
    npcId: rev.npc.id,
    npcName: rev.npc.name,
    roundIndex: rev.roundIndex,
    totalRounds: rev.challenges.length,
    suspicion: rev.suspicion,
    poise: rev.poise,
    frameCount: rev.frameCount,
    allies: rev.allies.map((a) => ({ ...a })),
    history: [...rev.history],
    savedAt: Date.now(),
  };
}

/** 从断点恢复易位自辩完整状态 */
export function restoreReverseStateFromCheckpoint(
  caseDef: CaseDefinition,
  cp: ReverseSessionCheckpoint
): ReverseGameState | null {
  if (!caseDef.npcs.some((n) => n.id === cp.npcId)) return null;
  const base = createReverseState(caseDef, cp.npcId);
  const allyMap = new Map(cp.allies.map((a) => [a.npcId, a]));
  return {
    ...base,
    roundIndex: Math.max(0, Math.min(base.challenges.length - 1, Math.round(cp.roundIndex))),
    suspicion: Math.max(0, Math.min(100, Math.round(cp.suspicion))),
    poise: Math.max(0, Math.min(100, Math.round(cp.poise))),
    frameCount: Math.max(0, Math.round(cp.frameCount)),
    allies: base.allies.map((a) => {
      const saved = allyMap.get(a.npcId);
      if (!saved) return a;
      return {
        ...a,
        trust: isFiniteNumber(saved.trust) ? Math.max(0, Math.min(100, Math.round(saved.trust))) : a.trust,
        betrayedCount: isFiniteNumber(saved.betrayedCount) ? Math.max(0, Math.round(saved.betrayedCount)) : 0,
      };
    }),
    history: Array.isArray(cp.history) ? [...cp.history] : [],
    ending: null,
  };
}
