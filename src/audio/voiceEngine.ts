/**
 * 《罗生门》纯预录影视级 NPC 语音引擎（Google Gemini TTS 单角色锁定单模型离线录制）
 * - 固定卡片（双卷宗 48 条证词 / 改口 / 密档 / 物证）：直读 STATIC_VOICE_MAP 静态 MP3，毫秒级秒播
 * - 对质过场（双卷宗 42 条命中改口 / 招供 / 搪塞 / 闭口 / 重复）：直读 STATIC_CUTSCENE_VOICE_MAP 固定预录 MP3，
 *   不随实时 AI 文案变化、零运行延迟、经 Web Audio 独立人声总线播放（与背景音乐开关完全解耦）
 * - 后续自拟卷宗不在预录映射表内，自动保持静默不配音
 */

import { soundEngine } from './soundEngine';

type StaticVoiceMaps = {
  voiceMap: Record<string, string>;
  cutsceneMap: Record<string, string>;
};

export type VoiceRole = 'jia' | 'wang' | 'shen' | 'lou' | 'su' | 'zhu' | 'li' | 'cui' | 'fang' | 'zhao' | 'lisi' | 'huhai' | 'chang' | 'yuchi' | 'chen' | 'han' | 'qiu' | 'shu' | 'wangjun' | 'moqi' | 'zhou' | 'pufu' | 'gaoheng' | 'lujianzeng' | 'chennu' | 'wangcheng' | 'zhaoyuyuan' | 'zhouyi' | 'chenning' | 'tujie' | 'narrator' | string;

export interface SpeakOptions {
  id: string;
  text: string;
  npcId: VoiceRole;
  /** 可选：对质过场固定预录语音键（如 zhuying-fusheng:rule:c-jia-axe / shiwuguan:confess:lou） */
  cutsceneKey?: string;
  mood?: 'calm' | 'guarded' | 'sweating' | 'broken';
  userDashScopeKey?: string;
}

export interface VoiceStateSnapshot {
  enabled: boolean;
  speakingId: string | null;
  loading: boolean;
}

const STORAGE_KEY = 'rashomon_voice_enabled_v3';
const VOICE_ASSET_VER = 'g26';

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

/** 将长句按标点自然切分（保留给单元测试与工具函数复用） */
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
    if (typeof localStorage === 'undefined') return true;
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === null ? true : stored === '1';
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

class VoiceEngine {
  private enabled = readStoredEnabled();
  private muted = false;
  private speakingId: string | null = null;
  private loading = false;
  private playSeq = 0;
  private activeCtrls = new Set<AbortController>();
  private bufferCache = new Map<string, ArrayBuffer>();
  private listeners = new Set<(snap: VoiceStateSnapshot) => void>();
  private voiceMaps: StaticVoiceMaps | null = null;
  private voiceMapsPromise: Promise<StaticVoiceMaps> | null = null;

  public hydrateVoiceMaps(voiceMap: Record<string, string>, cutsceneMap: Record<string, string>) {
    this.voiceMaps = { voiceMap, cutsceneMap };
  }

  /** 按需懒加载静态配音映射表（~333KB，避免阻塞首页首屏 JS 加载） */
  public async ensureVoiceMapLoaded(): Promise<StaticVoiceMaps> {
    if (this.voiceMaps) return this.voiceMaps;
    if (!this.voiceMapsPromise) {
      this.voiceMapsPromise = import('./staticVoiceMap')
        .then((mod) => {
          const maps: StaticVoiceMaps = {
            voiceMap: mod.STATIC_VOICE_MAP,
            cutsceneMap: mod.STATIC_CUTSCENE_VOICE_MAP,
          };
          this.voiceMaps = maps;
          this.emit();
          return maps;
        })
        .catch(() => {
          this.voiceMapsPromise = null;
          return { voiceMap: {}, cutsceneMap: {} };
        });
    }
    return this.voiceMapsPromise;
  }

  public configure(_opts: { serverHasLocalTts?: boolean; serverHasDashScope?: boolean; userDashScopeKey?: string }) {
    // 纯静态预录架构，无需服务端 TTS 配置，保留兼容签名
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

  /** 在用户手势内同步唤醒 Web Audio，并后台预热配音映射分包 */
  public unlock() {
    if (typeof window === 'undefined' || !this.enabled || this.muted) return;
    soundEngine.unlockAudio();
    void this.ensureVoiceMapLoaded();
  }

  /** 查询是否存在对应的预录语音（用于自拟卷宗隐藏朗读/重听按钮） */
  public resolveStaticUrl(opts: Pick<SpeakOptions, 'npcId' | 'text' | 'cutsceneKey'>): string | null {
    if (!this.voiceMaps) return null;
    if (opts.cutsceneKey) {
      return this.voiceMaps.cutsceneMap[opts.cutsceneKey] ?? null;
    }
    const spoken = extractSpokenText(opts.text).slice(0, 220);
    if (!spoken) return null;
    return this.voiceMaps.voiceMap[`${opts.npcId}:${spoken}`] ?? null;
  }

  private clearActiveMedia() {
    this.activeCtrls.forEach((c) => c.abort());
    this.activeCtrls.clear();
    soundEngine.stopVoiceBuffer();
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
    this.speakingId = null;
    this.loading = false;
    this.emit();
    soundEngine.setVoiceDucking(false);
  }

  private cacheBuffer(key: string, buf: ArrayBuffer) {
    if (this.bufferCache.size >= 120) {
      const oldest = this.bufferCache.keys().next().value;
      if (oldest) this.bufferCache.delete(oldest);
    }
    this.bufferCache.set(key, buf);
  }

  private async fetchStaticMp3(url: string, seq: number): Promise<ArrayBuffer | null> {
    const cacheKey = `static:${url}:${VOICE_ASSET_VER}`;
    const hit = this.bufferCache.get(cacheKey);
    if (hit) return hit;
    const ctrl = new AbortController();
    this.activeCtrls.add(ctrl);
    try {
      const resp = await fetch(`${url}?v=${VOICE_ASSET_VER}`, { signal: ctrl.signal });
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

  public async speak(opts: SpeakOptions): Promise<void> {
    if (typeof window === 'undefined' || !this.enabled || this.muted) return;
    await this.ensureVoiceMapLoaded();
    const staticUrl = this.resolveStaticUrl(opts);
    // 自拟卷宗等无预录资源的条目默认静默，不降级至机械音
    if (!staticUrl) return;

    const mySeq = ++this.playSeq;
    this.clearActiveMedia();
    this.speakingId = opts.id;
    this.loading = true;
    this.emit();
    soundEngine.setVoiceDucking(true);

    const buf = await this.fetchStaticMp3(staticUrl, mySeq);
    if (this.playSeq !== mySeq) return;
    if (buf) {
      await this.playBufferAsync(buf, mySeq);
    }
    this.finishPlayback(mySeq);
  }
}

export const voiceEngine = new VoiceEngine();

// 单元测试（Vitest）环境同步预热映射表，保持同步 resolveStaticUrl 零改动兼容；生产构建时由 Vite 折叠移除
if ((import.meta as { env?: { MODE?: string } }).env?.MODE === 'test') {
  const mod = await import('./staticVoiceMap');
  voiceEngine.hydrateVoiceMaps(mod.STATIC_VOICE_MAP, mod.STATIC_CUTSCENE_VOICE_MAP);
}
