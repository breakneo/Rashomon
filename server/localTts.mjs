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
  // 卷宗贰《十五贯》分角色声线
  lou: { sid: 61, voice: 'zm_012', speed: 0.93 }, // 娄阿鼠：狡黠精明的市井赌徒男声
  su: { sid: 3, voice: 'zf_001', speed: 0.87 }, // 苏戌娟：清亮哀婉的江南女声
  zhu: { sid: 64, voice: 'zm_015', speed: 0.88 }, // 朱捕头：沉稳老练的公门捕头男声
  narrator: { sid: 86, voice: 'zm_062', speed: 0.9 },
};

const MOOD_SPEED = {
  calm: 0,
  guarded: -0.04, // 强硬闭口倾向：更慢更沉
  sweating: 0.05, // 心虚辩解：略显急促
  broken: -0.07, // 动摇招供：沉缓失神
};

const CACHE_LIMIT = 180;
const wavCache = new Map();

let ttsInstance = null;
let initPromise = null;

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
    .replace(/(大人|史官大人|史官|推官|老爷|知府|殿下|官家|娘娘|老奴|卑职|下官|民女|小人|小的)(?![，。？！、：…；])/g, '$1，')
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

/** 启动时仅预加载 ONNX 权重（不占后台 CPU 跑批量合成，24 张固定卡片已静态预烘焙秒播） */
export async function warmupLocalTts() {
  await ensureTts();
}

export async function synthesizeLocalSpeech({ text, npcId = 'narrator', mood = 'calm' }) {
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
  }
}
