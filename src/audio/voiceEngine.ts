/**
 * 《罗生门》NPC 分角色语音配音引擎
 * - 固定卡片（24 条证词/改口/密档/物证）：直读预烘焙的 24kHz Kokoro 纯男声静态 MP3，毫秒级秒播（双端零延迟）
 * - 动态对质过场（实时生成台词）：按句切分并流水线预取 POST /api/tts（24kHz Kokoro v1.1 / 可选百炼 Qwen3-TTS），
 *   经已解锁的 Web Audio soundEngine 无缝连播，彻底规避微信/鸿蒙/Safari 自动播放拦截
 * - 兜底容灾：当服务端无本地语音时平滑降级至浏览器同步 SpeechSynthesis
 */

import { soundEngine } from './soundEngine';
import { STATIC_VOICE_MAP } from './staticVoiceMap';

export type VoiceRole = 'jia' | 'wang' | 'shen' | 'lou' | 'su' | 'zhu' | 'narrator' | string;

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
  loading: boolean;
}

const STORAGE_KEY = 'rashomon_voice_enabled_v2';

const ROLE_PROFILES: Record<string, { pitch: number; rate: number; hints: RegExp[] }> = {
  jia: {
    pitch: 0.78,
    rate: 0.88,
    hints: [/Yunxi|Kangkang|Eddy|Reed|Li-?Mu|Yunjian|Male|男/i, /zh[-_]?CN/i],
  },
  wang: {
    pitch: 1.18,
    rate: 0.96,
    hints: [/Yunxi|Yunyang|Eddy|Kangkang|Male|男/i, /zh[-_]?CN/i],
  },
  shen: {
    pitch: 0.66,
    rate: 0.9,
    hints: [/Yunjian|Yunyang|Grandpa|Rocko|Kangkang|Eddy|Male|男/i, /zh[-_]?CN/i],
  },
  lou: {
    pitch: 1.12,
    rate: 0.95,
    hints: [/Yunxi|Eddy|Kangkang|Male|男/i, /zh[-_]?CN/i],
  },
  su: {
    pitch: 1.06,
    rate: 0.88,
    hints: [/Xiaoxiao|Ting-?ting|Mei-?Jia|Female|女/i, /zh[-_]?CN/i],
  },
  zhu: {
    pitch: 0.72,
    rate: 0.9,
    hints: [/Yunjian|Yunyang|Kangkang|Male|男/i, /zh[-_]?CN/i],
  },
  narrator: {
    pitch: 0.94,
    rate: 0.92,
    hints: [/Yunxi|Ting-?ting|Xiaoxiao|zh[-_]?CN/i],
  },
};

/** 提取适合角色口播的对白（若带“……”则剥去旁白仅读人物原话，否则去除括号舞台指示） */
export function extractSpokenText(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  let chosen = trimmed;
  if (
    (trimmed.startsWith('“') && trimmed.endsWith('”')) ||
    (trimmed.startsWith('「') && trimmed.endsWith('」'))
  ) {
    chosen = trimmed.slice(1, -1);
  } else {
    const quoted: string[] = [];
    const re = /[“「]([^”」]+)[”」]/g;
    let m: RegExpExecArray | null;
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

/** 将动态对质长台词切分为自然短句用于流水线预取，显著缩短首音等待时间 */
export function splitIntoClauses(spoken: string): string[] {
  const clean = spoken.trim();
  if (clean.length <= 22) return [clean];
  const rawParts = clean.match(/[^。？！；]+[。？！；]?/g) || [clean];
  const merged: string[] = [];
  for (const part of rawParts) {
    const p = part.trim();
    if (!p) continue;
    if (merged.length > 0 && (p.length <= 6 || merged[merged.length - 1].length < 8)) {
      merged[merged.length - 1] += p;
    } else {
      merged.push(p);
    }
  }
  return merged.length > 0 ? merged : [clean];
}

function readStoredEnabled(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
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
  private loading = false;
  private playSeq = 0;
  private serverHasLocalTts = true;
  private serverHasDashScope = false;
  private userDashScopeKey = '';
  private activeCtrls = new Set<AbortController>();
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
    return { enabled: this.enabled, speakingId: this.speakingId, loading: this.loading };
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
      this.loading = false;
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
    this.activeCtrls.forEach((c) => c.abort());
    this.activeCtrls.clear();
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
    if (this.speakingId !== null || this.loading) {
      this.speakingId = null;
      this.loading = false;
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
    this.loading = false;
    this.emit();
    soundEngine.setVoiceDucking(false);
  }

  private cacheBuffer(key: string, buf: ArrayBuffer) {
    if (this.bufferCache.size >= 80) {
      const oldest = this.bufferCache.keys().next().value;
      if (oldest) this.bufferCache.delete(oldest);
    }
    this.bufferCache.set(key, buf);
  }

  private async fetchStaticMp3(url: string, seq: number): Promise<ArrayBuffer | null> {
    const cacheKey = `static:${url}`;
    const hit = this.bufferCache.get(cacheKey);
    if (hit) return hit;
    const ctrl = new AbortController();
    this.activeCtrls.add(ctrl);
    try {
      const resp = await fetch(`${url}?v=k1`, { signal: ctrl.signal });
      if (this.playSeq !== seq || !resp.ok) return null;
      const buf = await resp.arrayBuffer();
      if (buf.byteLength < 256) return null;
      this.cacheBuffer(cacheKey, buf);
      return buf;
    } catch {
      return null;
    } finally {
      this.activeCtrls.delete(ctrl);
    }
  }

  private async fetchServerClause(
    clause: string,
    npcId: VoiceRole,
    mood: SpeakOptions['mood'],
    dashKey: string,
    seq: number
  ): Promise<ArrayBuffer | null> {
    const cacheKey = `srv:${npcId}:${mood || 'calm'}:${clause}`;
    const hit = this.bufferCache.get(cacheKey);
    if (hit) return hit;
    const ctrl = new AbortController();
    this.activeCtrls.add(ctrl);
    try {
      const resp = await fetch('/api/tts', {
        method: 'POST',
        signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: clause,
          npcId,
          mood: mood || 'calm',
          userDashScopeKey: dashKey.trim() || undefined,
        }),
      });
      if (this.playSeq !== seq || !resp.ok) return null;
      const ct = resp.headers.get('content-type') || '';
      if (!ct.startsWith('audio/')) {
        if (!dashKey && !this.serverHasDashScope) this.serverHasLocalTts = false;
        return null;
      }
      const buf = await resp.arrayBuffer();
      if (buf.byteLength < 64) return null;
      this.cacheBuffer(cacheKey, buf);
      return buf;
    } catch {
      return null;
    } finally {
      this.activeCtrls.delete(ctrl);
    }
  }

  private playBufferAsync(buf: ArrayBuffer, seq: number): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      if (this.playSeq !== seq || !this.enabled || this.muted) {
        resolve(false);
        return;
      }
      if (this.loading) {
        this.loading = false;
        this.emit();
      }
      void soundEngine.playVoiceBuffer(buf, () => resolve(true)).then((started) => {
        if (!started) resolve(false);
      });
    });
  }

  private pickBrowserVoice(role: VoiceRole, voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
    const zh = voices.filter((v) => /^zh/i.test(v.lang));
    if (zh.length === 0) return null;
    const hints = (ROLE_PROFILES[role] || ROLE_PROFILES.narrator).hints;
    for (const re of hints) {
      const hit = zh.find((v) => re.test(`${v.name} ${v.lang}`));
      if (hit) return hit;
    }
    return zh[0];
  }

  private speakViaBrowser(spoken: string, opts: SpeakOptions, seq: number) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.finishPlayback(seq);
      return;
    }
    this.loading = false;
    this.emit();
    const synth = window.speechSynthesis;
    const voices = synth.getVoices();
    const profile = ROLE_PROFILES[opts.npcId] || ROLE_PROFILES.narrator;
    const u = new SpeechSynthesisUtterance(spoken);
    u.lang = 'zh-CN';
    u.pitch = clamp(profile.pitch, 0.5, 1.8);
    u.rate = clamp(profile.rate, 0.65, 1.35);
    u.volume = 1;
    const chosen = this.pickBrowserVoice(opts.npcId, voices);
    if (chosen) u.voice = chosen;

    this.safetyTimer = window.setTimeout(() => this.finishPlayback(seq), Math.max(5000, spoken.length * 460 + 2500));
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
    this.loading = true;
    this.emit();
    soundEngine.setVoiceDucking(true);

    // 1. 优先命中 24 条预烘焙 24kHz Kokoro 静态 MP3（毫秒级秒播，零服务端 CPU）
    const staticUrl = STATIC_VOICE_MAP[`${opts.npcId}:${spoken}`];
    if (staticUrl) {
      const buf = await this.fetchStaticMp3(staticUrl, mySeq);
      if (this.playSeq !== mySeq) return;
      if (buf) {
        const ok = await this.playBufferAsync(buf, mySeq);
        if (ok || this.playSeq !== mySeq) {
          this.finishPlayback(mySeq);
          return;
        }
      }
    }

    // 2. 动态台词（对质过场）：按句流水线预取 24kHz Kokoro 语音并无缝连播
    const dashKey = (opts.userDashScopeKey ?? this.userDashScopeKey).trim();
    if (this.serverHasLocalTts || this.serverHasDashScope || dashKey) {
      const clauses = splitIntoClauses(spoken);
      let nextPromise: Promise<ArrayBuffer | null> | null = this.fetchServerClause(
        clauses[0],
        opts.npcId,
        opts.mood,
        dashKey,
        mySeq
      );
      let playedAny = false;
      for (let i = 0; i < clauses.length; i++) {
        const curBuf = await nextPromise;
        if (this.playSeq !== mySeq || !this.enabled || this.muted) return;
        if (!curBuf) break;
        // 播放本句的同时在后台并发合成下一句
        nextPromise =
          i + 1 < clauses.length
            ? this.fetchServerClause(clauses[i + 1], opts.npcId, opts.mood, dashKey, mySeq)
            : null;
        const ok = await this.playBufferAsync(curBuf, mySeq);
        if (!ok) break;
        playedAny = true;
      }
      if (playedAny || this.playSeq !== mySeq) {
        this.finishPlayback(mySeq);
        return;
      }
    }

    if (this.playSeq !== mySeq || !this.enabled || this.muted) {
      this.finishPlayback(mySeq);
      return;
    }

    // 3. 纯边缘镜像兜底：浏览器同步语音合成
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
