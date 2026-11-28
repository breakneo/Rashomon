/**
 * 纯代码古风音效引擎（借鉴 saltline-fable-5.2 零外链程序化 Web Audio 思路）
 * 合成：宣纸轻点、拍案对质、反咬急弦、密档玉磬、朱砂落印，带静音开关与并发限流。
 */

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastPlayAt = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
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

  public setMuted(m: boolean): void {
    this.muted = m;
  }

  private throttle(minGapMs = 45): boolean {
    const now = performance.now();
    if (now - this.lastPlayAt < minGapMs) return true;
    this.lastPlayAt = now;
    return false;
  }

  /** 翻纸/点选卡片轻响 */
  public playSelect(): void {
    if (this.throttle(35)) return;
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
    if (this.throttle(80)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    // 低频闷击（惊堂木质感）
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

    // 脆响木纹泛音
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
