/**
 * 《罗生门》NPC 分角色语音配音引擎
 * - 主通道：POST /api/tts（服务端内置 sherpa-onnx 多说话人中文神经语音 / 可选百炼 Qwen3-TTS）
 *   返回的 WAV 走已解锁的 Web Audio soundEngine 播放，彻底规避微信/鸿蒙/Safari 自动播放拦截
 * - 容灾通道：当服务端无本地语音（如纯边缘函数镜像）时，降级至同步手势浏览器原生 SpeechSynthesis
 * - 独立开关记忆 + 即时打断防重叠 + 背景古琴自动闪避
 */

import { soundEngine } from './soundEngine';

export type VoiceRole = 'jia' | 'wang' | 'shen' | 'narrator';

export interface SpeakOptions {
  id: string;
  text: string;
  npcId: VoiceRole;
  mood?: 'calm' | 'guarded' | 'sweating' | 'broken';
  userDashScopeKey?: string;
}

export interface VoiceStateSnapshot {
  enabled: boolean;
  speakingId: string | null;
}

const STORAGE_KEY = 'rashomon_voice_enabled';

const ROLE_PROFILES: Record<VoiceRole, { pitch: number; rate: number; hints: RegExp[] }> = {
  jia: {
    pitch: 0.78,
    rate: 0.92,
    hints: [/Yunxi|Kangkang|Eddy|Reed|Li-?Mu|Yunjian|Male|男/i, /zh[-_]?CN/i],
  },
  wang: {
    pitch: 1.3,
    rate: 1.08,
    hints: [/Yunxia|Xiaoyi|Flo|Sandy|Mei-?Jia|Sin-?Ji|Ting-?ting|Female|女/i, /zh[-_]?CN/i],
  },
  shen: {
    pitch: 0.66,
    rate: 0.96,
    hints: [/Yunjian|Yunyang|Grandpa|Rocko|Kangkang|Eddy|Male|男/i, /zh[-_]?CN/i],
  },
  narrator: {
    pitch: 0.98,
    rate: 0.98,
    hints: [/Ting-?ting|Xiaoxiao|Mei-?Jia|zh[-_]?CN/i],
  },
};

/** 提取适合角色口播的对白（若带“……”则剥去旁白仅读人物原话，否则去除括号舞台指示） */
export function extractSpokenText(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const quoted: string[] = [];
  const re = /[“「]([^”」]+)[”」]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(trimmed)) !== null) {
    const seg = m[1].trim();
    if (seg) quoted.push(seg);
  }
  const chosen = quoted.length > 0 ? quoted.join(' ') : trimmed;
  return chosen
    .replace(/（[^）]*）/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function readStoredEnabled(): boolean {
  try {
    if (typeof localStorage === 'undefined') return true;
    const val = localStorage.getItem(STORAGE_KEY);
    return val === null ? true : val === '1';
  } catch {
    return true;
  }
}

function writeStoredEnabled(v: boolean) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, v ? '1' : '0');
  } catch {
    // 忽略无痕模式写入受限
  }
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

class VoiceEngine {
  private enabled = readStoredEnabled();
  private muted = false;
  private speakingId: string | null = null;
  private playSeq = 0;
  private serverHasLocalTts = true;
  private serverHasDashScope = false;
  private userDashScopeKey = '';
  private fetchCtrl: AbortController | null = null;
  private safetyTimer: number | null = null;
  private bufferCache = new Map<string, ArrayBuffer>();
  private listeners = new Set<(snap: VoiceStateSnapshot) => void>();

  public configure(opts: { serverHasLocalTts?: boolean; serverHasDashScope?: boolean; userDashScopeKey?: string }) {
    if (typeof opts.serverHasLocalTts === 'boolean') this.serverHasLocalTts = opts.serverHasLocalTts;
    if (typeof opts.serverHasDashScope === 'boolean') this.serverHasDashScope = opts.serverHasDashScope;
    if (typeof opts.userDashScopeKey === 'string') this.userDashScopeKey = opts.userDashScopeKey;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public getSnapshot(): VoiceStateSnapshot {
    return { enabled: this.enabled, speakingId: this.speakingId };
  }

  public subscribe(fn: (snap: VoiceStateSnapshot) => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit() {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
  }

  public setEnabled(next: boolean) {
    this.enabled = next;
    writeStoredEnabled(next);
    if (!next) {
      this.playSeq += 1;
      this.clearActiveMedia();
      this.speakingId = null;
      soundEngine.setVoiceDucking(false);
    }
    this.emit();
  }

  public setMuted(m: boolean) {
    this.muted = m;
    if (m) this.stop();
  }

  /** 在用户手势内同步唤醒 Web Audio，保证异步请求返回后可自动演述 */
  public unlock() {
    if (typeof window === 'undefined' || !this.enabled || this.muted) return;
    soundEngine.unlockAudio();
  }

  private clearActiveMedia() {
    if (this.safetyTimer !== null) {
      clearTimeout(this.safetyTimer);
      this.safetyTimer = null;
    }
    if (this.fetchCtrl) {
      this.fetchCtrl.abort();
      this.fetchCtrl = null;
    }
    soundEngine.stopVoiceBuffer();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // 忽略
      }
    }
  }

  public stop() {
    this.playSeq += 1;
    this.clearActiveMedia();
    if (this.speakingId !== null) {
      this.speakingId = null;
      this.emit();
    }
    soundEngine.setVoiceDucking(false);
  }

  private finishPlayback(seq: number) {
    if (this.playSeq !== seq) return;
    if (this.safetyTimer !== null) {
      clearTimeout(this.safetyTimer);
      this.safetyTimer = null;
    }
    this.speakingId = null;
    this.emit();
    soundEngine.setVoiceDucking(false);
  }

  private pickBrowserVoice(role: VoiceRole, voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
    const zh = voices.filter((v) => /^zh/i.test(v.lang));
    if (zh.length === 0) return null;
    const hints = ROLE_PROFILES[role].hints;
    const findMatch = (excludeName?: string) => {
      for (const re of hints) {
        const hit = zh.find((v) => re.test(`${v.name} ${v.lang}`) && v.name !== excludeName);
        if (hit) return hit;
      }
      return zh.find((v) => v.name !== excludeName) ?? zh[0];
    };
    if (role === 'shen' && zh.length > 1) {
      const jiaVoice = this.pickBrowserVoice('jia', voices);
      const shenHit = findMatch(jiaVoice?.name);
      if (shenHit) return shenHit;
    }
    return findMatch();
  }

  private async tryServerTts(
    spoken: string,
    npcId: VoiceRole,
    mood: SpeakOptions['mood'],
    dashKey: string,
    seq: number
  ): Promise<boolean> {
    const cacheKey = `${npcId}:${mood || 'calm'}:${spoken}`;
    let wavBuf = this.bufferCache.get(cacheKey);
    if (!wavBuf) {
      const ctrl = new AbortController();
      this.fetchCtrl = ctrl;
      try {
        const resp = await fetch('/api/tts', {
          method: 'POST',
          signal: ctrl.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: spoken,
            npcId,
            mood: mood || 'calm',
            userDashScopeKey: dashKey.trim() || undefined,
          }),
        });
        if (this.playSeq !== seq || !resp.ok) return false;
        const ct = resp.headers.get('content-type') || '';
        if (!ct.startsWith('audio/')) {
          if (!dashKey && !this.serverHasDashScope) this.serverHasLocalTts = false;
          return false;
        }
        wavBuf = await resp.arrayBuffer();
        if (wavBuf.byteLength < 64) return false;
        if (this.bufferCache.size >= 60) {
          const oldest = this.bufferCache.keys().next().value;
          if (oldest) this.bufferCache.delete(oldest);
        }
        this.bufferCache.set(cacheKey, wavBuf);
      } catch {
        return false;
      } finally {
        if (this.fetchCtrl === ctrl) this.fetchCtrl = null;
      }
    }

    if (this.playSeq !== seq || !this.enabled || this.muted) return false;
    const played = await soundEngine.playVoiceBuffer(wavBuf, () => this.finishPlayback(seq));
    if (!played) return false;
    this.safetyTimer = window.setTimeout(() => this.finishPlayback(seq), Math.max(10000, spoken.length * 620 + 4000));
    return true;
  }

  private speakViaBrowser(spoken: string, opts: SpeakOptions, seq: number) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.finishPlayback(seq);
      return;
    }
    const synth = window.speechSynthesis;
    const voices = synth.getVoices();
    const profile = ROLE_PROFILES[opts.npcId] || ROLE_PROFILES.narrator;
    let pitch = profile.pitch;
    let rate = profile.rate;
    if (opts.mood === 'sweating') {
      rate += 0.06;
      pitch += 0.06;
    } else if (opts.mood === 'broken') {
      rate -= 0.08;
      pitch -= 0.06;
    } else if (opts.mood === 'guarded') {
      rate -= 0.03;
      pitch -= 0.04;
    }

    const u = new SpeechSynthesisUtterance(spoken);
    u.lang = 'zh-CN';
    u.pitch = clamp(pitch, 0.5, 1.8);
    u.rate = clamp(rate, 0.65, 1.45);
    u.volume = 1;
    const chosen = this.pickBrowserVoice(opts.npcId, voices);
    if (chosen) u.voice = chosen;

    const maxWaitMs = Math.max(4500, spoken.length * 420 + 2500);
    this.safetyTimer = window.setTimeout(() => this.finishPlayback(seq), maxWaitMs);
    u.onend = () => this.finishPlayback(seq);
    u.onerror = () => this.finishPlayback(seq);

    try {
      synth.speak(u);
    } catch {
      this.finishPlayback(seq);
    }
  }

  public async speak(opts: SpeakOptions): Promise<void> {
    if (typeof window === 'undefined' || !this.enabled || this.muted) return;
    const spoken = extractSpokenText(opts.text).slice(0, 220);
    if (!spoken) return;

    const mySeq = ++this.playSeq;
    const wasBrowserSpeaking = 'speechSynthesis' in window && window.speechSynthesis.speaking;
    this.clearActiveMedia();
    this.speakingId = opts.id;
    this.emit();
    soundEngine.setVoiceDucking(true);

    const dashKey = (opts.userDashScopeKey ?? this.userDashScopeKey).trim();
    if (this.serverHasLocalTts || this.serverHasDashScope || dashKey) {
      const ok = await this.tryServerTts(spoken, opts.npcId, opts.mood, dashKey, mySeq);
      if (ok || this.playSeq !== mySeq) return;
    }

    if (this.playSeq !== mySeq || !this.enabled || this.muted) {
      this.finishPlayback(mySeq);
      return;
    }

    // 仅在刚取消浏览器语音时避开同帧 cancel+speak 静默缺陷，否则保持同步调用
    if (wasBrowserSpeaking) {
      window.setTimeout(() => {
        if (this.playSeq === mySeq && this.enabled && !this.muted) this.speakViaBrowser(spoken, opts, mySeq);
      }, 45);
    } else {
      this.speakViaBrowser(spoken, opts, mySeq);
    }
  }
}

export const voiceEngine = new VoiceEngine();
