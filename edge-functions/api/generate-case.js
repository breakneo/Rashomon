/**
 * 腾讯云 EdgeOne Pages 边缘函数：POST /api/generate-case（与 Node 服务端共用核心生成、防死局校验与限流逻辑）
 */
import { generateCustomCase } from '../../server/caseGeneratorCore.mjs';
import { sanitizeAssetPool } from '../../server/assetPoolCore.mjs';
import { createGenerateRateLimiter, extractClientIp } from '../../server/rateLimiter.mjs';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const limiter = createGenerateRateLimiter({ windowMs: 60_000, dailyLimit: 1, maxGlobalConcurrent: 3 });

const reply = (data, status = 200, extraHeaders = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...CORS, ...extraHeaders },
  });

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS });
}

export async function onRequestPost(context) {
  const { request, env = {} } = context || {};
  let lease = null;
  try {
    const body = await request.json();
    const userKey = typeof body?.userApiKey === 'string' ? body.userApiKey.trim() : '';
    const hasUserApiKey = userKey.length >= 8;
    const ip = extractClientIp(request);
    lease = limiter.acquire({ ip, hasUserApiKey });
    if (!lease.allowed) {
      return reply(
        { ok: false, code: lease.code, retryAfterSec: lease.retryAfterSec, reason: lease.reason },
        429,
        { 'Retry-After': String(lease.retryAfterSec || 60) }
      );
    }

    const assetPool = sanitizeAssetPool(body?.assetPool);
    if (!assetPool) {
      lease.release?.({ refundQuota: true });
      return reply({ ok: false, code: 'EMPTY_ASSET_POOL', reason: '缺少动态素材池参数' }, 400);
    }

    const result = await generateCustomCase(body, env, { assetPool });
    if (!result.ok) {
      lease.release?.({ refundQuota: true });
    }
    return reply(result, result.status || (result.ok ? 200 : 500));
  } catch {
    lease?.release?.({ refundQuota: true });
    return reply({ ok: false, reason: '无效自拟公案请求' }, 400);
  } finally {
    lease?.release?.();
  }
}
