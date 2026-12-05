// Procedural audio: every sound effect and the music loop are synthesised
// with the Web Audio API at runtime, so there are no audio files to license
// or download. The context is only created after a user gesture (autoplay
// policy), and repeated collision sounds are rate-limited.

import { getSettings, onSettings } from '../util/settings';

type Track = 'menu' | 'match' | 'none';

class SoundEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private noise!: AudioBuffer;
  private last: Record<string, number> = {};
  private track: Track = 'none';
  private wanted: Track = 'none';
  private step = 0;
  private nextTime = 0;
  private timer: number | null = null;
  private intensity = 0;

  unlock(): void {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp).connect(ctx.destination);
    this.sfxBus = ctx.createGain(); this.sfxBus.connect(this.master);
    this.musicBus = ctx.createGain(); this.musicBus.connect(this.master);
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.applySettings();
    onSettings(() => this.applySettings());
    if (this.wanted !== 'none') this.music(this.wanted);
  }

  private applySettings(): void {
    if (!this.ctx) return;
    const s = getSettings();
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(s.muted ? 0 : s.master, t, 0.03);
    this.sfxBus.gain.setTargetAtTime(s.sfx, t, 0.03);
    this.musicBus.gain.setTargetAtTime(s.music * 0.55, t, 0.03);
  }

  // ------------------------------------------------------------ primitives

  private ok(name: string, minGap: number): boolean {
    if (!this.ctx) return false;
    const now = this.ctx.currentTime;
    if (this.last[name] !== undefined && now - this.last[name] < minGap) return false;
    this.last[name] = now;
    return true;
  }

  private env(g: GainNode, t: number, a: number, peak: number, dec: number): void {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }

  private tone(type: OscillatorType, f0: number, f1: number, t: number, dur: number, peak: number, bus?: AudioNode, attack = 0.004): void {
    const c = this.ctx!;
    const o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const g = c.createGain(); this.env(g, t, attack, peak, dur);
    o.connect(g).connect(bus ?? this.sfxBus);
    o.start(t); o.stop(t + attack + dur + 0.05);
  }

  private hiss(t: number, dur: number, peak: number, filter: BiquadFilterType, f0: number, f1 = f0, q = 1, bus?: AudioNode, attack = 0.003): void {
    const c = this.ctx!;
    const s = c.createBufferSource(); s.buffer = this.noise;
    s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = c.createBiquadFilter(); f.type = filter; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain(); this.env(g, t, attack, peak, dur);
    s.connect(f).connect(g).connect(bus ?? this.sfxBus);
    s.start(t, Math.random() * 1.5); s.stop(t + attack + dur + 0.05);
  }

  // ------------------------------------------------------------ effects

  play(name: string, k = 1): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.005;
    const v = Math.min(1.2, Math.max(0.1, k));
    switch (name) {
      case 'bounce':
        if (!this.ok(name, 0.05)) return;
        this.tone('sine', 170, 55, t, 0.11, 0.5 * v);
        this.hiss(t, 0.03, 0.12 * v, 'lowpass', 1400);
        break;
      case 'squeak':
        if (!this.ok(name, 0.25)) return;
        this.hiss(t, 0.07, 0.05, 'bandpass', 2600, 4200, 8);
        break;
      case 'jump':
        if (!this.ok(name, 0.08)) return;
        this.hiss(t, 0.12, 0.08, 'bandpass', 700, 2200, 2);
        this.tone('sine', 220, 360, t, 0.08, 0.06);
        break;
      case 'land':
        if (!this.ok(name, 0.08)) return;
        this.tone('sine', 110, 45, t, 0.12, 0.3 * v);
        this.hiss(t, 0.06, 0.1 * v, 'lowpass', 500);
        break;
      case 'shot':
        this.hiss(t, 0.2, 0.16, 'bandpass', 500, 1900, 1.5);
        break;
      case 'perfect':
        this.tone('sine', 1318.5, 1318.5, t, 0.35, 0.14);
        this.tone('sine', 1975.5, 1975.5, t + 0.06, 0.45, 0.12);
        this.tone('triangle', 2637, 2637, t + 0.12, 0.3, 0.05);
        break;
      case 'rim':
        if (!this.ok(name, 0.07)) return;
        for (const [f, a] of [[640, 0.16], [1047, 0.12], [1590, 0.08], [2230, 0.05]] as const)
          this.tone('triangle', f, f * 0.98, t, 0.28 * v + 0.05, a * v);
        break;
      case 'board':
        if (!this.ok(name, 0.07)) return;
        this.tone('sine', 180, 90, t, 0.12, 0.35 * v);
        this.hiss(t, 0.07, 0.18 * v, 'bandpass', 900, 600, 2);
        break;
      case 'swish':
        this.hiss(t, 0.32, 0.3, 'highpass', 2600, 5200, 0.8, undefined, 0.03);
        this.hiss(t + 0.03, 0.2, 0.12, 'bandpass', 4200, 3000, 3);
        break;
      case 'slam':
        this.tone('sine', 90, 34, t, 0.45, 0.9);
        this.hiss(t, 0.35, 0.5, 'lowpass', 500, 120);
        for (const f of [520, 880, 1330]) this.tone('square', f, f * 0.96, t, 0.35, 0.04);
        break;
      case 'block':
        this.hiss(t, 0.06, 0.6, 'bandpass', 1600, 900, 1.2);
        this.tone('square', 420, 140, t, 0.12, 0.12);
        break;
      case 'steal':
        this.hiss(t, 0.08, 0.25, 'bandpass', 1200, 3000, 2);
        this.tone('square', 520, 880, t + 0.03, 0.07, 0.07);
        break;
      case 'swipe':
        if (!this.ok(name, 0.1)) return;
        this.hiss(t, 0.07, 0.1, 'bandpass', 900, 2400, 2);
        break;
      case 'crack':
        for (let i = 0; i < 10; i++) this.hiss(t + i * 0.028 + Math.random() * 0.02, 0.018, 0.22, 'bandpass', 2200 + Math.random() * 2000, 1500, 3);
        break;
      case 'collapse':
        this.tone('sine', 70, 28, t, 0.7, 0.9);
        this.hiss(t, 0.8, 0.5, 'lowpass', 340, 70, 1, undefined, 0.02);
        for (let i = 0; i < 6; i++) this.hiss(t + 0.15 + i * 0.07, 0.04, 0.12, 'bandpass', 900 + Math.random() * 800, 500, 2);
        break;
      case 'fall':
        this.tone('sine', 1300, 260, t, 0.65, 0.12);
        break;
      case 'respawn':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone('triangle', f, f, t + i * 0.05, 0.16, 0.08));
        break;
      case 'cheer': {
        const c = this.ctx;
        for (const [f, a] of [[600, 0.22], [1300, 0.16], [2600, 0.08]] as const) {
          const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true;
          const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 1.4;
          const g = c.createGain(); g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(a * v, t + 0.25);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 1.9);
          const lfo = c.createOscillator(); lfo.frequency.value = 5 + Math.random() * 4;
          const lg = c.createGain(); lg.gain.value = a * v * 0.4; lfo.connect(lg).connect(g.gain);
          s.connect(bp).connect(g).connect(this.sfxBus);
          s.start(t, Math.random()); s.stop(t + 2); lfo.start(t); lfo.stop(t + 2);
        }
        break;
      }
      case 'groan':
        this.hiss(t, 1.0, 0.25 * v, 'lowpass', 900, 250, 1, undefined, 0.12);
        this.tone('sawtooth', 200, 140, t, 0.8, 0.025);
        break;
      case 'hover':
        if (!this.ok(name, 0.04)) return;
        this.tone('sine', 1500, 1500, t, 0.03, 0.05);
        break;
      case 'select':
        this.tone('square', 660, 660, t, 0.06, 0.07);
        this.tone('square', 990, 990, t + 0.07, 0.1, 0.07);
        break;
      case 'back':
        this.tone('square', 660, 440, t, 0.1, 0.06);
        break;
      case 'count':
        this.tone('square', 880, 880, t, 0.09, 0.08);
        break;
      case 'go':
        this.tone('square', 1320, 1320, t, 0.22, 0.09);
        this.tone('square', 1760, 1760, t, 0.22, 0.05);
        break;
      case 'whistle':
        this.tone('square', 2100, 2000, t, 0.12, 0.05);
        this.tone('square', 2100, 2000, t + 0.16, 0.2, 0.05);
        break;
      case 'victory': {
        const n = [523.25, 659.25, 783.99, 1046.5];
        n.forEach((f, i) => this.tone('sawtooth', f, f, t + i * 0.11, 0.2, 0.07));
        for (const f of [523.25, 659.25, 783.99, 1046.5]) this.tone('sawtooth', f, f, t + 0.48, 0.9, 0.05, undefined, 0.02);
        break;
      }
      case 'defeat':
        this.tone('sawtooth', 311, 294, t, 0.3, 0.06);
        this.tone('sawtooth', 294, 277, t + 0.32, 0.3, 0.06);
        this.tone('sawtooth', 277, 196, t + 0.64, 0.7, 0.06);
        break;
      case 'modifier':
        this.hiss(t, 0.35, 0.18, 'bandpass', 400, 3000, 1.2, undefined, 0.02);
        [392, 523.25, 659.25].forEach((f, i) => this.tone('square', f, f, t + 0.08 + i * 0.06, 0.18, 0.06));
        break;
      case 'itemSpawn':
        [1046.5, 1318.5, 1568].forEach((f, i) => this.tone('sine', f, f, t + i * 0.05, 0.14, 0.07));
        break;
      case 'itemCollect':
        [659.25, 880, 1174.7, 1568].forEach((f, i) => this.tone('triangle', f, f, t + i * 0.04, 0.12, 0.1));
        break;
      case 'effectEnd':
        this.tone('sine', 880, 440, t, 0.18, 0.06);
        break;
      case 'collapseSpawn':
        this.tone('sawtooth', 110, 220, t, 0.6, 0.06, undefined, 0.2);
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => this.tone('triangle', f, f, t + 0.1 + i * 0.07, 0.25, 0.08));
        break;
      case 'ultReady':
        [523.25, 783.99, 1046.5].forEach((f, i) => this.tone('square', f, f, t + i * 0.07, 0.2, 0.08));
        this.hiss(t, 0.5, 0.12, 'highpass', 3000, 8000, 0.7, undefined, 0.05);
        break;
      case 'ultStart':
        this.tone('sawtooth', 80, 320, t, 0.55, 0.12, undefined, 0.05);
        this.hiss(t, 0.6, 0.25, 'bandpass', 300, 4000, 1, undefined, 0.1);
        break;
      case 'comboHit': {
        const f = 440 * Math.pow(2, Math.min(8, k * 2) / 12);
        this.tone('square', f, f, t, 0.08, 0.1);
        this.tone('sine', f * 2, f * 2, t, 0.1, 0.06);
        this.tone('sine', 120, 60, t, 0.08, 0.3);
        break;
      }
      case 'comboMiss':
        this.tone('sawtooth', 160, 110, t, 0.18, 0.1);
        break;
      case 'ultFail':
        this.tone('sawtooth', 300, 280, t, 0.18, 0.06);
        this.tone('sawtooth', 270, 160, t + 0.2, 0.5, 0.06);
        break;
      case 'ultSlam':
        this.tone('sine', 70, 25, t, 0.9, 1);
        this.hiss(t, 0.8, 0.6, 'lowpass', 900, 80, 1, undefined, 0.01);
        for (const f of [440, 660, 990, 1320]) this.tone('square', f, f * 0.94, t, 0.5, 0.05);
        break;
      case 'doubleJump':
        this.hiss(t, 0.14, 0.12, 'bandpass', 1500, 4000, 2);
        this.tone('sine', 520, 900, t, 0.1, 0.07);
        break;
      case 'quick':
        this.hiss(t, 0.1, 0.16, 'bandpass', 1200, 2600, 1.5);
        break;
      case 'pumpFake':
        this.hiss(t, 0.12, 0.14, 'bandpass', 700, 1500, 1.5);
        this.tone('triangle', 330, 260, t + 0.04, 0.1, 0.06);
        break;
      case 'crossover':
        this.hiss(t, 0.07, 0.07, 'bandpass', 2600, 4200, 8);
        this.hiss(t + 0.05, 0.12, 0.14, 'bandpass', 800, 2200, 1.5);
        break;
      case 'crumbleWarn':
        for (let i = 0; i < 5; i++) this.hiss(t + i * 0.05, 0.02, 0.14, 'bandpass', 1500 + Math.random() * 1500, 900, 3);
        break;
      case 'repair':
        for (let i = 0; i < 6; i++) this.tone('square', 900 + i * 60, 900 + i * 60, t + i * 0.08, 0.03, 0.05);
        break;
      case 'pad':
        this.tone('sine', 400, 900, t, 0.25, 0.1);
        this.tone('triangle', 1200, 1600, t + 0.05, 0.2, 0.05);
        break;
    }
  }

  // ------------------------------------------------------------ music

  /** Original procedural instrumental hip-hop loop. */
  music(track: Track): void {
    this.wanted = track;
    if (!this.ctx) return;
    if (track === this.track) return;
    this.track = track;
    if (this.timer !== null) { clearInterval(this.timer); this.timer = null; }
    if (track === 'none') return;
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 25);
  }

  setIntensity(v: number): void { this.intensity = v; }

  private schedule(): void {
    const c = this.ctx!;
    const bpm = this.track === 'menu' ? 86 : 94 + this.intensity * 4;
    const sixteenth = 60 / bpm / 4;
    while (this.nextTime < c.currentTime + 0.15) {
      this.playStep(this.step, this.nextTime, sixteenth);
      // light swing on off-16ths
      this.nextTime += sixteenth * (this.step % 2 === 0 ? 1.12 : 0.88);
      this.step = (this.step + 1) % 64;
    }
  }

  private playStep(s: number, t: number, six: number): void {
    const bus = this.musicBus;
    const bar = Math.floor(s / 16), i = s % 16;
    const menu = this.track === 'menu';
    const kick = menu ? [0, 7, 10] : [0, 3, 7, 10, 11];
    const snare = [4, 12];
    // drums
    if (kick.includes(i) && !(menu && bar === 3 && i === 10)) this.tone('sine', 150, 42, t, 0.24, 0.55, bus, 0.002);
    if (snare.includes(i)) {
      this.hiss(t, 0.14, 0.32, 'bandpass', 1900, 1500, 0.9, bus);
      this.tone('triangle', 200, 160, t, 0.08, 0.12, bus);
    }
    if (!menu || i % 2 === 0) this.hiss(t, i % 4 === 2 ? 0.08 : 0.025, i % 2 ? 0.035 : 0.06, 'highpass', 7500, 7500, 0.7, bus);
    if (!menu && bar === 3 && i >= 13) this.hiss(t, 0.05, 0.18, 'bandpass', 1900, 1500, 0.9, bus);
    // bass: Am - F - C - G (one chord per bar)
    const roots = [55, 43.65, 65.41, 49];
    const r = roots[bar];
    const bassPat: Record<number, number> = { 0: 1, 3: 1, 6: 1.5, 8: 1, 10: 2, 14: 1.5 };
    if (bassPat[i] !== undefined) {
      const f = r * (bassPat[i] === 2 ? 2 : bassPat[i] === 1.5 ? 1.4983 : 1);
      this.tone('triangle', f, f, t, six * 1.6, 0.32, bus, 0.006);
      this.tone('sine', f / 2, f / 2, t, six * 1.6, 0.18, bus, 0.006);
    }
    // chord stabs
    const chords = [[220, 261.63, 329.63], [174.61, 220, 261.63], [196, 261.63, 329.63], [196, 246.94, 293.66]];
    const stab = menu ? [2, 10] : [2, 6, 10, 13];
    if (stab.includes(i)) {
      const cc = this.ctx!;
      const lp = cc.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = menu ? 900 : 1500; lp.Q.value = 2;
      const g = cc.createGain(); this.env(g, t, 0.005, menu ? 0.05 : 0.06, six * 1.2);
      lp.connect(g).connect(bus);
      for (const f of chords[bar]) {
        const o = cc.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * 2; o.detune.value = (Math.random() - 0.5) * 14;
        o.connect(lp); o.start(t); o.stop(t + six * 1.4);
      }
    }
    // lead hook (match only, every other cycle feel)
    if (!menu && this.intensity > 0.3) {
      const lead: Record<number, number> = { 0: 659.25, 3: 783.99, 6: 880, 9: 783.99, 12: 659.25 };
      if (bar % 2 === 1 && lead[i]) this.tone('square', lead[i], lead[i], t, six * 1.3, 0.025, bus, 0.004);
    }
  }
}

export const Sound = new SoundEngine();
