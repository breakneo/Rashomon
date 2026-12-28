import type { CaseDefinition } from '../engine/types';

export interface StoredCustomCase {
  id: string;
  createdAt: number;
  minSteps: number | null;
  modelName?: string;
  caseDef: CaseDefinition;
}

const STORAGE_KEY = 'rashomon_custom_cases_v1';
const MAX_CUSTOM_CASES = 16;

export function loadCustomCases(): StoredCustomCase[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is StoredCustomCase =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        Boolean(item.caseDef) &&
        typeof item.caseDef.title === 'string'
    );
  } catch {
    return [];
  }
}

function writeCustomCases(list: StoredCustomCase[]) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, MAX_CUSTOM_CASES)));
  } catch {
    // 忽略无痕模式或配额受限
  }
}

export function saveCustomCase(entry: StoredCustomCase): StoredCustomCase[] {
  const existing = loadCustomCases().filter((c) => c.id !== entry.id);
  const next = [entry, ...existing].slice(0, MAX_CUSTOM_CASES);
  writeCustomCases(next);
  return next;
}

export function deleteCustomCase(id: string): StoredCustomCase[] {
  const next = loadCustomCases().filter((c) => c.id !== id);
  writeCustomCases(next);
  return next;
}

export function exportCustomCaseJson(entry: StoredCustomCase): string {
  return JSON.stringify(
    {
      format: 'rashomon-custom-case-v1',
      exportedAt: new Date().toISOString(),
      caseDef: entry.caseDef,
    },
    null,
    2
  );
}
