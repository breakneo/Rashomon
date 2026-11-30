/**
 * 《罗生门》本地轻量中文多音色神经配音（sherpa-onnx-node + AISHELL-3 31MB）
 * - 运行在魔搭创空间免费 CPU 容器（单句约 200ms，零外链 API 依赖、零密钥、支持全端微信/鸿蒙/Safari 播放）
 * - 按贾琰 / 王继恩 / 沈校尉 / 旁白分配经基频标定区分的 4 个中文真实人声，并联动当前情绪微调语速
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractSpokenText } from './audioCore.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MODEL_DIR = path.resolve(process.env.LOCAL_TTS_DIR || path.join(__dirname, '../models/tts-aishell3'));

/** 经实测基频标定的 4 组独立中文声线：低沉武将 / 沉稳谋士 / 尖急内侍 / 平稳旁白 */
const SPEAKER_MAP = {
  jia: { sid: 60, speed: 1.16 }, // 贾琰：中低音沉稳男声 (~140Hz)
  wang: { sid: 144, speed: 1.28 }, // 王继恩：偏高急促尖细声线 (~205Hz)
  shen: { sid: 40, speed: 1.18 }, // 沈校尉：低沉浑厚男声 (~136Hz)
  narrator: { sid: 32, speed: 1.18 }, // 史官旁白：清晰平稳 (~170Hz)
};

const MOOD_SPEED = {
  calm: 0,
  guarded: -0.05,
  sweating: 0.08,
  broken: -0.08,
};

const CACHE_LIMIT = 160;
const wavCache = new Map();

let ttsInstance = null;
let initTried = false;

function cleanForAishell(raw) {
  const spoken = extractSpokenText(raw);
  if (!spoken) return '';
  return spoken
    .replace(/[……]+/g, '，')
    .replace(/[—–-]+/g, '，')
    .replace(/[·•]/g, '，')
    .replace(/[“”‘’「」『』《》【】\[\]]/g, '')
    .replace(/\s+/g, '，')
    .replace(/[，,]{2,}/g, '，')
    .replace(/^[，。？！、]+/, '')
    .slice(0, 220)
    .trim();
}

function encodeFloat32Wav(samples, sampleRate) {
  const dataLen = samples.length * 2;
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

  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    if (a > peak) peak = a;
  }
  const gain = peak > 0.05 ? Math.min(1.6, 0.9 / peak) : 1.0;
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i] * gain));
    buf.writeInt16LE(v < 0 ? Math.round(v * 0x8000) : Math.round(v * 0x7fff), 44 + i * 2);
  }
  return buf;
}

export function isLocalTtsAvailable() {
  return fs.existsSync(path.join(MODEL_DIR, 'model.onnx')) && fs.existsSync(path.join(MODEL_DIR, 'lexicon.txt'));
}

async function ensureTts() {
  if (ttsInstance) return ttsInstance;
  if (initTried) return null;
  initTried = true;
  if (!isLocalTtsAvailable()) return null;
  try {
    const mod = await import('sherpa-onnx-node');
    const sherpa = mod.default || mod;
    const fsts = ['phone.fst', 'date.fst', 'number.fst', 'new_heteronym.fst']
      .map((f) => path.join(MODEL_DIR, f))
      .filter((p) => fs.existsSync(p));
    ttsInstance = new sherpa.OfflineTts({
      model: {
        vits: {
          model: path.join(MODEL_DIR, 'model.onnx'),
          lexicon: path.join(MODEL_DIR, 'lexicon.txt'),
          tokens: path.join(MODEL_DIR, 'tokens.txt'),
        },
        numThreads: 2,
        debug: 0,
        provider: 'cpu',
      },
      ruleFsts: fsts.join(','),
    });
    return ttsInstance;
  } catch (err) {
    console.warn('本地中文配音引擎加载失败，将降级至浏览器语音：', err?.message || err);
    return null;
  }
}

/** 预热 ONNX 会话，避免首句等待加载 */
export async function warmupLocalTts() {
  await ensureTts();
}

export async function synthesizeLocalSpeech({ text, npcId = 'narrator', mood = 'calm' }) {
  const profile = SPEAKER_MAP[npcId];
  if (!profile) return { ok: false, reason: '无效角色标识' };
  const clean = cleanForAishell(text);
  if (!clean) return { ok: false, reason: '无可朗读正文' };

  const delta = MOOD_SPEED[mood] ?? 0;
  const speed = Math.max(0.95, Math.min(1.45, Number((profile.speed + delta).toFixed(2))));
  const cacheKey = `${profile.sid}:${speed}:${clean}`;
  const hit = wavCache.get(cacheKey);
  if (hit) {
    wavCache.delete(cacheKey);
    wavCache.set(cacheKey, hit);
    return { ok: true, audioBuffer: hit, contentType: 'audio/wav', modelName: 'sherpa-aishell3' };
  }

  const tts = await ensureTts();
  if (!tts) return { ok: false, reason: '本地语音引擎未就绪' };

  try {
    const out = tts.generate({ text: clean, sid: profile.sid, speed });
    if (!out?.samples?.length) return { ok: false, reason: '语音合成结果为空' };
    const wav = encodeFloat32Wav(out.samples, out.sampleRate || 8000);
    if (wavCache.size >= CACHE_LIMIT) {
      const oldest = wavCache.keys().next().value;
      if (oldest) wavCache.delete(oldest);
    }
    wavCache.set(cacheKey, wav);
    return { ok: true, audioBuffer: wav, contentType: 'audio/wav', modelName: 'sherpa-aishell3' };
  } catch {
    return { ok: false, reason: '本地语音合成失败' };
  }
}
