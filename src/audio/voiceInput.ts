/**
 * 《罗生门》语音输入控制器（追问麦克风）
 * - 主路径：Web Audio PCM 采样 → 16kHz 单声道 WAV 编码 → POST /api/asr（魔搭免费 Qwen3-ASR）
 * - 静音保护：时长 < 0.35s 或 RMS < 0.004 直接拦截，避免空白录音触发模型热词幻觉
 * - 兜底路径：当浏览器不支持 AudioContext/麦克风录制流或服务端不可达时，无缝切换浏览器原生 SpeechRecognition
 */

import { soundEngine } from './soundEngine';
import { voiceEngine } from './voiceEngine';

/** 将任意采样率 Float32 单声道音频线性重采样为 16kHz 16-bit PCM WAV，并计算 RMS 音量 */
export function encodeWavPcm16(
  samples: Float32Array,
  inputSampleRate: number,
  targetRate = 16000
): { wav: Uint8Array; rms: number } {
  const n = samples.length;
  if (n === 0 || inputSampleRate <= 0) {
    return { wav: new Uint8Array(44), rms: 0 };
  }
  let sqSum = 0;
  for (let i = 0; i < n; i++) sqSum += samples[i] * samples[i];
  const rms = Math.sqrt(sqSum / n);

  const ratio = inputSampleRate / targetRate;
  const outLen = Math.max(1, Math.round(n / ratio));
  const dataBytes = outLen * 2;
  const wav = new Uint8Array(44 + dataBytes);
  const view = new DataView(wav.buffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) wav[offset + i] = str.charCodeAt(i);
  };
  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeAscii(36, 'data');
  view.setUint32(40, dataBytes, true);

  let off = 44;
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const i0 = Math.min(n - 1, Math.floor(pos));
    const i1 = Math.min(n - 1, i0 + 1);
    const frac = pos - i0;
    const s = samples[i0] * (1 - frac) + samples[i1] * frac;
    const clamped = Math.max(-1, Math.min(1, s));
    view.setInt16(off, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    off += 2;
  }

  return { wav, rms };
}

export interface AsrResult {
  ok: boolean;
  text?: string;
  error?: string;
  modelName?: string;
}

type SpeechRecCtor = new () => {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

function getBrowserSpeechRec(): SpeechRecCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: SpeechRecCtor; webkitSpeechRecognition?: SpeechRecCtor };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export class VoiceInputController {
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private processor: ScriptProcessorNode | null = null;
  private chunks: Float32Array[] = [];
  private sampleRate = 16000;
  private startedAt = 0;
  private maxTimer: number | null = null;
  private userDashScopeKey = '';

  private speechRec: InstanceType<SpeechRecCtor> | null = null;
  private speechRecText = '';
  private speechRecDone: ((res: AsrResult) => void) | null = null;
  private mode: 'wav' | 'browser-rec' | null = null;

  public configure(opts: { userDashScopeKey?: string }) {
    if (typeof opts.userDashScopeKey === 'string') this.userDashScopeKey = opts.userDashScopeKey;
  }

  public isActive(): boolean {
    return this.mode !== null;
  }

  private cleanupAudio() {
    if (this.maxTimer !== null) {
      clearTimeout(this.maxTimer);
      this.maxTimer = null;
    }
    try {
      this.processor?.disconnect();
      this.source?.disconnect();
    } catch {
      // 忽略
    }
    this.processor = null;
    this.source = null;
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
    soundEngine.setVoiceDucking(false);
  }

  public cancel() {
    this.cleanupAudio();
    if (this.speechRec) {
      try {
        this.speechRec.abort();
      } catch {
        // 忽略
      }
      this.speechRec = null;
    }
    this.speechRecDone = null;
    this.chunks = [];
    this.mode = null;
  }

  public async start(onAutoStop: () => void, onInterim?: (partial: string) => void): Promise<{ ok: boolean; error?: string }> {
    this.cancel();
    voiceEngine.stop();
    soundEngine.setVoiceDucking(true);

    const hasMedia = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
    const Ctx =
      typeof window !== 'undefined'
        ? window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        : undefined;

    if (hasMedia && Ctx) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
        });
        const ctx = new Ctx();
        if (ctx.state === 'suspended') await ctx.resume();
        const source = ctx.createMediaStreamSource(stream);
        const processor = ctx.createScriptProcessor(4096, 1, 1);
        this.chunks = [];
        this.sampleRate = ctx.sampleRate || 16000;
        processor.onaudioprocess = (ev) => {
          const data = ev.inputBuffer.getChannelData(0);
          this.chunks.push(new Float32Array(data));
        };
        // 将处理节点挂至静音增益再连向 destination，确保 Chrome/Safari 稳定驱动采样回调
        const silentOut = ctx.createGain();
        silentOut.gain.value = 0;
        source.connect(processor);
        processor.connect(silentOut);
        silentOut.connect(ctx.destination);

        this.stream = stream;
        this.ctx = ctx;
        this.source = source;
        this.processor = processor;
        this.startedAt = performance.now();
        this.mode = 'wav';
        this.maxTimer = window.setTimeout(onAutoStop, 15000);
        return { ok: true };
      } catch (err) {
        this.cleanupAudio();
        const name = err && typeof err === 'object' && 'name' in err ? String(err.name) : '';
        if (/NotAllowed|PermissionDenied/i.test(name)) {
          return { ok: false, error: '请先允许浏览器使用麦克风权限' };
        }
        if (/NotFound|DevicesNotFound/i.test(name)) {
          return { ok: false, error: '未检测到可用麦克风' };
        }
        // 其他媒体异常再尝试原生 SpeechRecognition 容灾
      }
    }

    const Rec = getBrowserSpeechRec();
    if (Rec) {
      try {
        const rec = new Rec();
        rec.lang = 'zh-CN';
        rec.interimResults = true;
        rec.continuous = true;
        rec.maxAlternatives = 1;
        this.speechRecText = '';
        rec.onresult = (ev) => {
          let txt = '';
          for (let i = 0; i < ev.results.length; i++) {
            txt += ev.results[i][0]?.transcript || '';
          }
          this.speechRecText = txt.trim();
          if (this.speechRecText) onInterim?.(this.speechRecText);
        };
        rec.onerror = (ev) => {
          const cb = this.speechRecDone;
          this.speechRecDone = null;
          this.mode = null;
          soundEngine.setVoiceDucking(false);
          cb?.({ ok: false, error: ev.error === 'not-allowed' ? '请允许麦克风权限' : '浏览器语音识别失败' });
        };
        rec.onend = () => {
          const cb = this.speechRecDone;
          this.speechRecDone = null;
          this.mode = null;
          soundEngine.setVoiceDucking(false);
          if (cb) {
            cb(this.speechRecText ? { ok: true, text: this.speechRecText, modelName: '浏览器语音识别' } : { ok: false, error: '未听清声音，请重试' });
          }
        };
        rec.start();
        this.speechRec = rec;
        this.mode = 'browser-rec';
        this.maxTimer = window.setTimeout(onAutoStop, 15000);
        return { ok: true };
      } catch {
        soundEngine.setVoiceDucking(false);
      }
    }

    soundEngine.setVoiceDucking(false);
    return { ok: false, error: '当前浏览器不支持麦克风录音，请直接打字或换用系统浏览器' };
  }

  public async stop(): Promise<AsrResult> {
    if (this.mode === 'browser-rec' && this.speechRec) {
      if (this.maxTimer !== null) {
        clearTimeout(this.maxTimer);
        this.maxTimer = null;
      }
      return await new Promise<AsrResult>((resolve) => {
        this.speechRecDone = resolve;
        try {
          this.speechRec?.stop();
        } catch {
          this.mode = null;
          soundEngine.setVoiceDucking(false);
          resolve(this.speechRecText ? { ok: true, text: this.speechRecText } : { ok: false, error: '未听清声音，请重试' });
        }
        setTimeout(() => {
          if (this.speechRecDone === resolve) {
            this.speechRecDone = null;
            this.mode = null;
            soundEngine.setVoiceDucking(false);
            resolve(this.speechRecText ? { ok: true, text: this.speechRecText } : { ok: false, error: '语音识别超时' });
          }
        }, 2500);
      });
    }

    if (this.mode !== 'wav') {
      this.cancel();
      return { ok: false, error: '未在录音状态' };
    }

    const durationSec = (performance.now() - this.startedAt) / 1000;
    const chunks = this.chunks;
    const sr = this.sampleRate;
    this.chunks = [];
    this.mode = null;
    this.cleanupAudio();

    const totalLen = chunks.reduce((sum, c) => sum + c.length, 0);
    if (durationSec < 0.35 || totalLen < sr * 0.25) {
      return { ok: false, error: '说话时间太短，请点击麦克风说完后再点结束' };
    }

    const merged = new Float32Array(totalLen);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.length;
    }

    const { wav, rms } = encodeWavPcm16(merged, sr, 16000);
    if (rms < 0.004) {
      return { ok: false, error: '未听清声音，请靠近麦克风重试' };
    }

    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 14000);
      const headers: Record<string, string> = { 'Content-Type': 'audio/wav' };
      if (this.userDashScopeKey.trim()) headers['X-DashScope-Key'] = this.userDashScopeKey.trim();
      const bodyCopy = new Uint8Array(wav.byteLength);
      bodyCopy.set(wav);
      const resp = await fetch('/api/asr', {
        method: 'POST',
        signal: ctrl.signal,
        headers,
        body: bodyCopy.buffer,
      });
      clearTimeout(timer);
      const data = (await resp.json()) as { ok?: boolean; text?: string; reason?: string; modelName?: string };
      if (!resp.ok || !data.ok || !data.text?.trim()) {
        return { ok: false, error: data.reason || '未能识别出追问内容' };
      }
      return { ok: true, text: data.text.trim(), modelName: data.modelName || 'Qwen/Qwen3-ASR' };
    } catch {
      return { ok: false, error: '语音识别请求超时，可直接打字输入' };
    }
  }
}
