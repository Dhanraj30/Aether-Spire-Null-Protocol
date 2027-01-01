import type { Inst } from './instruments';
/**
 * The score, written as text so it can be read and edited. Original music.
 * "D5/2" = D5 for 2 units, "r/2" = rest, "|" is ignored. A unit is an eighth or a sixteenth, set per theme.
 */
export interface Note { at: number; len: number; midi: number; vel: number }
export interface Track {
  inst: Inst; notes: Note[]; gain: number; pan?: number; wet?: number;
  /** Tension at which the layer fades in. 0 = always there. */
  from?: number;
  /** Which repeats it plays on, cycling: [1,0] = every other time through. */
  on?: number[];
}
export interface Theme { unit: number; bar: number; bars: number; hall: 0 | 1 | 2; tracks: Track[] }

const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const pitch = (s: string) => (PC[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? -1 : 0) + 12) % 12;
export const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
export function mel(src: string, vel = 0.8, shift = 0): Note[] {
  let at = 0; const out: Note[] = [];
  for (const w of src.split(/[\s|]+/).filter(Boolean)) {
    const [n, l] = w.split('/'), len = +l; if (!(len > 0)) throw new Error('bad note ' + w);
    if (n !== 'r') { const m = /^([A-G][#b]?)(\d)$/.exec(n); if (!m) throw new Error('bad note ' + w); out.push({ at, len, midi: (PC[m[1][0]] + (m[1][1] === '#' ? 1 : m[1][1] === 'b' ? -1 : 0)) + 12 * (+m[2] + 1) + shift, vel }); }
    at += len;
  }
  return out;
}
export const lengthOf = (src: string) => src.split(/[\s|]+/).filter(Boolean).reduce((a, w) => a + +w.split('/')[1], 0);

interface Chord { bass: number; pcs: number[] }
function chord(s: string): Chord {
  const [body, low] = s.split('/'), m = /^([A-G][#b]?)(.*)$/.exec(body)!, root = pitch(m[1]);
  const shape: Record<string, number[]> = { '': [0, 4, 7], m: [0, 3, 7], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], 7: [0, 4, 7, 10], sus: [0, 5, 7], add9: [0, 4, 7, 14] };
  if (!shape[m[2]]) throw new Error('bad chord ' + s);
  return { bass: low ? pitch(low) : root, pcs: shape[m[2]].map((i) => (root + i) % 12) };
}
const chords = (s: string) => s.split(/[\s|]+/).filter(Boolean).map(chord);
const near = (pc: number, centre: number) => { const m = centre - 6 + ((pc - (centre - 6)) % 12 + 12) % 12; return m; };
/** Held chords, one per bar, each voice moving to the closest chord tone so the harmony glides. */
function pad(cs: Chord[], bar: number, centre: number, vel = 0.7): Note[] {
  let prev: number[] | null = null; const out: Note[] = [];
  cs.forEach((c, i) => {
    const tones = c.pcs.slice(0, 4); let v = tones.map((p) => near(p, centre)).sort((a, b) => a - b);
    if (prev) { const was: number[] = prev; v = tones.map((p, k) => near(p, was[Math.min(k, was.length - 1)])).map((x) => (x > centre + 9 ? x - 12 : x < centre - 9 ? x + 12 : x)).sort((a, b) => a - b); }
    prev = v; for (const m of new Set(v)) out.push({ at: i * bar, len: bar, midi: m, vel });
  });
  return out;
}
/** Broken chords. Pattern digits index chord tones going up through octaves; '.' rests. */
function arp(cs: Chord[], bar: number, pattern: string, base: number, vel = 0.6, len = 2): Note[] {
  const p = pattern.replace(/\s/g, ''), unit = bar / p.length, out: Note[] = [];
  cs.forEach((c, i) => {
    const low = near(c.bass, base), up = c.pcs.map((x) => { let m = near(x, base + 6); while (m <= low) m += 12; return m; }).sort((a, b) => a - b), ladder = [low, ...up, ...up.map((x) => x + 12)];
    [...p].forEach((ch, k) => { if (ch !== '.') out.push({ at: i * bar + k * unit, len: len * unit, midi: ladder[Math.min(+ch, ladder.length - 1)], vel: vel * (k === 0 ? 1.15 : k % 2 ? 0.85 : 1) }); });
  });
  return out;
}
/** Bass line; pattern letters: r root, f fifth, o octave. */
function low(cs: Chord[], bar: number, pattern: string, centre: number, vel = 0.8, len = 1): Note[] {
  const p = pattern.replace(/\s/g, ''), unit = bar / p.length, out: Note[] = [];
  cs.forEach((c, i) => { const m = near(c.bass, centre); [...p].forEach((ch, k) => { if (ch !== '.') out.push({ at: i * bar + k * unit, len: len * unit, midi: ch === 'f' ? m + 7 : ch === 'o' ? m + 12 : m, vel: vel * (k === 0 ? 1.1 : 0.9) }); }); });
  return out;
}
/** Drum grid: X accent, x normal, o soft. midi 60 = normal tuning. Patterns cycle bar by bar. */
function hits(bars: number, bar: number, patterns: string[], tune = 60): Note[] {
  const out: Note[] = [];
  for (let b = 0; b < bars; b++) { const p = patterns[b % patterns.length].replace(/\s/g, ''), unit = bar / p.length; [...p].forEach((ch, k) => { if (ch !== '.') out.push({ at: b * bar + k * unit, len: unit, midi: tune, vel: ch === 'X' ? 1 : ch === 'x' ? 0.68 : 0.36 }); }); }
  return out;
}

// ---- Spire Rising: title. The leap of a fifth is the motif the whole score shares. D major, 4/4.
const TITLE_C = chords('D Bm G A | Bm F#m G Asus | G D Em7 A');
const TITLE_M = `D5/4 A5/3 G5/1 | F#5/4 D5/2 E5/2 | B4/4 G5/2 F#5/2 | E5/8 |
  D5/4 B5/3 A5/1 | A5/2 F#5/2 C#5/4 | D5/2 E5/2 B4/2 G4/2 | A4/6 r/2 | G5/4 B5/4 | A5/3 F#5/1 D5/4 | E5/2 F#5/2 G5/2 B5/2 | A5/4 C#5/4`;
// ---- Lanterns at Dusk: town and road of the first floor. G major, 6/8.
const TOWN_C = chords('G D/F# Em C | G Bm C D | Em Bm C G | Am C D D7');
const TOWN_M = `D5/2 B4/1 D5/2 G5/1 | F#5/3 D5/2 A4/1 | B4/2 E5/1 G5/2 F#5/1 | E5/3 r/1 C5/1 D5/1 | D5/2 B4/1 D5/2 G5/1 | B5/3 A5/2 F#5/1 | G5/2 E5/1 C5/2 E5/1 | D5/5 r/1 |
  G5/2 F#5/1 E5/2 B4/1 | D5/3 F#5/2 D5/1 | E5/2 D5/1 C5/2 G4/1 | B4/4 r/1 D5/1 | C5/2 E5/1 A5/2 G5/1 | G5/2 E5/1 C5/1 D5/1 E5/1 | F#5/3 E5/2 D5/1 | A4/2 B4/1 C5/1 D5/1 F#5/1`;
const TOWN_H = `B4/3 G4/3 | A4/3 F#4/3 | G4/3 B4/3 | C5/3 G4/3 | B4/3 D5/3 | F#5/3 D5/3 | E5/3 G4/3 | A4/3 F#4/3 | B4/3 G4/3 | B4/3 A4/3 | G4/3 E4/3 | D4/3 G4/3 | A4/3 C5/3 | E5/3 G4/3 | A4/3 A4/3 | F#4/3 A4/3`;
// ---- Water Remembers: lake. B minor leaning to D, 4/4, slow.
const LAKE_C = chords('Bm7 Gmaj7 D A | Bm7 Gmaj7 Em7 F#m | G A D Bm | Em7 G Asus A');
const LAKE_M = `F#5/4 E5/2 D5/2 | B4/6 D5/2 | A4/4 D5/2 E5/2 | C#5/6 r/2 | F#5/4 A5/2 F#5/2 | G5/3 F#5/1 D5/4 | E5/4 G5/2 B5/2 | A5/3 F#5/1 C#5/4 |
  B5/4 A5/2 G5/2 | E5/4 A5/2 C#6/2 | D6/3 A5/1 F#5/4 | F#5/2 E5/2 D5/2 B4/2 | G4/2 B4/2 E5/4 | D5/2 E5/2 B4/4 | D5/4 E5/2 A5/2 | C#5/6 r/2`;
// ---- Vigil in Blue Flame: the sanctum. D minor with a flat second, very slow.
const NAVE_C = chords('Dm Bb Eb A | Dm F Gm A');
const NAVE_M = `A4/6 Bb4/2 | F4/8 | G4/4 Bb4/4 | A4/6 C#5/2 | D5/6 E5/2 | C5/4 A4/4 | Bb4/4 G4/2 D5/2 | C#5/8`;
// ---- Lamps under Ice: the frozen harbour. A minor with a bright sixth, 6/8, as slow as breath.
const ICE_C = chords('Am F C G | Am Em F G | F C Dm Am | F G Am Am');
const ICE_M = `E5/3 A5/2 B5/1 | C6/3 A5/3 | G5/3 E5/2 D5/1 | D5/6 | E5/3 C5/2 D5/1 | E5/2 G5/1 B5/3 | A5/3 F5/2 E5/1 | D5/5 r/1 |
  A5/3 C6/2 A5/1 | G5/3 E5/3 | F5/2 E5/1 D5/2 A4/1 | C5/6 | A4/2 C5/1 F5/3 | G5/3 D5/2 B4/1 | A4/6 | A4/4 r/2`;
// ---- Two Fires: first guardian. E minor, driving sixteenths.
const B1_C = chords('Em Em C D | Em G Am B');
const B1_M = `E4/6 G4/2 B4/8 | A4/4 G4/4 F#4/4 D4/4 | E4/6 G4/2 C5/8 | D5/6 B4/2 A4/4 F#4/4 | E5/6 D5/2 B4/8 | D5/4 B4/4 G4/4 B4/4 | C5/6 B4/2 A4/4 E4/4 | B4/8 D#5/8`;
// ---- Undertow: lake guardian. F sharp minor, 12/8, swells like surf.
const B22_C = chords('F#m D Bm C# | F#m A E C#');
const B22_M = `C#5/3 A4/3 F#4/3 G#4/3 | A4/6 F#4/3 A4/3 | B4/3 D5/3 F#5/3 E5/3 | C#5/9 F5/3 | F#5/6 E5/3 C#5/3 | E5/3 C#5/3 A4/6 | G#4/3 B4/3 E5/6 | C#5/6 B4/3 G#4/3`;
// ---- Sixty Winters: the crystal giant. D minor, a slow 4/4 that walks like something very heavy.
const B41_C = chords('Dm Dm Bb A | Dm Gm Bb A');
const B41_M = `D5/6 A4/2 F4/8 | E4/4 F4/4 A4/4 D5/4 | F5/6 D5/2 Bb4/8 | A4/6 C#5/2 E5/8 | D5/4 F5/4 A5/8 | G5/6 D5/2 Bb4/4 G4/4 | F5/4 D5/4 Bb4/4 D5/4 | C#5/8 E5/8`;
// ---- The Mirror Learns: last guardian. C minor, accents 3+3+2+3+3+2, with choir.
const B75_C = chords('Cm Ab Fm G | Cm Db Ab G');
const B75_M = `C5/8 Eb5/8 | D5/4 C5/4 Ab4/8 | F4/4 Ab4/4 C5/4 F5/4 | D5/12 B4/4 | G5/8 F5/4 Eb5/4 | F5/8 Db5/8 | Eb5/4 C5/4 Ab4/4 C5/4 | B4/8 D5/8`;
// ---- One Floor Higher: victory. Title motif, opened up. D major.
const WIN_C = chords('D A/C# Bm G | D/F# G A D');
const WIN_M = `A4/1 D5/1 F#5/1 A5/3 F#5/2 | E5/3 C#5/1 E5/4 | F#5/2 D5/2 B4/2 F#5/2 | G5/3 F#5/1 E5/2 D5/2 | A5/4 F#5/2 D5/2 | B5/3 A5/1 G5/4 | E5/2 F#5/2 G5/2 C#5/2 | D5/8`;

export type ThemeId = 'title' | 'town' | 'lake' | 'harbour' | 'nave' | 'boss1' | 'boss22' | 'boss41' | 'boss75' | 'victory';
const eighth = (bpm: number) => 30 / bpm, sixteenth = (bpm: number) => 15 / bpm;
export const THEMES: Record<ThemeId, Theme> = {
  title: { unit: eighth(74), bar: 8, bars: 12, hall: 1, tracks: [
    { inst: 'strings', notes: pad(TITLE_C, 8, 60), gain: 0.95, wet: 0.5 },
    { inst: 'harp', notes: arp(TITLE_C, 8, '01234321', 50, 0.6, 3), gain: 0.85, pan: -0.3, wet: 0.4 },
    { inst: 'flute', notes: mel(TITLE_M, 0.8), gain: 0.95, pan: 0.12, wet: 0.5 },
    { inst: 'strings', notes: mel(TITLE_M, 0.8, -12), gain: 1.1, pan: 0.2, wet: 0.5, on: [0, 1] },
    { inst: 'bass', notes: low(TITLE_C, 8, 'r...f...', 38, 0.55, 3.6), gain: 0.75, wet: 0.1 },
    { inst: 'choir', notes: pad(TITLE_C, 8, 64, 0.5), gain: 0.55, wet: 0.8, on: [0, 1] },
    { inst: 'taiko', notes: hits(12, 8, ['X.......', '........', 'x.....o.', '........']), gain: 0.45, wet: 0.5, on: [0, 1] },
  ] },
  town: { unit: eighth(118) * 0.78, bar: 6, bars: 16, hall: 0, tracks: [
    { inst: 'lute', notes: arp(TOWN_C, 6, '012321', 48, 0.62, 2), gain: 0.95, pan: -0.28, wet: 0.2 },
    { inst: 'lute', notes: mel(TOWN_M, 0.95), gain: 0.95, pan: 0.22, wet: 0.28, on: [1, 0, 1] },
    { inst: 'flute', notes: mel(TOWN_M, 0.75), gain: 0.9, pan: 0.1, wet: 0.35, on: [0, 1, 0] },
    { inst: 'harp', notes: mel(TOWN_H, 0.6), gain: 0.75, pan: -0.45, wet: 0.35, on: [0, 1, 1] },
    { inst: 'strings', notes: pad(TOWN_C, 6, 59, 0.6), gain: 0.62, wet: 0.35 },
    { inst: 'bass', notes: low(TOWN_C, 6, 'r..f..', 40, 0.6, 2.6), gain: 0.72, wet: 0.06 },
    { inst: 'shaker', notes: hits(16, 6, ['x.ox.o']), gain: 0.55, pan: 0.4, wet: 0.1, on: [0, 1, 1] },
    { inst: 'mid', notes: hits(16, 6, ['X..o.o', 'x..o..']), gain: 0.8, wet: 0.15, from: 0.3 },
  ] },
  lake: { unit: eighth(68), bar: 8, bars: 16, hall: 1, tracks: [
    { inst: 'glass', notes: pad(LAKE_C, 8, 64, 0.75), gain: 1, wet: 0.6 },
    { inst: 'harp', notes: arp(LAKE_C, 8, '0123.432', 47, 0.62, 3), gain: 0.95, pan: -0.25, wet: 0.45 },
    { inst: 'flute', notes: mel(LAKE_M, 0.8), gain: 1.05, pan: 0.15, wet: 0.6, on: [1, 0] },
    { inst: 'bell', notes: mel(LAKE_M, 0.7), gain: 0.8, pan: 0.2, wet: 0.6, on: [0, 1] },
    { inst: 'strings', notes: pad(LAKE_C, 8, 57, 0.55), gain: 0.7, wet: 0.5, on: [0, 1] },
    { inst: 'bass', notes: low(LAKE_C, 8, 'r.......', 38, 0.5, 7), gain: 0.65, wet: 0.1 },
    { inst: 'mid', notes: hits(16, 8, ['x..o..o.', 'x..o....']), gain: 0.4, wet: 0.3, from: 0.3 },
  ] },
  harbour: { unit: eighth(74), bar: 6, bars: 16, hall: 1, tracks: [
    { inst: 'glass', notes: pad(ICE_C, 6, 67, 0.7), gain: 0.95, wet: 0.65 },
    { inst: 'harp', notes: arp(ICE_C, 6, '01.32.', 50, 0.6, 3), gain: 0.9, pan: -0.28, wet: 0.45 },
    { inst: 'bell', notes: mel(ICE_M, 0.7), gain: 0.85, pan: 0.2, wet: 0.65, on: [1, 0, 1] },
    { inst: 'flute', notes: mel(ICE_M, 0.75), gain: 0.95, pan: 0.1, wet: 0.55, on: [0, 1, 1] },
    { inst: 'strings', notes: pad(ICE_C, 6, 57, 0.6), gain: 0.75, wet: 0.5 },
    { inst: 'choir', notes: pad(ICE_C, 6, 64, 0.45), gain: 0.5, wet: 0.8, on: [0, 0, 1] },
    { inst: 'bass', notes: low(ICE_C, 6, 'r.....', 38, 0.55, 5.5), gain: 0.65, wet: 0.1 },
    { inst: 'mid', notes: hits(16, 6, ['x..o.o', 'x.....']), gain: 0.4, wet: 0.35, from: 0.3 },
  ] },
  nave: { unit: eighth(52), bar: 8, bars: 8, hall: 2, tracks: [
    { inst: 'choir', notes: pad(NAVE_C, 8, 57, 0.75), gain: 0.95, wet: 0.7 },
    { inst: 'choir', notes: low(NAVE_C, 8, 'r', 41, 0.7, 1), gain: 0.8, wet: 0.5 },
    { inst: 'bell', notes: mel(NAVE_M, 0.7), gain: 0.85, pan: 0.2, wet: 0.8 },
    { inst: 'bass', notes: low(NAVE_C, 8, 'r', 34, 0.55, 1), gain: 0.7, wet: 0.2 },
    { inst: 'strings', notes: mel(NAVE_M, 0.6, -12), gain: 0.95, pan: -0.25, wet: 0.7, on: [0, 1] },
    { inst: 'taiko', notes: hits(8, 8, ['x.......', '......o.'], 55), gain: 0.5, wet: 0.7, from: 0.3 },
  ] },
  boss1: { unit: sixteenth(146), bar: 16, bars: 8, hall: 0, tracks: [
    { inst: 'taiko', notes: hits(8, 16, ['X..x..x.X..x..x.', 'X..x..x.X.x.X.x.']), gain: 0.58, wet: 0.25 },
    { inst: 'spic', notes: arp(B1_C, 16, '0010020010030020', 52, 0.75, 1), gain: 1.35, pan: -0.25, wet: 0.2 },
    { inst: 'bass', notes: low(B1_C, 16, 'r..r..r.r..r..f.', 33, 0.8, 1.5), gain: 0.5, wet: 0.05 },
    { inst: 'brass', notes: mel(B1_M, 0.85), gain: 1.55, pan: 0.1, wet: 0.3, on: [1, 1, 0, 1] },
    { inst: 'strings', notes: pad(B1_C, 16, 64, 0.8), gain: 0.8, wet: 0.3, from: 0.25 },
    { inst: 'shime', notes: hits(8, 16, ['x.oxx.oxx.oxx.oo', 'x.oxx.oxx.xxXxXx']), gain: 1.15, pan: 0.35, wet: 0.15, from: 0.4 },
    { inst: 'mid', notes: hits(8, 16, ['....X.......X..x']), gain: 0.9, pan: -0.15, wet: 0.25, from: 0.4 },
    { inst: 'strings', notes: mel(B1_M, 0.9, 12), gain: 1.75, pan: 0.2, wet: 0.35, from: 0.6 },
    { inst: 'anvil', notes: hits(8, 16, ['X.......X...X...']), gain: 1.1, pan: 0.45, wet: 0.3, from: 0.75 },
  ] },
  boss22: { unit: eighth(98) * 2 / 3, bar: 12, bars: 8, hall: 1, tracks: [
    { inst: 'taiko', notes: hits(8, 12, ['X..x..X..x.x', 'X..x..X.xX.x']), gain: 0.58, wet: 0.35 },
    { inst: 'harp', notes: arp(B22_C, 12, '012343210123', 47, 0.75, 2), gain: 0.9, pan: -0.3, wet: 0.3 },
    { inst: 'bass', notes: low(B22_C, 12, 'r..r..r..f..', 35, 0.8, 2.4), gain: 0.5, wet: 0.08 },
    { inst: 'strings', notes: pad(B22_C, 12, 61, 0.75), gain: 0.85, wet: 0.4 },
    { inst: 'strings', notes: mel(B22_M, 0.95), gain: 1.75, pan: 0.15, wet: 0.4 },
    { inst: 'spic', notes: arp(B22_C, 12, '102102103102', 54, 0.7, 1), gain: 1.35, pan: 0.3, wet: 0.2, from: 0.4 },
    { inst: 'shime', notes: hits(8, 12, ['x.ox.ox.oxoo']), gain: 1.15, pan: 0.35, wet: 0.2, from: 0.4 },
    { inst: 'swell', notes: hits(8, 12, ['x', '.']), gain: 0.45, wet: 0.4, from: 0.25 },
    { inst: 'brass', notes: mel(B22_M, 0.85, -12), gain: 1.55, wet: 0.35, from: 0.65 },
  ] },
  boss41: { unit: sixteenth(104), bar: 16, bars: 8, hall: 1, tracks: [
    { inst: 'taiko', notes: hits(8, 16, ['X.......x.......', 'X.......x...X.x.'], 54), gain: 0.72, wet: 0.4 },
    { inst: 'bass', notes: low(B41_C, 16, 'r.......r.....f.', 34, 0.85, 4), gain: 0.55, wet: 0.08 },
    { inst: 'brass', notes: mel(B41_M, 0.9, -12), gain: 1.6, pan: -0.08, wet: 0.4 },
    { inst: 'strings', notes: pad(B41_C, 16, 62, 0.8), gain: 0.85, wet: 0.4 },
    { inst: 'glass', notes: arp(B41_C, 16, '3.2.1.2.3.1.2.1.', 66, 0.6, 2), gain: 0.9, pan: 0.3, wet: 0.5 },
    { inst: 'spic', notes: arp(B41_C, 16, '0010001000100121', 50, 0.75, 1), gain: 1.3, pan: -0.3, wet: 0.2, from: 0.35 },
    { inst: 'shime', notes: hits(8, 16, ['x...x.o.x...x.oo']), gain: 1.1, pan: 0.35, wet: 0.2, from: 0.45 },
    { inst: 'choir', notes: mel(B41_M, 0.9), gain: 1.3, pan: 0.12, wet: 0.55, from: 0.55 },
    { inst: 'anvil', notes: hits(8, 16, ['X...............', '........X.......'], 50), gain: 1.1, pan: 0.4, wet: 0.5, from: 0.7 },
  ] },
  boss75: { unit: sixteenth(132), bar: 16, bars: 8, hall: 2, tracks: [
    { inst: 'taiko', notes: hits(8, 16, ['X..X..X.X..X..X.', 'X..X..X.X..XX.XX'], 58), gain: 0.58, wet: 0.35 },
    { inst: 'pulse', notes: low(B75_C, 16, 'rrorrorfrrorrofo', 36, 0.8, 1), gain: 0.7, wet: 0.08 },
    { inst: 'choir', notes: pad(B75_C, 16, 60, 0.85), gain: 0.95, wet: 0.5 },
    { inst: 'choir', notes: mel(B75_M, 0.9), gain: 1.35, pan: 0.12, wet: 0.55 },
    { inst: 'spic', notes: arp(B75_C, 16, '1021021310210213', 55, 0.75, 1), gain: 1.35, pan: -0.3, wet: 0.2, from: 0.3 },
    { inst: 'shime', notes: hits(8, 16, ['x.ox.oxox.ox.oxx']), gain: 1.15, pan: 0.35, wet: 0.15, from: 0.45 },
    { inst: 'brass', notes: mel(B75_M, 0.9, -12), gain: 1.55, pan: -0.1, wet: 0.35, from: 0.6 },
    { inst: 'anvil', notes: hits(8, 16, ['X..X..X.........'], 53), gain: 1.1, pan: 0.4, wet: 0.45, from: 0.75 },
  ] },
  victory: { unit: eighth(96), bar: 8, bars: 8, hall: 1, tracks: [
    { inst: 'brass', notes: mel(WIN_M, 0.8), gain: 0.95, wet: 0.4, on: [1, 0] },
    { inst: 'flute', notes: mel(WIN_M, 0.7), gain: 0.95, pan: 0.15, wet: 0.5, on: [0, 1] },
    { inst: 'strings', notes: pad(WIN_C, 8, 62, 0.8), gain: 0.9, wet: 0.45 },
    { inst: 'harp', notes: arp(WIN_C, 8, '01234543', 50, 0.65, 3), gain: 0.85, pan: -0.3, wet: 0.35 },
    { inst: 'bass', notes: low(WIN_C, 8, 'r...f...', 38, 0.7, 3.5), gain: 0.75, wet: 0.08 },
    { inst: 'taiko', notes: hits(8, 8, ['X.....x.', 'x...x...']), gain: 0.6, wet: 0.4, on: [1, 0] },
    { inst: 'bell', notes: mel(WIN_M, 0.5, 12), gain: 0.5, pan: 0.3, wet: 0.6, on: [1, 0] },
  ] },
};
/** Melody lengths against bar counts; checked by a test, since a wrong count would slide out of phase with the harmony. */
export const MELODIES: Record<string, [string, ThemeId]> = { title: [TITLE_M, 'title'], town: [TOWN_M, 'town'], harmony: [TOWN_H, 'town'], lake: [LAKE_M, 'lake'], harbour: [ICE_M, 'harbour'], nave: [NAVE_M, 'nave'], boss1: [B1_M, 'boss1'], boss22: [B22_M, 'boss22'], boss41: [B41_M, 'boss41'], boss75: [B75_M, 'boss75'], victory: [WIN_M, 'victory'] };
