/**
 * 《罗生门》Node 服务（魔搭创空间 Docker，监听 7860）
 * 1) 托管 dist/ 静态资源（含美术素材，长缓存）
 * 2) /api/clash 安全转发魔搭 API-Inference（密钥只在服务端）
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateClash, DEFAULT_MODEL } from './clashCore.mjs';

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
};

const json = (res, status, data) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
};

const readBody = (req) =>
  new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (c) => {
      raw += c;
      if (raw.length > 100_000) reject(new Error('too large'));
    });
    req.on('end', () => resolve(raw));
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
  // 仅带内容哈希的 /assets/ 启用 immutable；带 ?v= 的 /art/ 短期缓存，其余路径不走强缓存
  const isHashedAsset = /\/assets\//.test(file);
  const isVersionedArt = /\/art\//.test(file) && /[?&]v=/.test(req.url || '');
  const cacheControl = isHashedAsset
    ? 'public, max-age=604800, immutable'
    : isVersionedArt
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
      return json(res, 200, {
        ok: true,
        hasServerApiKey: Boolean(process.env.MODELSCOPE_API_KEY),
        modelName: process.env.MODELSCOPE_MODEL || DEFAULT_MODEL,
      });
    }
    if (req.method === 'POST' && urlPath === '/api/clash') {
      try {
        const body = JSON.parse((await readBody(req)) || '{}');
        return json(res, 200, await generateClash(body, process.env));
      } catch {
        return json(res, 400, { ok: false, reason: '无效请求' });
      }
    }
    return serveStatic(req, res);
  })
  .listen(PORT, '0.0.0.0', () => console.log(`《罗生门》服务已启动：http://0.0.0.0:${PORT}`));
