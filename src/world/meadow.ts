import { CAMPS, FLOOR_ORDER } from '../core/data';
import { yardD } from '../core/lodge';
import { Buffer, type Material, type MaterialDefines, MaterialPluginBase, type Scene, type StandardMaterial, type UniformBuffer, Vector3 } from '@babylonjs/core';
import { gfx } from '../render/gfx';
import type { Stage } from '../render/stage';
import { toon } from '../render/toon';
import { n3 } from './citadel';
import { clamp, hex, mix, mul, rng, smooth, type RGB } from './floor1-geo';
import { Kit, type Spot } from './forest-kit';
import { Grove } from './land-grove';
import { tread } from './tread';

/**
 * Grassland of all floors: every blade, stalk and petal is modelled, nothing is a picture. The plants follow the Blender study
 * model-lab/meadow/meadow.py, with up to four levels of detail each. One material draws them all: colour and sway sit in the vertices.
 * A floor says what grows where (at), or hands over places it has already chosen (old), and may bring its own wind, colours and light.
 */
const TAU = Math.PI * 2;
type P3 = [number, number, number];
const add = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const unit = (a: P3): P3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** Colour from root (0) to tip (1). */
type Ramp = [RGB, RGB, RGB];
const ramp = (r: Ramp, t: number): RGB => (t < 0.45 ? mix(r[0], r[1], t / 0.45) : mix(r[1], r[2], (t - 0.45) / 0.55));
const R3 = (a: string, b: string, c: string): Ramp => [hex(a), hex(b), hex(c)];
const GRASS = R3('#3f6424', '#7fae42', '#cfe07c'), GRASS2 = R3('#3a6128', '#68a044', '#b2d468'), TURF = R3('#567f34', '#74a548', '#b0d064'), STEMS = R3('#2f4c22', '#55803a', '#7fa450'), STRAW = R3('#6f6a34', '#b39a58', '#d6bb7a'), SEED = R3('#c49a55', '#d9b169', '#f0d592');
const VIOLET = R3('#6a45b8', '#8a5fd6', '#c3a2f2'), WHITES = R3('#e6e6da', '#f4f4ec', '#ffffff'), YELLOW = R3('#e8b21e', '#f6c829', '#ffe05a'), PINKS = R3('#b678c8', '#cf93dc', '#ecc0f0'), HEART = R3('#c98a14', '#e0a21c', '#f0b935');

class Plant {
  P: number[] = []; N: number[] = []; S: number[] = []; I: number[] = []; lods: { v0: number; v: number; i0: number; i: number }[] = [];
  constructor(public tall: number) {}
  v(p: P3, n: P3, c: RGB, hold = 0): number { const h = clamp(p[1] / this.tall); this.P.push(...p); this.N.push(...unit(n)); this.S.push(c[0], c[1], c[2], Math.max(0, h * h * 0.75 + h * 0.25 - hold)); return this.P.length / 3 - 1; }
  tri(...i: number[]) { this.I.push(...i); }
  /** Closes one level of detail. */
  lod(f: () => void) { const v0 = this.P.length / 3, i0 = this.I.length; f(); this.lods.push({ v0, v: this.P.length / 3 - v0, i0, i: this.I.length - i0 }); }
  /** A tapered strip that leans and curls over; a leaf is widest in the middle. Its light comes mostly from above, as over a whole field. */
  blade(root: P3, yaw: number, len: number, wide: number, lean: number, curl: number, col: Ramp, seg: number, leaf = false): P3 {
    const o: P3 = [Math.sin(yaw), 0, Math.cos(yaw)], s: P3 = [o[2], 0, -o[0]], b = this.P.length / 3; let p = root;
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, a = lean + curl * t, c = ramp(col, clamp(p[1] / this.tall)), w = (wide / 2) * (leaf ? Math.sin(Math.PI * (0.1 + 0.9 * t)) ** 0.8 : (1 - t) ** 0.65), n: P3 = [-o[0] * Math.cos(a) * 0.55, 0.85 + Math.sin(a) * 0.3, -o[2] * Math.cos(a) * 0.55];
      if (i === seg) { this.v(p, n, c); break; }
      this.v(add(p, s, -w), add(n, s, -0.35), c); this.v(add(p, s, w), add(n, s, 0.35), c); p = add(p, [o[0] * Math.sin(a), Math.cos(a), o[2] * Math.sin(a)], len / seg);
    }
    for (let i = 0; i < seg - 1; i++) this.tri(b + 2 * i, b + 2 * i + 1, b + 2 * i + 3, b + 2 * i, b + 2 * i + 3, b + 2 * i + 2); this.tri(b + 2 * seg - 2, b + 2 * seg - 1, b + 2 * seg); return p;
  }
  /** Three-sided stalk; gives back its top. */
  stem(root: P3, yaw: number, len: number, r: number, lean: number, col: Ramp, seg: number): P3 {
    const b = this.P.length / 3; let p = root; for (let i = 0; i <= seg; i++) { const t = i / seg, c = ramp(col, clamp(p[1] / this.tall)); for (let k = 0; k < 3; k++) { const a = (k * TAU) / 3, n: P3 = [Math.sin(a), 0.6, Math.cos(a)]; this.v([p[0] + Math.sin(a) * r * (1 - 0.4 * t), p[1], p[2] + Math.cos(a) * r * (1 - 0.4 * t)], n, c); } if (i < seg) p = add(p, unit([Math.sin(yaw) * lean * t, 1, Math.cos(yaw) * lean * t]), len / seg); }
    for (let i = 0; i < seg; i++) for (let k = 0; k < 3; k++) { const q = b + 3 * i, l = (k + 1) % 3; this.tri(q + k, q + l, q + 3 + l, q + k, q + 3 + l, q + 3 + k); } return p;
  }
  /** Petals round a head that looks along d. */
  petals(c: P3, d: P3, n: number, len: number, wide: number, rise: number, col: Ramp, from: number, inner = 0) {
    const x = unit(Math.abs(d[1]) > 0.99 ? [1, 0, 0] : [d[2], 0, -d[0]]), z: P3 = [x[1] * d[2] - x[2] * d[1], x[2] * d[0] - x[0] * d[2], x[0] * d[1] - x[1] * d[0]];
    for (let i = 0; i < n; i++) { const a = from + (i / n) * TAU, u: P3 = add([x[0] * Math.sin(a), x[1] * Math.sin(a), x[2] * Math.sin(a)], z, Math.cos(a)), s: P3 = add([x[0] * Math.cos(a), x[1] * Math.cos(a), x[2] * Math.cos(a)], z, -Math.sin(a)), nn: P3 = add([d[0], d[1] + 0.5, d[2]], u, 0.35), m = add(add(c, u, inner + len * 0.62 * Math.cos(rise)), d, len * 0.62 * Math.sin(rise)); const b = this.v(add(c, u, inner), nn, col[0]); this.v(add(m, s, wide / 2), nn, col[1]); this.v(add(add(c, u, inner + len * Math.cos(rise * 0.6)), d, len * Math.sin(rise)), nn, col[2]); this.v(add(m, s, -wide / 2), nn, col[1]); this.tri(b, b + 1, b + 2, b, b + 2, b + 3); }
  }
  /** A small many-sided cone or bud between two heights. */
  bud(c: P3, d: P3, r: number, len: number, sides: number, col: Ramp, at = 0.35) {
    const b = this.v(c, [0, 0.2, 0], col[0]); for (let k = 0; k < sides; k++) { const a = (k / sides) * TAU, n: P3 = [Math.sin(a), 0.5, Math.cos(a)]; this.v(add(add(c, d, len * at), [Math.sin(a), 0, Math.cos(a)], r), n, col[1]); } const t = this.v(add(c, d, len), [0, 1, 0], col[2]);
    for (let k = 0; k < sides; k++) { const q = b + 1 + k, w = b + 1 + ((k + 1) % sides); this.tri(b, q, w, q, t, w); }
  }
}

/** Pale plants of the night on floor 75. */
const NIGHT: Partial<Record<'grass' | 'grass2' | 'turf' | 'stem' | 'white' | 'pink', Ramp>> = { grass: R3('#0d1519', '#2f434d', '#5d7a88'), grass2: R3('#0d1519', '#273b44', '#4a6470'), turf: R3('#111b20', '#2a3d46', '#4a6470'), stem: R3('#0d1519', '#22343c', '#3a525c'), white: R3('#9fb8dc', '#c4d8f4', '#eef6ff'), pink: R3('#8f9fe0', '#b0bdf4', '#dfe6ff') };
const FINE = R3('#4d6a2c', '#93b04c', '#dce08a'), WIDE = R3('#2c5224', '#4f8a3a', '#8fc05a'), DRY = R3('#55602c', '#a3a04e', '#d8c878'), RUST = R3('#8f4d24', '#bd6c34', '#e0a05c'), CLOVER = R3('#4c8436', '#62a044', '#86c05c'), PLUME = R3('#d8c9a0', '#efe4c6', '#fffaf0');
const POPPY = R3('#8f1f18', '#dd3f28', '#ff6a4a');
/** What grows here. Every level uses the same random numbers, so blades keep their places when the detail changes. */
function plants(night: boolean): Record<string, Plant> {
  const own = night ? NIGHT : {}, STEM = own.stem ?? STEMS, WHITE = own.white ?? WHITES, PINK = own.pink ?? PINKS, out: Record<string, Plant> = {}, ring = (r: () => number, q: number): P3 => { const a = r() * TAU, d = q * Math.sqrt(r()); return [Math.sin(a) * d, -0.03, Math.cos(a) * d]; };
  const grass = (seed: number, tall: number, n: number, spread: number, curl: number, col: Ramp, wide: number) => {
    const p = new Plant(tall); for (const [step, w, seg] of [[1, 1, 3], [2, 1.6, 2], [6, 3.6, 1], [12, 6.2, 1]] as const) p.lod(() => { const r = rng(seed); for (let i = 0; i < n; i++) { const q = ring(r, spread), y = r() * TAU, l = tall * (0.55 + r() * 0.55), b = wide * (0.7 + r() * 0.6), e = 0.04 + r() * 0.3, c = (0.3 + r() * 0.75) * curl; if (i % step === 0) p.blade(q, y, l, b * w, e, seg === 1 ? c * 0.4 : c, col, seg); } }); return p;
  };
  out.grassA = grass(11, 0.66, 24, 0.43, 1.0, own.grass ?? GRASS, 0.034); out.grassB = grass(12, 0.56, 24, 0.43, 1.35, own.grass2 ?? GRASS2, 0.037); out.turf = grass(13, 0.25, 30, 0.47, 1.15, own.turf ?? TURF, 0.034);
  // Fine hair grass, broad arching sedge, grass with rusty heads, clover for the low places, and feathery plumes.
  out.grassFine = grass(14, 0.54, 34, 0.42, 1.5, own.grass2 ?? FINE, 0.019); out.grassWide = grass(15, 0.62, 12, 0.30, 1.75, own.grass ?? WIDE, 0.072);
  const rust = (out.grassRust = new Plant(0.86)); for (const l of [0, 1, 2, 3]) rust.lod(() => { const r = rng(16); for (let i = 0; i < 24; i++) { const q = ring(r, 0.36), y = r() * TAU, a = r(), e = r(); if (i % [1, 2, 3, 6][l]) continue; rust.blade(q, y, 0.34 + a * 0.24, 0.026 * [1, 1.6, 2.4, 4][l], 0.08 + e * 0.3, l > 1 ? 0.4 : 1.1, own.grass ?? DRY, l > 1 ? 1 : 2); } for (let i = 0; i < 9; i++) { const q = ring(r, 0.30), y = r() * TAU, h = 0.86 * (0.62 + r() * 0.2), e = 0.08 + r() * 0.3; if (i % [1, 1, 2, 3][l]) continue; const t = rust.blade(q, y, h, [0.007, 0.010, 0.018, 0.03][l], 0.03, e * 0.6, own.grass ?? DRY, l ? 1 : 2), d = unit([Math.sin(y) * e, 1, Math.cos(y) * e]); if (l) rust.bud(add(t, d, -0.03), d, [0, 0.020, 0.034, 0.055][l], 0.19, 3, own.grass ?? RUST, 0.4); else for (let k = 0; k < 10; k++) rust.blade(add(t, d, k * 0.015 - 0.03), y + k * 2.3, 0.045, 0.012, 0.42, -0.2, own.grass ?? RUST, 1); } });
  const clover = (out.turfClover = new Plant(0.16)); for (const l of [0, 1, 2]) clover.lod(() => { const r = rng(17); for (let i = 0; i < 30; i++) { const q = ring(r, 0.44), h = 0.07 + r() * 0.08, y = r() * TAU, z = 0.8 + r() * 0.5; if (i % [1, 2, 5][l]) continue; const c: P3 = [q[0], h, q[2]]; clover.petals(c, unit([Math.sin(y) * 0.3, 1, Math.cos(y) * 0.3]), l === 2 ? 2 : 3, 0.042 * z * [1, 1.35, 2.3][l], 0.046 * z * [1, 1.4, 2.6][l], 0.15, own.turf ?? CLOVER, y); if (!l) clover.blade(q, y, h, 0.006, 0, 0, STEM, 1); } });
  const plume = (out.plume = new Plant(1.12)); for (const l of [0, 1, 2]) plume.lod(() => { const r = rng(18); for (let i = 0; i < 5; i++) { const q = ring(r, 0.15), y = r() * TAU, h = 1.12 * (0.60 + r() * 0.2), e = 0.12 + r() * 0.3; if (l === 2 && i % 2) continue; const t = plume.blade(q, y, h, l === 2 ? 0.016 : 0.009, 0.03, e * 0.6, STEM, l ? 1 : 3), d = unit([Math.sin(y) * (e + 0.15), 1, Math.cos(y) * (e + 0.15)]); if (l) plume.bud(add(t, d, -0.02), d, l === 2 ? 0.045 : 0.032, 0.26, l === 2 ? 3 : 4, own.white ?? PLUME, 0.35); else for (let k = 0; k < 16; k++) plume.blade(add(t, d, k * 0.014 - 0.02), y + k * 2.4, 0.075 * (1 - k * 0.03), 0.010, 0.5, 0.25, own.white ?? PLUME, 1); if (!l) for (let k = 0; k < 3; k++) plume.blade(q, y + k * 2.1, 0.5, 0.016, 0.25, 1.0, STEM, 2); } });
  const wheat = (out.wheat = new Plant(0.90)); for (const l of [0, 1, 2]) wheat.lod(() => { const r = rng(21); for (let i = 0; i < 7; i++) { const q = ring(r, 0.16), y = r() * TAU, h = 0.90 * (0.72 + r() * 0.16), e = 0.15 + r() * 0.4; if (l === 2 && i % 2) continue; const t = l ? wheat.blade(q, y, h, l === 2 ? 0.02 : 0.010, 0.05, e * 0.5, STRAW, 2) : wheat.stem(q, y, h, 0.003, e, STRAW, 3), d = unit([Math.sin(y) * e, 1, Math.cos(y) * e]); if (l) { wheat.bud(add(t, d, -0.01), d, l === 2 ? 0.020 : 0.013, 0.14, 3, SEED, 0.4); continue; } for (let k = 0; k < 9; k++) { const c = add(t, d, k * 0.012), a = y + k * 2.2; wheat.blade(c, a, 0.030, 0.011, 0.36, -0.2, SEED, 2, true); if (k % 3 === 1) wheat.blade(c, a, 0.10, 0.0022, 0.2, 0.1, SEED, 1); } } });
  const lup = (out.lupine = new Plant(0.98)); for (const l of [0, 1, 2]) lup.lod(() => {
    const r = rng(31); for (let i = 0; i < 3; i++) {
      const q = ring(r, 0.13), y = r() * TAU, h = 0.98 * (i ? 0.66 + r() * 0.2 : 0.95), e = r() * 0.12, t = lup.stem(q, y, h, 0.006, e, STEM, l ? 1 : 4), d = unit(add(t, q, -1)), base = add(q, d, h * 0.42), L = h * 0.60;
      if (l === 2) lup.bud(base, d, 0.040, L, 3, VIOLET, 0.12); else for (let k = 0, m = l ? 6 : 12; k <= m; k++) { const u = k / m, c = add(base, d, L * u ** 0.92), s = (l ? 0.066 : 0.056) * (1 - 0.70 * u ** 1.3), n = l || u > 0.7 ? 3 : 5, tone = VIOLET.map((c) => mul(c, 0.82 + 0.28 * u)) as Ramp; lup.petals(c, d, n, s, s * (l ? 1.5 : 1.05), 0.35 + 0.8 * u, tone, k * 0.83); }
      if (l < 2) for (let k = 0; k < 3; k++) { const a = r() * TAU, z = (0.12 + r() * 0.24) * h, p = lup.blade(add(q, [0, z, 0]), a, 0.10, 0.005, 0.75, 0.3, STEM, 1); for (let m = 0; m < (l ? 2 : 5); m++) lup.blade(p, a + (m - (l ? 0.5 : 2)) * (l ? 1.3 : 0.7), 0.08, l ? 0.045 : 0.023, 1.15, 0.35, STEM, l ? 1 : 2, !l); }
    } });
  const bloom = (seed: number, tall: number, heads: number, petal: Ramp, kind: 'daisy' | 'dandelion' | 'aster' | 'poppy') => { const p = new Plant(tall); for (const l of [0, 1, 2]) p.lod(() => { const r = rng(seed); for (let i = 0; i < heads; i++) {
    const q = ring(r, 0.17), y = r() * TAU, h = tall * (0.66 + r() * 0.34), e = 0.05 + r() * 0.35, big = kind === 'daisy' ? 0.042 : kind === 'aster' ? 0.036 : kind === 'poppy' ? 0.05 : 0.034; if (l === 2 && i % 2) continue; const t = l ? p.blade(q, y, h, 0.008, 0.02, e * 0.4, STEM, 1) : p.stem(q, y, h, 0.0032, e, STEM, 2), d = unit([Math.sin(y) * e, 1, Math.cos(y) * e]);
    if (l) p.petals(t, d, l === 2 ? 3 : 4, big * (l === 2 ? 1.5 : 1.1), big * (l === 2 ? 2 : 1.3), 0.1, petal, y); else if (kind === 'dandelion') for (const [n, s, u] of [[9, 1, 0.15], [6, 0.7, 0.7]] as const) p.petals(add(t, d, u * 0.004), d, n, big * s, 0.015, u, petal, u * 9); else { p.petals(t, d, kind === 'aster' ? 11 : kind === 'poppy' ? 5 : 9, big, kind === 'aster' ? 0.010 : kind === 'poppy' ? 0.062 : 0.017, kind === 'poppy' ? 0.7 : 0.12, petal, y, 0.006); } if (!l && kind !== 'dandelion') p.bud(t, d, 0.011, 0.012, 4, HEART, 0.5);
    if (!l) for (let k = 0; k < 2; k++) p.blade(q, y + k * 2.6, tall * 0.5, 0.022, 0.7, 0.5, STEM, 2, true);
  } }); return p; };
  out.daisy = bloom(41, 0.64, 7, WHITE, 'daisy'); out.dandelion = bloom(42, 0.54, 7, YELLOW, 'dandelion'); out.aster = bloom(43, 0.66, 7, PINK, 'aster');
  if (!night) out.poppy = bloom(44, 0.92, 4, POPPY, 'poppy');
  // Corn for the fields: straight stalks close together, heavy ears.
  if (!night) { const corn = (out.corn = new Plant(1.02)); for (const l of [0, 1, 2, 3]) corn.lod(() => { const r = rng(51); for (let i = 0; i < 12; i++) { const q = ring(r, 0.34), y = r() * TAU, h = 0.84 * (0.86 + r() * 0.2), e = 0.05 + r() * 0.16; if ((l === 2 && i % 2) || (l === 3 && i % 3)) continue; const t = corn.blade(q, y, h, [0.012, 0.016, 0.03, 0.05][l], 0.02, e * 0.6, STRAW, l > 1 ? 1 : 2), d = unit([Math.sin(y) * (e + 0.25), 1, Math.cos(y) * (e + 0.25)]); if (l) corn.bud(add(t, d, -0.02), d, [0, 0.022, 0.036, 0.06][l], 0.20, 3, SEED, 0.4); else { for (let k = 0; k < 8; k++) corn.blade(add(t, d, k * 0.018), y + k * 2.2, 0.044, 0.017, 0.36, -0.2, SEED, 1); corn.blade(q, y + 2, h * 0.5, 0.014, 0.3, 1.1, STRAW, 2); } } }); }
  return out;
}

/** The wind of floor 1; other floors bring their own. gust gives 0..1 at a place p and a time t. */
export interface Wind { glsl: string; gust: string; dir: [x: number, z: number]; lean: number }
const DOWNS: Wind = { glsl: '', gust: '', dir: [0.82, 0.57], lean: 0.115 };

/** Moves a vertex: gusts, footsteps, distance. Needs o (root), p (place, changed), splat; leaves g (gust). For any vertex shader. */
export const grassMove = (W: Wind, out: string) => `
  { float w=splat.a,q=distance(o.xz,mdW.zw); vec2 wd=vec2(${W.dir[0].toFixed(3)},${W.dir[1].toFixed(3)}); float t=mdW.x,wa=dot(o.xz,wd),wb=dot(o.xz,vec2(-wd.y,wd.x));
    // The same gusts that move the trees: broad bands lean the grass downwind, and it flutters back.
    ${W.gust ? `float g=${W.gust};` : 'float g=.5+.5*sin(wa*.17-t*1.35+1.6*sin(wb*.06+t*.13)); g*=g*(.55+.45*sin(wa*.043-t*.31+wb*.03));'} float f=sin(t*2.5+g*2.4+o.x*1.3+o.z*1.1+${out}.x*.8),l=(.35+1.7*g+f*(.18+.3*g))*w*${W.lean.toFixed(3)};
    ${out}.xz+=wd*l+vec2(-wd.y,wd.x)*w*.022*sin(t*2.9+wa*2.1); ${out}.y-=l*l*1.1;
    // A flower (red + 2) bends as one piece, or its head would be torn apart; blades part one by one.
    float fl=step(1.5,splat.r); if(q<13.&&w>0.){ vec2 at=mix(${out}.xz,o.xz,fl); ${Array.from({ length: tread.n }, (_, i) => `mdPush(mdT${i},o,at,w,${out}.xyz);`).join(' ')} }
    // Far plants sink into the ground, so nothing pops up; and nothing stands right before the lens.
    ${out}.y=mix(o.y-.05,${out}.y,mdE.w*(1.-smoothstep(mdW.y*.72,mdW.y,q))*smoothstep(.55,1.5,distance(o.xz,mdE.xz)+max(mdE.y-o.y-1.6,0.))); vMd=vec4(splat.r-2.*fl,splat.gb,g*w); }`;
export const GRASS_LIB = `attribute vec4 splat; varying vec4 vMd;
void mdPush(vec4 t,vec3 o,vec2 at,float w,inout vec3 p){ vec2 d=at-t.xz; float l=length(d),k=t.w*(1.-smoothstep(.25,1.25,l/max(t.w,.01)*.55))*(1.-smoothstep(.5,1.1,abs(o.y-t.y))); if(k>0.){ float h=max(p.y-o.y,0.),m=min(k*w*.75,h*.92); p.xz+=d/max(l,.05)*m; p.y-=h-sqrt(max(h*h-m*m,0.)); } }`;
export const GRASS_UNIFORMS = ['mdW', 'mdE', ...Array.from({ length: tread.n }, (_, i) => 'mdT' + i)];

/** Wind, footsteps and colour. Runs before toon's own light. */
class MeadowPlugin extends MaterialPluginBase {
  constructor(m: Material, private far: number, private eye: Eye, private wind: Wind, private cam: () => { x: number; y: number; z: number }) { super(m, 'Meadow', 190, { MEADOW: false }); this._enable(true); }
  override prepareDefines(d: MaterialDefines) { (d as any).MEADOW = true; }
  override getClassName() { return 'MeadowPlugin'; }
  override getAttributes(a: string[]) { a.push('splat'); }
  override getUniforms() { return { ubo: GRASS_UNIFORMS.map((name) => ({ name, size: 4, type: 'vec4' })), vertex: GRASS_UNIFORMS.map((n) => `uniform vec4 ${n};`).join('\n') }; }
  override bindForSubMesh(u: UniformBuffer) { u.updateFloat4('mdW', this.eye.t, this.far, this.eye.x, this.eye.z); const a = tread.at, c = this.cam(); u.updateFloat4('mdE', c.x, c.y, c.z, this.eye.up); for (let i = 0; i < tread.n; i++) u.updateFloat4('mdT' + i, a[i * 4], a[i * 4 + 1], a[i * 4 + 2], a[i * 4 + 3]); }
  override getCustomCode(type: string): Record<string, string> | null {
    const W = this.wind ?? DOWNS; // the base class already asks for the names while it is being made
    if (type === 'vertex') return { CUSTOM_VERTEX_DEFINITIONS: GRASS_LIB + W.glsl, CUSTOM_VERTEX_UPDATE_WORLDPOS: '{ vec3 o=finalWorld[3].xyz;' + grassMove(W, 'worldPos') + ' }' };
    return type !== 'fragment' ? null : { CUSTOM_FRAGMENT_DEFINITIONS: 'varying vec4 vMd;', CUSTOM_FRAGMENT_BEFORE_LIGHTS: 'baseColor.rgb*=vMd.rgb*(1.+vMd.a*.22);' };
  }
}

/** The viewer: place, time, and how far the plants have grown out of the ground (0..1), for a meadow sown while one looks. */
export interface Eye { x: number; z: number; t: number; up: number }
/** What a place offers: height factor of the grass (0 = nothing grows), how lush, and whether flowers may stand. Corn stands for itself. */
export interface Plot { y: number; tall: number; flowers: number; tint: RGB; corn?: boolean }
type At = { x: number; y: number; z: number; s: number; ry: number; c?: RGB };
export interface MeadowOpts {
  stage: Stage; seed: number; wind?: Wind; night?: boolean;
  /** A place kept bare, with lower grass round it: the camp's ring of stones. */ camp?: { x: number; z: number };
  /** Squares that are searched, and what grows at a place in them. */
  box?: [x0: number, z0: number, x1: number, z1: number][]; at?(x: number, z: number): Plot | null;
  /** Clumps and flowers with places of their own; s = 1 is 0.62 m tall. */
  old?: { grass: At[]; bloom: At[]; /** Further clumps round each place, on average. */ more: number; /** How far round it, metres. */ round?: number };
  /** Light of its own instead of the common one. Gets the eye: x, z, time and drawing distance. */
  mat?(eye: Eye, far: number): Material;
  /** Sow a little every frame once update() runs, instead of at once. */ lazy?: boolean;
}

/** How far off the last modelled blades stand, metres. */
export const meadowFar = () => (gfx.quality === 'low' ? 36 : gfx.quality === 'ultra' ? 74 : 60);

const lerpTo = (d: number) => 0.4 + 0.6 * smooth(1.9, 3.4, d);
export function buildMeadow(o: MeadowOpts) {
  const { scene } = o.stage, q = gfx.quality, step = q === 'low' ? 0.72 : q === 'ultra' ? 0.42 : 0.53, far = meadowFar(), eye: Eye = { x: 0, z: 0, t: 0, up: o.lazy ? 0 : 1 }, r = rng(o.seed);
  const common = () => { const m: StandardMaterial = toon(scene as Scene, 'meadowgrass', '#ffffff', { rim: 0, rough: 0.72 }); m.backFaceCulling = false; m.twoSidedLighting = false; new MeadowPlugin(m, far, eye, o.wind ?? DOWNS, () => scene.activeCamera?.globalPosition ?? Vector3.ZeroReadOnly); return m; };
  const mat: Material = o.mat ? o.mat(eye, far) : common(), kit = new Kit(scene), e = scene.getEngine(), spots: Record<string, Spot[]> = {}, grove = new Grove(o.stage, kit);
  for (const [name, p] of Object.entries(plants(!!o.night))) {
    const n = p.P.length / 3, lo = new Vector3(1e9, 1e9, 1e9), hi = new Vector3(-1e9, -1e9, -1e9); for (let i = 0; i < n; i++) { lo.minimizeInPlaceFromFloats(p.P[i * 3], p.P[i * 3 + 1], p.P[i * 3 + 2]); hi.maximizeInPlaceFromFloats(p.P[i * 3], p.P[i * 3 + 1], p.P[i * 3 + 2]); }
    const B = (d: number[] | Float32Array, w: number) => new Buffer(e, new Float32Array(d), false, w); kit.models.set(name, { solid: false, pos: B(p.P, 3), nor: B(p.N, 3), uv: B(new Float32Array(n * 2), 2), splat: B(/grass|turf|corn/.test(name) ? p.S : p.S.map((v, i) => (i % 4 ? v : v + 2)), 4), idx: new Uint16Array(p.I), verts: n, lods: p.lods, lo, hi }); spots[name] = [];
  }
  const yard = o.camp && FLOOR_ORDER.find((f) => CAMPS[f].x === o.camp!.x && CAMPS[f].z === o.camp!.z);
  const put = (k: string, x: number, y: number, z: number, s: number, c: RGB, off = 0) => { const a = off ? r() * TAU : 0, d = o.camp ? Math.hypot(x - o.camp.x, z - o.camp.z) : 9; if (d < 3.4) { if (d < 1.9) return; s *= lerpTo(d); } if (yard) { const q = yardD(yard, x, z); if (q < 0) return; if (q < 1.6) s *= 0.45 + 0.55 * (q / 1.6); } spots[k].push({ x: x + Math.sin(a) * off, y, z: z + Math.cos(a) * off, s, ry: r() * TAU, c }); };
  /** Each sort of grass keeps to its own drifts, with common grass between them. shade: how much of a wood it is, which suits the sedge. */
  const sort = (x: number, z: number, dry: number, shade = 0): string => {
    const w = r(), wide = smooth(0.04, 0.34, n3(x * 0.07, 151, z * 0.07)) * 0.75 + shade * 0.25, fine = smooth(0.02, 0.34, n3(x * 0.055, 131, z * 0.055)) * 0.8, red = o.night ? 0 : smooth(0.10, 0.40, n3(x * 0.05, 171, z * 0.05)) * 0.6 * (1 - shade);
    return w < wide ? 'grassWide' : w < wide + fine ? 'grassFine' : r() < red ? 'grassRust' : r() < 0.55 + dry * 0.3 ? 'grassA' : 'grassB';
  };
  const mat4 = (x: number, z: number) => (r() < smooth(-0.02, 0.24, n3(x * 0.13, 191, z * 0.13)) * 0.75 ? 'turfClover' : 'turf'); // the low mat: clover in patches
  const grow = (gx: number, gz: number) => {
    const x = gx + (r() - 0.5) * step * 1.2, z = gz + (r() - 0.5) * step * 1.2, p = o.at!(x, z); if (!p || p.tall <= 0) return;
    if (p.corn) { const v = 0.84 + r() * 0.22, g = clamp(0.5 + n3(x * 0.16, 12, z * 0.16)); for (let k = q === 'low' ? 1 : 2; k--; ) put('corn', x, p.y, z, p.tall * (0.92 + r() * 0.18), [v * (1.06 - g * 0.04), v * (1.02 - g * 0.1), v * (0.98 - g * 0.24)], k * step * 0.45); if (r() < 0.10 * p.flowers) put('poppy', x, p.y, z, 0.8 + r() * 0.25, [1, 1, 1]); return; }
    // Drifts: long grass, straw and each flower keep to their own patches.
    const long = smooth(-0.15, 0.4, n3(x * 0.055, 71, z * 0.055)), dry = smooth(0.12, 0.5, n3(x * 0.045, 17, z * 0.045)), v = 0.86 + r() * 0.3, w = r(), c: RGB = [p.tint[0] * v * (0.92 + w * 0.2 + dry * 0.22), p.tint[1] * v, p.tint[2] * v * (0.86 + r() * 0.2)];
    // Thickets: in some patches two or three clumps share a place and stand taller.
    const thick = smooth(0.02, 0.26, n3(x * 0.06, 55, z * 0.06)) * smooth(0.6, 0.9, p.tall), plain: RGB = [v, v, v], fl = p.flowers;
    if (p.tall < 0.45) { put(mat4(x, z), x, p.y, z, (0.75 + r() * 0.5) * (0.7 + p.tall), c); if (q !== 'low' && r() < 0.7) put(mat4(x, z), x, p.y, z, (0.7 + r() * 0.5) * (0.7 + p.tall), c, step * 0.5); if (r() < 0.05 + 0.06 * fl) put(r() < 0.6 ? 'daisy' : 'dandelion', x, p.y, z, 0.38 + r() * 0.16, plain); return; }
    const s = p.tall * (0.72 + r() * 0.35) * (1 + long * 0.32 + thick * 0.22), u = r(), lu = smooth(0.10, 0.36, n3(x * 0.075, 81, z * 0.075)), da = smooth(0.0, 0.32, n3(x * 0.1, 91, z * 0.1)), as = smooth(0.1, 0.36, n3(x * 0.09, 97, z * 0.09));
    put(sort(x, z, dry), x, p.y, z, s, c); if (q !== 'low') for (const k of [1, 0.65]) if (r() < thick * k) put(sort(x, z, dry), x, p.y, z, s * (0.8 + r() * 0.3), mul(c, 0.94 + r() * 0.1), step * 0.45);
    const flower = (k: string, h: number) => put(k, x, p.y, z, p.tall * h, plain);
    if (u < 0.20 * lu * fl) flower('lupine', 0.78 + r() * 0.35); else if (u < 0.20 * lu * fl + (0.03 + 0.26 * da) * fl) flower(n3(x * 0.16, 37, z * 0.16) > -0.05 ? 'daisy' : 'dandelion', 0.95 + r() * 0.35); else if (u > 1 - 0.24 * as * fl) flower('aster', 0.9 + r() * 0.35); else if (u > 0.5 && u < 0.5 + 0.02 + 0.20 * dry) flower('wheat', 0.72 + r() * 0.3); else if (u > 0.4 && u < 0.4 + 0.09 * smooth(0.12, 0.4, n3(x * 0.06, 211, z * 0.06))) flower('plume', 0.75 + r() * 0.3);
  };
  const adopt = () => { for (const p of o.old!.grass) { const c = p.c ?? [1, 1, 1], low = p.s < 0.42 && !o.night, k = low ? mat4(p.x, p.z) : sort(p.x, p.z, 0, 0.6), s = low ? p.s * 2.3 : p.s * 0.98; put(k, p.x, p.y, p.z, s, c); for (let m = q === 'low' ? o.old!.more * 0.4 : o.old!.more; r() < m; m--) put(low ? mat4(p.x, p.z) : sort(p.x, p.z, 0, 0.6), p.x, p.y, p.z, s * (0.75 + r() * 0.35), o.night ? c : mul(c, 0.92 + r() * 0.12), (o.old!.round ?? 0.3) * (0.5 + r() * 0.6)); }
    for (const p of o.old!.bloom) { const n = n3(p.x * 0.14, 37, p.z * 0.14); put(o.night ? (n > 0.3 ? 'plume' : n > 0 ? 'daisy' : 'aster') : n > 0.15 ? 'daisy' : n > -0.2 ? 'aster' : 'dandelion', p.x, p.y, p.z, p.s * 0.8, p.c ?? [1, 1, 1]); } };
  /** Everything in small steps. */
  function* sow(): Generator<void> {
    if (o.old) { adopt(); yield; }
    for (const [x0, z0, x1, z1] of o.box ?? []) for (let z = z0; z < z1; z += step) { for (let x = x0; x < x1; x += step) grow(x, z); yield; }
    const at = q === 'low' ? [4, 12, 24, far] : q === 'ultra' ? [10, 26, 46, far] : [5, 15, 32, far]; for (const [n, l] of Object.entries(spots)) { yield* grove.sow(n, l, { mat, at: /grass|turf|corn/.test(n) ? at : [at[0] * 0.8, at[1], Math.min(48, far)], cell: 4, back: 4.5 }); yield; }
  }
  let job: Generator<void> | null = sow(); if (!o.lazy) { for (const _ of job); job = null; }
  return {
    grove, mat, get ready() { return !job; }, get count() { return Object.fromEntries(Object.entries(spots).map(([k, l]) => [k, l.length])); },
    update(dt: number, time: number, cam: { x: number; z: number }, yaw: number, reach = 1) {
      eye.x = cam.x; eye.z = cam.z; eye.t = time; if (job) { const t = performance.now(); do if (job.next().done) job = null; while (job && performance.now() - t < 3.5); if (job) return; }
      eye.up = Math.min(1, eye.up + dt * 0.7); grove.reach = reach; grove.update(dt, cam, yaw);
    },
    hide() { grove.hide(); }, dispose() { job = null; grove.dispose(); kit.dispose(); mat.dispose(); },
  };
}
export type Meadow = ReturnType<typeof buildMeadow>;
