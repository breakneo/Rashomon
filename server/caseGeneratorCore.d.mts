import type { CaseDefinition } from '../src/engine/types';
import type { DynamicAssetPool } from './assetPoolCore.mjs';
import type { CaseValidationResult } from './caseValidator.mjs';
import type { GenreConfig } from './genreConfig.mjs';

export function extractJsonObject(rawText: string): Record<string, unknown> | null;
export function buildBlueprintMessages(opts: {
  prompt: string;
  eraLabel?: string;
  assetPool: DynamicAssetPool;
  genreConfig?: GenreConfig;
}): { role: string; content: string }[];
export function buildDetailMessages(opts: {
  blueprint: Record<string, unknown>;
  assetPool: DynamicAssetPool;
  genreConfig?: GenreConfig;
}): { role: string; content: string }[];
export function assembleCaseFromPhases(
  blueprint: Record<string, unknown>,
  details: Record<string, unknown>,
  assetPool: DynamicAssetPool
): CaseDefinition;
export function generateCustomCase(
  body: {
    prompt: string;
    extraContext?: string;
    eraId?: string;
    genreId?: string;
    difficultyTier?: 1 | 2 | 3 | 4 | 5;
    existingTitles?: string[];
    userApiKey?: string;
    userProvider?: 'modelscope' | 'dashscope';
    userModel?: string;
    assetPool?: DynamicAssetPool;
  },
  env?: Record<string, unknown>,
  options?: { assetPool?: DynamicAssetPool; fetchImpl?: typeof fetch }
): Promise<{
  ok: boolean;
  status: number;
  code?: string;
  reason?: string;
  validationErrors?: string[];
  caseDef?: CaseDefinition;
  validation?: CaseValidationResult;
  meta?: {
    modelName: string;
    genreId: string;
    repaired: boolean;
    usedUserApiKey: boolean;
    elapsedMs: number;
    assetPoolCases: string[];
  };
}>;
