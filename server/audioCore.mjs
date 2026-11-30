/**
 * 《罗生门》语音识别（ASR）与人物配音（TTS）核心逻辑
 * Node 服务端与 EdgeOne 边缘函数共用，仅依赖标准 Web Fetch / FormData / Blob API。
 *
 * - ASR 默认主通道：魔搭官方公开免费 Qwen3-ASR-Demo（无需密钥，带历史案卷热词上下文偏置）；
 *   若配置了阿里云百炼 DASHSCOPE_API_KEY，则优先调用百炼 qwen3-asr-flash，失败自动回退魔搭免费通道。
 * - TTS 通道：配置 DASHSCOPE_API_KEY 时调用百炼 qwen3-tts-flash 分角色合成并 LRU 缓存；
 *   未配置时快速返回 fallback: 'browser-tts'，由前端走浏览器原生分角色语音合成。
 */

export const CASE_ASR_CONTEXT =
  '罗生门、烛影斧声、太祖、官家、晋王、贾琰、王继恩、沈校尉、皇子德芳、宋皇后、柱斧、东华门、更漏簿、松烟墨、残诏、偏殿、太医、戌时、亥时、子时、十五贯、尤葫芦、娄阿鼠、苏戌娟、熊友兰、过于执、朱捕头、城隍庙、下下签、赌坊、麻绳、缺口屠刀、洪武通宝、苏州、无锡';

export const QWEN3_ASR_SPACE = 'https://qwen-qwen3-asr-demo.ms.show';
export const DASHSCOPE_GEN_URL =
  'https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation';

export const NPC_QWEN_VOICES = {
  jia: 'Eldric Sage',
  wang: 'Ethan',
  shen: 'Vincent',
  lou: 'Ethan',
  su: 'Cherry',
  zhu: 'Vincent',
  narrator: 'Elias',
};

const MAX_AUDIO_BYTES = 2 * 1024 * 1024;
const TTS_CACHE_LIMIT = 120;
const ttsCache = new Map();

/**
 * 提取适合朗读的台词：
 * - 若包含中文成对引号（“...” 或 「...」），拼接所有对白朗读（让 NPC 真演出来，不念舞台提示）；
 * - 否则剥离全角/半角括号舞台描述后保留正文。
 */
export function extractSpokenText(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  let chosen = trimmed;
  if (
    (trimmed.startsWith('“') && trimmed.endsWith('”')) ||
    (trimmed.startsWith('「') && trimmed.endsWith('」'))
  ) {
    chosen = trimmed.slice(1, -1);
  } else {
    const quoted = [];
    const re = /[“「]([^”」]+)[”」]/g;
    let m;
    while ((m = re.exec(trimmed)) !== null) {
      const seg = m[1].trim();
      if (seg) quoted.push(seg);
    }
    if (quoted.length > 0) chosen = quoted.join(' ');
  }
  return chosen
    .replace(/（[^）]*）/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function uint8ToBase64(bytes) {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export function base64ToUint8(b64) {
  const clean = String(b64 || '').replace(/^data:[^;]+;base64,/, '').trim();
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function normalizeAudioBytes(input) {
  if (!input) return null;
  if (input instanceof Uint8Array) return input;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  return null;
}

function parseSseComplete(sseText) {
  const lines = sseText.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.startsWith('event: error')) return { ok: false, reason: 'Qwen3-ASR 识别异常' };
    if (line.startsWith('event: complete')) {
      for (let j = i + 1; j < lines.length; j++) {
        const dl = lines[j].trim();
        if (!dl) continue;
        if (dl.startsWith('data:')) {
          const arr = JSON.parse(dl.slice(5).trim());
          const text = Array.isArray(arr) && typeof arr[0] === 'string' ? arr[0].trim() : '';
          return { ok: true, text };
        }
      }
    }
  }
  return { ok: false, reason: 'Qwen3-ASR 响应不完整' };
}

async function transcribeWithDashScope(audioBytes, mimeType, context, apiKey, fetchImpl) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 11000);
  try {
    const b64 = uint8ToBase64(audioBytes);
    const resp = await fetchImpl(DASHSCOPE_GEN_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'qwen3-asr-flash',
        input: {
          messages: [
            { role: 'system', content: [{ text: context || CASE_ASR_CONTEXT }] },
            { role: 'user', content: [{ audio: `data:${mimeType || 'audio/wav'};base64,${b64}` }] },
          ],
        },
        parameters: { asr_options: { language: 'zh', enable_itn: true } },
      }),
    });
    if (!resp.ok) return { ok: false, reason: `百炼 ASR ${resp.status}` };
    const json = await resp.json();
    const content = json?.output?.choices?.[0]?.message?.content;
    const text = Array.isArray(content)
      ? content.map((c) => c?.text || '').join('').trim()
      : typeof content === 'string'
        ? content.trim()
        : '';
    if (!text) return { ok: false, reason: '百炼 ASR 未返回文本' };
    return { ok: true, text, engineSource: 'dashscope-qwen3-asr', modelName: 'qwen3-asr-flash' };
  } catch {
    return { ok: false, reason: '百炼 ASR 超时' };
  } finally {
    clearTimeout(timer);
  }
}

async function transcribeWithModelScopeSpace(audioBytes, mimeType, context, env, fetchImpl) {
  const spaceBase = env?.QWEN3_ASR_SPACE || QWEN3_ASR_SPACE;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const fd = new FormData();
    const ext = String(mimeType || '').includes('webm') ? 'webm' : 'wav';
    fd.append('files', new Blob([audioBytes], { type: mimeType || 'audio/wav' }), `query.${ext}`);

    const upResp = await fetchImpl(`${spaceBase}/gradio_api/upload`, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0' },
      body: fd,
    });
    if (!upResp.ok) return { ok: false, reason: `语音上传失败 (${upResp.status})` };
    const uploaded = await upResp.json();
    const filePath = Array.isArray(uploaded) ? uploaded[0] : '';
    if (!filePath) return { ok: false, reason: '语音上传路径为空' };

    const callResp = await fetchImpl(`${spaceBase}/gradio_api/call/asr_inference`, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0' },
      body: JSON.stringify({
        data: [{ path: filePath, meta: { _type: 'gradio.FileData' } }, context || CASE_ASR_CONTEXT, 'zh', true],
      }),
    });
    if (!callResp.ok) return { ok: false, reason: `Qwen3-ASR 调用失败 (${callResp.status})` };
    const { event_id: eventId } = await callResp.json();
    if (!eventId) return { ok: false, reason: 'Qwen3-ASR 未返回任务号' };

    const sseResp = await fetchImpl(`${spaceBase}/gradio_api/call/asr_inference/${eventId}`, {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'text/event-stream', 'User-Agent': 'Mozilla/5.0' },
    });
    if (!sseResp.ok) return { ok: false, reason: `Qwen3-ASR 结果拉取失败 (${sseResp.status})` };
    const sseText = await sseResp.text();
    const parsed = parseSseComplete(sseText);
    if (!parsed.ok) return parsed;
    if (!parsed.text) return { ok: false, reason: '未识别到有效语音' };
    return {
      ok: true,
      text: parsed.text,
      engineSource: 'modelscope-qwen3-asr',
      modelName: 'Qwen/Qwen3-ASR',
    };
  } catch (err) {
    const aborted = err && typeof err === 'object' && 'name' in err && err.name === 'AbortError';
    return { ok: false, reason: aborted ? '语音识别超时' : '语音识别服务暂不可用' };
  } finally {
    clearTimeout(timer);
  }
}

/** 语音识别：优先百炼密钥，否则自动直连魔搭免费 Qwen3-ASR-Demo */
export async function transcribeAudio({ audioBuffer, mimeType = 'audio/wav', context, userDashScopeKey }, env = {}, fetchImpl = fetch) {
  const bytes = normalizeAudioBytes(audioBuffer);
  if (!bytes || bytes.byteLength < 64) {
    return { ok: false, reason: '音频为空或过短' };
  }
  if (bytes.byteLength > MAX_AUDIO_BYTES) {
    return { ok: false, reason: '音频超过 2MB 上限' };
  }
  const apiKey = (userDashScopeKey || env?.DASHSCOPE_API_KEY || '').trim();
  if (apiKey) {
    const dsRes = await transcribeWithDashScope(bytes, mimeType, context, apiKey, fetchImpl);
    if (dsRes.ok) return dsRes;
  }
  return transcribeWithModelScopeSpace(bytes, mimeType, context, env, fetchImpl);
}

/** NPC 分角色语音合成：有百炼密钥时调用 qwen3-tts-flash 并 LRU 缓存；否则立刻指示走浏览器配音 */
export async function synthesizeSpeech({ text, npcId = 'narrator', userDashScopeKey }, env = {}, fetchImpl = fetch) {
  const voice = NPC_QWEN_VOICES[npcId];
  if (!voice) {
    return { ok: false, fallback: 'browser-tts', reason: '无效角色标识' };
  }
  const cleanText = extractSpokenText(text).slice(0, 240);
  if (!cleanText) {
    return { ok: false, fallback: 'browser-tts', reason: '缺少可朗读文本' };
  }
  const apiKey = (userDashScopeKey || env?.DASHSCOPE_API_KEY || '').trim();
  if (!apiKey) {
    return { ok: false, fallback: 'browser-tts', reason: '未配置百炼语音密钥，使用浏览器分角色配音' };
  }

  const cacheKey = `${voice}:${cleanText}`;
  const cached = ttsCache.get(cacheKey);
  if (cached) {
    ttsCache.delete(cacheKey);
    ttsCache.set(cacheKey, cached);
    return { ok: true, audioBuffer: cached.audioBuffer, contentType: cached.contentType, modelName: 'qwen3-tts-flash' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const resp = await fetchImpl(DASHSCOPE_GEN_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'qwen3-tts-flash',
        input: { text: cleanText, voice, language_type: 'Chinese' },
      }),
    });
    if (!resp.ok) {
      return { ok: false, fallback: 'browser-tts', reason: `百炼 TTS ${resp.status}` };
    }
    const json = await resp.json();
    const audioUrl = json?.output?.audio?.url;
    if (!audioUrl) {
      return { ok: false, fallback: 'browser-tts', reason: '未返回音频地址' };
    }
    const audioResp = await fetchImpl(audioUrl, { signal: controller.signal });
    if (!audioResp.ok) {
      return { ok: false, fallback: 'browser-tts', reason: `拉取音频失败 ${audioResp.status}` };
    }
    const arr = new Uint8Array(await audioResp.arrayBuffer());
    const contentType = audioResp.headers?.get('content-type') || 'audio/wav';
    if (ttsCache.size >= TTS_CACHE_LIMIT) {
      const oldestKey = ttsCache.keys().next().value;
      if (oldestKey) ttsCache.delete(oldestKey);
    }
    ttsCache.set(cacheKey, { audioBuffer: arr, contentType });
    return { ok: true, audioBuffer: arr, contentType, modelName: 'qwen3-tts-flash' };
  } catch {
    return { ok: false, fallback: 'browser-tts', reason: '百炼 TTS 超时' };
  } finally {
    clearTimeout(timer);
  }
}
