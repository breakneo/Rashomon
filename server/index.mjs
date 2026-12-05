/**
 * 《罗生门》Node 服务（魔搭创空间 Docker，监听 7860）
 * 1) 托管 dist/ 静态资源（含美术与预录音频素材，按路径分级缓存）
 * 2) /api/clash 安全转发魔搭 / 阿里云百炼 API-Inference（密钥只在服务端或玩家内存）
 * 3) /api/generate-case 两阶段自拟公案生成与防死局图校验（每人每日 1 卷公用免费额度，自带 Key 绕过）
 * 4) /api/asr 转发语音识别（魔搭免费 Qwen3-ASR / 可选百炼密钥）
 * 5) /api/tts 转发或降级 NPC 分角色配音（官方卷宗使用本地预录 349 条 MP3）
 */

import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateClash, DEFAULT_MODEL } from './clashCore.mjs';
import { judgeReverseTurn } from './reverseCore.mjs';
import { transcribeAudio, synthesizeSpeech, base64ToUint8 } from './audioCore.mjs';
import { generateCustomCase } from './caseGeneratorCore.mjs';
import { sanitizeAssetPool } from './assetPoolCore.mjs';
import { loadServerAssetPool } from './serverAssetPool.mjs';
import { createGenerateRateLimiter, extractClientIp } from './rateLimiter.mjs';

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
};

const json = (res, status, data) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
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

function serveStatic(req, res) {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  let file = path.join(DIST, urlPath === '/' ? 'index.html' : urlPath);
  if (!file.startsWith(DIST)) {
    res.writeHead(403);
    return res.end();
  }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html');
  if (!fs.existsSync(file)) {
    res.writeHead(404);
    return res.end('请先运行 npm run build');
  }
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
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': cacheControl,
  });
  fs.createReadStream(file).pipe(res);
}

http
  .createServer(async (req, res) => {
    const urlPath = (req.url || '/').split('?')[0];
    if (req.method === 'GET' && urlPath === '/api/health') {
      const hasDash = Boolean(process.env.DASHSCOPE_API_KEY);
      const hasMsKey = Boolean(process.env.MODELSCOPE_API_KEY);
      const hasGeminiKey = !hasMsKey && Boolean(process.env.GEMINI_API_KEY);
      const activeModel = hasMsKey
        ? process.env.MODELSCOPE_MODEL || DEFAULT_MODEL
        : hasGeminiKey
          ? `${process.env.GEMINI_CASE_MODEL || 'gemini-4-hydrogen'} (${String(process.env.GEMINI_THINKING_LEVEL || 'HIGH').toUpperCase()} · 本地测试)`
          : process.env.MODELSCOPE_MODEL || DEFAULT_MODEL;
      return json(res, 200, {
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
        const result = await generateCustomCase(body, process.env, { assetPool });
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
        return json(res, 200, await generateClash(body, process.env));
      } catch {
        return json(res, 400, { ok: false, reason: '无效请求' });
      }
    }
    if (req.method === 'POST' && urlPath === '/api/reverse-turn') {
      try {
        const raw = (await readBody(req, 100_000)).toString('utf8');
        const body = JSON.parse(raw || '{}');
        return json(res, 200, await judgeReverseTurn(body, process.env));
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
              process.env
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
            process.env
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
        const cloudRes = await synthesizeSpeech(body, process.env);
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
  })
  .listen(PORT, '0.0.0.0', () => {
    console.log(`《罗生门》服务已启动：http://0.0.0.0:${PORT}`);
  });
