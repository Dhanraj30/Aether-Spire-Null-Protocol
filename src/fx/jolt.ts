import type Jolt from 'jolt-physics/wasm';

export const MAX_BODIES = 300;
type J = typeof Jolt;
/** Size classes: half extents of the collision box for a unit shard. */
const SIZES = [0.05, 0.075, 0.105, 0.15, 0.21];
/**
 * A pool of rigid boxes for crystal debris. Bodies are made once at load and only join the
 * physics world while a shard is using them, so an idle game pays nothing for them.
 */
export class DebrisWorld {
  private free: number[][] = SIZES.map(() => []);
  private bodies: Jolt.Body[] = []; private size: number[] = []; private live = 0;
  private bi: Jolt.BodyInterface; private p: Jolt.RVec3; private q: Jolt.Quat; private v: Jolt.Vec3; private w: Jolt.Vec3;
  readonly out = new Float32Array(7); // position, quaternion
  private constructor(private j: J, private world: Jolt.JoltInterface) {
    this.p = new j.RVec3(0, 0, 0); this.q = new j.Quat(0, 0, 0, 1); this.v = new j.Vec3(0, 0, 0); this.w = new j.Vec3(0, 0, 0);
    this.bi = world.GetPhysicsSystem().GetBodyInterface();
    // Floors span z -110..20, so the slab is generous.
    const he = new j.Vec3(150, 1, 150), at = new j.RVec3(0, -1, 0);
    const fs = new j.BodyCreationSettings(new j.BoxShape(he, 0.05), at, this.q, j.EMotionType_Static, 0); fs.mRestitution = 0.35; fs.mFriction = 0.7;
    this.bi.AddBody(this.bi.CreateBody(fs).GetID(), j.EActivation_DontActivate); j.destroy(fs); j.destroy(he); j.destroy(at);
    // Many small shards, few large ones, matching the visual size curve.
    const shapes = SIZES.map((s) => { const h = new j.Vec3(s * 0.8, s, s * 0.3); const b = new j.BoxShape(h, s * 0.08); b.AddRef(); j.destroy(h); return b; });
    for (let i = 0; i < MAX_BODIES; i++) {
      const k = i % 10 < 3 ? 0 : i % 10 < 6 ? 1 : i % 10 < 8 ? 2 : i % 10 < 9 ? 3 : 4;
      const bs = new j.BodyCreationSettings(shapes[k], this.p, this.q, j.EMotionType_Dynamic, 1);
      bs.mRestitution = 0.42; bs.mFriction = 0.45; bs.mLinearDamping = 0.12; bs.mAngularDamping = 0.25;
      this.bodies.push(this.bi.CreateBody(bs)); this.size.push(k); this.free[k].push(i); j.destroy(bs);
    }
    shapes.forEach((s) => s.Release());
  }
  static async load(): Promise<DebrisWorld> {
    const [mod, wasm] = await Promise.all([import('jolt-physics/wasm'), import('jolt-physics/jolt-physics.wasm.wasm?url')]);
    const j = (await (mod.default as any)({ locateFile: () => wasm.default })) as J;
    const s = new j.JoltSettings(); s.mMaxWorkerThreads = 0; s.mMaxBodies = MAX_BODIES + 8;
    const pair = new j.ObjectLayerPairFilterTable(2); pair.EnableCollision(0, 1); pair.EnableCollision(1, 1);
    const bp = new j.BroadPhaseLayerInterfaceTable(2, 2), b0 = new j.BroadPhaseLayer(0), b1 = new j.BroadPhaseLayer(1);
    bp.MapObjectToBroadPhaseLayer(0, b0); bp.MapObjectToBroadPhaseLayer(1, b1); j.destroy(b0); j.destroy(b1);
    s.mObjectLayerPairFilter = pair; s.mBroadPhaseLayerInterface = bp; s.mObjectVsBroadPhaseLayerFilter = new j.ObjectVsBroadPhaseLayerFilterTable(bp, 2, pair, 2);
    const world = new j.JoltInterface(s); j.destroy(s); // the interface owns the filters from here
    return new DebrisWorld(j, world);
  }
  /** Claims the free body closest in size to `want`, or returns -1 when the pool is spent. */
  claim(want: number): number {
    let best = -1, d = 1e9; for (let k = 0; k < SIZES.length; k++) if (this.free[k].length && Math.abs(SIZES[k] - want) < d) { d = Math.abs(SIZES[k] - want); best = k; }
    return best < 0 ? -1 : this.free[best].pop()!;
  }
  sizeOf(i: number): number { return SIZES[this.size[i]]; }
  launch(i: number, x: number, y: number, z: number, qx: number, qy: number, qz: number, qw: number, vx: number, vy: number, vz: number, wx: number, wy: number, wz: number): void {
    this.p.Set(x, y, z); this.q.Set(qx, qy, qz, qw); this.v.Set(vx, vy, vz); this.w.Set(wx, wy, wz); const id = this.bodies[i].GetID();
    this.bi.SetPositionRotationAndVelocity(id, this.p, this.q, this.v, this.w); this.bi.AddBody(id, this.j.EActivation_Activate); this.live++;
  }
  read(i: number): void { const b = this.bodies[i], p = b.GetPosition(), o = this.out; o[0] = p.GetX(); o[1] = p.GetY(); o[2] = p.GetZ(); const q = b.GetRotation(); o[3] = q.GetX(); o[4] = q.GetY(); o[5] = q.GetZ(); o[6] = q.GetW(); }
  release(i: number, launched: boolean): void { if (launched) { this.bi.RemoveBody(this.bodies[i].GetID()); this.live--; } this.free[this.size[i]].push(i); }
  step(dt: number): void { if (this.live > 0 && dt > 0) this.world.Step(Math.min(dt, 1 / 30), 1); }
  dispose(): void { const { j } = this; for (const o of [this.p, this.q, this.v, this.w, this.world]) j.destroy(o); this.bodies.length = 0; }
}
