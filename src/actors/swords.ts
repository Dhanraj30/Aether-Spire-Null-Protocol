import { BoundingInfo, DynamicTexture, Mesh, Scene, Texture, TransformNode, Vector3, VertexData, type Skeleton, type StandardMaterial } from '@babylonjs/core';
import type { Stage } from '../render/stage';
import { ink, toon } from '../render/toon';
import { V } from './people-geo';
import { B, armDir, joints, palmDir, type Frame } from './rig';
import { SEAT, SHEATH } from './sheaths';
import { cast, DESIGNS, paintSword, swordGlow } from './sword-designs';
import { CELL, Kit, TEX_H, TEX_W } from './sword-kit';

/**
 * Swords and scabbards of the two leads. They are one mesh with one material, apart from the body, so another blade is
 * put in the hand by swapping vertices and a picture. Shapes: sword-designs.ts. Where scabbards hang: sheaths.ts.
 */
export type Bearer = 'hero' | 'vanguard';
const known = (id: string) => (Object.hasOwn(DESIGNS, id) ? id : 'wayfarer');
const held = { id: 'wayfarer', lv: 0 };
/** What both leads carry from now on: each has their own version of every blade. Cheap enough to call every frame. */
export function wield(id: string, lv: number): void { held.id = known(id); held.lv = lv; }

// ---------------------------------------------------------------- shapes, made once per look
interface Shape { sword: Kit; sheath: Kit; tip: number }
const shapes = new Map<string, Shape>();
export function swordShape(id: string, lv: number, slim: boolean): Shape {
  const key = `${id}${lv}${slim}`; let s = shapes.get(key); if (s) return s;
  const c = cast(known(id), slim, lv), sword = new Kit(), sheath = new Kit(); DESIGNS[known(id)].form(sword, c); sheath.blades.push(...sword.blades); sheath.scabbard(SEAT, { lv, round: slim ? 2.2 : 2.7 });
  shapes.set(key, (s = { sword, sheath, tip: c.tip })); return s;
}
/** The second blade is the smaller sister of the first. */
const OFF = (x: number, y: number, z: number): [number, number, number] => [x * 0.8, y * 0.92, z > 0.1 ? 0.1 + (z - 0.1) * 0.86 : z];
class Bundle {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; idx: number[] = []; bone: number[] = [];
  add(k: Kit, o: Vector3, X: Vector3, Y: Vector3, Z: Vector3, bone: number, off = false) {
    const g = k.g, base = this.pos.length / 3, mirrored = Vector3.Dot(Vector3.Cross(X, Y), Z) < 0;
    for (let i = 0; i < g.pos.length; i += 3) {
      const [x, y, z] = off ? OFF(g.pos[i], g.pos[i + 1], g.pos[i + 2]) : [g.pos[i], g.pos[i + 1], g.pos[i + 2]], a = g.nor[i], b = g.nor[i + 1], c = g.nor[i + 2];
      this.pos.push(o.x + X.x * x + Y.x * y + Z.x * z, o.y + X.y * x + Y.y * y + Z.y * z, o.z + X.z * x + Y.z * y + Z.z * z);
      this.nor.push(X.x * a + Y.x * b + Z.x * c, X.y * a + Y.y * b + Z.y * c, X.z * a + Y.z * b + Z.z * c); this.bone.push(bone);
    }
    // Drawn for the right hand, whose frame is mirrored; elsewhere writing is turned over.
    const over = !mirrored && k.blades.some((b) => b.script), strip = CELL.blade.h;
    for (let i = 0; i < g.uv.length; i += 2) { const y = (1 - g.uv[i + 1]) * TEX_W; this.uv.push(g.uv[i], 1 - (over && y < strip ? strip - y : y) / TEX_H); }
    for (let i = 0; i < g.idx.length; i += 3) this.idx.push(base + g.idx[i], base + g.idx[i + (mirrored ? 2 : 1)], base + g.idx[i + (mirrored ? 1 : 2)]);
  }
  pour(m: Mesh) {
    const d = new VertexData(); d.positions = this.pos; d.normals = this.nor; d.uvs = this.uv; d.indices = this.idx;
    if (this.bone.some((b) => b >= 0)) { d.matricesIndices = this.bone.flatMap((b) => [b, 0, 0, 0]); d.matricesWeights = this.bone.flatMap(() => [1, 0, 0, 0]); }
    d.applyToMesh(m, false);
  }
}
const bundles = new Map<string, Bundle>();
function bundle(who: Bearer, f: Frame, id: string, lv: number, dual: boolean): Bundle {
  const key = `${who}${id}${lv}${dual}`; let b = bundles.get(key); if (b) return b;
  const s = swordShape(id, lv, who === 'vanguard'), J = joints(f); b = new Bundle();
  for (const right of dual ? [true, false] : [true]) {
    const h = SHEATH[right ? who : 'heroOff'], n = right ? 1 : -1;
    b.add(s.sword, J[h.weapon], armDir(n), palmDir(n), V(0, 0, 1), h.weapon, !right); b.add(s.sheath, h.origin, h.edge, h.y, h.dir, right ? B.scabR : B.scabL, !right);
  }
  bundles.set(key, b); return b;
}

// ---------------------------------------------------------------- pictures
const paper = new Map<string, [HTMLCanvasElement, HTMLCanvasElement]>();
function pictures(id: string, lv: number) {
  const key = id + lv; let p = paper.get(key); if (p) return p;
  p = [0, 1].map(() => { const c = document.createElement('canvas'); c.width = TEX_W; c.height = TEX_H; return c; }) as [HTMLCanvasElement, HTMLCanvasElement];
  paintSword(id, cast(id, false, lv), p[0].getContext('2d', { willReadFrequently: true })!, p[1].getContext('2d', { willReadFrequently: true })!); paper.set(key, p); return p;
}
const prints = new WeakMap<Scene, Map<string, [Texture, Texture]>>();
function textures(scene: Scene, id: string, lv: number): [Texture, Texture] {
  let m = prints.get(scene); if (!m) prints.set(scene, (m = new Map()));
  let t = m.get(id + lv); if (t) return t;
  t = pictures(id, lv).map((c, i) => { const d = new DynamicTexture(`sword-${id}${lv}-${i}`, { width: TEX_W, height: TEX_H }, scene, true); d.getContext().drawImage(c, 0, 0); d.update(); d.anisotropicFilteringLevel = 8; d.wrapU = d.wrapV = Texture.CLAMP_ADDRESSMODE; return d; }) as unknown as [Texture, Texture];
  m.set(id + lv, t); return t;
}
const steel = (scene: Scene, id: string, lv: number): StandardMaterial => { const [map, light] = textures(scene, id, lv), m = toon(scene, 'person-arms', '#ffffff', { map, rough: 0.34, metal: 0.55, rim: 0.35 }); m.emissiveTexture = light; return m; };

/** A blade to look at, point down, standing on its tip at the origin. One metre of sword is `s` metres high. */
export function swordOnShow(stage: Stage, id: string, s: number): Mesh {
  const b = new Bundle(), S = swordShape(id, 1, false), m = new Mesh('sword-show', stage.scene); b.add(S.sword, V(0, S.tip * s, 0), V(s, 0, 0), V(0, 0, s), V(0, -s, 0), -1); b.pour(m);
  m.material = steel(stage.scene, id, 1); m.isPickable = false; ink(m, 0.012); return m;
}

// ---------------------------------------------------------------- in the hand
export class Arms {
  readonly mesh: Mesh; readonly mat: StandardMaterial; color = ''; tip = 1;
  private key = ''; private fresh = false;
  constructor(stage: Stage, private readonly who: Bearer, private readonly frame: Frame, skeleton: Skeleton, root: TransformNode) {
    const m = (this.mesh = new Mesh(`${who}-arms`, stage.scene)); m.skeleton = skeleton; m.numBoneInfluencers = 1; m.parent = root; m.isPickable = false; m.receiveShadows = true;
    this.mat = steel(stage.scene, held.id, held.lv); this.mat.uniqueId += 1e7; m.material = this.mat; m.metadata = { carried: true };
    this.tick(false); this.fresh = true; ink(m, 0.006); stage.shadows.addShadowCaster(m);
    m.setBoundingInfo(new BoundingInfo(new Vector3(-1.5, -0.4, -1.5), new Vector3(1.5, 3, 1.5))); m.doNotSyncBoundingInfo = true; m.alwaysSelectAsActiveMesh = true;
  }
  /** Puts the wielded blade in the hand. True when it was changed. */
  tick(dual: boolean): boolean {
    const { id, lv } = held, two = dual && this.who === 'hero', key = id + lv + two; if (key === this.key) { const f = this.fresh; this.fresh = false; return f; } this.key = key; this.fresh = false;
    const box = this.mesh.getBoundingInfo(); bundle(this.who, this.frame, id, lv, two).pour(this.mesh); if (this.mesh.doNotSyncBoundingInfo) this.mesh.setBoundingInfo(box);
    const [map, light] = textures(this.mesh.getScene(), id, lv); this.mat.diffuseTexture = map; this.mat.emissiveTexture = light;
    this.color = swordGlow(id); this.tip = swordShape(id, lv, this.who === 'vanguard').tip; return true;
  }
  /** Where the trail of blade i ends, metres from the hand. */
  reach(i: number): number { return i ? OFF(0, 0, this.tip)[2] : this.tip; }
}
/** One sword (or its scabbard) alone, for looking at. */
export function swordMesh(scene: Scene, id: string, lv: number, slim: boolean, what: 'sword' | 'sheath' = 'sword'): Mesh {
  const m = new Mesh(`sword-${id}`, scene), b = new Bundle(); b.add(swordShape(id, lv, slim)[what], V(0, 0, 0), V(1, 0, 0), V(0, 1, 0), V(0, 0, 1), -1); b.pour(m); m.material = steel(scene, id, lv); ink(m, 0.006); return m;
}

// ---------------------------------------------------------------- on paper: menus draw the real sword without the 3D engine
const pixels = new Map<string, [Uint8ClampedArray, Uint8ClampedArray]>(); let work: { c: HTMLCanvasElement; z: Float32Array } | null = null;
/** Draws a sword into a canvas, turned by `spin` about its blade and leaning by `tilt`. Point to the right at tilt 0. */
export function drawSword(cv: HTMLCanvasElement, id: string, lv: number, o: { slim?: boolean; spin?: number; tilt?: number; fill?: number } = {}): void {
  id = known(id); const key = id + lv; let px = pixels.get(key); if (!px) pixels.set(key, (px = pictures(id, lv).map((c) => c.getContext('2d')!.getImageData(0, 0, TEX_W, TEX_H).data) as [Uint8ClampedArray, Uint8ClampedArray]));
  const S = 2, w = cv.width * S, h = cv.height * S; work ??= { c: document.createElement('canvas'), z: new Float32Array(0) }; if (work.c.width !== w || work.c.height !== h) { work.c.width = w; work.c.height = h; work.z = new Float32Array(w * h); }
  const ctx = work.c.getContext('2d', { willReadFrequently: true })!, im = ctx.createImageData(w, h), D = im.data, Z = work.z.fill(-1e9), { sword, tip } = swordShape(id, lv, o.slim ?? false), g = sword.g;
  const a = o.spin ?? 0, t = o.tilt ?? 0, ca = Math.cos(a), sa = Math.sin(a), ct = Math.cos(t), st = Math.sin(t), long = tip + 0.15, k = (o.fill ?? 0.94) * Math.min(w / (long * Math.abs(ct) + 0.3 * Math.abs(st)), h / (long * Math.abs(st) + 0.3 * Math.abs(ct))), mz = (tip - 0.15) / 2;
  const n = g.pos.length / 3, X = new Float32Array(n), Y = new Float32Array(n), Q = new Float32Array(n), L = new Float32Array(n), G = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = g.pos[i * 3], y = g.pos[i * 3 + 1], z = g.pos[i * 3 + 2] - mz, u = x * ca - y * sa; Q[i] = x * sa + y * ca; X[i] = w / 2 + (z * ct - u * st) * k; Y[i] = h / 2 - (z * st + u * ct) * k;
    let nx = g.nor[i * 3], nq = g.nor[i * 3 + 1]; const nz = g.nor[i * 3 + 2]; [nx, nq] = [nx * ca - nq * sa, nx * sa + nq * ca]; if (nq < 0) { nx = -nx; nq = -nq; }
    L[i] = 0.5 + 0.62 * Math.max(0, nx * 0.5 + nq * 0.75 - nz * 0.3); G[i] = Math.max(0, nx * 0.3 + nq * 0.93 - nz * 0.15) ** 14 * 70;
  }
  for (let i = 0; i < g.idx.length; i += 3) {
    const A = g.idx[i], F = g.idx[i + 1], C = g.idx[i + 2], x0 = X[A], y0 = Y[A], x1 = X[F], y1 = Y[F], x2 = X[C], y2 = Y[C], ar = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (Math.abs(ar) < 1e-6) continue;
    const ya = Math.max(0, Math.ceil(Math.min(y0, y1, y2))), yb = Math.min(h - 1, Math.floor(Math.max(y0, y1, y2))), xa = Math.max(0, Math.ceil(Math.min(x0, x1, x2))), xb = Math.min(w - 1, Math.floor(Math.max(x0, x1, x2)));
    for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
      const q = ((x - x0) * (y2 - y0) - (x2 - x0) * (y - y0)) / ar, r = ((x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)) / ar, p = 1 - q - r; if (q < -1e-4 || r < -1e-4 || p < -1e-4) continue;
      const d = p * Q[A] + q * Q[F] + r * Q[C], j = y * w + x; if (d <= Z[j]) continue; Z[j] = d;
      const u = p * g.uv[A * 2] + q * g.uv[F * 2] + r * g.uv[C * 2], v = 1 - (p * g.uv[A * 2 + 1] + q * g.uv[F * 2 + 1] + r * g.uv[C * 2 + 1]), m = (Math.min(TEX_H - 1, (v * TEX_W) | 0) * TEX_W + Math.min(TEX_W - 1, (u * TEX_W) | 0)) * 4, l = p * L[A] + q * L[F] + r * L[C], s = p * G[A] + q * G[F] + r * G[C];
      for (let c = 0; c < 3; c++) D[j * 4 + c] = px[0][m + c] * l + s + px[1][m + c] * 0.8; D[j * 4 + 3] = 255;
    }
  }
  ctx.putImageData(im, 0, 0); const out = cv.getContext('2d')!; out.clearRect(0, 0, cv.width, cv.height); out.imageSmoothingQuality = 'high';
  if (lv > 2) { out.save(); out.shadowColor = swordGlow(id); out.shadowBlur = cv.height * 0.12; out.drawImage(work.c, 0, 0, cv.width, cv.height); out.restore(); } else out.drawImage(work.c, 0, 0, cv.width, cv.height);
}
