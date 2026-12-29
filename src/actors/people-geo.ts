import { Mesh, Scene, Skeleton, Vector3, VertexBuffer, VertexData } from '@babylonjs/core';

export type Weights = [number, number][];
export type WeightFn = (p: Vector3, u: number, v: number) => Weights;
export type Mat = 'cloth' | 'leather' | 'metal';
/** `mat` says which surface material the painted patch belongs to; geometry follows its patch. */
export type Paint = ((c: CanvasRenderingContext2D, w: number, h: number) => void) & { mat?: Mat };
export interface Rect { x: number; y: number; w: number; h: number; mat?: Mat }
export const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const sstep = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export function rng(seed: number) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
export const rgb = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
/** Blend two hex colours. */
export const tint = (a: string, b: string, t: number) => { const p = rgb(a), q = rgb(b); return '#' + p.map((v, i) => Math.round(mix(v, q[i], t)).toString(16).padStart(2, '0')).join(''); };
/** Shade towards warm light (t > 0) or violet shadow (t < 0). */
export const shade = (c: string, t: number) => (t > 0 ? tint(c, '#fff0d8', t) : tint(c, '#2c2040', -t));

/** All clothing on one person shares one canvas, so it is one material. Rows are packed left to right. */
export class Atlas {
  private x = 0; private y = 0; private row = 0; private jobs: [Rect, Paint][] = [];
  constructor(readonly size: number, private readonly k = 1) {}
  add(w: number, h: number, paint: Paint): Rect {
    w = Math.max(8, Math.round(w * this.k)); h = Math.max(8, Math.round(h * this.k));
    if (this.x + w + 6 > this.size) { this.x = 0; this.y += this.row; this.row = 0; }
    if (this.y + h + 6 > this.size) throw new Error('people atlas full');
    const r = { x: this.x + 3, y: this.y + 3, w, h, mat: paint.mat }; this.x += w + 6; this.row = Math.max(this.row, h + 6);
    this.jobs.push([r, paint]); return r;
  }
  draw = (c: CanvasRenderingContext2D) => {
    c.fillStyle = '#5a5058'; c.fillRect(0, 0, this.size, this.size);
    for (const [r, p] of this.jobs) {
      // Bleed the edges outwards so mipmaps never pull in a neighbour.
      for (const pad of [3, 0]) {
        c.save(); c.beginPath(); c.rect(r.x - pad, r.y - pad, r.w + pad * 2, r.h + pad * 2); c.clip();
        c.translate(r.x - pad, r.y - pad); c.scale((r.w + pad * 2) / r.w, (r.h + pad * 2) / r.h); p(c, r.w, r.h); c.restore();
      }
    }
  };
}

export interface SurfOpts {
  rect: Rect; w: WeightFn; closed?: boolean; flip?: boolean;
  /** Brightness multiplier per vertex, for baked ambient occlusion. */
  ao?: (u: number, v: number, p: Vector3) => number; color?: string;
  /** Which way is outside: away from each ring's centre (default), away from the body axis, or along a vector. */
  out?: 'axis' | Vector3;
  /** Pull normals towards directions from this centre, for soft anime shading. */
  puff?: { c: Vector3; k: number };
  uv?: (u: number, v: number, p: Vector3) => [number, number];
}
export interface Ring { p: Vector3; x: number; f: number; b: number; n?: number }

export class Geo {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = []; idx: number[] = []; bi: number[] = []; bw: number[] = [];
  constructor(private readonly atlas: number) {}
  get tris() { return this.idx.length / 3; }
  private vert(p: Vector3, n: Vector3, u: number, v: number, c: number[], w: Weights) {
    this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.uv.push(u, v); this.col.push(c[0], c[1], c[2], 1);
    w = w.filter((q) => q[1] > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 4); const s = w.reduce((a, q) => a + q[1], 0) || 1;
    for (let i = 0; i < 4; i++) { this.bi.push(w[i]?.[0] ?? 0); this.bw.push((w[i]?.[1] ?? 0) / s); }
  }
  /** Parametric surface on an nu x nv grid. Smooth normals; `closed` joins the u seam. */
  surf(nu: number, nv: number, f: (u: number, v: number) => Vector3, o: SurfOpts) {
    const base = this.pos.length / 3, P: Vector3[][] = [], c = o.color ? rgb(o.color).map((x) => x / 255) : [1, 1, 1];
    for (let j = 0; j <= nv; j++) { P.push([]); for (let i = 0; i <= nu; i++) P[j].push(f(i / nu, j / nv)); }
    const du = new Vector3(), dv = new Vector3(), n = new Vector3(), S = this.atlas;
    // The caller's parameter directions are arbitrary, so find the outside once for the whole patch.
    let vote = 0; const mid = new Vector3();
    for (let j = 0; j < nv; j++) {
      mid.setAll(0); for (let i = 0; i < nu; i++) mid.addInPlace(P[j][i]).addInPlace(P[j + 1][i]); mid.scaleInPlace(0.5 / nu);
      for (let i = 0; i < nu; i++) {
        P[j][i + 1].subtractToRef(P[j][i], du); P[j + 1][i].subtractToRef(P[j][i], dv); Vector3.CrossToRef(du, dv, n); const p = P[j][i];
        vote += o.out instanceof Vector3 ? Vector3.Dot(n, o.out) : o.out === 'axis' ? n.x * p.x + n.z * p.z : n.x * (p.x - mid.x) + n.y * (p.y - mid.y) + n.z * (p.z - mid.z);
      }
    }
    const sign = (vote < 0 ? -1 : 1) * (o.flip ? -1 : 1);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const l = i > 0 ? i - 1 : o.closed ? nu - 1 : 0, r = i < nu ? i + 1 : o.closed ? 1 : nu, a = Math.max(0, j - 1), b = Math.min(nv, j + 1);
      P[j][r].subtractToRef(P[j][l], du); P[b][i].subtractToRef(P[a][i], dv);
      if (du.lengthSquared() < 1e-10) { const jj = j === 0 ? 1 : nv - 1; P[jj][r].subtractToRef(P[jj][l], du); }
      Vector3.CrossToRef(du, dv, n); n.scaleInPlace(sign);
      if (n.lengthSquared() < 1e-14) n.set(0, 1, 0); n.normalize();
      const p = P[j][i], u = i / nu, v = j / nv;
      if (o.puff) { const q = p.subtract(o.puff.c).normalize(); n.scaleInPlace(1 - o.puff.k).addInPlace(q.scale(o.puff.k)).normalize(); }
      const [tu, tv] = o.uv ? o.uv(u, v, p) : [u, v], k = o.ao ? o.ao(u, v, p) : 1;
      this.vert(p, n, (o.rect.x + tu * o.rect.w) / S, 1 - (o.rect.y + tv * o.rect.h) / S, c.map((x) => x * k), o.w(p, u, v));
    }
    // Winding is chosen per quad from the vertex normals, so callers never have to think about handedness.
    const w = nu + 1, e1 = new Vector3(), e2 = new Vector3(), fn = new Vector3();
    const tri = (a: number, b: number, d: number) => {
      const g = (k: number) => P[Math.floor(k / w)][k % w];
      g(b).subtractToRef(g(a), e1); g(d).subtractToRef(g(a), e2); Vector3.CrossToRef(e1, e2, fn);
      if (fn.lengthSquared() < 1e-14) return;
      const m = (base + a) * 3; const dot = fn.x * (this.nor[m] + this.nor[(base + b) * 3]) + fn.y * (this.nor[m + 1] + this.nor[(base + b) * 3 + 1]) + fn.z * (this.nor[m + 2] + this.nor[(base + b) * 3 + 2]);
      if (dot < 0) this.idx.push(base + a, base + b, base + d); else this.idx.push(base + a, base + d, base + b);
    };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i, b = a + 1, d = a + w, e = d + 1; tri(a, b, e); tri(a, e, d); }
  }
  /** Tube through key rings. u = 0 at the front (+z side of the path), running towards +x. */
  tube(keys: Ring[], nu: number, nv: number, o: SurfOpts & { cap?: number; cap0?: number; front?: Vector3; disp?: (a: number, v: number) => number }) {
    const r = spline(keys), front = o.front ?? new Vector3(0, 0, 1), c0 = o.cap0 ?? 0, c1 = o.cap ?? 0;
    this.surf(nu, nv, (u, v) => {
      // Rounded ends: spend a few rings closing the tube down to a point.
      let k = 1, t = v;
      if (c0 && v < c0) { const q = v / c0; k = Math.sqrt(Math.max(0, 1 - (1 - q) ** 2)); } else if (c1 && v > 1 - c1) { const q = (1 - v) / c1; k = Math.sqrt(Math.max(0, 1 - (1 - q) ** 2)); }
      const q = r(t), T = r(Math.min(1, t + 0.01)).p.subtract(r(Math.max(0, t - 0.01)).p).normalize();
      const side = Vector3.Cross(T, front).normalize(), fr = Vector3.Cross(side, T); if (side.x < 0) side.scaleInPlace(-1);
      const a = u * Math.PI * 2, e = 2 / q.n!, sa = Math.sin(a), ca = Math.cos(a), pw = (x: number) => Math.sign(x) * Math.abs(x) ** e;
      const d = 1 + (o.disp ? o.disp(a, v) : 0), xx = pw(sa) * q.x * k * d, zz = pw(ca) * (ca > 0 ? q.f : q.b) * k * d;
      return q.p.add(side.scale(xx)).add((fr.z * front.z + fr.x * front.x + fr.y * front.y < 0 ? fr.scale(-1) : fr).scale(zz));
    }, { ...o, closed: true });
  }
  /** Flat outline (in a plane) extruded with a bevel: buckles, plates, guards. */
  plate(shape: [number, number][], thick: number, m: (x: number, y: number, z: number) => Vector3, o: SurfOpts, bulge = 0) {
    const n = shape.length, cx = shape.reduce((a, p) => a + p[0], 0) / n, cy = shape.reduce((a, p) => a + p[1], 0) / n;
    const rows: [number, number][] = [[0, thick + bulge], [0.55, thick + bulge * 0.72], [0.9, thick], [1, thick * 0.6], [1, 0]];
    let [x0, x1, y0, y1] = [1e9, -1e9, 1e9, -1e9]; for (const [x, y] of shape) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const pt = (u: number) => { const i = Math.round(u * n) % n; return shape[i]; };
    this.surf(n, rows.length - 1, (u, v) => { const [x, y] = pt(u), [k, z] = rows[Math.round(v * (rows.length - 1))]; return m(cx + (x - cx) * k, cy + (y - cy) * k, z); },
      { ...o, out: m(cx, cy, 1).subtract(m(cx, cy, 0)), closed: true, uv: (u, v) => { const [x, y] = pt(u), k = rows[Math.round(v * (rows.length - 1))][0]; return [(cx + (x - cx) * k - x0) / (x1 - x0), 1 - (cy + (y - cy) * k - y0) / (y1 - y0)]; } });
  }
  build(name: string, scene: Scene, skel: Skeleton): Mesh {
    const m = new Mesh(name, scene), d = new VertexData();
    d.positions = this.pos; d.normals = this.nor; d.uvs = this.uv; d.colors = this.col; d.indices = this.idx; d.matricesIndices = this.bi; d.matricesWeights = this.bw;
    d.applyToMesh(m, false); m.skeleton = skel; m.numBoneInfluencers = 4; m.useVertexColors = true; m.hasVertexAlpha = false;
    void VertexBuffer; return m;
  }
}
/** Sends each surface to the mesh of the material its patch was painted for. */
export class Router {
  constructor(private readonly to: Record<Mat, Geo>) {}
  private of(o: SurfOpts) { return this.to[o.rect.mat ?? 'cloth']; }
  surf(...a: Parameters<Geo['surf']>) { this.of(a[3]).surf(...a); }
  tube(...a: Parameters<Geo['tube']>) { this.of(a[3]).tube(...a); }
  plate(...a: Parameters<Geo['plate']>) { this.of(a[3]).plate(...a); }
}
/** Catmull-Rom through rings, evenly spaced in key index. */
export function spline(k: Ring[]): (t: number) => Ring {
  const n = k.length - 1, cr = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  return (t) => {
    const s = clamp01(t) * n, i = Math.min(n - 1, Math.floor(s)), q = s - i, A = k[Math.max(0, i - 1)], B = k[i], C = k[i + 1], D = k[Math.min(n, i + 2)];
    const g = (f: (r: Ring) => number) => cr(f(A), f(B), f(C), f(D), q);
    return { p: V(g((r) => r.p.x), g((r) => r.p.y), g((r) => r.p.z)), x: Math.max(0, g((r) => r.x)), f: Math.max(0, g((r) => r.f)), b: Math.max(0, g((r) => r.b)), n: mix(B.n ?? 2, C.n ?? 2, q) };
  };
}

// ---------------------------------------------------------------- painters
/** Painterly cloth: soft vertical gradient, violet-tinted brush folds, light threads. */
export function cloth(base: string, o: { folds?: number; dark?: number; seed?: number; extra?: Paint; vertical?: boolean } = {}): Paint {
  return (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, shade(base, 0.1)); g.addColorStop(0.5, base); g.addColorStop(1, shade(base, -(o.dark ?? 0.22))); c.fillStyle = g; c.fillRect(0, 0, w, h);
    const r = rng((o.seed ?? 3) + base.charCodeAt(2)); c.lineCap = 'round';
    for (let i = 0; i < (o.folds ?? 9); i++) {
      const x = r() * w, y = r() * h, L = h * (0.25 + r() * 0.5), light = r() > 0.55, dx = (r() - 0.5) * w * 0.12;
      for (let k = 0; k < 4; k++) {
        c.globalAlpha = light ? 0.05 : 0.075; c.strokeStyle = light ? shade(base, 0.5) : shade(base, -0.65); c.lineWidth = Math.max(1, w * (0.035 - k * 0.008) * (0.6 + r() * 0.6));
        c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + dx * 1.6, y + L * 0.5, x + dx, y + L); c.stroke();
      }
    }
    c.globalAlpha = 1; o.extra?.(c, w, h);
  };
}
/** Brushed metal: the shader supplies the reflections, so paint only grain, soft shading and trim. */
export function metal(base: string, trim?: string, extra?: Paint): Paint {
  return Object.assign((c: CanvasRenderingContext2D, w: number, h: number) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, shade(base, 0.22)); g.addColorStop(0.5, base); g.addColorStop(1, shade(base, -0.22)); c.fillStyle = g; c.fillRect(0, 0, w, h);
    const r = rng(base.charCodeAt(3) + w); for (let i = 0; i < h * 0.9; i++) { c.globalAlpha = 0.03; c.fillStyle = r() > 0.5 ? '#ffffff' : '#30283c'; c.fillRect(r() * w - w * 0.3, r() * h, w * (0.2 + r() * 0.6), 1); } c.globalAlpha = 1;
    if (trim) { c.fillStyle = trim; c.fillRect(0, h * 0.86, w, h * 0.14); c.fillStyle = shade(trim, 0.4); c.fillRect(0, h * 0.86, w, h * 0.025); c.fillStyle = shade(trim, -0.5); c.fillRect(0, h * 0.845, w, h * 0.015); }
    extra?.(c, w, h);
  }, { mat: 'metal' as const });
}
export function leather(base: string, o: { stitch?: boolean; extra?: Paint } = {}): Paint {
  return Object.assign(cloth(base, { folds: 14, dark: 0.35, seed: 9, extra: (c, w, h) => {
    if (o.stitch !== false) { c.strokeStyle = shade(base, 0.38); c.globalAlpha = 0.75; c.lineWidth = Math.max(1, h * 0.03); c.setLineDash([h * 0.09, h * 0.07]); c.beginPath(); c.moveTo(0, h * 0.1); c.lineTo(w, h * 0.1); c.moveTo(0, h * 0.9); c.lineTo(w, h * 0.9); c.stroke(); c.setLineDash([]); c.globalAlpha = 1; }
    o.extra?.(c, w, h);
  } }), { mat: 'leather' as const });
}
export const flat = (col: string): Paint => (c, w, h) => { c.fillStyle = col; c.fillRect(0, 0, w, h); };

/** Tileable tangent-space bump from a height function on the unit square. */
export const bumpPaint = (height: (x: number, y: number) => number, k: number): Paint => (c, w, h) => {
  const im = c.createImageData(w, h), H = (x: number, y: number) => height(((x + w) % w) / w, ((y + h) % h) / h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x - 1, y) - H(x + 1, y)) * k, dy = (H(x, y - 1) - H(x, y + 1)) * k, l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    im.data[i] = (dx / l * 0.5 + 0.5) * 255; im.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; im.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; im.data[i + 3] = 255;
  }
  c.putImageData(im, 0, 0);
};
