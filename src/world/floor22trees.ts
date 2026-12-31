import { Material, Matrix, Mesh, Quaternion, Scene, Vector3 } from '@babylonjs/core';
import { Geo, hex, lerp, mix3, rng, type Bag, type P, type RGB } from './floor22geo';

export interface Plant { x: number; y: number; z: number; s: number; ry: number; tilt?: number }
export function scatter(bag: Bag, m: Mesh, at: Plant[], o: { cast?: boolean; receive?: boolean } = {}): Mesh {
  const b = new Float32Array(at.length * 16), t = new Matrix(), q = new Quaternion(), s = new Vector3(), p = new Vector3();
  at.forEach((i, k) => { s.setAll(i.s); Quaternion.RotationYawPitchRollToRef(i.ry, i.tilt ?? 0, 0, q); p.set(i.x, i.y, i.z); Matrix.ComposeToRef(s, q, p, t); t.copyToArray(b, k * 16); });
  // Without copies the pattern itself would be drawn, at the centre of the world.
  if (!b.length) { m.setEnabled(false); m.isVisible = false; }
  m.thinInstanceSetBuffer('matrix', b, 16, true); m.alwaysSelectAsActiveMesh = true; m.receiveShadows = o.receive ?? false; bag.add(m); if (o.cast) bag.cast(m); return m;
}

/**
 * Hand-shaped conifers, 1 unit tall per metre given.
 * kind 0: narrow spruce, 1: broad fir with sweeping skirts, 2: tall lake pine with a bare trunk and tiered crown,
 * 3: ancient pine of the deep wood, 4: young spruce, green to the ground.
 */
export function conifer(scene: Scene, kind: 0 | 1 | 2 | 3 | 4, bark: Material, leaf: Material): { trunk: Mesh; crown: Mesh; h: number } {
  const r = rng(100 + kind * 7), H = [17, 20, 25, 32, 6.4][kind], y0 = [2.6, 3.4, 9.5, 11.5, 0.4][kind], R = [3.3, 5.4, 4.9, 6.4, 1.9][kind], tiers = [13, 13, 9, 11, 9][kind], tall = kind === 2 || kind === 3;
  const lean = [0, 0.3, 1.1, 1.4, 0.1][kind], ax = (y: number): P => [Math.sin(y / H * 1.7) * lean, y, Math.sin(y / H * 2.6) * lean * 0.6];
  const T = new Geo(); T.uv = 0.35; const r0 = [0.38, 0.52, 0.55, 0.92, 0.09][kind];
  T.sheet(13, 11, (u, v) => { const y = v * H * 0.96, g = u * Math.PI * 2, c = ax(y), root = Math.pow(1 - v, 14) * (0.9 + 0.5 * Math.sin(g * 5)), q = r0 * (1 - v * 0.93) * (1 + root); return [c[0] + Math.cos(g) * q, y - 0.25, c[2] + Math.sin(g) * q]; },
    (p) => { const c = ax(p[1]); return [p[0] - c[0], 0, p[2] - c[2]]; }, { loop: true, uv: (u, v) => [u * Math.max(1, Math.round(r0 * 4.4)), v * H * 0.55], col: (p) => mix3(hex('#a98a70'), hex('#6f5a50'), Math.min(1, p[1] / y0 * 0.8)) });
  if (tall) { T.tint('#6b5348'); for (let k = 0; k < 7; k++) { const y = 3.5 + k * 0.95, g = r() * 6.3, c = ax(y); T.beam(c, [c[0] + Math.cos(g) * 1.1, y + 0.1 - r() * 0.4, c[2] + Math.sin(g) * 1.1], 0.06, 4, 0.02, false); } }
  const C = new Geo(), dark = hex('#3f7060'), mid = hex('#548553'), tip = hex('#96b45c');
  for (let k = 0; k < tiers; k++) {
    const f = k / (tiers - 1), y = lerp(y0, H * 0.965, Math.pow(f, 0.92)), prof = tall ? Math.sin(Math.min(1, 0.32 + f * 0.72) * Math.PI) * 0.95 + 0.12 : Math.pow(1 - f, kind ? 0.82 : 0.9) + 0.045;
    const len = R * prof * (k % 2 ? 0.92 : 1.05), n = Math.max(4, Math.round((kind === 1 ? 9 : 8) * (0.55 + prof * 0.55))), off = r() * 6;
    for (let b = 0; b < n; b++) {
      const g = off + b / n * Math.PI * 2 + (r() - 0.5) * 0.35, L = len * (0.8 + r() * 0.38), w = L * (0.42 + r() * 0.1) + 0.3, droop = L * ([0.42, 0.46, 0.2, 0.3, 0.36][kind] + r() * 0.12) * (1 - f * 0.55), c = ax(y), yy = y + (r() - 0.5) * 0.5;
      const dx = Math.cos(g), dz = Math.sin(g), sun = 0.85 + r() * 0.28;
      const pt = (t: number, e: number): P => { const o = 0.05 + t * L, lift = Math.sin(t * Math.PI * 0.8) * L * 0.13; return [c[0] + dx * o - dz * e * w, yy + lift - droop * t * t + (t > 0.8 ? L * 0.05 : 0) - Math.abs(e) * w * 0.42, c[2] + dz * o + dx * e * w]; };
      const nor = (t: number, e: number): P => [dx * (0.35 + t * 0.55) - dz * e * 0.5, 0.75, dz * (0.35 + t * 0.55) + dx * e * 0.5];
      const col = (t: number): RGB => { const q = t < 0.5 ? mix3(dark, mid, t * 2) : mix3(mid, tip, (t - 0.5) * 2); const s = sun * (0.8 + f * 0.3); return [q[0] * s, q[1] * s, q[2] * s]; };
      const ts = [0, 0.5, 1];
      for (let q = 0; q < 2; q++) for (const sd of [-1, 1]) { const a = ts[q], z = ts[q + 1]; const N = [nor(a, 0), nor(z, 0), nor(z, sd), nor(a, sd)].map((m): P => { const l = Math.hypot(...m); return [m[0] / l, m[1] / l, m[2] / l]; });
        C.face([pt(a, 0), pt(z, 0), pt(z, sd), pt(a, sd)], N, [[0.25, 0.505 + a * 0.485], [0.25, 0.505 + z * 0.485], [0.25 + sd * 0.24, 0.505 + z * 0.485], [0.25 + sd * 0.24, 0.505 + a * 0.485]], [col(a), col(z), col(z), col(a)]); }
    }
  }
  return { trunk: T.build('trunk' + kind, bark, scene), crown: C.build('crown' + kind, leaf, scene), h: H };
}
/** Distant tree: three crossed painted cards, six triangles. */
export function farTree(scene: Scene, mat: Material): Mesh {
  const G = new Geo(), H = 17, W = 8.4;
  for (let k = 0; k < 3; k++) { const g = k / 3 * Math.PI, dx = Math.cos(g) * W / 2, dz = Math.sin(g) * W / 2; G.face([[-dx, -0.6, -dz], [dx, -0.6, dz], [dx, H, dz], [-dx, H, -dz]], [[-0.3, 0.9, -0.3], [0.3, 0.9, 0.3], [0.1, 1, 0], [-0.1, 1, 0]], [[0.01, 0.005], [0.99, 0.005], [0.99, 0.995], [0.01, 0.995]], [[0.5, 0.6, 0.66], [0.5, 0.6, 0.66], [0.84, 0.86, 0.82], [0.84, 0.86, 0.82]]); }
  return G.build('farTree', mat, scene);
}
/** Crossed cards from one cell of the foliage atlas. */
export function tuft(scene: Scene, name: string, mat: Material, cell: [number, number], w: number, h: number, planes: number, lo: string, hi: string, lean = 0): Mesh {
  const G = new Geo(), a = hex(lo), b = hex(hi);
  for (let k = 0; k < planes; k++) { const g = k / planes * Math.PI + 0.3, dx = Math.cos(g) * w / 2, dz = Math.sin(g) * w / 2, lx = -Math.sin(g) * lean, lz = Math.cos(g) * lean, u0 = cell[0] * 0.5 + 0.01, v0 = cell[1] * 0.5 + 0.01;
    G.face([[-dx, 0, -dz], [dx, 0, dz], [dx + lx, h, dz + lz], [-dx + lx, h, -dz + lz]], [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]], [[u0, v0], [u0 + 0.48, v0], [u0 + 0.48, v0 + 0.48], [u0, v0 + 0.48]], [a, a, b, b]); }
  return G.build(name, mat, scene);
}
/** Lakeside flowers: a few stems with small turned blooms. */
export function flowers(scene: Scene, mat: Material): Mesh {
  const G = new Geo(), r = rng(31);
  for (let k = 0; k < 5; k++) { const x = (r() - 0.5) * 0.7, z = (r() - 0.5) * 0.7, h = 0.24 + r() * 0.24, c: RGB = [[1, 0.97, 0.9], [1, 0.86, 0.42], [0.78, 0.72, 1]][k % 3] as RGB; G.tint('#6d9448').beam([x, 0, z], [x + 0.03, h, z], 0.009, 3, 0.007, false);
    for (let q = 0; q < 5; q++) { const g = q / 5 * 6.283, p = (a: number, d: number, y: number): P => [x + 0.03 + Math.cos(a) * d, h + y, z + Math.sin(a) * d]; G.face([p(g, 0.008, 0), p(g - 0.45, 0.055, 0.02), p(g, 0.08, 0.012), p(g + 0.45, 0.055, 0.02)], [0, 1, 0], [[0, 0], [0, 0], [0, 0], [0, 0]], c); } G.tint([1, 0.75, 0.25]).lathe(x + 0.03, h, z, [[0.02, 0], [0, 0.02]], 5); }
  return G.build('flower22', mat, scene);
}
