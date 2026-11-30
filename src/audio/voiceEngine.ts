/**
 * 《罗生门》NPC 分角色语音配音引擎
 * - 优先使用可选的阿里云百炼 Qwen3-TTS（POST /api/tts）
 * - 默认开箱直连浏览器原生中文 SpeechSynthesis，按贾琰 / 王继恩 / 沈校尉 / 旁白区分音色与节奏，并联动人物情绪
 * - 支持即时打断前一条台词、BGM 自动压低闪避（Audio Ducking）及独立开关记忆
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
  // 贾琰：王府长史，沉稳阴冷
  jia: {
    pitch: 0.78,
    rate: 0.9,
    hints: [/Yunxi|Kangkang|Eddy|Reed|Li-?Mu|Yunjian|Male|男/i, /zh[-_]?CN/i],
  },
  // 王继恩：御前内侍，音调偏高尖细、语速偏快
  wang: {
    pitch: 1.32,
    rate: 1.08,
    hints: [/Yunxia|Xiaoyi|Flo|Sandy|Mei-?Jia|Sin-?Ji|Ting-?ting|Female|女/i, /zh[-_]?CN/i],
  },
  // 沈校尉：禁军武官，低沉果决
  shen: {
    pitch: 0.66,
    rate: 0.96,
    hints: [/Yunjian|Yunyang|Grandpa|Rocko|Kangkang|Eddy|Male|男/i, /zh[-_]?CN/i],
  },
  // 物证 / 旁白：清晰平实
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
  private serverHasDashScope = false;
  private userDashScopeKey = '';
  private fetchCtrl: AbortController | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private safetyTimer: number | null = null;
  private blobCache = new Map<string, string>();
  private listeners = new Set<(snap: VoiceStateSnapshot) => void>();

  public configure(opts: { serverHasDashScope?: boolean; userDashScopeKey?: string }) {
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
    if (!next) this.stop();
    else this.emit();
  }

  public setMuted(m: boolean) {
    this.muted = m;
    if (m) this.stop();
  }

  /** 在按钮同步点击栈内预热移动端语音/音频通道，防止异步等待后被自动播放策略拦截 */
  public unlock() {
    if (typeof window === 'undefined' || !this.enabled || this.muted) return;
    try {
      const synth = window.speechSynthesis;
      if (synth && !synth.speaking) {
        const u = new SpeechSynthesisUtterance(' ');
        u.volume = 0;
        u.lang = 'zh-CN';
        synth.speak(u);
      }
    } catch {
      // 忽略部分 WebView 不支持空唤醒
    }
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
    if (this.audioEl) {
      try {
        this.audioEl.pause();
        this.audioEl.onended = null;
        this.audioEl.onerror = null;
      } catch {
        // 忽略
      }
      this.audioEl = null;
    }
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

  private getVoicesAsync(synth: SpeechSynthesis): Promise<SpeechSynthesisVoice[]> {
    const cur = synth.getVoices();
    if (cur.length > 0) return Promise.resolve(cur);
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        synth.removeEventListener?.('voiceschanged', finish);
        resolve(synth.getVoices());
      };
      synth.addEventListener?.('voiceschanged', finish);
      setTimeout(finish, 320);
    });
  }

  private async tryCloudTts(spoken: string, npcId: VoiceRole, dashKey: string, seq: number): Promise<boolean> {
    const cacheKey = `${npcId}:${spoken}`;
    let blobUrl = this.blobCache.get(cacheKey);
    if (!blobUrl) {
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
            userDashScopeKey: dashKey.trim() || undefined,
          }),
        });
        if (this.playSeq !== seq || !resp.ok) return false;
        const ct = resp.headers.get('content-type') || '';
        if (!ct.startsWith('audio/')) return false;
        const blob = await resp.blob();
        blobUrl = URL.createObjectURL(blob);
        if (this.blobCache.size >= 60) {
          const oldest = this.blobCache.keys().next().value;
          if (oldest) {
            URL.revokeObjectURL(this.blobCache.get(oldest)!);
            this.blobCache.delete(oldest);
          }
        }
        this.blobCache.set(cacheKey, blobUrl);
      } catch {
        return false;
      } finally {
        if (this.fetchCtrl === ctrl) this.fetchCtrl = null;
      }
    }

    if (this.playSeq !== seq) return false;
    return await new Promise<boolean>((resolve) => {
      const audio = new Audio(blobUrl);
      this.audioEl = audio;
      audio.volume = 1;
      audio.onended = () => {
        if (this.audioEl === audio) this.audioEl = null;
        this.finishPlayback(seq);
        resolve(true);
      };
      audio.onerror = () => {
        if (this.audioEl === audio) this.audioEl = null;
        resolve(false);
      };
      void audio.play().catch(() => {
        if (this.audioEl === audio) this.audioEl = null;
        resolve(false);
      });
    });
  }

  public async speak(opts: SpeakOptions): Promise<void> {
    if (typeof window === 'undefined' || !this.enabled || this.muted) return;
    const spoken = extractSpokenText(opts.text).slice(0, 220);
    if (!spoken) return;

    const mySeq = ++this.playSeq;
    this.clearActiveMedia();
    this.speakingId = opts.id;
    this.emit();
    soundEngine.setVoiceDucking(true);

    const dashKey = (opts.userDashScopeKey ?? this.userDashScopeKey).trim();
    if (this.serverHasDashScope || dashKey) {
      const ok = await this.tryCloudTts(spoken, opts.npcId, dashKey, mySeq);
      if (ok || this.playSeq !== mySeq) return;
    }

    if (!('speechSynthesis' in window)) {
      this.finishPlayback(mySeq);
      return;
    }

    const synth = window.speechSynthesis;
    const voices = await this.getVoicesAsync(synth);
    if (this.playSeq !== mySeq || !this.enabled || this.muted) {
      this.finishPlayback(mySeq);
      return;
    }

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
    this.safetyTimer = window.setTimeout(() => this.finishPlayback(mySeq), maxWaitMs);
    u.onend = () => this.finishPlayback(mySeq);
    u.onerror = () => this.finishPlayback(mySeq);

    try {
      synth.speak(u);
    } catch {
      this.finishPlayback(mySeq);
    }
  }
}

export const voiceEngine = new VoiceEngine();
