import type { GameState } from '../engine/types';

export interface CasePlayRecord {
  caseId: string;
  playedCount: number;
  bestEndingId: NonNullable<GameState['ending']>['id'];
  bestGrade: string;
  bestShortGrade: string;
  bestRankScore: number;
  bestTruthCount: number;
  bestRulesCleared: number;
  totalRules: number;
  lastPlayedAt: number;
}

const STORAGE_KEY = 'rashomon_case_records_v1';

/** 从完整评定提取简短印章字样（如「甲上」「甲等」「甲中」「乙等」「丙等」） */
export function extractShortGrade(grade: string): string {
  const m = grade.match(/^(甲上|甲等|甲中|乙等|丙等)/);
  if (m) return m[1];
  return grade.slice(0, 2) || '已勘';
}

/** 计算评定综合排序分，保证高评级、高真相数、高勘破度永远保留为历史最佳 */
export function computeRecordRankScore(ending: NonNullable<GameState['ending']>): number {
  let tier = 10;
  if (ending.grade.includes('纤毫毕现')) tier = 60;
  else if (ending.grade.startsWith('甲上')) tier = 50;
  else if (ending.grade.startsWith('甲等')) tier = 40;
  else if (ending.grade.startsWith('甲中')) tier = 30;
  else if (ending.grade.startsWith('乙等')) tier = 20;
  else if (ending.grade.startsWith('丙等')) tier = 10;
  return tier * 1000 + ending.truthCount * 100 + ending.rulesCleared;
}

export function loadCaseRecords(): Record<string, CasePlayRecord> {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, CasePlayRecord>;
  } catch {
    return {};
  }
}

function saveCaseRecords(records: Record<string, CasePlayRecord>) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
    // 忽略无痕模式写入受限
  }
}

export function recordCaseCompletion(
  caseId: string,
  ending: NonNullable<GameState['ending']>
): Record<string, CasePlayRecord> {
  const all = loadCaseRecords();
  const prev = all[caseId];
  const score = computeRecordRankScore(ending);
  const shortGrade = extractShortGrade(ending.grade);
  const now = Date.now();

  const shouldUpgrade = !prev || score >= prev.bestRankScore;
  const nextRecord: CasePlayRecord = {
    caseId,
    playedCount: (prev?.playedCount ?? 0) + 1,
    bestEndingId: shouldUpgrade ? ending.id : prev.bestEndingId,
    bestGrade: shouldUpgrade ? ending.grade : prev.bestGrade,
    bestShortGrade: shouldUpgrade ? shortGrade : prev.bestShortGrade,
    bestRankScore: shouldUpgrade ? score : prev.bestRankScore,
    bestTruthCount: Math.max(prev?.bestTruthCount ?? 0, ending.truthCount),
    bestRulesCleared: Math.max(prev?.bestRulesCleared ?? 0, ending.rulesCleared),
    totalRules: ending.totalRules,
    lastPlayedAt: now,
  };

  const nextAll = { ...all, [caseId]: nextRecord };
  saveCaseRecords(nextAll);
  return nextAll;
}

/** 格式化本地日期 YYYY-MM-DD */
export function formatLocalDateStr(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseYmdUtcDay(ymd?: string): number | null {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const [y, m, d] = ymd.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

/** 判断某卷宗是否为「近期新增且玩家尚未玩过」（默认按当日与前 1 日共 2 天内上新窗口，避免旧卷泛滥红点） */
export function isCaseNewUnplayed(
  card: { id: string; addedAt?: string },
  caseRecords: Record<string, CasePlayRecord>,
  todayStr = formatLocalDateStr(),
  freshDays = 1
): boolean {
  if (caseRecords[card.id]) return false;
  const addedDay = parseYmdUtcDay(card.addedAt);
  const todayDay = parseYmdUtcDay(todayStr);
  if (addedDay === null || todayDay === null) return false;
  const diff = todayDay - addedDay;
  return diff >= 0 && diff <= freshDays;
}

/** 统计各大类与案头自拟下「新增且尚未玩过」的卷宗数，用于首页分类标签小红点+数字 */
export function computeCategoryNewCounts(
  catalogByCategory: Record<string, Array<{ id: string; addedAt?: string }>>,
  caseRecords: Record<string, CasePlayRecord>,
  customCases: Array<{ id: string }> = [],
  todayStr = formatLocalDateStr(),
  freshDays = 1
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const [catId, list] of Object.entries(catalogByCategory)) {
    counts[catId] = list.filter((c) => isCaseNewUnplayed(c, caseRecords, todayStr, freshDays)).length;
  }
  counts.custom = customCases.filter((c) => !caseRecords[c.id]).length;
  return counts;
}
