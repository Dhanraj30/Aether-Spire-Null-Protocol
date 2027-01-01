import { Color3, Matrix, Mesh, MeshBuilder, Scene, TransformNode, Vector3, VertexBuffer, type StandardMaterial } from '@babylonjs/core';
import type { Entity, GearId } from '../core/types';
import type { Stage } from '../render/stage';
import { ink, toon } from '../render/toon';
import type { Body } from './model';

/**
 * What guild members wear over their clothes: plates, straps, collars and cloaks. The pieces are measured on the body they
 * are made for, so they lie on the cloth, and are fixed to its chest and upper arms. The cloak hangs from the shoulders and
 * falls, trails and swings by itself.
 */
type Shell = { steel: string; edge: string };
interface Suit { chest?: Shell & { low: number; mark?: string }; straps?: { hex: string; both: boolean }; shoulder?: Shell & { sides: number[]; layers: number; size: number }; collar?: { hex: string; edge: string; high: number }; cloak?: { hex: string; inside: string; edge: string; long: number; wide: number; clasp: string }; quiver?: boolean }
const IRON = '#8b9099', WHITE = '#f0eee8', GOLD = '#d8a84c', HIDE = '#5f3c26', BLACK = '#2f2d38';
const SUITS: Record<GearId, Suit> = {
  bulwark: { shoulder: { steel: IRON, edge: '#5c6069', sides: [1, -1], layers: 4, size: 1.16 }, straps: { hex: HIDE, both: true }, collar: { hex: '#5a5d66', edge: '#9aa0aa', high: 0.05 } },
  mender: { chest: { steel: WHITE, edge: GOLD, low: 1.13, mark: '#4f9f7c' }, shoulder: { steel: WHITE, edge: GOLD, sides: [1, -1], layers: 3, size: 0.92 }, collar: { hex: '#3f8f72', edge: GOLD, high: 0.045 } },
  arcanist: { chest: { steel: BLACK, edge: GOLD, low: 1.12, mark: GOLD }, collar: { hex: '#2b2735', edge: GOLD, high: 0.085 }, cloak: { hex: '#2b2735', inside: '#5a3f8c', edge: GOLD, long: 1.12, wide: 1.25, clasp: GOLD } },
  longbow: { straps: { hex: HIDE, both: false }, shoulder: { steel: '#7a4f30', edge: '#c98f3e', sides: [-1], layers: 3, size: 0.9 }, collar: { hex: '#3a5a40', edge: '#b9cf9a', high: 0.03 }, cloak: { hex: '#3a5a40', inside: '#8fa86c', edge: '#b9cf9a', long: 0.8, wide: 1, clasp: GOLD }, quiver: true },
  twins: { straps: { hex: HIDE, both: true }, shoulder: { steel: '#6b707c', edge: '#b9bfc9', sides: [1, -1], layers: 2, size: 0.95 }, collar: { hex: '#26252c', edge: '#b9bfc9', high: 0.07 } },
  banner: { chest: { steel: '#c99a48', edge: '#f4dc9c', low: 1.15, mark: '#9a3b34' }, shoulder: { steel: '#c99a48', edge: '#f4dc9c', sides: [-1], layers: 3, size: 1 }, cloak: { hex: '#9a3b34', inside: '#e2b45a', edge: '#f4dc9c', long: 0.72, wide: 1, clasp: GOLD } },
};

const N = 48, Y0 = 0.94, DY = 0.02, ROWS = 28, TAU = Math.PI * 2;
/** How far the clothes stand from the spine, all round and at every height; 0 is the front, a quarter turn is the right side. */
class Torso {
  private r = new Float32Array(N * ROWS);
  constructor(b: Body) {
    const v = new Vector3(), r = this.r;
    for (const m of b.meshes) {
      if (!/cloth|metal/.test(m.name)) continue; const p = m.getVerticesData(VertexBuffer.PositionKind)!, w = m.computeWorldMatrix(true);
      for (let i = 0; i < p.length; i += 3) { Vector3.TransformCoordinatesFromFloatsToRef(p[i], p[i + 1], p[i + 2], w, v); if (Math.abs(v.x) > (v.y > 1.32 ? 0.2 : 0.165)) continue; const j = Math.round((v.y - Y0) / DY); if (j < 0 || j >= ROWS) continue; const a = Math.round((Math.atan2(v.x, v.z - 0.02) / TAU + 1) * N) % N; r[j * N + a] = Math.max(r[j * N + a], Math.hypot(v.x, v.z - 0.02)); }
    }
    // Fill what no corner fell on, then take the ripples out: plate does not follow every fold.
    for (let k = 0; k < 6; k++) { const o = r.slice(); for (let j = 0; j < ROWS; j++) for (let a = 0; a < N; a++) if (!o[j * N + a]) { let s = 0, n = 0; for (const [dj, da] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const jj = j + dj; if (jj < 0 || jj >= ROWS) continue; const q = o[jj * N + ((a + da + N) % N)]; if (q) { s += q; n++; } } if (n) r[j * N + a] = s / n; } }
    const o = r.slice(); for (let j = 0; j < ROWS; j++) for (let a = 0; a < N; a++) { let s = 0, n = 0, top = 0; for (let dj = -1; dj <= 1; dj++) for (let da = -2; da <= 2; da++) { const jj = j + dj; if (jj < 0 || jj >= ROWS) continue; const q = o[jj * N + ((a + da + N) % N)]; s += q; n++; top = Math.max(top, q); } r[j * N + a] = (s / n + top) / 2; }
  }
  at(a: number, y: number, off: number, out = new Vector3()): Vector3 {
    const f = (((a / TAU) % 1) + 1) % 1 * N, j = Math.max(0, Math.min(ROWS - 1.001, (y - Y0) / DY)), a0 = Math.floor(f), j0 = Math.floor(j), fa = f - a0, fj = j - j0, g = (jj: number, aa: number) => this.r[jj * N + (aa % N)];
    const d = (g(j0, a0) * (1 - fa) + g(j0, a0 + 1) * fa) * (1 - fj) + (g(j0 + 1, a0) * (1 - fa) + g(j0 + 1, a0 + 1) * fa) * fj + off; return out.set(Math.sin(a) * d, y, 0.02 + Math.cos(a) * d);
  }
}
class Tailor {
  private made: Mesh[] = [];
  constructor(private scene: Scene) {}
  add(m: Mesh, hex: string): Mesh { const c = Color3.FromHexString(hex), n = m.getTotalVertices(), a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b, 1], i * 4); m.setVerticesData(VertexBuffer.ColorKind, a); this.made.push(m); return m; }
  sheet(nu: number, nv: number, hex: string, f: (u: number, v: number) => Vector3) { return this.add(MeshBuilder.CreateRibbon('w', { pathArray: Array.from({ length: nu + 1 }, (_, i) => Array.from({ length: nv + 1 }, (_, j) => f(i / nu, j / nv))), sideOrientation: Mesh.DOUBLESIDE }, this.scene), hex); }
  wire(path: Vector3[], r: number, hex: string) { return this.add(MeshBuilder.CreateTube('w', { path, radius: r, tessellation: 6, cap: Mesh.CAP_ALL }, this.scene), hex); }
  stud(p: Vector3, r: number, hex: string) { const m = MeshBuilder.CreateSphere('w', { diameter: r * 2, segments: 5 }, this.scene); m.position.copyFrom(p); return this.add(m, hex); }
  done(): Mesh | null { if (!this.made.length) return null; const m = Mesh.MergeMeshes(this.made, true, true)!; this.made = []; return m; }
}
const line = (n: number, f: (t: number) => Vector3) => Array.from({ length: n + 1 }, (_, i) => f(i / n)), mix = (a: number, b: number, t: number) => a + (b - a) * t;

function chestPiece(k: Tailor, T: Torso, s: NonNullable<Suit['chest']>) {
  // Breast and back: scooped at the neck, cut out under the arms, a point at the waist.
  for (const back of [0, 1]) {
    const mid = back * Math.PI, wide = back ? 1 : 1.12, top = (u: number) => 1.375 - (back ? 0 : 0.035) * Math.cos(u * 1.5) ** 2 - 0.12 * Math.max(0, Math.abs(u) - 0.62) / 0.38, low = (u: number) => s.low + 0.03 * Math.abs(u) - 0.035 * Math.max(0, 1 - Math.abs(u) * 2.4);
    const p = (u: number, v: number, o = 0.014) => T.at(mid + (back ? -1 : 1) * u * wide, mix(top(u), low(u), v), o + (back ? 0 : 0.012 * Math.cos(u * 1.4) * Math.sin(Math.PI * Math.min(1, v * 1.15))));
    k.sheet(20, 10, s.steel, (u, v) => p(u * 2 - 1, v)); const rim = (f: (t: number) => Vector3) => k.wire(line(22, f), 0.0052, s.edge);
    rim((t) => p(t * 2 - 1, 0, 0.016)); rim((t) => p(t * 2 - 1, 1, 0.016)); rim((t) => p(1, t, 0.016)); rim((t) => p(-1, t, 0.016));
    if (!back) { // engraved lines that meet under a stone
      for (const q of [1, -1]) { k.wire(line(16, (t) => p(q * (0.08 + 0.62 * t), 0.5 - 0.3 * Math.sin(t * Math.PI * 0.75) + 0.1 * t, 0.017)), 0.0038, s.edge); k.wire(line(14, (t) => p(q * (0.06 + 0.34 * Math.sin(t * Math.PI)), 0.5 + 0.42 * t, 0.017)), 0.0034, s.edge); }
      const g = MeshBuilder.CreatePolyhedron('w', { type: 1, size: 0.016 }, (k as unknown as { scene: Scene }).scene); g.scaling.set(1, 1.5, 0.6); g.position.copyFrom(p(0, 0.42, 0.02)); k.add(g, s.mark ?? s.edge); k.wire(line(14, (t) => p(0, 0.42, 0.02).add(new Vector3(Math.sin(t * TAU) * 0.021, Math.cos(t * TAU) * 0.03, 0))), 0.0035, s.edge);
    }
  }
}
function strapPiece(k: Tailor, T: Torso, hex: string, both: boolean) {
  for (const q of both ? [1, -1] : [1]) { // over one shoulder, across to the other hip, and up the back again
    for (const back of [0, 1]) { const w = (t: number) => { const a = (back ? Math.PI : 0) + (back ? 1 : -1) * q * mix(-0.82, 0.95, t), y = mix(1.4, 1.06, t) + 0.02 * Math.sin(t * Math.PI); return [a, y] as const; };
      k.sheet(22, 2, hex, (u, v) => { const [a, y] = w(u); return T.at(a, y + (v - 0.5) * 0.04, 0.015 + (v === 0.5 ? 0.003 : 0) + (q < 0 ? 0.004 : 0)); });
      for (const v of [-0.43, 0.43]) k.wire(line(22, (t) => { const [a, y] = w(t); return T.at(a, y + v * 0.04, 0.016 + (q < 0 ? 0.004 : 0)); }), 0.0022, '#c9a070'); }
    const c = T.at(-q * -0.34, 1.31, 0.022); k.wire([[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([x, y]) => c.add(new Vector3(x * 0.017, y * 0.02, 0))), 0.004, '#c9ccd2');
  }
  if (both) { const c = T.at(0, 1.24, 0.026); k.stud(c, 0.021, '#b9bec8').scaling.z = 0.45; }
}
function shoulderPiece(k: Tailor, at: Vector3, elbow: Vector3, s: NonNullable<Suit['shoulder']>) {
  // Lames: each shell starts under the one above and comes out a little further.
  const d = elbow.subtract(at).normalize(), side = Math.sign(at.x), up = new Vector3(side, 1, 0).normalize(), fwd = Vector3.Cross(d, up).normalize(), size = s.size;
  for (let i = s.layers - 1; i >= 0; i--) {
    const from = -0.07 + i * 0.043, len = i === 0 ? 0.1 : 0.062, R = (0.088 - i * 0.004) * size, span = 1.75 - i * 0.14;
    const p = (u: number, v: number, o = 0) => { const a = (u * 2 - 1) * span, x = (from + v * len) * size, r = (i === 0 ? R * Math.sin(Math.min(1, 0.28 + v * 0.85) * Math.PI / 2) : R * (0.93 + 0.1 * v)) + 0.014 * v * v + o, droop = 0.02 * (1 - (u * 2 - 1) ** 2) * v; return at.add(d.scale(x + droop)).addInPlace(up.scale(Math.cos(a) * r)).addInPlace(fwd.scale(Math.sin(a) * r)); };
    k.sheet(16, 5, s.steel, p); k.wire(line(18, (t) => p(t, 1, 0.001)), 0.0046, s.edge); for (const u of [0.12, 0.88]) k.stud(p(u, 0.72, 0.002), 0.0065, s.edge); if (i === 0) k.wire(line(12, (t) => p(0.5, t, 0.002)), 0.004, s.edge);
  }
}
function collarPiece(k: Tailor, T: Torso, s: NonNullable<Suit['collar']>) {
  const gap = 0.5, p = (u: number, v: number) => { const a = gap + u * (TAU - gap * 2), back = 0.5 - 0.5 * Math.cos(a), low = T.at(a, 1.425 - 0.02 * (1 - back), 0.004), o = new Vector3(Math.sin(a), 0, Math.cos(a)); return low.addInPlace(o.scale(-0.012 + 0.02 * v + 0.016 * v * v)).add(new Vector3(0, v * (s.high * (0.75 + 0.4 * back)), 0)); };
  k.sheet(26, 4, s.hex, p); k.wire(line(28, (t) => p(t, 1)), 0.0036, s.edge); for (const u of [0, 1]) k.wire(line(6, (t) => p(u, t)), 0.0036, s.edge);
}

export interface Worn { meshes: Mesh[]; sync(e: Entity, dt: number, time: number): void; flash: StandardMaterial[]; dispose(): void }
/** Call before the body has been posed for the first time: it is measured as it stands. */
export function wearSuit(stage: Stage, id: GearId, b: Body, root: TransformNode): Worn {
  const { scene, shadows } = stage, S = SUITS[id], node = (re: RegExp) => b.nodes.find((n) => re.test(n.name))!, chest = node(/Spine2$/), T = new Torso(b), meshes: Mesh[] = [], at = (re: RegExp) => node(re).getAbsolutePosition().clone();
  const plate = toon(scene, 'worn-plate', '#ffffff', { rough: 0.38, metal: 0.42, rim: 0.35, twoSided: true }); plate.uniqueId += 1e7; const mats = [plate];
  const fix = (m: Mesh | null, to: TransformNode, mat: StandardMaterial, w = 0.005) => { if (!m) return; m.setParent(to); m.material = mat; m.isPickable = false; m.receiveShadows = true; shadows.addShadowCaster(m, false); ink(m, w); meshes.push(m); };
  const k = new Tailor(scene); if (S.chest) chestPiece(k, T, S.chest); if (S.straps) strapPiece(k, T, S.straps.hex, S.straps.both); if (S.collar) collarPiece(k, T, S.collar);
  if (S.quiver) { const o = T.at(Math.PI, 1.25, 0.06), d = new Vector3(0.42, 1, -0.05).normalize(), q = (t: number, r: number, a: number) => { const x = Vector3.Cross(d, Vector3.Forward()).normalize(), y = Vector3.Cross(d, x); return o.add(d.scale(t)).addInPlace(x.scale(Math.cos(a) * r)).addInPlace(y.scale(Math.sin(a) * r)); };
    k.sheet(14, 6, '#6a4328', (u, v) => q(-0.24 + v * 0.44, v === 0 ? 0.004 : 0.036 + 0.01 * v, u * TAU)); for (const t of [-0.19, 0.19]) k.wire(line(16, (u) => q(t, 0.046, u * TAU)), 0.005, GOLD);
    for (let i = 0; i < 6; i++) { const a = i * 1.05, r = i ? 0.024 : 0, lift = 0.27 + 0.02 * (i % 3); k.wire([q(0.1, r, a), q(lift, r, a)], 0.0032, '#d8c49a'); for (const z of [0, Math.PI / 2]) k.sheet(1, 2, i % 2 ? '#e9efe2' : '#b9cf9a', (u, v) => q(lift - 0.075 + v * 0.07, r, a).add(new Vector3(Math.cos(z) * (u - 0.5) * 0.028 * (1 - v * 0.35), 0, Math.sin(z) * (u - 0.5) * 0.028 * (1 - v * 0.35)))); } }
  const C = S.cloak; if (C) for (const q of [1, -1]) { const p = T.at(q * 0.62, 1.385, 0.02); k.stud(p, 0.02, C.clasp).scaling.z = 0.5; k.wire(line(8, (t) => T.at(q * mix(0.62, 0, t), 1.385 - 0.03 * Math.sin(t * Math.PI / 2), 0.024)), 0.0035, C.clasp); }
  fix(k.done(), chest, plate);
  for (const s of S.shoulder?.sides ?? []) { const n = s > 0 ? 'Right' : 'Left'; shoulderPiece(k, at(new RegExp(n + 'Arm$')), at(new RegExp(n + 'ForeArm$')), S.shoulder!); fix(k.done(), node(new RegExp(n + 'Arm$')), plate); }

  let hang: Worn['sync'] = () => {};
  if (C) {
    const NU = 14, NV = 11, cloth = toon(scene, 'worn-cloak', '#ffffff', { rough: 0.92, rim: 0.3, twoSided: true }); cloth.uniqueId += 1e7; mats.push(cloth);
    // Pinned from one collar bone round the back to the other; kept in the chest's own space.
    const inv = chest.getWorldMatrix().clone().invert(), ang = (i: number) => mix(0.72, TAU - 0.72, i / NU), pin = Array.from({ length: NU + 1 }, (_, i) => Vector3.TransformCoordinates(T.at(ang(i), 1.395 + 0.02 * (1 - Math.cos(ang(i))) / 2, 0.018), inv)), out = Array.from({ length: NU + 1 }, (_, i) => new Vector3(Math.sin(ang(i)) * C.wide, 0, Math.min(0.15, Math.cos(ang(i)))));
    const rows = pin.map(() => Array.from({ length: NV + 1 }, () => new Vector3())), W = new Matrix(), R = new Matrix(), p = new Vector3(), low = S.shoulder ? 0.06 : 0.045; let trail = 0, sway = 0, lastYaw = NaN, lift = 0;
    const lay = (time: number, e?: Entity) => {
      root.computeWorldMatrix(true).invertToRef(R); chest.computeWorldMatrix(true).multiplyToRef(R, W); const step = C.long / NV, air = Math.min(1, lift);
      for (let i = 0; i <= NU; i++) { const u = (i / NU) * 2 - 1, o = out[i], row = rows[i]; Vector3.TransformCoordinatesToRef(pin[i], W, row[0]); p.copyFrom(row[0]);
        for (let j = 1; j <= NV; j++) { const v = j / NV, fold = Math.cos(i * 2.1 + 0.6) * 0.03 * v, gust = Math.sin(time * 2.1 + i * 0.5 - j * 0.45) * (0.02 + 0.05 * trail) + Math.sin(time * 5.3 + i * 0.9 - j * 0.8) * 0.045 * trail;
          // First over the shoulder blades, then down; speed lays it back.
          const k = Math.exp(-j * 0.75), back = (0.16 + 1.15 * trail * (0.55 + 0.45 * v) + air * 0.7) * (0.35 + 0.65 * Math.abs(Math.cos((u * Math.PI) / 2)));
          let x = o.x * (low * 9 * k + 0.16 + 0.1 * trail) + sway * v * 0.9 + fold * 2, y = -1, z = o.z * low * 11 * k - back - gust * 2 + fold; const l = step / Math.hypot(x, y, z); p.x += x * l; p.y += y * l; p.z += z * l; if (p.y < 0.03) p.y = 0.03; row[j].copyFrom(p); } }
      void e;
    };
    lay(0); let m = MeshBuilder.CreateRibbon('worn-cloak', { pathArray: rows, updatable: true, sideOrientation: Mesh.DOUBLESIDE }, scene); const n = m.getTotalVertices(), half = n / 2, c = new Float32Array(n * 4), A = Color3.FromHexString(C.hex), I = Color3.FromHexString(C.inside), E = Color3.FromHexString(C.edge);
    for (let q = 0; q < n; q++) { const r = q % half, i = Math.floor(r / (NV + 1)), j = r % (NV + 1), h = i === 0 || i === NU || j === NV ? E : q < half ? I : A; c.set([h.r, h.g, h.b, 1], q * 4); } m.setVerticesData(VertexBuffer.ColorKind, c);
    m.parent = root; m.material = cloth; m.isPickable = false; m.receiveShadows = true; m.alwaysSelectAsActiveMesh = true; shadows.addShadowCaster(m, false); ink(m, 0.005); meshes.push(m);
    hang = (e, dt, time) => {
      const f = Math.min(1, dt * 5), want = Math.min(1, e.speed / 7) + (e.action.name === 'attack' || e.action.name === 'skill' ? 0.18 : 0); trail += (want - trail) * f; lift += ((e.air ? Math.min(1, e.air) : 0) - lift) * f;
      const turn = Number.isNaN(lastYaw) || dt <= 0 ? 0 : Math.atan2(Math.sin(e.yaw - lastYaw), Math.cos(e.yaw - lastYaw)) / dt; lastYaw = e.yaw; sway += (Math.max(-0.5, Math.min(0.5, -turn * 0.12 - e.strafe * 0.05)) - sway) * f;
      lay(time, e); m = MeshBuilder.CreateRibbon('worn-cloak', { pathArray: rows, instance: m }, scene);
    };
  }
  return { meshes, flash: mats, sync: hang, dispose() { for (const m of meshes) { shadows.removeShadowCaster(m); m.dispose(); } for (const m of mats) m.dispose(); } };
}
