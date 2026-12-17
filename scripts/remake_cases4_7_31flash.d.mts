import type { CaseDefinition } from '../src/engine/types';

export const LOCKED_MODEL: string;
export const RPM_WINDOW_MS: number;
export const RPM_MAX_REQUESTS: number;
export const MIN_REQUEST_GAP_MS: number;
export const DAILY_RPD_TARGET: number;
export const ROLE_ACTING: Record<string, { voice: string; base: string; short: string }>;
export const CASE_VOICE_PREFIX: Record<string, string>;
export const PREFERRED_TIER_ORDER: string[];

export function getPacificDayKey(ts?: number): string;
export function countRecordedInCurrentPacificDay(
  progress: { completed?: Record<string, { recordedAt?: string; keyFp?: string }> },
  nowMs?: number,
  keyFp?: string | null
): number;
export function parseRetryDelaySeconds(bodyText: string): number | null;
export function getDaily429CooldownSchedule(todayRecordedCount: number): number[];
export function computeRateLimitWaitMs(recentTimestamps: number[], nowMs?: number): number;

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
export function buildLogicSupplementJobs(
  orderedCases: CaseDefinition[],
  staticVoiceMap: Record<string, string>,
  staticCutsceneVoiceMap: Record<string, string>
): Array<{
  caseId: string;
  caseTitle: string;
  difficultyTier: number;
  isSupplement: boolean;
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
