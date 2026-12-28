import type { CaseDefinition } from '../engine/types';
import { bindCaseAssets, type DynamicAssetPool } from '../../server/assetPoolCore.mjs';
import { validateCaseGraph } from '../../server/caseValidator.mjs';
import type { StoredCustomCase } from './customCaseStorage';

export {
  deleteCustomCase,
  exportCustomCaseJson,
  loadCustomCases,
  saveCustomCase,
  type StoredCustomCase,
} from './customCaseStorage';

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
