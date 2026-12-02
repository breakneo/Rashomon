export function extractClientIp(req: unknown): string;

export interface RateLimiterOptions {
  windowMs?: number;
  dailyLimit?: number;
  dailyWindowMs?: number;
  maxGlobalConcurrent?: number;
  now?: () => number;
}

export interface RateLimitAcquireResult {
  allowed: boolean;
  bypassed: boolean;
  code?: 'IP_IN_FLIGHT' | 'IP_RATE_LIMITED' | 'DAILY_LIMIT_REACHED' | 'GLOBAL_BUSY';
  retryAfterSec?: number;
  reason?: string;
  release?: (opts?: { refundQuota?: boolean }) => void;
}

export function createGenerateRateLimiter(options?: RateLimiterOptions): {
  acquire: (params?: { ip?: string; hasUserApiKey?: boolean }) => RateLimitAcquireResult;
  getStats: () => {
    globalInFlight: number;
    inFlightIps: number;
    trackedIps: number;
    windowMs: number;
    dailyLimit: number;
    dailyWindowMs: number;
    maxGlobalConcurrent: number;
  };
};
