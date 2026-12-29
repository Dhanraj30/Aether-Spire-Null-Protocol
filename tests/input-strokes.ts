import type { Pt } from '../src/input/recognizer';
/** Synthetic hands. Shapes are drawn with tremor, bow, rounded corners, lift-off hooks and uneven sampling. */
export function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export type R = () => number;
export const gauss = (r: R) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.283185 * r());
const D = Math.PI / 180;
export interface Hand { tremor: number; rot: number; size: [number, number]; hook: number }
export const NORMAL: Hand = { tremor: 0.014, rot: 9, size: [55, 380], hook: 0.25 };
export const SLOPPY: Hand = { tremor: 0.03, rot: 14, size: [40, 300], hook: 0.5 };

/** Dense unit path -> jittered, rotated, scaled, unevenly sampled stroke. */
export function draw(path: Pt[], r: R, h: Hand, rotate = true): Pt[] {
  const size = h.size[0] * (h.size[1] / h.size[0]) ** r(), a = rotate ? gauss(r) * h.rot * D : 0;
  const sx = size * (0.8 + r() * 0.4), sy = size * (0.8 + r() * 0.4), ox = 200 + r() * 800, oy = 150 + r() * 400;
  const n = 9 + Math.floor(r() * 50), skew = 0.7 + r() * 0.9, lens = [0];
  for (let i = 1; i < path.length; i++) lens.push(lens[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y));
  const ts = Array.from({ length: n }, (_, i) => Math.min(1, Math.max(0, (i + (i && i < n - 1 ? (r() - 0.5) * 0.9 : 0)) / (n - 1))) ** skew).sort((p, q) => p - q);
  // slow wander plus pixel noise: tremor is correlated, sensor noise is not
  const p1 = r() * 6.28, p2 = r() * 6.28, f = 1 + r() * 2.5;
  const out = ts.map((t) => {
    const want = t * lens[lens.length - 1]; let k = 1; while (k < lens.length - 1 && lens[k] < want) k++;
    const u = (want - lens[k - 1]) / (lens[k] - lens[k - 1] || 1);
    const w = h.tremor * 1.2;
    const x = (path[k - 1].x + (path[k].x - path[k - 1].x) * u + Math.sin(t * 6.28 * f + p1) * w) * sx + gauss(r) * (h.tremor * size * 0.6 + 0.5);
    const y = (path[k - 1].y + (path[k].y - path[k - 1].y) * u + Math.sin(t * 6.28 * f + p2) * w) * sy + gauss(r) * (h.tremor * size * 0.6 + 0.5);
    return { x: Math.round(ox + x * Math.cos(a) - y * Math.sin(a)), y: Math.round(oy + x * Math.sin(a) + y * Math.cos(a)) };
  });
  if (r() < h.hook) { const e = out[out.length - 1], g = r() * 6.28, l = size * (0.02 + r() * 0.05); out.push({ x: e.x + Math.cos(g) * l, y: e.y + Math.sin(g) * l }); }
  return out;
}
function corners(c: Pt[], round: number): Pt[] {
  const o: Pt[] = [];
  for (let i = 0; i < c.length - 1; i++) for (let k = 0; k <= 30; k++) o.push({ x: c[i].x + (c[i + 1].x - c[i].x) * k / 30, y: c[i].y + (c[i + 1].y - c[i].y) * k / 30 });
  for (let n = 0; n < round * 40; n++) for (let i = 1; i < o.length - 1; i++) { o[i].x = (o[i - 1].x + o[i].x + o[i + 1].x) / 3; o[i].y = (o[i - 1].y + o[i].y + o[i + 1].y) / 3; }
  return o;
}
export function bowed(a: Pt, b: Pt, bow: number): Pt[] {
  return Array.from({ length: 31 }, (_, i) => { const t = i / 30, s = Math.sin(Math.PI * t) * bow; return { x: a.x + (b.x - a.x) * t - (b.y - a.y) * s, y: a.y + (b.y - a.y) * t + (b.x - a.x) * s }; });
}
export const lineAt = (deg: number, r: R, bow = 0.09, ox = 0, oy = 0) => bowed({ x: ox - Math.cos(deg * D) / 2, y: oy - Math.sin(deg * D) / 2 }, { x: ox + Math.cos(deg * D) / 2, y: oy + Math.sin(deg * D) / 2 }, gauss(r) * bow * 0.6);
export const slash = (r: R) => lineAt([45, 135, 225, 315][Math.floor(r() * 4)] + (r() - 0.5) * 24, r);
export function zed(r: R): Pt[] {
  const j = () => gauss(r) * 0.05, w = 0.5, h = 0.35 + r() * 0.25;
  const c = [{ x: -w + j(), y: -h + j() }, { x: w + j(), y: -h + j() }, { x: -w + j(), y: h + j() }, { x: w + j(), y: h + j() }];
  if (r() < 0.12) c.reverse();
  return corners(c, r());
}
export function circle(r: R): Pt[] {
  const a0 = r() * 6.283, dir = r() < 0.5 ? 1 : -1, turn = 6.283 * (0.86 + r() * 0.34), e = 0.7 + r() * 0.3, drift = gauss(r) * 0.07, ph = r() * 6.28;
  return Array.from({ length: 80 }, (_, i) => { const t = i / 79, a = a0 + dir * turn * t, q = 0.5 * (1 + drift * t); return { x: Math.cos(a) * q * (ph > 3.14 ? e : 1), y: Math.sin(a) * q * (ph > 3.14 ? 1 : e) }; });
}
export const NEGATIVE: Record<string, (r: R) => Pt[]> = {
  horizontal: (r) => lineAt((r() < 0.5 ? 0 : 180) + (r() - 0.5) * 20, r),
  vertical: (r) => lineAt((r() < 0.5 ? 90 : 270) + (r() - 0.5) * 20, r),
  vee: (r) => corners([{ x: -0.5, y: -0.5 }, { x: 0, y: 0.5 }, { x: 0.5, y: -0.5 }], r()),
  ell: (r) => corners([{ x: -0.4, y: -0.5 }, { x: -0.4, y: 0.5 }, { x: 0.5, y: 0.5 }], r()),
  en: (r) => corners([{ x: -0.5, y: 0.5 }, { x: -0.5, y: -0.5 }, { x: 0.5, y: 0.5 }, { x: 0.5, y: -0.5 }], r()),
  mirroredZ: (r) => corners([{ x: 0.5, y: -0.5 }, { x: -0.5, y: -0.5 }, { x: 0.5, y: 0.5 }, { x: -0.5, y: 0.5 }], r() * 0.5),
  halfArc: (r) => { const a0 = r() * 6.28; return Array.from({ length: 40 }, (_, i) => ({ x: Math.cos(a0 + i / 39 * 3.3) / 2, y: Math.sin(a0 + i / 39 * 3.3) / 2 })); },
  zigzag: () => corners([0, 1, 2, 3, 4, 5].map((i) => ({ x: i / 5 - 0.5, y: i % 2 ? 0.35 : -0.35 })), 0.2),
  scribble: (r) => corners(Array.from({ length: 8 }, () => ({ x: r() - 0.5, y: r() - 0.5 })), 0.5),
};
/** Two strokes in the same pen space: draw() randomises placement, so jitter them together. */
export function crossPair(r: R, h: Hand): [Pt[], Pt[]] {
  const size = h.size[0] * (h.size[1] / h.size[0]) ** r(), rot = gauss(r) * h.rot;
  const one = (deg: number, ox: number, oy: number) => {
    const path = lineAt(deg + rot + gauss(r) * 5, r, 0.09, ox, oy), n = 8 + Math.floor(r() * 30), l = 0.75 + r() * 0.5;
    return Array.from({ length: n }, (_, i) => { const q = path[Math.round(i / (n - 1) * 30)]; return { x: Math.round(500 + (ox + (q.x - ox) * l) * size + gauss(r) * (h.tremor * size * 0.7 + 0.5)), y: Math.round(350 + (oy + (q.y - oy) * l) * size + gauss(r) * (h.tremor * size * 0.7 + 0.5)) }; });
  };
  const up1 = r() < 0.5 ? 180 : 0, up2 = r() < 0.5 ? 180 : 0, flip = r() < 0.5;
  const a = one((flip ? 135 : 45) + up1, 0, 0), b = one((flip ? 45 : 135) + up2, gauss(r) * 0.1, gauss(r) * 0.1);
  return [a, b];
}
