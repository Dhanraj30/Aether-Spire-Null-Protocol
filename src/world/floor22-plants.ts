import { drawLeaf } from './tree-tex';
import { BoundingInfo, Constants, Material, Matrix, Mesh, Quaternion, RawTexture, Texture, Vector3, type Scene } from '@babylonjs/core';
import { Geo, hex, lerp, mix3, rng, type Bag, type P, type RGB } from './floor22geo';

/** Broad leaves, ferns, shrubs and mushrooms for the Hushwood, plus region-grouped instancing. */
type Ctx = CanvasRenderingContext2D;
const css = (r: number, g: number, b: number, a = 1) => `rgba(${[r, g, b].map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255)).join(',')},${a})`;
/** Atlas, 2 x 2: birch leaves (top left), fern frond (top right), berry shrub (bottom left), knotted net (bottom right). */
export function woodlandTex(scene: Scene, pic: ImageBitmap | null = null): RawTexture {
  const s = 1024, h = 512, cv = document.createElement('canvas'); cv.width = cv.height = s; const c = cv.getContext('2d', { willReadFrequently: true })! as Ctx, r = rng(404);
  const leaf = (x: number, y: number, a: number, L: number, w: number, col: string) => { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = col; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(L * 0.35, -w, L, 0); c.quadraticCurveTo(L * 0.35, w, 0, 0); c.fill(); c.restore(); };
  const cell = (x: number, y: number, f: () => void) => { c.save(); c.beginPath(); c.rect(x + 4, y + 4, h - 8, h - 8); c.clip(); c.translate(x, y); f(); c.restore(); };
  cell(0, 0, () => { c.strokeStyle = css(0.5, 0.42, 0.34); for (let k = 0; k < 9; k++) { const a = r() * 6.28; c.lineWidth = 5; c.beginPath(); c.moveTo(h / 2, h / 2); c.lineTo(h / 2 + Math.cos(a) * 190, h / 2 + Math.sin(a) * 190); c.stroke(); }
    for (let k = 0; k < 330; k++) { const a = r() * 6.28, d = Math.sqrt(r()) * 212, v = 0.5 + k / 330 * 0.42 + r() * 0.1; leaf(h / 2 + Math.cos(a) * d, h / 2 + Math.sin(a) * d, r() * 6.28, 34 + r() * 18, 14 + r() * 5, css(v * 0.94, v, v * 0.7)); } });
  drawLeaf(c, pic, 0, 0, 0, h);
  cell(h, 0, () => { c.fillStyle = css(0.62, 0.6, 0.4); c.beginPath(); c.moveTo(h / 2 - 7, h); c.lineTo(h / 2, 10); c.lineTo(h / 2 + 7, h); c.fill(); for (let k = 0; k < 19; k++) { const f = k / 18, y = h - 26 - f * (h - 50), w = Math.sin((f * 0.84 + 0.16) * Math.PI) * h * 0.46 + 10, v = 0.55 + f * 0.36; for (const e of [-1, 1]) { const a = -Math.PI / 2 + e * (1.28 - f * 0.45), q = 11 * (1 - f * 0.45); leaf(h / 2, y + (e > 0 ? 7 : 0), a, w, q + 3, css(v * 0.8, v * 0.88, v * 0.62)); leaf(h / 2, y + (e > 0 ? 5 : -2), a, w * 0.96, q - 2, css(v * 0.92, v * 1.04, v * 0.7)); } } });
  cell(0, h, () => { for (let k = 0; k < 26; k++) { const a = -Math.PI / 2 + (r() - 0.5) * 2, L = h * (0.4 + r() * 0.42), x = h / 2 + (r() - 0.5) * 120; c.strokeStyle = css(0.45, 0.36, 0.3); c.lineWidth = 4; c.beginPath(); c.moveTo(x, h - 4); c.lineTo(x + Math.cos(a) * L, h - 4 + Math.sin(a) * L); c.stroke(); for (let q = 3; q < 15; q++) { const t = q / 15, v = 0.5 + t * 0.4 + r() * 0.12; for (const e of [-1, 1]) leaf(x + Math.cos(a) * L * t, h - 4 + Math.sin(a) * L * t, a + e * (0.7 + r() * 0.5), 34, 11, css(v * 0.86, v, v * 0.72)); }
      if (k % 2) for (let q = 0; q < 3; q++) { const t = 0.4 + r() * 0.5; c.fillStyle = css(0.42, 0.44, 0.82); c.beginPath(); c.arc(x + Math.cos(a) * L * t + 8, h - 4 + Math.sin(a) * L * t + 6, 7, 0, 7); c.fill(); } } });
  cell(h, h, () => { c.strokeStyle = css(0.9, 0.86, 0.74); c.lineWidth = 5; for (let k = -12; k < 26; k++) { for (const e of [-1, 1]) { c.beginPath(); c.moveTo(k * 40, 0); c.lineTo(k * 40 + e * h, h); c.stroke(); } } });
  const d = c.getImageData(0, 0, s, s).data, out = new Uint8Array(s * s * 4), m = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], cl = (x: number, y: number) => (x >= h ? 1 : 0) + (y >= h ? 2 : 0);
  for (let y = 0; y < s; y += 2) for (let x = 0; x < s; x += 2) { const k = (y * s + x) * 4; if (d[k + 3] > 200) { const q = m[cl(x, y)]; q[0] += d[k]; q[1] += d[k + 1]; q[2] += d[k + 2]; q[3]++; } }
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const i = (y * s + x) * 4, o = ((s - 1 - y) * s + x) * 4, a = d[i + 3] / 255, q = m[cl(x, y)]; for (let k = 0; k < 3; k++) out[o + k] = d[i + k] * a + q[k] / q[3] * (1 - a); out[o + 3] = d[i + 3]; }
  const t = new RawTexture(out, s, s, Constants.TEXTUREFORMAT_RGBA, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE); t.anisotropicFilteringLevel = 8; t.hasAlpha = true; t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE; return t;
}
export const cellUV = (cx: 0 | 1, top: boolean): [number, number][] => { const u = cx * 0.5 + 0.008, v = (top ? 0.5 : 0) + 0.008; return [[u, v], [u + 0.484, v], [u + 0.484, v + 0.484], [u, v + 0.484]]; };

export interface Spot { x: number; y: number; z: number; s: number; ry: number; tilt?: number; c?: RGB }
export interface Batch { mesh: Mesh; x: number; z: number; r: number; far: number; cast?: boolean }
/** Splits instances by region, so each region is culled by the view and by distance on its own. */
export function planted(bag: Bag, src: Mesh, at: Spot[], region: (x: number, z: number) => number, o: { cast?: boolean; receive?: boolean; far?: number; pad?: number } = {}): Batch[] {
  const by = new Map<number, Spot[]>(); for (const p of at) { const k = region(p.x, p.z); const l = by.get(k); if (l) l.push(p); else by.set(k, [p]); }
  if (!by.size) { src.setEnabled(false); src.isVisible = false; bag.add(src); return []; }
  const out: Batch[] = [], t = new Matrix(), q = new Quaternion(), s = new Vector3(), v = new Vector3(), e = src.getBoundingInfo().boundingBox, reach = Math.max(e.maximum.x, e.maximum.z, -e.minimum.x, -e.minimum.z);
  // Copies come first: instance buffers live in the geometry, so every copy needs its own before any are filled.
  const own = [...by.keys()].map((k, n) => { const m = n ? src.clone(src.name + '#' + k) : src; if (n) m.makeGeometryUnique(); return m; }); let n0 = 0;
  for (const l of by.values()) {
    const m = own[n0++], mx = new Float32Array(l.length * 16), col = new Float32Array(l.length * 4); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9;
    l.forEach((i, n) => { s.setAll(i.s); Quaternion.RotationYawPitchRollToRef(i.ry, i.tilt ?? 0, 0, q); v.set(i.x, i.y, i.z); Matrix.ComposeToRef(s, q, v, t); t.copyToArray(mx, n * 16); const c = i.c ?? [1, 1, 1]; col.set([c[0], c[1], c[2], 1], n * 4); x0 = Math.min(x0, i.x); x1 = Math.max(x1, i.x); z0 = Math.min(z0, i.z); z1 = Math.max(z1, i.z); y0 = Math.min(y0, i.y); y1 = Math.max(y1, i.y + e.maximum.y * i.s); });
    m.thinInstanceSetBuffer('matrix', mx, 16, true); m.thinInstanceSetBuffer('color', col, 4, true);
    const pad = reach * 1.4 + (o.pad ?? 0.6); m.setBoundingInfo(boundsOf(x0 - pad, y0 - 1, z0 - pad, x1 + pad, y1 + 1, z1 + pad)); m.doNotSyncBoundingInfo = true; m.freezeWorldMatrix(); m.isPickable = false; m.receiveShadows = o.receive ?? false; bag.add(m);
    out.push({ mesh: m, x: (x0 + x1) / 2, z: (z0 + z1) / 2, r: Math.hypot(x1 - x0, z1 - z0) / 2, far: o.far ?? 1e9, cast: o.cast });
  }
  if (!at.length) src.dispose(); return out;
}
const boundsOf = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => new BoundingInfo(new Vector3(x0, y0, z0), new Vector3(x1, y1, z1));

/** Birch: white, leaning, with airy yellow-green crowns. One mesh for the bark, one for the leaves. */
export function birch(scene: Scene, bark: Material, leaf: Material): { trunk: Mesh; crown: Mesh } {
  const r = rng(61), T = new Geo(), C = new Geo(), H = 11, uv = cellUV(0, true); T.uv = 0.6; const white = hex('#e9e6dc'), dark = hex('#4c4541'), ax = (t: number): P => [Math.sin(t * 2.2) * 0.55, t * H, Math.sin(t * 3.1) * 0.35];
  T.sheet(8, 16, (u, v) => { const c = ax(v), g = u * 6.2832, q = 0.19 * (1 - v * 0.82) * (1 + Math.pow(1 - v, 12) * 0.8); return [c[0] + Math.cos(g) * q, c[1] - 0.2, c[2] + Math.sin(g) * q]; }, (p) => { const c = ax(Math.max(0, (p[1] + 0.2) / H)); return [p[0] - c[0], 0, p[2] - c[2]]; }, { loop: true, uv: (u, v) => [u * 1.2, v * H * 0.4], col: (p) => mix3(white, dark, 1 - Math.min(1, (p[1] + 0.3) * 0.8)) });
  for (let k = 0; k < 11; k++) { const t = 0.3 + k / 11 * 0.62, a = ax(t), g = k * 2.4, L = 2.3 * (1.15 - t) + 0.4, b: P = [a[0] + Math.cos(g) * L, a[1] + L * 0.75, a[2] + Math.sin(g) * L]; T.tint('#b9b2a4').beam(a, b, 0.045, 4, 0.015, false);
    for (let q = 0; q < 4; q++) { const f = 0.45 + q * 0.22, o: P = [lerp(a[0], b[0], f) + (r() - 0.5) * 0.7, lerp(a[1], b[1], f) + (r() - 0.4) * 0.5, lerp(a[2], b[2], f) + (r() - 0.5) * 0.7], w = 0.85 + r() * 0.5, y = r() * 6.28, p = (r() - 0.5) * 1.3, X: P = [Math.cos(y) * w, 0, Math.sin(y) * w], Y: P = [Math.sin(y) * Math.sin(p) * w, Math.cos(p) * w, -Math.cos(y) * Math.sin(p) * w];
      const pt = (e: number, f2: number): P => [o[0] + X[0] * e + Y[0] * f2, o[1] + X[1] * e + Y[1] * f2, o[2] + X[2] * e + Y[2] * f2], pts = [pt(-1, -1), pt(1, -1), pt(1, 1), pt(-1, 1)], up = pts.map((z): P => { const d: P = [z[0] - ax(t)[0], z[1] - H * 0.55 + 2, z[2] - ax(t)[2]], l = Math.hypot(...d) || 1; return [d[0] / l, d[1] / l * 0.7 + 0.3, d[2] / l]; }), sun = 0.8 + r() * 0.35, lo = hex('#7d9b45', sun), hi = hex('#c5cf68', sun); C.face(pts, up, uv, [lo, lo, hi, hi]); } }
  return { trunk: T.build('birchT', bark, scene), crown: C.build('birchC', leaf, scene) };
}
/** Fern: arching fronds in a shuttlecock. */
export function fern(scene: Scene, mat: Material): Mesh {
  const G = new Geo(), r = rng(12), n = 9, u0 = 0.508, v0 = 0.508, lo = hex('#456f3d'), hi = hex('#a9c865');
  for (let k = 0; k < n; k++) { const g = k / n * 6.283 + r() * 0.4, L = 0.75 + r() * 0.35, up = 0.62 + r() * 0.25, w = 0.21, dx = Math.cos(g), dz = Math.sin(g), at = (t: number, e: number): P => { const o = 0.04 + t * L, y = Math.sin(t * 1.95) * up; return [dx * o - dz * e * w, y - Math.abs(e) * 0.05, dz * o + dx * e * w]; };
    for (let q = 0; q < 3; q++) { const a = q / 3, b = (q + 1) / 3, N = (t: number): P => { const l = Math.hypot(1, t * 0.8); return [dx * t * 0.8 / l, 1 / l, dz * t * 0.8 / l]; }, A = mix3(lo, hi, a), B = mix3(lo, hi, b); G.face([at(a, -1), at(a, 1), at(b, 1), at(b, -1)], [N(a), N(a), N(b), N(b)], [[u0, v0 + a * 0.484], [u0 + 0.484, v0 + a * 0.484], [u0 + 0.484, v0 + b * 0.484], [u0, v0 + b * 0.484]], [A, A, B, B]); } }
  return G.build('fern22b', mat, scene);
}
/** Low berry shrub: crossed cards leaning outward. */
export function shrub(scene: Scene, mat: Material): Mesh {
  const G = new Geo(), uv = cellUV(0, false), lo = hex('#3f6240'), hi = hex('#8fb05a');
  for (let k = 0; k < 7; k++) { const g = k / 7 * 6.283, dx = Math.cos(g), dz = Math.sin(g), w = 0.62, o = 0.16, h = 0.86, l = 0.42; G.face([[dx * o + dz * w, 0, dz * o - dx * w], [dx * o - dz * w, 0, dz * o + dx * w], [dx * (o + l) - dz * w, h, dz * (o + l) + dx * w], [dx * (o + l) + dz * w, h, dz * (o + l) - dx * w]], [[dx * 0.3, 0.95, dz * 0.3], [dx * 0.3, 0.95, dz * 0.3], [dx * 0.5, 0.86, dz * 0.5], [dx * 0.5, 0.86, dz * 0.5]], uv, [lo, lo, hi, hi]); }
  return G.build('shrub22', mat, scene);
}
/** A family of mushrooms. */
export function mushrooms(scene: Scene, name: string, mat: Material, cap: RGB, under: RGB, stem: RGB, seed: number): Mesh {
  const G = new Geo(), r = rng(seed);
  for (let k = 0; k < 5; k++) { const x = (r() - 0.5) * 0.5, z = (r() - 0.5) * 0.5, s = 0.55 + r() * 0.75, h = 0.17 * s, q = 0.1 * s; G.tint(stem).lathe(x, -0.03, z, [[q * 0.32, 0], [q * 0.2, h * 0.6], [q * 0.26, h + 0.03]], 6).tint(under).lathe(x, h, z, [[q * 0.2, 0], [q * 0.98, 0.005]], 8); G.lathe(x, h, z, [[q, 0], [q * 1.04, q * 0.22], [q * 0.78, q * 0.62], [q * 0.35, q * 0.82], [0, q * 0.86]], 9, { col: (_p, n, u) => mix3(mix3(cap, [1, 1, 0.95], Math.sin(u * 40 + k) > 0.8 && n[1] > 0.3 ? 0.55 : 0), [1, 1, 1], Math.max(0, n[1] - 0.8)) }); }
  return G.build(name, mat, scene);
}
/** Glass float on a cord. The origin is the knot at the top, so the wind swings it. */
export function floatGlass(scene: Scene, mat: Material): Mesh {
  const G = new Geo(), L = 0.75, q = 0.13; G.tint('#cbb894').beam([0, 0, 0], [0, -L, 0], 0.008, 3, 0.008, false);
  G.sheet(10, 7, (u, v) => { const g = u * 6.2832, e = (v - 0.5) * Math.PI; return [Math.cos(g) * Math.cos(e) * q, -L - q + Math.sin(e) * q, Math.sin(g) * Math.cos(e) * q]; }, (p) => [p[0], p[1] + L + q, p[2]], { loop: true, col: (_p, n) => { const hi = Math.max(0, n[0] * 0.6 + n[1] * 0.6 - n[2] * 0.4 - 0.62) * 2.6, k = 0.42 + 0.35 * (0.5 - n[1] * 0.5); return [Math.min(1.2, 0.30 * k + hi), Math.min(1.2, 0.95 * k + hi), Math.min(1.2, 0.86 * k + hi)]; } });
  G.tint('#d9c79c'); for (const e of [0, 1]) { const ring: P[] = []; for (let k = 0; k <= 8; k++) { const g = k / 8 * 6.283; ring.push(e ? [Math.cos(g) * q * 1.03, -L - q + Math.sin(g) * q * 1.03, 0] : [0, -L - q + Math.sin(g) * q * 1.03, Math.cos(g) * q * 1.03]); } G.tube(ring, 0.008, 3); }
  return G.build('float22', mat, scene);
}
