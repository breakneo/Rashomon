import type { CaseDefinition } from '../engine/types';
import { bindCaseAssets, type DynamicAssetPool } from '../../server/assetPoolCore.mjs';
import { validateCaseGraph } from '../../server/caseValidator.mjs';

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

/** 导入 JSON 卷宗：自动重新绑定当前动态素材池并过防死局图校验 */
export function importCustomCaseJson(
  rawText: string,
  assetPool: DynamicAssetPool
): { ok: true; entry: StoredCustomCase } | { ok: false; reason: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, reason: 'JSON 格式无法解析，请检查文件内容。' };
  }
  const rawCase =
    parsed && typeof parsed === 'object' && 'caseDef' in parsed
      ? (parsed as { caseDef: CaseDefinition }).caseDef
      : (parsed as CaseDefinition);
  if (!rawCase || typeof rawCase !== 'object') {
    return { ok: false, reason: '未找到有效的卷宗对象。' };
  }
  const uniqueId = `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const bound = bindCaseAssets(
    {
      ...rawCase,
      id: typeof rawCase.id === 'string' && rawCase.id.startsWith('custom-') ? rawCase.id : uniqueId,
      orderLabel: '自拟卷宗',
    },
    assetPool
  );
  const validation = validateCaseGraph(bound, { assetPool });
  if (!validation.valid) {
    return {
      ok: false,
      reason: `导入卷宗未通过防死局验卷：${validation.errors[0] || '结构不完整'}`,
    };
  }
  return {
    ok: true,
    entry: {
      id: bound.id,
      createdAt: Date.now(),
      minSteps: validation.metrics.minStepsToAllTruths,
      modelName: '导入卷宗',
      caseDef: bound,
    },
  };
}
