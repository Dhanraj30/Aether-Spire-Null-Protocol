import { Matrix, type Mesh, Quaternion, type StandardMaterial, Vector3 } from '@babylonjs/core';
import type { Circle } from '../core/types';
import type { Kit } from './forest-kit';
import type { Grove } from './land-grove';

/** Middles of the nine pieces of the jar (Voronoi fracture, model-lab/land/props.py): x, y, z in the jar's own frame. */
const MID = [[0.083, 0.085, -0.008], [-0.078, 0.117, 0.063], [-0.011, 0.162, -0.136], [0.093, 0.313, 0.133], [-0.164, 0.376, -0.035], [0.137, 0.460, -0.091], [-0.050, 0.578, 0.141], [-0.066, 0.634, -0.099], [0.097, 0.679, 0.043]];
const HOLD = 14, GONE = 16, tq = new Quaternion(), dq = new Quaternion(), pq = new Vector3(), sq = new Vector3(), ax = new Vector3(), tm = new Matrix(), zero = Matrix.Scaling(0, 0, 0);
export interface Jar { x: number; y: number; z: number; ry: number; s: number }
interface Bit { p: Vector3; v: Vector3; q: Quaternion; w: Vector3; floor: number; still: boolean }

/** Old jars of the abbey. A blade that passes breaks them into the pieces they were cut into; the pieces lie there for a while. Only for the eye. */
export class Urns {
  private live = new Map<number, { t: number; bits: Bit[] }>(); private broken = new Set<number>(); private due: { i: number; t: number; dx: number; dz: number }[] = []; private pieces: Mesh[];
  constructor(kit: Kit, private grove: Grove, private jars: Jar[], private solid: Circle[], mat: StandardMaterial) {
    const col: [number, number, number] = [0.95, 0.9, 0.84];
    this.pieces = MID.map((_, k) => { const m = kit.plant('shard' + k, jars.map((j) => ({ ...j, c: col, moss: -0.1 })), mat, false).mesh; m.thinInstanceSetBuffer('matrix', new Float32Array(jars.length * 16), 16, false); return m; });   // all zero: nothing to see; not static, for the pieces move
  }
  get left(): number { return this.jars.length - this.broken.size; }
  /** Someone at x, z strikes towards yaw. Returns how many jars break. */
  strike(x: number, z: number, yaw: number, reach = 2.3): number {
    let n = 0; const fx = Math.sin(yaw), fz = Math.cos(yaw);
    this.jars.forEach((j, i) => { const dx = j.x - x, dz = j.z - z, d = Math.hypot(dx, dz) || 1e-3; if (this.broken.has(i) || d > reach || (d > 0.7 && (dx * fx + dz * fz) / d < 0.2)) return; this.broken.add(i); this.due.push({ i, t: 0.12, dx: dx / d, dz: dz / d }); n++; }); return n;
  }
  update(dt: number) {
    for (const e of this.due) if ((e.t -= dt) <= 0) this.burst(e.i, e.dx, e.dz); this.due = this.due.filter((e) => e.t > 0); if (!this.live.size) return;
    const h = Math.min(dt, 0.04);
    for (const [i, L] of this.live) {
      L.t += dt; const s = this.jars[i].s * Math.max(0, Math.min(1, (GONE - L.t) / (GONE - HOLD)));
      L.bits.forEach((b, k) => {
        if (!b.still) {
          b.v.y -= 11 * h; b.p.addInPlaceFromFloats(b.v.x * h, b.v.y * h, b.v.z * h); const a = b.w.length() * h; if (a > 1e-5) { Quaternion.RotationAxisToRef(ax.copyFrom(b.w).normalize(), a, dq); dq.multiplyToRef(b.q, b.q); }
          if (b.p.y < b.floor) { b.p.y = b.floor; if (b.v.y < -0.9) { b.v.y *= -0.28; b.v.x *= 0.6; b.v.z *= 0.6; b.w.scaleInPlace(0.55); } else { b.v.setAll(0); b.still = true; } }
        }
        Matrix.ComposeToRef(sq.setAll(s), b.q, b.p, tm); this.pieces[k].thinInstanceSetMatrixAt(i, tm, false);
      });
      if (L.t >= GONE) { for (const m of this.pieces) m.thinInstanceSetMatrixAt(i, zero, false); this.live.delete(i); }
    }
    for (const m of this.pieces) { m.thinInstanceBufferUpdated('matrix'); m.setEnabled(this.live.size > 0); }
  }
  private burst(i: number, dx: number, dz: number) {
    const j = this.jars[i], R = Math.random; this.grove.remove('urn', i); if (this.solid[i]) this.solid[i].r = -9; Quaternion.RotationYawPitchRollToRef(j.ry, 0, 0, tq);
    this.live.set(i, { t: 0, bits: MID.map(([x, y, z]) => { const o = new Vector3(x, y, z).scaleInPlace(j.s).applyRotationQuaternionInPlace(tq), l = Math.hypot(o.x, o.z) + 0.05, v = 1.1 + R() * 1.9; return { p: pq.copyFromFloats(j.x + o.x, j.y + o.y, j.z + o.z).clone(), v: new Vector3((o.x / l) * v + dx * (0.7 + R() * 1.3), 1.0 + R() * 1.9, (o.z / l) * v + dz * (0.7 + R() * 1.3)), q: tq.clone(), w: new Vector3(R() - 0.5, R() - 0.5, R() - 0.5).scaleInPlace(14), floor: j.y + 0.09, still: false }; }) });
  }
  hide() { for (const m of this.pieces) m.setEnabled(false); }
  dispose() { for (const m of this.pieces) m.dispose(); }
}
