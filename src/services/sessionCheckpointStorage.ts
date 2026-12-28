import type { CaseDefinition, ClashLog, NpcState, TestimonySlip } from '../engine/types';
import type { ReverseGameState } from '../engine/reverseMode';

const LEGACY_STORAGE_KEY = 'rashomon_active_session_v1';
export const ACTIVE_SESSIONS_STORAGE_KEY = 'rashomon_active_sessions_v2';
export const REVERSE_SESSION_STORAGE_KEY = 'rashomon_reverse_session_v1';

export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface ActiveSessionCheckpoint {
  version: 1;
  caseId: string;
  caseTitle: string;
  phase: 'briefing' | 'playing' | 'verdict';
  candles: number;
  maxCandles: number;
  turn: number;
  provenCount?: number;
  totalFacts?: number;
  rulesCleared?: number;
  totalRules?: number;
  mobileTab?: string;
  hintSeen?: boolean;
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

export interface ActiveSessionsBucket {
  version: 2;
  latestCaseId: string | null;
  sessions: Record<string, ActiveSessionCheckpoint>;
}

export interface ReverseSessionCheckpoint {
  version: 1;
  caseId: string;
  caseTitle: string;
  npcId: string;
  npcName: string;
  roundIndex: number;
  totalRounds: number;
  suspicion: number;
  poise: number;
  frameCount: number;
  allies: ReverseGameState['allies'];
  history: ReverseGameState['history'];
  savedAt: number;
}

function getDefaultStorage(): StorageLike | undefined {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : undefined;
  } catch {
    return undefined;
  }
}

export function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isValidCheckpoint(raw: unknown): raw is ActiveSessionCheckpoint {
  if (!raw || typeof raw !== 'object') return false;
  const parsed = raw as Partial<ActiveSessionCheckpoint>;
  if (
    parsed.version !== 1 ||
    typeof parsed.caseId !== 'string' ||
    !parsed.caseId ||
    typeof parsed.caseTitle !== 'string' ||
    (parsed.phase !== 'briefing' && parsed.phase !== 'playing' && parsed.phase !== 'verdict') ||
    !isFiniteNumber(parsed.candles) ||
    !isFiniteNumber(parsed.maxCandles) ||
    !isFiniteNumber(parsed.turn) ||
    !Array.isArray(parsed.npcs) ||
    !Array.isArray(parsed.slips)
  ) {
    return false;
  }
  return true;
}

function isValidReverseCheckpoint(raw: unknown): raw is ReverseSessionCheckpoint {
  if (!raw || typeof raw !== 'object') return false;
  const parsed = raw as Partial<ReverseSessionCheckpoint>;
  if (
    parsed.version !== 1 ||
    typeof parsed.caseId !== 'string' ||
    !parsed.caseId ||
    typeof parsed.npcId !== 'string' ||
    !parsed.npcId ||
    !isFiniteNumber(parsed.roundIndex) ||
    !isFiniteNumber(parsed.totalRounds) ||
    !isFiniteNumber(parsed.suspicion) ||
    !isFiniteNumber(parsed.poise) ||
    !Array.isArray(parsed.allies) ||
    !Array.isArray(parsed.history)
  ) {
    return false;
  }
  return true;
}

function safeRemoveKey(key: string, storage?: Partial<Pick<Storage, 'removeItem'>>): void {
  try {
    if (storage?.removeItem) {
      storage.removeItem(key);
      return;
    }
    const def = getDefaultStorage();
    def?.removeItem(key);
  } catch {
    // 忽略受限存储环境
  }
}

/** 从断点快照与卷宗定义计算已查实疑点数（兼容旧版未落盘 provenCount 的快照） */
export function getCheckpointProvenCount(
  cp: ActiveSessionCheckpoint,
  caseDef?: CaseDefinition | null
): { provenCount: number; totalFacts: number } {
  if (caseDef) {
    const unlocked = new Set(Array.isArray(cp.unlockedVersionIds) ? cp.unlockedVersionIds : []);
    let proven = 0;
    for (const f of caseDef.facts) {
      const truth = f.versions.find((v) => v.isTruth);
      if (truth && unlocked.has(truth.id)) proven += 1;
    }
    return { provenCount: proven, totalFacts: caseDef.facts.length };
  }
  return {
    provenCount: isFiniteNumber(cp.provenCount) ? Math.max(0, cp.provenCount) : 0,
    totalFacts: isFiniteNumber(cp.totalFacts) && cp.totalFacts > 0 ? cp.totalFacts : 4,
  };
}

function pickLatestCaseId(sessions: Record<string, ActiveSessionCheckpoint>): string | null {
  let bestId: string | null = null;
  let bestTime = -1;
  for (const [id, cp] of Object.entries(sessions)) {
    const t = isFiniteNumber(cp.savedAt) ? cp.savedAt : 0;
    if (t >= bestTime) {
      bestTime = t;
      bestId = id;
    }
  }
  return bestId;
}

function loadLegacyActiveSession(storage?: Partial<StorageLike>): ActiveSessionCheckpoint | null {
  try {
    const store = storage ?? getDefaultStorage();
    if (!store?.getItem) return null;
    const raw = store.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!isValidCheckpoint(parsed)) {
      safeRemoveKey(LEGACY_STORAGE_KEY, store);
      return null;
    }
    return parsed;
  } catch {
    safeRemoveKey(LEGACY_STORAGE_KEY, storage);
    return null;
  }
}

/** 读取全部进行中的卷宗断点（自动兼容迁移 v1，解析损坏时立即清理坏数据绝不白屏） */
export function loadAllCaseCheckpoints(storage?: Partial<StorageLike>): ActiveSessionsBucket {
  const empty: ActiveSessionsBucket = { version: 2, latestCaseId: null, sessions: {} };
  const store = storage ?? getDefaultStorage();
  if (!store?.getItem) return empty;

  const rawV2 = (() => {
    try {
      return store.getItem(ACTIVE_SESSIONS_STORAGE_KEY);
    } catch {
      return null;
    }
  })();

  if (rawV2) {
    try {
      const parsed = JSON.parse(rawV2) as Partial<ActiveSessionsBucket>;
      if (
        !parsed ||
        parsed.version !== 2 ||
        !parsed.sessions ||
        typeof parsed.sessions !== 'object' ||
        Array.isArray(parsed.sessions)
      ) {
        safeRemoveKey(ACTIVE_SESSIONS_STORAGE_KEY, store);
      } else {
        const cleanSessions: Record<string, ActiveSessionCheckpoint> = {};
        let hadInvalid = false;
        for (const [k, v] of Object.entries(parsed.sessions)) {
          if (isValidCheckpoint(v) && v.caseId === k) {
            cleanSessions[k] = v;
          } else {
            hadInvalid = true;
          }
        }
        const latest =
          typeof parsed.latestCaseId === 'string' && cleanSessions[parsed.latestCaseId]
            ? parsed.latestCaseId
            : pickLatestCaseId(cleanSessions);
        const bucket: ActiveSessionsBucket = { version: 2, latestCaseId: latest, sessions: cleanSessions };
        if (hadInvalid && store.setItem) {
          try {
            if (Object.keys(cleanSessions).length === 0) {
              safeRemoveKey(ACTIVE_SESSIONS_STORAGE_KEY, store);
            } else {
              store.setItem(ACTIVE_SESSIONS_STORAGE_KEY, JSON.stringify(bucket));
            }
          } catch {
            // 忽略写入受限
          }
        }
        return bucket;
      }
    } catch {
      safeRemoveKey(ACTIVE_SESSIONS_STORAGE_KEY, store);
    }
  }

  const legacy = loadLegacyActiveSession(store);
  if (legacy) {
    const migrated: ActiveSessionsBucket = {
      version: 2,
      latestCaseId: legacy.caseId,
      sessions: { [legacy.caseId]: legacy },
    };
    if (store.setItem) {
      try {
        store.setItem(ACTIVE_SESSIONS_STORAGE_KEY, JSON.stringify(migrated));
      } catch {
        // 忽略写入受限
      }
    }
    return migrated;
  }

  return empty;
}

/** 写入指定卷宗的进行中断点，并同步刷新最近活跃卷宗索引（不影响其他卷宗已有进度） */
export function saveCaseCheckpoint(
  cp: ActiveSessionCheckpoint,
  storage?: Partial<StorageLike>
): ActiveSessionsBucket {
  const store = storage ?? getDefaultStorage();
  const current = loadAllCaseCheckpoints(store);
  const nextSessions: Record<string, ActiveSessionCheckpoint> = {
    ...current.sessions,
    [cp.caseId]: cp,
  };
  const nextBucket: ActiveSessionsBucket = {
    version: 2,
    latestCaseId: cp.caseId,
    sessions: nextSessions,
  };
  try {
    if (store?.setItem) {
      store.setItem(ACTIVE_SESSIONS_STORAGE_KEY, JSON.stringify(nextBucket));
      store.setItem(LEGACY_STORAGE_KEY, JSON.stringify(cp));
    }
  } catch {
    // 忽略无痕模式或配额受限
  }
  return nextBucket;
}

/** 清理单个卷宗的进行中断点（结案或主动重开本案时调用，不影响其余卷宗存档） */
export function removeCaseCheckpoint(
  caseId: string,
  storage?: Partial<StorageLike>
): ActiveSessionsBucket {
  const store = storage ?? getDefaultStorage();
  const current = loadAllCaseCheckpoints(store);
  const nextSessions: Record<string, ActiveSessionCheckpoint> = { ...current.sessions };
  delete nextSessions[caseId];
  const latestCaseId = pickLatestCaseId(nextSessions);
  const nextBucket: ActiveSessionsBucket = {
    version: 2,
    latestCaseId,
    sessions: nextSessions,
  };
  try {
    if (Object.keys(nextSessions).length === 0) {
      safeRemoveKey(ACTIVE_SESSIONS_STORAGE_KEY, store);
      safeRemoveKey(LEGACY_STORAGE_KEY, store);
    } else if (store?.setItem) {
      store.setItem(ACTIVE_SESSIONS_STORAGE_KEY, JSON.stringify(nextBucket));
      if (latestCaseId && nextSessions[latestCaseId]) {
        store.setItem(LEGACY_STORAGE_KEY, JSON.stringify(nextSessions[latestCaseId]));
      }
    }
  } catch {
    // 忽略无痕模式受限
  }
  return nextBucket;
}

/** 兼容旧单局 API：保存当前活跃断点 */
export function saveActiveSession(
  cp: ActiveSessionCheckpoint,
  storage?: Pick<Storage, 'setItem'> & Partial<Pick<Storage, 'getItem' | 'removeItem'>>
): void {
  saveCaseCheckpoint(cp, storage);
}

/** 兼容旧单局 API：加载最近一次活跃断点（损坏数据自动清理并返回 null） */
export function loadActiveSession(
  storage?: Pick<Storage, 'getItem'> & Partial<Pick<Storage, 'setItem' | 'removeItem'>>
): ActiveSessionCheckpoint | null {
  const bucket = loadAllCaseCheckpoints(storage);
  if (bucket.latestCaseId && bucket.sessions[bucket.latestCaseId]) {
    return bucket.sessions[bucket.latestCaseId];
  }
  return null;
}

/** 兼容旧单局 API：清空全部进行中断点 */
export function clearActiveSession(storage?: Pick<Storage, 'removeItem'>): void {
  safeRemoveKey(ACTIVE_SESSIONS_STORAGE_KEY, storage);
  safeRemoveKey(LEGACY_STORAGE_KEY, storage);
}

export function saveReverseSession(
  cp: ReverseSessionCheckpoint,
  storage?: Partial<StorageLike>
): void {
  try {
    const store = storage ?? getDefaultStorage();
    if (!store?.setItem) return;
    store.setItem(REVERSE_SESSION_STORAGE_KEY, JSON.stringify(cp));
  } catch {
    // 忽略无痕模式受限
  }
}

export function loadReverseSession(
  storage?: Partial<StorageLike>
): ReverseSessionCheckpoint | null {
  try {
    const store = storage ?? getDefaultStorage();
    if (!store?.getItem) return null;
    const raw = store.getItem(REVERSE_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!isValidReverseCheckpoint(parsed)) {
      safeRemoveKey(REVERSE_SESSION_STORAGE_KEY, store);
      return null;
    }
    return parsed;
  } catch {
    safeRemoveKey(REVERSE_SESSION_STORAGE_KEY, storage);
    return null;
  }
}

export function clearReverseSession(storage?: Partial<Pick<Storage, 'removeItem'>>): void {
  safeRemoveKey(REVERSE_SESSION_STORAGE_KEY, storage);
}
