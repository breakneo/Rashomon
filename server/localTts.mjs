/**
 * 《罗生门》本地 24kHz 高清中文多男声神经配音（sherpa-onnx-node + Kokoro v1.1 int8）
 * - 运行于魔搭创空间 CPU 容器，24,000Hz 广播级清晰度，零外链 API 密钥依赖
 * - 全员精选真实中文男声（zm_*）：杜绝太监使用女声，按角色性格与当前情绪精细控速与古风气口停顿
 * - 使用 generateAsync 非阻塞合成 + 启动后台预热初始证词，点卡秒播、对质过场自然演述
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractSpokenText } from './audioCore.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const KOKORO_DIR = path.resolve(process.env.LOCAL_TTS_DIR || path.join(__dirname, '../models/tts-kokoro'));

/**
 * 经 model.int8.onnx 精确索引与基频标定的 4 位纯中文男声（zm_*）：
 * - jia (sid 88, zm_064, ~115Hz): 沉稳从容、老辣缓慢的王府长史男声
 * - wang (sid 98, zm_095, ~155Hz): 偏高清瘦、拘谨警觉的年长内侍男声（非女声）
 * - shen (sid 68, zm_029, ~102Hz): 低沉浑厚、刚直有力的禁军武将男声
 * - narrator (sid 86, zm_062, ~138Hz): 清朗沉静、娓娓道来的史官旁白男声
 */
export const KOKORO_SPEAKERS = {
  jia: { sid: 88, voice: 'zm_064', speed: 0.86 },
  wang: { sid: 98, voice: 'zm_095', speed: 0.92 },
  shen: { sid: 68, voice: 'zm_029', speed: 0.88 },
  narrator: { sid: 86, voice: 'zm_062', speed: 0.9 },
};

const MOOD_SPEED = {
  calm: 0,
  guarded: -0.04, // 强硬闭口倾向：更慢更沉
  sweating: 0.05, // 心虚辩解：略显急促
  broken: -0.07, // 动摇招供：沉缓失神
};

/** 启动后后台低优先级预热的初始卡片台词（点卡即刻命中缓存秒播） */
const WARMUP_ENTRIES = [
  { npcId: 'jia', text: '“官家（太祖）亲自召晋王入万岁殿饮酒，屏退左右也是官家的意思，王府绝无逾矩。”' },
  { npcId: 'jia', text: '“屏风后烛影晃动，是官家酒酣托付社稷，晋王惶恐起身推辞罢了。”' },
  { npcId: 'jia', text: '“亥时二刻，晋王已空手踏雪出东华门回府，从头到尾没碰过那柄柱斧。”' },
  { npcId: 'jia', text: '“直到子时王继恩来王府叩门，晋王才知道官家驾崩，此前一直在府中。”' },
  { npcId: 'wang', text: '“老奴守在风雪回廊里，只听见殿里举杯说话，按宫规不敢偷看一眼。”' },
  { npcId: 'wang', text: '“窗纸上有人影起身避让，接着听见柱斧戳地两声，官家说了句‘好做’。”' },
  { npcId: 'wang', text: '“娘娘命老奴去请皇子入宫，雪深路滑走错了岔道，老奴就直接去了晋王府。”' },
  { npcId: 'shen', text: '“戌时三刻卑职在东华门值守，亲眼看见晋王的仪仗被悄悄遣散了大半，只留几名亲随。”' },
  { npcId: 'shen', text: '“风雪大，听不清殿里说什么。只见太医急急赶来，却被一道死令拦在廊外——那道令是谁下的，卑职不敢说。”' },
  { npcId: 'shen', text: '“亥时二刻雪地里脚印凌乱，有个满身酒气的高大身影没往宫门走，反而折回了偏殿。”' },
  { npcId: 'shen', text: '“子时前东华门换防一切照旧，卑职只是按兵部的常规手令办事。”' },
  { npcId: 'narrator', text: '雪地柱斧印痕。万岁殿檐下的积雪里留有柱斧斧柄的压痕，斧柄上擦出晋王府专用的徽州松烟墨。' },
  { npcId: 'narrator', text: '东华门更漏簿。宫门值守簿明载：亥时二刻至子时初刻，东华门没有晋王出宫的签押；门钥比惯例早换了半个时辰。' },
  { npcId: 'narrator', text: '未盖玺印的残诏。御案上一张墨迹未干的残诏，没有盖传国玉玺，写受诏皇子名字的地方恰好被打翻的酒浸透晕开。' },
];

const CACHE_LIMIT = 180;
const wavCache = new Map();

let ttsInstance = null;
let initPromise = null;
let warmupStarted = false;
let activeUserReqs = 0;

/** 梳理古风台词停顿与气口，避免直白抢读 */
export function formatClassicalForTts(raw) {
  const spoken = extractSpokenText(raw);
  if (!spoken) return '';
  return spoken
    .replace(/[……]+/g, '，……')
    .replace(/[—–]{2,}/g, '，……')
    .replace(/[·•]/g, '，')
    .replace(/[“”‘’「」『』《》【】\[\]]/g, '')
    // 为古风称谓与自称补自然气口停顿
    .replace(/(大人|史官大人|史官|殿下|官家|娘娘|老奴|卑职|下官)(?![，。？！、：…；])/g, '$1，')
    .replace(/\s+/g, '，')
    .replace(/，{2,}/g, '，')
    .replace(/^，+/, '')
    .slice(0, 220)
    .trim();
}

function encodeFloat32Wav(samples, sampleRate) {
  const n = samples.length;
  const dataLen = n * 2;
  const buf = Buffer.allocUnsafe(44 + dataLen);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + dataLen, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(dataLen, 40);

  let sqSum = 0;
  for (let i = 0; i < n; i++) sqSum += samples[i] * samples[i];
  const rms = Math.sqrt(sqSum / Math.max(1, n));
  // 统一四个角色的听感响度（目标 RMS ~0.18），软限幅避免爆音
  const gain = rms > 0.005 ? Math.min(3.2, 0.18 / rms) : 1.0;
  const fade = Math.min(Math.floor(sampleRate * 0.012), Math.floor(n / 6));

  for (let i = 0; i < n; i++) {
    let env = 1;
    if (i < fade) env = i / fade;
    else if (i > n - fade) env = (n - i) / fade;
    const boosted = samples[i] * gain;
    const limited = Math.abs(boosted) > 0.85 ? Math.tanh(boosted) * 0.95 : boosted;
    const v = Math.max(-1, Math.min(1, limited * env));
    buf.writeInt16LE(v < 0 ? Math.round(v * 0x8000) : Math.round(v * 0x7fff), 44 + i * 2);
  }
  return buf;
}

export function isLocalTtsAvailable() {
  return (
    fs.existsSync(path.join(KOKORO_DIR, 'model.int8.onnx')) &&
    fs.existsSync(path.join(KOKORO_DIR, 'voices.bin')) &&
    fs.existsSync(path.join(KOKORO_DIR, 'tokens.txt')) &&
    fs.existsSync(path.join(KOKORO_DIR, 'lexicon-zh.txt'))
  );
}

async function ensureTts() {
  if (ttsInstance) return ttsInstance;
  if (initPromise) return initPromise;
  initPromise = (async () => {
    if (!isLocalTtsAvailable()) return null;
    try {
      const mod = await import('sherpa-onnx-node');
      const sherpa = mod.default || mod;
      const lexicons = ['lexicon-us-en.txt', 'lexicon-zh.txt']
        .map((f) => path.join(KOKORO_DIR, f))
        .filter((p) => fs.existsSync(p));
      const fsts = ['phone-zh.fst', 'date-zh.fst', 'number-zh.fst']
        .map((f) => path.join(KOKORO_DIR, f))
        .filter((p) => fs.existsSync(p));
      const dictDir = path.join(KOKORO_DIR, 'dict');

      const config = {
        model: {
          kokoro: {
            model: path.join(KOKORO_DIR, 'model.int8.onnx'),
            voices: path.join(KOKORO_DIR, 'voices.bin'),
            tokens: path.join(KOKORO_DIR, 'tokens.txt'),
            dictDir: fs.existsSync(dictDir) ? dictDir : '',
            lexicon: lexicons.join(','),
          },
          numThreads: 2,
          debug: 0,
          provider: 'cpu',
        },
        ruleFsts: fsts.join(','),
      };
      ttsInstance =
        typeof sherpa.OfflineTts.createAsync === 'function'
          ? await sherpa.OfflineTts.createAsync(config)
          : new sherpa.OfflineTts(config);
      return ttsInstance;
    } catch (err) {
      console.warn('本地 24kHz Kokoro 配音引擎加载失败，将降级至浏览器语音：', err?.message || err);
      return null;
    }
  })();
  return initPromise;
}

/** 启动后预热模型并后台低优先级缓存初始 14 条卡片语音（有真实玩家请求时自动让路） */
export async function warmupLocalTts() {
  const tts = await ensureTts();
  if (!tts || warmupStarted) return;
  warmupStarted = true;
  await new Promise((r) => setTimeout(r, 1500));
  for (const item of WARMUP_ENTRIES) {
    while (activeUserReqs > 0) {
      await new Promise((r) => setTimeout(r, 250));
    }
    await synthesizeLocalSpeech({ text: item.text, npcId: item.npcId, mood: 'calm', _isWarmup: true });
    await new Promise((r) => setTimeout(r, 120));
  }
}

export async function synthesizeLocalSpeech({ text, npcId = 'narrator', mood = 'calm', _isWarmup = false }) {
  const profile = KOKORO_SPEAKERS[npcId];
  if (!profile) return { ok: false, reason: '无效角色标识' };
  const clean = formatClassicalForTts(text);
  if (!clean) return { ok: false, reason: '无可朗读正文' };

  const delta = MOOD_SPEED[mood] ?? 0;
  const speed = Math.max(0.75, Math.min(1.05, Number((profile.speed + delta).toFixed(2))));
  const cacheKey = `${profile.sid}:${speed}:${clean}`;
  const hit = wavCache.get(cacheKey);
  if (hit) {
    wavCache.delete(cacheKey);
    wavCache.set(cacheKey, hit);
    return { ok: true, audioBuffer: hit, contentType: 'audio/wav', modelName: 'kokoro-v1.1-24k' };
  }

  const tts = await ensureTts();
  if (!tts) return { ok: false, reason: '本地语音引擎未就绪' };

  if (!_isWarmup) activeUserReqs += 1;
  try {
    const req = { text: clean, sid: profile.sid, speed };
    const out = typeof tts.generateAsync === 'function' ? await tts.generateAsync(req) : tts.generate(req);
    if (!out?.samples?.length) return { ok: false, reason: '语音合成结果为空' };
    const wav = encodeFloat32Wav(out.samples, out.sampleRate || 24000);
    if (wavCache.size >= CACHE_LIMIT) {
      const oldest = wavCache.keys().next().value;
      if (oldest) wavCache.delete(oldest);
    }
    wavCache.set(cacheKey, wav);
    return { ok: true, audioBuffer: wav, contentType: 'audio/wav', modelName: 'kokoro-v1.1-24k' };
  } catch {
    return { ok: false, reason: '本地语音合成失败' };
  } finally {
    if (!_isWarmup) activeUserReqs = Math.max(0, activeUserReqs - 1);
  }
}
