import type { CaseDefinition, ClashLog, GameState, NpcState, TestimonySlip } from '../engine/types';
import { createInitialGameState } from '../engine/gameReducer';

const STORAGE_KEY = 'rashomon_active_session_v1';

export interface ActiveSessionCheckpoint {
  version: 1;
  caseId: string;
  caseTitle: string;
  phase: 'briefing' | 'playing' | 'verdict';
  candles: number;
  maxCandles: number;
  turn: number;
  isDailyRun: boolean;
  dailyDateStr?: string;
  savedAt: number;
  pausedAtHome: boolean;
  npcs: Pick<
    NpcState,
    'id' | 'crack' | 'guard' | 'secretUnlocked' | 'confessed' | 'reviseCount' | 'memory' | 'mood'
  >[];
  slips: Pick<
    TestimonySlip,
    'id' | 'version' | 'summary' | 'history' | 'currentText' | 'lastReply' | 'bluffed' | 'locked'
  >[];
  usedRuleIds: string[];
  bluffedRuleIds: string[];
  unlockedVersionIds: string[];
  notes: string[];
  log: ClashLog[];
  verdictChoices: Record<string, string>;
}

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
  opts: { isDailyRun?: boolean; dailyDateStr?: string; pausedAtHome?: boolean } = {}
): ActiveSessionCheckpoint | null {
  if (state.phase !== 'briefing' && state.phase !== 'playing' && state.phase !== 'verdict') {
    return null;
  }
  return {
    version: 1,
    caseId: state.caseDef.id,
    caseTitle: state.caseDef.title,
    phase: state.phase,
    candles: state.candles,
    maxCandles: state.caseDef.candles,
    turn: state.turn,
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
      crack: saved.crack,
      guard: saved.guard,
      secretUnlocked: saved.secretUnlocked,
      confessed: saved.confessed,
      reviseCount: saved.reviseCount,
      memory: Array.isArray(saved.memory) ? saved.memory : [],
      mood: saved.mood,
    };
  });

  const slips: TestimonySlip[] = base.slips.map((s) => {
    const saved = slipMap.get(s.id);
    if (!saved) return s;
    return {
      ...s,
      version: saved.version,
      summary: saved.summary,
      history: Array.isArray(saved.history) ? saved.history : [],
      currentText: saved.currentText,
      lastReply: saved.lastReply,
      bluffed: saved.bluffed,
      locked: saved.locked,
    };
  });

  return {
    ...base,
    phase: cp.phase,
    candles: Math.max(0, Math.min(caseDef.candles, cp.candles)),
    turn: Math.max(0, cp.turn),
    npcs,
    slips,
    selectedIds: [],
    focusedCardId: null,
    usedRuleIds: Array.isArray(cp.usedRuleIds) ? cp.usedRuleIds : [],
    bluffedRuleIds: Array.isArray(cp.bluffedRuleIds) ? cp.bluffedRuleIds : [],
    unlockedVersionIds: Array.isArray(cp.unlockedVersionIds)
      ? cp.unlockedVersionIds
      : base.unlockedVersionIds,
    notes: Array.isArray(cp.notes) ? cp.notes : [],
    log: Array.isArray(cp.log) ? cp.log : [],
    cutscene: null,
    verdictChoices: cp.verdictChoices && typeof cp.verdictChoices === 'object' ? cp.verdictChoices : {},
    ending: null,
    busy: false,
  };
}

export function saveActiveSession(
  cp: ActiveSessionCheckpoint,
  storage?: Pick<Storage, 'setItem'>
): void {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    if (!store) return;
    store.setItem(STORAGE_KEY, JSON.stringify(cp));
  } catch {
    // 忽略无痕模式或配额受限
  }
}

export function loadActiveSession(
  storage?: Pick<Storage, 'getItem'>
): ActiveSessionCheckpoint | null {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    if (!store) return null;
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveSessionCheckpoint>;
    if (
      !parsed ||
      parsed.version !== 1 ||
      typeof parsed.caseId !== 'string' ||
      !parsed.caseId ||
      (parsed.phase !== 'briefing' && parsed.phase !== 'playing' && parsed.phase !== 'verdict') ||
      !Array.isArray(parsed.npcs) ||
      !Array.isArray(parsed.slips)
    ) {
      return null;
    }
    return parsed as ActiveSessionCheckpoint;
  } catch {
    return null;
  }
}

export function clearActiveSession(storage?: Pick<Storage, 'removeItem'>): void {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    if (!store) return;
    store.removeItem(STORAGE_KEY);
  } catch {
    // 忽略无痕模式受限
  }
}
