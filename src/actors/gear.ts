import { Color3, Mesh, MeshBuilder, Quaternion, Scene, TransformNode, Vector3, VertexBuffer, type StandardMaterial } from '@babylonjs/core';
import type { Entity, GearId } from '../core/types';
import type { Stage } from '../render/stage';
import { glow, ink, toon } from '../render/toon';
import type { WeaponKind } from './people-moves';
import { B, armDir, palmDir, type Rig } from './rig';

/**
 * What guild members carry. Every piece is stiff and simply follows the bone of the hand that holds it, in the frame swords use:
 * z along the blade or pole, x away from the knuckles, y out of the palm, the fist at the origin.
 * One painted mesh and one glowing mesh per piece, so a whole person costs two to four draws more.
 */
export const GEAR: Record<GearId, { style: WeaponKind; dual?: boolean }> = {
  bulwark: { style: 'rapier' }, mender: { style: 'staff' }, arcanist: { style: 'tome' }, longbow: { style: 'bow' }, twins: { style: 'blade', dual: true }, banner: { style: 'staff' },
};
const STEEL = '#c3cad4', DARK = '#4a4e5a', GOLD = '#d3a04a', WOOD = '#7a5233', PALE = '#cdb28a', HIDE = '#5b3b28';

class Maker {
  private solid: Mesh[] = []; private lit: Mesh[] = [];
  constructor(private scene: Scene) {}
  private add(m: Mesh, hex: string, light = false): Mesh {
    if (light) { this.lit.push(m); return m; }
    const c = Color3.FromHexString(hex), n = m.getTotalVertices(), a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b, 1], i * 4);
    m.setVerticesData(VertexBuffer.ColorKind, a); this.solid.push(m); return m;
  }
  /** Round bar along z: [z, radius] rows. */
  bar(rows: [number, number][], hex: string, light = false, sides = 10) {
    const m = MeshBuilder.CreateLathe('g', { shape: rows.map(([z, r]) => new Vector3(r, z, 0)), tessellation: sides, sideOrientation: Mesh.DOUBLESIDE }, this.scene); m.rotation.x = Math.PI / 2; return this.add(m, hex, light);
  }
  tube(path: number[][], r: number | ((i: number) => number), hex: string, light = false) {
    const p = path.map((q) => new Vector3(q[0], q[1], q[2])); return this.add(MeshBuilder.CreateTube('g', { path: p, tessellation: 8, cap: Mesh.CAP_ALL, ...(typeof r === 'number' ? { radius: r } : { radiusFunction: (i) => r(i) }) }, this.scene), hex, light);
  }
  /** Flat plate in the x-z plane with a ridge down the middle: outline of one half, [z, half width]. */
  plate(rows: [number, number][], thick: number, hex: string, o: { bow?: number; x?: number; y?: number; light?: boolean } = {}) {
    const side = (s: number) => [-1, -0.5, 0, 0.5, 1].map((u) => rows.map(([z, w]) => new Vector3((o.x ?? 0) + u * w, (o.y ?? 0) + s * thick * (1 - Math.abs(u)) - (o.bow ?? 0) * (u * w) ** 2, z)));
    for (const s of [1, -1]) this.add(MeshBuilder.CreateRibbon('g', { pathArray: side(s), sideOrientation: Mesh.DOUBLESIDE }, this.scene), hex, o.light);
  }
  slab(x: number, y: number, z: number, w: number, h: number, d: number, hex: string, light = false) { const m = MeshBuilder.CreateBox('g', { width: w, height: h, depth: d }, this.scene); m.position.set(x, y, z); return this.add(m, hex, light); }
  /** Part of a flat ring, sharp on the outside: middle at z, from angle to angle. */
  hoop(z: number, r0: number, r1: number, thick: number, from: number, to: number, hex: string, light = false) {
    const row = (r: number | ((t: number) => number), y: number) => Array.from({ length: 29 }, (_, i) => { const t = i / 28, a = from + (to - from) * t, q = typeof r === 'number' ? r : r(t); return new Vector3(Math.sin(a) * q, y, z + Math.cos(a) * q); });
    this.add(MeshBuilder.CreateRibbon('g', { pathArray: [row(r0, -thick), row(r0, thick), row((r0 + r1) / 2, thick), row(r1, 0), row((r0 + r1) / 2, -thick), row(r0, -thick)], sideOrientation: Mesh.DOUBLESIDE }, this.scene), hex, light);
  }
  gem(x: number, y: number, z: number, r: number, long = 1.5) { const m = MeshBuilder.CreatePolyhedron('g', { type: 1, size: r }, this.scene); m.scaling.set(1, 1, long); m.position.set(x, y, z); return this.add(m, '#ffffff', true); }
  /** Turns everything into the frame of one hand and melts it down. */
  /** 0: left as it was built. */
  done(side: number): { solid: Mesh | null; lit: Mesh | null } {
    const X = side ? armDir(side) : new Vector3(1, 0, 0), Y = side ? palmDir(side) : new Vector3(0, 1, 0), q = (list: Mesh[]) => {
      if (!list.length) return null; const m = list.length > 1 ? Mesh.MergeMeshes(list, true, true)! : list[0]; if (list.length === 1) m.bakeCurrentTransformIntoVertices();
      for (const kind of [VertexBuffer.PositionKind, VertexBuffer.NormalKind]) { const a = m.getVerticesData(kind)!; for (let i = 0; i < a.length; i += 3) { const [x, y, z] = [a[i], a[i + 1], a[i + 2]]; a[i] = X.x * x + Y.x * y; a[i + 1] = X.y * x + Y.y * y; a[i + 2] = z; } m.setVerticesData(kind, a); }
      if (X.x * Y.y - X.y * Y.x < 0) { const ix = m.getIndices()!; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } m.setIndices(ix); }
      m.refreshBoundingInfo(); return m;
    };
    const out = { solid: q(this.solid), lit: q(this.lit) }; this.solid = []; this.lit = []; return out;
  }
}
const arc = (n: number, f: (t: number) => number[]) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
const ring = (r: number, z: number, from: number, to: number, n = 18) => arc(n, (t) => { const a = from + (to - from) * t; return [Math.sin(a) * r, 0, z + Math.cos(a) * r]; });
const pole = (k: Maker, low: number, high: number, hex: string) => { k.bar([[low, 0.006], [low + 0.03, 0.019], [-0.1, 0.0165], [high, 0.0145]], hex); k.bar([[low - 0.01, 0.002], [low, 0.021], [low + 0.1, 0.021], [low + 0.105, 0.016]], GOLD); k.bar([[-0.1, 0.02], [0.1, 0.02]], HIDE); for (const z of [-0.1, 0.1]) k.bar([[z - 0.012, 0.017], [z, 0.024], [z + 0.012, 0.017]], GOLD); };

const STRING = 0.17, LIMB = 0.66;
/** Shapes for the right (1) and the left (-1) hand. */
const MAKE: Record<GearId, { light: string; build(k: Maker, side: number): boolean }> = {
  bulwark: { light: '#8fd0ff', build(k, s) {
    if (s > 0) { // a war hammer: flat face to the front, beak behind, a spike on top
      k.bar([[-0.24, 0.004], [-0.23, 0.027], [-0.2, 0.027], [-0.19, 0.016], [0.09, 0.016], [0.1, 0.0175], [0.56, 0.016]], HIDE); for (const z of [0.1, 0.3]) k.bar([[z, 0.016], [z + 0.01, 0.023], [z + 0.03, 0.023], [z + 0.04, 0.016]], GOLD);
      k.slab(0, 0, 0.56, 0.13, 0.1, 0.12, DARK); k.slab(-0.1, 0, 0.56, 0.08, 0.125, 0.15, STEEL); k.slab(-0.145, 0, 0.56, 0.018, 0.14, 0.168, GOLD); k.slab(0.1, 0, 0.56, 0.08, 0.125, 0.15, STEEL); k.slab(0.145, 0, 0.56, 0.018, 0.14, 0.168, GOLD);
      k.plate([[0.61, 0.028], [0.64, 0.034], [0.76, 0.001]], 0.022, STEEL); for (const y of [-0.064, 0.064]) { k.slab(-0.1, y, 0.56, 0.012, 0.006, 0.1, '#ffffff', true); k.slab(0.1, y, 0.56, 0.012, 0.006, 0.1, '#ffffff', true); k.gem(0, y * 0.85, 0.56, 0.022, 1.2); } return true; }
    // A shield as tall as a child, out past the back of the hand.
    const shape: [number, number][] = [[-0.54, 0.002], [-0.46, 0.085], [-0.33, 0.17], [-0.1, 0.235], [0.24, 0.255], [0.34, 0.245], [0.365, 0.17]], in_ = (f: number): [number, number][] => shape.map(([z, w]) => [(z + 0.08) * f - 0.08, w * f]);
    k.plate(shape, 0.03, GOLD, { bow: 0.9, y: -0.09 }); k.plate(in_(0.92), 0.046, '#35567c', { bow: 0.9, y: -0.09 }); k.plate([[-0.42, 0.004], [-0.1, 0.03], [0.26, 0.018], [0.31, 0.002]], 0.062, STEEL, { y: -0.09 }); k.plate([[-0.03, 0.002], [0.04, 0.16], [0.11, 0.002]], 0.06, STEEL, { bow: 0.5, y: -0.09 });
    for (const y of [-0.155]) k.gem(0, y, 0.05, 0.034, 1.35); return true;
  } },
  mender: { light: '#7df0a8', build(k, s) { if (s < 0) return false; const H = 0.66; pole(k, -1.06, 0.52, PALE); // a living branch bent into a ring round a green stone
    k.tube(ring(0.13, H, Math.PI, Math.PI * 2.72), (i) => 0.017 - i * 0.00062, PALE); k.tube(ring(0.13, H, Math.PI, Math.PI * 0.42, 9), (i) => 0.015 - i * 0.0011, PALE);
    for (const [a, r] of [[0.5, 0.155], [-0.6, 0.155], [1.5, 0.15], [-1.7, 0.155], [2.4, 0.15]]) { const x = Math.sin(a) * r, z = H + Math.cos(a) * r; k.plate([[z - 0.045, 0.001], [z, 0.02], [z + 0.05, 0.001]], 0.005, '#6fae58', { x }); }
    k.gem(0, 0, H, 0.042); k.bar([[0.5, 0.016], [0.52, 0.024], [0.545, 0.016]], GOLD); return true; } },
  arcanist: { light: '#b58cff', build: () => false }, // a book that holds itself: see below
  banner: { light: '#ffd27a', build(k, s) { if (s < 0) return false; pole(k, -1.06, 1.06, WOOD); k.plate([[1.05, 0.016], [1.1, 0.04], [1.25, 0.001]], 0.012, STEEL); k.bar([[1.03, 0.014], [1.05, 0.03], [1.07, 0.014]], GOLD); k.tube([[0, 0.02, 0.97], [0, -0.4, 0.97]], 0.009, GOLD); k.gem(0, -0.41, 0.97, 0.017, 1);
    return true; } },
  longbow: { light: '#a6f2e0', build(k, s) { if (s > 0) return false;
    const limb = (t: number, e: number) => { const a = Math.abs(t); return [0.03 - STRING * a ** 2.1 + 0.07 * Math.max(0, a - 0.78) / 0.22 * a, 0, e * a * LIMB]; };
    for (const e of [1, -1]) { k.tube(arc(16, (t) => limb(t, e)), (i) => 0.0165 - i * 0.0006, '#8a4a2c'); const p = limb(0.5, e); k.tube([limb(0.44, e), p, limb(0.56, e)], 0.0185, GOLD); k.tube([limb(0.9, e), limb(1, e)], 0.012, GOLD); }
    k.bar([[-0.07, 0.019], [0.07, 0.019]], HIDE).position.x = 0.022; for (const z of [-0.085, 0.085]) k.gem(0.042, 0, z, 0.012); return true; } },
  twins: { light: '#ff9a5c', build(k) { const C = 0.16; // ring blades: held by a bar across the ring, three teeth running round the outside
    k.bar([[-0.075, 0.013], [0.075, 0.013]], HIDE); for (const z of [-0.08, 0.08]) k.bar([[z - 0.008, 0.013], [z, 0.02], [z + 0.008, 0.013]], GOLD); k.tube(arc(8, (t) => { const a = Math.PI * (0.8 - 0.6 * t); return [-0.02 + 0.03 * Math.sin(a), 0, -Math.cos(a) * 0.1]; }), 0.008, DARK);
    k.hoop(C, 0.168, 0.2, 0.009, 0, Math.PI * 2, STEEL); k.hoop(C, 0.158, 0.17, 0.011, 0, Math.PI * 2, GOLD); k.hoop(C, 0.176, 0.182, 0.0105, 0, Math.PI * 2, '#ffffff', true);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; for (const q of [1, -1]) k.tube(arc(10, (t) => { const b = a + t * 1.15, r = 0.19 + 0.075 * t ** 1.5; return [Math.sin(b) * r, q * 0.003, C + Math.cos(b) * r]; }), (j) => 0.014 - j * 0.0013, STEEL); }
    k.tube([[0, 0, -0.08], [0, 0, 0]], 0.011, DARK); k.tube([[0, 0, 0.07], [0, 0, 0.325]], (j) => 0.011 - j * 0.003, DARK); k.gem(0, 0, 0.13, 0.015, 1.3); return true; } },
};

/** Turns a thing built in a hand's frame so that its long side (z) and its palm side come to lie along these. */
function turnTo(z: Vector3, palm: Vector3, from: Vector3): Quaternion {
  const q = (a: Vector3, b: Vector3) => { const x = Vector3.Cross(b, a).normalize(); return Quaternion.RotationQuaternionFromAxis(x, Vector3.Cross(a, x), a); }; return q(z, palm).multiply(Quaternion.Inverse(q(new Vector3(0, 0, 1), from)));
}
export interface Gear { meshes: Mesh[]; sync(e: Entity, dt: number, time: number): void; blades(): { base: Vector3; tip: Vector3; color: string }[]; dispose(): void }
export function wearGear(stage: Stage, id: GearId, rig: Rig, root: TransformNode, trim: string, main: string): Gear {
  const { scene, shadows } = stage, M = MAKE[id], paint = toon(scene, 'gear', '#ffffff', { rough: 0.5, metal: 0.25, rim: 0.35 }), light = glow(scene, 'gear-glow', M.light), mats: StandardMaterial[] = [paint, light], meshes: Mesh[] = [], hands: { node: TransformNode; bone: number }[] = [];
  for (const m of mats) m.uniqueId += 1e7; paint.backFaceCulling = true; light.backFaceCulling = false;
  const keep = (m: Mesh, parent: TransformNode, mat: StandardMaterial, line = 0) => { m.parent = parent; m.material = mat; m.isPickable = false; if (mat !== light) { m.receiveShadows = true; shadows.addShadowCaster(m, false); } if (line) ink(m, line); meshes.push(m); return m; };
  for (const s of [1, -1]) { const k = new Maker(scene); if (!M.build(k, s)) continue; const node = new TransformNode('gear-' + id, scene), { solid, lit } = k.done(s); node.parent = root; node.rotationQuaternion = new Quaternion(); hands.push({ node, bone: s > 0 ? B.wpnR : B.wpnL }); if (solid) keep(solid, node, paint, 0.006); if (lit) keep(lit, node, light); }

  const homes: { node: TransformNode; bone: number; i: number }[] = [];
  if (id === 'twins' || id === 'bulwark') for (const s of id === 'twins' ? [1, -1] : [1]) {
    // Neither has an edge that needs a scabbard: a leather loop holds it.
    const k = new Maker(scene); k.bar([[0.02, 0.022], [0.03, 0.028], [0.075, 0.028], [0.085, 0.022]], HIDE); k.bar([[0.045, 0.028], [0.05, 0.031], [0.055, 0.028]], '#9aa0aa');
    const node = new TransformNode('gear-home', scene); node.parent = root; node.rotationQuaternion = new Quaternion(); homes.push({ node, bone: s > 0 ? B.scabR : B.scabL, i: s > 0 ? 0 : 1 }); keep(k.done(s).solid!, node, paint, 0.006);
  }
  // Shield and bow go on the back: where, and which way round, in the chest's own frame.
  const off = id === 'bulwark' || id === 'longbow' ? hands.find((h) => h.bone === B.wpnL)! : null; rig.offhand = !!off || id === 'arcanist';
  const P = palmDir(-1), onBack = id === 'bulwark' ? { at: new Vector3(0, -0.03, -0.1), q: turnTo(new Vector3(0, 1, 0), new Vector3(0, 0, 1), P) } : { at: new Vector3(0.02, -0.02, -0.235), q: turnTo(new Vector3(-0.5, 0.866, 0), new Vector3(0, 0, 1), P) }, bp = new Vector3(), bq = new Quaternion();

  let extra: ((e: Entity, dt: number, time: number) => void) | null = null;
  if (id === 'longbow') {
    // The string runs from tip to tip by way of the fingers that draw it.
    const cord = toon(scene, 'gear-cord', '#efe6d2', { rough: 0.9, rim: 0 }); cord.uniqueId += 1e7; mats.push(cord);
    const X = armDir(-1), end = (e: number) => X.scale(0.03 - STRING + 0.07).add(new Vector3(0, 0, e * LIMB)), ends = [end(1), end(-1)], half = ends.map(() => { const m = MeshBuilder.CreateBox('bow-cord', { size: 1 }, scene); m.rotationQuaternion = new Quaternion(); return keep(m, hands[0].node, cord); });
    const shaft = MeshBuilder.CreateBox('bow-arrow', { width: 0.011, height: 0.011, depth: 0.74 }, scene); shaft.rotationQuaternion = new Quaternion(); keep(shaft, hands[0].node, cord);
    const rest = X.scale(0.03 - STRING + 0.07), nock = rest.clone(), v = new Vector3(), q = new Quaternion(), Z = new Vector3(0, 0, 1); let pull = 0;
    extra = (e, dt) => {
      const a = e.action, u = a.t / a.dur, drawn = a.name === 'attack' && u > 0.16 && u < 0.6; pull = drawn ? Math.min(1, pull + dt * 7) : Math.max(0, pull - dt * 22);
      rig.P[B.wpnR].subtractToRef(rig.P[B.wpnL], v); hands[0].node.rotationQuaternion!.conjugateToRef(q); v.rotateByQuaternionToRef(q, v); Vector3.LerpToRef(rest, v, pull, nock);
      half.forEach((m, i) => { ends[i].subtractToRef(nock, v); const l = v.length(); m.scaling.set(0.005, 0.005, l); m.position.copyFrom(nock).addInPlace(ends[i]).scaleInPlace(0.5); Quaternion.FromUnitVectorsToRef(Z, v.scaleInPlace(1 / l), m.rotationQuaternion!); });
      shaft.setEnabled(drawn && pull > 0.1); if (drawn) { X.scaleToRef(0.03, v); v.subtractInPlace(nock); const l = Math.max(0.01, v.length()); v.scaleInPlace(1 / l); shaft.position.copyFrom(nock).addInPlace(v.scale(0.37)); Quaternion.FromUnitVectorsToRef(Z, v, shaft.rotationQuaternion!); }
    };
  }
  if (id === 'arcanist') {
    // Shut, it drifts behind his shoulder; called, it opens over his hand and the splinters gather round the other.
    const book = new TransformNode('tome', scene), swarm = new TransformNode('tome-swarm', scene); for (const n of [book, swarm]) { n.parent = root; n.rotationQuaternion = new Quaternion(); hands.push({ node: n, bone: -1 }); }
    const half = [1, -1].map((s) => { const k = new Maker(scene), n = new TransformNode('tome-half', scene); n.parent = book; k.slab(s * 0.092, -0.012, 0, 0.176, 0.01, 0.27, '#3a2450'); k.slab(s * 0.084, 0.006, 0, 0.156, 0.026, 0.246, '#efe3c6'); for (const z of [-0.122, 0.122]) k.slab(s * 0.166, -0.01, z, 0.036, 0.018, 0.036, GOLD); k.slab(s * 0.09, -0.018, 0, 0.07, 0.006, 0.07, GOLD);
      for (let i = 0; i < 5; i++) k.slab(s * 0.084, 0.0205, 0.085 - i * 0.042, i % 2 ? 0.09 : 0.116, 0.003, 0.009, '#ffffff', true); const d = k.done(0); keep(d.solid!, n, paint, 0.005); keep(d.lit!, n, light); return n; });
    const k = new Maker(scene); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; k.gem(Math.sin(a) * 0.15, Math.sin(a * 2) * 0.04, Math.cos(a) * 0.15, 0.02 + 0.007 * (i % 2), 1).scaling.y = 2; } keep(k.done(0).lit!, swarm, light);
    const open = new Vector3(), shut = new Vector3(), q = new Quaternion(), qShut = Quaternion.FromEulerAngles(-1.35, 0.5, 0.15), hand = new Vector3(); let turn = 0, burst = 0;
    extra = (e, dt, time) => {
      const x = Math.min(1, Math.max(0, (rig.drawn - 0.3) / 0.45)), k = x * x * (3 - 2 * x), bob = Math.sin(time * 1.7) * 0.014, a = e.action, u = a.t / a.dur, hit = a.name === 'attack' || a.name === 'skill'; burst += ((hit && u > 0.1 && u < 0.56 ? 1 : 0) - burst) * Math.min(1, dt * 9); turn += dt * (0.9 + k * 1.6 + burst * 9);
      open.copyFrom(rig.P[B.wpnL]).addInPlaceFromFloats(-0.02, 0.15 + bob, 0.05); shut.set(-0.4, 0.14 + bob, -0.12).addInPlace(rig.P[B.chest]); Vector3.LerpToRef(shut, open, k, book.position); book.position.y += 0.18 * 4 * k * (1 - k) * 0.5;
      Quaternion.FromEulerAnglesToRef(-0.5, 0.12, 0, q); Quaternion.SlerpToRef(qShut, q, k, book.rotationQuaternion!); half.forEach((n, i) => { n.rotation.z = (i ? -1 : 1) * (1.5 + (0.2 - 1.5) * k); });
      hand.copyFrom(rig.P[B.wpnR]).addInPlaceFromFloats(0, 0.1, 0.02); Vector3.LerpToRef(book.position, hand, k, swarm.position); Quaternion.FromEulerAnglesToRef(0.25 * Math.sin(time), turn, 0.2, swarm.rotationQuaternion!); swarm.scaling.setAll(1.35 - 0.35 * k - 0.45 * burst);
    };
  }
  if (id === 'banner') {
    // Cloth that hangs from the cross bar and answers the wind.
    const cloth = toon(scene, 'gear-cloth', '#ffffff', { rough: 0.9, rim: 0.3, twoSided: true }); cloth.uniqueId += 1e7; mats.push(cloth);
    const X = armDir(1), Y = palmDir(1), NX = 6, NY = 12, W = 0.36, H = 0.62, at = (u: number, t: number, time: number, out: Vector3) => { const w = Math.sin(time * 2.6 - t * 4.2 + u * 1.8) * 0.055 * t + Math.sin(time * 1.3 + u * 3) * 0.02 * t, x = -0.035 - u * W, z = 0.965 - t * H * (1 - 0.16 * (1 - Math.abs(u * 2 - 1)) * (t > 0.99 ? -1 : 0)); return out.set(Y.x * x + X.x * w, Y.y * x + X.y * w, z); };
    const grid = (time: number) => Array.from({ length: NX + 1 }, (_, i) => Array.from({ length: NY + 1 }, (_, j) => at(i / NX, j / NY, time, new Vector3())));
    let m = MeshBuilder.CreateRibbon('gear-flag', { pathArray: grid(0), updatable: true }, scene); const c = new Float32Array(m.getTotalVertices() * 4), A = Color3.FromHexString(main), T = Color3.FromHexString(trim);
    for (let i = 0; i <= NX; i++) for (let j = 0; j <= NY; j++) { const u = i / NX - 0.5, t = j / NY - 0.45, edge = i === 0 || i === NX || j >= NY - 1 || j === 0, mark = Math.abs(u) * 1.1 + Math.abs(t) * 1.5 < 0.3, k = edge || mark ? T : A; c.set([k.r, k.g, k.b, 1], (i * (NY + 1) + j) * 4); }
    m.setVerticesData(VertexBuffer.ColorKind, c); keep(m, hands[0].node, cloth, 0.005); const rows = grid(0);
    extra = (_e, _dt, time) => { for (let i = 0; i <= NX; i++) for (let j = 0; j <= NY; j++) at(i / NX, j / NY, time, rows[i][j]); m = MeshBuilder.CreateRibbon('gear-flag', { pathArray: rows, instance: m }, scene); };
  }
  const long = id === 'twins' ? 0.4 : id === 'bulwark' ? 0.66 : 0, out = long ? hands.slice(0, id === 'twins' ? 2 : 1).map(() => ({ base: new Vector3(), tip: new Vector3(), color: M.light })) : [], lo = new Vector3(0, 0, 0.12), hi = new Vector3(0, 0, long);
  return {
    meshes, blades: () => out,
    sync(e, dt, time) {
      for (const h of hands) if (h.bone >= 0) { h.node.position.copyFrom(rig.P[h.bone]); h.node.rotationQuaternion!.copyFrom(rig.Q[h.bone]); }
      for (const h of homes) { h.node.position.copyFrom(rig.P[h.bone]); rig.Q[h.bone].multiplyToRef(rig.seatQ[h.i], h.node.rotationQuaternion!); }
      if (off && rig.drawn < 1) { // from the hand over the shoulder to the back
        const x = Math.min(1, Math.max(0, (0.62 - rig.drawn) / 0.3)), k = x * x * (3 - 2 * x), C = rig.Q[B.chest], n = off.node; bp.copyFrom(onBack.at); bp.x -= 0.16 * 4 * k * (1 - k); bp.applyRotationQuaternionInPlace(C).addInPlace(rig.P[B.chest]).addInPlace(rig.nape);
        C.multiplyToRef(onBack.q, bq); Vector3.LerpToRef(n.position, bp, k, n.position); Quaternion.SlerpToRef(n.rotationQuaternion!, bq, k, n.rotationQuaternion!);
      }
      extra?.(e, dt, time); const k = 0.86 + 0.14 * Math.sin(time * 2.2) + (e.action.name === 'attack' ? 0.7 * Math.sin(Math.PI * Math.min(1, e.action.t / e.action.dur)) : 0), c = Color3.FromHexString(M.light); light.emissiveColor.set(c.r * k, c.g * k, c.b * k);
      out.forEach((o, i) => { const w = hands[i].node.computeWorldMatrix(true); Vector3.TransformCoordinatesToRef(lo, w, o.base); Vector3.TransformCoordinatesToRef(hi, w, o.tip); });
    },
    dispose() { for (const m of meshes) { shadows.removeShadowCaster(m); m.dispose(); } for (const m of mats) m.dispose(); for (const h of [...hands, ...homes]) h.node.dispose(); },
  };
}
