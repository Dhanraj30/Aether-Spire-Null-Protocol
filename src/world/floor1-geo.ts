import { Color3, Effect, Material, MaterialDefines, MaterialPluginBase, Matrix, Mesh, Scene, ShaderMaterial, StandardMaterial, Texture, TransformNode, UniformBuffer, Vector3, VertexBuffer, VertexData } from '@babylonjs/core';

export type P3 = [number, number, number];
export type RGB = P3;
export const hex = (h: string): RGB => { const c = Color3.FromHexString(h); return [c.r, c.g, c.b]; };
export const mul = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
export const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const rng = (seed: number) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

class Buf { p: number[] = []; n: number[] = []; u: number[] = []; c: number[] = []; i: number[] = []; }
export interface Shape {
  color?: RGB; rx?: number; ry?: number; rz?: number;
  /** Texture metres per tile override. */ uv?: number;
  /** Shadow hull growth in metres; 0 leaves the piece out of the shadow pass. */ ink?: number;
  /** Colour multiplier at the bottom edge, for baked contact darkening. */ ao?: number;
  /** Scale of the top face in x and z. */ taper?: number | [number, number];
  /** Skip the bottom face. */ open?: boolean;
}
export interface Surf extends Shape {
  /** Colour per grid point; overrides color. */ tint?: (u: number, v: number, p: P3) => RGB | [number, number, number, number];
  /** Explicit texture coordinates. */ map?: (u: number, v: number, p: P3) => [number, number];
  /** Normals point toward this side: a direction, or 'out' from the centroid. */ side?: P3 | 'out' | 'in';
  wrap?: boolean; flat?: boolean;
  /** Drop triangles whose first corner and unit normal fail this test. */ keep?: (p: P3, n: P3) => boolean;
}
/** Metres covered by one texture tile, per material. */
export const TILE: Record<string, number> = { stone: 3.2, plaster: 4, wood: 2.4, roof: 2.6, cobble: 6, grass: 9, paint: 1, lit: 1, rock: 7, plank: 2.4, flag: 6.5, frieze: 0.75 };

/**
 * Collects many small primitives into one mesh per material, plus one simplified shadow hull per kit.
 * The hull is the only shadow caster and is never drawn, so a whole town costs one draw per cascade.
 */
export class Kit {
  private bufs = new Map<string, Buf>(); private hull = new Buf();
  private st: Matrix[] = []; m = Matrix.Identity(); inkW = 0.004;
  private t = new Vector3(); private n = new Vector3();
  constructor(public name: string) {}
  buf(k: string) { let b = this.bufs.get(k); if (!b) this.bufs.set(k, (b = new Buf())); return b; }
  /** Run f in a local frame at x,y,z turned by yaw. */
  at(x: number, y: number, z: number, yaw: number, f: () => void, scale = 1, pitch = 0, roll = 0) {
    this.st.push(this.m);
    this.m = Matrix.Scaling(scale, scale, scale).multiply(Matrix.RotationYawPitchRoll(yaw, pitch, roll)).multiply(Matrix.Translation(x, y, z)).multiply(this.m);
    f(); this.m = this.st.pop()!;
  }
  world(x: number, y: number, z: number): P3 { Vector3.TransformCoordinatesFromFloatsToRef(x, y, z, this.m, this.t); return [this.t.x, this.t.y, this.t.z]; }
  private vert(b: Buf, m: Matrix, p: P3, n: P3) {
    Vector3.TransformCoordinatesFromFloatsToRef(p[0], p[1], p[2], m, this.t); Vector3.TransformNormalFromFloatsToRef(n[0], n[1], n[2], m, this.n); this.n.normalize();
    b.p.push(this.t.x, this.t.y, this.t.z); b.n.push(this.n.x, this.n.y, this.n.z); return b.p.length / 3 - 1;
  }
  private local(o: Shape, x: number, y: number, z: number) {
    return o.rx || o.ry || o.rz ? Matrix.RotationYawPitchRoll(o.ry ?? 0, o.rx ?? 0, o.rz ?? 0).multiply(Matrix.Translation(x, y, z)).multiply(this.m) : Matrix.Translation(x, y, z).multiply(this.m);
  }
  /** Box centred on x,z with its base at y. */
  box(mat: string, x: number, y: number, z: number, w: number, h: number, d: number, o: Shape = {}) {
    const m = this.local(o, x, y + h / 2, z), b = this.buf(mat), c = o.color ?? [1, 1, 1], T = o.uv ?? TILE[mat] ?? 1, ao = o.ao ?? 1;
    const tp = o.taper ?? 1, tx = typeof tp === 'number' ? tp : tp[0], tz = typeof tp === 'number' ? tp : tp[1], X = w / 2, Y = h / 2, Z = d / 2;
    const c8 = (sx: number, sy: number, sz: number): P3 => [sx * X * (sy > 0 ? tx : 1), sy * Y, sz * Z * (sy > 0 ? tz : 1)];
    // Offset the texture by position so neighbouring boxes never show the same patch.
    const ox = m.m[12] * 0.37 + m.m[14] * 0.61, oy = m.m[13] * 0.5;
    const wood = mat === 'wood', face = (n: P3, a: P3, e: P3, f: P3, g: P3, su: number, sv: number, ca: number, cb: number) => {
      const turn = wood && sv > su, base = b.p.length / 3, uv = [[0, 0], [su, 0], [su, sv], [0, sv]];
      [a, e, f, g].forEach((p, k) => { this.vert(b, m, p, n); const q = turn ? [uv[k][1], uv[k][0]] : uv[k]; b.u.push(q[0] / T + ox, q[1] / T + oy); const s = k < 2 ? ca : cb; b.c.push(c[0] * s, c[1] * s, c[2] * s, 1); });
      b.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    face([0, 0, -1], c8(-1, -1, -1), c8(1, -1, -1), c8(1, 1, -1), c8(-1, 1, -1), w, h, ao, 1);
    face([0, 0, 1], c8(1, -1, 1), c8(-1, -1, 1), c8(-1, 1, 1), c8(1, 1, 1), w, h, ao, 1);
    face([-1, 0, 0], c8(-1, -1, 1), c8(-1, -1, -1), c8(-1, 1, -1), c8(-1, 1, 1), d, h, ao, 1);
    face([1, 0, 0], c8(1, -1, -1), c8(1, -1, 1), c8(1, 1, 1), c8(1, 1, -1), d, h, ao, 1);
    face([0, 1, 0], c8(-1, 1, -1), c8(1, 1, -1), c8(1, 1, 1), c8(-1, 1, 1), w, d, 1.06, 1.06);
    if (!o.open) face([0, -1, 0], c8(-1, -1, 1), c8(1, -1, 1), c8(1, -1, -1), c8(-1, -1, -1), w, d, ao * 0.8, ao * 0.8);
    const ink = o.ink ?? this.inkW; if (!ink) return;
    const k = this.hull.p.length / 3, H = this.hull;
    for (const sy of [-1, 1]) for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = c8(sx, sy, sz); this.vert(H, m, [p[0] + sx * ink, p[1] + sy * ink, p[2] + sz * ink], [sx, sy, sz]); }
    for (const [q, r, s, t] of [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7], [3, 2, 1, 0]]) H.i.push(k + q, k + s, k + r, k + q, k + t, k + s);
  }
  /** Parametric surface: f(u, v) for u, v in 0..1. Handles cylinders, lathes, roofs, cloth, terrain. */
  surf(mat: string, nu: number, nv: number, f: (u: number, v: number) => P3, o: Surf = {}) {
    const m = this.local(o, 0, 0, 0), b = this.buf(mat), c = o.color ?? [1, 1, 1], T = o.uv ?? TILE[mat] ?? 1, W = nu + 1, P: P3[] = [], N: P3[] = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { P.push(f(i / nu, j / nv)); N.push([0, 0, 0]); }
    const tri: number[][] = [], nrm = (a: number, e: number, g: number): P3 => { const A = P[a], E = P[e], G = P[g], x1 = E[0] - A[0], y1 = E[1] - A[1], z1 = E[2] - A[2], x2 = G[0] - A[0], y2 = G[1] - A[1], z2 = G[2] - A[2]; return [y1 * z2 - z1 * y2, z1 * x2 - x1 * z2, x1 * y2 - y1 * x2]; };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * W + i; tri.push([a, a + 1, a + W], [a + 1, a + W + 1, a + W]); }
    const cen: P3 = [0, 0, 0]; for (const p of P) { cen[0] += p[0] / P.length; cen[1] += p[1] / P.length; cen[2] += p[2] / P.length; }
    let vote = 0; const side = o.side ?? 'out', tn = tri.map((t) => { const n = nrm(t[0], t[1], t[2]), q = P[t[0]]; vote += typeof side === 'string' ? (n[0] * (q[0] - cen[0]) + n[1] * (q[1] - cen[1]) + n[2] * (q[2] - cen[2])) * (side === 'in' ? -1 : 1) : n[0] * side[0] + n[1] * side[1] + n[2] * side[2]; return n; });
    const sg = vote < 0 ? -1 : 1;
    const live = o.keep ? tri.map((t, k) => { const l = (Math.hypot(...tn[k]) || 1) * sg; return o.keep!(P[t[0]], [tn[k][0] / l, tn[k][1] / l, tn[k][2] / l]); }) : null;
    tri.forEach((t, k) => { for (const q of t) { N[q][0] += tn[k][0] * sg; N[q][1] += tn[k][1] * sg; N[q][2] += tn[k][2] * sg; } });
    if (o.wrap) for (let j = 0; j <= nv; j++) { const a = N[j * W], e = N[j * W + nu]; for (let k = 0; k < 3; k++) a[k] = e[k] = a[k] + e[k]; }
    // Collapsed rows (cone tips, poles) share one normal.
    for (const j of [0, nv]) { const q = P[j * W], r = P[j * W + (nu >> 1)]; if (Math.abs(q[0] - r[0]) + Math.abs(q[1] - r[1]) + Math.abs(q[2] - r[2]) < 1e-5) { const s: P3 = [0, 0, 0]; for (let i = 0; i <= nu; i++) for (let k = 0; k < 3; k++) s[k] += N[j * W + i][k]; for (let i = 0; i <= nu; i++) N[j * W + i] = [s[0], s[1], s[2]]; } }
    for (const n of N) { const l = Math.hypot(n[0], n[1], n[2]) || 1; n[0] /= l; n[1] /= l; n[2] /= l; }
    // Arc lengths give an even texture density.
    const mid = (nv >> 1) * W; let lu = 0, lv = 0; for (let i = 0; i < nu; i++) lu += dist(P[mid + i], P[mid + i + 1]); for (let j = 0; j < nv; j++) lv += dist(P[j * W], P[(j + 1) * W]);
    if (o.wrap) lu = Math.max(1, Math.round(lu / T)) * T;
    const col = (i: number, j: number, k: number): number[] => { const q = o.tint ? o.tint(i / nu, j / nv, P[k]) : c; const s = o.ao !== undefined ? o.ao + (1 - o.ao) * (j / nv) : 1; return [q[0] * s, q[1] * s, q[2] * s, q[3] ?? 1]; };
    const uvAt = (i: number, j: number, k: number) => (o.map ? o.map(i / nu, j / nv, P[k]) : [(i / nu) * lu / T, (j / nv) * lv / T]);
    if (o.flat) tri.forEach((t, k) => {
      if (live && !live[k]) return;
      const l = (Math.hypot(...tn[k]) || 1) * sg, n: P3 = [tn[k][0] / l, tn[k][1] / l, tn[k][2] / l], s = b.p.length / 3;
      for (const q of t) { const i = q % W, j = (q - i) / W; this.vert(b, m, P[q], n); b.u.push(...uvAt(i, j, q)); b.c.push(...col(i, j, q)); }
      sg > 0 ? b.i.push(s, s + 2, s + 1) : b.i.push(s, s + 1, s + 2);
    }); else {
      const s = b.p.length / 3;
      for (let j = 0, k = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, k++) { this.vert(b, m, P[k], N[k]); b.u.push(...uvAt(i, j, k)); b.c.push(...col(i, j, k)); }
      tri.forEach((t, k) => { if (live && !live[k]) return; sg > 0 ? b.i.push(s + t[0], s + t[2], s + t[1]) : b.i.push(s + t[0], s + t[1], s + t[2]); });
    }
    const ink = o.ink ?? this.inkW; if (!ink) return;
    const H = this.hull, h0 = H.p.length / 3; P.forEach((p, k) => this.vert(H, m, [p[0] + N[k][0] * ink, p[1] + N[k][1] * ink, p[2] + N[k][2] * ink], N[k]));
    for (const t of tri) sg > 0 ? H.i.push(h0 + t[0], h0 + t[1], h0 + t[2]) : H.i.push(h0 + t[0], h0 + t[2], h0 + t[1]);
  }
  /** Solid of revolution about Y at x, z. prof = [radius, height] pairs from bottom to top. */
  lathe(mat: string, x: number, y: number, z: number, prof: [number, number][], seg: number, o: Surf = {}) {
    // Doubled points keep profile corners crisp.
    for (let k = 0; k < prof.length - 1; k++) {
      const [r0, y0] = prof[k], [r1, y1] = prof[k + 1]; if (Math.abs(r0 - r1) < 1e-6 && Math.abs(y0 - y1) < 1e-6) continue;
      const slope = y1 - y0, dir = r1 - r0;
      this.at(x, y, z, 0, () => this.surf(mat, seg, 1, (u, v) => { const a = u * Math.PI * 2, r = r0 + (r1 - r0) * v; return [Math.sin(a) * r, y0 + (y1 - y0) * v, Math.cos(a) * r]; }, { wrap: true, ...o, side: Math.abs(slope) < 1e-6 ? [0, dir < 0 ? 1 : -1, 0] : 'out', ao: k === 0 ? o.ao : undefined }));
    }
  }
  cyl(mat: string, x: number, y: number, z: number, r0: number, r1: number, h: number, seg: number, o: Surf = {}) { this.lathe(mat, x, y, z, [[r0, 0], [r1, h], ...(r1 > 0.001 ? [[0, h] as [number, number]] : [])], seg, o); }
  /** Rod between two points. */
  rod(mat: string, a: P3, b: P3, r: number, seg = 6, o: Surf = {}) {
    const d: P3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), y = d.map((v) => v / l) as P3, h: P3 = Math.abs(y[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const x: P3 = cross(h, y), xl = Math.hypot(...x); x[0] /= xl; x[1] /= xl; x[2] /= xl; const z = cross(y, x);
    this.surf(mat, seg, 1, (u, v) => { const t = u * Math.PI * 2, s = Math.sin(t) * r, c = Math.cos(t) * r; return [a[0] + d[0] * v + x[0] * s + z[0] * c, a[1] + d[1] * v + x[1] * s + z[1] * c, a[2] + d[2] * v + x[2] * s + z[2] * c]; }, { wrap: true, ...o });
  }
  /** Ellipsoid, optionally displaced. */
  ball(mat: string, x: number, y: number, z: number, rx: number, ry: number, rz: number, seg: number, o: Surf = {}, disp?: (p: P3) => number) {
    this.at(x, y, z, 0, () => this.surf(mat, seg, Math.max(3, seg >> 1), (u, v) => { const a = (u % 1) * Math.PI * 2, e = (v - 0.5) * Math.PI, n: P3 = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)], k = disp ? disp(n) : 1; return [n[0] * rx * k, n[1] * ry * k, n[2] * rz * k]; }, { wrap: true, ...o, side: 'out' }));
  }
  /** Flat polygon from 3 or 4 points, facing `side`. */
  poly(mat: string, pts: P3[], side: P3, o: Surf = {}) { const [a, b, c, d = c] = pts; this.surf(mat, 1, 1, (u, v) => (v < 0.5 ? (u < 0.5 ? a : b) : u < 0.5 ? d : c), { ink: 0, ...o, side }); }
  /**
   * One arcade bay, centred on x, base at y, wall running along local X with the given depth.
   * ow/oh: opening width and total height; the head is a round arch.
   */
  arch(mat: string, x: number, y: number, z: number, w: number, h: number, d: number, ow: number, oh: number, o: Shape & { seg?: number; voussoirs?: boolean; trim?: RGB } = {}) {
    const pw = (w - ow) / 2, r = ow / 2, spring = Math.max(0.05, oh - r), seg = o.seg ?? 10, c = o.color ?? [1, 1, 1];
    if (pw > 0.01) { this.box(mat, x - w / 2 + pw / 2, y, z, pw, spring, d, o); this.box(mat, x + w / 2 - pw / 2, y, z, pw, spring, d, o); }
    const X = (u: number) => x - w / 2 + u * w, under = (px: number) => { const q = px - x; return Math.abs(q) >= r ? spring : spring + Math.sqrt(Math.max(0, r * r - q * q)); };
    const us: number[] = [0]; if (pw > 0.01) us.push(pw / w); for (let i = 1; i < seg; i++) us.push((pw + r - Math.cos((i / seg) * Math.PI) * r) / w); us.push((w - pw) / w); if (pw > 0.01) us.push(1);
    const n = us.length - 1, at = (u: number) => us[Math.round(u * n)];
    for (const s of [-1, 1]) this.surf(mat, n, 1, (u, v) => { const px = X(at(u)), y0 = under(px); return [px, y + y0 + (h - y0) * v, z + (s * d) / 2]; }, { ...o, side: [0, 0, s], map: (_u, _v, p) => [p[0] / TILE.stone, p[1] / TILE.stone], ink: 0, tint: (_u, v) => mul(c, v < 0.5 ? 0.9 : 1) });
    this.surf(mat, seg, 1, (u, v) => { const a = u * Math.PI; return [x - Math.cos(a) * r, y + spring + Math.sin(a) * r, z + (v - 0.5) * d]; }, { ...o, side: [0, -1, 0], ink: 0, ao: undefined, color: mul(c, 0.72) });
    // Coarse hull: a lintel block carries contour and shadow for the head of the arch.
    const ink = o.ink ?? this.inkW; if (ink) for (let i = 0; i < n; i++) { const xa = X(us[i]), xb = X(us[i + 1]), ya = y + Math.max(under(xa), under(xb)); this.hullBox((xa + xb) / 2, ya, z, xb - xa, y + h - ya, d, ink); }
    if (o.voussoirs) for (let i = 0; i < seg; i++) { const a = ((i + 0.5) / seg) * Math.PI, rr = r + 0.16 * Math.min(1, r); this.box(mat, x - Math.cos(a) * rr, y + spring + Math.sin(a) * rr - 0.17, z, (Math.PI * rr) / seg * 0.94, 0.34 * Math.min(1, r), d + 0.12, { color: mul(o.trim ?? c, 0.92 + ((i * 7) % 5) * 0.045), rz: Math.PI / 2 - a, ink: 0.012 }); }
  }
  hullBox(x: number, y: number, z: number, w: number, h: number, d: number, ink: number) {
    const m = this.local({}, x, y + h / 2, z), H = this.hull, k = H.p.length / 3;
    for (const sy of [-1, 1]) for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) this.vert(H, m, [sx * w / 2, sy * (h / 2 + ink), sz * (d / 2 + ink)], [sx, sy, sz]);
    for (const [q, r, s, t] of [[0, 1, 5, 4], [2, 3, 7, 6], [4, 5, 6, 7], [3, 2, 1, 0]]) H.i.push(k + q, k + s, k + r, k + q, k + t, k + s);
  }
  /** Raw camera-independent quad with given corner normals, for leaf cards. */
  card(mat: string, pts: P3[], uv: [number, number][], nrm: P3, cols: [number, number, number, number][]) {
    const b = this.buf(mat), s = b.p.length / 3; pts.forEach((p, k) => { this.vert(b, this.m, p, nrm); b.u.push(...uv[k]); b.c.push(...cols[k]); }); b.i.push(s, s + 1, s + 2, s, s + 2, s + 3);
  }
  /** Build meshes. mats maps buffer names to materials; `inkMat` draws the hull. */
  build(scene: Scene, mats: Record<string, Material>, inkMat: Material | null, parent: TransformNode | null = null): { meshes: Mesh[]; hull: Mesh | null } {
    const mk = (b: Buf, name: string, mat: Material, full: boolean) => {
      const vd = new VertexData(); vd.positions = new Float32Array(b.p); vd.normals = new Float32Array(b.n); vd.indices = b.p.length / 3 > 65535 ? new Uint32Array(b.i) : new Uint16Array(b.i);
      if (full) { vd.uvs = new Float32Array(b.u); vd.colors = new Float32Array(b.c); }
      const mesh = new Mesh(this.name + '-' + name, scene); vd.applyToMesh(mesh); mesh.material = mat; mesh.parent = parent; mesh.isPickable = false; mesh.hasVertexAlpha = name === 'blob' || name === 'path'; mesh.receiveShadows = full; mesh.computeWorldMatrix(true); mesh.freezeWorldMatrix(); mesh.doNotSyncBoundingInfo = true; return mesh;
    };
    const meshes: Mesh[] = []; for (const [k, b] of this.bufs) { if (!b.i.length) continue; if (!mats[k]) throw new Error('no material ' + k); meshes.push(mk(b, k, mats[k], true)); }
    const hull = inkMat && this.hull.i.length ? mk(this.hull, 'hull', inkMat, false) : null;
    // Outside every camera's mask, yet still drawn by the shadow map, which ignores masks for explicit lists.
    if (hull) hull.layerMask = 0x10000000; this.bufs.clear(); this.hull = new Buf();
    return { meshes, hull };
  }
}
const dist = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// ---------- soft glow sprites: lanterns, motes, spray ----------
Effect.ShadersStore['aeHaloVertexShader'] = `precision highp float; attribute vec3 position; attribute vec2 uv; attribute vec4 color; attribute vec4 tangent; uniform mat4 world,view,projection; uniform float uT; varying vec2 vU; varying vec3 vC;
void main(){ vec3 p=position; float ph=tangent.w; float m=tangent.z;
  p+=m*vec3(sin(uT*.31+ph*6.)*1.6,mod(uT*.35+ph*7.,6.)-1.,cos(uT*.27+ph*9.)*1.6);
  vec4 v=view*world*vec4(p,1.); float f=1.-.16*color.a*(sin(uT*9.+ph*40.)*.5+sin(uT*23.+ph*17.)*.5); f*=mix(1.,.5+.5*sin(uT*1.7+ph*30.),min(m,1.));
  v.xy+=(uv*2.-1.)*tangent.x; v.z-=tangent.y; gl_Position=projection*v; vU=uv*2.-1.; vC=color.rgb*f; }`;
Effect.ShadersStore['aeHaloFragmentShader'] = `precision highp float; varying vec2 vU; varying vec3 vC; uniform float uI; void main(){ float r=length(vU); float a=max(0.,1.-r); a=a*a*.55+pow(a,7.)*.9; gl_FragColor=vec4(vC*a*uI,1.); }`;
/** Additive billboards in one draw. drift > 0 makes a wandering mote. */
export class Halos {
  private p: number[] = []; private u: number[] = []; private c: number[] = []; private t: number[] = []; private i: number[] = [];
  mesh!: Mesh; mat!: ShaderMaterial;
  add(x: number, y: number, z: number, size: number, col: RGB, flicker = 1, drift = 0, pull = 0.15) {
    const s = this.p.length / 3, ph = (Math.sin(x * 12.9 + z * 78.2 + y * 3.1) * 43758.5) % 1;
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { this.p.push(x, y, z); this.u.push(a, b); this.c.push(...col, flicker); this.t.push(size, pull, drift, Math.abs(ph)); }
    this.i.push(s, s + 1, s + 2, s, s + 2, s + 3);
  }
  build(scene: Scene, name: string, intensity = 1, parent: TransformNode | null = null) {
    const vd = new VertexData(); vd.positions = this.p; vd.uvs = this.u; vd.colors = this.c; vd.tangents = this.t; vd.indices = this.i;
    this.mesh = new Mesh(name, scene); this.mesh.parent = parent; vd.applyToMesh(this.mesh);
    this.mat = new ShaderMaterial(name, scene, 'aeHalo', { attributes: ['position', 'uv', 'color', 'tangent'], uniforms: ['world', 'view', 'projection', 'uT', 'uI'], needAlphaBlending: true });
    this.mat.alphaMode = 1; this.mat.backFaceCulling = false; this.mat.disableDepthWrite = true; this.mat.setFloat('uI', intensity); this.mat.setFloat('uT', 0);
    this.mesh.material = this.mat; this.mesh.isPickable = false; this.mesh.alwaysSelectAsActiveMesh = true; this.mesh.freezeWorldMatrix(); return this;
  }
  update(t: number) { this.mat.setFloat('uT', t); }
  dispose() { this.mesh.dispose(); this.mat.dispose(); }
}

// ---------- falling water ----------
Effect.ShadersStore['aeFallVertexShader'] = `precision highp float; attribute vec3 position; attribute vec2 uv; attribute vec4 color; uniform mat4 world,viewProjection; uniform vec3 uCam; varying vec2 vU; varying vec4 vC; varying float vD;
void main(){ vU=uv; vC=color; vec4 w=world*vec4(position,1.); vD=length(w.xyz-uCam); gl_Position=viewProjection*w; }`;
Effect.ShadersStore['aeFallFragmentShader'] = `precision highp float; varying vec2 vU; varying vec4 vC; varying float vD; uniform sampler2D tex; uniform float uT,uFog; uniform vec3 uFogC,uDeep,uLight;
void main(){ float s=vC.g; vec2 u=vec2(vU.x,vU.y+uT*s); float a=texture2D(tex,u*vec2(1.,.5)).r*.6+texture2D(tex,u*vec2(2.3,.9)+vec2(.3,uT*s*.4)).r*.5;
  float l=smoothstep(.28,.85,a+vC.b*.35); vec3 c=mix(uDeep,uLight,floor(l*4.+.5)/4.*.5+l*.5);
  float e=1.-exp(-pow(vD*uFog,2.)); c=mix(c,uFogC,e); float al=vC.a*mix(smoothstep(.12,.5,a+vC.r),1.,vC.r); gl_FragColor=vec4(c,al); }`;
export function fallMaterial(scene: Scene, tex: Texture, deep = '#7fb6c4', light = '#fffdf2'): ShaderMaterial {
  const m = new ShaderMaterial('fall', scene, 'aeFall', { attributes: ['position', 'uv', 'color'], uniforms: ['world', 'viewProjection', 'uCam', 'uT', 'uFog', 'uFogC', 'uDeep', 'uLight'], samplers: ['tex'], needAlphaBlending: true });
  m.setTexture('tex', tex); m.setColor3('uDeep', Color3.FromHexString(deep)); m.setColor3('uLight', Color3.FromHexString(light)); m.setColor3('uFogC', scene.fogColor); m.setFloat('uFog', scene.fogDensity); m.setFloat('uT', 0); m.setVector3('uCam', Vector3.Zero()); m.backFaceCulling = false; m.disableDepthWrite = true; return m;
}

/** Vertex-colour alpha is how far a vertex swings: leaves, grass, cloth. */
export const windClock = { t: 0 };
export class WindPlugin extends MaterialPluginBase {
  constructor(m: Material, public amp = 0.12) { super(m, 'Wind', 210, { WIND: false }); this._enable(true); }
  override prepareDefines(d: MaterialDefines) { (d as any).WIND = true; }
  override getClassName() { return 'WindPlugin'; }
  override getUniforms() { return { ubo: [{ name: 'windT', size: 2, type: 'vec2' }], vertex: '#ifdef WIND\nuniform vec2 windT;\n#endif' }; }
  override bindForSubMesh(u: UniformBuffer) { u.updateFloat2('windT', windClock.t, this.amp); }
  override getCustomCode(type: string) {
    return type !== 'vertex' ? null : { CUSTOM_VERTEX_UPDATE_WORLDPOS: `
#if defined(WIND) && defined(VERTEXCOLOR)
  { // Gusts roll across the land as broad bands: things lean downwind, dip, then flutter back.
    float wk=color.a*windT.y; vec2 wd=vec2(.82,.57); float wa=dot(worldPos.xz,wd), wb=dot(worldPos.xz,vec2(-.57,.82));
    float wg=.5+.5*sin(wa*.17-windT.x*1.35+1.6*sin(wb*.06+windT.x*.13)); wg*=wg*(.55+.45*sin(wa*.043-windT.x*.31+wb*.03));
    float wf=sin(windT.x*(2.3+wg*2.)+worldPos.x*1.7+worldPos.z*1.3+worldPos.y); float wl=.28+1.75*wg+wf*(.16+.3*wg);
    worldPos.xz+=wk*wl*wd+wk*.22*vec2(-wd.y,wd.x)*sin(windT.x*2.9+wa*2.1); worldPos.y-=wk*wl*wl*.16; }
#endif` };
  }
}
/** One small model drawn many times. */
export class Stamp {
  private m: number[] = []; private c: number[] = []; meshes: Mesh[] = []; data!: Float32Array;
  constructor(public kit: Kit) {}
  add(x: number, y: number, z: number, yaw: number, sx = 1, sy = sx, sz = sx, tint: RGB = [1, 1, 1], pitch = 0, roll = 0) { this.m.push(...Matrix.Scaling(sx, sy, sz).multiply(Matrix.RotationYawPitchRoll(yaw, pitch, roll)).multiply(Matrix.Translation(x, y, z)).asArray()); this.c.push(...tint, 1); return this; }
  get count() { return this.m.length / 16; }
  /** Where the copies stand: place, turn, width, height, tint. */
  spots() { const o: { x: number; y: number; z: number; ry: number; s: number; sy: number; c: [number, number, number] }[] = []; for (let k = 0; k < this.count; k++) { const m = this.m, i = k * 16; o.push({ x: m[i + 12], y: m[i + 13], z: m[i + 14], ry: Math.atan2(-m[i + 2], m[i]), s: Math.hypot(m[i], m[i + 1], m[i + 2]), sy: Math.hypot(m[i + 4], m[i + 5], m[i + 6]), c: [this.c[k * 4], this.c[k * 4 + 1], this.c[k * 4 + 2]] }); } return o; }
  build(scene: Scene, mats: Record<string, Material>, parent: TransformNode | null, dynamic = false) {
    if (!this.m.length) return this;
    this.meshes = this.kit.build(scene, mats, null, parent).meshes; this.data = new Float32Array(this.m); const col = new Float32Array(this.c);
    for (const q of this.meshes) { q.thinInstanceSetBuffer('matrix', this.data, 16, !dynamic); q.thinInstanceSetBuffer('color', col, 4, true); q.alwaysSelectAsActiveMesh = dynamic; if (!dynamic) { q.doNotSyncBoundingInfo = false; q.thinInstanceRefreshBoundingInfo(); } }
    return this;
  }
  flush() { for (const q of this.meshes) q.thinInstanceBufferUpdated('matrix'); }
}

/** Material for shadow hulls; both sides cast so open sheets such as awnings work too. */
export function hullMaterial(scene: Scene): StandardMaterial { const m = new StandardMaterial('shadowHull', scene); m.disableLighting = true; m.backFaceCulling = false; return m; }
export { VertexBuffer };

// ---------- light sheets: portal, barrier, pillar, sun shafts ----------
Effect.ShadersStore['aeVeilVertexShader'] = `precision highp float; attribute vec3 position; attribute vec2 uv; attribute vec4 color; uniform mat4 world,viewProjection; varying vec2 vU; varying vec4 vC; varying vec3 vP;
void main(){ vec4 w=world*vec4(position,1.); vU=uv; vC=color; vP=w.xyz; gl_Position=viewProjection*w; }`;
Effect.ShadersStore['aeVeilFragmentShader'] = `precision highp float; varying vec2 vU; varying vec4 vC; varying vec3 vP; uniform float uT,uOn; uniform vec3 uCam;
float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+1.),f.x),f.y); }
float hexE(vec2 p){ p.x*=1.1547; p.y+=mod(floor(p.x),2.)*.5; p=abs(fract(p)-.5); return abs(max(p.x*1.5+p.y,p.y*2.)-1.); }
void main(){ float m=vC.a*4.; vec3 c=vec3(0.);
  if(m<.5){ vec2 p=vU*2.-1.; p.y*=1.35; float r=length(p),a=atan(p.y,p.x); vec2 q=vec2(sin(a)*1.6+log(r+.12)*2.2+uT*.35,cos(a)*1.6+r*3.-uT*.5); float n=ns(q*vec2(2.5,1.6))*.6+ns(q*vec2(5.,3.3)+7.)*.4;
    float l=smoothstep(.35,.95,n)*.75+.18; l+=smoothstep(.45,0.,r)*.55; c=mix(vec3(.05,.34,.85),vec3(.75,.98,1.),clamp(l,0.,1.))*(.45+l*.75); }
  else if(m<1.5){ vec2 p=vU*vec2(9.,5.2); float e=1.-smoothstep(.02,.16,hexE(p)); float n=ns(p*.8+vec2(uT*.4,-uT*.9)); float ed=smoothstep(0.,.10,vU.x)*smoothstep(1.,.90,vU.x); float base=pow(1.-vU.y,2.2);
    c=vC.rgb*(e*(.25+n*.9)+n*.22+base*.8+pow(1.-abs(fract(vU.y*1.5-uT*.25)-.5)*2.,14.)*.4)*ed*smoothstep(1.,.6,vU.y); }
  else if(m<2.5){ float s=ns(vec2(vU.x*22.,vU.y*5.-uT*.9)); float up=pow(1.-vU.y,1.3); vec3 fn=normalize(cross(dFdx(vP),dFdy(vP))); float fc=abs(dot(fn,normalize(vP-uCam))); c=vC.rgb*(.10+s*s*.5)*up*fc*fc*smoothstep(0.,.004,vU.y); }
  else { float x=1.-abs(vU.x*2.-1.); float n=.65+.35*ns(vec2(vU.x*5.+uT*.07,vP.x*.1)); float near=smoothstep(2.5,9.,length(vP-uCam)); c=vC.rgb*x*x*n*smoothstep(0.,.25,vU.y)*smoothstep(1.,.55,vU.y)*near; }
  gl_FragColor=vec4(c*uOn,1.); }`;
export function veilMaterial(scene: Scene): ShaderMaterial {
  const m = new ShaderMaterial('veil', scene, 'aeVeil', { attributes: ['position', 'uv', 'color'], uniforms: ['world', 'viewProjection', 'uT', 'uOn', 'uCam'], needAlphaBlending: true });
  m.alphaMode = 1; m.backFaceCulling = false; m.disableDepthWrite = true; m.setFloat('uT', 0); m.setFloat('uOn', 1); m.setVector3('uCam', Vector3.Zero()); return m;
}
/** Colour alpha for each veil look. */
export const VEIL = { portal: 0, barrier: 0.25, pillar: 0.5, shaft: 0.75 };
