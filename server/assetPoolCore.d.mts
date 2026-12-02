import type { CaseDefinition } from '../src/engine/types';

export interface AssetPoolEntry {
  key: string;
  label: string;
  hint: string;
  sourceCaseId: string;
}

export interface DynamicAssetPool {
  portraits: AssetPoolEntry[];
  relatedPortraits: AssetPoolEntry[];
  timeSlots: AssetPoolEntry[];
  openingShots: AssetPoolEntry[];
  evidences: AssetPoolEntry[];
  endings: Record<'truth' | 'curved' | 'scapegoat' | 'sealed' | 'partial', AssetPoolEntry[]>;
  backdrops: AssetPoolEntry[];
  bgmThemes: AssetPoolEntry[];
  sourceCaseIds: string[];
}

export function isSafeAssetKey(key: unknown): key is string;
export function buildAssetPoolFromCases(cases: CaseDefinition[] | Record<string, CaseDefinition>): DynamicAssetPool;
export function sanitizeAssetPool(raw: unknown): DynamicAssetPool | null;
export function summarizeAssetPoolForPrompt(pool: DynamicAssetPool): string;
export function bindCaseAssets<T extends Partial<CaseDefinition>>(caseDef: T, pool: DynamicAssetPool): T;
