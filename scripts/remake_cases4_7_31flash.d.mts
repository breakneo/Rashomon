import type { CaseDefinition } from '../src/engine/types';

export const LOCKED_MODEL: string;
export const ROLE_ACTING: Record<string, { voice: string; base: string; short: string }>;
export const CASE_VOICE_PREFIX: Record<string, string>;
export const PREFERRED_TIER_ORDER: string[];

export function resolveRoleActing(npcId: string, npcIndex?: number): { voice: string; base: string; short: string };
export function orderCasesForTtsQueue<T extends Pick<CaseDefinition, 'id' | 'difficultyTier' | 'eraYear'>>(
  cases: T[]
): T[];
export function buildJobsForCase(
  caseDef: CaseDefinition,
  staticVoiceMap: Record<string, string>,
  staticCutsceneVoiceMap: Record<string, string>
): Array<{
  caseId: string;
  caseTitle: string;
  difficultyTier: number;
  relUrl: string;
  outPath: string;
  npcId: string;
  voice: string;
  mood: string;
  spoken: string;
  textHash: string;
  tag: string;
  voiceKeys: string[];
  cutsceneKeys: string[];
}>;
