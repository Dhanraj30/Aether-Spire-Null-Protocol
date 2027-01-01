import type { Graph } from './graph';
/** Every one-shot sound. Each takes the desk, a start time and a few parameters, and schedules itself. */
export type Material = 'metal' | 'crystal' | 'wet' | 'spirit';
export type Weight = 'light' | 'heavy' | 'magic' | 'trap';
const PENTA = [0, 2, 4, 7, 9], semis = (n: number) => 2 ** (n / 12);
const step5 = (n: number) => semis(PENTA[n % 5] + 12 * Math.floor(n / 5));

export const SFX = {
  clash(g: Graph, t: number, o: { heavy?: boolean; mat?: Material; pan?: number; gain?: number } = {}) {
    const r = g.rng, h = !!o.heavy, mat = o.mat ?? 'metal', v = g.voice('hit', t, h ? 1 : 0.6, { pan: o.pan, gain: (o.gain ?? 1) * (h ? 2.3 : mat === 'crystal' ? 1.8 : 2.5), wet: h ? 0.3 : 0.16 });
    g.noise(v, t, { type: 'highpass', f: r.range(2600, 4200), d: 0.035, g: 0.75 });
    if (mat === 'metal') {
      const base = r.range(560, 980) * (h ? 0.72 : 1);
      g.metal(v, t, base, h ? 0.75 : 0.36, 0.2); g.metal(v, t + 0.004, base * r.range(1.06, 1.19), h ? 0.4 : 0.2, 0.12, 5);
      g.noise(v, t + 0.01, { f: 5200, to: 2300, q: 3, d: 0.14, g: 0.32 }); // edges scraping apart
    } else if (mat === 'crystal') {
      for (let i = 0; i < 5; i++) g.tone(v, t + i * r.range(0.004, 0.018), { f: r.range(1700, 4600), d: r.range(0.08, 0.26), g: 0.16 });
      g.noise(v, t, { f: 3400, q: 1.5, d: 0.09, g: 0.5 });
    } else if (mat === 'wet') {
      g.noise(v, t, { type: 'lowpass', f: 1500, to: 260, d: 0.16, g: 0.9 }); g.tone(v, t, { f: 420, to: 130, glide: 0.09, d: 0.14, g: 0.4 }); g.metal(v, t, 1100, 0.16, 0.08, 4);
    } else {
      g.noise(v, t, { f: 900, to: 2600, q: 5, d: 0.26, g: 0.7 }); g.tone(v, t, { f: r.range(620, 760), to: 380, d: 0.3, g: 0.2, type: 'triangle' });
    }
    g.tone(v, t, { f: h ? 150 : 210, to: h ? 46 : 90, glide: 0.09, d: h ? 0.3 : 0.1, g: h ? 0.85 : 0.4 });
  },
  whoosh(g: Graph, t: number, o: { weight?: number; pan?: number; gain?: number } = {}) {
    const w = o.weight ?? 0.3, d = 0.13 + w * 0.2, r = g.rng, v = g.voice('whoosh', t, d * 2, { pan: o.pan, gain: o.gain ?? 1, wet: 0.08 }), top = r.range(2000, 2900) * (1 - w * 0.6);
    g.noise(v, t, { f: top * 0.35, to: top, q: 1.6, a: d * 0.6, d: d, g: 0.95 });
    g.noise(v, t + d * 0.15, { type: 'highpass', f: 5200, a: d * 0.5, d: d * 0.6, g: 0.12 });
    if (w > 0.5) g.noise(v, t, { type: 'lowpass', f: 190, to: 420, a: d * 0.6, d: d * 1.3, g: 0.8 });
  },
  /** Climbs a pentatonic scale with the streak, so a long run of parries plays a tune. */
  parry(g: Graph, t: number, o: { streak?: number; pan?: number; partner?: boolean } = {}) {
    const n = Math.min(15, Math.max(1, o.streak ?? 1)) - 1, f = 587.33 * step5(n) * (o.partner ? 0.5 : 1), v = g.voice('chime', t, 1.3, { pan: o.pan, wet: 0.42, gain: 0.95 });
    g.noise(v, t, { type: 'highpass', f: 4200, d: 0.03, g: 0.6 }); g.metal(v, t, 1250, 0.22, 0.1, 5);
    g.bell(v, t, f, 1.1, 0.34); g.bell(v, t + 0.035, f * 1.5, 0.8, 0.15); if (n >= 4) g.bell(v, t + 0.07, f * 2, 0.7, 0.09);
    g.tone(v, t, { f: 240, to: 110, glide: 0.05, d: 0.1, g: 0.4 });
  },
  shatter(g: Graph, t: number, o: { big?: boolean; pan?: number } = {}) {
    const r = g.rng, n = o.big ? 34 : 15, span = o.big ? 1.7 : 0.6, v = g.voice(o.big ? 'big' : 'hit', t, span + 0.8, { pan: o.pan, wet: 0.45, gain: o.big ? 1.15 : 0.95 });
    g.noise(v, t, { type: 'highpass', f: 2500, d: 0.16, g: 0.6 }); g.noise(v, t + 0.02, { f: 6000, to: 3000, q: 1, d: span * 0.6, g: 0.18 });
    for (let i = 0; i < n; i++) {
      const u = (i / n) ** 1.7, f = 1500 * step5(Math.floor(r.range(0, 9)) + 1) * r.range(0.99, 1.01);
      g.tone(v, t + 0.015 + u * span + r.next() * 0.03, { f, d: r.range(0.09, 0.4), g: 0.15 * (1 - u * 0.65) });
      if (i % 3 === 0) g.noise(v, t + u * span, { type: 'highpass', f: 6500, d: 0.02, g: 0.22 * (1 - u) });
    }
    if (o.big) { g.drum(v, t, 48, 0.9, 1); g.noise(v, t, { type: 'lowpass', f: 900, to: 90, d: 0.8, g: 0.6 }); }
  },
  assistOn(g: Graph, t: number) {
    const v = g.voice('cue', t, 1.1, { wet: 0.4 });
    g.noise(v, t, { f: 500, to: 5200, q: 2.5, a: 0.13, d: 0.12, g: 0.5 }); g.tone(v, t, { f: 330, to: 1320, glide: 0.14, a: 0.12, d: 0.1, g: 0.22, type: 'triangle' });
    g.tone(v, t + 0.14, { f: 190, to: 38, glide: 0.5, d: 0.75, g: 0.75 }); g.bell(v, t + 0.14, 880, 0.9, 0.13); g.bell(v, t + 0.14, 1318.5, 0.8, 0.09);
  },
  assistOff(g: Graph, t: number) { const v = g.voice('cue', t, 0.5, { wet: 0.25, gain: 1.1 }); g.noise(v, t, { f: 420, to: 4200, q: 1.8, a: 0.2, d: 0.14, g: 0.6 }); g.tone(v, t, { f: 90, to: 260, a: 0.18, d: 0.12, g: 0.4 }); },
  /** Warning that grows until the blow lands; each weight has its own register, so ears alone can tell them apart. */
  telegraph(g: Graph, t: number, o: { weight?: Weight; dur?: number; pan?: number } = {}) {
    const w = o.weight ?? 'light', d = Math.min(2.4, Math.max(0.2, o.dur ?? 0.7)), v = g.voice('cue', t, d + 0.3, { pan: o.pan, wet: 0.3 });
    if (w === 'light') { g.metal(v, t, 1900, 0.3, 0.13, 4); g.tone(v, t, { f: 620, to: 930, a: d * 0.8, d: 0.12, g: 0.24, type: 'triangle' }); }
    else if (w === 'heavy') {
      g.tone(v, t, { f: 73, to: 98, a: d * 0.85, d: 0.16, g: 0.5, type: 'sawtooth' }); g.tone(v, t, { f: 110, to: 147, a: d * 0.85, d: 0.16, g: 0.26, type: 'sawtooth' });
      g.noise(v, t, { type: 'lowpass', f: 150, to: 700, a: d * 0.85, d: 0.14, g: 0.8 }); g.drum(v, t, 62, 0.35, 0.7);
    } else if (w === 'magic') { for (const [f, k] of [[311, 1], [440, 0.9], [466, 0.7]]) g.tone(v, t, { f, to: f * 1.5, a: d * 0.85, d: 0.2, g: 0.2 * k, type: 'triangle' }); g.noise(v, t, { f: 900, to: 4200, q: 4, a: d * 0.85, d: 0.15, g: 0.45 }); }
    else { for (let i = 0; i < 5; i++) g.metal(v, t + i * d / 6, 260 + i * 34, 0.2, 0.22, 6); g.tone(v, t, { f: 932, to: 466, d, g: 0.2, type: 'square' }); g.tone(v, t, { f: 58, a: d * 0.7, d: 0.4, g: 0.6, type: 'triangle' }); }
  },
  dodge(g: Graph, t: number, o: { perfect?: boolean } = {}) {
    const v = g.voice('whoosh', t, 0.8, { wet: o.perfect ? 0.35 : 0.08, gain: 1.05 }); g.noise(v, t, { f: 2600, to: 520, q: 1.1, a: 0.03, d: 0.22, g: 0.9 }); g.noise(v, t + 0.12, { type: 'lowpass', f: 420, d: 0.07, g: 0.5 });
    if (o.perfect) { g.bell(v, t + 0.03, 1174.7, 0.6, 0.18); g.bell(v, t + 0.09, 1760, 0.6, 0.14); }
  },
  step(g: Graph, t: number, o: { surface?: 'stone' | 'grass' | 'wood' } = {}) {
    const r = g.rng, s = o.surface ?? 'stone', v = g.voice('step', t, 0.2, { wet: s === 'stone' ? 0.14 : 0.05, gain: r.range(0.75, 1), pan: r.range(-0.08, 0.08) });
    if (s === 'stone') { g.noise(v, t, { f: r.range(1500, 2300), q: 1.2, d: 0.045, g: 1.5 }); g.tone(v, t, { f: 150, to: 75, glide: 0.04, d: 0.06, g: 0.34 }); g.noise(v, t + 0.045, { f: 2700, q: 1, d: 0.035, g: 0.45 }); }
    else if (s === 'grass') { g.noise(v, t, { f: r.range(2200, 3600), q: 0.6, a: 0.018, d: 0.09, g: 0.3 }); g.noise(v, t + 0.03, { type: 'lowpass', f: 330, d: 0.06, g: 0.5 }); }
    else { const f = r.range(165, 215); g.tone(v, t, { f, d: 0.1, g: 0.5, type: 'triangle' }); g.tone(v, t, { f: f * 2.7, d: 0.06, g: 0.4 }); g.noise(v, t, { f: 1100, q: 1.2, d: 0.035, g: 1 }); }
  },
  hurt(g: Graph, t: number, o: { hard?: boolean } = {}) {
    const v = g.voice('big', t, 0.6, { wet: 0.12, gain: o.hard ? 1.9 : 1.5 }); g.tone(v, t, { f: 170, to: 48, glide: 0.1, d: 0.26, g: 1 }); g.noise(v, t, { type: 'lowpass', f: 1300, to: 200, d: 0.16, g: 0.9 });
    g.tone(v, t + 0.01, { f: 392, to: 277, glide: 0.18, d: 0.24, g: 0.2, type: 'square' }); g.noise(v, t, { f: 1500, q: 0.9, d: 0.06, g: 0.7 });
  },
  heal(g: Graph, t: number) { const v = g.voice('chime', t, 1.8, { wet: 0.5 }); [523.25, 659.26, 783.99, 1046.5, 1318.5].forEach((f, i) => { g.tone(v, t + i * 0.075, { f, a: 0.03, d: 0.75, g: 0.2 }); g.bell(v, t + i * 0.075, f * 2, 0.5, 0.05, 0.5); }); g.noise(v, t, { f: 3000, to: 7000, q: 2, a: 0.25, d: 0.5, g: 0.09 }); },
  burst(g: Graph, t: number) {
    const v = g.voice('big', t, 3, { wet: 0.5, gain: 1.1 }), b = t + 0.26;
    g.noise(v, t, { f: 300, to: 6000, q: 1.6, a: 0.24, d: 0.05, g: 0.7 }); g.tone(v, t, { f: 110, to: 880, glide: 0.25, a: 0.24, d: 0.05, g: 0.25, type: 'sawtooth' });
    g.drum(v, b, 41, 1.3, 1.1); g.noise(v, b, { type: 'lowpass', f: 5000, to: 110, d: 1.1, g: 0.9 });
    [293.66, 440, 587.33, 880, 1174.7].forEach((f, i) => g.bell(v, b + i * 0.03, f, 1.6, 0.13));
  },
  /** Partner dash-in. Success adds a rising fifth. */
  swap(g: Graph, t: number, o: { success?: boolean } = {}) {
    const v = g.voice('cue', t, 1, { wet: 0.25 }); if (o.success === false) { g.tone(v, t, { f: 220, to: 196, d: 0.16, g: 0.75, type: 'triangle' }); g.tone(v, t + 0.11, { f: 175, d: 0.2, g: 0.75, type: 'triangle' }); return; }
    g.noise(v, t, { f: 700, to: 3800, q: 1.2, a: 0.09, d: 0.16, g: 0.75 }); g.bell(v, t + 0.05, 587.33, 0.7, 0.24); g.bell(v, t + 0.15, 880, 0.9, 0.24); g.metal(v, t + 0.15, 900, 0.3, 0.1, 5);
  },
  roar(g: Graph, t: number, o: { floor?: number } = {}) {
    const c = g.ctx, v = g.voice('big', t, 2.6, { wet: 0.55, gain: 0.95 }), base = o.floor === 22 ? 92 : o.floor === 41 ? 64 : o.floor === 75 ? 55 : 72;
    const car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain(), f1 = c.createBiquadFilter(), e = c.createGain(); car.type = 'sawtooth'; mod.type = 'triangle';
    car.frequency.setValueAtTime(base * 0.8, t); car.frequency.linearRampToValueAtTime(base * 1.7, t + 0.35); car.frequency.exponentialRampToValueAtTime(base * 0.6, t + 1.9);
    mod.frequency.value = 27; mg.gain.value = base * 0.55; mod.connect(mg).connect(car.frequency); f1.type = 'bandpass'; f1.Q.value = 1.1;
    f1.frequency.setValueAtTime(260, t); f1.frequency.linearRampToValueAtTime(950, t + 0.4); f1.frequency.exponentialRampToValueAtTime(220, t + 1.9);
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(1.3, t + 0.16); e.gain.setValueAtTime(1.3, t + 0.9); e.gain.linearRampToValueAtTime(0, t + 2);
    car.connect(f1).connect(e).connect(v); car.start(t); mod.start(t); car.stop(t + 2.05); mod.stop(t + 2.05);
    g.noise(v, t, { f: 420, to: 900, q: 0.9, a: 0.25, d: 1.3, g: 0.7 }); g.drum(v, t, 50, 1, 0.8); g.drum(v, t + 0.42, 44, 1.2, 0.8);
  },
  adapt(g: Graph, t: number) { const v = g.voice('cue', t, 1.4, { wet: 0.6 }); [466.16, 440, 622.25].forEach((f, i) => { g.tone(v, t + i * 0.16, { f, to: f * 0.985, d: 0.8, g: 0.2, type: 'triangle' }); g.tone(v, t + i * 0.16, { f: f * 1.011, d: 0.7, g: 0.13 }); }); g.noise(v, t, { f: 2400, q: 14, a: 0.3, d: 0.5, g: 0.6 }); },
  down(g: Graph, t: number) { const v = g.voice('big', t, 3, { wet: 0.6 }); [440, 349.23, 293.66, 220].forEach((f, i) => g.bell(v, t + i * 0.28, f, 1.5, 0.26, 0.5)); g.tone(v, t, { f: 110, to: 41, glide: 1.6, d: 2, g: 0.55 }); g.noise(v, t, { type: 'lowpass', f: 2200, to: 90, d: 1.4, g: 0.35 }); },
  respawn(g: Graph, t: number) { const v = g.voice('big', t, 2.4, { wet: 0.6 }); [293.66, 440, 587.33, 739.99, 880].forEach((f, i) => g.tone(v, t + i * 0.12, { f, a: 0.2, d: 1.3, g: 0.17 })); g.noise(v, t, { f: 600, to: 5000, q: 1.5, a: 0.7, d: 0.6, g: 0.2 }); },
  seal(g: Graph, t: number, o: { on?: boolean } = {}) {
    const v = g.voice('big', t, 2.2, { wet: 0.7 }); if (o.on === false) { [440, 554.37, 659.26, 880].forEach((f, i) => g.bell(v, t + i * 0.09, f, 1.2, 0.18)); return; }
    g.metal(v, t, 118, 1.7, 0.42, 8); g.drum(v, t, 40, 1.1, 1); g.noise(v, t, { type: 'lowpass', f: 1800, to: 150, d: 0.5, g: 0.7 }); g.tone(v, t + 0.12, { f: 1244.5, to: 1174.7, d: 0.9, g: 0.09 });
  },
  levelUp(g: Graph, t: number) { const v = g.voice('chime', t, 2.4, { wet: 0.45, gain: 1.05 }); [587.33, 739.99, 880].forEach((f, i) => g.bell(v, t + i * 0.095, f, 0.7, 0.24)); [587.33, 880, 1174.7, 1480].forEach((f) => g.bell(v, t + 0.31, f, 1.7, 0.17)); g.tone(v, t + 0.31, { f: 146.83, d: 0.9, g: 0.35, type: 'triangle' }); g.noise(v, t + 0.3, { f: 7000, q: 1, a: 0.02, d: 0.9, g: 0.08 }); },
  skillUp(g: Graph, t: number) { const v = g.voice('chime', t, 0.9, { wet: 0.35 }); g.bell(v, t, 880, 0.5, 0.24); g.bell(v, t + 0.09, 1318.5, 0.8, 0.24); },
  quest(g: Graph, t: number, o: { done?: boolean } = {}) { const v = g.voice('chime', t, 2.4, { wet: 0.45 }); (o.done ? [440, 587.33, 659.26, 880, 1174.7] : [440, 659.26, 587.33]).forEach((f, i) => { g.pluckAt(v, t + i * 0.13, f, 0.5); g.bell(v, t + i * 0.13, f, 1, 0.13); }); },
  unlock(g: Graph, t: number) { const v = g.voice('big', t, 4, { wet: 0.6, gain: 1.05 }); g.noise(v, t, { f: 400, to: 7000, q: 1.5, a: 0.5, d: 0.2, g: 0.35 }); [[0.0, 293.66], [0.14, 440], [0.28, 587.33], [0.42, 659.26], [0.62, 880], [0.62, 1174.7], [0.62, 587.33], [0.62, 739.99]].forEach(([d, f]) => g.bell(v, t + d, f, d > 0.6 ? 2.6 : 0.8, 0.2)); g.metal(v, t + 0.62, 760, 1.2, 0.12); g.metal(v, t + 0.74, 980, 1.2, 0.12); g.drum(v, t + 0.62, 49, 1.2, 0.8); },
  karma(g: Graph, t: number, o: { bad?: boolean } = {}) { const v = g.voice('chime', t, 1.3, { wet: 0.4 }); (o.bad ? [311.13, 293.66, 207.65] : [440, 554.37, 659.26]).forEach((f, i) => g.bell(v, t + i * 0.11, f, 0.9, 0.24, 0.6)); },
  /** Crystal picked up: three quick glass notes and a sparkle. */
  pickup(g: Graph, t: number, o: { kind?: 'heal' | 'warp' } = {}) { const v = g.voice('chime', t, 1.2, { wet: 0.4 }), k = o.kind === 'warp' ? 1.335 : 1; [1046.5, 1318.5, 1568].forEach((f, i) => { g.bell(v, t + i * 0.055, f * k, 0.6, 0.2, 0.6); g.tone(v, t + i * 0.055, { f: f * k * 2.76, d: 0.16, g: 0.06 }); }); g.noise(v, t + 0.1, { type: 'highpass', f: 7000, a: 0.02, d: 0.3, g: 0.06 }); },
  /** Teleport: air and a rising chord drawn in, a soft bloom on arrival. */
  warp(g: Graph, t: number) {
    const v = g.voice('big', t, 3.2, { wet: 0.7 }), b = t + 0.72;
    g.noise(v, t, { f: 300, to: 5200, q: 1.4, a: 0.7, d: 0.2, g: 0.55 }); for (const f of [146.83, 220, 293.66, 440]) g.tone(v, t, { f, to: f * 2, glide: 0.72, a: 0.66, d: 0.25, g: 0.15, type: 'triangle' });
    g.tone(v, b, { f: 130, to: 52, glide: 0.3, d: 0.8, g: 0.6 }); [587.33, 880, 1174.7, 1318.5, 1760].forEach((f, i) => g.bell(v, b + i * 0.05, f, 1.7, 0.14, 0.6));
  },
  /** The seal cracks the crystal: a dull snap with no ring to it. */
  crack(g: Graph, t: number) {
    const v = g.voice('hit', t, 0.8, { wet: 0.12, gain: 1.7 }), r = g.rng; g.noise(v, t, { f: 1500, q: 0.8, d: 0.05, g: 0.9 }); g.tone(v, t, { f: 210, to: 95, glide: 0.05, d: 0.14, g: 0.6 });
    for (let i = 0; i < 6; i++) g.tone(v, t + 0.03 + i * r.range(0.025, 0.05), { f: r.range(900, 1900), d: r.range(0.025, 0.06), g: 0.22 * (1 - i * 0.12), type: 'triangle' }); g.tone(v, t + 0.08, { f: 311, to: 262, d: 0.3, g: 0.13, type: 'triangle' });
  },
  hover(g: Graph, t: number) { const v = g.voice('ui', t, 0.1, { wet: 0.05 }); g.tone(v, t, { f: 1760, d: 0.04, g: 0.42 }); },
  click(g: Graph, t: number) { const v = g.voice('ui', t, 0.2, { wet: 0.12 }); g.tone(v, t, { f: 1174.7, d: 0.06, g: 0.4 }); g.tone(v, t + 0.03, { f: 1760, d: 0.1, g: 0.34 }); g.noise(v, t, { type: 'highpass', f: 5000, d: 0.01, g: 0.2 }); },
  menu(g: Graph, t: number, o: { open?: boolean } = {}) { const v = g.voice('ui', t, 0.8, { wet: 0.35 }), f = o.open === false ? [1318.5, 987.77, 659.26] : [659.26, 987.77, 1318.5]; f.forEach((x, i) => g.bell(v, t + i * 0.045, x, 0.4, 0.17, 0.6)); g.noise(v, t, { f: o.open === false ? 4000 : 1200, to: o.open === false ? 1200 : 4000, q: 2, a: 0.08, d: 0.16, g: 0.3 }); },
  comm(g: Graph, t: number, o: { warn?: boolean } = {}) { const v = g.voice('ui', t, 0.3, { wet: 0.15 }); g.tone(v, t, { f: o.warn ? 988 : 784, d: 0.07, g: 0.22 }); g.tone(v, t + 0.07, { f: o.warn ? 1319 : 1047, d: 0.12, g: 0.22 }); },
  rune(g: Graph, t: number, o: { n?: number } = {}) { const v = g.voice('ui', t, 0.6, { wet: 0.4 }), f = 880 * step5(o.n ?? 0); g.bell(v, t, f, 0.4, 0.17); g.bell(v, t + 0.04, f * 1.5, 0.45, 0.13); },
  thud(g: Graph, t: number) { const v = g.voice('hit', t, 0.4, { wet: 0.1, gain: 1.8 }); g.tone(v, t, { f: 180, to: 80, glide: 0.06, d: 0.14, g: 0.8 }); g.noise(v, t, { type: 'lowpass', f: 700, d: 0.08, g: 0.7 }); g.tone(v, t + 0.05, { f: 233, to: 208, d: 0.3, g: 0.16, type: 'triangle' }); },
  heartbeat(g: Graph, t: number, o: { urgency?: number } = {}) { const k = 0.8 + (o.urgency ?? 0) * 0.4, v = g.voice('cue', t, 0.6, { wet: 0.04, gain: k }); g.tone(v, t, { f: 78, to: 44, glide: 0.08, a: 0.008, d: 0.16, g: 0.95 }); g.tone(v, t, { f: 235, to: 140, glide: 0.07, a: 0.006, d: 0.12, g: 0.7, type: 'triangle' }); g.noise(v, t, { type: 'lowpass', f: 480, d: 0.05, g: 0.9 }); g.tone(v, t + 0.24, { f: 190, to: 120, glide: 0.07, a: 0.006, d: 0.13, g: 0.5, type: 'triangle' }); g.tone(v, t + 0.24, { f: 66, to: 40, glide: 0.08, a: 0.008, d: 0.2, g: 0.7 }); },
} satisfies Record<string, (g: Graph, t: number, o?: any) => void>;
export type SfxName = keyof typeof SFX;
