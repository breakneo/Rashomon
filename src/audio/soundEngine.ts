/**
 * 《罗生门》古风配乐与音效引擎（零外链素材、零版权风险）
 * - 古琴：Karplus-Strong 物理建模拨弦（预渲染缓存），带真实琴弦衰减与泛音
 * - 箫：正弦基频 + 轻微颤音 + 气声噪声，慢起慢收
 * - 空间：程序生成脉冲响应的卷积混响，模拟殿堂残响
 * - 三段配乐：opening（开场）/ play（对质）/ ending（结局），按场景切换
 */

import type { BgmTheme } from '../engine/types';

export type BgmCue = 'opening' | 'play' | 'ending';

// D 羽调五声音阶：D F G A C（宋代雪夜清冷意境）
const N = {
  D2: 73.42, A2: 110.0, C3: 130.81, D3: 146.83, F3: 174.61, G3: 196.0, A3: 220.0,
  C4: 261.63, D4: 293.66, F4: 349.23, G4: 392.0, A4: 440.0, C5: 523.25, D5: 587.33,
};

type Step = { qin?: number[]; xiao?: number; bass?: number } | null;

const CUES: Record<BgmCue, { beatMs: number; steps: Step[] }> = {
  opening: {
    beatMs: 900,
    steps: [
      { bass: N.D2, qin: [N.D3, N.A3] }, null, null, { qin: [N.D4] }, null, { qin: [N.C4] }, null, null,
      { bass: N.A2, xiao: N.A4 }, null, null, { qin: [N.G3] }, null, null, { qin: [N.F3, N.D4] }, null,
    ],
  },
  play: {
    beatMs: 620,
    steps: [
      { bass: N.D2, qin: [N.D4] }, null, { qin: [N.F4] }, { qin: [N.G4] }, null, { qin: [N.A4] }, { qin: [N.G4] }, null,
      { bass: N.A2, qin: [N.F4] }, null, { qin: [N.D4] }, null, { qin: [N.C4] }, { qin: [N.D4] }, null, null,
      { bass: N.D2, xiao: N.A4 }, null, null, { qin: [N.C5] }, null, { qin: [N.A4] }, null, { qin: [N.G4] },
      { bass: N.C3, qin: [N.F4] }, null, { qin: [N.G4] }, null, { qin: [N.D4], xiao: N.D5 }, null, null, null,
    ],
  },
  ending: {
    beatMs: 1000,
    steps: [
      { bass: N.D2, qin: [N.D3, N.A3, N.D4] }, null, { xiao: N.F4 }, null, null, { qin: [N.C4] }, null, null,
      { bass: N.G3, qin: [N.G3, N.D4] }, null, { xiao: N.A4 }, null, null, { qin: [N.F4] }, { qin: [N.D4] }, null,
    ],
  },
};

const THEME_CUE: Record<BgmTheme, BgmCue> = {
  'snow-palace': 'play',
  'rain-alley': 'play',
  'court-mist': 'play',
};

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private reverb: ConvolverNode | null = null;
  private wind: AudioBufferSourceNode | null = null;
  private timer: number | null = null;
  private step = 0;
  private cue: BgmCue | null = null;
  private pluckCache = new Map<string, AudioBuffer>();
  private lastSfxAt = 0;

  private ensure(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      const ctx = new Ctx();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 1;
      this.master.connect(ctx.destination);

      this.reverb = ctx.createConvolver();
      this.reverb.buffer = this.makeImpulse(3.2, 2.6);
      const wet = ctx.createGain();
      wet.gain.value = 0.42;
      this.reverb.connect(wet).connect(this.master);

      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = 0;
      this.musicBus.connect(this.master);
      this.musicBus.connect(this.reverb);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  /** 程序生成殿堂混响脉冲响应：指数衰减的双声道噪声 */
  private makeImpulse(seconds: number, decay: number): AudioBuffer {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    return buf;
  }

  /** Karplus-Strong 古琴拨弦，按频率缓存预渲染结果 */
  private pluck(freq: number, seconds = 3.2): AudioBuffer {
    const key = `${freq.toFixed(2)}-${seconds}`;
    const hit = this.pluckCache.get(key);
    if (hit) return hit;
    const ctx = this.ctx!;
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const buf = ctx.createBuffer(1, len, sr);
    const out = buf.getChannelData(0);
    const period = Math.max(2, Math.round(sr / freq));
    const ring = new Float32Array(period);
    // 初始激励：带低通的噪声，模拟指肚拨弦（比指甲更圆润）
    let prev = 0;
    for (let i = 0; i < period; i++) {
      const n = Math.random() * 2 - 1;
      prev = prev * 0.55 + n * 0.45;
      ring[i] = prev;
    }
    // 低音弦衰减更慢，高音弦更快
    const damping = freq < 150 ? 0.9985 : freq < 300 ? 0.997 : 0.9955;
    let idx = 0;
    for (let i = 0; i < len; i++) {
      const next = (idx + 1) % period;
      const v = ring[idx];
      ring[idx] = damping * 0.5 * (v + ring[next]);
      out[i] = v;
      idx = next;
    }
    // 柔和起音，避免爆音
    for (let i = 0; i < Math.min(64, len); i++) out[i] *= i / 64;
    this.pluckCache.set(key, buf);
    return buf;
  }

  private playQin(freq: number, at: number, vol: number, dest: AudioNode) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.pluck(freq);
    // 古琴特有的轻微吟猱（音高微颤）
    src.playbackRate.setValueAtTime(1, at);
    src.playbackRate.linearRampToValueAtTime(1.004, at + 0.6);
    src.playbackRate.linearRampToValueAtTime(0.998, at + 1.4);
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = Math.min(4200, freq * 9);
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(tone).connect(g).connect(dest);
    src.start(at);
  }

  private playXiao(freq: number, at: number, dur: number, vol: number, dest: AudioNode) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const vib = ctx.createOscillator();
    vib.frequency.value = 5.2;
    const vibDepth = ctx.createGain();
    vibDepth.gain.setValueAtTime(0, at);
    vibDepth.gain.linearRampToValueAtTime(freq * 0.006, at + dur * 0.5);
    vib.connect(vibDepth).connect(osc.frequency);

    const h2 = ctx.createOscillator();
    h2.type = 'sine';
    h2.frequency.value = freq * 2;
    const h2g = ctx.createGain();
    h2g.gain.value = 0.12;

    // 气声：带通噪声
    const noise = ctx.createBufferSource();
    const nb = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    noise.buffer = nb;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq * 2;
    bp.Q.value = 2.5;
    const ng = ctx.createGain();
    ng.gain.value = 0.05;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, at);
    env.gain.linearRampToValueAtTime(vol, at + dur * 0.35);
    env.gain.setValueAtTime(vol, at + dur * 0.7);
    env.gain.exponentialRampToValueAtTime(0.0001, at + dur);

    osc.connect(env);
    h2.connect(h2g).connect(env);
    noise.connect(bp).connect(ng).connect(env);
    env.connect(dest);
    [osc, h2, vib, noise].forEach((n) => {
      n.start(at);
      n.stop(at + dur + 0.05);
    });
  }

  private startWind() {
    const ctx = this.ctx!;
    if (this.wind) return;
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b = 0;
    for (let i = 0; i < len; i++) {
      b = b * 0.985 + (Math.random() * 2 - 1) * 0.015; // 棕噪声，低沉风雪
      d[i] = b * 6;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 520;
    const g = ctx.createGain();
    g.gain.value = 0.16;
    src.connect(lp).connect(g).connect(this.musicBus!);
    src.start();
    this.wind = src;
  }

  public isMuted() {
    return this.muted;
  }

  public setMuted(m: boolean) {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, 0.08);
    }
  }

  /** 兼容旧接口：按公案主题启动对质配乐 */
  public startBgm(theme: BgmTheme = 'snow-palace') {
    this.playCue(THEME_CUE[theme]);
  }

  /** 切换配乐段落（淡出旧段、淡入新段） */
  public playCue(cue: BgmCue) {
    const ctx = this.ensure();
    if (!ctx || !this.musicBus) return;
    if (this.cue === cue && this.timer !== null) return;
    this.cue = cue;
    this.step = 0;
    if (this.timer !== null) clearInterval(this.timer);
    this.startWind();
    const now = ctx.currentTime;
    this.musicBus.gain.cancelScheduledValues(now);
    this.musicBus.gain.setTargetAtTime(0.55, now, 0.8);

    const cfg = CUES[cue];
    const tick = () => {
      if (!this.ctx || !this.musicBus || this.cue !== cue) return;
      const s = cfg.steps[this.step % cfg.steps.length];
      const at = this.ctx.currentTime + 0.05;
      if (s) {
        if (s.bass) this.playQin(s.bass, at, 0.55, this.musicBus);
        s.qin?.forEach((f, i) => this.playQin(f, at + i * 0.045, 0.42, this.musicBus!));
        if (s.xiao) this.playXiao(s.xiao, at, (cfg.beatMs / 1000) * 3.2, 0.12, this.musicBus);
      }
      this.step += 1;
    };
    tick();
    this.timer = window.setInterval(tick, cfg.beatMs);
  }

  public stopBgm() {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    this.cue = null;
    if (this.ctx && this.musicBus) {
      this.musicBus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.4);
    }
    try {
      this.wind?.stop(this.ctx ? this.ctx.currentTime + 1.5 : 0);
    } catch {
      // 已停止
    }
    this.wind = null;
  }

  private sfxReady(gapMs: number): AudioContext | null {
    const now = performance.now();
    if (now - this.lastSfxAt < gapMs) return null;
    this.lastSfxAt = now;
    return this.ensure();
  }

  private burst(at: number, dur: number, freq: number, q: number, vol: number, toReverb = false) {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq;
    bp.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(bp).connect(g).connect(this.master!);
    if (toReverb && this.reverb) g.connect(this.reverb);
    src.start(at);
  }

  private thump(at: number, from: number, to: number, dur: number, vol: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(to, at + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(this.master!);
    if (this.reverb) g.connect(this.reverb);
    o.start(at);
    o.stop(at + dur + 0.02);
  }

  /** 翻纸轻响 */
  public playSelect() {
    const ctx = this.sfxReady(40);
    if (!ctx) return;
    this.burst(ctx.currentTime, 0.09, 3200, 0.8, 0.22);
  }

  /** 惊堂木：木质脆响 + 低频闷击；命中真矛盾更重 */
  public playClash(isCoreHit: boolean) {
    const ctx = this.sfxReady(80);
    if (!ctx) return;
    const t = ctx.currentTime;
    this.burst(t, 0.12, 1700, 6, isCoreHit ? 1.4 : 0.8, true);
    this.thump(t, isCoreHit ? 150 : 110, 45, 0.32, isCoreHit ? 0.7 : 0.4);
  }

  /** 撬开密档：编钟般的非谐波泛音 */
  public playUnlock() {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    [523.25, 1318.5, 2093].forEach((f, i) => {
      const o = ctx.createOscillator();
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.16 / (i + 1), t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4 - i * 0.5);
      o.connect(g).connect(this.master!);
      if (this.reverb) g.connect(this.reverb);
      o.start(t);
      o.stop(t + 2.5);
    });
  }

  /** 朱砂落印：厚重闷响 */
  public playStamp() {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.thump(t, 120, 38, 0.45, 0.9);
    this.burst(t, 0.08, 600, 1.2, 0.6, true);
  }
}

export const soundEngine = new SoundEngine();
