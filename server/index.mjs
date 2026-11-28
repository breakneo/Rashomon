/**
 * 《罗生门》轻量级零依赖 Node.js 后端服务（适配魔搭创空间 Docker 7860 端口）
 * 职责：
 * 1) 托管 Vite 静态构建产物（dist/）；
 * 2) 安全转发魔搭 API Inference（OpenAI 兼容接口），避免前端泄露 Token；
 * 3) 若未配置 MODELSCOPE_API_KEY 或接口超时，明确返回 fallback 信号供前端切本地规则推演。
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '../dist');
const PORT = Number(process.env.PORT || 7860);
const MODELSCOPE_BASE_URL =
  process.env.MODELSCOPE_BASE_URL || 'https://api-inference.modelscope.cn/v1/chat/completions';
const MODELSCOPE_MODEL =
  process.env.MODELSCOPE_MODEL || 'Qwen/Qwen3.8-Flash-Next';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon',
};

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 100_000) reject(new Error('Payload too large'));
    });
    req.on('end', () => resolve(raw));
    req.on('error', reject);
  });
}

function extractJsonObject(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

async function handleClash(req, res) {
  let body;
  try {
    body = JSON.parse((await readBody(req)) || '{}');
  } catch {
    return sendJson(res, 400, { ok: false, error: '无效请求体' });
  }

  const apiKey = body.userApiKey || process.env.MODELSCOPE_API_KEY || '';
  if (!apiKey) {
    return sendJson(res, 200, {
      ok: false,
      engineSource: 'local-rule-engine',
      reason: '未配置魔搭 API Token，透明使用本地确定性推演引擎',
    });
  }

  const target = body.targetNpc || {};
  const othersText = (body.otherNpcs || [])
    .map((o) => `${o.id}(${o.name}·${o.title}，当前防备${o.guard})`)
    .join('、');

  const systemPrompt = `你是古风公案推理游戏《罗生门》的 AI 角色扮演引擎。
请严格扮演北宋卷宗《${body.caseTitle || '烛影斧声'}》中的当事人：${target.name}（${target.title}）。
【隐秘动机】${target.secretMotive || '保身避祸'}
【当前状态】破绽=${target.crack ?? 25}/100，防备=${target.guard ?? 50}/100
【历史记忆】${(target.memory || []).join('；') || '首次接受实录院史官对质'}
【其他在场人物】${othersText}

玩家以「${body.cardALabel}」与「${body.cardBLabel}」向你当面对质${
    body.question ? `，并追问：“${body.question}”` : ''
  }。
${
  body.hitCoreContradiction
    ? '【重要】本次对质已命中你口供的核心漏洞，请给出极具宋代口吻、带微表情描写的紧张回应，并从 REVISE_ALIBI / COUNTER_ACCUSE / LOCK_EVIDENCE / CRACK_CONFESS 中提出一项战术动作。'
    : '本次对质未击中核心要害，可选择 EVADE_SOFT 或 LOCK_EVIDENCE 含糊搪塞。'
}

你必须只输出严格 JSON（不要加 markdown 代码块），字段如下：
{
  "proposedAction": "REVISE_ALIBI | COUNTER_ACCUSE | LOCK_EVIDENCE | CRACK_CONFESS | EVADE_SOFT",
  "dialogue": "40-90字宋代口吻回应（可含简短神态描写，如拂袖/额角渗汗）",
  "revisedSummary": "若改口，给出6-12字极简新主张（否则留空）",
  "revisedText": "若改口，给出30-55字新口供全文（否则留空）",
  "accuseTargetNpcId": "若为 COUNTER_ACCUSE，填另一位人物id（否则留空）",
  "crackDelta": 15,
  "guardDelta": 12
}`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8500);
    const resp = await fetch(MODELSCOPE_BASE_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: MODELSCOPE_MODEL,
        temperature: 0.72,
        max_tokens: 320,
        enable_thinking: false,
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: `对质甲：${body.cardAText}\n对质乙：${body.cardBText}\n请直接输出 JSON。`,
          },
        ],
      }),
    });
    clearTimeout(timer);

    if (!resp.ok) {
      return sendJson(res, 200, {
        ok: false,
        engineSource: 'local-rule-engine',
        reason: `上游返回 ${resp.status}，已安全切换本地引擎`,
      });
    }

    const json = await resp.json();
    const content = json?.choices?.[0]?.message?.content || '';
    const parsed = extractJsonObject(content);
    if (!parsed || typeof parsed.dialogue !== 'string') {
      return sendJson(res, 200, {
        ok: false,
        engineSource: 'local-rule-engine',
        reason: '模型输出解析失败，已安全切换本地引擎',
      });
    }

    const validActions = new Set([
      'REVISE_ALIBI',
      'COUNTER_ACCUSE',
      'LOCK_EVIDENCE',
      'CRACK_CONFESS',
      'EVADE_SOFT',
    ]);
    const proposedAction = validActions.has(parsed.proposedAction)
      ? parsed.proposedAction
      : body.hitCoreContradiction
        ? 'REVISE_ALIBI'
        : 'EVADE_SOFT';

    return sendJson(res, 200, {
      ok: true,
      engineSource: 'modelscope-api',
      modelName: MODELSCOPE_MODEL,
      proposal: {
        targetNpcId: target.id,
        proposedAction,
        dialogue: parsed.dialogue.slice(0, 160),
        revisedSummary:
          typeof parsed.revisedSummary === 'string' && parsed.revisedSummary.trim()
            ? parsed.revisedSummary.trim().slice(0, 18)
            : undefined,
        revisedText:
          typeof parsed.revisedText === 'string' && parsed.revisedText.trim()
            ? parsed.revisedText.trim().slice(0, 120)
            : undefined,
        revisedSlipId: body.suggestedSlipId,
        accuseTargetNpcId:
          typeof parsed.accuseTargetNpcId === 'string' && parsed.accuseTargetNpcId.trim()
            ? parsed.accuseTargetNpcId.trim()
            : body.suggestedAccuseId,
        crackDelta: Number.isFinite(Number(parsed.crackDelta)) ? Number(parsed.crackDelta) : 20,
        guardDelta: Number.isFinite(Number(parsed.guardDelta)) ? Number(parsed.guardDelta) : 10,
      },
    });
  } catch {
    return sendJson(res, 200, {
      ok: false,
      engineSource: 'local-rule-engine',
      reason: '推理超时或网络异常，已安全切换本地引擎',
    });
  }
}

function serveStatic(req, res) {
  const urlPath = (req.url || '/').split('?')[0];
  let filePath = path.join(DIST_DIR, urlPath === '/' ? 'index.html' : urlPath);
  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }
  if (!fs.existsSync(filePath)) {
    res.writeHead(404);
    return res.end('请先运行 npm run build 生成前端构建产物');
  }
  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  if (req.method === 'GET' && urlPath === '/api/health') {
    return sendJson(res, 200, {
      ok: true,
      hasServerApiKey: Boolean(process.env.MODELSCOPE_API_KEY),
      modelName: MODELSCOPE_MODEL,
    });
  }
  if (req.method === 'POST' && urlPath === '/api/clash') {
    return void handleClash(req, res);
  }
  return serveStatic(req, res);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`《罗生门》服务已启动：http://0.0.0.0:${PORT}`);
});
