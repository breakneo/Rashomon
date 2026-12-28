/**
 * 《罗生门》Node 服务（魔搭创空间 Docker，监听 7860）
 * 1) 托管 dist/ 静态资源（含美术与预录音频素材，支持 GET/HEAD 与分级缓存）
 * 2) /api/clash 安全转发魔搭 / 阿里云百炼 API-Inference（密钥只在服务端或玩家内存）
 * 3) /api/generate-case 两阶段自拟公案生成与防死局图校验（每人每日 1 卷公用免费额度，自带 Key 绕过）
 * 4) /api/asr 转发语音识别（魔搭免费 Qwen3-ASR / 可选百炼密钥）
 * 5) /api/tts 转发或降级 NPC 分角色配音（官方卷宗使用本地预录 MP3）
 * 6) /api/metrics/event & /api/metrics/summary 零 PII 归因漏斗采集与复盘看板 API
 */

import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { generateClash, DEFAULT_MODEL } from './clashCore.mjs';
import { judgeReverseTurn } from './reverseCore.mjs';
import { transcribeAudio, synthesizeSpeech, base64ToUint8 } from './audioCore.mjs';
import { generateCustomCase } from './caseGeneratorCore.mjs';
import { sanitizeAssetPool } from './assetPoolCore.mjs';
import { loadServerAssetPool } from './serverAssetPool.mjs';
import { createGenerateRateLimiter, extractClientIp } from './rateLimiter.mjs';
import { authorizeMetricsRequest, createMetricsStore } from './metricsCore.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.resolve(ROOT, 'dist');

// 轻量加载项目根目录 .env（仅补全未设置的环境变量）
const envFile = path.join(ROOT, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
    if (key && !(key in process.env)) process.env[key] = val;
  }
}

// 本地测试专用开关：未配置魔搭密钥且显式开启 LOCAL_GEMINI_ULTRA=1 时，读取本机 Google AI Ultra 订阅密钥
if (process.env.LOCAL_GEMINI_ULTRA === '1' && !process.env.MODELSCOPE_API_KEY && !process.env.GEMINI_API_KEY) {
  const localGeminiKeyPath = path.join(os.homedir(), '.config', 'gemini', 'api_key');
  if (fs.existsSync(localGeminiKeyPath)) {
    const localKey = fs.readFileSync(localGeminiKeyPath, 'utf8').trim();
    if (localKey) {
      process.env.GEMINI_API_KEY = localKey;
      process.env.GEMINI_CASE_MODEL = process.env.GEMINI_CASE_MODEL || 'gemini-4-hydrogen';
      process.env.GEMINI_THINKING_LEVEL = process.env.GEMINI_THINKING_LEVEL || 'HIGH';
    }
  }
}

const PORT = Number(process.env.PORT || 7860);
const GENERATE_WINDOW_MS = Number(process.env.GENERATE_RATE_WINDOW_MS || 60_000);
const GENERATE_DAILY_LIMIT = Number(process.env.GENERATE_DAILY_LIMIT ?? 1);
const generateRateLimiter = createGenerateRateLimiter({
  windowMs: GENERATE_WINDOW_MS,
  dailyLimit: GENERATE_DAILY_LIMIT,
  maxGlobalConcurrent: Number(process.env.GENERATE_MAX_CONCURRENT || 3),
});

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

const EXACT_METRICS_CORS_ORIGINS = new Set([
  'https://rashomon.breakneo.cv',
  'https://rashomon.neostudio.cn',
  'https://neostudio.cn',
  'https://rickren-luoshengmen.ms.show',
  'https://modelscope.cn',
  'https://www.modelscope.cn',
]);

/**
 * 严格白名单校验 /api/metrics/event 跨域 Origin（绝不使用宽泛 *）
 */
export function resolveMetricsCorsOrigin(originHeader) {
  if (typeof originHeader !== 'string') return null;
  const trimmed = originHeader.trim();
  if (!trimmed) return null;
  if (EXACT_METRICS_CORS_ORIGINS.has(trimmed)) return trimmed;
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

function buildMetricsCorsHeaders(req) {
  const allowedOrigin = resolveMetricsCorsOrigin(req.headers?.origin);
  if (!allowedOrigin) return {};
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

const json = (res, status, data, extraHeaders = {}) => {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(JSON.stringify(data));
};

const readBody = (req, maxBytes = 100_000) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (c) => {
      total += c.length;
      if (total > maxBytes) {
        reject(new Error('too large'));
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });

const COMPRESSIBLE_EXTS = new Set(['.html', '.js', '.css', '.svg', '.json', '.txt', '.xml']);

function createStaticHandler(distDir) {
  const gzipCache = new Map();

  return function serveStatic(req, res) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' });
      return res.end();
    }
    let urlPath = '/';
    try {
      urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    } catch {
      res.writeHead(400);
      return res.end();
    }
    let file = path.join(distDir, urlPath === '/' ? 'index.html' : urlPath);
    if (!file.startsWith(distDir)) {
      res.writeHead(403);
      return res.end();
    }
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(distDir, 'index.html');
    if (!fs.existsSync(file)) {
      res.writeHead(404);
      return res.end(req.method === 'HEAD' ? undefined : '请先运行 npm run build');
    }
    const stat = fs.statSync(file);
    const ext = path.extname(file);
    const isHashedAsset = /\/assets\//.test(file);
    const isStaticFont = /\/fonts\//.test(file);
    const isVersionedMedia = (/\/art\//.test(file) || /\/audio\//.test(file)) && /[?&]v=/.test(req.url || '');
    const cacheControl = isHashedAsset
      ? 'public, max-age=604800, immutable'
      : isStaticFont
        ? 'public, max-age=604800'
        : isVersionedMedia
          ? 'public, max-age=86400'
          : 'no-cache';

    const acceptEncoding = String(req.headers?.['accept-encoding'] || '');
    const shouldGzip = COMPRESSIBLE_EXTS.has(ext) && stat.size >= 1024 && /\bgzip\b/i.test(acceptEncoding);

    if (shouldGzip) {
      const cacheKey = `${file}:${stat.mtimeMs}:${stat.size}`;
      let gzBuf = gzipCache.get(cacheKey);
      if (!gzBuf) {
        gzBuf = zlib.gzipSync(fs.readFileSync(file), { level: 6 });
        if (gzipCache.size > 128) gzipCache.clear();
        gzipCache.set(cacheKey, gzBuf);
      }
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Content-Encoding': 'gzip',
        'Content-Length': String(gzBuf.length),
        'Cache-Control': cacheControl,
        Vary: 'Accept-Encoding',
      });
      if (req.method === 'HEAD') {
        return res.end();
      }
      return res.end(gzBuf);
    }

    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': String(stat.size),
      'Cache-Control': cacheControl,
    });
    if (req.method === 'HEAD') {
      return res.end();
    }
    fs.createReadStream(file).pipe(res);
  };
}

export function createAppServer(options = {}) {
  const env = options.env || process.env;
  const distDir = options.distDir || DIST;
  const metricsStore =
    options.metricsStore ||
    createMetricsStore({
      logPath: env.METRICS_LOG_PATH || path.join(os.tmpdir(), 'rashomon_metrics.jsonl'),
      maxEventsPerMinutePerIp: Number(env.METRICS_RATE_LIMIT_PER_MIN || 120),
    });
  const serveStatic = createStaticHandler(distDir);

  return http.createServer(async (req, res) => {
    const urlPath = (req.url || '/').split('?')[0];
    if ((req.method === 'GET' || req.method === 'HEAD') && urlPath === '/api/health') {
      const hasDash = Boolean(env.DASHSCOPE_API_KEY);
      const hasMsKey = Boolean(env.MODELSCOPE_API_KEY);
      const hasGeminiKey = !hasMsKey && Boolean(env.GEMINI_API_KEY);
      const activeModel = hasMsKey
        ? env.MODELSCOPE_MODEL || DEFAULT_MODEL
        : hasGeminiKey
          ? `${env.GEMINI_CASE_MODEL || 'gemini-4-hydrogen'} (${String(env.GEMINI_THINKING_LEVEL || 'HIGH').toUpperCase()} · 本地测试)`
          : env.MODELSCOPE_MODEL || DEFAULT_MODEL;
      const payload = JSON.stringify({
        ok: true,
        hasServerApiKey: hasMsKey || hasGeminiKey,
        modelName: activeModel,
        llmProvider: hasMsKey ? 'modelscope' : hasGeminiKey ? 'google-ai-ultra-local' : 'none',
        hasDashScopeKey: hasDash,
        hasLocalTts: false,
        asrProvider: hasDash ? 'dashscope-qwen3-asr' : 'modelscope-qwen3-asr',
        ttsProvider: 'static-gemini-tts',
        supportsCustomCase: true,
        generateRateLimitSec: Math.round(GENERATE_WINDOW_MS / 1000),
        dailyFreeLimit: GENERATE_DAILY_LIMIT,
      });
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': String(Buffer.byteLength(payload)),
        'Cache-Control': 'no-store',
      });
      return res.end(req.method === 'HEAD' ? undefined : payload);
    }
    if (req.method === 'OPTIONS' && urlPath === '/api/metrics/event') {
      const corsHeaders = buildMetricsCorsHeaders(req);
      res.writeHead(204, { 'Cache-Control': 'no-store', ...corsHeaders });
      return res.end();
    }
    if (req.method === 'POST' && urlPath === '/api/metrics/event') {
      const corsHeaders = buildMetricsCorsHeaders(req);
      try {
        const raw = (await readBody(req, 8_192)).toString('utf8');
        const body = JSON.parse(raw || '{}');
        const clientIp = extractClientIp(req);
        const result = metricsStore.record(body, { ip: clientIp });
        if (!result.ok) {
          return json(
            res,
            result.status || 400,
            {
              ok: false,
              code: result.code,
              reason: result.reason,
            },
            corsHeaders
          );
        }
        return json(res, 202, { ok: true, degraded: result.degraded }, corsHeaders);
      } catch (err) {
        const tooBig = err && typeof err === 'object' && 'message' in err && err.message === 'too large';
        return json(
          res,
          tooBig ? 413 : 400,
          {
            ok: false,
            reason: tooBig ? '埋点请求体过大' : '无效埋点请求',
          },
          corsHeaders
        );
      }
    }
    if (req.method === 'GET' && urlPath === '/api/metrics/summary') {
      const auth = authorizeMetricsRequest(req, env);
      if (!auth.allowed) {
        return json(res, 401, { ok: false, reason: auth.reason });
      }
      return json(res, 200, metricsStore.getSummary());
    }
    if (req.method === 'POST' && urlPath === '/api/generate-case') {
      let lease = null;
      try {
        const raw = (await readBody(req, 200_000)).toString('utf8');
        const body = JSON.parse(raw || '{}');
        const userKey = typeof body.userApiKey === 'string' ? body.userApiKey.trim() : '';
        const hasUserApiKey = userKey.length >= 8;
        const clientIp = extractClientIp(req);
        lease = generateRateLimiter.acquire({ ip: clientIp, hasUserApiKey });
        if (!lease.allowed) {
          res.writeHead(429, {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            'Retry-After': String(lease.retryAfterSec || 60),
          });
          return res.end(
            JSON.stringify({
              ok: false,
              code: lease.code,
              retryAfterSec: lease.retryAfterSec,
              reason: lease.reason,
            })
          );
        }

        const assetPool = sanitizeAssetPool(body.assetPool) || loadServerAssetPool();
        const result = await generateCustomCase(body, env, { assetPool });
        // 生成失败不扣减玩家今日免费额度
        if (!result.ok) {
          lease.release?.({ refundQuota: true });
        }
        return json(res, result.status || (result.ok ? 200 : 500), result);
      } catch (err) {
        lease?.release?.({ refundQuota: true });
        const tooBig = err && typeof err === 'object' && 'message' in err && err.message === 'too large';
        return json(res, tooBig ? 413 : 400, { ok: false, reason: tooBig ? '请求体过大' : '无效自拟公案请求' });
      } finally {
        lease?.release?.();
      }
    }
    if (req.method === 'POST' && urlPath === '/api/clash') {
      try {
        const raw = (await readBody(req, 100_000)).toString('utf8');
        const body = JSON.parse(raw || '{}');
        return json(res, 200, await generateClash(body, env));
      } catch {
        return json(res, 400, { ok: false, reason: '无效请求' });
      }
    }
    if (req.method === 'POST' && urlPath === '/api/reverse-turn') {
      try {
        const raw = (await readBody(req, 100_000)).toString('utf8');
        const body = JSON.parse(raw || '{}');
        return json(res, 200, await judgeReverseTurn(body, env));
      } catch {
        return json(res, 400, { ok: false, reason: '无效逆向推演请求' });
      }
    }
    if (req.method === 'POST' && urlPath === '/api/asr') {
      try {
        const ct = String(req.headers['content-type'] || '');
        if (ct.includes('application/json')) {
          const raw = (await readBody(req, 3 * 1024 * 1024)).toString('utf8');
          const body = JSON.parse(raw || '{}');
          const audioBuffer = base64ToUint8(body.audioBase64);
          return json(
            res,
            200,
            await transcribeAudio(
              {
                audioBuffer,
                mimeType: body.mimeType || 'audio/wav',
                context: body.context,
                userDashScopeKey: body.userDashScopeKey,
              },
              env
            )
          );
        }
        const rawBuf = await readBody(req, 2 * 1024 * 1024);
        const rawCtx = req.headers['x-asr-context'];
        const context = typeof rawCtx === 'string' && rawCtx ? decodeURIComponent(rawCtx) : undefined;
        const userDashScopeKey =
          typeof req.headers['x-dashscope-key'] === 'string' ? req.headers['x-dashscope-key'] : undefined;
        return json(
          res,
          200,
          await transcribeAudio(
            {
              audioBuffer: new Uint8Array(rawBuf.buffer, rawBuf.byteOffset, rawBuf.byteLength),
              mimeType: ct || 'audio/wav',
              context,
              userDashScopeKey,
            },
            env
          )
        );
      } catch (err) {
        const tooBig = err && typeof err === 'object' && 'message' in err && err.message === 'too large';
        return json(res, tooBig ? 413 : 400, { ok: false, reason: tooBig ? '录音超过 2MB 上限' : '无效语音请求' });
      }
    }
    if (req.method === 'POST' && urlPath === '/api/tts') {
      try {
        const raw = (await readBody(req, 40_000)).toString('utf8');
        const body = JSON.parse(raw || '{}');
        const cloudRes = await synthesizeSpeech(body, env);
        if (cloudRes.ok) {
          res.writeHead(200, {
            'Content-Type': cloudRes.contentType,
            'Cache-Control': 'no-store',
            'X-TTS-Model': cloudRes.modelName,
          });
          return res.end(Buffer.from(cloudRes.audioBuffer));
        }
        return json(res, 200, cloudRes);
      } catch {
        return json(res, 400, { ok: false, fallback: 'static-only', reason: '无效配音请求' });
      }
    }
    return serveStatic(req, res);
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  createAppServer().listen(PORT, '0.0.0.0', () => {
    console.log(`《罗生门》服务已启动：http://0.0.0.0:${PORT}`);
  });
}
