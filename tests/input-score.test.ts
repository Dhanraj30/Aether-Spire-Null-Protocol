import { describe, expect, it } from 'vitest';
import { MELODIES, THEMES, lengthOf, mel } from '../src/audio/score';
// lives with the input tests because one agent owns both; it checks the written music, not the sound
describe('score', () => {
  for (const [name, [src, id]] of Object.entries(MELODIES)) it(`${name}: every bar is full`, () => {
    const th = THEMES[id], bars = src.split('|').map((b) => lengthOf(b)); expect(bars).toEqual(Array(th.bars).fill(th.bar));
  });
  it('downbeats of each melody mostly belong to the chord underneath', () => {
    for (const [name, [src, id]] of Object.entries(MELODIES)) {
      const th = THEMES[id], pads = th.tracks.filter((t) => t.notes.length >= th.bars * 3 && t.notes.every((n) => n.len === th.bar)); let ok = 0, n = 0;
      for (const m of mel(src)) if (m.at % th.bar === 0) { const pcs = pads.flatMap((p) => p.notes.filter((x) => x.at === m.at).map((x) => x.midi % 12)); n++; if (pcs.includes(m.midi % 12)) ok++; }
      expect(pads.length, name).toBeGreaterThan(0); expect(ok / n, name).toBeGreaterThanOrEqual(0.7);
    }
  });
  it('stays in playable ranges', () => { for (const [id, th] of Object.entries(THEMES)) for (const t of th.tracks) for (const n of t.notes) { expect(Number.isFinite(n.midi + n.at + n.len + n.vel)).toBe(true); expect(n.at, id).toBeLessThan(th.bar * th.bars); expect(n.midi, `${id} ${t.inst}`).toBeGreaterThan(26); expect(n.midi, `${id} ${t.inst}`).toBeLessThan(100); } });
});
