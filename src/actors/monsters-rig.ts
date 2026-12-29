import { AbstractMesh, Bone, BoundingInfo, Color3, Constants, Material, MaterialDefines, MaterialPluginBase, Matrix, Mesh, Quaternion, Scene, Skeleton, StandardMaterial, Texture, TransformNode, UniformBuffer, Vector3 } from '@babylonjs/core';
import { groundAt } from '../core/height';
import type { Entity } from '../core/types';
import type { Stage } from '../render/stage';
import { glow, toon } from '../render/toon';
import { Baked, clamp, Clay, noise, stamp, V } from './sculpt';
import type { ActorView } from './types';

export const DEG = Math.PI / 180;
export const damp = (a: number, b: number, k: number, dt: number) => b + (a - b) * Math.exp(-k * dt);
export const wrap = (a: number) => { a = (a + Math.PI) % (Math.PI * 2); return a < 0 ? a + Math.PI : a - Math.PI; };

/**
 * Joints with identity rest orientation, posed directly in root space. FK, IK and simulation all just write p and q;
 * upload() hands the result to a flat Babylon skeleton, so skinning, shadows and outlines come for free.
 */
export class Rig {
  names: string[] = []; parent: number[] = []; rest: Vector3[] = []; p: Vector3[] = []; q: Quaternion[] = []; s: number[] = []; lq: Quaternion[] = [];
  j(name: string, parent: number, r: V): number {
    this.names.push(name); this.parent.push(parent); this.rest.push(new Vector3(...r)); this.p.push(new Vector3(...r));
    this.q.push(new Quaternion()); this.lq.push(new Quaternion()); this.s.push(1); return this.names.length - 1;
  }
  /** World pose of joint i from its parent and local rotation. */
  fk(i: number) {
    const a = this.parent[i]; if (a < 0) return;
    this.q[a].multiplyToRef(this.lq[i], this.q[i]); this.place(i);
  }
  /** Position only: keep q, sit on the parent. */
  place(i: number) { const a = this.parent[i]; this.rest[i].subtractToRef(this.rest[a], T0); T0.rotateByQuaternionToRef(this.q[a], T0); this.p[a].addToRef(T0, this.p[i]); }
  /** Rigidly follow the parent. */
  follow(i: number) { this.q[i].copyFrom(this.q[this.parent[i]]); this.place(i); }
  /** Model-space rest point carried by joint i. */
  point(i: number, rest: Vector3, out: Vector3) { rest.subtractToRef(this.rest[i], T0); T0.rotateByQuaternionToRef(this.q[i], T0); return this.p[i].addToRef(T0, out); }
}
const T0 = new Vector3(), T1 = new Vector3(), T2 = new Vector3(), T3 = new Vector3(), T4 = new Vector3(), T5 = new Vector3(), T6 = new Vector3(), M0 = new Matrix(), M1 = new Matrix(), M2 = new Matrix();

function basis(d: Vector3, p: Vector3, m: Matrix) {
  T1.copyFrom(d).normalize(); const k = Vector3.Dot(p, T1); T2.copyFrom(p).subtractInPlace(T3.copyFrom(T1).scaleInPlace(k));
  if (T2.lengthSquared() < 1e-6) { T2.set(Math.abs(T1.y) < 0.9 ? 0 : 1, Math.abs(T1.y) < 0.9 ? 1 : 0, 0); T2.subtractInPlace(T3.copyFrom(T1).scaleInPlace(Vector3.Dot(T2, T1))); }
  T2.normalize(); Vector3.CrossToRef(T1, T2, T3); Matrix.FromXYZAxesToRef(T1, T2, T3, m);
}
/** Rotation that carries rest direction + rest pole onto a target direction + pole. */
export function aim(restDir: Vector3, restPole: Vector3, dir: Vector3, pole: Vector3, out: Quaternion) {
  basis(restDir, restPole, M0); basis(dir, pole, M1); M0.transposeToRef(M2); M2.multiplyToRef(M1, M0); Quaternion.FromRotationMatrixToRef(M0, out);
}
/** Two-bone IK. a and b joints are already parented; c is the target of the end joint. Returns nothing: writes q/p of a, b and p of c. */
export function ik2(r: Rig, a: number, b: number, c: number, target: Vector3, pole: Vector3, restPole: Vector3) {
  const l1 = Vector3.Distance(r.rest[a], r.rest[b]), l2 = Vector3.Distance(r.rest[b], r.rest[c]);
  target.subtractToRef(r.p[a], T4); const d = clamp(T4.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.997); T4.normalize();
  const ca = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), sa = Math.sqrt(1 - ca * ca);
  T5.copyFrom(pole).subtractInPlace(T6.copyFrom(T4).scaleInPlace(Vector3.Dot(pole, T4))); if (T5.lengthSquared() < 1e-6) T5.set(0, 0, 1); T5.normalize();
  const end = E0.copyFrom(T4).scaleInPlace(d).addInPlace(r.p[a]), perp = E1.copyFrom(T5);
  r.p[b].copyFrom(T4).scaleInPlace(ca * l1).addInPlace(T6.copyFrom(T5).scaleInPlace(sa * l1)).addInPlace(r.p[a]);
  aim(r.rest[b].subtractToRef(r.rest[a], E2), restPole, r.p[b].subtractToRef(r.p[a], E3), perp, r.q[a]);
  aim(r.rest[c].subtractToRef(r.rest[b], E2), restPole, end.subtractToRef(r.p[b], E3), perp, r.q[b]);
  r.p[c].copyFrom(end);
}
const E0 = new Vector3(), E1 = new Vector3(), E2 = new Vector3(), E3 = new Vector3();

export class Spring {
  x = 0; v = 0;
  constructor(public k = 120, public c = 12) {}
  step(target: number, dt: number) { for (let n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n, i = 0; i < n; i++) { this.v += ((target - this.x) * this.k - this.v * this.c) * h; this.x += this.v * h; } return this.x; }
}

/** Capsule between two joints that cloth may not enter. */
export interface Cap { a: number; b: number; r: number }
/**
 * Position-based cloth or chain, simulated in world space so it lags, swings and settles when the body moves.
 * Row 0 is pinned to `anchor` joints; every particle is a joint the mesh is skinned to.
 */
export class Sheet {
  joints: number[] = []; private x: Vector3[] = []; private o: Vector3[] = []; private down: number[] = []; private side: number[] = []; private started = false;
  private rd = new Vector3(); private rs = new Vector3(); private d = new Vector3(); private s = new Vector3(); private w = new Vector3();
  gravity = 9; drag = 1.6; wind = 0.6; stiff = 0; floor = 0.05;
  /** Keeps a cape behind this joint: a vertical plane `behindZ` along its forward, easing off towards the hem. */
  behind = -1; behindZ = 0;
  constructor(private r: Rig, public cols: number, public rows: number, anchor: number | number[], at: (c: number, row: number) => V, private caps: Cap[] = [], name = 'cloth') {
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { this.joints.push(r.j(`${name}${i}_${j}`, Array.isArray(anchor) ? anchor[i] : anchor, at(i, j))); this.x.push(new Vector3()); this.o.push(new Vector3()); }
    for (let k = 0; k < this.joints.length; k++) {
      const R = (q: number) => r.rest[this.joints[q]];
      this.down.push(k >= cols ? Vector3.Distance(R(k), R(k - cols)) : 0); this.side.push(k % cols ? Vector3.Distance(R(k), R(k - 1)) : 0);
    }
  }
  /** Bilinear skin weights for a sheet coordinate (0..1, 0..1). */
  bind = (u: number, v: number): number[] => {
    const a = clamp(u) * (this.cols - 1), b = clamp(v) * (this.rows - 1), i = Math.min(Math.max(0, this.cols - 2), Math.floor(a)), j = Math.min(this.rows - 2, Math.floor(b)), f = a - i, g = b - j, J = (c: number, w: number) => this.joints[w * this.cols + c];
    return this.cols === 1 ? [J(0, j), 1 - g, J(0, j + 1), g] : [J(i, j), (1 - f) * (1 - g), J(i + 1, j), f * (1 - g), J(i, j + 1), (1 - f) * g, J(i + 1, j + 1), f * g];
  };
  reset() { this.started = false; }
  step(dt: number, time: number, px: number, pz: number, sin: number, cos: number) {
    const { r, cols, rows, x, o, joints, w } = this, n = joints.length;
    const toW = (p: Vector3, out: Vector3) => out.set(px + p.x * cos + p.z * sin, p.y, pz - p.x * sin + p.z * cos);
    for (let i = 0; i < cols; i++) { r.place(joints[i]); toW(r.p[joints[i]], x[i]); }
    if (!this.started) {
      for (let k = cols; k < n; k++) { r.point(r.parent[joints[k]], r.rest[joints[k]], w); toW(w, x[k]); o[k].copyFrom(x[k]); } this.started = true;
    }
    const sub = clamp(Math.ceil(dt / 0.017), 1, 3), h = dt / sub;
    for (let q = 0; q < sub && h > 1e-5; q++) {
      for (let k = cols; k < n; k++) {
        const e = Math.exp(-this.drag * h), row = Math.floor(k / cols), g = this.wind * (0.4 + row / rows);
        w.copyFrom(x[k]).subtractInPlace(o[k]).scaleInPlace(e); const m = w.length(); if (m > 0.5) w.scaleInPlace(0.5 / m); o[k].copyFrom(x[k]);
        x[k].addInPlace(w); x[k].y -= this.gravity * h * h;
        x[k].x += noise(time * 0.9 + x[k].x * 0.4, row * 0.3, 3) * g * h * h * 9; x[k].z += (noise(time * 0.8 + x[k].z * 0.4, row * 0.3, 9)) * g * h * h * 9;
        if (this.stiff) { r.point(r.parent[joints[k]], r.rest[joints[k]], T4); toW(T4, T5); const f = 1 - Math.exp(-this.stiff * (1 - 0.7 * row / rows) * h); Vector3.LerpToRef(x[k], T5, f, x[k]); }
      }
      for (let it = 0; it < 3; it++) {
        for (let k = cols; k < n; k++) {
          pull(x[k - cols], x[k], this.down[k], k - cols < cols ? 0 : 0.35);
          if (k % cols) pull(x[k - 1], x[k], this.side[k], 0.5);
        }
        for (const c of this.caps) {
          toW(r.p[c.a], T4); toW(r.p[c.b], T5); T5.subtractInPlace(T4); const L = T5.lengthSquared();
          for (let k = cols; k < n; k++) {
            const t = clamp(Vector3.Dot(w.copyFrom(x[k]).subtractInPlace(T4), T5) / L); w.copyFrom(T5).scaleInPlace(t).addInPlace(T4); x[k].subtractToRef(w, w);
            const d = w.length(); if (d < c.r && d > 1e-4) x[k].addInPlace(w.scaleInPlace((c.r - d) / d));
          }
        }
        if (this.behind >= 0) {
          T4.set(0, 0, 1).rotateByQuaternionToRef(r.q[this.behind], T4); T4.y = 0; T4.normalize(); const bp = r.p[this.behind], fx = T4.x * cos + T4.z * sin, fz = T4.z * cos - T4.x * sin; toW(bp, T5);
          for (let k = cols; k < n; k++) { const over = (x[k].x - T5.x) * fx + (x[k].z - T5.z) * fz - this.behindZ - 0.35 * Math.floor(k / cols) / rows; if (over > 0) { x[k].x -= fx * over; x[k].z -= fz * over; o[k].x += (x[k].x - o[k].x) * 0.3; o[k].z += (x[k].z - o[k].z) * 0.3; } }
        }
        for (let k = cols; k < n; k++) if (x[k].y < this.floor) { x[k].y = this.floor; o[k].x = o[k].x + (x[k].x - o[k].x) * 0.4; o[k].z += (x[k].z - o[k].z) * 0.4; }
      }
    }
    for (let k = cols; k < n; k++) { const dx = x[k].x - px, dz = x[k].z - pz; r.p[joints[k]].set(dx * cos - dz * sin, x[k].y, dx * sin + dz * cos); }
    for (let k = 0; k < n; k++) {
      const a = k + cols < n ? k : k - cols, b = a + cols, i = k % cols, l = cols === 1 ? -1 : i > 0 ? k - 1 : k, m = i < cols - 1 ? k + 1 : k;
      r.rest[joints[b]].subtractToRef(r.rest[joints[a]], this.rd); r.p[joints[b]].subtractToRef(r.p[joints[a]], this.d);
      if (cols === 1) { this.rs.set(1, 0, 0); this.s.set(1, 0, 0).rotateByQuaternionToRef(r.q[r.parent[joints[k]]], this.s); }
      else { r.rest[joints[m]].subtractToRef(r.rest[joints[l]], this.rs); r.p[joints[m]].subtractToRef(r.p[joints[l]], this.s); }
      aim(this.rd, this.rs, this.d, this.s, r.q[joints[k]]);
    }
  }
}
const PL = new Vector3();
function pull(a: Vector3, b: Vector3, L: number, share: number) {
  b.subtractToRef(a, PL); const d = PL.length(); if (d < 1e-5) return; PL.scaleInPlace((d - L) / d);
  if (share) { a.addInPlace(T6.copyFrom(PL).scaleInPlace(share)); b.subtractInPlace(PL.scaleInPlace(1 - share)); } else b.subtractInPlace(PL);
}

// ---------- materials ----------
/** Living flame on a closed tongue mesh: vertex alpha carries height, noise eats the tip, edges fade. */
class FlamePlugin extends MaterialPluginBase {
  time = 0; amp = 0.1; cut = 0;
  constructor(m: Material) { super(m, 'Flame', 210, { FLAME: false }); this._enable(true); }
  override prepareDefinesBeforeAttributes(d: MaterialDefines) { (d as any).FLAME = true; (d as any)._needNormals = true; }
  override getClassName() { return 'FlamePlugin'; }
  override getUniforms() { const u = 'uniform vec4 flame;'; return { ubo: [{ name: 'flame', size: 4, type: 'vec4' }], vertex: `#ifdef FLAME\n${u}\n#endif`, fragment: `#ifdef FLAME\n${u}\n#endif` }; }
  override bindForSubMesh(u: UniformBuffer) { u.updateFloat4('flame', this.time, this.amp, this.cut, 0); }
  override getCustomCode(type: string): any {
    if (type === 'vertex') return {
      CUSTOM_VERTEX_DEFINITIONS: '#ifdef FLAME\nvarying vec3 vFl;\n#endif',
      CUSTOM_VERTEX_UPDATE_POSITION: `#ifdef FLAME
  vFl = position; float fk = color.a * color.a * flame.y;
  positionUpdated += fk * vec3(sin(flame.x * 7.0 + position.y * 5.0 + position.x * 9.0), 0.4 * sin(flame.x * 9.0 + position.x * 11.0), cos(flame.x * 6.0 + position.y * 6.0 + position.z * 9.0));
#endif`,
    };
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `#ifdef FLAME
varying vec3 vFl;
float fh(vec3 p){ return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.5453); }
float fn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(fh(i),fh(i+vec3(1,0,0)),f.x),mix(fh(i+vec3(0,1,0)),fh(i+vec3(1,1,0)),f.x),f.y),mix(mix(fh(i+vec3(0,0,1)),fh(i+vec3(1,0,1)),f.x),mix(fh(i+vec3(0,1,1)),fh(i+vec3(1,1,1)),f.x),f.y),f.z); }
#endif`,
      CUSTOM_FRAGMENT_BEFORE_FOG: `#ifdef FLAME
  float fT = vColor.a, fN = fn(vFl * 9.0 - vec3(0.0, flame.x * 4.5, 0.0)) * 0.65 + fn(vFl * 21.0 - vec3(0.0, flame.x * 8.0, 0.0)) * 0.35;
  float fE = abs(dot(normalize(vNormalW), viewDirectionW));
  float fA = smoothstep(0.0, 0.16, fN + 0.62 - fT * 1.05 - flame.z) * smoothstep(0.05, 0.5, fE);
  color.rgb = mix(vColor.rgb, vec3(1.0), smoothstep(0.55, 1.05, fE * (1.2 - fT) + fN * 0.25) * 0.85) * vEmissiveColor;
  color.a = fA * vDiffuseColor.a;
#endif`,
    };
  }
}
export type FlameMat = StandardMaterial & { flame: FlamePlugin };
export function flameMat(scene: Scene, name: string, alpha = 0.92): FlameMat {
  const m = glow(scene, name, '#ffffff', alpha) as FlameMat; m.flame = new FlamePlugin(m); m.backFaceCulling = true; m.alphaMode = Constants.ALPHA_COMBINE; return m;
}

// ---------- shared view plumbing ----------
export interface Surface { map?: Texture; heat?: Texture; bump?: Texture; rough: number; metal: number; rim?: number; color?: string }
export interface Look {
  /** Painted sheets, made once per scene and archetype. 'body' is metal or hide, 'soft' is cloth, leather, fur. */
  surf: (s: Scene) => { body: Surface; soft?: Surface };
  glow: string; fin?: { alpha: number; emissive: string; rough?: number };
}
interface Cached { baked: Baked; shade: Baked[string]; tris: number }
const sculpts = new Map<string, Cached>();
const maps = new WeakMap<Scene, Map<string, { n: number; t: ReturnType<Look['surf']> }>>();

export abstract class MonsterView implements ActorView {
  root: TransformNode; meshes: AbstractMesh[] = []; abstract height: number; tris = 0;
  body!: StandardMaterial; soft?: StandardMaterial; glowM?: StandardMaterial; flameM?: FlameMat; finM?: StandardMaterial;
  protected sheets: Sheet[] = []; protected sin = 0; protected cos = 1; protected vx = 0; protected vz = 0; protected jumped = true;
  /** Uniform scale from Entity.size. Poses, joints and cloth stay in unscaled root space; only world() and local() know about it. */
  protected size = 1;
  private skel!: Skeleton; private shade!: Mesh; private flashC = new Color3(); private flashT = 0; private flashD = 1; private lx = NaN; private lz = 0; protected glowBase!: Color3; protected heat = 1;
  constructor(protected stage: Stage, protected kind: string, protected rig: Rig, private look: Look) { this.root = new TransformNode(kind, stage.scene); }

  protected assemble(sculpt: (c: Clay) => void) {
    const { scene, shadows } = this.stage, k = this.kind, L = this.look;
    let s = sculpts.get(k); if (!s) { const c = new Clay(), q = new Clay(); sculpt(c); q.coarse = this.height * 0.13; sculpt(q); sculpts.set(k, (s = { baked: c.bake(), shade: q.bake().shade, tris: c.tris() })); }
    this.tris = s.tris;
    let per = maps.get(scene); if (!per) maps.set(scene, (per = new Map()));
    let t = per.get(k); if (!t) per.set(k, (t = { n: 0, t: L.surf(scene) })); t.n++;
    this.skel = new Skeleton(k, k, scene);
    this.rig.names.forEach((n, i) => { const r = this.rig.rest[i]; new Bone(n, this.skel, null, Matrix.Translation(r.x, r.y, r.z)); });
    this.skel.prepare(true);
    for (const [name, b] of Object.entries(s.baked)) {
      const m = stamp(scene, `${k}_${name}`, b); m.parent = this.root; m.skeleton = this.skel; this.meshes.push(m);
      // Effects sample the body by mesh size; the rest-pose weapons parked beside it must not count.
      const w = { body: 1, soft: 0.9, fin: 0.5 }[name] ?? 0.12; m.setBoundingInfo(new BoundingInfo(new Vector3(-1.2 * w, 0, -1.2 * w), new Vector3(1.2 * w, this.height * w, 1.2 * w)));
      if (name === 'body' || name === 'soft') {
        const S = t.t[name]!, mat = toon(scene, k + name, S.color ?? '#ffffff', { map: S.map, bump: S.bump, rough: S.rough, metal: S.metal, rim: S.rim ?? 0.4 });
        if (S.heat) mat.emissiveTexture = S.heat;
        if (name === 'body') this.body = mat; else this.soft = mat;
        m.material = mat; m.receiveShadows = true;
      } else if (name === 'glow') { this.glowM = glow(scene, k + 'G', L.glow); this.glowBase = this.glowM.emissiveColor.clone(); m.material = this.glowM; }
      else if (name === 'flame') { this.flameM = flameMat(scene, k + 'F'); m.material = this.flameM; m.alphaIndex = 20; }
      else if (name === 'fin') {
        this.finM = toon(scene, k + 'W', '#ffffff', { alpha: L.fin?.alpha ?? 0.8, emissive: L.fin?.emissive ?? '#000000', twoSided: true, rim: 0.7, rough: L.fin?.rough ?? 0.3 });
        m.hasVertexAlpha = true; m.material = this.finM; this.finM.separateCullingPass = true; m.alphaIndex = 10;
      }
    }
    this.castShade(s.shade);
  }
  /**
   * A sparse stand-in casts the shadow once per cascade in place of the full sculpt. It is taken out of the scene list
   * so that only the shadow pass, which walks its own render list, ever draws it.
   */
  private castShade(b: Baked[string]) {
    const m = this.shade = stamp(this.stage.scene, `${this.kind}_shade`, b); m.parent = this.root; m.skeleton = this.skel; m.material = this.body; m.isPickable = false;
    m.setBoundingInfo(new BoundingInfo(new Vector3(-3, 0, -3), new Vector3(3, this.height * 1.3, 3))); this.stage.scene.removeMesh(m); this.stage.shadows.addShadowCaster(m, false);
  }
  sync(e: Entity, dt: number, time: number) {
    dt = Math.min(dt, 0.1); const dx = e.x - this.lx, dz = e.z - this.lz; this.jumped = !(dx * dx + dz * dz < 4);
    if (this.jumped) { this.vx = this.vz = 0; this.sheets.forEach((s) => s.reset()); }
    else if (dt > 1e-4) { this.vx = damp(this.vx, dx / dt, 14, dt); this.vz = damp(this.vz, dz / dt, 14, dt); }
    this.lx = e.x; this.lz = e.z; this.sin = Math.sin(e.yaw); this.cos = Math.cos(e.yaw);
    const S = e.size ?? 1; if (S !== this.size) { this.height *= S / this.size; this.size = S; this.root.scaling.setAll(S); }
    this.root.position.set(e.x, groundAt(e.x, e.z), e.z); this.root.rotation.y = e.yaw;
    this.shade.computeWorldMatrix(true); this.pose(e, dt, time);
    for (const s of this.sheets) s.step(dt, time, e.x / S, e.z / S, this.sin, this.cos);
    this.upload();
    if (this.flameM) this.flameM.flame.time = time % 1000;
    let f = 0; if (this.flashT > 0) { this.flashT -= dt; f = clamp(this.flashT / this.flashD); }
    this.body.emissiveColor.set(this.flashC.r * f, this.flashC.g * f, this.flashC.b * f); this.soft?.emissiveColor.copyFrom(this.body.emissiveColor);
    if (this.body.emissiveTexture) this.body.emissiveTexture.level = this.heat * 1.5;
    if (this.glowM) { const g = 0.25 + 1.05 * this.heat; this.glowM.emissiveColor.set(this.glowBase.r * g + f, this.glowBase.g * g + f, this.glowBase.b * g + f); }
  }
  protected abstract pose(e: Entity, dt: number, time: number): void;
  private upload() {
    const r = this.rig, b = this.skel.bones;
    for (let i = 0; i < b.length; i++) { const s = Math.max(r.s[i], 1e-4); SC.set(s, s, s); Matrix.ComposeToRef(SC, r.q[i], r.p[i], b[i].getLocalMatrix()); }
    this.skel._markAsDirty();
  }
  /** Root space <-> world space, through the body's scale and the height of the ground it stands on. */
  protected world(p: Vector3, out: Vector3) { const o = this.root.position, S = this.size; return out.set(o.x + S * (p.x * this.cos + p.z * this.sin), o.y + S * p.y, o.z + S * (p.z * this.cos - p.x * this.sin)); }
  protected local(p: Vector3, out: Vector3) { const o = this.root.position, S = this.size, x = (p.x - o.x) / S, z = (p.z - o.z) / S; return out.set(x * this.cos - z * this.sin, (p.y - o.y) / S, x * this.sin + z * this.cos); }
  /** Puts a world-space foot `up` body units above the ground under it, so feet follow a slope one by one. */
  protected settle(p: Vector3, up: number) { p.y = groundAt(p.x, p.z) + up * this.size; return p; }
  abstract blades(): { base: Vector3; tip: Vector3; color: string }[];
  flash(color: string, dur: number) { Color3.FromHexString(color).scaleToRef(0.75, this.flashC); this.flashT = this.flashD = Math.max(0.03, dur); this.struck(); }
  /** Physical reaction to a hit that does not interrupt the current action. */
  protected struck() {}
  dispose() {
    this.stage.shadows.removeShadowCaster(this.shade, false); this.shade.dispose(); for (const m of this.meshes) m.dispose();
    for (const m of [this.body, this.soft, this.glowM, this.flameM, this.finM]) m?.dispose(false, false);
    const per = maps.get(this.stage.scene), t = per?.get(this.kind); if (t && --t.n <= 0) { for (const q of [t.t.body, t.t.soft]) { q?.map?.dispose(); q?.heat?.dispose(); q?.bump?.dispose(); } per!.delete(this.kind); }
    this.skel.dispose(); this.root.dispose();
  }
}
const SC = new Vector3();
