import { F } from './people-moves';

/**
 * Small things people do while they stand about. Each takes a few seconds, comes in and goes out softly, and is picked per person and
 * per stretch of time, so two people next to each other never move alike and nobody stands like a statue.
 * g: 0..1 how far into it, s: seconds since it began, hx: distance of a hanging hand from the middle. R / L: is that hand free?
 */
type Habit = (t: Float32Array, g: number, s: number, hx: number, R: boolean, L: boolean) => void;
/** Moves one hand towards a place in chest space; the way there bows forward, round the body. thumb: direction of the thumb. */
function hand(t: Float32Array, side: 1 | -1, g: number, x: number, y: number, z: number, thumb: readonly [number, number, number], el: number, curl: number) {
  const o = side > 0 ? F.RX : F.LX, bow = 4 * g * (1 - g); const to = (i: number, v: number) => { t[i] += (v - t[i]) * g; };
  to(o, side * x); to(o + 1, y); to(o + 2, z); t[o + 2] += 0.07 * bow; to(o + 3, thumb[0] * side); to(o + 4, thumb[1]); to(o + 5, thumb[2]); t[o + 5] += 0.25 * bow; to(o + 6, el); to(o + 7, curl);
}
const wave = (s: number, hz: number) => Math.sin(s * hz * Math.PI * 2);
const glove: Habit = (t, g, s, _hx, R, L) => {
  if (!R || !L) return; const w = wave(s, 0.9) * g; hand(t, -1, g, 0.03, -0.3, 0.3, [0.45, 0.85, 0], 0.18, 0.5); hand(t, 1, g, 0.055, -0.26 + 0.012 * wave(s, 0.9), 0.31, [-0.6, 0.6, 0.3], 0.3, 0.75);
  t[F.GPIT] += 0.26 * g; t[F.SPIT] += 0.03 * g; t[F.RZ] -= 0.018 * w; t[F.GYAW] -= 0.06 * g;
};
const shoulders: Habit = (t, g, s) => {
  // Up, back and down, one side a little after the other; the neck goes along.
  const a = Math.sin(s * 3.1) * g, b = Math.sin(s * 3.1 - 0.8) * g; t[F.RY] += 0.028 * a; t[F.LY] += 0.028 * b; t[F.RZ] -= 0.03 * b; t[F.LZ] -= 0.03 * a; t[F.SPIT] -= 0.05 * g + 0.03 * a; t[F.SROL] += 0.03 * b; t[F.GROL] += 0.16 * Math.sin(s * 1.55) * g; t[F.GPIT] += 0.06 * b;
};
const strap: Habit = (t, g, s, _hx, R, L) => {
  const side = R ? 1 : -1; if (!R && !L) return; const w = Math.max(0, wave(s, 0.45)) * g;
  hand(t, side, g, -0.07, -0.11, 0.2, [-0.5, 0.8, -0.1], 0.2, 0.85); t[side > 0 ? F.RY : F.LY] -= 0.03 * w; t[F.SYAW] += -0.08 * side * g; t[F.GPIT] += 0.14 * g; t[F.GYAW] -= 0.2 * side * g; t[F.SROL] += 0.035 * side * w;
};
const gazeFar: Habit = (t, g, s) => { const l = Math.sin(s * 0.9); t[F.GPIT] -= 0.17 * g; t[F.GYAW] += 0.4 * l * g; t[F.SYAW] += 0.1 * Math.sin(s * 0.9 - 0.4) * g; t[F.SPIT] -= 0.035 * g; t[F.HY] += 0.006 * g; };
const hip: Habit = (t, g, _s, hx, R, L) => {
  const side = L ? -1 : 1; if (!R && !L) return; hand(t, side, g, hx - 0.03, -0.36, 0.02, [0.6, 0.1, 0.6], 0.6, 0.55);
  t[F.HX] += 0.012 * side * g; t[F.HROL] += 0.03 * side * g; t[F.SROL] -= 0.045 * side * g; t[F.GYAW] += 0.12 * side * g;
};
const chin: Habit = (t, g, s, _hx, R, L) => {
  if (!R || !L) return; hand(t, -1, g, -0.03, -0.27, 0.22, [0.1, 1, 0], 0.08, 0.5); hand(t, 1, g, 0.05, 0.02 + 0.006 * wave(s, 0.5), 0.205, [-0.7, 0.45, -0.55], 0.02, 0.6);
  t[F.GPIT] += 0.1 * g; t[F.GROL] += 0.07 * g; t[F.GYAW] += 0.1 * Math.sin(s * 0.7) * g; t[F.SPIT] += 0.02 * g;
};
const crossed: Habit = (t, g, s, _hx, R, L) => {
  if (!R || !L) return; hand(t, 1, g, -0.02, -0.2, 0.19, [0.1, 1, 0.25], 0.2, 0.8); hand(t, -1, g, -0.01, -0.25, 0.225, [0.1, 1, 0.25], 0.2, 0.8);
  t[F.SPIT] -= 0.035 * g; t[F.GYAW] += 0.22 * Math.sin(s * 0.8) * g; t[F.HX] += 0.012 * g;
};
const scratch: Habit = (t, g, s, _hx, R, L) => {
  const side = R ? 1 : -1; if (!R && !L) return; const w = wave(s, 2.6) * smoothTop(g);
  hand(t, side, g, 0.15, 0.13 + 0.008 * w, 0.04 + 0.012 * w, [-0.35, -0.3, -0.9], 0.15, 0.55); t[F.GPIT] += 0.15 * g; t[F.GROL] += 0.12 * side * g; t[F.GYAW] -= 0.12 * side * g; t[F.SROL] -= 0.03 * side * g;
};
const brow: Habit = (t, g, s, _hx, R, L) => {
  const side = L ? -1 : 1; if (!R && !L) return; const k = Math.sin(Math.min(1, s / 2.2) * Math.PI);
  hand(t, side, g, 0.13 - 0.13 * k, 0.19, 0.215, [-0.2, 0.25, -0.95], 0.7, 0.45); t[F.GPIT] += 0.08 * g; t[F.GYAW] += 0.14 * side * g * (1 - 2 * k); t[F.SPIT] -= 0.03 * g;
};
const stretch: Habit = (t, g, s, _hx, R, L) => {
  // Hands into the small of the back, chest up, a long breath, and let go.
  const k = g * (0.7 + 0.3 * Math.sin(s * 1.6)); if (R) hand(t, 1, g, 0.13, -0.34, -0.13, [0.3, -0.5, 0.6], 0.6, 0.35); if (L) hand(t, -1, g, 0.13, -0.34, -0.13, [0.3, -0.5, 0.6], 0.6, 0.35);
  t[F.SPIT] -= 0.17 * k; t[F.HPIT] -= 0.03 * k; t[F.HZ] += 0.035 * k; t[F.GPIT] -= 0.1 * k; t[F.HY] += 0.006 * k;
};
const smoothTop = (g: number) => (g > 0.85 ? (g - 0.85) / 0.15 : 0);
/** [habit, seconds]. */
export const LEAD: [Habit, number][] = [[glove, 3.6], [shoulders, 3.4], [strap, 3], [gazeFar, 5], [hip, 5.5], [brow, 2.6], [gazeFar, 4]]; export const TOWN: [Habit, number][] = [[chin, 5], [crossed, 5.8], [scratch, 3], [brow, 2.6], [stretch, 3.8], [gazeFar, 5], [hip, 5.5], [shoulders, 3.4], [glove, 3.6]];
const BUSY: [Habit, number][] = [[shoulders, 3.2], [gazeFar, 4.6]];
const noise = (n: number) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); }, ease = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * t * (t * (6 * t - 15) + 10); };
/** What one free right hand can do. */
const ONE: [Habit, number][] = [[scratch, 3], [brow, 2.6], [gazeFar, 5], [hip, 5], [shoulders, 3.4], [gazeFar, 4]];
const SLOT = 6.3;
/** q: the person's own clock. amount: 1 = at ease. kind: whose habits. Returns how far a habit has the body, 0..1. */
export function habit(t: Float32Array, q: number, seed: number, amount: number, kind: 'lead' | 'town', hx: number, R: boolean, L: boolean): number {
  const slot = Math.floor(q / SLOT), dice = slot * 3.7 + seed * 17.3; if (noise(dice) < 0.15) return 0;
  const list = !R && !L ? BUSY : kind === 'town' ? (R && L ? TOWN : ONE) : R && L ? LEAD : BUSY; let i = Math.floor(noise(dice + 1) * list.length); if (i === Math.floor(noise(dice - 2.7) * list.length)) i = (i + 1) % list.length; // seldom the same twice running
  const [f, sec] = list[i], s = q - slot * SLOT - noise(dice + 2) * (SLOT - sec), g = ease(s / 0.75) * ease((sec - s) / 0.85) * amount;
  if (g <= 0) return 0; f(t, g, s, hx, R, L); return g;
}
