/**
 * 《罗生门》前端零 PII 归因与 5 阶漏斗埋点客户端
 *
 * - URL 参数解析：?src=<channel>&post=<postId>&case=<caseId>（兼容 utm_source / utm_campaign）
 * - 匿名会话：仅存随机匿名 sessionId 与归因参数于 sessionStorage，绝不采集任何 PII
 * - 静默容错：优先 navigator.sendBeacon，降级 keepalive fetch；失败静默忽略，绝不阻塞游玩
 */

export type MetricsEventName =
  | 'landing'
  | 'case_start'
  | 'first_clash_hit'
  | 'case_finish'
  | 'share_export'
  | 'wishlist_intent';

export type SharePosterVariant = 'full' | 'ink_smear' | 'pure_seal' | 'ink_smear_pure_seal';
export type WishlistPriceTier = '18' | '28' | '38' | 'free_only';

export type DeviceKind = 'mobile' | 'desktop';

export interface ParsedSearchAttribution {
  src: string;
  post: string;
  hasExplicitSrc: boolean;
  hasExplicitPost: boolean;
  rawCase: string;
}

export interface SessionAttribution {
  sessionId: string;
  src: string;
  post: string;
}

export interface TrackEventPayload {
  caseId?: string;
  device?: DeviceKind;
  elapsedSec?: number;
  endingId?: string;
  endingType?: string;
  shareKind?: 'poster_png' | 'text_card';
  variant?: SharePosterVariant;
  priceTier?: WishlistPriceTier;
}

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const STORAGE_SESSION_KEY = 'rashomon_metrics_sid';
const STORAGE_ATTR_KEY = 'rashomon_metrics_attr';
const TOKEN_STRIP_RE = /[^a-zA-Z0-9_.-]/g;

let memorySessionId = '';
let memoryAttribution: { src: string; post: string } | null = null;

function sanitizeToken(raw: string | null | undefined, fallback: string, maxLen: number): string {
  if (!raw) return fallback;
  const cleaned = raw.trim().replace(TOKEN_STRIP_RE, '').slice(0, maxLen);
  return cleaned || fallback;
}

function getSafeStorage(override?: StorageLike | null): StorageLike | null {
  if (override !== undefined) return override;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage;
    }
  } catch {
    // 隐私模式或受限 iframe 下忽略
  }
  return null;
}

function generateAnonymousSessionId(): string {
  const tsPart = Date.now().toString(36);
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(8);
      crypto.getRandomValues(bytes);
      const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
      return `rs_${tsPart}_${hex}`;
    }
  } catch {
    // 降级到 Math.random
  }
  const rnd = Math.random().toString(36).slice(2, 12);
  return `rs_${tsPart}_${rnd}`;
}

/**
 * 解析 URL 查询参数中的归因字段（兼容 utm_source / utm_campaign 兜底）
 */
export function parseAttributionFromSearch(search: string): ParsedSearchAttribution {
  const empty: ParsedSearchAttribution = {
    src: 'direct',
    post: 'none',
    hasExplicitSrc: false,
    hasExplicitPost: false,
    rawCase: '',
  };
  if (!search) return empty;
  try {
    const params = new URLSearchParams(search);
    const rawSrc = params.get('src') || params.get('utm_source');
    const rawPost = params.get('post') || params.get('utm_campaign');
    const rawCase = (params.get('case') || '').trim();
    const cleanedSrc = sanitizeToken(rawSrc, '', 32);
    const cleanedPost = sanitizeToken(rawPost, '', 64);
    return {
      src: cleanedSrc || 'direct',
      post: cleanedPost || 'none',
      hasExplicitSrc: Boolean(cleanedSrc),
      hasExplicitPost: Boolean(cleanedPost),
      rawCase,
    };
  } catch {
    return empty;
  }
}

/**
 * 解析 ?case=<caseId> 直达卷宗 ID（支持精确匹配与下划线/短横线归一化，如 zhuying_fusheng -> zhuying-fusheng）
 * 参数缺失或非法时返回 null，由调用方静默回退默认首页流程
 */
export function resolveDirectCaseId(
  search: string,
  playableCaseIds: Iterable<string>
): string | null {
  if (!search) return null;
  try {
    const params = new URLSearchParams(search);
    const raw = (params.get('case') || '').trim();
    if (!raw) return null;

    const canonicalList = Array.from(playableCaseIds);
    if (canonicalList.includes(raw)) return raw;

    const normalizedTarget = raw.toLowerCase().replace(/_/g, '-');
    for (const id of canonicalList) {
      if (id.toLowerCase() === raw.toLowerCase()) return id;
      if (id.toLowerCase().replace(/_/g, '-') === normalizedTarget) return id;
    }
  } catch {
    // 忽略非法查询串
  }
  return null;
}

export function getOrCreateSessionId(storageOverride?: StorageLike | null): string {
  const storage = getSafeStorage(storageOverride);
  if (storage) {
    try {
      const existing = storage.getItem(STORAGE_SESSION_KEY);
      if (existing && /^[a-zA-Z0-9_-]{1,64}$/.test(existing)) {
        memorySessionId = existing;
        return existing;
      }
    } catch {
      // 忽略读取异常
    }
  }
  if (!memorySessionId) {
    memorySessionId = generateAnonymousSessionId();
  }
  if (storage) {
    try {
      storage.setItem(STORAGE_SESSION_KEY, memorySessionId);
    } catch {
      // 忽略写入异常
    }
  }
  return memorySessionId;
}

export function getSessionAttribution(
  search?: string,
  storageOverride?: StorageLike | null
): SessionAttribution {
  const storage = getSafeStorage(storageOverride);
  const sessionId = getOrCreateSessionId(storage);
  const currentSearch =
    search !== undefined ? search : typeof window !== 'undefined' ? window.location.search : '';
  const parsed = parseAttributionFromSearch(currentSearch);

  let persisted: { src: string; post: string } | null = memoryAttribution;
  if (storage) {
    try {
      const raw = storage.getItem(STORAGE_ATTR_KEY);
      if (raw) {
        const obj = JSON.parse(raw) as Partial<{ src: string; post: string }>;
        persisted = {
          src: sanitizeToken(obj?.src, 'direct', 32),
          post: sanitizeToken(obj?.post, 'none', 64),
        };
      }
    } catch {
      // 忽略损坏缓存
    }
  }

  const next = {
    src: parsed.hasExplicitSrc ? parsed.src : persisted?.src || 'direct',
    post: parsed.hasExplicitPost ? parsed.post : persisted?.post || 'none',
  };
  memoryAttribution = next;

  if (storage) {
    try {
      storage.setItem(STORAGE_ATTR_KEY, JSON.stringify(next));
    } catch {
      // 忽略写入异常
    }
  }

  return { sessionId, ...next };
}

export function detectDevice(): DeviceKind {
  if (typeof window === 'undefined') return 'desktop';
  const narrow = typeof window.innerWidth === 'number' && window.innerWidth > 0 && window.innerWidth <= 820;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const mobileUa = /Android|iPhone|iPad|iPod|Mobile|MicroMessenger|WeChat/i.test(ua);
  return narrow || mobileUa ? 'mobile' : 'desktop';
}

/**
 * 解析埋点上报目标地址：优先读取构建注入的 VITE_METRICS_ENDPOINT，默认回退同源 /api/metrics/event
 */
export function resolveMetricsEndpoint(overrideEndpoint?: string): string {
  const fromOverride = typeof overrideEndpoint === 'string' ? overrideEndpoint.trim() : '';
  if (fromOverride) return fromOverride;
  try {
    const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    const configured = typeof metaEnv?.VITE_METRICS_ENDPOINT === 'string' ? metaEnv.VITE_METRICS_ENDPOINT.trim() : '';
    if (configured) return configured;
  } catch {
    // 非 Vite 环境静默回退同源
  }
  return '/api/metrics/event';
}

function isCrossOriginEndpoint(endpoint: string): boolean {
  if (!/^https?:\/\//i.test(endpoint)) return false;
  if (typeof window === 'undefined' || !window.location?.origin) return true;
  try {
    return new URL(endpoint).origin !== window.location.origin;
  } catch {
    return false;
  }
}

/**
 * 异步上报 5 阶漏斗及零 PII 意愿事件（失败静默忽略，绝不抛异常或阻塞主流程）
 */
export function trackMetricsEvent(
  event: MetricsEventName,
  payload: TrackEventPayload = {}
): void {
  if (typeof window === 'undefined') return;
  try {
    const attr = getSessionAttribution();
    const body = JSON.stringify({
      event,
      sessionId: attr.sessionId,
      src: attr.src,
      post: attr.post,
      caseId: payload.caseId || '',
      device: payload.device || detectDevice(),
      ...(typeof payload.elapsedSec === 'number' && Number.isFinite(payload.elapsedSec)
        ? { elapsedSec: Math.max(0, Number(payload.elapsedSec.toFixed(2))) }
        : {}),
      ...(payload.endingId ? { endingId: payload.endingId, endingType: payload.endingType || payload.endingId } : {}),
      ...(payload.shareKind ? { shareKind: payload.shareKind } : {}),
      ...(payload.variant ? { variant: payload.variant } : {}),
      ...(payload.priceTier ? { priceTier: payload.priceTier } : {}),
      ts: Date.now(),
    });

    const endpoint = resolveMetricsEndpoint();
    const crossOrigin = isCrossOriginEndpoint(endpoint);

    if (!crossOrigin && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const sent = navigator.sendBeacon(endpoint, new Blob([body], { type: 'application/json' }));
      if (sent) return;
    }

    if (typeof fetch === 'function') {
      void fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: true,
        ...(crossOrigin ? { mode: 'cors' as const } : {}),
      }).catch(() => {
        // 静默忽略网络异常
      });
    }
  } catch {
    // 绝不阻塞游玩
  }
}

export function __resetMetricsClientForTest(): void {
  memorySessionId = '';
  memoryAttribution = null;
}
