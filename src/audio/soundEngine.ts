/**
 * 纯代码古风音效与五声调式背景音乐引擎（零外链素材、零版权风险）
 * 1) 音效：翻纸轻响、举证对质击节、密档玉磬、朱砂落印；
 * 2) 背景音乐（按公案主题切换）：中国传统五声羽调古琴泛音 + 轻箫铺底 + 细雪微风。
 */

import type { BgmTheme } from '../engine/types';

// 中国传统五声调式频率表（D 羽调式：D / F / G / A / C，清冷孤悬，极具宋代雪夜意境）
const BGM_THEMES: Record<
  BgmTheme,
  {
    tempoMs: number;
    droneHz: number;
    melody: (number | null)[];
    windFreq: number;
  }
> = {
  'snow-palace': {
    tempoMs: 1150,
    droneHz: 146.83, // D3 古琴空弦低音
    // 悠缓孤清的宋代羽调古琴旋律循环（null 为留白气口）
    melody: [
      293.66, null, 349.23, 440.0, null, 392.0, 349.23, null,
      293.66, 261.63, null, 293.66, 440.0, null, 523.25, 440.0,
      392.0, null, 349.23, 293.66, null, 220.0, 261.63, null,
    ],
    windFreq: 420,
  },
  'rain-alley': {
    tempoMs: 920,
    droneHz: 164.81,
    melody: [329.63, 392.0, null, 440.0, 523.25, null, 440.0, 392.0, 329.63, null, 293.66, 329.63],
    windFreq: 720,
  },
  'court-mist': {
    tempoMs: 1280,
    droneHz: 130.81,
    melody: [261.63, null, 311.13, 392.0, null, 349.23, 261.63, null, 233.08, 261.63, null, null],
    windFreq: 310,
  },
};

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastPlayAt = 0;

  // BGM 状态
  private bgmPlaying = false;
  private currentTheme: BgmTheme = 'snow-palace';
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private bgmMaster: GainNode | null = null;
  private windNode: AudioBufferSourceNode | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public isBgmPlaying(): boolean {
    return this.bgmPlaying && !this.muted;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.bgmMaster && this.ctx) {
      this.bgmMaster.gain.setTargetAtTime(m ? 0.0001 : 0.22, this.ctx.currentTime, 0.12);
    }
  }

  /** 启动指定公案的古风五声循环背景音乐（需由用户点击交互触发） */
  public startBgm(theme: BgmTheme = 'snow-palace'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (this.bgmPlaying && this.currentTheme === theme) {
      if (!this.muted && this.bgmMaster) {
        this.bgmMaster.gain.setTargetAtTime(0.22, ctx.currentTime, 0.2);
      }
      return;
    }

    this.stopBgm();
    this.currentTheme = theme;
    this.bgmPlaying = true;
    this.bgmStep = 0;

    const cfg = BGM_THEMES[theme];
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(this.muted ? 0.0001 : 0.22, ctx.currentTime + 1.4);
    master.connect(ctx.destination);
    this.bgmMaster = master;

    // 1. 细雪微风环境底噪（低通滤波白噪，极柔和）
    const bufferSize = ctx.sampleRate * 3;
    const noiseBuf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.25;
    }
    const wind = ctx.createBufferSource();
    wind.buffer = noiseBuf;
    wind.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = cfg.windFreq;
    windFilter.Q.value = 1.8;

    const windGain = ctx.createGain();
    windGain.gain.value = 0.09;
    wind.connect(windFilter).connect(windGain).connect(master);
    wind.start();
    this.windNode = wind;

    // 2. 五声古琴拨弦循环调度
    const playStep = () => {
      if (!this.bgmPlaying || !this.ctx || !this.bgmMaster) return;
      const now = this.ctx.currentTime;
      const note = cfg.melody[this.bgmStep % cfg.melody.length];

      // 每 4 拍轻拨一次古琴低音空弦定调
      if (this.bgmStep % 4 === 0) {
        this.pluckGuqin(cfg.droneHz, now, 2.8, 0.16);
      }
      if (note) {
        this.pluckGuqin(note, now + 0.02, 2.1, 0.22);
      }
      this.bgmStep += 1;
    };

    playStep();
    this.bgmTimer = window.setInterval(playStep, cfg.tempoMs);
  }

  /** 合成古琴拨弦音色（基频 + 柔和二次泛音 + 温暖低通衰减） */
  private pluckGuqin(freq: number, startTime: number, duration: number, volume: number): void {
    if (!this.ctx || !this.bgmMaster) return;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, startTime);
    // 古琴轻微滑音韵味
    osc1.frequency.exponentialRampToValueAtTime(freq * 0.996, startTime + duration * 0.6);

    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq * 4.2, startTime);
    filter.frequency.exponentialRampToValueAtTime(freq * 1.4, startTime + duration);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

    const osc2Gain = this.ctx.createGain();
    osc2Gain.gain.value = 0.22;

    osc1.connect(filter);
    osc2.connect(osc2Gain).connect(filter);
    filter.connect(gain).connect(this.bgmMaster);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + duration + 0.05);
    osc2.stop(startTime + duration + 0.05);
  }

  public stopBgm(): void {
    this.bgmPlaying = false;
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    try {
      this.windNode?.stop();
    } catch {
      // ignore
    }
    this.windNode = null;
    this.bgmMaster = null;
  }

  private throttle(minGapMs = 45): boolean {
    const now = performance.now();
    if (now - this.lastPlayAt < minGapMs) return true;
    this.lastPlayAt = now;
    return false;
  }

  /** 翻纸/点选卡片轻响 */
  public playSelect(): void {
    if (this.muted || this.throttle(35)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(280, t + 0.06);
    gain.gain.setValueAtTime(0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.07);
  }

  /** 举证对质命中：沉稳木声击节 */
  public playClash(isCoreHit: boolean): void {
    if (this.muted || this.throttle(80)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isCoreHit ? 165 : 130, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.22);
    gain.gain.setValueAtTime(isCoreHit ? 0.28 : 0.16, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.26);

    const snap = ctx.createOscillator();
    const sGain = ctx.createGain();
    snap.type = 'triangle';
    snap.frequency.setValueAtTime(isCoreHit ? 680 : 420, t);
    snap.frequency.exponentialRampToValueAtTime(190, t + 0.09);
    sGain.gain.setValueAtTime(isCoreHit ? 0.14 : 0.08, t);
    sGain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    snap.connect(sGain).connect(ctx.destination);
    snap.start(t);
    snap.stop(t + 0.11);
  }

  /** 撬开密档 / 玉磬清音 */
  public playUnlock(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t + idx * 0.07);
      gain.gain.setValueAtTime(0.09, t + idx * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.07 + 0.42);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t + idx * 0.07);
      osc.stop(t + idx * 0.07 + 0.45);
    });
  }

  /** 落印定案：厚重印泥盖章声 */
  public playStamp(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, t);
    osc.frequency.exponentialRampToValueAtTime(36, t + 0.32);
    gain.gain.setValueAtTime(0.32, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.38);
  }
}

export const soundEngine = new SoundEngine();
