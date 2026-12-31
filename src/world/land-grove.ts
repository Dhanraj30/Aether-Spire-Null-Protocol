import { BoundingInfo, Geometry, type Material, Matrix, Mesh, Quaternion, SubMesh, Vector3, VertexBuffer } from '@babylonjs/core';
import type { Stage } from '../render/stage';
import type { Kit, Spot } from './forest-kit';

/**
 * Instanced foliage and masonry: every kind of thing is one mesh per level of detail. As the camera moves, the copies are dealt
 * out again: near ones to the full model, far ones to a few big cards, those behind the camera to nobody.
 */
export interface Kind { /** Distance in metres up to which each level is used; the last one is where it disappears. */ at: number[]; mat: Material; /** Level of detail (0..) up to which it throws a shadow. */ cast?: number; /** Side of the squares copies are grouped in, metres; 0 = each on its own. */ cell?: number; /** Metres kept behind the camera, for shadows that fall into view. */ back?: number }
interface Cell { x: number; z: number; r: number; n: number; m: Float32Array; c: Float32Array; lod: number }
interface Batch { back: number; cells: Cell[]; at: number[]; lods: { mesh: Mesh; mx: Float32Array; col: Float32Array; n: number; tris: number; casts: boolean }[] }

export class Grove {
  private sets: Batch[] = []; private byName = new Map<string, Batch>(); private lx = 1e9; private lz = 1e9; private lf = 0; private clock = 9; /** Drawing distance, 1 = full. */ reach = 1;
  constructor(private stage: Stage, private kit: Kit) {}
  /** One kind and all its copies. */
  add(name: string, spots: Spot[], k: Kind) { for (const _ of this.sow(name, spots, k)); }
  /** The same in small steps, for things that are made while the game runs. */
  *sow(name: string, spots: Spot[], k: Kind): Generator<void> {
    const M = this.kit.models.get(name), sc = this.stage.scene, e = sc.getEngine(); if (!M || !spots.length) return; const by = new Map<string, Spot[]>(), size = k.cell ?? 0;
    for (let i = 0; i < spots.length; i++) { const s = spots[i], key = size ? Math.floor(s.x / size) + ',' + Math.floor(s.z / size) : '' + i, l = by.get(key); if (l) l.push(s); else by.set(key, [s]); if (i % 3000 === 2999) yield; }
    const t = new Matrix(), q = new Quaternion(), s = new Vector3(), p = new Vector3(), lo = new Vector3(1e9, 1e9, 1e9), hi = new Vector3(-1e9, -1e9, -1e9), R = Math.max(M.hi.x, M.hi.z, -M.lo.x, -M.lo.z, 0.1);
    const cells: Cell[] = []; let done = 0; for (const l of by.values()) {
      const n = l.length, m = new Float32Array(n * 16), c = new Float32Array(n * 4); let x = 0, z = 0;
      l.forEach((i, j) => { s.setAll(i.s); Quaternion.RotationYawPitchRollToRef(i.ry, i.tx ?? 0, i.tz ?? 0, q); p.set(i.x, i.y, i.z); Matrix.ComposeToRef(s, q, p, t); t.copyToArray(m, j * 16); const o = i.c ?? [1, 1, 1]; c.set([o[0], o[1], o[2], M.solid ? i.moss ?? 0 : 1], j * 4); x += i.x / n; z += i.z / n; const w = R * i.s; lo.minimizeInPlaceFromFloats(i.x - w, i.y + M.lo.y * i.s - w * 0.3, i.z - w); hi.maximizeInPlaceFromFloats(i.x + w, i.y + M.hi.y * i.s + w * 0.3, i.z + w); });
      cells.push({ x, z, r: Math.max(...l.map((i) => Math.hypot(i.x - x, i.z - z) + R * i.s)), n, m, c, lod: -1 }); if ((done += n) > 1500) { done = 0; yield; }
    }
    const lods = k.at.map((_, l) => {
      const L = M.lods[Math.min(l, M.lods.length - 1)], mesh = new Mesh(`land-${name}-${l}`, sc), g = new Geometry(mesh.name + mesh.uniqueId, sc);
      for (const [b, kd, w] of [[M.nor, VertexBuffer.NormalKind, 3], [M.uv, VertexBuffer.UVKind, 2], [M.splat, 'splat', 4], [M.pos, VertexBuffer.PositionKind, 3]] as const) g.setVerticesBuffer(new VertexBuffer(e, b, kd, false, false, w, false, 0, w), M.verts);
      g.setIndices(M.idx, M.verts); g.applyToMesh(mesh); mesh.doNotSyncBoundingInfo = true; const mx = new Float32Array(spots.length * 16), col = new Float32Array(spots.length * 4); mesh.thinInstanceSetBuffer('matrix', mx, 16, false); mesh.thinInstanceSetBuffer('color', col, 4, false);
      mesh.setBoundingInfo(new BoundingInfo(lo, hi)); mesh.freezeWorldMatrix(); mesh.isPickable = false; mesh.receiveShadows = true; mesh.material = k.mat; mesh.subMeshes = []; new SubMesh(0, L.v0, L.v, L.i0, L.i, mesh, undefined, false); mesh.setEnabled(false);
      return { mesh, mx, col, n: 0, tris: L.i / 3, casts: k.cast !== undefined && l <= k.cast };
    });
    const set = { back: k.back ?? 12, cells, at: k.at, lods }; this.sets.push(set); this.byName.set(name, set); this.lx = 1e9;
  }
  /** Takes away copy i of a kind whose copies stand on their own (no cell). */
  remove(name: string, i: number) { const c = this.byName.get(name)?.cells[i]; if (c) { c.n = 0; c.m = c.c = new Float32Array(0); this.lx = 1e9; } }
  /** Meshes to warm up shaders with. */
  get meshes(): Mesh[] { return this.sets.map((s) => s.lods[0].mesh); }
  update(dt: number, cam: { x: number; z: number }, yaw: number) {
    this.clock += dt; const turn = Math.abs(Math.atan2(Math.sin(yaw - this.lf), Math.cos(yaw - this.lf))), moved = Math.hypot(cam.x - this.lx, cam.z - this.lz);
    if ((moved < 1.2 && turn < 0.16) || (this.clock < 0.08 && moved < 6)) return; this.lx = cam.x; this.lz = cam.z; this.lf = yaw; this.clock = 0; const fx = Math.sin(yaw), fz = Math.cos(yaw);
    for (const s of this.sets) {
      for (const l of s.lods) l.n = 0; const far = s.at[s.at.length - 1] * this.reach;
      for (const c of s.cells) {
        const dx = c.x - cam.x, dz = c.z - cam.z, d = Math.max(0, Math.hypot(dx, dz) - Math.min(c.r, 8)); if (d > far) { c.lod = -1; continue; } if (dx * fx + dz * fz < -(c.r + s.back)) continue; // some stay behind the camera, for their shadows
        let l = 0; while (l < s.at.length - 1 && d > s.at[l] * this.reach + (c.lod === l ? 1.5 : 0)) l++; c.lod = l; const o = s.lods[l]; o.mx.set(c.m, o.n * 16); o.col.set(c.c, o.n * 4); o.n += c.n;
      }
      for (const l of s.lods) { const on = l.n > 0, was = l.mesh.isEnabled(); if (on) { l.mesh.thinInstanceCount = l.n; l.mesh.thinInstancePartialBufferUpdate('matrix', l.mx.subarray(0, l.n * 16), 0); l.mesh.thinInstancePartialBufferUpdate('color', l.col.subarray(0, l.n * 4), 0); } if (on !== was) { l.mesh.setEnabled(on); if (l.casts) { if (on) this.stage.shadows.addShadowCaster(l.mesh, false); else this.stage.shadows.removeShadowCaster(l.mesh, false); } } }
    }
  }
  hide() { for (const s of this.sets) for (const l of s.lods) if (l.mesh.isEnabled()) { l.mesh.setEnabled(false); if (l.casts) this.stage.shadows.removeShadowCaster(l.mesh, false); } this.lx = 1e9; }
  stats() { let on = 0, tris = 0; for (const s of this.sets) for (const l of s.lods) if (l.mesh.isEnabled()) { on++; tris += l.n * l.tris; } return { on, tris }; }
  dispose() { this.hide(); for (const s of this.sets) for (const l of s.lods) l.mesh.dispose(); this.sets = []; }
}
