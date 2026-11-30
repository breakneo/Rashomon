/**
 * 《罗生门》双端实机带声演示录屏脚本（PC 横屏 + 手机竖屏）
 * 1) 连接带真实 MODELSCOPE_API_KEY 的本地服务，录制真实 Qwen3.8 台词与规则审计轨迹
 * 2) CDP 高清截帧 + 自动抓音/同源 Karplus-Strong 古琴/箫/双延迟空间残响/音效合成 48kHz 原声
 * 3) PC 版演示「孤臣代过 2/4」，手机版演示「曲笔定本 罗生门结局 0/4」，故意不打完美结局勾引玩家推理
 * 用法：MODELSCOPE_API_KEY=ms-xxx node scripts/record_demos.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VIDEO_DIR = path.join(ROOT, 'submission', 'video');
const SHOWCASE_DIR = path.join(ROOT, 'submission', 'showcase');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 7870;
const URL = `http://127.0.0.1:${PORT}/`;

fs.mkdirSync(VIDEO_DIR, { recursive: true });
fs.mkdirSync(SHOWCASE_DIR, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// -------------------- 同源 Web Audio 引擎（1:1 复刻 src/audio/soundEngine.ts） --------------------
const SR = 48000;
const N_FREQ = {
  D2: 73.42, A2: 110.0, C3: 130.81, D3: 146.83, F3: 174.61, G3: 196.0, A3: 220.0,
  C4: 261.63, D4: 293.66, F4: 349.23, G4: 392.0, A4: 440.0, C5: 523.25, D5: 587.33,
};
const CUES = {
  opening: {
    beatMs: 900,
    steps: [
      { bass: N_FREQ.D2, qin: [N_FREQ.D3, N_FREQ.A3] }, null, null, { qin: [N_FREQ.D4] }, null, { qin: [N_FREQ.C4] }, null, null,
      { bass: N_FREQ.A2, xiao: N_FREQ.A4 }, null, null, { qin: [N_FREQ.G3] }, null, null, { qin: [N_FREQ.F3, N_FREQ.D4] }, null,
    ],
  },
  play: {
    beatMs: 620,
    steps: [
      { bass: N_FREQ.D2, qin: [N_FREQ.D4] }, null, { qin: [N_FREQ.F4] }, { qin: [N_FREQ.G4] }, null, { qin: [N_FREQ.A4] }, { qin: [N_FREQ.G4] }, null,
      { bass: N_FREQ.A2, qin: [N_FREQ.F4] }, null, { qin: [N_FREQ.D4] }, null, { qin: [N_FREQ.C4] }, { qin: [N_FREQ.D4] }, null, null,
      { bass: N_FREQ.D2, xiao: N_FREQ.A4 }, null, null, { qin: [N_FREQ.C5] }, null, { qin: [N_FREQ.A4] }, null, { qin: [N_FREQ.G4] },
      { bass: N_FREQ.C3, qin: [N_FREQ.F4] }, null, { qin: [N_FREQ.G4] }, null, { qin: [N_FREQ.D4], xiao: N_FREQ.D5 }, null, null, null,
    ],
  },
  ending: {
    beatMs: 1000,
    steps: [
      { bass: N_FREQ.D2, qin: [N_FREQ.D3, N_FREQ.A3, N_FREQ.D4] }, null, { xiao: N_FREQ.F4 }, null, null, { qin: [N_FREQ.C4] }, null, null,
      { bass: N_FREQ.G3, qin: [N_FREQ.G3, N_FREQ.D4] }, null, { xiao: N_FREQ.A4 }, null, null, { qin: [N_FREQ.F4] }, { qin: [N_FREQ.D4] }, null,
    ],
  },
};

function seededRand(seed = 1337) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function synthPluck(freq, seconds = 1.8, rand) {
  const len = Math.floor(SR * seconds);
  const raw = new Float32Array(len);
  const period = Math.max(2, Math.round(SR / freq));
  const ring = new Float32Array(period);
  let prev = 0;
  for (let i = 0; i < period; i++) {
    const n = rand() * 2 - 1;
    prev = prev * 0.55 + n * 0.45;
    ring[i] = prev;
  }
  const damping = freq < 150 ? 0.9985 : freq < 300 ? 0.997 : 0.9955;
  let idx = 0;
  for (let i = 0; i < len; i++) {
    const next = (idx + 1) % period;
    const v = ring[idx];
    ring[idx] = damping * 0.5 * (v + ring[next]);
    raw[i] = v;
    idx = next;
  }
  const fadeIn = Math.min(64, len);
  for (let i = 0; i < fadeIn; i++) raw[i] *= i / fadeIn;
  const fadeOut = Math.min(Math.floor(SR * 0.25), len);
  for (let i = 0; i < fadeOut; i++) raw[len - 1 - i] *= i / fadeOut;

  // 低通滤波（模拟琴箱木质共鸣）
  const fc = Math.min(4200, freq * 9);
  const alpha = Math.min(1, (2 * Math.PI * fc) / (SR + 2 * Math.PI * fc));
  const out = new Float32Array(len);
  let lp = 0;
  for (let i = 0; i < len; i++) {
    lp += alpha * (raw[i] - lp);
    out[i] = lp;
  }
  return out;
}

function addQin(buf, spaceBuf, freq, atSec, vol, cache, rand) {
  const key = freq.toFixed(2);
  let samples = cache.get(key);
  if (!samples) {
    samples = synthPluck(freq, 1.8, rand);
    cache.set(key, samples);
  }
  const start = Math.floor(atSec * SR);
  if (start < 0 || start >= buf.length) return;
  let phase = 0;
  for (let i = 0; i < samples.length && start + i < buf.length; i++) {
    const t = i / SR;
    const rate = t < 0.55 ? 1 + (0.004 * t) / 0.55 : t < 1.25 ? 1.004 - (0.006 * (t - 0.55)) / 0.7 : 0.998;
    const p = Math.floor(phase);
    const f = phase - p;
    const s0 = samples[Math.min(p, samples.length - 1)];
    const s1 = samples[Math.min(p + 1, samples.length - 1)];
    const v = (s0 + (s1 - s0) * f) * vol;
    buf[start + i] += v;
    spaceBuf[start + i] += v;
    phase += rate;
  }
}

function addXiao(buf, spaceBuf, freq, atSec, durSec, vol, rand) {
  const start = Math.floor(atSec * SR);
  const len = Math.floor(durSec * SR);
  if (start >= buf.length || len <= 0) return;
  let oscPhase = 0;
  let h2Phase = 0;
  let vibPhase = 0;
  // 简易 2 阶带通气声状态
  let bp1 = 0;
  let bp2 = 0;
  const fBp = Math.min(SR * 0.4, freq * 2);
  const rBp = Math.exp((-Math.PI * fBp) / (2.5 * SR));
  const cosW = Math.cos((2 * Math.PI * fBp) / SR);
  for (let i = 0; i < len && start + i < buf.length; i++) {
    const u = i / len;
    const vibAmt = Math.min(1, u * 2) * freq * 0.006;
    const fCur = freq + Math.sin(vibPhase) * vibAmt;
    vibPhase += (2 * Math.PI * 5.2) / SR;
    oscPhase += (2 * Math.PI * fCur) / SR;
    h2Phase += (2 * Math.PI * freq * 2) / SR;

    const nz = rand() * 2 - 1;
    const bpOut = (1 - rBp) * nz + 2 * rBp * cosW * bp1 - rBp * rBp * bp2;
    bp2 = bp1;
    bp1 = bpOut;

    const env =
      u < 0.35
        ? u / 0.35
        : u < 0.7
          ? 1
          : Math.pow(0.0002, (u - 0.7) / 0.3);
    const v = (Math.sin(oscPhase) + 0.12 * Math.sin(h2Phase) + 0.08 * bpOut) * vol * env;
    buf[start + i] += v;
    spaceBuf[start + i] += v;
  }
}

function addBurst(buf, spaceBuf, atSec, durSec, freqHz, q, vol, toSpace, rand) {
  const start = Math.floor(atSec * SR);
  const len = Math.floor(durSec * SR);
  let y1 = 0;
  let y2 = 0;
  const w0 = (2 * Math.PI * Math.min(SR * 0.42, freqHz)) / SR;
  const alpha = Math.sin(w0) / (2 * q);
  const cosW = Math.cos(w0);
  const b0 = alpha;
  const a0 = 1 + alpha;
  const a1 = -2 * cosW;
  const a2 = 1 - alpha;
  let x1 = 0;
  let x2 = 0;
  for (let i = 0; i < len && start + i < buf.length; i++) {
    const x0 = rand() * 2 - 1;
    const y0 = (b0 * x0 - b0 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
    const env = Math.pow(1 - i / len, 3.2);
    const v = y0 * vol * env;
    buf[start + i] += v;
    if (toSpace) spaceBuf[start + i] += v;
  }
}

function addThump(buf, spaceBuf, atSec, fromHz, toHz, durSec, vol) {
  const start = Math.floor(atSec * SR);
  const len = Math.floor(durSec * SR);
  let phase = 0;
  for (let i = 0; i < len && start + i < buf.length; i++) {
    const u = i / len;
    const f = fromHz * Math.pow(toHz / fromHz, u);
    phase += (2 * Math.PI * f) / SR;
    const env = Math.pow(0.0005, u);
    const v = Math.sin(phase) * vol * env;
    buf[start + i] += v;
    spaceBuf[start + i] += v;
  }
}

function renderAudioWav(events, totalSec, wavPath) {
  const N = Math.ceil(totalSec * SR);
  const musicDry = new Float32Array(N);
  const spaceIn = new Float32Array(N);
  const sfxDry = new Float32Array(N);
  const rand = seededRand(20261130);
  const pluckCache = new Map();

  // 按时间段渲染每个 cue（opening / play / ending）
  const cueSegments = [];
  const cueEvents = events.filter((e) => e.type === 'cue' || e.type === 'stop').sort((a, b) => a.t - b.t);
  for (let i = 0; i < cueEvents.length; i++) {
    const ev = cueEvents[i];
    if (ev.type === 'stop') continue;
    const endT = cueEvents[i + 1]?.t ?? totalSec;
    if (endT > ev.t + 0.05) cueSegments.push({ cue: ev.cue, start: Math.max(0, ev.t), end: Math.min(totalSec, endT) });
  }

  for (const seg of cueSegments) {
    const cfg = CUES[seg.cue];
    if (!cfg) continue;
    const beatSec = cfg.beatMs / 1000;
    const segBuf = new Float32Array(N);
    const segSpace = new Float32Array(N);
    let step = 0;
    for (let t = seg.start + 0.08; t < seg.end - 0.1; t += beatSec) {
      const s = cfg.steps[step % cfg.steps.length];
      if (s) {
        if (s.bass) addQin(segBuf, segSpace, s.bass, t, 0.42, pluckCache, rand);
        s.qin?.forEach((f, idx) => addQin(segBuf, segSpace, f, t + idx * 0.045, 0.34, pluckCache, rand));
        if (s.xiao) addXiao(segBuf, segSpace, s.xiao, t, beatSec * 3.2, 0.1, rand);
      }
      step += 1;
    }
    // 淡淡风雪底噪
    const sIdx = Math.floor(seg.start * SR);
    const eIdx = Math.floor(seg.end * SR);
    let b = 0;
    let lp = 0;
    const lpAlpha = (2 * Math.PI * 500) / (SR + 2 * Math.PI * 500);
    for (let i = sIdx; i < eIdx && i < N; i++) {
      b = b * 0.985 + (rand() * 2 - 1) * 0.015;
      lp += lpAlpha * (b * 4.5 - lp);
      const env = Math.min(1, (i - sIdx) / (SR * 0.7), (eIdx - i) / (SR * 0.5));
      const w = lp * 0.075 * env;
      segBuf[i] += w;
      segSpace[i] += w * 0.5;
    }
    // 段落包络淡入淡出
    const fadeInSamples = Math.floor(SR * 0.5);
    const fadeOutSamples = Math.floor(SR * 0.6);
    for (let i = sIdx; i < Math.min(N, eIdx + Math.floor(SR * 1.2)); i++) {
      const fi = i < sIdx + fadeInSamples ? (i - sIdx) / fadeInSamples : 1;
      const fo = i > eIdx ? Math.max(0, 1 - (i - eIdx) / fadeOutSamples) : 1;
      const k = fi * fo * 0.58;
      musicDry[i] += segBuf[i] * k;
      spaceIn[i] += segSpace[i] * k;
    }
  }

  // 叠加全部交互音效事件
  for (const ev of events) {
    if (ev.t < 0 || ev.t >= totalSec - 0.05) continue;
    if (ev.type === 'select') {
      addBurst(sfxDry, spaceIn, ev.t, 0.09, 3200, 0.9, 0.28, false, rand);
    } else if (ev.type === 'clash') {
      addBurst(sfxDry, spaceIn, ev.t, 0.12, 1700, 5.0, ev.hit ? 0.85 : 0.55, true, rand);
      addThump(sfxDry, spaceIn, ev.t, ev.hit ? 150 : 110, 45, 0.32, ev.hit ? 0.55 : 0.35);
    } else if (ev.type === 'unlock') {
      [523.25, 1318.5, 2093].forEach((f, idx) => addXiao(sfxDry, spaceIn, f, ev.t, 1.8 - idx * 0.35, 0.12 / (idx + 1), rand));
    } else if (ev.type === 'stamp') {
      addThump(sfxDry, spaceIn, ev.t, 120, 38, 0.45, 0.7);
      addBurst(sfxDry, spaceIn, ev.t, 0.08, 600, 1.2, 0.45, true, rand);
    }
  }

  // 轻量立体声双延迟空间残响（0.16s L / 0.24s R）
  const dL = Math.floor(0.16 * SR);
  const dR = Math.floor(0.24 * SR);
  const bufL = new Float32Array(N);
  const bufR = new Float32Array(N);
  const aL = (2 * Math.PI * 1600) / (SR + 2 * Math.PI * 1600);
  const aR = (2 * Math.PI * 1500) / (SR + 2 * Math.PI * 1500);
  let lpL = 0;
  let lpR = 0;
  for (let i = 0; i < N; i++) {
    const delayedL = i >= dL ? bufL[i - dL] : 0;
    const delayedR = i >= dR ? bufR[i - dR] : 0;
    lpL += aL * (spaceIn[i] + delayedL * 0.26 - lpL);
    lpR += aR * (spaceIn[i] + delayedR * 0.24 - lpR);
    bufL[i] = lpL;
    bufR[i] = lpR;
  }

  // 合成立体声 + 软限幅，片尾 0.8s 平滑收尾
  const pcm = Buffer.alloc(N * 4);
  const tailFade = Math.floor(SR * 0.8);
  let peak = 0;
  const stereo = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) {
    const endEnv = i > N - tailFade ? (N - i) / tailFade : 1;
    const dry = (musicDry[i] + sfxDry[i]) * 0.85;
    const l = Math.tanh((dry + bufL[i] * 0.34) * 1.15) * endEnv;
    const r = Math.tanh((dry + bufR[i] * 0.34) * 1.15) * endEnv;
    stereo[i * 2] = l;
    stereo[i * 2 + 1] = r;
    peak = Math.max(peak, Math.abs(l), Math.abs(r));
  }
  const norm = peak > 0.001 ? Math.min(1.4, 0.86 / peak) : 1;
  for (let i = 0; i < N * 2; i++) {
    const v = Math.max(-1, Math.min(1, stereo[i] * norm));
    pcm.writeInt16LE(Math.round(v * 32767), i * 2);
  }

  const hdr = Buffer.alloc(44);
  hdr.write('RIFF', 0);
  hdr.writeUInt32LE(36 + pcm.length, 4);
  hdr.write('WAVEfmt ', 8);
  hdr.writeUInt32LE(16, 16);
  hdr.writeUInt16LE(1, 20);
  hdr.writeUInt16LE(2, 22);
  hdr.writeUInt32LE(SR, 24);
  hdr.writeUInt32LE(SR * 4, 28);
  hdr.writeUInt16LE(4, 32);
  hdr.writeUInt16LE(16, 34);
  hdr.write('data', 36);
  hdr.writeUInt32LE(pcm.length, 40);
  fs.writeFileSync(wavPath, Buffer.concat([hdr, pcm]));
}

function decodeAudioStereo48k(mp3Path) {
  const raw = execFileSync(
    'ffmpeg',
    ['-v', 'error', '-i', mp3Path, '-f', 'f32le', '-acodec', 'pcm_f32le', '-ar', String(SR), '-ac', '2', '-'],
    { maxBuffer: 256 * 1024 * 1024 }
  );
  return new Float32Array(raw.buffer, raw.byteOffset, Math.floor(raw.byteLength / 4));
}

function renderStudioSoundtrackWav(events, totalSec, wavPath) {
  const N = Math.ceil(totalSec * SR);
  const bgmL = new Float32Array(N);
  const bgmR = new Float32Array(N);
  const voiceL = new Float32Array(N);
  const voiceR = new Float32Array(N);
  const sfxDry = new Float32Array(N);
  const spaceIn = new Float32Array(N);
  const rand = seededRand(20261201);

  // 1) 加载真实 Lyria 3 Pro 原声配乐 public/audio/bgm/zhuying.mp3，循环铺底并按 cue 淡入淡出
  const bgmPath = path.join(ROOT, 'public', 'audio', 'bgm', 'zhuying.mp3');
  const bgmSamples = fs.existsSync(bgmPath) ? decodeAudioStereo48k(bgmPath) : null;
  const firstCue = events.find((e) => e.type === 'cue');
  const bgmStartSample = Math.floor(Math.max(0, firstCue ? firstCue.t : 0.4) * SR);
  if (bgmSamples && bgmSamples.length > 2) {
    const bgmFrames = Math.floor(bgmSamples.length / 2);
    const fadeIn = Math.floor(SR * 1.4);
    const fadeOut = Math.floor(SR * 2.2);
    for (let i = bgmStartSample; i < N; i++) {
      const k = (i - bgmStartSample) % bgmFrames;
      let env = 0.42;
      if (i - bgmStartSample < fadeIn) env *= (i - bgmStartSample) / fadeIn;
      if (N - i < fadeOut) env *= (N - i) / fadeOut;
      bgmL[i] = bgmSamples[k * 2] * env;
      bgmR[i] = bgmSamples[k * 2 + 1] * env;
    }
  }

  // 2) 按实机精确时间轴混入真实 Gemini TTS 预录语音（支持打断截断与防爆音淡出）
  const voiceMask = new Uint8Array(N);
  const vCache = new Map();
  const vStarts = events.filter((e) => e.type === 'voiceStart' && e.file).sort((a, b) => a.t - b.t);
  const vStops = events.filter((e) => e.type === 'voiceStop').sort((a, b) => a.t - b.t);
  for (let idx = 0; idx < vStarts.length; idx++) {
    const ev = vStarts[idx];
    const cleanFile = path.basename(ev.file.split('?')[0]);
    const fp = path.join(ROOT, 'public', 'audio', 'voice', cleanFile);
    if (!fs.existsSync(fp)) continue;
    let clip = vCache.get(cleanFile);
    if (!clip) {
      clip = decodeAudioStereo48k(fp);
      vCache.set(cleanFile, clip);
    }
    const clipFrames = Math.floor(clip.length / 2);
    const startIdx = Math.floor(Math.max(0, ev.t) * SR);
    const nextStartT = idx + 1 < vStarts.length ? vStarts[idx + 1].t : totalSec;
    const matchedStop = vStops.find((s) => s.t > ev.t + 0.12 && s.t <= nextStartT + 0.05 && (!s.file || s.file === ev.file));
    const endT = Math.min(totalSec, nextStartT, matchedStop ? matchedStop.t : totalSec);
    const maxFrames = Math.max(0, Math.min(clipFrames, Math.floor((endT - ev.t) * SR)));
    const fadeOutSamples = Math.min(Math.floor(SR * 0.06), maxFrames);
    const fadeInSamples = Math.min(Math.floor(SR * 0.015), maxFrames);
    for (let j = 0; j < maxFrames && startIdx + j < N; j++) {
      let g = 1.08;
      if (j < fadeInSamples) g *= j / fadeInSamples;
      if (maxFrames - j < fadeOutSamples) g *= (maxFrames - j) / fadeOutSamples;
      voiceL[startIdx + j] += clip[j * 2] * g;
      voiceR[startIdx + j] += clip[j * 2 + 1] * g;
      voiceMask[startIdx + j] = 1;
    }
  }

  // 3) 叠加清脆拟真交互音效（选卡/击鼓对质/密档解锁/朱砂落印）
  for (const ev of events) {
    if (ev.type === 'select') {
      addBurst(sfxDry, spaceIn, ev.t, 0.045, 920, 4.5, 0.14, false, rand);
    } else if (ev.type === 'clash') {
      addThump(sfxDry, spaceIn, ev.t, 130, 44, 0.24, 0.24);
      addBurst(sfxDry, spaceIn, ev.t, 0.14, 1500, 1.8, ev.hit ? 0.18 : 0.12, true, rand);
      if (ev.hit) {
        addBurst(sfxDry, spaceIn, ev.t + 0.03, 0.26, 2200, 6.0, 0.14, true, rand);
      }
    } else if (ev.type === 'unlock') {
      addThump(sfxDry, spaceIn, ev.t, 520, 780, 0.22, 0.12);
    } else if (ev.type === 'stamp') {
      addThump(sfxDry, spaceIn, ev.t, 110, 36, 0.3, 0.3);
      addBurst(sfxDry, spaceIn, ev.t + 0.02, 0.12, 800, 2.2, 0.15, true, rand);
    }
  }

  // 4) 平滑自动避让（人声出现时配乐自动降至 0.28x，人声结束平滑回升）并输出 16bit 48kHz 立体声 WAV
  const pcm = Buffer.alloc(N * 4);
  let duck = 1.0;
  const attStep = 1 / (SR * 0.12);
  const relStep = 1 / (SR * 0.38);
  for (let i = 0; i < N; i++) {
    const targetDuck = voiceMask[i] ? 0.28 : 1.0;
    if (targetDuck < duck) duck = Math.max(targetDuck, duck - attStep);
    else if (targetDuck > duck) duck = Math.min(targetDuck, duck + relStep);
    const l = Math.tanh((bgmL[i] * duck + voiceL[i] + sfxDry[i]) * 0.92);
    const r = Math.tanh((bgmR[i] * duck + voiceR[i] + sfxDry[i]) * 0.92);
    pcm.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(l * 32767))), i * 4);
    pcm.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(r * 32767))), i * 4 + 2);
  }

  const hdr = Buffer.alloc(44);
  hdr.write('RIFF', 0);
  hdr.writeUInt32LE(36 + pcm.length, 4);
  hdr.write('WAVEfmt ', 8);
  hdr.writeUInt32LE(16, 16);
  hdr.writeUInt16LE(1, 20);
  hdr.writeUInt16LE(2, 22);
  hdr.writeUInt32LE(SR, 24);
  hdr.writeUInt32LE(SR * 4, 28);
  hdr.writeUInt16LE(4, 32);
  hdr.writeUInt16LE(16, 34);
  hdr.write('data', 36);
  hdr.writeUInt32LE(pcm.length, 40);
  fs.writeFileSync(wavPath, Buffer.concat([hdr, pcm]));
  return vStarts.length;
}

// -------------------- CDP 控制与真实演示录制 --------------------
async function cdpConnect(port) {
  for (let i = 0; i < 50; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) {
        const ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((r, j) => {
          ws.onopen = r;
          ws.onerror = j;
        });
        let id = 0;
        const pending = new Map();
        const handlers = new Map();
        ws.onmessage = (e) => {
          const m = JSON.parse(String(e.data));
          if (m.id && pending.has(m.id)) {
            pending.get(m.id)(m);
            pending.delete(m.id);
          } else if (m.method && handlers.has(m.method)) {
            handlers.get(m.method).forEach((fn) => fn(m.params));
          }
        };
        return {
          send: (method, params = {}) =>
            new Promise((r) => {
              const i2 = ++id;
              pending.set(i2, r);
              ws.send(JSON.stringify({ id: i2, method, params }));
            }),
          on: (method, fn) => {
            if (!handlers.has(method)) handlers.set(method, []);
            handlers.get(method).push(fn);
          },
          close: () => ws.close(),
        };
      }
    } catch {
      /* retry */
    }
    await sleep(200);
  }
  throw new Error('CDP 连接失败');
}

const DEMO_INJECT = `(() => {
  if (window.__rsmDemoInjected) return;
  window.__rsmDemoInjected = true;
  try {
    localStorage.setItem('rashomon_voice_enabled_v2', '1');
    localStorage.setItem('rashomon_tour_done', '1');
  } catch {}
  window.__rsmEvents = [];
  const log = (type, extra = {}) => window.__rsmEvents.push({ type, t: Date.now() / 1000, ...extra });

  // 精确追踪每条 /audio/voice/*.mp3 的真实起播与打断时间戳（直接拦截 fetch + AudioBufferSourceNode.stop，零竞态）
  let activeVoiceFile = null;
  const origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    const resp = await origFetch(input, init);
    if (resp && resp.ok && url.includes('/audio/voice/')) {
      const m = url.match(/\\/audio\\/voice\\/([^?#]+\\.mp3)/);
      const file = m ? m[1] : '';
      if (file) {
        if (activeVoiceFile) log('voiceStop', { file: activeVoiceFile });
        activeVoiceFile = file;
        log('voiceStart', { file });
      }
    }
    return resp;
  };
  if (typeof AudioBufferSourceNode !== 'undefined') {
    const origStop = AudioBufferSourceNode.prototype.stop;
    AudioBufferSourceNode.prototype.stop = function (...args) {
      try {
        const dur = this.buffer ? this.buffer.duration : 0;
        // BGM 为 ~70s 循环，人声片段为 1.2s–45s 非循环
        if (!this.loop && dur > 1.2 && dur < 45 && activeVoiceFile) {
          log('voiceStop', { file: activeVoiceFile });
          activeVoiceFile = null;
        }
      } catch {}
      return origStop.apply(this, args);
    };
  }

  // 注入点击水波纹（让观看演示视频的读者清晰定位每一次点击）
  const addRippleStyle = () => {
    if (document.getElementById('rsm-demo-style')) return;
    const st = document.createElement('style');
    st.id = 'rsm-demo-style';
    st.textContent = \`
      .rsm-ripple {
        position: fixed; z-index: 99999; pointer-events: none;
        width: 34px; height: 34px; margin: -17px 0 0 -17px;
        border-radius: 50%; border: 2px solid rgba(226, 98, 72, 0.92);
        background: radial-gradient(circle, rgba(214,169,87,0.35), transparent 70%);
        animation: rsmRip 0.55s ease-out forwards;
      }
      @keyframes rsmRip {
        0% { transform: scale(0.35); opacity: 1; }
        100% { transform: scale(1.65); opacity: 0; }
      }
    \`;
    (document.head || document.documentElement).appendChild(st);
  };
  window.addEventListener('DOMContentLoaded', addRippleStyle);
  window.addEventListener('mousedown', (e) => {
    addRippleStyle();
    const d = document.createElement('div');
    d.className = 'rsm-ripple';
    d.style.left = e.clientX + 'px';
    d.style.top = e.clientY + 'px';
    document.body?.appendChild(d);
    setTimeout(() => d.remove(), 600);
  }, true);

  // 尝试旁路录制 Web Audio 原声流（若无头浏览器限制静音则作为探测回退到精确事件重合成）
  let recChunks = [];
  let mediaRec = null;
  let mixDest = null;
  const NativeAC = window.AudioContext || window.webkitAudioContext;
  if (NativeAC) {
    const origConnect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (target, ...rest) {
      const res = origConnect.call(this, target, ...rest);
      try {
        if (target && this.context && target === this.context.destination) {
          if (!mixDest) {
            mixDest = this.context.createMediaStreamDestination();
            if (typeof MediaRecorder !== 'undefined') {
              mediaRec = new MediaRecorder(mixDest.stream, { mimeType: 'audio/webm;codecs=opus' });
              mediaRec.ondataavailable = (ev) => { if (ev.data.size > 0) recChunks.push(ev.data); };
              mediaRec.start(200);
            }
          }
          origConnect.call(this, mixDest);
        }
      } catch {}
      return res;
    };
  }
  window.__stopRecAudio = () => new Promise((resolve) => {
    if (!mediaRec || mediaRec.state === 'inactive') return resolve('');
    mediaRec.onstop = async () => {
      const blob = new Blob(recChunks, { type: 'audio/webm' });
      const buf = await blob.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      resolve(btoa(bin));
    };
    mediaRec.stop();
  });

  // 监听游戏阶段切换与对质结果弹窗，记录精确毫秒事件时间戳
  let lastPhase = '';
  let cutSeen = false;
  const scanDom = () => {
    const app = document.querySelector('.app');
    if (app) {
      const m = app.className.match(/phase-([a-z]+)/);
      const p = m ? m[1] : '';
      if (p && p !== lastPhase) {
        lastPhase = p;
        if (p === 'opening') log('cue', { cue: 'opening' });
        else if (p === 'briefing' || p === 'playing') log('cue', { cue: 'play' });
        else if (p === 'ended') log('cue', { cue: 'ending' });
        else if (p === 'home') log('stop');
      }
    }
    const cut = document.querySelector('.cut');
    if (cut && !cutSeen) {
      cutSeen = true;
      log('clash', { hit: cut.classList.contains('cut-hit') });
    } else if (!cut) {
      cutSeen = false;
    }
  };
  const mo = new MutationObserver(() => {
    scanDom();
    if (cutSeen && document.querySelector('.cut-chip.gold') && !window.__unlockLoggedThisCut) {
      window.__unlockLoggedThisCut = true;
      log('unlock');
    }
    if (!cutSeen) window.__unlockLoggedThisCut = false;
  });
  window.addEventListener('DOMContentLoaded', () => {
    scanDom();
    mo.observe(document.body, { attributes: true, childList: true, subtree: true, attributeFilter: ['class'] });
  });
  window.addEventListener('click', (e) => {
    const el = e.target?.closest?.('button, .slip, .ev, .mobile-tab, .gloss, .verdict-opts label');
    if (!el) return;
    if (el.textContent?.includes('落印成卷')) log('stamp');
    else if (!el.textContent?.includes('对质')) log('select');
  }, true);
})()`;

async function recordScenario(name, { width, height, scale, mobile, outW, outH, outPath, runScript }) {
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), `rsm-vid-${name}-`));
  const profDir = path.join(workDir, 'prof');
  fs.mkdirSync(profDir);
  const port = 9450 + Math.floor(Math.random() * 350);
  const chrome = spawn(
    CHROME,
    [
      '--headless=new',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profDir}`,
      '--no-first-run',
      '--hide-scrollbars',
      '--autoplay-policy=no-user-gesture-required',
      'about:blank',
    ],
    { stdio: 'ignore' }
  );

  const frames = [];
  let frameSeq = 0;

  try {
    const c = await cdpConnect(port);
    await c.send('Page.enable');
    await c.send('Runtime.enable');
    await c.send('DOM.enable');
    await c.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile });
    await c.send('Page.addScriptToEvaluateOnNewDocument', { source: DEMO_INJECT });

    const ev = async (expr) =>
      (await c.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;

    const clickPoint = async (x, y) => {
      await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
      await sleep(40);
      await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
      await sleep(45);
      await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    };

    const getCenter = (selectorOrText, isButtonText = false) =>
      ev(
        isButtonText
          ? `(() => {
              const b = [...document.querySelectorAll('button')].find(x => x.textContent.replace(/\\s/g,'').includes(${JSON.stringify(selectorOrText)}) && x.offsetParent !== null);
              if (!b) return null;
              b.scrollIntoView({ behavior: 'instant', block: 'center' });
              const r = b.getBoundingClientRect();
              return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
            })()`
          : `(() => {
              const b = document.querySelector(${JSON.stringify(selectorOrText)});
              if (!b) return null;
              b.scrollIntoView({ behavior: 'instant', block: 'center' });
              const r = b.getBoundingClientRect();
              return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
            })()`
      );

    const clickText = async (txt) => {
      const pt = await getCenter(txt, true);
      if (!pt) throw new Error(`找不到按钮: ${txt}`);
      await clickPoint(pt.x, pt.y);
    };

    const clickSel = async (sel) => {
      const pt = await getCenter(sel, false);
      if (!pt) throw new Error(`找不到元素: ${sel}`);
      await clickPoint(pt.x, pt.y);
    };

    const pickCard = async (summary) => {
      const needTab = await ev(`(() => {
        const tabs = document.querySelector('.mobile-tabs');
        if (!tabs || getComputedStyle(tabs).display === 'none') return null;
        const target = [...document.querySelectorAll('.slip, .ev')].find(x => x.textContent.includes(${JSON.stringify(summary)}));
        if (!target) return null;
        const row = target.closest('.row');
        if (row) return row.querySelector('.npc-name strong')?.textContent ?? null;
        if (target.closest('.evidence')) return '物证';
        return null;
      })()`);
      if (needTab) {
        const ptTab = await ev(`(() => {
          const b = [...document.querySelectorAll('.mobile-tab')].find(x => x.textContent.includes(${JSON.stringify(needTab)}));
          if (!b) return null;
          b.scrollIntoView({ behavior: 'instant', block: 'center' });
          const r = b.getBoundingClientRect();
          return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        })()`);
        if (ptTab) {
          await clickPoint(ptTab.x, ptTab.y);
          await sleep(420);
        }
      }
      const pt = await ev(`(() => {
        const b = [...document.querySelectorAll('.slip, .ev')].find(x => x.textContent.includes(${JSON.stringify(summary)}));
        if (!b) return null;
        b.scrollIntoView({ behavior: 'instant', block: 'center' });
        const r = b.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      })()`);
      if (!pt) throw new Error(`找不到卡牌: ${summary}`);
      await clickPoint(pt.x, pt.y);
    };

    const typeInput = async (sel, text) => {
      await clickSel(sel);
      await sleep(120);
      for (const ch of text) {
        await c.send('Input.dispatchKeyEvent', { type: 'char', text: ch });
        await sleep(42);
      }
    };

    const waitCutAndClose = async (holdMs) => {
      for (let i = 0; i < 160; i++) {
        const hasCut = await ev(`Boolean(document.querySelector('.cut'))`);
        if (hasCut) break;
        await sleep(150);
      }
      await sleep(holdMs);
      // 先点一下让打字机立即完成，若已经完成则直接继续
      await clickSel('.cut-hint-btn');
      await sleep(220);
      const stillOpen = await ev(`Boolean(document.querySelector('.cut'))`);
      if (stillOpen) {
        await clickSel('.cut-hint-btn');
        await sleep(260);
      }
    };

    c.on('Page.screencastFrame', (params) => {
      c.send('Page.screencastFrameAck', { sessionId: params.sessionId }).catch(() => {});
      const fp = path.join(workDir, `frame_${String(++frameSeq).padStart(5, '0')}.jpg`);
      fs.writeFileSync(fp, Buffer.from(params.data, 'base64'));
      const wall = Date.now() / 1000;
      const mdTs = params.metadata?.timestamp;
      const ts = mdTs && Math.abs(mdTs - wall) < 60 ? mdTs : wall;
      frames.push({ fp, ts });
    });

    await c.send('Page.navigate', { url: URL });
    await sleep(400);
    await c.send('Page.startScreencast', { format: 'jpeg', quality: 92, everyNthFrame: 1 });

    await runScript({ c, ev, clickPoint, clickText, clickSel, pickCard, typeInput, waitCutAndClose });

    const endWall = Date.now() / 1000;
    await c.send('Page.stopScreencast');
    await sleep(200);

    const rawEvents = (await ev(`window.__rsmEvents`)) || [];
    const capturedWebmB64 = await ev(`window.__stopRecAudio()`);
    c.close();

    if (frames.length < 5) throw new Error(`录屏帧数过少: ${frames.length}`);
    const t0 = frames[0].ts;
    const totalSec = Math.max(5, endWall - t0);

    // 写 concat 列表，精准按实际帧间隔合成 30fps 视频
    const lines = [];
    for (let i = 0; i < frames.length; i++) {
      const nextTs = i < frames.length - 1 ? frames[i + 1].ts : t0 + totalSec;
      const dur = Math.max(0.016, nextTs - frames[i].ts);
      lines.push(`file '${frames[i].fp.replace(/'/g, "'\\''")}'`);
      lines.push(`duration ${dur.toFixed(4)}`);
    }
    lines.push(`file '${frames[frames.length - 1].fp.replace(/'/g, "'\\''")}'`);
    const concatPath = path.join(workDir, 'concat.txt');
    fs.writeFileSync(concatPath, lines.join('\n'));

    // 使用真实 Lyria 3 Pro 配乐母带 + 毫秒级对齐的 Gemini TTS 原声语音 + 交互音效合成无损 48kHz 音轨
    const audioInput = path.join(workDir, 'soundtrack.wav');
    const relEvents = rawEvents.map((e) => ({ ...e, t: Math.max(0, e.t - t0) }));
    const voiceCount = renderStudioSoundtrackWav(relEvents, totalSec + 0.5, audioInput);
    const audioFilter = ['-af', 'loudnorm=I=-16:TP=-1.5:LRA=11'];

    console.log(`[${name}] frames=${frames.length} totalSec=${totalSec.toFixed(1)}s events=${rawEvents.length} voices=${voiceCount} audio=studio-bgm+tts`);

    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-f', 'concat', '-safe', '0', '-i', concatPath,
        '-i', audioInput,
        '-vf', `scale=${outW}:${outH}:flags=lanczos`,
        ...audioFilter,
        '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', '30',
        '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2',
        '-t', totalSec.toFixed(2),
        '-movflags', '+faststart',
        outPath,
      ],
      { stdio: 'inherit' }
    );
  } finally {
    chrome.kill('SIGKILL');
    await sleep(250);
    try {
      fs.rmSync(workDir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
}

async function main() {
  const apiKey = process.env.MODELSCOPE_API_KEY || '';
  if (!apiKey) throw new Error('请通过 MODELSCOPE_API_KEY 传入密钥以录制真实云端 Qwen 台词');

  const srv = spawn('node', ['server/index.mjs'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT), MODELSCOPE_API_KEY: apiKey },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  try {
    for (let i = 0; i < 30; i++) {
      try {
        const r = await fetch(`http://127.0.0.1:${PORT}/api/health`);
        if (r.ok) {
          const j = await r.json();
          if (j.hasServerApiKey) break;
        }
      } catch {
        /* retry */
      }
      await sleep(200);
    }

    // 1. PC 横屏版：卷宗壹《烛影斧声》全配乐+全配音实机演示（故意打「孤臣代过 2/4」留悬念）
    await recordScenario('pc', {
      width: 1280,
      height: 720,
      scale: 1,
      mobile: false,
      outW: 1280,
      outH: 720,
      outPath: path.join(VIDEO_DIR, 'rashomon_pc_demo.mp4'),
      runScript: async ({ c, ev, clickText, clickSel, pickCard, typeInput, waitCutAndClose }) => {
        await sleep(2200);
        await clickText('启卷');
        // 完整展示三幕手动点击开场（Lyria 3 Pro 雪夜配乐渐入，无 (1/3) 冗余计数）
        await sleep(2400);
        await clickSel('.cine');
        await sleep(2400);
        await clickSel('.cine');
        await sleep(2400);
        await clickSel('.cine');
        await sleep(2800); // 展示卷宗简介与四位案中关联人物肖像
        await clickText('开始勘问');
        await sleep(1300);

        // 展示「破绽」问号说明气泡
        await clickSel('[aria-label="破绽说明"]');
        await sleep(1700);
        await clickSel('[aria-label="破绽说明"]');
        await sleep(450);

        // 第一轮对质：贾琰证词 × 御案物证「雪地柱斧印痕」（完整聆听角色配音 + 说书人旁白 + 贾琰甩锅对质语音）
        await pickCard('晋王空手出宫回府');
        await sleep(5200);
        await pickCard('雪地柱斧印痕');
        await sleep(6200);
        await typeInput('.dock-ask', '斧柄上的王府松烟墨从何而来？');
        await sleep(500);
        await clickText('对质');
        await waitCutAndClose(9500); // 贾琰甩锅配音 + 王继恩交出密档
        await sleep(900);

        // 第二轮示范“问非所问”：消耗两支烛火且口风升紧 + 聆听嘲讽回应
        await pickCard('官家召晋王对饮');
        await sleep(2200);
        await pickCard('晋王仪仗遣散大半');
        await sleep(2400);
        await clickText('对质');
        await waitCutAndClose(5200);
        await sleep(900);

        // 第三轮对质：用改口后的柱斧说法对照东华门更漏簿（说书人旁白 + 贾琰再次改口）
        await pickCard('扶过柱斧，转交了王继恩');
        await sleep(2600);
        await pickCard('东华门更漏簿');
        await sleep(5200);
        await clickText('对质');
        await waitCutAndClose(6800);
        await sleep(900);

        // 点开右上设置，展示真 Qwen 模型与规则审计日志，并更新精选图 06
        await clickSel('[aria-label="设置"]');
        await sleep(2000);
        const shot = await c.send('Page.captureScreenshot', { format: 'jpeg', quality: 92 });
        fs.writeFileSync(path.join(SHOWCASE_DIR, '06_rule_audit_log.jpg'), Buffer.from(shot.result.data, 'base64'));
        await clickText('关闭');
        await sleep(800);

        // 落笔：故意采信贾琰甩锅给王继恩的版本，并把第四条留为存疑 -> 触发「孤臣代过 2/4」
        await clickText('落笔');
        await sleep(1600);
        const pickVerdict = async (text) => {
          const pt = await ev(`(() => {
            const l = [...document.querySelectorAll('.verdict-opts label')].find(x => x.textContent.includes(${JSON.stringify(text)}));
            if (!l) return null;
            l.scrollIntoView({ behavior: 'smooth', block: 'center' });
            const r = l.getBoundingClientRect();
            return { x: r.left + 20, y: r.top + r.height / 2 };
          })()`);
          if (pt) await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...pt, button: 'left', clickCount: 1 });
          if (pt) await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...pt, button: 'left', clickCount: 1 });
        };
        await pickVerdict('晋王当夜没有出宫');
        await sleep(600);
        await pickVerdict('柱斧交给了王继恩，是他失手落雪');
        await sleep(600);
        await pickVerdict('召的是皇子德芳');
        await sleep(600);
        await ev(`(() => {
          const items = document.querySelectorAll('.verdict-item');
          const d = items[3];
          const l = [...(d?.querySelectorAll('.verdict-opts label') || [])].find(x => x.textContent.includes('记为存疑'));
          if (l) l.click();
        })()`);
        await sleep(900);

        await clickText('落印成卷');
        await sleep(4200);
        await ev(`window.scrollTo({ top: document.body.scrollHeight * 0.48, behavior: 'smooth' })`);
        await sleep(2200);
        await ev(`window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' })`);
        await sleep(3200);
      },
    });

    // 2. 手机竖屏版：卷宗壹《烛影斧声》全配乐+全配音实机演示（打「曲笔定本 罗生门结局 0/4」）
    await recordScenario('mobile', {
      width: 390,
      height: 844,
      scale: 2,
      mobile: true,
      outW: 780,
      outH: 1688,
      outPath: path.join(VIDEO_DIR, 'rashomon_mobile_demo.mp4'),
      runScript: async ({ ev, clickText, clickSel, pickCard, waitCutAndClose }) => {
        await sleep(2000);
        await clickText('启卷');
        await sleep(2200);
        await clickSel('.cine');
        await sleep(2200);
        await clickSel('.cine');
        await sleep(2200);
        await clickSel('.cine');
        await sleep(2400);
        await clickText('开始勘问');
        await sleep(1200);

        // 展示「口风」问号说明 + 称谓浮卡与槽位一键撤选
        await clickSel('[aria-label="口风说明"]');
        await sleep(1600);
        await clickSel('[aria-label="口风说明"]');
        await sleep(400);
        await pickCard('王继恩叩府才知驾崩');
        await sleep(3200);
        await clickSel('.reader .gloss');
        await sleep(1600);
        await clickSel('.gloss-pop');
        await sleep(400);
        await clickSel('.dock-slot.on');
        await sleep(500);

        // 第一轮：贾琰 × 雪地柱斧印痕（角色配音 + 说书人旁白 + 贾琰甩锅）
        await pickCard('晋王空手出宫回府');
        await sleep(4200);
        await pickCard('雪地柱斧印痕');
        await sleep(5800);
        await clickText('对质');
        await waitCutAndClose(8800);
        await sleep(800);

        // 第二轮：沈校尉 × 东华门更漏簿（沈校尉配音 + 说书人旁白 + 沈校尉招认）
        await pickCard('按兵部常规换门钥');
        await sleep(4200);
        await pickCard('东华门更漏簿');
        await sleep(5400);
        await clickText('对质');
        await waitCutAndClose(7200);
        await sleep(800);

        // 展示手机端勘录笔记抽屉
        await clickSel('.notes-toggle');
        await sleep(1800);
        await clickText('收起');
        await sleep(600);

        // 落笔：明明查出了两条真相，却全部照写官方口径 -> 触发「曲笔定本（罗生门结局）0/4」
        await clickText('落笔');
        await sleep(1800);
        await clickText('落印成卷');
        await sleep(4200);
        await ev(`window.scrollTo({ top: document.body.scrollHeight * 0.45, behavior: 'smooth' })`);
        await sleep(2000);
        await ev(`window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' })`);
        await sleep(3200);
      },
    });
  } finally {
    srv.kill('SIGKILL');
  }
}

await main();
