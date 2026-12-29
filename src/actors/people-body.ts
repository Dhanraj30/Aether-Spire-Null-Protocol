import { Vector3 } from '@babylonjs/core';
import { B, DYN, FORE, SHOULDER_Y, UPPER, armDir, palmDir, type Chain, type Frame } from './rig';
import { Atlas, Geo, Router, V, clamp01, cloth, flat, leather, metal, mix, shade, spline, sstep, tint, type Paint, type Rect, type Ring, type SurfOpts, type Weights } from './people-geo';
import { buildHead, type FaceLook } from './faces';
import { buildHair, hairChains, type HairLook } from './hair';

export interface Look { frame: Frame; fem: boolean; bulk: number; belly: number; face: FaceLook; hair: HairLook; atlas: number; k: number; q: number; faceSize: number }
export interface Parts { cloth: Geo; leather: Geo; metal: Geo; hair: Geo; face: Geo; glow: Geo; chains: Chain[]; atlas: Atlas; blades: { bone: number; base: Vector3; tip: Vector3; color: string; dual: boolean }[] }

export const D = Math.PI / 180;
type P3 = (x: number, y: number, z: number) => Vector3;
export interface Column { top: Vector3; out: Vector3; len: number; flare: number }
/** Knows the body surface, so garments are cut as offsets from it. */
export class Tailor {
  readonly g: Parts; readonly to: Router; private nBones = DYN; private groups = 0;
  readonly torsoR: (y: number) => Ring; readonly legR: (y: number) => Ring; readonly armR: (t: number) => Ring;
  constructor(readonly l: Look) {
    const a = new Atlas(l.atlas, l.k), geo = () => new Geo(l.atlas);
    this.g = { cloth: geo(), leather: geo(), metal: geo(), hair: geo(), face: new Geo(l.faceSize), glow: geo(), chains: [], atlas: a, blades: [] };
    this.to = new Router(this.g);
    const f = l.fem ? 1 : 0, b = l.bulk, w = l.frame.sh / 0.165, bl = l.belly;
    const table = (rows: number[][]) => {
      const s = spline(rows.map(([y, x, fr, bk, n]) => ({ p: V(0, y, 0), x, f: fr, b: bk, n: n ?? 2.1 })));
      return (y: number) => { let i = 0; while (i < rows.length - 2 && y > rows[i + 1][0]) i++; return s((i + clamp01((y - rows[i][0]) / (rows[i + 1][0] - rows[i][0]))) / (rows.length - 1)); };
    };
    this.torsoR = table([[0.82, 0.15 + f * 0.006, 0.09, 0.1, 2.25], [0.94, (0.15 + f * 0.012) * (1 + bl * 0.2), 0.092 + bl * 0.05, 0.112, 2.25], [1.06, mix(0.121, 0.103, f) * b * (1 + bl * 0.4), 0.084 * b + bl * 0.1, 0.082 * b, 2.2],
      [1.18, mix(0.137, 0.12, f) * w * b, 0.098 * b + bl * 0.075 + f * 0.006, 0.09 * b, 2.2], [1.28, mix(0.162, 0.14, f) * w, 0.108 * b + f * 0.02 + bl * 0.02, 0.102 * b, 2.35], [1.36, 0.158 * w, 0.09 * b, 0.098 * b, 2.3], [1.405, 0.148 * w, 0.072 * b, 0.088 * b, 2.1], [1.437, 0.112 * w, 0.06 * b, 0.076 * b, 2], [1.475, 0.066 * b, 0.054, 0.062, 2]]);
    const lk = mix(1, 1.04, f) * mix(1, b, 0.5), ak = mix(1, 0.84, f) * mix(1, b, 0.85);
    this.legR = table([[0.06, 0.033, 0.034, 0.036], [0.1, 0.035, 0.036, 0.042], [0.2, 0.041, 0.043, 0.05], [0.33, 0.053, 0.05, 0.066], [0.42, 0.053, 0.055, 0.058], [0.475, 0.055, 0.062, 0.05], [0.56, 0.064, 0.069, 0.06], [0.7, 0.078, 0.082, 0.078], [0.82, 0.088, 0.09, 0.094], [0.92, 0.088, 0.09, 0.1]].map(([y, ...r]) => [y, ...r.map((x) => x * lk)]));
    this.armR = table([[-0.05, 0.034], [0, 0.047], [0.05, 0.049], [0.14, 0.044], [0.22, 0.039], [0.268, 0.037], [0.33, 0.042], [0.42, 0.035], [0.5, 0.027], [0.54, 0.026]].map(([t, r]) => [t, r * ak, r * ak * 1.06, r * ak * 1.02]));
  }
  n(x: number) { return Math.max(4, Math.round(x * this.l.q)); }
  rect(w: number, h: number, p: Paint) { return this.g.atlas.add(w, h, p); }

  // ------------------------------------------------------------ skin weights
  wTorso = (p: Vector3): Weights => {
    const s = sstep(0.98, 1.12, p.y), c = sstep(1.12, 1.26, p.y), ax = Math.abs(p.x), R = p.x > 0, sh = this.l.frame.sh;
    const cl = c * sstep(0.05, 0.13, ax) * sstep(1.3, 1.4, p.y) * 0.7, ar = c * sstep(sh - 0.035, sh + 0.05, ax) * sstep(1.26, 1.36, p.y) * 0.3;
    const th = (1 - s) * sstep(0.95, 0.8, p.y) * 0.8, side = sstep(-0.05, 0.05, p.x);
    if (th > 0.01) return [[B.hips, 1 - s - th], [B.spine, s], [B.thighR, th * side], [B.thighL, th * (1 - side)]];
    return [[B.hips, 1 - s], [B.spine, s * (1 - c)], [B.chest, Math.max(0, s * c - cl - ar)], [R ? B.clavR : B.clavL, cl], [R ? B.armR : B.armL, ar]];
  };
  wLeg = (s: number) => (p: Vector3): Weights => {
    const o = s > 0 ? 0 : 4, h = sstep(0.8, 0.96, p.y) * 0.8, k = sstep(0.55, 0.4, p.y), f = sstep(0.125, 0.065, p.y), t = f * sstep(0.085, 0.135, p.z);
    return [[B.hips, h], [B.thighR + o, (1 - h) * (1 - k)], [B.shinR + o, k * (1 - f)], [B.footR + o, f - t], [B.toeR + o, t]];
  };
  along(s: number, p: Vector3) { return Vector3.Dot(p.subtract(V(this.l.frame.sh * s, SHOULDER_Y, 0)), armDir(s)); }
  wArm = (s: number) => (p: Vector3): Weights => {
    const o = s > 0 ? 0 : 7, t = this.along(s, p), c = sstep(0.06, -0.06, t), e = sstep(UPPER - 0.06, UPPER + 0.06, t), w = sstep(UPPER + FORE * 0.25, UPPER + FORE * 0.8, t), h = sstep(UPPER + FORE - 0.015, UPPER + FORE + 0.02, t);
    return [[B.clavR + o, c], [B.armR + o, (1 - c) * (1 - e)], [B.foreR + o, e * (1 - w)], [B.twR + o, w * (1 - h)], [B.handR + o, h]];
  };

  // ------------------------------------------------------------ body surfaces
  /** Point on the torso: angle a (0 front, + right), height y, offset d. */
  T(a: number, y: number, d = 0) { const r = this.torsoR(y), e = 2 / r.n!, s = Math.sin(a), c = Math.cos(a), p = (x: number) => Math.sign(x) * Math.abs(x) ** e; return V(p(s) * (r.x + d), y, p(c) * (mix(r.b, r.f, sstep(-0.35, 0.35, c)) + d)); }
  Lg(s: number, a: number, y: number, d = 0) { const r = this.legR(y), c = Math.cos(a); return V(this.l.frame.hw * s + Math.sin(a) * (r.x + d), y, c * (mix(r.b, r.f, sstep(-0.5, 0.5, c)) + d) - 0.006 * sstep(0.55, 0.4, y)); }
  armP(s: number, t: number) { return V(this.l.frame.sh * s, SHOULDER_Y, 0).add(armDir(s).scale(t)); }
  ring(s: number, t: number, d: number): Ring { const r = this.armR(t); return { p: this.armP(s, t), x: r.x + d, f: r.f + d, b: r.b + d }; }

  // ------------------------------------------------------------ garments
  /** Shell round the torso from y1 down to y0; with `open` it leaves a gap of that half-angle in front. */
  torso(r: Rect, y0: number, y1: number, d: (a: number, v: number) => number, o: { nu?: number; nv?: number; open?: (v: number) => number; back?: Rect; edge?: Rect } = {}) {
    const nu = this.n(o.nu ?? 34), nv = this.n(o.nv ?? 18), op = o.open ?? (() => 0), ang = (u: number, v: number) => mix(op(v), Math.PI * 2 - op(v), u);
    const ao = (_u: number, _v: number, p: Vector3) => mix(0.84, 1, sstep(1.0, 1.12, p.y));
    this.to.surf(nu, nv, (u, v) => { const a = ang(u, v); return this.T(a, mix(y1, y0, v), d(a, v)); }, { rect: r, w: this.wTorso, closed: !o.open, ao });
    if (o.back) this.to.surf(nu, this.n(9), (u, v) => { const a = ang(u, v); return this.T(a, mix(y1, y0, v), d(a, v) - 0.007); }, { rect: o.back, w: this.wTorso, flip: true });
    if (o.edge) for (const s of [0, 1]) this.to.surf(5, nv, (u, v) => { const a = ang(s, v), t = V(Math.cos(a), 0, -Math.sin(a)).scale(s ? -1 : 1), n = V(Math.sin(a), 0, Math.cos(a)), q = u * Math.PI; return this.T(a, mix(y1, y0, v), d(a, v)).add(t.scale(Math.cos(q) * 0.011)).add(n.scale(Math.sin(q) * 0.008 - 0.002)); }, { rect: o.edge, w: this.wTorso, uv: (u, v) => [v, u] });
  }
  belt(r: Rect, y: (a: number) => number, hh: number, d: number, th = 0.007) {
    this.to.surf(this.n(40), 7, (u, v) => { const a = u * Math.PI * 2, c = v * Math.PI; return this.T(a, y(a) + Math.cos(c) * hh, d + Math.sqrt(Math.sin(c)) * th); }, { rect: r, w: this.wTorso, closed: true });
  }
  /** Strap over a shoulder, as [degrees, height] points on the torso. */
  strap(r: Rect, path: [number, number][], hw: number, d: number) {
    const sp = spline(path.map(([a, y]) => ({ p: this.T(a * D, y, d), x: 0, f: 0, b: 0 })));
    this.to.surf(6, this.n(34), (u, v) => {
      const p = sp(v).p, T = sp(Math.min(1, v + 0.02)).p.subtract(sp(Math.max(0, v - 0.02)).p).normalize(), out = V(p.x, Math.max(0, p.y - 1.36) * 2.6, p.z).normalize(), sd = Vector3.Cross(T, out).normalize(), n = Vector3.Cross(sd, T).normalize(), a = u * 2 - 1;
      return p.add(sd.scale(a * hw)).add((Vector3.Dot(n, out) < 0 ? n.scale(-1) : n).scale(0.008 * Math.sqrt(1 - Math.abs(a) ** 3) - 0.003));
    }, { rect: r, w: this.wTorso, uv: (u, v) => [v, u], out: 'axis', puff: { c: V(0, 1.2, 0), k: 0.7 } });
  }
  pants(r: Rect, y0 = 0.3, loose = 0.006) {
    this.to.surf(this.n(28), this.n(11), (u, v) => { const y = mix(1.05, 0.82, v), k = sstep(0.72, 1, v), p = this.T(u * Math.PI * 2, y, loose * 0.5); return V(p.x * (1 - k * 0.24), y, p.z * (1 - k * 0.6)); }, { rect: r, w: this.wTorso, closed: true });
    for (const s of [1, -1]) this.to.surf(this.n(22), this.n(26), (u, v) => {
      const y = mix(0.94, y0, v), a = u * Math.PI * 2, wr = Math.sin(y * 78 + Math.sin(a) * 2.4) * 0.0024 * (this.l.fem ? 0.3 : 1) * (sstep(0.17, 0.05, Math.abs(y - 0.5)) + 0.25), p = this.Lg(s, a, y, mix(-0.006, loose + wr, sstep(0.4, 0.46, y))); p.x -= s * sstep(0.78, 0.94, y) * 0.01; return p;
    }, { rect: r, w: this.wLeg(s), closed: true, ao: (_u, _v, p) => mix(1, 0.76, sstep(0.72, 0.9, p.y)) });
  }
  boots(r: Rect, sole: Rect, top: number, o: { cuff?: Rect; strap?: Rect; buckle?: Rect; plate?: Rect } = {}) {
    for (const s of [1, -1]) {
      const w = this.wLeg(s), hx = this.l.frame.hw * s, lo = 0.007, wide = this.l.fem ? 0.9 : 1;
      this.to.surf(this.n(22), this.n(18), (u, v) => { const y = mix(top, 0.045, v), a = u * Math.PI * 2; return this.Lg(s, a, y, lo + Math.sin(y * 110 + Math.sin(a + s) * 1.6) * 0.002 * sstep(0.24, 0.12, y) + 0.004 * sstep(0.12, 0.05, y)); }, { rect: r, w, closed: true, uv: (u, v) => [u, v * 0.75] });
      const K = (z: number, y: number, rx: number, up: number, dn: number): Ring => ({ p: V(hx + s * sstep(0.02, 0.15, z) * 0.006, y, z), x: rx * wide, f: up, b: dn, n: 2.4 });
      this.to.tube([K(-0.066, 0.045, 0.026, 0.02, 0.03), K(-0.045, 0.05, 0.037, 0.045, 0.036), K(0, 0.05, 0.039, 0.05, 0.036), K(0.05, 0.045, 0.041, 0.036, 0.031), K(0.1, 0.038, 0.046, 0.025, 0.024), K(0.15, 0.033, 0.042, 0.021, 0.019), K(0.19, 0.03, 0.026, 0.013, 0.016)], this.n(18), this.n(20), { rect: r, w, front: V(0, 1, 0), cap: 0.14, cap0: 0.1, uv: (u, v) => [u, 0.7 + v * 0.3] });
      this.to.surf(this.n(24), 3, (u, v) => { const a = u * Math.PI * 2, ca = Math.cos(a), z = 0.062 + ca * 0.134, k = v > 0.9 ? 0.2 : 1; return V(hx + Math.sin(a) * 0.0425 * wide * (0.86 + 0.2 * sstep(-0.02, 0.13, z)) * k + s * sstep(0.02, 0.15, z) * 0.006, v < 0.5 ? 0.022 - v * 0.02 : 0, 0.062 + ca * 0.134 * k); }, { rect: sole, w, closed: true });
      if (o.cuff) this.to.surf(this.n(24), 9, (u, v) => { const a = u * Math.PI * 2, c = v * Math.PI * 1.25 - 0.25; return this.Lg(s, a, top + Math.cos(a) * 0.012 + 0.012 + Math.cos(c) * 0.034, lo + 0.004 + Math.sqrt(Math.max(0, Math.sin(c))) * 0.013); }, { rect: o.cuff, w, closed: true });
      if (o.strap) for (const y of [top - 0.09, 0.118]) {
        this.to.surf(this.n(22), 5, (u, v) => { const c = v * Math.PI, a = u * Math.PI * 2; return this.Lg(s, a, y + Math.cos(c) * 0.012 + Math.cos(a) * 0.006, lo + 0.003 + Math.sqrt(Math.sin(c)) * 0.007); }, { rect: o.strap, w, closed: true });
        if (o.buckle) this.buckle(o.buckle, this.Lg(s, s * 1.1, y, lo + 0.01), V(Math.sin(s * 1.1), 0, Math.cos(s * 1.1)), 0.015, 0.016, w);
      }
      if (o.plate) this.to.surf(this.n(16), this.n(18), (u, v) => { const a = (u - 0.5) * 2.7, y = mix(top + 0.055, 0.1, v), pk = Math.exp(-(((y - top - 0.02) / 0.035) ** 2)), e = sstep(0, 0.14, Math.min(u, 1 - u)) * sstep(0, 0.1, Math.min(v, 1 - v)); return this.Lg(s, a, y - Math.abs(a) * 0.022 * (v < 0.5 ? 1 : -1), lo + 0.002 + 0.012 * e + pk * 0.013 * Math.cos(a)); }, { rect: o.plate, w });
    }
  }
  buckle(r: Rect, c: Vector3, n: Vector3, hw: number, hh: number, w: SurfOpts['w']) {
    const sd = Vector3.Cross(V(0, 1, 0), n).normalize(), up = Vector3.Cross(n, sd).normalize(), pts: [number, number][] = [];
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, e = (x: number) => Math.sign(x) * Math.abs(x) ** 0.5; pts.push([e(Math.cos(a)) * hw, e(Math.sin(a)) * hh]); }
    this.to.plate(pts, 0.005, (x, y, z) => c.add(sd.scale(x)).add(up.scale(y)).add(n.scale(z)), { rect: r, w }, 0.003);
  }
  sleeve(r: Rect, s: number, t1: number, loose: number, o: { cuff?: Rect; cuffLen?: number; puff?: number; from?: number } = {}) {
    const t0 = o.from ?? -0.052;
    this.to.tube(Array.from({ length: 12 }, (_, i) => { const v = i / 11; return this.ring(s, mix(t0, t1, v), loose * mix(0.7, 1.15, v) + (o.puff ?? 0) * Math.sin(Math.min(1, v * 2.2) * Math.PI)); }), this.n(22), this.n(30), { rect: r, w: this.wArm(s), cap0: 0.14, disp: (a, v) => Math.sin(v * 40 + s + Math.sin(a) * 1.5) * 0.02 * sstep(0.25, 0.5, v) });
    if (o.cuff) { const L = o.cuffLen ?? 0.075; this.to.tube([[-L, 0.002], [-L + 0.005, 0.012], [-L * 0.5, 0.014], [0.003, 0.018], [0.008, 0.012], [-0.012, -0.002]].map(([t, d]) => this.ring(s, t1 + t, loose + d)), this.n(22), 14, { rect: o.cuff, w: this.wArm(s) }); }
  }
  armBand(r: Rect, s: number, t0: number, t1: number, d: number, flare = 0) {
    this.to.tube([this.ring(s, t0, d - 0.006), this.ring(s, t0 + 0.004, d + flare), this.ring(s, mix(t0, t1, 0.5), d + flare * 0.3), this.ring(s, t1 - 0.004, d), this.ring(s, t1, d - 0.006)], this.n(20), this.n(14), { rect: r, w: this.wArm(s) });
  }
  hands(r: Rect, tips: Rect) {
    for (const s of [1, -1]) {
      const o = s > 0 ? 0 : 7, d = armDir(s), n = palmDir(s), w0 = this.armP(s, UPPER + FORE), k = (this.l.fem ? 0.88 : 1) * mix(1, this.l.bulk, 0.5);
      const P: P3 = (x, y, z) => w0.add(d.scale(x * k)).add(n.scale(y * k)).add(V(0, 0, z * k));
      const K = (x: number, th: number, wd: number, y = 0): Ring => ({ p: P(x, y, 0), x: th * k, f: wd * k, b: wd * k, n: 2.5 });
      this.to.tube([K(-0.03, 0.023, 0.026), K(0, 0.0215, 0.028), K(0.03, 0.02, 0.037), K(0.065, 0.0185, 0.042), K(0.094, 0.0145, 0.041, 0.002)], this.n(16), this.n(11), { rect: r, w: this.wArm(s), cap: 0.14 });
      for (let i = 0; i < 4; i++) {
        const z = 0.0305 - i * 0.0203, L = [0.071, 0.079, 0.074, 0.06][i], x0 = 0.08 - Math.abs(i - 1.2) * 0.002, rr = 0.0108 - (i === 3 ? 0.0012 : 0);
        const F = (x: number, m: number): Ring => ({ p: P(x0 + x, 0.002, z * mix(1, 0.94, x / 0.08)), x: rr * m * k, f: rr * m * k, b: rr * m * k });
        this.to.tube([F(0, 1), F(L * 0.35, 1), F(L * 0.7, 0.93), F(L, 0.72)], this.n(8), this.n(12), { rect: tips, cap: 0.2, w: (p) => { const x = Vector3.Dot(p.subtract(w0), d) / k, a = sstep(0.076, 0.1, x), b = sstep(0.11, 0.134, x); return [[B.handR + o, 1 - a], [B.finAR + o, a * (1 - b)], [B.finBR + o, a * b]]; } });
      }
      const Th = (x: number, y: number, z: number, q: number): Ring => ({ p: P(x, y, z), x: q * k, f: q * k, b: q * k });
      this.to.tube([Th(0.012, 0.004, 0.024, 0.015), Th(0.035, 0.014, 0.041, 0.0145), Th(0.058, 0.03, 0.046, 0.012), Th(0.078, 0.044, 0.04, 0.0085)], this.n(9), this.n(10), { rect: tips, cap: 0.25, cap0: 0.1, w: () => [[B.handR + o, 1]] });
    }
  }
  /** Overlapping domed lames over a shoulder. */
  pauldron(r: Rect, s: number, lames: number, size: number) {
    const o = s > 0 ? 0 : 7, d = armDir(s), up = V(Math.cos(0.74) * s, Math.sin(0.74), 0), c = this.armP(s, 0.0), z = V(0, 0, 1);
    for (let i = 0; i < lames; i++) {
      const R0 = size * (1 - i * 0.07), t0 = i * 0.036;
      // Each lame wraps the outer half of the arm; the first closes into a dome over the joint.
      this.to.surf(this.n(22), this.n(10), (u, v) => {
        const a = (u - 0.5) * Math.PI * 1.12, dome = i === 0 ? Math.sin(Math.min(1, v * 1.25) * Math.PI * 0.5) : 1, lip = 0.004 * sstep(0.82, 1, v), t = i === 0 ? mix(-0.072, 0.044, 1 - Math.cos(v * Math.PI * 0.5)) : mix(t0 - 0.012, t0 + 0.044, v), q = R0 * dome + lip;
        return c.add(d.scale(t + Math.cos(a) * 0.012 * v)).add(up.scale(Math.cos(a) * q)).add(z.scale(Math.sin(a) * q * 1.04));
      }, { rect: r, w: (p) => { const k = sstep(-0.05, 0.09, this.along(s, p)) * 0.8; return [[B.clavR + o, 1 - k], [B.armR + o, k]]; } });
    }
  }
  /** Cloth hanging from a line of columns, one spring chain per column. */
  drape(o: { parent: number; cols: Column[]; segs: number; closed?: boolean; stiff: number; legs?: boolean; outer: Rect; inner: Rect; rim: Rect; nu: number; nv: number; thick?: number; top?: SurfOpts['w']; scallop?: (u: number) => number; pleat?: number; gravity?: number }) {
    const first = this.nBones, n = o.segs, nc = o.cols.length, group = this.groups++, th = o.thick ?? 0.007, spans = o.closed ? nc : nc - 1;
    const at = (c: Column, t: number) => c.top.add(V(0, -c.len * t, 0)).add(c.out.scale(c.len * (c.flare * t + 0.05 * Math.sin(t * Math.PI))));
    for (const c of o.cols) this.g.chains.push({ parent: o.parent, pts: Array.from({ length: n + 1 }, (_, i) => at(c, i / n)), out: c.out, stiff: o.stiff, legs: o.legs, group, gravity: o.gravity });
    this.nBones += n * nc;
    const wi = (i: number) => (o.closed ? (i + nc) % nc : Math.min(nc - 1, Math.max(0, i)));
    const pt = (u: number, v: number, off: number) => {
      const s = u * spans, i = Math.min(spans - 1, Math.floor(s)), q = s - i, t = v * (o.scallop ? o.scallop(u) : 1), P = [i - 1, i, i + 1, i + 2].map((k) => at(o.cols[wi(k)], t));
      if (!o.closed) { if (i === 0) P[0] = P[1].scale(2).subtract(P[2]); if (i === spans - 1) P[3] = P[2].scale(2).subtract(P[1]); }
      const q2 = q * q, q3 = q2 * q, p = P[0].scale(0.5 * (-q + 2 * q2 - q3)).add(P[1].scale(0.5 * (2 - 5 * q2 + 3 * q3))).add(P[2].scale(0.5 * (q + 4 * q2 - 3 * q3))).add(P[3].scale(0.5 * (-q2 + q3)));
      return p.add(Vector3.Lerp(o.cols[wi(i)].out, o.cols[wi(i + 1)].out, q).normalize().scale(off + (o.pleat ?? 0) * Math.sin(s * Math.PI * 2 + 0.6) * v));
    };
    const w = (p: Vector3, u: number, v: number): Weights => {
      const s = u * spans, i = Math.min(spans - 1, Math.floor(s)), q = s - i, r: Weights = [], t = v * n - 0.5, j = Math.max(0, Math.min(n - 1, Math.floor(t))), f = t < 0 ? 0 : clamp01(t - j), top = o.top ? 1 - sstep(0, 0.16, v) : 0;
      if (top > 0.01) for (const [b, x] of o.top!(p, u, v)) r.push([b, x * top]);
      for (const [c, x] of [[wi(i), 1 - q], [wi(i + 1), q]]) { r.push([first + c * n + j, x * (1 - f) * (1 - top)]); if (j + 1 < n) r.push([first + c * n + j + 1, x * f * (1 - top)]); }
      return r;
    };
    const nu = this.n(o.nu), nv = this.n(o.nv);
    this.to.surf(nu, nv, (u, v) => pt(u, v, th), { rect: o.outer, w, out: 'axis', closed: o.closed, ao: (_u, v) => mix(0.84, 1, sstep(0, 0.2, v)) });
    this.to.surf(nu, Math.max(4, nv >> 1), (u, v) => pt(u, v, 0), { rect: o.inner, w, out: 'axis', closed: o.closed, flip: true, ao: (_u, v) => mix(0.6, 0.95, v) });
    this.to.surf(nu, 2, (u, v) => pt(u, 1, mix(th, 0, v)).add(V(0, v === 0.5 ? -th * 0.5 : 0, 0)), { rect: o.rim, out: V(0, -1, 0), w: (p, u) => w(p, u, 1), closed: o.closed });
    if (!o.closed) for (const e of [0, 1]) this.to.surf(2, nv, (u, v) => { const p = pt(e, v, mix(th, 0, u)); return u === 0.5 ? p.add(p.subtract(pt(e ? 0.97 : 0.03, v, th * 0.5)).normalize().scale(th * 0.5)) : p; }, { rect: o.rim, w: (p, _u, v) => w(p, e, v), uv: (u, v) => [v, u] });
  }
  /** Skirt column at `deg` round the waist. */
  col(deg: number, y: number, d: number, len: number, flare: number): Column { const a = deg * D; return { top: this.T(a, y, d), out: V(Math.sin(a), 0, Math.cos(a)), len, flare }; }
  /** Soft rounded box, for pouches and satchels. */
  pouch(r: Rect, c: Vector3, n: Vector3, w: number, h: number, dp: number) {
    const sd = V(n.z, 0, -n.x), e = (x: number) => Math.sign(x) * Math.abs(x) ** 0.55;
    this.to.surf(this.n(16), this.n(11), (u, v) => { const q = u * Math.PI * 2, k = Math.sin(clamp01(v) * Math.PI) ** 0.35; return c.add(sd.scale(e(Math.sin(q)) * w * k)).add(n.scale(e(Math.cos(q)) * dp * k)).add(V(0, h * Math.cos(v * Math.PI) * (1 + 0.15 * Math.sin(v * Math.PI)), 0)); }, { rect: r, w: this.wTorso, closed: true });
  }
  /** Loose cloth ring round the neck. */
  neckRoll(r: Rect, y: number, rad: number, fat: number, h: number, tilt: number, ph: number, neck: number) {
    this.to.surf(this.n(34), this.n(12), (u, v) => { const a = u * Math.PI * 2, c = v * Math.PI * 2, q = rad * (1 + 0.04 * Math.sin(a * 3 + ph)) + Math.cos(c) * fat * (1 + 0.12 * Math.sin(a * 7 + c * 2 + ph)); return V(Math.sin(a) * q * 1.12, y + Math.cos(a) * tilt + Math.sin(a * 2 + ph) * 0.006 + Math.sin(c) * h, -0.008 + Math.cos(a) * q); }, { rect: r, closed: true, w: () => [[B.chest, 1 - neck], [B.neck, neck]] });
  }
  finish() {
    const k = this.l.q > 0.8 ? 1 : 0.55; buildHead(this.g.face, this.l.face, this.l.q > 0.8 ? 1.1 : 0.7, { size: this.l.faceSize }, this.l.bulk - 1);
    const c = hairChains(this.l.hair); buildHair(this.g.hair, this.g.atlas, this.l.hair, k, this.nBones); this.g.chains.push(...c); return this.g;
  }

  // ------------------------------------------------------------ weapons
  /** Weapon frame: x along the knuckles (cutting edge), y out of the palm, z along the blade. */
  wpn(s: number): P3 { const d = armDir(s), n = palmDir(s), o = this.armP(s, UPPER + FORE + 0.074).add(n.scale(0.026)); return (x, y, z) => o.add(d.scale(x)).add(n.scale(y)).add(V(0, 0, z)); }
  rod(M: P3, keys: [number, number, number?][], r: Rect, bone: number, nu = 12, nv = 14) {
    const sp = spline(keys.map(([z, a, b]) => ({ p: V(0, 0, z), x: a, f: b ?? a, b: b ?? a })));
    this.to.surf(nu, nv, (u, v) => { const q = sp(v), a = u * Math.PI * 2; return M(Math.cos(a) * q.x, Math.sin(a) * q.f, q.p.z); }, { rect: r, w: () => [[bone, 1]], closed: true });
  }
}

// ================================================================ patterns
export const star = (c: CanvasRenderingContext2D, x: number, y: number, r: number, n = 4, inner = 0.3) => { c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2, q = i % 2 ? r * inner : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath(); };
export const border = (trim: string, line: string, k = 0.045, sides = true): Paint => (c, w, h) => {
  const t = Math.max(3, w * k); c.fillStyle = trim; c.fillRect(0, h - t, w, t); if (sides) { c.fillRect(0, 0, t, h); c.fillRect(w - t, 0, t, h); }
  c.strokeStyle = line; c.lineWidth = Math.max(1, t * 0.28); c.beginPath(); if (sides) { c.moveTo(t * 1.7, 0); c.lineTo(t * 1.7, h - t * 1.7); c.lineTo(w - t * 1.7, h - t * 1.7); c.lineTo(w - t * 1.7, 0); } else { c.moveTo(0, h - t * 1.7); c.lineTo(w, h - t * 1.7); } c.stroke();
};

// ================================================================ the two leads
/** Interlaced corner motif for the coat hems. */
const knot = (c: CanvasRenderingContext2D, x: number, y: number, r: number, col: string) => {
  c.strokeStyle = col; c.lineWidth = Math.max(1.5, r * 0.16); c.beginPath();
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { c.moveTo(x + dx * r * 0.45 + r * 0.55, y + dy * r * 0.45); c.arc(x + dx * r * 0.45, y + dy * r * 0.45, r * 0.55, 0, 7); }
  c.moveTo(x, y - r * 1.3); c.lineTo(x + r * 1.3, y); c.lineTo(x, y + r * 1.3); c.lineTo(x - r * 1.3, y); c.closePath(); c.stroke();
};

/** Kael, built to docs/reference/hero-turnaround.png and hero-sword.png. */
export function buildHero(l: Look): Parts {
  const t = new Tailor(l), g = t.g, SL = '#3d5079', VI = '#5d55a8', TR = '#b9c3d4', BR = '#5f3c2b', BD = '#452c21', ST = '#8690a3';
  const silver = t.rect(48, 48, metal('#939db0')), rim = t.rect(64, 12, flat(TR)), lining = t.rect(120, 160, cloth(VI, { folds: 12, dark: 0.3 }));
  const strap = t.rect(260, 26, leather(BR)), beltR = t.rect(260, 34, leather(BD));

  // Legs: dark trousers, tall slate boots with folded cuffs, knee plates, two straps on the right thigh.
  t.pants(t.rect(150, 260, cloth('#33353f', { folds: 18 })), 0.3, 0.012);
  const BT = '#465061';
  t.boots(t.rect(180, 220, leather(BT, { stitch: false, extra: (c, w, h) => { c.strokeStyle = shade(BT, -0.5); c.lineWidth = 2; c.beginPath(); for (const x of [0.12, 0.5, 0.88]) { c.moveTo(w * x, 0); c.lineTo(w * x, h * 0.7); } c.moveTo(0, h * 0.72); c.lineTo(w, h * 0.72); c.stroke(); } })),
    t.rect(32, 16, leather('#262a33', { stitch: false })), 0.41, { cuff: t.rect(160, 40, leather('#566176')), strap: t.rect(150, 26, leather(BR)), buckle: silver });
  const knee = t.rect(80, 90, metal(ST, undefined, (c, w, h) => { c.strokeStyle = 'rgba(50,52,72,.6)'; c.lineWidth = 3; c.beginPath(); c.moveTo(w * 0.1, h * 0.35); c.lineTo(w / 2, h * 0.62); c.lineTo(w * 0.9, h * 0.35); c.stroke(); }));
  for (const s of [1, -1]) t.to.surf(t.n(14), t.n(12), (u, v) => {
    const a = (u - 0.5) * 1.7, x = Math.abs(u - 0.5) * 2, e = sstep(0, 0.25, Math.min(u, 1 - u)) * sstep(0, 0.2, Math.min(v, 1 - v));
    return t.Lg(s, a, mix(0.505 - x * x * 0.018, 0.385 + x * x * 0.045, v), 0.017 + 0.012 * e);
  }, { rect: knee, w: t.wLeg(s) });
  for (const y of [0.7, 0.645]) {
    t.to.surf(t.n(22), 5, (u, v) => { const c = v * Math.PI, a = u * Math.PI * 2; return t.Lg(1, a, y + Math.cos(c) * 0.013 + Math.sin(a) * 0.008, 0.015 + Math.sqrt(Math.sin(c)) * 0.007); }, { rect: strap, w: t.wLeg(1), closed: true });
    t.buckle(silver, t.Lg(1, 0.75, y + 0.005, 0.024), V(Math.sin(0.75), 0, Math.cos(0.75)), 0.014, 0.016, t.wLeg(1));
  }

  // Dark shirt, then a layered grey breastplate whose lames meet in a V.
  t.torso(t.rect(120, 120, cloth('#2f313c', { folds: 10 })), 0.97, 1.47, () => 0.002, { nu: 26, nv: 12 });
  t.to.surf(t.n(24), 7, (u, v) => { const a = u * Math.PI * 2; return V(Math.sin(a) * mix(0.059, 0.09, v), mix(1.482 - Math.cos(a) * 0.008, 1.415, v), -0.006 + Math.cos(a) * mix(0.055, 0.068, v)); }, { rect: t.rect(100, 30, cloth('#2f313c', { folds: 4 })), closed: true, w: (p) => { const k = sstep(1.43, 1.48, p.y) * 0.5; return [[B.chest, 1 - k], [B.neck, k]]; } });
  t.torso(t.rect(300, 200, metal('#555d70', undefined, (c, w, h) => {
    for (const x0 of [0, w]) { c.lineWidth = 3; for (let i = 0; i < 6; i++) { const y = h * (0.2 + i * 0.13); for (const [o, col] of [[0, 'rgba(38,40,58,.85)'], [3, 'rgba(225,232,245,.5)']] as const) { c.strokeStyle = col; c.beginPath(); c.moveTo(x0 - w * 0.16, y - h * 0.09 + o); c.lineTo(x0, y + o); c.lineTo(x0 + w * 0.16, y - h * 0.09 + o); c.stroke(); } } }
  })), 0.99, 1.4, (a, v) => 0.007 + 0.005 * Math.max(0, Math.cos(a)) + 0.002 * Math.sin(v * 38), { nu: 30, nv: 20 });

  // One long coat: body, high collar, violet lapels, split skirt.
  const back: Paint = (c, w, h) => {
    c.strokeStyle = shade(SL, -0.5); c.lineWidth = 2.5; c.beginPath(); c.moveTo(w / 2, h * 0.1); c.lineTo(w / 2, h);
    for (const s of [-1, 1]) { c.moveTo(w * (0.5 + s * 0.2), h * 0.1); c.quadraticCurveTo(w * (0.5 + s * 0.13), h * 0.5, w * (0.5 + s * 0.1), h); c.moveTo(w / 2, h * 0.3); c.lineTo(w * (0.5 + s * 0.17), h * 0.16); } c.stroke();
  };
  const op = (v: number) => mix(27, 19, sstep(0.05, 0.85, v)) * D;
  t.torso(t.rect(420, 230, cloth(SL, { folds: 30, dark: 0.16, extra: back })), 0.985, 1.455, (_a, v) => 0.021 + 0.003 * Math.sin(v * 9), { nu: 46, nv: 22, open: op, back: lining, edge: t.rect(160, 16, flat(TR)) });
  const colr = t.rect(200, 60, cloth(SL, { folds: 8, dark: 0, extra: (c, w, h) => { c.fillStyle = TR; c.fillRect(0, 0, w, h * 0.09); } }));
  const collar = (k: number) => (u: number, v: number) => { const a = mix(34, 326, u) * D, f = Math.cos(a), h = 0.1 - 0.022 * Math.max(0, f); return V(Math.sin(a) * mix(0.112, 0.092, v) * k, mix(1.425 + h, 1.41, v), -0.014 + f * mix(0.1, 0.078, v) * k); }, wc = (): Weights => [[B.chest, 0.88], [B.neck, 0.12]];
  t.to.surf(t.n(34), 9, collar(1), { rect: colr, w: wc }); t.to.surf(t.n(34), 6, collar(0.93), { rect: lining, w: wc, flip: true });
  const lapel = t.rect(70, 150, cloth(VI, { folds: 5, dark: 0.2, extra: (c, w, h) => { c.fillStyle = TR; c.fillRect(w * 0.93, 0, w * 0.07, h); } }));
  for (const s of [1, -1]) t.to.surf(6, t.n(16), (u, v) => { const wd = 0.36 * Math.sin(Math.min(1, v * 1.4 + 0.4) * Math.PI) ** 0.75; return t.T(s * (op(v * 0.7) + wd * u), mix(1.44, 1.13, v), 0.031 + 0.006 * Math.sin(u * Math.PI)); }, { rect: lapel, w: t.wTorso, out: V(s * 0.3, 0, 1) });
  const tail = (left: boolean): Paint => cloth(SL, { folds: 24, dark: 0.34, seed: left ? 5 : 8, extra: (c, w, h) => { border(TR, shade(SL, -0.4), 0.04)(c, w, h); for (const x of [0.13, 0.87]) knot(c, w * x, h * 0.895, w * 0.05, TR); } });
  const C = (d: number, L: number, f: number) => t.col(d, 1.012, 0.016, L, f), hip = { parent: B.hips, segs: 3, legs: true, inner: lining, rim, top: t.wTorso };
  const half: [number, number, number][] = [[178, 0.62, 0.2], [142, 0.63, 0.25], [103, 0.63, 0.25], [64, 0.64, 0.22], [27, 0.66, 0.14]];
  t.drape({ ...hip, cols: half.map(([d, L, f]) => C(-d, L, f)), stiff: 15, outer: t.rect(260, 330, tail(true)), nu: 30, nv: 18, pleat: 0.006 });
  t.drape({ ...hip, cols: [...half].reverse().map(([d, L, f]) => C(d, L, f)), stiff: 15, outer: t.rect(260, 330, tail(false)), nu: 30, nv: 18, pleat: 0.006 });

  // Double belt, pouch on the right, vials on the left.
  t.belt(beltR, (a) => 1.03 - Math.cos(a) * 0.004, 0.024, 0.026, 0.009); t.belt(strap, (a) => 0.985 - Math.sin(a) * 0.022, 0.015, 0.033);
  t.buckle(silver, t.T(0, 1.026, 0.035), V(0, 0, 1), 0.031, 0.027, t.wTorso); t.buckle(silver, t.T(0.55, 0.975, 0.041), V(0.52, 0, 0.85), 0.017, 0.018, t.wTorso);
  const pch = t.rect(90, 80, leather('#7a5038', { extra: (c, w, h) => { c.fillStyle = shade('#7a5038', -0.35); c.fillRect(0, h * 0.42, w, 3); } }));
  for (const [a, w] of [[1.45, 0.042], [2.35, 0.036]]) t.pouch(pch, t.T(a, 0.965, 0.06), V(Math.sin(a), 0, Math.cos(a)), w, 0.046, 0.024);
  const vial = t.rect(40, 60, metal('#aebccb', '#6e4631'));
  for (const a of [-0.95, -1.17, -1.39]) { const p = t.T(a, 0.965, 0.052), K = (y: number, r: number) => ({ p: p.add(V(0, y, 0)), x: r, f: r, b: r }); t.to.tube([K(0.045, 0.009), K(0.03, 0.012), K(-0.03, 0.012), K(-0.042, 0.008)], t.n(10), t.n(9), { rect: vial, w: t.wTorso, cap: 0.12, cap0: 0.12 }); }

  // Front strap from the left hip to the right shoulder; it crosses a second one on the back.
  t.strap(strap, [[-62, 1.05], [-38, 1.14], [-8, 1.25], [24, 1.36], [50, 1.43], [90, 1.45], [130, 1.422], [160, 1.34], [190, 1.24], [220, 1.14], [242, 1.05]], 0.019, 0.034);
  t.strap(strap, [[-60, 1.436], [-90, 1.45], [-130, 1.422], [-160, 1.34], [-190, 1.24], [-220, 1.14], [-242, 1.05]], 0.019, 0.037);
  t.buckle(silver, t.T(-8 * D, 1.25, 0.045), V(-0.14, 0, 0.99), 0.022, 0.024, t.wTorso);
  // Swords and scabbards are a mesh of their own: swords.ts.

  // Arms: buckled straps, steel vambraces over leather wraps, fingerless gloves, one pauldron on the left.
  const slv = t.rect(150, 230, cloth(SL, { folds: 22 })), wrap = t.rect(150, 60, leather(BR, { extra: (c, w, h) => { c.strokeStyle = shade(BR, -0.5); c.lineWidth = 2; for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(0, h * i * 0.25); c.lineTo(w, h * (i * 0.25 + 0.06)); c.stroke(); } } }));
  const vamb = t.rect(150, 100, metal(ST, undefined, (c, w, h) => { c.strokeStyle = 'rgba(48,52,74,.65)'; c.lineWidth = 3; for (const y of [0.14, 0.84]) { c.beginPath(); c.moveTo(0, h * y); c.lineTo(w, h * y); c.stroke(); } c.beginPath(); for (let i = 0; i < 4; i++) { const x = w * (0.125 + i * 0.25); c.moveTo(x, h * 0.25); c.quadraticCurveTo(x + w * 0.07, h * 0.5, x, h * 0.75); c.quadraticCurveTo(x - w * 0.07, h * 0.5, x, h * 0.25); } c.stroke(); }));
  for (const s of [1, -1]) {
    t.sleeve(slv, s, 0.36, 0.012); t.armBand(strap, s, 0.15, 0.178, 0.02);
    t.armBand(wrap, s, 0.325, 0.515, 0.012); t.armBand(vamb, s, 0.31, 0.46, 0.021, 0.008);
    const q = t.armP(s, 0.164).add(V(s * 0.052, 0.034, 0.03)); t.buckle(silver, q, V(s * 0.8, 0.3, 0.5).normalize(), 0.013, 0.015, t.wArm(s));
  }
  const GL = '#3f2c26';
  t.hands(t.rect(90, 80, leather(GL, { stitch: false })), t.rect(40, 80, Object.assign((c: CanvasRenderingContext2D, w: number, h: number) => { c.fillStyle = GL; c.fillRect(0, 0, w, h); c.fillStyle = l.face.skin; c.fillRect(0, h * 0.42, w, h); c.fillStyle = shade(GL, -0.4); c.fillRect(0, h * 0.4, w, h * 0.04); }, { mat: 'leather' as const })));
  t.pauldron(t.rect(170, 110, metal(ST, undefined, (c, w, h) => { c.strokeStyle = 'rgba(48,52,74,.6)'; c.lineWidth = 3; c.strokeRect(4, 4, w - 8, h - 8); c.beginPath(); for (const s of [-1, 1]) { c.moveTo(w / 2, h * 0.8); c.bezierCurveTo(w * (0.5 + s * 0.3), h * 0.75, w * (0.5 + s * 0.32), h * 0.25, w * (0.5 + s * 0.1), h * 0.3); } c.stroke(); })), -1, 4, 0.09);

  const M = t.wpn(1), N = t.wpn(-1);
  g.blades.push({ bone: B.wpnR, base: M(0, 0, 0.2), tip: M(0, 0, 1.0), color: '#6fe9f5', dual: false }, { bone: B.wpnL, base: N(0, 0, 0.18), tip: N(0, 0, 0.87), color: '#a06bff', dual: true });
  return t.finish();
}

/** Lyra, a shield vanguard: ivory and crimson plate over a dark suit, star-chart shield, half-cape on the left. */
export function buildPartner(l: Look): Parts {
  const t = new Tailor(l), g = t.g, IV = '#cfccc6', TL = '#b23a48', DT = '#7d2434', GD = '#cfa85c', SU = '#3d4150';
  const suit = t.rect(150, 260, cloth(SU, { folds: 12, extra: (c, w, h) => { c.strokeStyle = shade(SU, 0.2); c.lineWidth = 2; for (const x of [0.25, 0.75]) { c.beginPath(); c.moveTo(w * x, 0); c.lineTo(w * x, h); c.stroke(); } } }));
  const boot = t.rect(150, 200, leather('#d8d2c4', { stitch: false, extra: (c, w, h) => { c.fillStyle = TL; c.fillRect(0, h * 0.58, w, 4); } })), sole = t.rect(32, 16, leather('#454a52', { stitch: false })), cuff = t.rect(150, 40, cloth(DT, { folds: 6, extra: (c, w, h) => { c.fillStyle = GD; c.fillRect(0, h * 0.1, w, 3); c.fillRect(0, h * 0.84, w, 3); } })), gold = t.rect(48, 48, metal(GD));
  const greave = t.rect(120, 160, metal(IV, undefined, (c, w, h) => { c.strokeStyle = GD; c.lineWidth = 5; c.strokeRect(3, 3, w - 6, h - 6); c.fillStyle = TL; c.beginPath(); c.moveTo(w / 2, h * 0.2); c.lineTo(w * 0.62, h * 0.34); c.lineTo(w / 2, h * 0.9); c.lineTo(w * 0.38, h * 0.34); c.fill(); }));
  t.pants(suit, 0.3, 0.002); t.boots(boot, sole, 0.415, { cuff, plate: greave }); t.torso(suit, 0.96, 1.468, () => 0.003, { nu: 28, nv: 12 });
  t.to.surf(t.n(26), 8, (u, v) => { const a = u * Math.PI * 2; return V(Math.sin(a) * mix(0.056, 0.086, v), mix(1.49 - Math.cos(a) * 0.01, 1.41, v), -0.006 + Math.cos(a) * mix(0.05, 0.064, v)); }, { rect: t.rect(120, 40, cloth(DT, { folds: 4, extra: (c, w) => { c.fillStyle = GD; c.fillRect(0, 2, w, 4); } })), closed: true, w: (p) => { const k = sstep(1.43, 1.49, p.y) * 0.6; return [[B.chest, 1 - k], [B.neck, k]]; } });
  const plate = t.rect(420, 200, metal(IV, undefined, (c, w, h) => {
    for (const x0 of [0, w]) { c.strokeStyle = GD; c.lineWidth = 5; c.beginPath(); c.moveTo(x0 - w * 0.13, h * 0.02); c.quadraticCurveTo(x0 - w * 0.1, h * 0.35, x0, h * 0.44); c.quadraticCurveTo(x0 + w * 0.1, h * 0.35, x0 + w * 0.13, h * 0.02); c.stroke(); c.fillStyle = TL; c.beginPath(); c.moveTo(x0 - w * 0.055, h); c.lineTo(x0, h * 0.5); c.lineTo(x0 + w * 0.055, h); c.fill(); c.lineWidth = 3; c.stroke(); }
    c.fillStyle = TL; star(c, w / 2, h * 0.42, h * 0.17, 6, 0.42); c.fill(); c.strokeStyle = GD; c.lineWidth = 3; c.stroke(); c.fillStyle = GD; c.fillRect(0, h - 6, w, 6); c.fillRect(0, 0, w, 5);
  }));
  t.to.surf(t.n(42), t.n(22), (u, v) => { const a = u * Math.PI * 2, f = Math.max(0, Math.cos(a)), y = mix(1.415 - f ** 3 * 0.03, 1.1 - f ** 4 * 0.035, v), e = sstep(0, 0.12, Math.min(v, 1 - v)); return t.T(a, y, 0.006 + 0.011 * e + 0.006 * f * Math.exp(-(((y - 1.28) / 0.06) ** 2))); }, { rect: plate, w: t.wTorso, closed: true });
  t.belt(t.rect(240, 34, leather('#66544f')), () => 1.02, 0.022, 0.012, 0.009); t.buckle(gold, t.T(0, 1.02, 0.021), V(0, 0, 1), 0.026, 0.026, t.wTorso);
  const inner = t.rect(80, 60, cloth(DT, { folds: 6 })), rim = t.rect(64, 12, flat(IV)), hip = { parent: B.hips, legs: true, inner, top: t.wTorso };
  t.drape({ ...hip, cols: Array.from({ length: 8 }, (_, i) => t.col(i * 45, 1.005, 0.006, 0.31, 0.32)), segs: 2, closed: true, stiff: 26, outer: t.rect(300, 130, cloth('#4b4f61', { folds: 24, dark: 0.35, extra: border(TL, GD, 0.02, false) })), rim, nu: 56, nv: 10, pleat: 0.008 });
  const tas = t.rect(90, 120, metal(IV, GD, (c, w, h) => { c.strokeStyle = GD; c.lineWidth = 5; c.beginPath(); c.moveTo(3, 0); c.lineTo(3, h); c.moveTo(w - 3, 0); c.lineTo(w - 3, h); c.stroke(); c.fillStyle = TL; star(c, w / 2, h * 0.45, w * 0.2, 4, 0.3); c.fill(); }));
  for (const d of [62, 118, -62, -118]) t.drape({ ...hip, cols: [t.col(d - 19, 1.012, 0.018, 0.21, 0.4), t.col(d + 19, 1.012, 0.018, 0.21, 0.4)], segs: 1, stiff: 40, outer: tas, rim: gold, nu: 10, nv: 9, thick: 0.01, scallop: (u) => 0.86 + 0.2 * Math.sin(u * Math.PI) });
  const cape = t.rect(260, 300, cloth(DT, { folds: 22, dark: 0.2, extra: (c, w, h) => { border(IV, GD, 0.045)(c, w, h); const s: [number, number][] = [[0.25, 0.3], [0.42, 0.42], [0.38, 0.6], [0.62, 0.66], [0.74, 0.48], [0.55, 0.8]]; c.strokeStyle = tint(TL, '#ffffff', 0.35); c.lineWidth = 2; c.beginPath(); for (const [x, y] of s) c.lineTo(x * w, y * h); c.stroke(); c.fillStyle = '#fbeebf'; for (const [x, y] of s) { star(c, x * w, y * h, w * 0.035, 4, 0.35); c.fill(); } } }));
  t.drape({ parent: B.chest, cols: ([[0.075, 1.425, -0.092, 168], [-0.03, 1.436, -0.102, 184], [-0.13, 1.432, -0.088, 212], [-0.2, 1.42, -0.045, 245], [-0.215, 1.408, 0.02, 278]] as const).map(([x, y, z, a], i) => ({ top: V(x, y, z), out: V(Math.sin(a * D), 0, Math.cos(a * D)), len: [0.44, 0.53, 0.56, 0.5, 0.36][i], flare: 0.2 })), segs: 3, stiff: 9, outer: cape, inner, rim, nu: 40, nv: 16, pleat: 0.02, top: t.wTorso });
  t.buckle(gold, t.T(-0.75, 1.385, 0.022), V(-0.6, 0.3, 0.74).normalize(), 0.02, 0.02, t.wTorso);
  const slv = t.rect(120, 200, cloth(SU, { folds: 10 })), gaunt = t.rect(150, 90, metal(IV, GD, (c, w, h) => { c.fillStyle = TL; c.fillRect(0, h * 0.1, w, h * 0.1); })), glove = t.rect(70, 60, leather('#6a6e7a', { stitch: false })), pl = t.rect(150, 90, metal(IV, GD, (c, w, h) => { c.fillStyle = TL; c.beginPath(); c.moveTo(w * 0.42, 0); c.lineTo(w * 0.58, 0); c.lineTo(w * 0.5, h * 0.7); c.fill(); }));
  for (const s of [1, -1]) { t.sleeve(slv, s, 0.47, 0.003); t.armBand(gaunt, s, 0.3, 0.49, 0.01, 0.011); t.pauldron(pl, s, s > 0 ? 3 : 2, 0.073); }
  t.hands(glove, glove);
  // Star-chart kite shield on the left forearm.
  const face = t.rect(200, 280, metal(IV, undefined, (c, w, h) => { c.fillStyle = TL; c.beginPath(); c.moveTo(w * 0.5, h * 0.05); c.lineTo(w * 0.88, h * 0.18); c.quadraticCurveTo(w * 0.9, h * 0.6, w * 0.5, h * 0.93); c.quadraticCurveTo(w * 0.1, h * 0.6, w * 0.12, h * 0.18); c.closePath(); c.fill(); c.strokeStyle = GD; c.lineWidth = 6; c.stroke(); c.strokeStyle = 'rgba(255,240,200,.8)'; c.lineWidth = 2; for (const r of [0.15, 0.24, 0.31]) { c.beginPath(); c.arc(w / 2, h * 0.4, w * r, 0, 7); c.stroke(); } c.fillStyle = IV; star(c, w / 2, h * 0.4, w * 0.3, 8, 0.36); c.fill(); c.strokeStyle = GD; c.lineWidth = 3; c.stroke(); }));
  const half: [number, number][] = [[0, 0.215], [0.035, 0.21], [0.07, 0.2], [0.13, 0.165], [0.142, 0.1], [0.141, 0.06], [0.137, 0.02], [0.118, -0.07], [0.1, -0.118], [0.08, -0.16], [0.04, -0.225], [0, -0.265]], kite = [...half, ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y] as [number, number])];
  const SS = t.armP(-1, 0.415), dn = armDir(-1), nn = palmDir(-1).scale(-1), SM: P3 = (x, y, z) => SS.add(dn.scale(x)).add(V(0, 0, y)).add(nn.scale(z + 0.052 - 0.9 * x * x - 0.22 * y * y)), sw = (): Weights => [[B.twL, 1]];
  t.to.plate(kite, 0.012, SM, { rect: face, w: sw }, 0.012); t.to.plate(kite, 0.004, (x, y, z) => SM(x, y, -z), { rect: t.rect(60, 60, leather('#6a5148')), w: sw });
  t.to.surf(8, 44, (u, v) => { const n = kite.length, s = (v * n) % n, i = Math.floor(s), a = kite[i], b = kite[(i + 1) % n], c = u * Math.PI * 2, x = mix(a[0], b[0], s - i), y = mix(a[1], b[1], s - i), L = Math.hypot(x, y) || 1; return SM(x + (x / L) * Math.cos(c) * 0.007, y + (y / L) * Math.cos(c) * 0.007, 0.006 + Math.sin(c) * 0.009); }, { rect: gold, w: sw, closed: true });
  t.to.surf(16, 8, (u, v) => { const a = u * Math.PI * 2, e = v * Math.PI * 0.5; return SM(Math.cos(a) * Math.sin(e) * 0.03, 0.032 + Math.sin(a) * Math.sin(e) * 0.03, 0.02 + Math.cos(e) * 0.02); }, { rect: gold, w: sw, closed: true });
  const M = t.wpn(1), bn = B.wpnR;
  g.blades.push({ bone: bn, base: M(0, 0, 0.13), tip: M(0, 0, 0.98), color: '#dfeaff', dual: false });
  return t.finish();
}
