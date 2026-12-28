export const FUNNEL_STAGE_EVENTS: readonly [
  'landing',
  'case_start',
  'first_clash_hit',
  'case_finish',
  'share_export',
];

export const ALLOWED_METRICS_EVENTS: readonly [
  'landing',
  'case_start',
  'first_clash_hit',
  'case_finish',
  'share_export',
  'wishlist_intent',
];

export const ALLOWED_SHARE_VARIANTS: readonly [
  'full',
  'ink_smear',
  'pure_seal',
  'ink_smear_pure_seal',
];

export const ALLOWED_PRICE_TIERS: readonly ['18', '28', '38', 'free_only'];

export type FunnelStageEventName = (typeof FUNNEL_STAGE_EVENTS)[number];
export type MetricsEventName = (typeof ALLOWED_METRICS_EVENTS)[number];
export type SharePosterVariant = (typeof ALLOWED_SHARE_VARIANTS)[number];
export type WishlistPriceTier = (typeof ALLOWED_PRICE_TIERS)[number];

export interface ValidatedMetricsEvent {
  event: MetricsEventName;
  sessionId: string;
  src: string;
  post: string;
  caseId: string;
  device: 'mobile' | 'desktop' | 'unknown';
  elapsedSec?: number;
  endingId?: string;
  endingType?: string;
  shareKind?: string;
  variant?: SharePosterVariant;
  priceTier?: WishlistPriceTier;
  ts: number;
}

export interface WishlistIntentSummary {
  total: number;
  uniqueSessions: number;
  byPriceTier: Record<WishlistPriceTier, number>;
}

export interface FunnelSummary {
  uv: number;
  counts: Record<FunnelStageEventName, number>;
  rawCounts: Record<FunnelStageEventName, number>;
  rates: {
    startRate: number;
    firstClashRate: number;
    within3MinClashRate: number;
    finishRate: number;
    shareRate: number;
  };
  avgFirstClashSec: number | null;
  medianFirstClashSec: number | null;
  devices: { mobile: number; desktop: number; unknown: number };
}

export interface MetricsSummaryResponse {
  ok: true;
  totals: FunnelSummary & {
    eventsCount: number;
    endings: Record<string, number>;
    shareKinds: Record<string, number>;
    shareVariants: Record<string, number>;
    wishlistIntent: WishlistIntentSummary;
  };
  wishlistIntent: WishlistIntentSummary;
  byChannel: Record<string, FunnelSummary>;
  byPost: Array<FunnelSummary & { post: string; channels: string[] }>;
  byCase: Array<FunnelSummary & { caseId: string; endings: Record<string, number> }>;
  persistence: {
    logPath: string | null;
    degraded: boolean;
    error?: string;
  };
  updatedAt: string | null;
}

export function validateMetricsEvent(
  raw: unknown,
  nowMs?: number
): { ok: true; event: ValidatedMetricsEvent } | { ok: false; reason: string };

export function authorizeMetricsRequest(
  req: { url?: string; headers?: Record<string, string | string[] | undefined> },
  env?: Record<string, string | undefined>
): { allowed: true; mode: 'open' | 'token' } | { allowed: false; reason: string };

export function createMetricsStore(options?: {
  logPath?: string | null;
  maxEventsPerMinutePerIp?: number;
  rateWindowMs?: number;
  maxSessions?: number;
  maxBuckets?: number;
  maxLogBytes?: number;
  now?: () => number;
}): {
  record: (
    raw: unknown,
    meta?: { ip?: string }
  ) =>
    | { ok: true; status: number; degraded: boolean; event: ValidatedMetricsEvent }
    | { ok: false; status: number; code: string; reason: string };
  getSummary: () => MetricsSummaryResponse;
  getStats: () => {
    totalEvents: number;
    uniqueSessions: number;
    persistenceDegraded: boolean;
    logPath: string | null;
  };
};
