/**
 * 《罗生门》自拟公案防刷限流与每日免费额度防护器
 * - 公用服务端 Key：每人每日免费 N=1 卷（可由 GENERATE_DAILY_LIMIT 配置）+ 同 IP 冷却 + 同 IP 单并发互斥 + 全局并发上限保护
 * - 玩家自带魔搭 / 阿里云百炼 API Key：直接绕过公用每日限额、冷却与公用并发池
 */

export function extractClientIp(req) {
  const xff = req?.headers?.['x-forwarded-for'] || req?.headers?.get?.('x-forwarded-for');
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  const realIp = req?.headers?.['x-real-ip'] || req?.headers?.get?.('x-real-ip');
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim();
  }
  const remote = req?.socket?.remoteAddress || req?.connection?.remoteAddress || 'unknown';
  return String(remote).replace(/^::ffff:/, '');
}

export function createGenerateRateLimiter(options = {}) {
  const windowMs = Number(options.windowMs ?? 60_000);
  const dailyLimit = Number(options.dailyLimit ?? 0); // >0 时启用每人每日免费上限（线上默认 1）
  const dailyWindowMs = Number(options.dailyWindowMs ?? 86_400_000);
  const maxGlobalConcurrent = Number(options.maxGlobalConcurrent ?? 3);
  const nowFn = typeof options.now === 'function' ? options.now : () => Date.now();

  /** @type {Map<string, number>} */
  const lastStartedAt = new Map();
  /** @type {Map<string, number[]>} */
  const dailyTimestamps = new Map();
  /** @type {Set<string>} */
  const inFlightIps = new Set();
  let globalInFlight = 0;

  function pruneExpired(now) {
    if (lastStartedAt.size >= 200) {
      for (const [ip, ts] of lastStartedAt.entries()) {
        if (now - ts >= windowMs && !inFlightIps.has(ip)) {
          lastStartedAt.delete(ip);
        }
      }
    }
    if (dailyTimestamps.size >= 200) {
      for (const [ip, list] of dailyTimestamps.entries()) {
        const kept = list.filter((ts) => now - ts < dailyWindowMs);
        if (kept.length === 0 && !inFlightIps.has(ip)) dailyTimestamps.delete(ip);
        else dailyTimestamps.set(ip, kept);
      }
    }
  }

  function acquire({ ip = 'unknown', hasUserApiKey = false } = {}) {
    if (hasUserApiKey) {
      return {
        allowed: true,
        bypassed: true,
        release: () => {},
      };
    }

    const clientIp = String(ip || 'unknown').trim() || 'unknown';
    const now = nowFn();
    pruneExpired(now);

    if (inFlightIps.has(clientIp)) {
      return {
        allowed: false,
        bypassed: false,
        code: 'IP_IN_FLIGHT',
        retryAfterSec: 5,
        reason: '你已有一卷正在起草中，请稍候片刻；或展开下方自定义密钥填入个人魔搭/百炼 Key 解锁并发。',
      };
    }

    // 每日免费额度检查（N=1 卷/人/日）
    let recentDaily = [];
    if (dailyLimit > 0) {
      recentDaily = (dailyTimestamps.get(clientIp) || []).filter((ts) => now - ts < dailyWindowMs);
      if (recentDaily.length >= dailyLimit) {
        const oldest = recentDaily[0];
        const retryAfterSec = Math.max(60, Math.ceil((dailyWindowMs - (now - oldest)) / 1000));
        const hoursLeft = Math.max(1, Math.ceil(retryAfterSec / 3600));
        return {
          allowed: false,
          bypassed: false,
          code: 'DAILY_LIMIT_REACHED',
          retryAfterSec,
          reason: `今日公用免费额度（每人每日 ${dailyLimit} 卷）已用完，约 ${hoursLeft} 小时后重置；展开下方填写个人魔搭或阿里云百炼 API Key 即可不限次继续创作。`,
        };
      }
    }

    const prev = lastStartedAt.get(clientIp);
    if (prev !== undefined && now - prev < windowMs) {
      const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - prev)) / 1000));
      return {
        allowed: false,
        bypassed: false,
        code: 'IP_RATE_LIMITED',
        retryAfterSec,
        reason: `公用算力冷却中，请 ${retryAfterSec} 秒后再试；或填写个人魔搭/百炼 API Key 直连。`,
      };
    }

    if (globalInFlight >= maxGlobalConcurrent) {
      return {
        allowed: false,
        bypassed: false,
        code: 'GLOBAL_BUSY',
        retryAfterSec: 10,
        reason: '当前同时拟卷人数较多，请 10 秒后再试；或填写个人魔搭/百炼 API Key 直连。',
      };
    }

    const prevRecord = prev;
    const dailyStamp = now;
    inFlightIps.add(clientIp);
    lastStartedAt.set(clientIp, now);
    if (dailyLimit > 0) {
      dailyTimestamps.set(clientIp, [...recentDaily, dailyStamp]);
    }
    globalInFlight += 1;

    let released = false;
    return {
      allowed: true,
      bypassed: false,
      release: ({ refundQuota = false } = {}) => {
        if (released) return;
        released = true;
        inFlightIps.delete(clientIp);
        globalInFlight = Math.max(0, globalInFlight - 1);
        if (refundQuota) {
          if (prevRecord === undefined) lastStartedAt.delete(clientIp);
          else lastStartedAt.set(clientIp, prevRecord);
          if (dailyLimit > 0) {
            const cur = dailyTimestamps.get(clientIp) || [];
            const idx = cur.lastIndexOf(dailyStamp);
            if (idx !== -1) cur.splice(idx, 1);
            if (cur.length === 0) dailyTimestamps.delete(clientIp);
            else dailyTimestamps.set(clientIp, cur);
          }
        } else {
          lastStartedAt.set(clientIp, Math.max(now, nowFn()));
        }
      },
    };
  }

  function getStats() {
    return {
      globalInFlight,
      inFlightIps: inFlightIps.size,
      trackedIps: lastStartedAt.size,
      windowMs,
      dailyLimit,
      dailyWindowMs,
      maxGlobalConcurrent,
    };
  }

  return { acquire, getStats };
}
