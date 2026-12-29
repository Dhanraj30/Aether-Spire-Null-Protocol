import { BoundingInfo, Buffer, Geometry, Matrix, Mesh, Quaternion, type Scene, type StandardMaterial, SubMesh, Vector3, VertexBuffer } from '@babylonjs/core';
import { grab } from './forest-way';

/** Models of public/models/forest.glb (made by model-lab/forest/kit.py): shared vertex buffers, all levels of detail in one index list. */
export interface Spot { x: number; y: number; z: number; s: number; ry: number; tx?: number; tz?: number; c?: [number, number, number]; moss?: number }
interface Model { solid: boolean; pos: Buffer; nor: Buffer; uv: Buffer; splat: Buffer; idx: Uint16Array | Uint32Array; verts: number; lods: { v0: number; v: number; i0: number; i: number }[]; lo: Vector3; hi: Vector3 }
type Gltf = { meshes: { name: string; primitives: { attributes: Record<string, number>; indices: number; material: number }[] }[]; accessors: { bufferView: number; componentType: number; count: number; type: string }[]; bufferViews: { byteOffset: number; byteLength: number }[] };

export class Kit {
  readonly models = new Map<string, Model>(); private dead = false;
  constructor(private scene: Scene) {}
  /** Reads the file; one model per frame goes to the graphics card. */
  async load(url: string, frame: () => Promise<void>): Promise<void> {
    const b = await (await grab(url)).arrayBuffer(), dv = new DataView(b); if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a glb: ' + url);
    const jl = dv.getUint32(12, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 20, jl))) as Gltf, bin = 28 + jl, W: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
    const read = (k: number): { a: ArrayLike<number>; w: number } => { const q = J.accessors[k], v = J.bufferViews[q.bufferView], n = W[q.type], o = bin + v.byteOffset; if (q.componentType === 5126) return { a: new Float32Array(b, o, q.count * n), w: n }; if (q.componentType === 5120) return { a: new Int8Array(b, o, v.byteLength), w: 4 }; if (q.componentType === 5123) return { a: new Uint16Array(b, o, q.count * n), w: n }; return { a: new Uint32Array(b, o, q.count * n), w: n }; };
    const by = new Map<string, Gltf['meshes']>(); for (const m of J.meshes) { const n = m.name.replace(/_\d$/, ''), l = by.get(n); if (l) l.push(m); else by.set(n, [m]); }
    for (const [name, ms] of by) {
      await frame(); if (this.dead) return; const L = ms.map((m) => { const p = m.primitives[0], a = p.attributes; return { p: read(a.POSITION), n: read(a.NORMAL), u: read(a.TEXCOORD_0), s: read(a._SPLAT), i: read(p.indices) }; }), nv = L.reduce((s, l) => s + l.p.a.length / 3, 0), ni = L.reduce((s, l) => s + l.i.a.length, 0);
      const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), S = new Float32Array(nv * 4), I = nv < 65536 ? new Uint16Array(ni) : new Uint32Array(ni), lods: Model['lods'] = [], lo = new Vector3(1e9, 1e9, 1e9), hi = new Vector3(-1e9, -1e9, -1e9); let v0 = 0, i0 = 0;
      for (const l of L) {
        const n = l.p.a.length / 3; for (let k = 0; k < n; k++) { const x = l.p.a[k * 3], y = l.p.a[k * 3 + 1], z = -l.p.a[k * 3 + 2]; P[(v0 + k) * 3] = x; P[(v0 + k) * 3 + 1] = y; P[(v0 + k) * 3 + 2] = z; lo.minimizeInPlaceFromFloats(x, y, z); hi.maximizeInPlaceFromFloats(x, y, z); N[(v0 + k) * 3] = l.n.a[k * 4] / 127; N[(v0 + k) * 3 + 1] = l.n.a[k * 4 + 1] / 127; N[(v0 + k) * 3 + 2] = -l.n.a[k * 4 + 2] / 127; if (!l.n.a[k * 4] && !l.n.a[k * 4 + 1] && !l.n.a[k * 4 + 2]) N[(v0 + k) * 3] = Math.sign(x) || 1; /* the heart of a log's end has no slope of its own */ U[(v0 + k) * 2] = l.u.a[k * 2] / 65535; U[(v0 + k) * 2 + 1] = 1 - l.u.a[k * 2 + 1] / 65535; }
        S.set(l.s.a, v0 * 4); for (let k = 0; k < l.i.a.length; k++) I[i0 + k] = l.i.a[k] + v0; lods.push({ v0, v: n, i0, i: l.i.a.length }); v0 += n; i0 += l.i.a.length;
      }
      const e = this.scene.getEngine(), B = (d: Float32Array, w: number) => new Buffer(e, d, false, w); this.models.set(name, { solid: ms[0].primitives[0].material === 0, pos: B(P, 3), nor: B(N, 3), uv: B(U, 2), splat: B(S, 4), idx: I, verts: nv, lods, lo, hi });
    }
  }
  /** Copies of one model as a single mesh, whose level of detail is a range of its index list. */
  plant(name: string, at: Spot[], mat: StandardMaterial, cast: boolean): Batch {
    const M = this.models.get(name)!, sc = this.scene, e = sc.getEngine(), m = new Mesh('forest-' + name, sc), g = new Geometry(m.name + m.uniqueId, sc);
    for (const [b, k, w] of [[M.nor, VertexBuffer.NormalKind, 3], [M.uv, VertexBuffer.UVKind, 2], [M.splat, 'splat', 4], [M.pos, VertexBuffer.PositionKind, 3]] as const) g.setVerticesBuffer(new VertexBuffer(e, b, k, false, false, w, false, 0, w), M.verts);
    g.setIndices(M.idx, M.verts); g.applyToMesh(m); m.doNotSyncBoundingInfo = true;
    const n = at.length, mx = new Float32Array(n * 16), col = new Float32Array(n * 4), t = new Matrix(), q = new Quaternion(), s = new Vector3(), p = new Vector3(), lo = new Vector3(1e9, 1e9, 1e9), hi = new Vector3(-1e9, -1e9, -1e9), R = Math.max(M.hi.x, M.hi.z, -M.lo.x, -M.lo.z);
    at.forEach((i, k) => { s.setAll(i.s); Quaternion.RotationYawPitchRollToRef(i.ry, i.tx ?? 0, i.tz ?? 0, q); p.set(i.x, i.y, i.z); Matrix.ComposeToRef(s, q, p, t); t.copyToArray(mx, k * 16); const c = i.c ?? [1, 1, 1]; col.set([c[0], c[1], c[2], M.solid ? i.moss ?? 0 : 1], k * 4); const r = R * i.s, v = i.tx || i.tz ? r : 0; lo.minimizeInPlaceFromFloats(i.x - r, i.y + M.lo.y * i.s - v * 0.5, i.z - r); hi.maximizeInPlaceFromFloats(i.x + r, i.y + M.hi.y * i.s + v * 0.5, i.z + r); });
    m.thinInstanceSetBuffer('matrix', mx, 16, true); m.thinInstanceSetBuffer('color', col, 4, true); m.setBoundingInfo(new BoundingInfo(lo, hi)); m.freezeWorldMatrix(); m.isPickable = false; m.receiveShadows = true; m.material = mat;
    m.subMeshes = []; const subs = M.lods.map((l) => new SubMesh(0, l.v0, l.v, l.i0, l.i, m, undefined, false)); m.subMeshes = [subs[0]]; m.setEnabled(false);
    return { mesh: m, subs, lod: 0, x: (lo.x + hi.x) / 2, z: (lo.z + hi.z) / 2, r: at.reduce((a, i) => Math.max(a, Math.hypot(i.x - (lo.x + hi.x) / 2, i.z - (lo.z + hi.z) / 2)), 0), cast, casting: false, on: false, name, tris: M.lods.map((l) => (l.i / 3) * n) };
  }
  dispose() { this.dead = true; for (const m of this.models.values()) for (const b of [m.pos, m.nor, m.uv, m.splat]) b.dispose(); this.models.clear(); }
}
/** x, z, r: circle around the feet of all copies. */
export interface Batch { mesh: Mesh; subs: SubMesh[]; lod: number; x: number; z: number; r: number; cast: boolean; casting: boolean; on: boolean; name: string; tris: number[] }
