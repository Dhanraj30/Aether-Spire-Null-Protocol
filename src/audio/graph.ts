/** The mixing desk. Built on BaseAudioContext so the same graph runs live and in OfflineAudioContext. */
export type Ctx = BaseAudioContext;
export type Cat = 'hit' | 'whoosh' | 'step' | 'ui' | 'big' | 'chime' | 'cue';
const LIMIT: Record<Cat, number> = { hit: 7, whoosh: 5, step: 4, ui: 4, big: 5, chime: 6, cue: 6 };
interface Live { out: GainNode; end: number }

/** Small seeded generator: offline renders have to be repeatable to be measured. */
export class Rng { constructor(private a = 7) {} next(): number { this.a = (this.a + 0x6d2b79f5) | 0; let t = Math.imul(this.a ^ (this.a >>> 15), 1 | this.a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; } range(a: number, b: number): number { return a + (b - a) * this.next(); } }

function buffer(ctx: Ctx, secs: number, ch: number, fill: (d: Float32Array, c: number) => void): AudioBuffer {
  const b = ctx.createBuffer(ch, Math.ceil(secs * ctx.sampleRate), ctx.sampleRate);
  for (let c = 0; c < ch; c++) fill(b.getChannelData(c), c);
  return b;
}
/** Diffuse tail with a few early reflections; the tail darkens as it decays, as stone does. */
function impulse(ctx: Ctx, secs: number, bright: number, r: Rng): AudioBuffer {
  const sr = ctx.sampleRate;
  return buffer(ctx, secs, 2, (d, c) => {
    let lp = 0, energy = 0; const pre = Math.floor(0.012 * sr);
    for (let i = pre; i < d.length; i++) {
      const t = (i - pre) / d.length, k = bright * Math.pow(1 - t, 2) + 0.03;
      lp += (r.next() * 2 - 1 - lp) * Math.min(1, k);
      d[i] = lp * Math.exp(-6.2 * t) * Math.min(1, (i - pre) / (0.01 * sr));
    }
    for (let n = 0; n < 7; n++) d[pre + Math.floor((0.004 + n * 0.0093 + c * 0.0031 + r.next() * 0.004) * sr)] += (r.next() < 0.5 ? -1 : 1) * 0.35 / (n + 1);
    for (const v of d) energy += v * v;
    const g = 1 / Math.sqrt(energy); for (let i = 0; i < d.length; i++) d[i] *= g;
  });
}
/** Karplus-Strong plucked string, rendered once per octave-ish and pitched by playback rate. */
function pluck(ctx: Ctx, freq: number, secs: number, damp: number, r: Rng): AudioBuffer {
  return buffer(ctx, secs, 1, (d) => {
    const n = ctx.sampleRate / freq - 0.5, size = Math.floor(n), frac = n - size, line = new Float32Array(size + 1);
    let lp = 0; for (let i = 0; i <= size; i++) { lp += (r.next() * 2 - 1 - lp) * 0.45; line[i] = lp; }
    // comb: plucked near the bridge, which removes some harmonics
    const src = line.slice(), off = Math.floor(size * 0.17); for (let i = 0; i <= size; i++) line[i] = src[i] - 0.6 * src[(i + size - off) % size];
    let p = 0, peak = 0;
    for (let i = 0; i < d.length; i++) {
      const q = (p + 1) % (size + 1), s = line[p] * (1 - frac) + line[q] * frac;
      d[i] = line[p]; line[p] = s * damp; p = q; peak = Math.max(peak, Math.abs(d[i]));
    }
    // the loop filter passes DC, so whatever offset the noise had would never decay
    let x1 = 0, y1 = 0; for (let i = 0; i < d.length; i++) { const x = d[i]; y1 = x - x1 + 0.996 * y1; x1 = x; d[i] = y1; }
    const fade = Math.floor(0.05 * ctx.sampleRate);
    for (let i = 0; i < d.length; i++) d[i] = d[i] / peak * Math.min(1, (d.length - i) / fade);
  });
}

export class Graph {
  readonly sfx: GainNode; readonly music: GainNode; readonly amb: GainNode; readonly master: GainNode;
  /** Post-fader send into the current hall. */
  readonly verb: GainNode;
  private duckGain: GainNode; private slow: BiquadFilterNode; private slowSfx: BiquadFilterNode;
  private halls: { conv: ConvolverNode; ret: GainNode }[] = [];
  readonly white: AudioBuffer; readonly pink: AudioBuffer; readonly crackle: AudioBuffer;
  readonly plucks: { f: number; buf: AudioBuffer }[];
  private live = new Map<Cat, Live[]>();
  readonly rng: Rng;

  constructor(readonly ctx: Ctx, seed = 7) {
    const r = (this.rng = new Rng(seed)), g = (v: number) => { const n = ctx.createGain(); n.gain.value = v; return n; };
    this.master = g(0.8);
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 3.5; comp.attack.value = 0.004; comp.release.value = 0.18;
    const trim = g(0.72); // the browser's compressor adds make-up gain of its own
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -5; lim.knee.value = 2; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
    // last resort for transients faster than the limiter: linear to 0.7, then bends smoothly under 0.97
    const clip = ctx.createWaveShaper(), curve = new Float32Array(4097);
    for (let i = 0; i < curve.length; i++) { const x = i / 2048 - 1, a = Math.abs(x) * 2; curve[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27)); }
    clip.curve = curve; const half = g(0.5);
    this.master.connect(comp).connect(trim).connect(lim).connect(half).connect(clip).connect(ctx.destination);

    this.sfx = g(1); this.music = g(0.5); this.amb = g(0.5); this.verb = g(1); this.duckGain = g(1);
    this.slow = ctx.createBiquadFilter(); this.slow.type = 'lowpass'; this.slow.frequency.value = 20000; this.slow.Q.value = 0.8;
    this.slowSfx = ctx.createBiquadFilter(); this.slowSfx.type = 'lowpass'; this.slowSfx.frequency.value = 20000;
    this.music.connect(this.duckGain); this.amb.connect(this.duckGain); this.duckGain.connect(this.slow).connect(this.master);
    this.sfx.connect(this.slowSfx).connect(this.master);
    for (const [secs, bright] of [[1.5, 0.75], [2.4, 0.5], [4.2, 0.36]]) {
      const conv = ctx.createConvolver(), ret = g(0); conv.normalize = false; conv.buffer = impulse(ctx, secs, bright, r);
      conv.connect(ret); ret.connect(this.master); this.halls.push({ conv, ret });
    }
    this.hall(0, 0);

    this.white = buffer(ctx, 2, 1, (d) => { for (let i = 0; i < d.length; i++) d[i] = r.next() * 2 - 1; });
    // pink noise by the usual three-pole approximation, crossfaded at the seam so the loop has no click
    this.pink = buffer(ctx, 6, 2, (d) => {
      const f = Math.floor(ctx.sampleRate * 0.4), x = new Float32Array(d.length + f); let a = 0, b = 0, c = 0;
      for (let i = 0; i < x.length; i++) { const w = r.next() * 2 - 1; a = 0.99765 * a + w * 0.099; b = 0.963 * b + w * 0.2965; c = 0.57 * c + w * 1.0527; x[i] = (a + b + c + w * 0.1848) * 0.16; }
      for (let i = 0; i < d.length; i++) d[i] = i < f ? x[i] * Math.sqrt(i / f) + x[d.length + i] * Math.sqrt(1 - i / f) : x[i];
    });
    this.crackle = buffer(ctx, 5, 2, (d) => {
      for (let n = 0; n < 75; n++) {
        const at = Math.floor(r.next() * (d.length - 2600)), len = 60 + r.next() * 900, amp = r.next() ** 3 * 0.42 + 0.05;
        let lp = 0; const k = 0.25 + r.next() * 0.6;
        for (let i = 0; i < len; i++) { lp += (r.next() * 2 - 1 - lp) * k; d[at + i] += lp * amp * Math.exp(-5 * i / len) * Math.min(1, i / 24); }
      }
    });
    this.plucks = [98, 196, 392, 784].map((f) => ({ f, buf: pluck(ctx, f, f < 150 ? 3 : 2.4, f < 150 ? 0.9985 : f < 300 ? 0.998 : f < 500 ? 0.9965 : 0.994, r) }));
  }

  /** 0 = open courtyard, 1 = lake valley, 2 = cathedral. Unused halls are disconnected so they cost nothing. */
  hall(i: 0 | 1 | 2, fade = 1.2): void {
    const t = this.ctx.currentTime;
    this.halls.forEach((h, k) => {
      h.ret.gain.cancelScheduledValues(t); h.ret.gain.setTargetAtTime(k === i ? [0.5, 0.62, 0.8][k] : 0, t, Math.max(0.001, fade / 3));
      if (k === i) this.verb.connect(h.conv); else { try { this.verb.disconnect(h.conv); } catch { /* was not connected */ } }
    });
  }
  duck(depth: number, attack = 0.06): void { this.duckGain.gain.setTargetAtTime(depth, this.ctx.currentTime, attack); }
  /** Under-water muffling while System Assist slows time. */
  slowmo(on: boolean, t = this.ctx.currentTime): void {
    for (const [f, lo] of [[this.slow, 620], [this.slowSfx, 5200]] as const) {
      f.frequency.cancelScheduledValues(t); f.frequency.setValueAtTime(Math.max(60, f.frequency.value), t);
      f.frequency.exponentialRampToValueAtTime(on ? lo : 20000, t + (on ? 0.12 : 0.35));
    }
  }
  /** An output for one sound, with panning, a reverb send and a cap per category: the oldest voice gives way. */
  voice(cat: Cat, t: number, dur: number, o: { gain?: number; pan?: number; wet?: number } = {}): GainNode {
    const list = this.live.get(cat) ?? []; this.live.set(cat, list);
    for (let i = list.length - 1; i >= 0; i--) if (list[i].end < this.ctx.currentTime) { list[i].out.disconnect(); list.splice(i, 1); }
    let sounding = 0; for (const v of list) if (v.end > t) sounding++;
    if (sounding >= LIMIT[cat]) { const old = list.find((v) => v.end > t)!; old.out.gain.setTargetAtTime(0, t, 0.012); old.end = t + 0.08; }
    const out = this.ctx.createGain(), pan = this.ctx.createStereoPanner(), send = this.ctx.createGain();
    out.gain.value = o.gain ?? 1; pan.pan.value = Math.max(-0.8, Math.min(0.8, o.pan ?? 0)); send.gain.value = o.wet ?? 0.18;
    out.connect(pan); pan.connect(this.sfx); pan.connect(send).connect(this.verb);
    list.push({ out, end: t + dur + 0.1 }); return out;
  }
  dispose(): void { this.master.disconnect(); }

  // ---------- building blocks ----------
  /** Percussive envelope: linear attack, exponential decay. */
  env(t: number, a: number, d: number, peak: number): GainNode {
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(Math.max(1e-5, peak * 0.001), t + a + d); g.gain.linearRampToValueAtTime(0, t + a + d + 0.01); return g;
  }
  tone(out: AudioNode, t: number, o: { f: number; to?: number; a?: number; d: number; g: number; type?: OscillatorType; glide?: number }): void {
    const n = this.ctx.createOscillator(), a = o.a ?? 0.002; n.type = o.type ?? 'sine'; n.frequency.setValueAtTime(o.f, t);
    if (o.to) n.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide ?? a + o.d));
    n.connect(this.env(t, a, o.d, o.g)).connect(out); n.start(t); n.stop(t + a + o.d + 0.02);
  }
  noise(out: AudioNode, t: number, o: { type?: BiquadFilterType; f: number; to?: number; q?: number; a?: number; d: number; g: number; glide?: number }): void {
    const n = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), a = o.a ?? 0.001;
    n.buffer = this.white; n.loop = true; f.type = o.type ?? 'bandpass'; f.Q.value = o.q ?? 0.8; f.frequency.setValueAtTime(o.f, t);
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide ?? a + o.d));
    n.connect(f).connect(this.env(t, a, o.d, o.g)).connect(out); n.start(t, this.rng.next() * 1.5); n.stop(t + a + o.d + 0.02);
  }
  /** Inharmonic partials of a struck bar; higher ones die first. */
  metal(out: AudioNode, t: number, base: number, decay: number, gain: number, count = 7): void {
    const R = [1, 1.47, 2.09, 2.56, 3.39, 4.08, 5.21, 6.63];
    for (let i = 0; i < count; i++) this.tone(out, t, { f: base * R[i] * this.rng.range(0.985, 1.015), d: decay * this.rng.range(0.75, 1.2) / (1 + i * 0.42), g: gain * this.rng.range(0.6, 1) / (1 + i * 0.35), type: i < 2 ? 'triangle' : 'sine' });
  }
  bell(out: AudioNode, t: number, f: number, decay: number, gain: number, bright = 1): void {
    const c = this.ctx.createOscillator(), m = this.ctx.createOscillator(), mg = this.ctx.createGain();
    c.frequency.value = f; m.frequency.value = f * 3.5; mg.gain.setValueAtTime(f * 1.6 * bright, t); mg.gain.exponentialRampToValueAtTime(f * 0.02, t + decay * 0.5);
    m.connect(mg).connect(c.frequency); c.connect(this.env(t, 0.002, decay, gain)).connect(out);
    c.start(t); m.start(t); c.stop(t + decay + 0.03); m.stop(t + decay + 0.03);
    this.tone(out, t, { f: f * 2.002, d: decay * 0.6, g: gain * 0.25 });
  }
  /** Plucked string at any pitch, from the nearest pre-rendered one. */
  pluckAt(out: AudioNode, t: number, f: number, gain: number, dur = 2.2): void {
    let best = this.plucks[0]; for (const p of this.plucks) if (Math.abs(Math.log(p.f / f)) < Math.abs(Math.log(best.f / f))) best = p;
    const n = this.ctx.createBufferSource(), g = this.ctx.createGain(); n.buffer = best.buf; n.playbackRate.value = f / best.f;
    g.gain.setValueAtTime(gain, t); g.gain.setTargetAtTime(0, t + dur, 0.12); n.connect(g).connect(out); n.start(t); n.stop(t + dur + 0.6);
  }
  drum(out: AudioNode, t: number, f: number, decay: number, gain: number): void {
    this.tone(out, t, { f: f * 2.1, to: f, glide: 0.06, d: decay, g: gain }); this.tone(out, t, { f: f * 3.3, to: f * 1.6, glide: 0.04, d: decay * 0.35, g: gain * 0.4, type: 'triangle' });
    this.noise(out, t, { type: 'lowpass', f: 2400, to: 300, d: 0.07, g: gain * 0.5 });
  }
}
