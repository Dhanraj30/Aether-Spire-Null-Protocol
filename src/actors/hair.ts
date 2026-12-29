import { Vector3 } from '@babylonjs/core';
import { B, DYN, type Chain } from './rig';
import { HEAD, headC } from './faces';
import { Geo, V, clamp01, mix, rgb, rng, shade, sstep, tint, type Atlas, type Paint, type Rect, type Weights } from './people-geo';

export type HairStyle = 'windswept' | 'tousled' | 'bob' | 'short' | 'bun' | 'braid' | 'long' | 'balding';
export interface HairLook { style: HairStyle; color: string; streak?: string; beard?: 'full' | 'short'; seed: number }
const D = Math.PI / 180;
const dir = (az: number, el: number) => V(Math.sin(az * D) * Math.cos(el * D), Math.sin(el * D), Math.cos(az * D) * Math.cos(el * D));
/** Distance from the skull centre to the scalp in direction (az, el), in metres. az 0 = face, 90 = right ear. */
const skull = (d: Vector3) => { const x = d.x / 0.372, y = d.y / 0.43, z = d.z / (d.z > 0 ? 0.375 : 0.442); return HEAD / Math.sqrt(x * x + y * y + z * z); };
const C = headC(0.58);

const strands = (base: string, seed: number): Paint => (c, w, h) => {
  const g = c.createLinearGradient(0, 0, 0, h), hi = shade(base, 0.42);
  g.addColorStop(0, shade(base, -0.28)); g.addColorStop(0.2, base); g.addColorStop(0.3, base); g.addColorStop(0.55, base); g.addColorStop(1, shade(base, -0.34)); c.fillStyle = g; c.fillRect(0, 0, w, h);
  const r = rng(seed + 5);
  for (let i = 0; i < 46; i++) { const x = r() * w, l = r() > 0.6; c.globalAlpha = 0.2; c.strokeStyle = l ? shade(base, 0.35) : shade(base, -0.5); c.lineWidth = 0.6 + r() * w * 0.016; c.beginPath(); c.moveTo(x, 0); c.lineTo(mix(x, w / 2, 0.25), h); c.stroke(); }
  // Soft highlight band, broken up strand by strand, that lines up from lock to lock.
  for (let i = 0; i < w; i += 2) { const y = h * (0.33 + (r() - 0.5) * 0.05), k = h * (0.07 + r() * 0.05), b = c.createLinearGradient(0, y - k, 0, y + k); b.addColorStop(0, hi + '00'); b.addColorStop(0.5, hi); b.addColorStop(1, hi + '00'); c.globalAlpha = 0.35 + r() * 0.4; c.fillStyle = b; c.fillRect(i, y - k, 2, k * 2); }
  c.globalAlpha = 1;
};

interface Lock { az: number; el: number; az1: number; el1: number; r0?: number; bulge?: number; r1?: number; w: number; th?: number; tip?: number; flick?: number; streak?: boolean; bone?: number }
export interface HairOut { chains: Chain[]; band?: Vector3 }

/** Springy hair pieces. Must be known before the skeleton exists, so they are declared separately from the mesh. */
export function hairChains(l: HairLook): Chain[] {
  const out: Chain[] = [], ch = (parent: number, pts: Vector3[], o: Vector3, stiff: number, gravity = 5) => out.push({ parent, pts, out: o, stiff, gravity });
  if (l.style === 'windswept') ch(B.head, [V(0, 1.625, -0.1), V(0.004, 1.575, -0.155), V(0.01, 1.505, -0.178), V(0.014, 1.43, -0.182)], V(1, 0, 0), 9);
  if (l.style === 'braid') ch(B.head, [V(0, 1.56, -0.1), V(0, 1.47, -0.125), V(0, 1.37, -0.14), V(0, 1.27, -0.14), V(0, 1.18, -0.13)], V(1, 0, 0), 5, 7);
  if (l.style === 'bob') for (const s of [1, -1]) ch(B.head, [V(0.074 * s, 1.64, 0.045), V(0.086 * s, 1.56, 0.05), V(0.075 * s, s > 0 ? 1.455 : 1.5, 0.062)], V(0, 0, 1), 26, 3);
  return out;
}

export function buildHair(g: Geo, a: Atlas, l: HairLook, q: number, firstChain = DYN) {
  const R = rng(l.seed + 11), main = a.add(128, 256, strands(l.color, l.seed)), streak = l.streak ? a.add(64, 256, strands(l.streak, l.seed + 2)) : main;
  const head = (): Weights => [[B.head, 1]];
  const uvEl = (_u: number, _v: number, p: Vector3): [number, number] => { const d = p.subtract(C).normalize(), el = Math.asin(clamp01(d.y * 0.5 + 0.5) * 2 - 1) / D; return [_u, clamp01((92 - el) / 185)]; };
  /** One lock: hugs the skull from root to edge, then leaves it with a flick. Lens-shaped, pointed. */
  const lock = (k: Lock) => {
    const nv = Math.max(5, Math.round(8 * q)), nu = 6, r0 = k.r0 ?? 1.03, r1 = k.r1 ?? 1.14, bl = k.bulge ?? 0.1, th = k.th ?? 0.34, tip = k.tip ?? 0;
    const path = (t: number) => {
      const e = t * t * 0.35 + t * 0.65, d = dir(mix(k.az, k.az1, e) + (k.flick ?? 0) * t * t * t, mix(k.el, k.el1, t)), s = skull(d) * (mix(r0, r1, t) + bl * Math.sin(Math.PI * Math.min(1, t * 1.15)));
      return C.add(d.scale(s)).add(V(0, -tip * t * t, 0));
    };
    g.surf(nu, nv, (u, v) => {
      const p = path(v), T = path(Math.min(1, v + 0.03)).subtract(path(Math.max(0, v - 0.03))).normalize(), out = p.subtract(C).normalize(), side = Vector3.Cross(T, out).normalize(), n = Vector3.Cross(side, T).normalize();
      const w = k.w * HEAD * Math.pow(Math.max(0, 1 - Math.pow(v, 1.9)), 0.95) * (0.25 + 0.75 * Math.sin(Math.min(1, v * 2.6) * Math.PI * 0.5)), an = u * Math.PI * 2, y = Math.sin(an);
      return p.add(side.scale(Math.cos(an) * w)).add(n.scale((y > 0 ? y : y * 0.45) * w * th));
    }, { rect: k.streak ? streak : main, w: head, closed: true, uv: uvEl, puff: { c: C, k: 0.55 }, ao: (u, v) => mix(0.78, 1, clamp01(Math.sin(u * Math.PI * 2) * 0.7 + 0.6)) * mix(0.9, 1, sstep(0, 0.25, v)) });
  };
  /** Hair shell under the locks, so no scalp shows between them. Reaches down to `low(az)` degrees of elevation. */
  const cap = (low: (az: number) => number, k = 1.05) => g.surf(Math.round(30 * q), Math.round(12 * q), (u, v) => {
    const az = u * 360, d = dir(az, mix(90, low(az > 180 ? az - 360 : az), v)); return C.add(d.scale(skull(d) * mix(k + 0.1, k, sstep(0, 0.6, v))));
  }, { rect: main, w: head, closed: true, uv: uvEl, puff: { c: C, k: 0.5 }, ao: (_u, v) => mix(1, 0.8, v) });
  const fan = (n: number, a0: number, a1: number, f: (t: number, i: number) => Partial<Lock> & { w: number }) => { for (let i = 0; i < n; i++) { const t = n === 1 ? 0.5 : i / (n - 1), az = mix(a0, a1, t) + (R() - 0.5) * 5; lock({ az, el: 62, az1: az, el1: -20, ...f(t, i) }); } };
  /** Tube of hair along a spring chain. */
  const tail = (ci: number, first: number, ch: Chain, rad: (t: number) => number, rect: Rect, braid = false, flat = 1) => {
    const n = ch.pts.length - 1, at = (t: number) => { const s = clamp01(t) * n, i = Math.min(n - 1, Math.floor(s)); return Vector3.Lerp(ch.pts[i], ch.pts[i + 1], s - i); }; void ci;
    g.surf(q > 0.8 ? 10 : 8, Math.round((braid ? 26 : 12) * q), (u, v) => {
      const p = at(v), T = at(Math.min(1, v + 0.04)).subtract(at(Math.max(0, v - 0.04))).normalize(), side = Vector3.Cross(T, ch.out).normalize(), fr = Vector3.Cross(side, T).normalize(), an = u * Math.PI * 2;
      const r = rad(v) * (braid ? 0.82 + 0.26 * Math.abs(Math.sin(v * Math.PI * 7 + (Math.cos(an) > 0 ? 0 : Math.PI / 2))) : 1); return p.add(side.scale(Math.sin(an) * r * flat)).add(fr.scale(Math.cos(an) * r));
    }, { rect, closed: true, uv: (u, v) => [u, mix(0.36, 1, v)], w: (p) => { let best = 0, bd = 1e9; for (let i = 0; i <= n * 8; i++) { const d = Vector3.DistanceSquared(p, at(i / (n * 8))); if (d < bd) { bd = d; best = i / 8; } } const i = Math.min(n - 1, Math.floor(best)), f = best - i; return f < 0.5 ? [[first + i, 0.5 + f], [i > 0 ? first + i - 1 : B.head, 0.5 - f]] : [[first + i, 1.5 - f], [first + Math.min(n - 1, i + 1), f - 0.5]]; } });
  };
  const chains = hairChains(l);

  if (l.style === 'windswept') {
    cap((z) => { const f = Math.abs(z); return f < 60 ? 38 : f < 100 ? mix(38, -8, (f - 60) / 40) : mix(-8, -34, (f - 100) / 80); });
    // Swept from a parting above the left brow. Every row varies in length and direction so no edge lines up.
    const j = (k: number) => (R() - 0.5) * 2 * k;
    fan(11, -50, 58, (t, i) => ({ el: 68 + j(5), az1: mix(-70, 80, t) + 8 + j(5), el1: mix(3, 10, Math.abs(t - 0.4) * 2) - [0, 9, -7, 4, 12][i % 5], w: 0.085 + R() * 0.035, bulge: 0.15 + R() * 0.06, r1: 1.1 + R() * 0.08, flick: 10 + R() * 12 }));
    fan(5, -30, 44, (t) => ({ el: 74, az1: mix(-44, 58, t) + j(8), el1: 14 + j(9), w: 0.06, bulge: 0.24, r1: 1.2 + R() * 0.08, flick: 16 }));
    for (const s of [1, -1]) fan(5, 62 * s, 104 * s, (t, i) => ({ el: 58, az1: (66 + t * 40) * s, el1: -18 - (i % 3) * 8 + j(4), w: 0.075, bulge: 0.13, r1: 1.08 + R() * 0.1, flick: -12 * s }));
    fan(13, 108, 252, (t, i) => ({ el: 44 + j(8), el1: -34 - (i % 3) * 6 + j(4), w: 0.09, bulge: 0.13, r1: 1.1 + R() * 0.12, flick: (t - 0.5) * -34 }));
    fan(12, 96, 264, (_t, i) => ({ el: 70 + j(8), el1: -8 - (i % 4) * 7 + j(5), w: 0.11, bulge: 0.16, r1: 1.13 + R() * 0.1, flick: 10 + j(10) }));
    fan(11, 30, 330, (_t, i) => ({ el: 84, el1: 30 - (i % 3) * 11 + j(5), w: 0.115, bulge: 0.17, r1: 1.16 + R() * 0.12, flick: 16 + j(12) }));
    fan(9, 0, 330, () => ({ el: 89, el1: 56 + j(9), w: 0.085, bulge: 0.13, r1: 1.27 + R() * 0.1, flick: 26 + j(10) }));
    tail(0, firstChain, chains[0], (t) => 0.021 * Math.pow(Math.max(0, 1 - Math.pow(t, 3)), 0.7) * (0.75 + 0.6 * Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.6)), main);
    const cord = a.add(24, 16, (c, w, h) => { c.fillStyle = '#e09a3c'; c.fillRect(0, 0, w, h); c.fillStyle = '#8a4f1e'; c.fillRect(0, h * 0.45, w, h * 0.12); });
    g.tube([{ p: V(0.001, 1.598, -0.128), x: 0.02, f: 0.02, b: 0.02 }, { p: V(0.003, 1.58, -0.15), x: 0.02, f: 0.02, b: 0.02 }], 10, 3, { rect: cord, w: () => [[firstChain, 1]] });
  } else if (l.style === 'tousled') {
    // Short, thick and unruly: many narrow pointed locks at different lengths, tips lifting off the outline.
    cap((z) => { const f = Math.abs(z); return f < 58 ? 38 : f < 96 ? mix(38, -8, (f - 58) / 38) : mix(-8, -36, (f - 96) / 84); }, 1.16);
    const j = (k: number) => (R() - 0.5) * 2 * k;
    fan(10, -56, 56, (t, i) => ({ el: 70 + j(4), az1: mix(-62, 62, t) + j(5), el1: [2, 13, -5, 8, 16][i % 5] + Math.abs(t - 0.5) * -14, w: 0.091 + R() * 0.03, bulge: 0.2 + R() * 0.05, r1: 1.12 + R() * 0.08, flick: (t - 0.45) * 26 + j(7) }));
    fan(7, -46, 50, (t) => ({ el: 80, az1: mix(-60, 62, t) + j(8), el1: 22 + j(8), w: 0.091, bulge: 0.25, r1: 1.3 + R() * 0.1, flick: (t - 0.5) * 34 }));
    for (const s of [1, -1]) { fan(6, 58 * s, 108 * s, (t, i) => ({ el: 60, az1: (62 + t * 44) * s, el1: -20 - (i % 3) * 8 + j(4), w: 0.091, bulge: 0.18, r1: 1.14 + R() * 0.12, flick: (i % 2 ? 14 : -12) * s })); fan(4, 70 * s, 120 * s, () => ({ el: 76, el1: 14 + j(10), w: 0.098, bulge: 0.2, r1: 1.38 + R() * 0.1, flick: 16 * s })); }
    fan(15, 106, 254, (t, i) => ({ el: 40 + j(8), el1: -38 - (i % 3) * 7 + j(4), w: 0.101, bulge: 0.15, r1: 1.12 + R() * 0.16, flick: (t - 0.5) * 44 }));
    fan(13, 96, 264, (t, i) => ({ el: 68 + j(8), el1: -10 - (i % 4) * 8 + j(5), w: 0.111, bulge: 0.19, r1: 1.24 + R() * 0.14, flick: (t - 0.5) * 50 + j(10) }));
    fan(12, 24, 336, (t, i) => ({ el: 82, el1: 28 - (i % 3) * 12 + j(6), w: 0.117, bulge: 0.2, r1: 1.33 + R() * 0.14, flick: (t - 0.5) * 40 + j(12) }));
    fan(9, 0, 320, () => ({ el: 88, el1: 54 + j(9), w: 0.091, bulge: 0.2, r1: 1.4 + R() * 0.1, flick: 22 + j(14) }));
    // Cowlick.
    for (const [x, z, h, k] of [[0.03, -0.012, 0.062, 1], [-0.022, -0.03, 0.045, 0.75]]) {
      const P = (t: number) => V(x * (0.2 + t * 1.3), 1.722 + h * Math.sin(t * 2.1), -0.012 + z * (0.4 + t));
      g.tube([0, 0.33, 0.66, 1].map((t) => { const w = 0.017 * k * (1 - t ** 1.6); return { p: P(t), x: w, f: w * 0.6, b: w * 0.6 }; }), 7, 8, { rect: main, w: head, uv: (u, v) => [u, 0.25 + v * 0.6] });
    }
  } else if (l.style === 'bob') {
    // Longer on the right, cropped shorter on the left; the streak falls from the parting.
    const low = (z: number) => mix(-46, -62, clamp01((Math.sin(z * D) + 1) / 2));
    cap((z) => { const f = Math.abs(z); return f < 46 ? 40 : f < 72 ? mix(40, -24, (f - 46) / 26) : mix(-24, -46, (f - 72) / 108); }, 1.09);
    fan(14, 78, 282, (t, i) => ({ el: 78, el1: low(mix(82, 278, t)) - [0, 5, -4, 3][i % 4], w: 0.165, bulge: 0.13, r1: 1.08 + (i % 3) * 0.03, th: 0.26, tip: 0.036 + 0.02 * Math.sin(mix(82, 278, t) * D), flick: (t - 0.5) * 24 }));
    fan(12, 88, 272, (t, i) => ({ el: 82, el1: low(mix(92, 268, t)) + 12 + [0, 9, 4][i % 3], w: 0.15, bulge: 0.18, r1: 1.12 + (i % 2) * 0.04, tip: 0.02, th: 0.3, flick: (R() - 0.5) * 24 }));
    fan(10, 24, 336, (_t, i) => ({ el: 87, el1: 20 - [0, 12, 5][i % 3], w: 0.14, bulge: 0.16, r1: 1.18 + (i % 2) * 0.05, th: 0.3, flick: (R() - 0.5) * 20 }));
    // Fringe, parted on the left.
    fan(10, -34, 58, (t, i) => ({ az: mix(-24, 40, t), el: 74, az1: mix(-40, 68, t) + (R() - 0.5) * 7, el1: mix(7, -6, t) - [0, 8, -4, 5][i % 4], w: 0.085, bulge: 0.17, r1: 1.1, flick: 8, streak: i === 0 }));
    lock({ az: -26, el: 72, az1: -58, el1: -2, w: 0.1, bulge: 0.17, r1: 1.1, flick: -8 }); lock({ az: -36, el: 70, az1: -76, el1: -14, w: 0.11, bulge: 0.16, r1: 1.08, flick: -6 }); lock({ az: -20, el: 76, az1: -32, el1: -4, w: 0.045, bulge: 0.21, r1: 1.16, streak: true });
    chains.forEach((ch, i) => tail(i, firstChain + i * 2, ch, (t) => 0.034 * Math.pow(Math.max(0, 1 - Math.pow(t, 1.8)), 0.9) * (0.5 + 0.5 * Math.sin(Math.min(1, t * 2.2) * Math.PI * 0.5)), i === 1 && l.streak ? streak : main, false, 0.42));
  } else {
    const long = l.style === 'long' || l.style === 'braid', bald = l.style === 'balding';
    cap((z) => { const f = Math.abs(z), top = bald ? 84 : 40; return f < 55 ? top : f < 95 ? mix(top, -12, (f - 55) / 40) : mix(-12, long ? -44 : -34, (f - 95) / 85); }, bald ? 1.02 : 1.05);
    if (!bald) {
      const sw = R() > 0.5 ? 1 : -1, len = R() * 10;
      fan(6, -48, 50, (t, i) => ({ el: 68, az1: mix(-64, 64, t) + 9 * sw, el1: 14 - len - (i % 2) * 7 + Math.abs(t - 0.5) * -14, w: 0.13, bulge: 0.13, r1: 1.1, flick: 10 * sw }));
      fan(6, 30, 330, (_t, i) => ({ el: 88, el1: 24 - (i % 2) * 12, w: 0.15, bulge: 0.16, r1: l.style === 'short' ? 1.22 : 1.12, flick: 12 * sw }));
    }
    const lowB = long ? -56 : -38;
    fan(9, 74, 286, (_t, i) => ({ el: bald ? 34 : 58, el1: lowB - (i % 2) * 6, w: 0.135, bulge: 0.13, r1: long ? 1.02 : 1.1 }));
    if (l.style === 'long') fan(7, 100, 260, (_t, i) => ({ el: 20, el1: -58, w: 0.17, bulge: 0.12, r1: 1.05, tip: 0.13 + (i % 2) * 0.03 }));
    if (l.style === 'bun') g.surf(12, 9, (u, v) => { const a0 = u * Math.PI * 2, b = v * Math.PI, r = 0.043 * (1 + 0.07 * Math.sin(a0 * 3 + b * 4)); return V(Math.sin(a0) * Math.sin(b) * r, 1.7 + Math.cos(b) * r * 0.9, -0.108 + Math.cos(a0) * Math.sin(b) * r); }, { rect: main, w: head, closed: true, uv: (u, v) => [u, mix(0.15, 0.6, v)] });
    if (l.style === 'braid') { tail(0, firstChain, chains[0], (t) => mix(0.028, 0.014, t) * (t > 0.97 ? 0.3 : 1), main, true); }
  }
  if (l.beard) {
    const full = l.beard === 'full', bc = a.add(64, 128, strands(tint(l.color, '#9a8f8a', full ? 0.25 : 0), l.seed + 7)); void rgb;
    // Beard locks grow from the jaw line, forwards and down.
    const row = (n: number, spread: number, y0: number, len: number, w: number, fw: number) => { for (let i = 0; i < n; i++) {
      const t = i / (n - 1) * 2 - 1, az = t * spread, sx = Math.sin(az * D), cz = Math.cos(az * D), root = V(sx * 0.076, CHIN(y0 + Math.abs(t) * 0.2), HEAD_ZZ + cz * 0.076 + 0.004), L = len * (1 - Math.abs(t) * 0.55) * (0.9 + R() * 0.2);
      const end = root.add(V(-sx * 0.026, -L, fw * cz)), midp = Vector3.Lerp(root, end, 0.5).add(V(sx * 0.012, 0, cz * 0.016)), pt = (v: number) => root.scale((1 - v) * (1 - v)).add(midp.scale(2 * v * (1 - v))).add(end.scale(v * v));
      g.surf(6, 5, (u, v) => { const p = pt(v), a0 = u * Math.PI * 2, ww = w * Math.pow(Math.max(0, 1 - v * v * v), 0.8) * (0.7 + 0.5 * Math.sin(v * Math.PI * 0.6)); return p.add(V(cz, 0, -sx).scale(Math.cos(a0) * ww)).add(V(sx, 0.1, cz).scale(Math.sin(a0) * ww * 0.5)); }, { rect: bc, w: head, closed: true, puff: { c: headC(0.3), k: 0.4 } });
    } };
    if (full) { row(9, 84, 0.12, 0.1, 0.021, 0.012); row(7, 62, 0.07, 0.105, 0.02, 0.018); } else row(9, 80, 0.12, 0.035, 0.019, 0.002);
    for (const s of [1, -1]) g.surf(6, 6, (u, v) => { const a0 = u * Math.PI * 2, r = 0.0105 * Math.pow(1 - v * v * 0.97, 0.6); return V(s * (0.004 + v * 0.046) + 0, CHIN(0.215) - v * v * 0.026 + Math.sin(a0) * r, HEAD_ZZ + 0.092 - v * v * 0.03 + Math.cos(a0) * r); }, { rect: bc, w: head, closed: true });
  }
}
const CHIN = (y: number) => headC(y).y, HEAD_ZZ = headC(0).z;
