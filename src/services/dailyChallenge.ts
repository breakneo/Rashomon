import { ALL_CASE_CATALOG } from '../cases/catalog';
import { isPerfectCaseRecord } from '../engine/progression';
import type { GameState } from '../engine/types';
import type { CasePlayRecord } from './caseRecordsStore';

export type DailyObjectiveId = 'no-miss' | 'fast-candles' | 'master-grade';
export type DailyPoolTag = '未勘新卷' | '待冲完美' | '宗师复勘';

export interface DailyObjective {
  id: DailyObjectiveId;
  title: string;
  desc: string;
}

export interface DailyChallengeSpec {
  dateStr: string;
  caseId: string;
  caseTitle: string;
  orderLabel: string;
  eraTag: string;
  poolTag: DailyPoolTag;
  objective: DailyObjective;
}

export interface DailyCompletionRecord {
  dateStr: string;
  caseId: string;
  grade: string;
  shortGrade: string;
  truthCount: number;
  rulesCleared: number;
  totalRules: number;
  candlesLeft: number;
  bonusCleared: boolean;
  completedAt: string;
}

export interface DailyChallengeStore {
  revealedDate: string | null;
  completions: Record<string, DailyCompletionRecord>;
}

const STORAGE_KEY = 'rashomon_daily_challenge_v1';

const OBJECTIVES: DailyObjective[] = [
  { id: 'no-miss', title: '一击中的', desc: '整局对质零次「问非所问」完成结案' },
  { id: 'fast-candles', title: '四更封卷', desc: '余烛 ≥ 3 支且查实 4/4 真相结案' },
  { id: 'master-grade', title: '铁笔甲上', desc: '最终评定达到「甲上」并完成归档' },
];

export function formatLocalDate(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function hashDateStr(dateStr: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateStr.length; i++) {
    h ^= dateStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * 每日盲盒智能抽卷：
 * 1) 若当日已完结，保留当日完结的卷宗不跳变；
 * 2) 优先从「尚未玩过」的卷宗池中按日期确定性抽取；
 * 3) 若全部卷宗皆已玩过，次选「尚未完美通关（非 4/4 且非全疑窦勘破）」的卷宗池；
 * 4) 仅当全卷 100% 完美通关后进入「宗师复勘」全池轮抽。
 */
export function getDailyChallenge(
  dateStr = formatLocalDate(),
  caseRecords: Record<string, CasePlayRecord> = {},
  store?: DailyChallengeStore
): DailyChallengeSpec {
  const h = hashDateStr(dateStr);
  const catalog = ALL_CASE_CATALOG;
  const objective = OBJECTIVES[(h >>> 5) % OBJECTIVES.length];

  const completedToday = store?.completions[dateStr];
  if (completedToday) {
    const matched = catalog.find((c) => c.id === completedToday.caseId);
    if (matched) {
      return {
        dateStr,
        caseId: matched.id,
        caseTitle: matched.title,
        orderLabel: matched.orderLabel,
        eraTag: matched.eraTag,
        poolTag: isPerfectCaseRecord(caseRecords[matched.id]) ? '宗师复勘' : '待冲完美',
        objective,
      };
    }
  }

  const unplayed = catalog.filter((c) => !caseRecords[c.id]);
  let pool = unplayed;
  let poolTag: DailyPoolTag = '未勘新卷';
  if (pool.length === 0) {
    const imperfect = catalog.filter((c) => !isPerfectCaseRecord(caseRecords[c.id]));
    if (imperfect.length > 0) {
      pool = imperfect;
      poolTag = '待冲完美';
    } else {
      pool = catalog;
      poolTag = '宗师复勘';
    }
  }

  const card = pool[h % pool.length];
  return {
    dateStr,
    caseId: card.id,
    caseTitle: card.title,
    orderLabel: card.orderLabel,
    eraTag: card.eraTag,
    poolTag,
    objective,
  };
}

export function evaluateDailyBonus(spec: DailyChallengeSpec, endedState: GameState): boolean {
  const ending = endedState.ending;
  if (!ending) return false;
  if (spec.objective.id === 'no-miss') {
    const misses = endedState.log.filter((l) => l.outcome === 'miss').length;
    return misses === 0 && ending.truthCount >= 3;
  }
  if (spec.objective.id === 'fast-candles') {
    return endedState.candles >= 3 && ending.truthCount === endedState.caseDef.facts.length;
  }
  return ending.grade.startsWith('甲上');
}

function extractShortGrade(grade: string): string {
  const head = grade.split(/[·\s]/)[0]?.trim();
  return head || grade.slice(0, 2);
}

export function loadDailyStore(): DailyChallengeStore {
  try {
    if (typeof localStorage === 'undefined') return { revealedDate: null, completions: {} };
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { revealedDate: null, completions: {} };
    const parsed = JSON.parse(raw);
    return {
      revealedDate: typeof parsed?.revealedDate === 'string' ? parsed.revealedDate : null,
      completions: parsed?.completions && typeof parsed.completions === 'object' ? parsed.completions : {},
    };
  } catch {
    return { revealedDate: null, completions: {} };
  }
}

function saveDailyStore(store: DailyChallengeStore) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    }
  } catch {
    // 忽略无痕模式写入受限
  }
}

export function markDailyRevealed(dateStr = formatLocalDate()): DailyChallengeStore {
  const store = loadDailyStore();
  const next: DailyChallengeStore = { ...store, revealedDate: dateStr };
  saveDailyStore(next);
  return next;
}

export function recordDailyCompletion(
  spec: DailyChallengeSpec,
  endedState: GameState
): { store: DailyChallengeStore; record: DailyCompletionRecord } {
  const ending = endedState.ending!;
  const bonusCleared = evaluateDailyBonus(spec, endedState);
  const store = loadDailyStore();
  const prev = store.completions[spec.dateStr];
  const record: DailyCompletionRecord = {
    dateStr: spec.dateStr,
    caseId: spec.caseId,
    grade: ending.grade,
    shortGrade: extractShortGrade(ending.grade),
    truthCount: ending.truthCount,
    rulesCleared: ending.rulesCleared,
    totalRules: ending.totalRules,
    candlesLeft: endedState.candles,
    bonusCleared: Boolean(prev?.bonusCleared || bonusCleared),
    completedAt: new Date().toISOString(),
  };
  const next: DailyChallengeStore = {
    revealedDate: spec.dateStr,
    completions: { ...store.completions, [spec.dateStr]: record },
  };
  saveDailyStore(next);
  return { store: next, record };
}

/** 计算连续勘破天数（从今天或昨天起算） */
export function computeDailyStreak(store: DailyChallengeStore, todayStr = formatLocalDate()): number {
  const parseDate = (s: string) => {
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  };
  let cur = parseDate(todayStr);
  if (!store.completions[formatLocalDate(cur)]) {
    cur.setDate(cur.getDate() - 1);
    if (!store.completions[formatLocalDate(cur)]) return 0;
  }
  let streak = 0;
  while (store.completions[formatLocalDate(cur)]) {
    streak += 1;
    cur.setDate(cur.getDate() - 1);
  }
  return streak;
}
