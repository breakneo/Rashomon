/**
 * Cloudflare Pages Function：POST /api/metrics/event（零 PII 归因漏斗安全转发与静默兜底）
 *
 * - 当站点部署于 Cloudflare Pages（如 rashomon.breakneo.cv）时，拦截 /api/metrics/event，
 *   防止静态托管将其回退到 SPA index.html 或抛出 404/405。
 * - 将合法的零 PII 埋点转发至上游收集端（默认 env.METRICS_UPSTREAM_URL 或魔搭主站），
 *   上游超时/异常时静默降级返回 202 JSON，绝不阻塞玩家游玩。
 */

const ALLOWED_EVENTS = new Set([
  'landing',
  'case_start',
  'first_clash_hit',
  'case_finish',
  'share_export',
  'wishlist_intent',
]);

const SESSION_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;

const EXACT_ALLOWED_ORIGINS = new Set([
  'https://rashomon.breakneo.cv',
  'https://rashomon.neostudio.cn',
  'https://neostudio.cn',
  'https://rickren-luoshengmen.ms.show',
  'https://modelscope.cn',
  'https://www.modelscope.cn',
]);

const DEFAULT_UPSTREAM_URL = 'https://rickren-luoshengmen.ms.show/api/metrics/event';

export function resolveAllowedCorsOrigin(originHeader) {
  if (typeof originHeader !== 'string') return null;
  const trimmed = originHeader.trim();
  if (!trimmed) return null;
  if (EXACT_ALLOWED_ORIGINS.has(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      (host === 'localhost' || host === '127.0.0.1')
    ) {
      return parsed.origin;
    }
    if (
      parsed.protocol === 'https:' &&
      (host.endsWith('.neostudio.cn') || host.endsWith('.ms.show'))
    ) {
      return parsed.origin;
    }
  } catch {
    return null;
  }
  return null;
}

function buildCorsHeaders(request) {
  const origin = resolveAllowedCorsOrigin(request?.headers?.get?.('origin') || '');
  if (!origin) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function jsonResponse(data, status, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

export async function onRequestOptions(context) {
  const cors = buildCorsHeaders(context?.request);
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store', ...cors } });
}

export async function onRequestPost(context) {
  const request = context?.request;
  const env = context?.env || {};
  const cors = buildCorsHeaders(request);

  let payload;
  try {
    const text = await request.text();
    if (!text || text.length > 8_192) {
      return jsonResponse({ ok: false, reason: '无效埋点请求体' }, 400, cors);
    }
    payload = JSON.parse(text);
  } catch {
    return jsonResponse({ ok: false, reason: 'JSON 解析失败' }, 400, cors);
  }

  if (
    !payload ||
    typeof payload !== 'object' ||
    Array.isArray(payload) ||
    !ALLOWED_EVENTS.has(String(payload.event || '').trim()) ||
    !SESSION_ID_RE.test(String(payload.sessionId || '').trim())
  ) {
    return jsonResponse({ ok: false, reason: '非法事件类型或匿名会话标识' }, 400, cors);
  }

  const upstream =
    typeof env.METRICS_UPSTREAM_URL === 'string' && env.METRICS_UPSTREAM_URL.trim()
      ? env.METRICS_UPSTREAM_URL.trim()
      : DEFAULT_UPSTREAM_URL;
  const disableForward = String(env.METRICS_DISABLE_FORWARD || '') === '1';

  let forwarded = false;
  if (!disableForward && /^https?:\/\//.test(upstream) && typeof fetch === 'function') {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 2500) : null;
    try {
      const originHeader = request?.headers?.get?.('origin') || 'https://rashomon.breakneo.cv';
      const upstreamRes = await fetch(upstream, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: originHeader,
        },
        body: JSON.stringify(payload),
        ...(controller ? { signal: controller.signal } : {}),
      });
      forwarded = upstreamRes.ok || upstreamRes.status === 202;
    } catch {
      forwarded = false;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  return jsonResponse({ ok: true, forwarded, degraded: !forwarded }, 202, cors);
}
