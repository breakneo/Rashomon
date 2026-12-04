import type { CaseDefinition } from '../src/engine/types';
import type { DynamicAssetPool } from './assetPoolCore.mjs';

export interface SameCardCascadePair {
  preRuleId: string;
  revisedSlipId: string;
  cascadeRuleId: string;
}

export interface CaseValidationMetrics {
  npcCount: number;
  slipCount: number;
  evidenceCount: number;
  ruleCount: number;
  factCount: number;
  reachableRuleIds: string[];
  reachableTruthIds: string[];
  missingTruthFactIds: string[];
  minStepsToAllTruths: number | null;
  lockedSlipIds: string[];
  unlockableSlipIds: string[];
  starterPairHits: boolean;
  sameCardCascades: SameCardCascadePair[];
}

export interface CaseValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  metrics: CaseValidationMetrics;
}

export function validateCaseGraph(
  caseDef: CaseDefinition,
  options?: { assetPool?: DynamicAssetPool | null }
): CaseValidationResult;
