import type { Graph } from './graph';
import { PLAY, formants, type Inst } from './instruments';
import { THEMES, hz, type Note, type ThemeId } from './score';
const DRUMS = new Set<Inst>(['taiko', 'mid', 'shime', 'anvil', 'shaker', 'swell']);
interface Strip { inst: Inst; notes: Note[]; next: number; pass: number; on?: number[]; from: number; layer: GainNode; input: AudioNode }

/** Plays one theme, looping. schedule(until) may be called live from a timer or once for a whole offline render. */
export class Player {
  readonly out: GainNode; private send: GainNode; private strips: Strip[]; private loop: number; private unit: number;
  constructor(private g: Graph, readonly id: ThemeId, readonly start: number, tension: number, fadeIn = 0.6) {
    const th = THEMES[id], c = g.ctx; this.unit = th.unit; this.loop = th.bar * th.bars * th.unit;
    this.out = c.createGain(); this.send = c.createGain(); this.out.gain.setValueAtTime(0, start); this.out.gain.linearRampToValueAtTime(1, start + fadeIn); this.out.connect(g.music);
    this.send.gain.setValueAtTime(0, start); this.send.gain.linearRampToValueAtTime(0.42, start + fadeIn); this.send.connect(g.verb);
    this.strips = th.tracks.map((t) => {
      const layer = c.createGain(), pan = c.createStereoPanner(), wet = c.createGain(); pan.pan.value = t.pan ?? 0; wet.gain.value = t.wet ?? 0.2; const vol = c.createGain(); vol.gain.value = t.gain;
      vol.connect(layer).connect(pan); pan.connect(this.out); pan.connect(wet).connect(this.send);
      layer.gain.value = this.level(t.from ?? 0, tension);
      return { inst: t.inst, notes: [...t.notes].sort((a, b) => a.at - b.at), next: 0, pass: 0, on: t.on, from: t.from ?? 0, layer, input: t.inst === 'choir' ? formants(g, vol) : vol };
    });
  }
  private level(from: number, x: number): number { return from <= 0 ? 1 : Math.min(1, Math.max(0, (x - from + 0.12) / 0.2)); }
  setTension(x: number): void { for (const s of this.strips) if (s.from > 0) s.layer.gain.setTargetAtTime(this.level(s.from, x), this.g.ctx.currentTime, 0.5); }
  schedule(until: number): void {
    const now = this.g.ctx.currentTime, r = this.g.rng;
    for (const s of this.strips) {
      if (!s.notes.length) continue;
      for (;;) {
        const n = s.notes[s.next], t = this.start + s.pass * this.loop + n.at * this.unit; if (t >= until) break;
        // anything already late (a stalled tab) is dropped rather than bunched up; silent layers cost nothing
        if (t >= now - 0.02 && (!s.on || s.on[s.pass % s.on.length]) && (s.from <= 0 || s.layer.gain.value > 0.004)) {
          const drum = DRUMS.has(s.inst), late = Math.max(now, t + r.next() * (drum ? 0.004 : 0.011));
          PLAY[s.inst](this.g, s.input, late, drum ? 2 ** ((n.midi - 60) / 12) * r.range(0.985, 1.015) : hz(n.midi), n.len * this.unit, n.vel * r.range(0.9, 1.05));
        }
        if (++s.next === s.notes.length) { s.next = 0; s.pass++; }
      }
    }
  }
  /** Fade out, then let the caller drop() it. */
  release(secs: number): void { const t = this.g.ctx.currentTime; for (const p of [this.out.gain, this.send.gain]) { p.cancelScheduledValues(t); p.setTargetAtTime(0, t, secs / 4); } }
  drop(): void { this.out.disconnect(); this.send.disconnect(); }
}
