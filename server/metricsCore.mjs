/**
 * 《罗生门》零第三方依赖、零 PII 轻量化全链路归因与 5 阶漏斗聚合引擎
 *
 * - 事件白名单：landing / case_start / first_clash_hit / case_finish / share_export
 * - 隐私安全：仅接收匿名随机 sessionId，不采集/不落盘任何 PII
 * - 防刷护栏：单 IP 滑动窗口限流 + 字段长度与字符白名单校验 + 内存会话上限保护
 * - 持久化兜底：追加写入可配置 JSONL 文件；若路径只读或不可写则优雅降级为纯内存聚合
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const FUNNEL_STAGE_EVENTS = Object.freeze([
  'landing',
  'case_start',
  'first_clash_hit',
  'case_finish',
  'share_export',
]);

export const ALLOWED_METRICS_EVENTS = Object.freeze([
  ...FUNNEL_STAGE_EVENTS,
  'wishlist_intent',
]);

export const ALLOWED_SHARE_VARIANTS = Object.freeze([
  'full',
  'ink_smear',
  'pure_seal',
  'ink_smear_pure_seal',
]);

export const ALLOWED_PRICE_TIERS = Object.freeze(['18', '28', '38', 'free_only']);

const FUNNEL_STAGE_SET = new Set(FUNNEL_STAGE_EVENTS);
const EVENT_SET = new Set(ALLOWED_METRICS_EVENTS);
const SHARE_VARIANT_SET = new Set(ALLOWED_SHARE_VARIANTS);
const PRICE_TIER_SET = new Set(ALLOWED_PRICE_TIERS);
const ALLOWED_DEVICES = new Set(['mobile', 'desktop', 'unknown']);

const SESSION_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const TOKEN_SAFE_RE = /[^a-zA-Z0-9_.-]/g;

function sanitizeToken(raw, fallback, maxLen) {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.trim().replace(TOKEN_SAFE_RE, '').slice(0, maxLen);
  return cleaned || fallback;
}

function normalizeDevice(raw) {
  if (typeof raw !== 'string') return 'unknown';
  const v = raw.trim().toLowerCase();
  return ALLOWED_DEVICES.has(v) ? v : 'unknown';
}

function roundRate(numerator, denominator) {
  if (!denominator || denominator <= 0) return 0;
  return Number((numerator / denominator).toFixed(4));
}

/**
 * 严格白名单校验并归一化单条漏斗埋点
 */
export function validateMetricsEvent(raw, nowMs = Date.now()) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, reason: 'payload 必须为 JSON 对象' };
  }

  const event = typeof raw.event === 'string' ? raw.event.trim() : '';
  if (!EVENT_SET.has(event)) {
    return { ok: false, reason: `不支持的事件类型: ${event || '(empty)'}` };
  }

  const sessionId = typeof raw.sessionId === 'string' ? raw.sessionId.trim() : '';
  if (!SESSION_ID_RE.test(sessionId)) {
    return { ok: false, reason: 'sessionId 缺失或格式非法（仅允许 1-64 位字母数字及 _-）' };
  }

  const src = sanitizeToken(raw.src, 'direct', 32);
  const post = sanitizeToken(raw.post, 'none', 64);
  const caseId = sanitizeToken(raw.caseId, '', 64);
  const device = normalizeDevice(raw.device);

  let elapsedSec = null;
  if (raw.elapsedSec !== undefined && raw.elapsedSec !== null && raw.elapsedSec !== '') {
    const n = Number(raw.elapsedSec);
    if (!Number.isFinite(n) || n < 0 || n > 86_400) {
      return { ok: false, reason: 'elapsedSec 须为 0-86400 之间的合法数值' };
    }
    elapsedSec = Number(n.toFixed(2));
  }

  const endingRaw = typeof raw.endingId === 'string' && raw.endingId.trim()
    ? raw.endingId
    : typeof raw.endingType === 'string'
      ? raw.endingType
      : '';
  const endingId = sanitizeToken(endingRaw, '', 32);
  const shareKind = sanitizeToken(raw.shareKind, '', 32);

  let variant = '';
  if (raw.variant !== undefined && raw.variant !== null && raw.variant !== '') {
    const cleanedVariant = typeof raw.variant === 'string' ? raw.variant.trim().toLowerCase() : '';
    if (!SHARE_VARIANT_SET.has(cleanedVariant)) {
      return { ok: false, reason: `不支持的分享图变体 variant: ${cleanedVariant || '(invalid)'}` };
    }
    variant = cleanedVariant;
  }

  let priceTier = '';
  if (event === 'wishlist_intent') {
    const cleanedTier = typeof raw.priceTier === 'string' ? raw.priceTier.trim().toLowerCase() : String(raw.priceTier ?? '').trim().toLowerCase();
    if (!PRICE_TIER_SET.has(cleanedTier)) {
      return { ok: false, reason: `wishlist_intent 需要合法的 priceTier（18 / 28 / 38 / free_only）` };
    }
    priceTier = cleanedTier;
  } else if (raw.priceTier !== undefined && raw.priceTier !== null && raw.priceTier !== '') {
    const cleanedTier = typeof raw.priceTier === 'string' ? raw.priceTier.trim().toLowerCase() : '';
    if (PRICE_TIER_SET.has(cleanedTier)) {
      priceTier = cleanedTier;
    }
  }

  const ts = Number.isFinite(Number(raw.ts)) && Number(raw.ts) > 1_577_836_800_000
    ? Math.trunc(Number(raw.ts))
    : nowMs;

  return {
    ok: true,
    event: {
      event,
      sessionId,
      src,
      post,
      caseId,
      device,
      ...(elapsedSec !== null ? { elapsedSec } : {}),
      ...(endingId ? { endingId, endingType: endingId } : {}),
      ...(shareKind ? { shareKind } : {}),
      ...(variant ? { variant } : {}),
      ...(priceTier ? { priceTier } : {}),
      ts,
    },
  };
}

function createWishlistBucket() {
  return {
    total: 0,
    sessions: new Set(),
    byPriceTier: {
      '18': 0,
      '28': 0,
      '38': 0,
      free_only: 0,
    },
  };
}

function createFunnelBucket() {
  return {
    sessions: new Set(),
    stages: {
      landing: new Set(),
      case_start: new Set(),
      first_clash_hit: new Set(),
      case_finish: new Set(),
      share_export: new Set(),
    },
    rawCounts: {
      landing: 0,
      case_start: 0,
      first_clash_hit: 0,
      case_finish: 0,
      share_export: 0,
    },
    devices: { mobile: new Set(), desktop: new Set(), unknown: new Set() },
    firstClashSecs: [],
    firstClashWithin3MinSessions: new Set(),
    endings: {},
    shareKinds: {},
    shareVariants: {},
    wishlistIntent: createWishlistBucket(),
    channels: new Set(),
  };
}

function applyEventToBucket(bucket, ev, maxSessions) {
  const canAddSession = bucket.sessions.size < maxSessions || bucket.sessions.has(ev.sessionId);
  if (canAddSession) {
    bucket.sessions.add(ev.sessionId);
    if (FUNNEL_STAGE_SET.has(ev.event)) {
      bucket.stages[ev.event].add(ev.sessionId);
    }
    if (bucket.devices[ev.device]) {
      bucket.devices[ev.device].add(ev.sessionId);
    }
  }
  if (FUNNEL_STAGE_SET.has(ev.event)) {
    bucket.rawCounts[ev.event] += 1;
  }
  bucket.channels.add(ev.src);

  if (ev.event === 'first_clash_hit' && typeof ev.elapsedSec === 'number') {
    if (bucket.firstClashSecs.length < maxSessions) {
      bucket.firstClashSecs.push(ev.elapsedSec);
    }
    if (ev.elapsedSec <= 180 && canAddSession) {
      bucket.firstClashWithin3MinSessions.add(ev.sessionId);
    }
  }

  if (ev.event === 'case_finish' && ev.endingId) {
    bucket.endings[ev.endingId] = (bucket.endings[ev.endingId] || 0) + 1;
  }

  if (ev.event === 'share_export') {
    if (ev.shareKind) {
      bucket.shareKinds[ev.shareKind] = (bucket.shareKinds[ev.shareKind] || 0) + 1;
    }
    if (ev.variant) {
      bucket.shareVariants[ev.variant] = (bucket.shareVariants[ev.variant] || 0) + 1;
    }
  }

  if (ev.event === 'wishlist_intent' && ev.priceTier) {
    bucket.wishlistIntent.total += 1;
    if (bucket.wishlistIntent.sessions.size < maxSessions || bucket.wishlistIntent.sessions.has(ev.sessionId)) {
      bucket.wishlistIntent.sessions.add(ev.sessionId);
    }
    if (Object.prototype.hasOwnProperty.call(bucket.wishlistIntent.byPriceTier, ev.priceTier)) {
      bucket.wishlistIntent.byPriceTier[ev.priceTier] += 1;
    }
  }
}

function summarizeBucket(bucket) {
  const landing = bucket.stages.landing.size;
  const caseStart = bucket.stages.case_start.size;
  const firstClashHit = bucket.stages.first_clash_hit.size;
  const caseFinish = bucket.stages.case_finish.size;
  const shareExport = bucket.stages.share_export.size;

  const avgFirstClashSec = bucket.firstClashSecs.length > 0
    ? Number((bucket.firstClashSecs.reduce((sum, v) => sum + v, 0) / bucket.firstClashSecs.length).toFixed(1))
    : null;

  let medianFirstClashSec = null;
  if (bucket.firstClashSecs.length > 0) {
    const sorted = [...bucket.firstClashSecs].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    medianFirstClashSec = sorted.length % 2 === 1
      ? Number(sorted[mid].toFixed(1))
      : Number(((sorted[mid - 1] + sorted[mid]) / 2).toFixed(1));
  }

  return {
    uv: bucket.sessions.size,
    counts: {
      landing,
      case_start: caseStart,
      first_clash_hit: firstClashHit,
      case_finish: caseFinish,
      share_export: shareExport,
    },
    rawCounts: { ...bucket.rawCounts },
    rates: {
      startRate: roundRate(caseStart, landing),
      firstClashRate: roundRate(firstClashHit, caseStart),
      within3MinClashRate: roundRate(bucket.firstClashWithin3MinSessions.size, caseStart),
      finishRate: roundRate(caseFinish, caseStart),
      shareRate: roundRate(shareExport, caseFinish),
    },
    avgFirstClashSec,
    medianFirstClashSec,
    devices: {
      mobile: bucket.devices.mobile.size,
      desktop: bucket.devices.desktop.size,
      unknown: bucket.devices.unknown.size,
    },
  };
}

/**
 * 鉴权检查：仅当配置了 METRICS_TOKEN 时要求匹配 ?token= 或 Authorization: Bearer
 */
export function authorizeMetricsRequest(req, env = process.env) {
  const expected = typeof env?.METRICS_TOKEN === 'string' ? env.METRICS_TOKEN.trim() : '';
  if (!expected) {
    return { allowed: true, mode: 'open' };
  }

  let candidate = '';
  const authHeader = req?.headers?.authorization || req?.headers?.Authorization || '';
  if (typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')) {
    candidate = authHeader.slice(7).trim();
  }
  if (!candidate && typeof req?.url === 'string') {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      candidate = (parsed.searchParams.get('token') || '').trim();
    } catch {
      // 忽略非法 URL
    }
  }

  if (!candidate) {
    return { allowed: false, reason: '需要提供有效的 METRICS_TOKEN（?token= 或 Authorization: Bearer）' };
  }

  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(candidate, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { allowed: false, reason: 'METRICS_TOKEN 校验未通过' };
  }
  return { allowed: true, mode: 'token' };
}

/**
 * 创建归因埋点存储与实时聚合实例
 */
export function createMetricsStore(options = {}) {
  const logPath = options.logPath === null
    ? null
    : String(options.logPath || process.env.METRICS_LOG_PATH || path.join(os.tmpdir(), 'rashomon_metrics.jsonl'));
  const maxEventsPerMinutePerIp = Number(options.maxEventsPerMinutePerIp ?? 120);
  const rateWindowMs = Number(options.rateWindowMs ?? 60_000);
  const maxSessions = Number(options.maxSessions ?? 50_000);
  const maxBuckets = Number(options.maxBuckets ?? 2_000);
  const maxLogBytes = Number(options.maxLogBytes ?? 25 * 1024 * 1024);
  const nowFn = typeof options.now === 'function' ? options.now : () => Date.now();

  const totalBucket = createFunnelBucket();
  /** @type {Map<string, ReturnType<typeof createFunnelBucket>>} */
  const channelBuckets = new Map();
  /** @type {Map<string, ReturnType<typeof createFunnelBucket>>} */
  const postBuckets = new Map();
  /** @type {Map<string, ReturnType<typeof createFunnelBucket>>} */
  const caseBuckets = new Map();
  /** @type {Map<string, number[]>} */
  const ipHits = new Map();

  let totalEvents = 0;
  let persistenceDegraded = logPath === null;
  let persistenceError = null;
  let lastEventAt = null;

  function getOrCreate(map, key) {
    let bucket = map.get(key);
    if (!bucket) {
      if (map.size >= maxBuckets) return null;
      bucket = createFunnelBucket();
      map.set(key, bucket);
    }
    return bucket;
  }

  function ingestValidated(ev) {
    totalEvents += 1;
    lastEventAt = ev.ts;

    applyEventToBucket(totalBucket, ev, maxSessions);

    const chBucket = getOrCreate(channelBuckets, ev.src);
    if (chBucket) applyEventToBucket(chBucket, ev, maxSessions);

    const postBucket = getOrCreate(postBuckets, ev.post);
    if (postBucket) applyEventToBucket(postBucket, ev, maxSessions);

    if (ev.caseId) {
      const caseBucket = getOrCreate(caseBuckets, ev.caseId);
      if (caseBucket) applyEventToBucket(caseBucket, ev, maxSessions);
    }
  }

  // 启动时若已有 JSONL 历史文件则回放恢复内存聚合
  if (logPath) {
    try {
      if (fs.existsSync(logPath)) {
        const stat = fs.statSync(logPath);
        if (stat.isFile() && stat.size <= maxLogBytes) {
          const content = fs.readFileSync(logPath, 'utf8');
          for (const line of content.split(/\r?\n/)) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            try {
              const parsed = JSON.parse(trimmed);
              const validated = validateMetricsEvent(parsed, parsed?.ts || nowFn());
              if (validated.ok) {
                ingestValidated(validated.event);
              }
            } catch {
              // 忽略损坏单行，不阻断启动
            }
          }
        }
      }
    } catch (err) {
      persistenceDegraded = true;
      persistenceError = err instanceof Error ? err.message : String(err);
    }
  }

  function checkRateLimit(ip, now) {
    if (maxEventsPerMinutePerIp <= 0) return true;
    const key = String(ip || 'unknown').trim() || 'unknown';
    if (ipHits.size >= 2_000) {
      for (const [k, list] of ipHits.entries()) {
        const kept = list.filter((ts) => now - ts < rateWindowMs);
        if (kept.length === 0) ipHits.delete(k);
        else ipHits.set(k, kept);
      }
    }
    const recent = (ipHits.get(key) || []).filter((ts) => now - ts < rateWindowMs);
    if (recent.length >= maxEventsPerMinutePerIp) {
      ipHits.set(key, recent);
      return false;
    }
    recent.push(now);
    ipHits.set(key, recent);
    return true;
  }

  function persistLine(ev) {
    if (!logPath || persistenceDegraded) return;
    try {
      const dir = path.dirname(logPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      if (fs.existsSync(logPath) && fs.statSync(logPath).size >= maxLogBytes) {
        persistenceDegraded = true;
        persistenceError = 'metrics log file reached size cap; switched to in-memory mode';
        return;
      }
      fs.appendFileSync(logPath, `${JSON.stringify(ev)}\n`, 'utf8');
    } catch (err) {
      persistenceDegraded = true;
      persistenceError = err instanceof Error ? err.message : String(err);
    }
  }

  function record(raw, meta = {}) {
    const now = nowFn();
    if (!checkRateLimit(meta.ip, now)) {
      return {
        ok: false,
        status: 429,
        code: 'RATE_LIMITED',
        reason: '埋点上报频率超限，请稍后再试',
      };
    }

    const validated = validateMetricsEvent(raw, now);
    if (!validated.ok) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_EVENT',
        reason: validated.reason,
      };
    }

    ingestValidated(validated.event);
    persistLine(validated.event);

    return {
      ok: true,
      status: 202,
      degraded: persistenceDegraded,
      event: validated.event,
    };
  }

  function getSummary() {
    const totalsSummary = summarizeBucket(totalBucket);

    const byChannel = {};
    for (const [src, bucket] of [...channelBuckets.entries()].sort(
      (a, b) => b[1].stages.case_start.size - a[1].stages.case_start.size || b[1].sessions.size - a[1].sessions.size
    )) {
      byChannel[src] = summarizeBucket(bucket);
    }

    const byPost = [...postBuckets.entries()]
      .map(([post, bucket]) => ({
        post,
        channels: [...bucket.channels].sort(),
        ...summarizeBucket(bucket),
      }))
      .sort(
        (a, b) =>
          b.counts.case_start - a.counts.case_start ||
          b.uv - a.uv ||
          b.counts.share_export - a.counts.share_export ||
          a.post.localeCompare(b.post)
      );

    const byCase = [...caseBuckets.entries()]
      .map(([caseId, bucket]) => ({
        caseId,
        ...summarizeBucket(bucket),
        endings: { ...bucket.endings },
      }))
      .sort(
        (a, b) =>
          b.counts.case_start - a.counts.case_start ||
          b.rates.finishRate - a.rates.finishRate ||
          b.uv - a.uv ||
          a.caseId.localeCompare(b.caseId)
      );

    const wishlistIntentSummary = {
      total: totalBucket.wishlistIntent.total,
      uniqueSessions: totalBucket.wishlistIntent.sessions.size,
      byPriceTier: { ...totalBucket.wishlistIntent.byPriceTier },
    };

    return {
      ok: true,
      totals: {
        ...totalsSummary,
        eventsCount: totalEvents,
        endings: { ...totalBucket.endings },
        shareKinds: { ...totalBucket.shareKinds },
        shareVariants: { ...totalBucket.shareVariants },
        wishlistIntent: wishlistIntentSummary,
      },
      wishlistIntent: wishlistIntentSummary,
      byChannel,
      byPost,
      byCase,
      persistence: {
        logPath,
        degraded: persistenceDegraded,
        ...(persistenceError ? { error: persistenceError } : {}),
      },
      updatedAt: lastEventAt ? new Date(lastEventAt).toISOString() : null,
    };
  }

  return {
    record,
    getSummary,
    getStats: () => ({
      totalEvents,
      uniqueSessions: totalBucket.sessions.size,
      persistenceDegraded,
      logPath,
    }),
  };
}
