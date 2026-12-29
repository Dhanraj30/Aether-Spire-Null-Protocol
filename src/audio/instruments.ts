import type { Graph } from './graph';
export type Inst = 'lute' | 'harp' | 'flute' | 'strings' | 'spic' | 'choir' | 'brass' | 'bell' | 'glass' | 'bass' | 'pulse' | 'taiko' | 'mid' | 'shime' | 'anvil' | 'shaker' | 'swell';
/** Plays one note into a track. f in Hz, d in seconds, v 0..1. Drums read f as a tuning factor around 1. */
type Play = (g: Graph, out: AudioNode, t: number, f: number, d: number, v: number) => void;

function held(g: Graph, out: AudioNode, t: number, d: number, a: number, r: number, peak: number): GainNode {
  const e = g.ctx.createGain(), s = Math.max(t + a, t + d - r * 0.3);
  e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(peak, t + a); e.gain.setValueAtTime(peak, s); e.gain.linearRampToValueAtTime(0, s + r); e.connect(out); return e;
}
function osc(g: Graph, out: AudioNode, type: OscillatorType, f: number, t: number, end: number, cents = 0): OscillatorNode { const o = g.ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = cents; o.connect(out); o.start(t); o.stop(end); return o; }
function vibrato(g: Graph, os: OscillatorNode[], t: number, end: number, rate: number, cents: number, delay: number): void {
  const l = g.ctx.createOscillator(), a = g.ctx.createGain(); l.frequency.value = rate; a.gain.setValueAtTime(0, t); a.gain.setValueAtTime(0, t + delay); a.gain.linearRampToValueAtTime(cents, t + delay + 0.35);
  l.connect(a); for (const o of os) a.connect(o.detune); l.start(t); l.stop(end);
}
const lp = (g: Graph, f: number, q = 0.6) => { const n = g.ctx.createBiquadFilter(); n.type = 'lowpass'; n.frequency.value = f; n.Q.value = q; return n; };

export const PLAY: Record<Inst, Play> = {
  lute: (g, o, t, f, d, v) => g.pluckAt(o, t, f, v * 0.62, Math.max(0.5, d * 1.6)),
  harp: (g, o, t, f, _d, v) => { g.pluckAt(o, t, f, v * 0.42, 2.2); g.tone(o, t, { f, a: 0.004, d: 1.3, g: v * 0.13 }); },
  flute: (g, o, t, f, d, v) => {
    const e = held(g, o, t, d, 0.07, 0.16, v * 0.3), end = t + d + 0.25, a = osc(g, e, 'sine', f, t, end), h = g.ctx.createGain(); h.gain.value = 0.16; h.connect(e);
    const b = osc(g, h, 'triangle', f * 2, t, end); if (d > 0.3) vibrato(g, [a, b], t, end, 5.1, 13, 0.18);
    g.noise(o, t, { f: Math.min(9000, f * 3), q: 2.5, a: 0.03, d: 0.14 + d * 0.3, g: v * 0.06 });
  },
  strings: (g, o, t, f, d, v) => {
    const f1 = lp(g, Math.min(5200, 900 + f * 2.6 * (0.5 + v))), e = held(g, o, t, d, Math.min(0.32, d * 0.4), 0.5, v * 0.105), end = t + d + 0.6; f1.connect(e);
    const os = [-8, 7].map((c) => osc(g, f1, 'sawtooth', f, t, end, c)); if (d > 0.7) vibrato(g, os, t, end, 5.4, 7, 0.4);
  },
  /** Short bow stroke, for ostinatos. */
  spic: (g, o, t, f, d, v) => { const f1 = lp(g, 700 + 2600 * v), e = held(g, o, t, Math.min(d, 0.13), 0.008, 0.09, v * 0.24); f1.connect(e); osc(g, f1, 'sawtooth', f, t, t + 0.32, -5); osc(g, f1, 'sawtooth', f, t, t + 0.32, 6); g.noise(o, t, { f: 2600, q: 1, d: 0.02, g: v * 0.07 }); },
  /** Raw voices; the vowel comes from the formant filters on the track. */
  choir: (g, o, t, f, d, v) => { const a = Math.min(0.7, d * 0.4), e = held(g, o, t, d, a, 0.9, v * 0.4), end = t + d + 1; const os = [-11, 2, 12].map((c) => osc(g, e, 'sawtooth', f, t, end, c)); vibrato(g, os, t, end, 4.7, 11, 0.3); },
  brass: (g, o, t, f, d, v) => {
    const f1 = lp(g, 500, 1.1), e = held(g, o, t, d, 0.045, 0.16, v * 0.16), end = t + d + 0.3; f1.frequency.setValueAtTime(400, t); f1.frequency.linearRampToValueAtTime(700 + f * 3.4 * v, t + 0.09); f1.frequency.setTargetAtTime(500 + f * 1.9 * v, t + 0.12, 0.2); f1.connect(e);
    const os = [-6, 5].map((c) => osc(g, f1, 'sawtooth', f, t, end, c)); osc(g, f1, 'square', f / 2, t, end).detune.value = 2; if (d > 0.5) vibrato(g, os, t, end, 5, 8, 0.3);
  },
  bell: (g, o, t, f, d, v) => g.bell(o, t, f, Math.max(1.4, d * 1.2), v * 0.2, 0.7),
  glass: (g, o, t, f, d, v) => { const e = held(g, o, t, d, Math.min(1, d * 0.45), 1.1, v * 0.12), end = t + d + 1.2; osc(g, e, 'sine', f, t, end, -4); osc(g, e, 'sine', f * 2, t, end, 5); osc(g, e, 'triangle', f, t, end, 4); },
  bass: (g, o, t, f, d, v) => { const f1 = lp(g, 420), e = held(g, o, t, d, 0.015, 0.14, v * 0.42); f1.connect(e); osc(g, f1, 'triangle', f, t, t + d + 0.2); osc(g, f1, 'sawtooth', f, t, t + d + 0.2, 4); },
  pulse: (g, o, t, f, d, v) => { const f1 = lp(g, 900, 2.5), e = held(g, o, t, Math.min(d, 0.12), 0.004, 0.07, v * 0.3); f1.frequency.setValueAtTime(1300 * v + 200, t); f1.frequency.exponentialRampToValueAtTime(180, t + 0.18); f1.connect(e); osc(g, f1, 'sawtooth', f, t, t + 0.3); osc(g, f1, 'square', f / 2, t, t + 0.3, 3); },
  taiko: (g, o, t, f, _d, v) => g.drum(o, t, 58 * f, 0.55 + v * 0.35, v * 0.95),
  mid: (g, o, t, f, _d, v) => g.drum(o, t, 105 * f, 0.28, v * 0.6),
  shime: (g, o, t, f, _d, v) => { g.tone(o, t, { f: 520 * f, to: 390 * f, glide: 0.03, d: 0.07, g: v * 0.26, type: 'triangle' }); g.noise(o, t, { f: 3400, q: 0.9, d: 0.045, g: v * 0.42 }); },
  anvil: (g, o, t, f, _d, v) => g.metal(o, t, 830 * f, 0.5, v * 0.12, 6),
  shaker: (g, o, t, _f, _d, v) => g.noise(o, t, { type: 'highpass', f: 6200, a: 0.012, d: 0.05, g: v * 0.2 }),
  swell: (g, o, t, _f, d, v) => g.noise(o, t, { f: 700, to: 6500, q: 0.7, a: d * 0.92, d: 0.5, g: v * 0.3 }),
};
/** "ah" with a little "oo": parallel resonances shared by the whole choir. */
export function formants(g: Graph, out: AudioNode): AudioNode {
  const i = g.ctx.createGain();
  for (const [f, q, a] of [[430, 4, 0.9], [760, 6, 0.75], [1130, 8, 0.42], [2650, 9, 0.12]]) { const b = g.ctx.createBiquadFilter(), v = g.ctx.createGain(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; v.gain.value = a; i.connect(b).connect(v).connect(out); }
  return i;
}
