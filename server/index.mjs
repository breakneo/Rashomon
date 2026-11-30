/**
 * 《罗生门》Node 服务（魔搭创空间 Docker，监听 7860）
 * 1) 托管 dist/ 静态资源（含美术素材，按路径分级缓存）
 * 2) /api/clash 安全转发魔搭 API-Inference（密钥只在服务端）
 * 3) /api/asr 转发语音识别（魔搭免费 Qwen3-ASR / 可选百炼密钥）
 * 4) /api/tts 转发或降级 NPC 分角色配音（可选百炼 qwen3-tts-flash / 浏览器语音）
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateClash, DEFAULT_MODEL } from './clashCore.mjs';
import { transcribeAudio, synthesizeSpeech, base64ToUint8 } from './audioCore.mjs';
import { isLocalTtsAvailable, synthesizeLocalSpeech, warmupLocalTts } from './localTts.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(__dirname, '../dist');
const PORT = Number(process.env.PORT || 7860);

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
  // 仅带内容哈希的 /assets/ 启用 immutable；带 ?v= 的 /art/ 或 /audio/ 短期缓存，其余路径不走强缓存
  const isHashedAsset = /\/assets\//.test(file);
  const isVersionedMedia = (/\/art\//.test(file) || /\/audio\//.test(file)) && /[?&]v=/.test(req.url || '');
  const cacheControl = isHashedAsset
    ? 'public, max-age=604800, immutable'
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
      const hasLocalTts = isLocalTtsAvailable();
      return json(res, 200, {
        ok: true,
        hasServerApiKey: Boolean(process.env.MODELSCOPE_API_KEY),
        modelName: process.env.MODELSCOPE_MODEL || DEFAULT_MODEL,
        hasDashScopeKey: hasDash,
        hasLocalTts,
        asrProvider: hasDash ? 'dashscope-qwen3-asr' : 'modelscope-qwen3-asr',
        ttsProvider: hasDash ? 'dashscope-qwen3-tts' : hasLocalTts ? 'local-sherpa-tts' : 'browser-speech',
      });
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
        const localRes = await synthesizeLocalSpeech(body);
        if (localRes.ok) {
          res.writeHead(200, {
            'Content-Type': localRes.contentType,
            'Cache-Control': 'public, max-age=3600',
            'X-TTS-Model': localRes.modelName,
          });
          return res.end(localRes.audioBuffer);
        }
        return json(res, 200, cloudRes);
      } catch {
        return json(res, 400, { ok: false, fallback: 'browser-tts', reason: '无效配音请求' });
      }
    }
    return serveStatic(req, res);
  })
  .listen(PORT, '0.0.0.0', () => {
    console.log(`《罗生门》服务已启动：http://0.0.0.0:${PORT}`);
    void warmupLocalTts();
  });
