import { Bone, Matrix, Quaternion, Scene, Skeleton, Vector3 } from '@babylonjs/core';
import { groundAt } from '../core/height';
import { SKILLS } from '../core/data';
import type { Entity, SkillId } from '../core/types';
import { habit } from './habits';
import { Settle, Swing, settleAll } from './inertia';
import { F, FIELDS, choreography, type Clip, type Style } from './people-moves';

/**
 * Every bone is a root bone whose bind pose is a pure translation to its joint, so a bone's matrix is simply
 * "rotation away from the bind pose, at this position". The solver below works in that space directly.
 */
export const B = {
  hips: 0, spine: 1, chest: 2, neck: 3, head: 4,
  clavR: 5, armR: 6, foreR: 7, twR: 8, handR: 9, finAR: 10, finBR: 11,
  clavL: 12, armL: 13, foreL: 14, twL: 15, handL: 16, finAL: 17, finBL: 18,
  thighR: 19, shinR: 20, footR: 21, toeR: 22, thighL: 23, shinL: 24, footL: 25, toeL: 26,
  wpnR: 27, wpnL: 28,
  scabR: 29, scabL: 30,
} as const;
export const DYN = 31;

export interface Frame { sh: number; hw: number; scale: number }
export const UPPER = 0.268, FORE = 0.247, THIGH = 0.425, SHIN = 0.39, HIP_Y = 0.9, SHOULDER_Y = 1.405, ANKLE = 0.085;
export const ARM_ANGLE = 0.74;
/** Bind-pose arm direction and palm normal (points at the thigh); side = 1 right, -1 left. */
export const armDir = (side: number) => new Vector3(Math.sin(ARM_ANGLE) * side, -Math.cos(ARM_ANGLE), 0);
export const palmDir = (side: number) => new Vector3(-Math.cos(ARM_ANGLE) * side, -Math.sin(ARM_ANGLE), 0);
/**
 * Where a sheathed weapon sits in the bind pose; the numbers are in sheaths.ts. Scabbards are weighted to B.scabR / B.scabL,
 * which move rigidly with `bone` (an imported body corrects them, and the left one only shows with two blades).
 */
export interface Seat { bone: number; origin: Vector3; dir: Vector3; edge: Vector3 }
/** pull: how far the hand draws along the scabbard before the blade swings out through `over`; `bow` bends the hand's way to the hilt round the body. */
interface Way { pull: number; over: Vector3; bow: Vector3; elbow: number }
const BACK = (s: number): Way => ({ pull: 0.27, over: new Vector3(0.35 * s, 0.9, -1.1), bow: new Vector3(0.1 * s, 0, 0.24), elbow: 0.75 });
const WAYS: Partial<Record<Style['weapon'], Way[]>> = { blade: [BACK(1), BACK(-1)], rapier: [{ pull: 0.42, over: new Vector3(-0.9, 0.35, 0.8), bow: new Vector3(0, 0.02, 0.2), elbow: 0.3 }] };
export function joints(f: Frame): Vector3[] {
  const j: Vector3[] = [];
  const v = (i: number, x: number, y: number, z: number) => { j[i] = new Vector3(x, y, z); };
  v(B.hips, 0, 0.93, 0); v(B.spine, 0, 1.05, 0); v(B.chest, 0, 1.19, 0); v(B.neck, 0, 1.455, -0.012); v(B.head, 0, 1.522, 0.002);
  for (const s of [1, -1]) {
    const o = s > 0 ? 0 : B.clavL - B.clavR, l = s > 0 ? 0 : 4, d = armDir(s), S = new Vector3(f.sh * s, SHOULDER_Y, 0);
    v(B.clavR + o, 0.03 * s, 1.415, 0);
    j[B.armR + o] = S; j[B.foreR + o] = S.add(d.scale(UPPER)); j[B.twR + o] = S.add(d.scale(UPPER + FORE * 0.5));
    const w = S.add(d.scale(UPPER + FORE)); j[B.handR + o] = w;
    j[B.finAR + o] = w.add(d.scale(0.088)); j[B.finBR + o] = w.add(d.scale(0.122));
    v(B.thighR + l, f.hw * s, HIP_Y, 0); v(B.shinR + l, f.hw * s, HIP_Y - THIGH, 0);
    v(B.footR + l, f.hw * s, ANKLE, 0); v(B.toeR + l, f.hw * s, 0.028, 0.115);
    j[s > 0 ? B.wpnR : B.wpnL] = w.add(d.scale(0.074)).add(palmDir(s).scale(0.026)); j[s > 0 ? B.scabR : B.scabL] = j[B.chest].clone();
  }
  return j;
}

/** A strip of cloth or a lock of hair: points hang from `parent`, each segment becomes one bone. */
export interface Chain { parent: number; pts: Vector3[]; out: Vector3; stiff: number; legs?: boolean; group?: number; gravity?: number }

const X = new Vector3(), Y = new Vector3(), Z = new Vector3(), T0 = new Vector3(), T1 = new Vector3(), T2 = new Vector3(), T3 = new Vector3(), T4 = new Vector3(), T5 = new Vector3(), GRIP = new Vector3(), HINGE = new Vector3(), ROLL = new Vector3();
const Q0 = new Quaternion(), Q1 = new Quaternion(), Q2 = new Quaternion(), ONE = Vector3.One(), UP = Vector3.Up(), FWD = new Vector3(0, 0, 1);
/** Rotation taking +Z to z and +Y as close as possible to y. */
function look(z: Vector3, y: Vector3, out: Quaternion): Quaternion {
  Z.copyFrom(z).normalize(); Vector3.CrossToRef(y, Z, X);
  if (X.lengthSquared() < 1e-8) Vector3.CrossToRef(Math.abs(Z.y) < 0.9 ? UP : FWD, Z, X);
  X.normalize(); Vector3.CrossToRef(Z, X, Y);
  Quaternion.RotationQuaternionFromAxisToRef(X, Y, Z, out); return out;
}
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (a: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, a));
/** Path of the foot through the air in a run, at equal steps from leaving the ground to meeting it: along the stride, height, pitch. */
const RUN_Z = [-0.5, -0.56, -0.45, -0.2, 0.1, 0.35, 0.51, 0.57, 0.5], RUN_Y = [0, 0.38, 0.8, 1, 0.94, 0.7, 0.4, 0.15, 0], RUN_PIT = [0.95, 1.32, 1.48, 1.3, 0.86, 0.4, 0.07, -0.09, -0.07];
/** A smooth curve through the values of a, q from 0 to 1. */
const curve = (a: number[], q: number) => {
  const n = a.length - 1, f = clamp(q, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i, p = a[i], r = a[i + 1], m = i > 0 ? (r - a[i - 1]) / 2 : r - p, k = i < n - 1 ? (a[i + 2] - p) / 2 : r - p, d = r - p;
  return p + u * (m + u * (3 * d - 2 * m - k + u * (m + k - 2 * d)));
};
/** 0 -> 1 -> 0 once per period, during its first `len` seconds. */
const pulse = (q: number, period: number, len: number) => { const t = (((q % period) + period) % period) / len; return t < 1 ? smooth(0, 0.3, t) * (1 - smooth(0.65, 1, t)) : 0; };
const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

/** Where one foot really is. It keeps its place on the ground until the pose wants it elsewhere, then it steps. */
interface Foot { x: number; z: number; yaw: number; down: boolean; t: number; dur: number; ox: number; oz: number; oyaw: number; hop: number; /** Height of the ground under heel and ball. */ gy: number; ball: number; slope: number; raw: Float32Array }
const newFoot = (): Foot => ({ x: 0, z: 0, yaw: 0, down: true, t: 1, dur: 0.15, ox: 0, oz: 0, oyaw: 0, hop: 0, gy: 0, ball: 0, slope: 0, raw: new Float32Array(5) });
/** Actions that carry the body themselves: their speed is not walking. */
/** When the last blow of a skill lands, as a share of its time. */
const lastBlow = (v?: string) => (v?.startsWith('finish-') ? 0.8 : v === 'heavy' ? 0.62 : v === 'sky' ? 0.84 : v === 'vanish' ? 0.76 : v === 'clash' ? 0.98 : v && v in SKILLS ? SKILLS[v as SkillId].hits / (SKILLS[v as SkillId].hits + 1) : 0.5);
const CARRIED = new Set(['skill', 'attack', 'dodge', 'dash', 'windup', 'stagger', 'downed', 'death']);
const FIGHT = new Set(['skill', 'parry', 'hurt', 'dodge', 'attack', 'windup', 'dash', 'stagger']);
/** Seconds from the hand leaving to the guard being up, and back. The first swing takes the blade along in passing. */
const DRAW = 0.6, SHEATHE = 1.3, DRAW_FAST = 0.13, DRAW_HURRY = 0.32;
const RAPID = new Set(['skill', 'attack', 'parry']);
/** Parts of the draw, 0 = sheathed, 1 = on guard: the hand is at the hilt, holds it, has pulled it out, lets the blade swing free. */
const GRAB = 0.34, HELD = 0.42, OUT = 0.66, FLOURISH = 0.8;
const JUMPS = ['standR', 'standL', 'runR', 'runL'].map((k) => [k, k + 'A']);
interface Sim { c: Chain; first: number; n: number; pos: Vector3[]; old: Vector3[]; len: number[]; rest: Vector3[]; restQ: Quaternion[] }

export class Rig {
  readonly J: Vector3[]; readonly P: Vector3[]; readonly Q: Quaternion[];
  readonly skeleton: Skeleton;
  readonly pose = new Float32Array(FIELDS); private readonly target = new Float32Array(FIELDS);
  private readonly offset = new Float32Array(FIELDS); private readonly alt = new Float32Array(FIELDS);
  /** After a change of action the old movement carries on and dies away at `rate`; `fresh` counts the frames until the new movement's own speed is known. */
  private rate = 20; private fresh = 0; private seq = -1; private act = ''; private started = false;
  /** Footfalls so far: even after the right foot, odd after the left. */
  steps = 0;
  private phase = 0; private spd = 0; private fwd = 1; private side = 0; private turn = 0; private lastYaw = 0; private heat = 0;
  private px = 0; private pz = 0; private seed: number;
  private slow = 0; /** 0 = arms as when walking, 1 = as when running; they take longer than the legs. */ private ready = 0; private stir = 0; /** Out of breath, 0..1. */ private effort = 0; private breath = 0; /** How far she or he is at ease (0..1): habits fade out softly when something happens. */ private ease = 0; private ease1 = 0; private busy = false; private readonly grip = new Float32Array(F.LCURL - F.LX + 1); /** Seen from inside (Entity.eyes, set by whoever holds the camera): hands stay quiet and the arms follow the look closely. */ private eyes = false; private lean = 0; private leanV = 0; private bank = 0; private walking = 0; private dt = 0;
  private readonly speedOf = new Float32Array(FIELDS); private readonly pace = new Float32Array(FIELDS); private readonly aimed = new Float32Array(FIELDS); /** The pose without what is laid over it afterwards: weight, landing, slope. */ private readonly held = new Float32Array(FIELDS); private grade = 0;
  private readonly blade = [new Swing(new Vector3(0.8, 0.35, 0.5)), new Swing(new Vector3(-0.8, 0.35, 0.5))]; private readonly wrist = [new Vector3(), new Vector3()];
  /** The simulation starts, stops and turns at once. The body follows with its weight: metres in the world, and radians for hips and head. */
  private readonly lagX = new Settle(); private readonly lagZ = new Settle(); private readonly lagYaw = new Settle(); private readonly lagHead = new Settle(); private vx = 0; private vz = 0; private yr = 0;
  private readonly feet: [Foot, Foot] = [newFoot(), newFoot()];
  private clip: Clip | null = null; private clipSeq = NaN; private clipName = ''; private clipWay: string | undefined; private clipDual = false;
  private readonly elbow = [new Vector3(), new Vector3()];
  private readonly ways: Way[]; readonly seatQ: Quaternion[] = []; private readonly open = new Float32Array(FIELDS);
  private out = 1; private reach = 0; private dip = 0; private dipV = 0; private aloft = 0; private foot = 0;
  private grab = 1; private readonly miss = [new Vector3(), new Vector3()];
  /** Where the weapon would be in the hand and in the scabbard (as far out as it is drawn), and how far it belongs to the hand (0..1). */
  readonly inHand = [new Vector3(), new Vector3()]; readonly inSeat = [new Vector3(), new Vector3()]; hold = 1;
  /** From this skeleton's neck to the neck of the body it moves, for what hangs on the back. */
  readonly nape = new Vector3(); private want = true; private get keeps() { return this.seats.length > 0 || this.style.stows; }
  /** 0 = sheathed, 1 = drawn and on guard. */
  get drawn() { return this.out; }
  private sag = 0;
  private sims: Sim[] = []; private readonly restInv: Quaternion[] = []; private readonly scale: number;
  /** Extra yaw applied by spinning moves; the owner adds it to the root. */
  /** The left hand carries something that is kept on the back. */
  offhand = false;
  spin = 0; lift = 0; dual = false; restless = 0;
  /** Extra turn of the head only, for people who look at each other while they talk. */
  gaze = 0;
  /** Runs after the pose is solved and before it reaches the skeleton: an imported body copies the pose here. */
  post: (() => void) | null = null;

  constructor(scene: Scene, readonly frame: Frame, readonly style: Style, chains: Chain[], seed = 0, private readonly seats: readonly Seat[] = []) {
    this.seed = seed; this.scale = frame.scale;
    this.J = joints(frame);
    for (const c of chains) {
      const s: Sim = { c, first: this.J.length, n: c.pts.length - 1, pos: [], old: [], len: [], rest: [], restQ: [] };
      for (let i = 0; i < s.n; i++) {
        this.J.push(c.pts[i].clone());
        s.len.push(Vector3.Distance(c.pts[i], c.pts[i + 1]));
        s.restQ.push(Quaternion.Inverse(look(c.pts[i + 1].subtract(c.pts[i]), c.out, new Quaternion())));
      }
      for (const p of c.pts) { s.rest.push(p.subtract(this.J[c.parent])); s.pos.push(new Vector3()); s.old.push(new Vector3()); }
      this.sims.push(s);
    }
    this.ways = WAYS[style.weapon] ?? [];
    this.seats.forEach((s, i) => { this.J[i ? B.scabL : B.scabR].copyFrom(s.origin); });
    this.P = this.J.map((p) => p.clone()); this.Q = this.J.map(() => Quaternion.Identity());
    this.skeleton = new Skeleton('people-skel', 'people-skel', scene);
    this.J.forEach((p, i) => new Bone('b' + i, this.skeleton, null, Matrix.Translation(p.x, p.y, p.z)));
    const r = (d: Vector3, y: Vector3) => Quaternion.Inverse(look(d, y, new Quaternion()));
    const back = new Vector3(0, 0, -1);
    this.restInv[0] = r(armDir(1), back); this.restInv[1] = r(armDir(-1), back);
    this.restInv[2] = r(FWD, armDir(1)); this.restInv[3] = r(FWD, armDir(-1));
    this.restInv[4] = r(new Vector3(0, -1, 0), FWD);
    this.seats.forEach((s, i) => this.seatQ.push(look(s.dir, s.edge, new Quaternion()).multiply(this.restInv[2 + i])));
  }
  dispose() { this.skeleton.dispose(); }

  // ---------------------------------------------------------------- pose selection
  update(e: Entity, dt: number, time: number) {
    const a = e.action, t = this.target, jump = !this.started;
    const dx = e.x - this.px, dz = e.z - this.pz, d = Math.hypot(dx, dz), teleport = d > 2;
    this.px = e.x; this.pz = e.z;
    // Direction of travel in local space. Entity has no backwards sign, so the position delta supplies it.
    let mz = Math.sqrt(Math.max(0, e.speed * e.speed - e.strafe * e.strafe)), mx = e.strafe;
    if (dt > 0 && d > 1e-4 && !teleport && e.speed > 0.05) {
      const s = Math.sin(e.yaw + this.lagYaw.x), c = Math.cos(e.yaw + this.lagYaw.x); mz = ((dx * s + dz * c) / d) * e.speed; mx = ((dx * c - dz * s) / d) * e.speed;
    }
    const carried = CARRIED.has(a.name), go = carried ? 0 : e.speed, k = jump ? 1 : 1 - Math.exp(-dt * 11), kd = a.name === 'dodge' || jump ? 1 : k;
    // Setting off: the rear foot pushes, so it is the first to swing.
    if (go > 0.3 && this.spd < 0.25 && this.walking < 0.02) this.phase = this.rearRight() ? 0.6 : 0.1;
    this.spd += (go - this.spd) * k; this.slow += (this.spd - this.slow) * (jump ? 1 : 1 - Math.exp(-dt * 5));
    if (e.speed > 0.05) { this.fwd += (mz / e.speed - this.fwd) * kd; this.side += (mx / e.speed - this.side) * kd; }
    const yr = dt > 0 ? wrap(e.yaw - this.lastYaw) / dt : 0; this.lastYaw = e.yaw;
    this.turn += (clamp(yr, -5, 5) - this.turn) * k * 0.6; this.dt = dt;
    this.weight(e, dt, jump || teleport, d > 1e-6 ? dx / d : 0, d > 1e-6 ? dz / d : 0, yr);
    this.dual = e.dual; this.gaze = (e as Entity & { gaze?: number }).gaze ?? 0;

    const u = a.dur > 0 ? Math.min(1, Math.max(0, a.t / a.dur)) : 0;
    this.arming(e, dt, jump);
    // Touching down: the foot that was in front is the one the next stride stands on.
    const down = this.aloft > 0 && (e.air ?? 0) <= 0; if (down) this.phase = this.foot ? 0.53 : 0.03;
    const loose = (r: number) => 1 - Math.exp(-dt * r); this.ready += (smooth(2.3, 4.4, this.spd) - this.ready) * (jump ? 1 : loose(8));
    const puff = clamp((e.speed - 4.5) / 3, 0, 1) + (CARRIED.has(a.name) ? 0.9 : 0); this.effort += (Math.min(1, puff) - this.effort) * loose(puff > this.effort ? 0.45 : 0.16);
    // Without the simulation's word on it, a recent blow says that a fight is on, and so does circling a locked target.
    if (e.armed !== undefined) this.heat = clamp(this.heat + (e.armed ? 4 : -2.5) * dt, 0, 1.2); else if (FIGHT.has(a.name)) this.heat = 6; else if (Math.abs(this.side) * this.spd > 2.2 && this.style.armed) this.heat = Math.max(this.heat, Math.min(2, this.heat + dt * 6)); else this.heat = Math.max(0, this.heat - dt);
    // The trunk lags behind changes of speed, then swings back a little past upright.
    const push = clamp((this.spd - this.slow) * this.fwd * 0.085, -0.24, 0.3), sub = Math.min(dt, 0.05);
    this.leanV += ((push - this.lean) * 130 - this.leanV * 12.5) * sub; this.lean += this.leanV * sub;
    this.bank += (clamp(this.turn * this.spd * 0.02, -0.34, 0.34) - this.bank) * (1 - Math.exp(-dt * 9));

    const cut = !this.started || a.seq !== this.seq || a.name !== this.act;
    this.evaluate(e, u, time, dt); const { pose: p, held: h0, offset: o, speedOf: v, pace, aimed } = this;
    if (cut) {
      // The first picture of a new action is where the old one was heading.
      if (this.started) for (let i = 0; i < FIELDS; i++) { o[i] = h0[i] + (i < F.FRX ? pace[i] * dt : 0) - t[i]; v[i] = 0; }
      o[F.SPIN] = wrap(o[F.SPIN]); o[F.AIR] = 0; this.fresh = this.started ? 1 : 0;
      const D = a.name === 'skill' ? 0.12 : a.name === 'parry' ? 0.09 : a.name === 'hurt' ? 0.11 : a.name === 'dash' || a.name === 'dodge' ? 0.1 : a.name === 'jump' ? 0.12 : a.name === 'death' || a.name === 'downed' ? 0.34 : a.name === 'recover' ? clamp(a.dur * 0.8, 0.28, 0.55) : 0.36;
      this.rate = 5 / D; if (a.name === 'recover') this.leanV -= 0.9;
      this.seq = a.seq; this.act = a.name;
    } else {
      // Now the new movement's speed is known too: only the difference has to die away.
      if (this.fresh && dt > 0) { this.fresh = 0; for (let i = 0; i < F.FRX; i++) if (i !== F.GAZE) v[i] = clamp(pace[i] - (t[i] - aimed[i]) / dt, -5, 5); }
      settleAll(o, v, this.rate, dt);
    }
    aimed.set(t);
    for (let i = 0; i < FIELDS; i++) p[i] = t[i] + o[i];
    // Blade and thumb directions turn from one to the other instead of being averaged through the middle.
    for (let h = 0; h < 2; h++) { const i = h ? F.LDX : F.RDX; p[i] = t[i]; p[i + 1] = t[i + 1]; p[i + 2] = t[i + 2]; this.blade[h].step(p, i, cut, !this.started, this.rate, dt); }
    if (dt > 0) for (let i = 0; i < F.FRX; i++) pace[i] = this.started ? clamp((p[i] - h0[i]) / dt, -9, 9) : 0;
    p[F.FRY] = Math.max(0, p[F.FRY]); p[F.FLY] = Math.max(0, p[F.FLY]); h0.set(p);
    this.sway(e, dt);
    this.land(e, dt);
    this.spin = this.pose[F.SPIN] + this.lagYaw.x; this.lift = this.pose[F.LIFT] + (e.air ?? 0) / this.scale;
    this.plant(e, dt, jump || teleport);
    this.solve();
    this.unplant();
    this.simulate(e, dt, time, jump || teleport);
    this.started = true;
    this.post?.();
    this.upload();
  }

  /** Every sudden change of speed or heading leaves the body behind for a moment. */
  private weight(e: Entity, dt: number, reset: boolean, ux: number, uz: number, yr: number) {
    const { lagX: X, lagZ: Z, lagYaw: Y, lagHead: H } = this, a = e.action.name, vx = ux * e.speed, vz = uz * e.speed;
    if (reset) { X.clear(); Z.clear(); Y.clear(); H.clear(); this.vx = vx; this.vz = vz; this.yr = 0; return; } if (dt <= 0) return;
    const hold = CARRIED.has(a), share = a === 'dodge' ? 0.4 : hold ? 0.22 : 1;
    const ax = (vx - this.vx) * share, az = (vz - this.vz) * share, m = Math.hypot(ax, az), k = m > 7 ? 7 / m : 1; X.v -= ax * k; Z.v -= az * k; this.vx = vx; this.vz = vz;
    X.step(hold ? 20 : 14, dt); Z.step(hold ? 20 : 14, dt); const far = Math.hypot(X.x, Z.x); if (far > 0.19) { X.x *= 0.19 / far; Z.x *= 0.19 / far; }
    // A jump of the heading within one frame is a place to come from, not a speed.
    const w = yr - this.yr, snap = Math.abs(yr) > 25; this.yr = snap ? 0 : yr;
    for (const [s, rate] of [[Y, this.eyes ? 45 : FIGHT.has(a) ? 25 : 17], [H, 34]] as const) { if (snap) s.x -= yr * dt; else s.v -= w; s.x = wrap(s.x); s.step(rate, dt); }
  }
  /** Lays that delay over the pose: hips behind the head, hands behind the hips. */
  private sway(e: Entity, dt: number) {
    const p = this.pose, y = this.lagYaw.x, yaw = e.yaw + p[F.SPIN] + y, s = Math.sin(yaw), c = Math.cos(yaw), k = 1 / this.scale, x = (this.lagX.x * c - this.lagZ.x * s) * k, z = (this.lagX.x * s + this.lagZ.x * c) * k, look = clamp(this.lagHead.x - y, -1.15, 1.15);
    p[F.HX] += x; p[F.HZ] += z; p[F.HY] -= Math.min(0.03, (x * x + z * z) * 1.1);
    p[F.SYAW] += look * 0.45; p[F.GYAW] += look * 0.9;
    if (!CARRIED.has(e.action.name)) { p[F.RZ] += z * 0.3; p[F.LZ] += z * 0.3; p[F.RX] += x * 0.2; p[F.LX] += x * 0.2; }
    // Uphill the body leans in and the knees stay bent, downhill it sits back.
    const g = groundAt(e.x + s * 0.35, e.z + c * 0.35) - groundAt(e.x - s * 0.35, e.z - c * 0.35); this.grade += (clamp(g / 0.7, -0.6, 0.6) - this.grade) * (1 - Math.exp(-dt * 9));
    const up = this.grade * this.walking * (1 - clamp(this.lift * 5, 0, 1)); p[F.HPIT] += up * 0.12; p[F.SPIT] += up * (up > 0 ? 0.32 : 0.16); p[F.GPIT] += up * 0.1; p[F.HY] -= Math.abs(up) * 0.13;
  }
  /** Moves the sword between scabbard and hand. */
  private arming(e: Entity, dt: number, jump: boolean) {
    const a = e.action, want = this.want = !this.keeps || e.armed !== false;
    if (jump) this.out = want ? 1 : 0;
    else if (want) this.out = Math.min(1, this.out + dt / (RAPID.has(a.name) ? DRAW_FAST : FIGHT.has(a.name) ? DRAW_HURRY : DRAW));
    // Not begun in mid-air, where the arms are busy.
    else if (this.out < 1 || !((e.air ?? 0) > 0 || a.name === 'jump')) this.out = Math.max(0, this.out - dt / SHEATHE);
    const u = this.out;
    this.grab = this.keeps ? smooth(GRAB, HELD, u) : 1; this.hold = this.keeps ? smooth(OUT - 0.1, OUT + 0.14, u) : 1; this.reach = this.keeps ? smooth(0, GRAB, u) * (1 - smooth(OUT - 0.04, 1, u)) : 0;
  }
  /** Knees and trunk take up the landing, then push back up. */
  private land(e: Entity, dt: number) {
    const air = e.air ?? 0, h = Math.min(dt, 0.05), p = this.pose;
    if (this.aloft > 0 && air <= 0) { this.dipV -= lerp(3.6, 2.1, smooth(1, 5, e.speed)) * (this.style.weapon === 'rapier' ? 0.85 : 1); }
    this.aloft = air;
    this.dipV += (-this.dip * 165 - this.dipV * 17) * h; this.dip += this.dipV * h;
    const d = this.dip; if (Math.abs(d) < 1e-4) return;
    p[F.HY] += d; p[F.HZ] += d * 0.25; p[F.HPIT] -= d * 0.9; p[F.SPIT] -= d * 1.1; p[F.GPIT] += d * 0.5; p[F.KNEE] -= d * 0.6;
    p[F.RY] += d * 0.25; p[F.LY] += d * 0.25; p[F.RX] -= d * 0.45; p[F.LX] += d * 0.45;
  }

  private evaluate(e: Entity, u: number, time: number, dt: number) {
    const t = this.target, a = e.action, armed = this.style.armed;
    this.eyes = !!(e as Entity & { eyes?: boolean }).eyes; this.busy = a.name !== 'idle' && a.name !== 'move'; this.idle(t, time, dt);
    if ((e as Entity & { seated?: boolean }).seated) {
      // On a log by the fire: knees bent, a little forward, hands on the knees; breathing and glances stay.
      const w = this.frame.hw, q = time + this.seed * 7.3, l = this.seed % 2 > 1 ? 1 : 0; t[F.HX] = 0; t[F.HROL] = 0; t[F.HYAW] = 0; t[F.HY] = -0.47 + t[F.HY] * 0.3; t[F.HZ] = -0.06; t[F.HPIT] = 0.06; t[F.SPIT] += 0.2; t[F.SROL] *= 0.4; t[F.GPIT] += 0.04; t[F.KNEE] = 0.12;
      t[F.FRX] = w + 0.06; t[F.FLX] = -w - 0.06; t[F.FRZ] = 0.4 - 0.1 * l; t[F.FLZ] = 0.3 + 0.1 * l; t[F.FRY] = t[F.FLY] = 0; t[F.FRPIT] = t[F.FLPIT] = 0; t[F.FRYAW] = 0.18; t[F.FLYAW] = -0.18;
      t[F.RX] = 0.15; t[F.RY] = -0.35 + Math.sin(q * 0.9) * 0.006; t[F.RZ] = 0.3; t[F.LX] = -0.15; t[F.LY] = -0.35 + Math.sin(q * 0.9 + 1) * 0.006; t[F.LZ] = 0.3; t[F.RDX] = -0.35; t[F.RDY] = -0.3; t[F.RDZ] = 1; t[F.LDX] = 0.35; t[F.LDY] = -0.3; t[F.LDZ] = 1; t[F.RCURL] = t[F.LCURL] = 0.45;
    }
    if (e.fly) {
      // Hanging from the bar: arms up, trunk pitched forward, legs trailing and swinging with the turn. Folded: a free fall, arms out.
      const q = time + this.seed * 7.3, w = this.frame.hw, s = Math.sin(q * 1.7) * 0.02, b = e.bank ?? 0, g = e.glide;
      t[F.HX] = -b * 0.1; t[F.HY] = -0.02 + s * 0.4; t[F.HZ] = -0.12; t[F.HYAW] = 0; t[F.SYAW] = 0; t[F.HROL] = -b * 0.34; t[F.SROL] = -b * 0.12; t[F.GROL] = b * 0.14; t[F.HPIT] = g ? 0.56 : 0.2; t[F.SPIT] = g ? 0.08 : 0.24; t[F.GPIT] = g ? -0.46 : 0.05; t[F.KNEE] = 0.05; t[F.AIR] = 1;
      t[F.FRX] = w + 0.03 - b * 0.22; t[F.FLX] = -w - 0.03 - b * 0.22; t[F.FRY] = (g ? 0.3 : 0.2) + s; t[F.FLY] = (g ? 0.4 : 0.06) - s; t[F.FRZ] = (g ? -0.68 : 0.12) + s; t[F.FLZ] = (g ? -0.56 : -0.2) - s; t[F.FRPIT] = g ? 0.95 : 0.35; t[F.FLPIT] = g ? 0.85 : 0.5; t[F.FRYAW] = 0.06; t[F.FLYAW] = -0.06;
      // The arms are set in the frame of the trunk, which leans: turn what is meant as straight up back by that much.
      const lean = t[F.HPIT] + t[F.SPIT], c = Math.cos(lean), n = Math.sin(lean);
      for (const [o, k] of [[F.RX, 1], [F.LX, -1]]) { t[o] = (g ? 0.05 : 0.44) * k; t[o + 1] = g ? 0.5 * c + 0.12 * n : 0.12 + s * 2; t[o + 2] = g ? 0.12 * c - 0.5 * n : 0.02; }
      for (const [o, k] of [[F.RDX, 1], [F.LDX, -1]]) { t[o] = (g ? -0.1 : 0.9) * k; t[o + 1] = g ? 0.95 * c + 0.2 * n : 0.2; t[o + 2] = g ? 0.2 * c - 0.95 * n : 0.3; } t[F.RCURL] = t[F.LCURL] = g ? 1 : 0.2;
    }
    if (e.fly) {
      // Diving: straight as an arrow. Braking: legs swing forward. Turning over into the wing: a tight ball that springs open.
      const d = e.dive ?? 0, k = Math.max(0, d), b = Math.max(0, -d), w = this.frame.hw, q = e.tumble, c = q?.kind === 'open' ? Math.sin(Math.PI * clamp(q.t / q.dur, 0, 1)) : 0;
      if (e.glide) {
        t[F.HPIT] += 0.42 * k - 0.5 * b; t[F.GPIT] -= 0.2 * k - 0.3 * b; t[F.FRZ] += -0.1 * k + 0.72 * b; t[F.FLZ] += -0.16 * k + 0.5 * b; t[F.FRY] += 0.22 * k - 0.04 * b; t[F.FLY] += 0.16 * k - 0.14 * b; t[F.FRX] -= 0.05 * k; t[F.FLX] += 0.05 * k;
        if (q && q.kind !== 'open') { t[F.FRX] = w * 0.5; t[F.FLX] = -w * 0.5; }
      }
      if (c > 0) { const mix = (f: number, v: number) => { t[f] = lerp(t[f], v, c); }; mix(F.FRX, w + 0.02); mix(F.FLX, -w - 0.02); mix(F.FRY, 0.62); mix(F.FLY, 0.56); mix(F.FRZ, 0.16); mix(F.FLZ, 0.12); mix(F.SPIT, 0.7); mix(F.GPIT, 0.4); mix(F.RY, -0.3); mix(F.LY, -0.3); mix(F.RZ, 0.34); mix(F.LZ, 0.34); mix(F.RX, 0.02); mix(F.LX, -0.02); }
    }
    const m = (this.walking = e.fly ? 0 : smooth(0.08, 1.1, this.spd)); this.stir += (m - this.stir) * (this.started ? 1 - Math.exp(-dt * (m > this.stir ? 18 : 9)) : 1); if (this.stir < 0.004 && m === 0) this.stir = 0;
    if (this.stir > 0) {
      this.locomotion(this.alt, dt);
      // Weapons stay up while stepping round an enemy.
      const g = armed ? smooth(0, 1, this.heat) * Math.max(Math.abs(this.side), 1 - smooth(1.5, 4, this.spd)) * 0.85 : 0;
      for (let i = 0; i < FIELDS; i++) t[i] = i >= F.RX && i <= F.LCURL ? lerp(t[i], this.alt[i], this.stir * (1 - g)) : lerp(t[i], this.alt[i], m);
    }
    if ((armed || m > 0) && !e.fly) {
      const l = this.lean, b = this.bank * m;
      t[F.HPIT] += l * 0.35; t[F.SPIT] += l * 0.65; t[F.HZ] += l * 0.14; t[F.HY] -= Math.abs(l) * 0.13;
      t[F.HROL] -= b * 0.45; t[F.SROL] -= b * 0.55; t[F.HX] += b * 0.2; t[F.GROL] += b * 0.3;
    }
    if (e.tumble && !e.fly) {
      const q = e.tumble, u = clamp(q.t / q.dur, 0, 1), w = this.frame.hw, roll = q.kind === 'roll', k = roll ? Math.sin(Math.PI * clamp(u * 1.05, 0, 1)) ** 0.6 : smooth(0, 0.07, u) * (1 - smooth(0.45, 1, u)) * (1 - 0.8 * m), mix = (f: number, v: number) => { t[f] = lerp(t[f], v, k); };
      if (roll) { mix(F.HY, -0.42); mix(F.HPIT, 0.3); mix(F.SPIT, 0.95); mix(F.GPIT, 0.5); mix(F.FRX, w); mix(F.FLX, -w); mix(F.FRY, 0.16); mix(F.FLY, 0.12); mix(F.FRZ, 0.2); mix(F.FLZ, 0.12); mix(F.RX, 0.02); mix(F.LX, -0.02); mix(F.RY, -0.28); mix(F.LY, -0.28); mix(F.RZ, 0.34); mix(F.LZ, 0.34); t[F.AIR] = u < 0.92 ? 1 : 0; }
      else { // One knee, one fist on the ground, the other arm thrown back; the head comes up first.
        mix(F.HY, -0.5); mix(F.HZ, -0.04); mix(F.HPIT, 0.32); mix(F.SPIT, 0.5); mix(F.GPIT, 0.3 - 0.9 * smooth(0.2, 0.5, u)); mix(F.HYAW, -0.2); mix(F.KNEE, 0.2);
        mix(F.FLX, -w - 0.1); mix(F.FLZ, 0.34); mix(F.FRX, w + 0.1); mix(F.FRZ, -0.42); mix(F.FRPIT, 0.95); mix(F.FRY, 0.05);
        mix(F.RX, 0.06); mix(F.RY, -0.5); mix(F.RZ, 0.16); mix(F.RCURL, 1); mix(F.LX, -0.42); mix(F.LY, 0.1); mix(F.LZ, -0.34); mix(F.LDX, -0.7); mix(F.LDY, 0.4); mix(F.LDZ, -0.6); mix(F.LCURL, 0.1);
      }
    }
    if (a.name === 'jump' && (a.seq !== this.clipSeq || this.clipName !== 'jump')) this.foot = this.rearRight() ? 1 : 0; // the front foot of the take-off comes down first
    const way = a.name === 'dodge' && a.variant === 'back' && this.fwd > 0 ? 'fore' : a.name === 'jump' ? JUMPS[(a.variant === 'run' ? 2 : 0) + this.foot][this.out > 0.5 ? 1 : 0] : a.variant;
    if (a.seq !== this.clipSeq || a.name !== this.clipName || way !== this.clipWay || e.dual !== this.clipDual) {
      this.clip = choreography(a.name, way, this.style, e.dual, a.seq); this.clipSeq = a.seq; this.clipName = a.name; this.clipWay = way; this.clipDual = e.dual;
    }
    const clip = this.clip;
    if (!clip) { this.gesture(t); return; }
    const legs = clip.upper ? m : 0, x = clip.loop ? ((time + this.seed) % clip.loop) / clip.loop : u;
    this.alt.set(t); clip.sample(x, this.alt);
    if (a.name === 'skill') {
      // After the last blow the body never freezes: the coil lets go a little, the hands sink, the hips come up under it.
      const last = lastBlow(a.variant), w = smooth(last + (1 - last) * 0.42, 1.15, u), q = this.alt; if (w > 0) { q[F.SYAW] *= 1 - 0.3 * w; q[F.HYAW] *= 1 - 0.22 * w; q[F.SPIT] *= 1 - 0.2 * w; q[F.HY] *= 1 - 0.16 * w; q[F.RY] -= 0.05 * w; q[F.RZ] -= 0.03 * w; q[F.LY] -= 0.05 * w; q[F.RDY] -= 0.16 * w; }
    }
    for (let i = 0; i < FIELDS; i++) {
      const low = i >= F.FRX || i <= F.HROL;
      t[i] = low ? lerp(this.alt[i], t[i], legs) : this.alt[i];
    }
    if (a.name !== 'skill' && a.name !== 'jump') this.gesture(t);
  }
  /** The trunk helps the arm to the hilt and out again. */
  private gesture(t: Float32Array) {
    const u = this.out; if (u <= 0 || u >= 1 || !this.keeps) return;
    if (this.offhand) { // the left hand brings the bow or the shield over its shoulder, or fetches it
      const k = smooth(0.05, 0.36, u) * (1 - smooth(0.6, 0.95, u)), to = (i: number, v: number) => { t[i] = lerp(t[i], v, k); }; to(F.LX, -0.25); to(F.LY, 0.1); to(F.LZ, -0.06); to(F.LDX, 0.3); to(F.LDY, 0.8); to(F.LDZ, -0.5); to(F.LEL, 0.8); to(F.LCURL, 1); t[F.SROL] += 0.07 * k; t[F.SYAW] -= 0.12 * k; if (this.style.stows) return;
    }
    const go = this.reach, pull = smooth(HELD, OUT, u), back = this.style.weapon === 'blade';
    if (back) { t[F.SYAW] += go * (this.dual ? 0 : 0.2 - 0.34 * pull); t[F.SPIT] += go * (0.1 - 0.16 * pull); t[F.SROL] += go * (this.dual ? 0 : -0.07); t[F.GPIT] += go * 0.05; }
    else { t[F.SYAW] += go * (-0.3 + 0.42 * pull); t[F.HYAW] += go * (-0.06 + 0.12 * pull); t[F.SPIT] += go * (0.09 - 0.09 * pull); t[F.GPIT] += go * 0.13 * (1 - pull); }
  }
  /** Arms of someone whose weapon is put away. */
  private free(t: Float32Array, run: number, c: number, mid: number, fast: number, late = c) {
    const k = 1 - smooth(HELD, OUT, this.out); if (k <= 0 || !this.keeps) return;
    this.open.set(t); this.style.stroll(this.open, run, c, mid, fast, late); for (let i = F.RX; i <= F.LCURL; i++) t[i] = lerp(t[i], this.open[i], k);
  }

  private idle(t: Float32Array, time: number, dt: number) {
    const s = this.style, h = smooth(0, 1.2, this.heat) * (s.armed ? 1 : 0), r = 1 - h, q = time + this.seed * 7.3;
    // Breathing in is quicker than breathing out.
    const tired = this.effort; this.breath += dt * (1.75 + h * 0.9 + tired * 2.6); const b0 = this.breath + this.seed, deep = 1.35 + 1.5 * tired, br = Math.sin(b0 + 0.35 * Math.sin(b0)) * deep, sw = Math.sin(q * 0.55), sw2 = Math.sin(q * 0.37 + 1);
    s.rest(t, false, this.dual); if (s.strap) for (let i = F.LX; i <= F.LCURL; i++) this.grip[i - F.LX] = t[i]; this.free(t, 0, 0, 0, 0);
    const eyes = this.eyes, town = s.weapon === 'none', at = town || s.armed;
    if (at && r > 0) {
      // Every so often the weight goes over to the other leg, and the feet follow with a small step.
      const w = smooth(-0.25, 0.25, Math.sin(q * 0.31)) * r;
      t[F.HX] = lerp(t[F.HX], -t[F.HX], w); t[F.HROL] = lerp(t[F.HROL], -t[F.HROL], w); t[F.SROL] = lerp(t[F.SROL], -t[F.SROL], w);
      const rx = t[F.FRX], rz = t[F.FRZ], ry = t[F.FRYAW], lx = t[F.FLX], lz = t[F.FLZ], ly = t[F.FLYAW];
      t[F.FRX] = lerp(rx, -lx, w); t[F.FRZ] = lerp(rz, lz, w); t[F.FRYAW] = lerp(ry, -ly, w); t[F.FLX] = lerp(lx, -rx, w); t[F.FLZ] = lerp(lz, rz, w); t[F.FLYAW] = lerp(ly, -ry, w);
      // A look around: eyes and head first, the chest a little behind.
      const l1 = pulse(q, 13, 3.2), l2 = pulse(q - 6.1, 17, 2.8);
      t[F.GYAW] += (l1 * 0.62 - l2 * 0.5) * r; t[F.GPIT] += (l1 * -0.03 + l2 * 0.05) * r; t[F.SYAW] += (pulse(q - 0.25, 13, 3.2) * 0.17 - pulse(q - 6.35, 17, 2.8) * 0.14) * r;
      const g = pulse(q - 9.4, 19, 1.7) * r, idle = (s.armed && this.keeps ? this.out === 0 : true) && this.spd < 0.2 && !this.busy, l = 1 - Math.exp(-dt * (idle ? 5 : 22));
      this.ease1 += ((idle ? 1 : 0) - this.ease1) * l; this.ease += (this.ease1 - this.ease) * l;
      if (g > 0 && this.out === 1 && s.armed && this.seats.length) s.fidget(t, g); else if (this.ease > 0.002) habit(t, q, this.seed, r * this.ease * (1 - tired * 0.8), town ? 'town' : 'lead', s.base[F.RX], !eyes && s.weapon !== 'staff', !eyes && !s.strap && s.weapon !== 'staff');
    }
    if (!at && r > 0) habit(t, q, this.seed, r, 'lead', s.base[F.RX], false, true);
    if (h > 0) {
      this.alt.fill(0); s.rest(this.alt, true, this.dual); for (let i = 0; i < FIELDS; i++) t[i] = lerp(t[i], this.alt[i], h);
      // On guard: light on the feet, weight rocking between them, the point never quite still.
      const k = Math.sin(q * 3.1), k2 = Math.sin(q * 3.1 - 0.7);
      t[F.HZ] += k * 0.017 * h; t[F.HY] -= (0.008 + 0.01 * Math.sin(q * 6.2)) * h; t[F.SPIT] += k2 * 0.02 * h; t[F.HX] += sw * 0.012 * h;
      t[F.RY] += k2 * 0.012 * h; t[F.RDX] += Math.sin(q * 2.3) * 0.045 * h; t[F.RDY] += k2 * 0.05 * h; t[F.LY] -= k2 * 0.01 * h; t[F.LZ] += k * 0.008 * h;
    }
    t[F.HX] += sw * 0.02 * r; t[F.HZ] += Math.sin(q * 0.43 + 2) * 0.011 * r; t[F.HROL] += -sw * 0.026 * r; t[F.RCURL] += (town || this.out === 0 ? 0.09 : 0) * Math.sin(q * 0.61 + 1); t[F.LCURL] += this.dual ? 0 : 0.09 * Math.sin(q * 0.52); t[F.HY] += br * 0.004;
    t[F.SPIT] -= br * 0.017; t[F.HPIT] += br * 0.004; t[F.SROL] += sw * 0.026 * r; t[F.SYAW] += sw2 * 0.035;
    t[F.GYAW] += sw2 * 0.1 * r; t[F.GPIT] += br * 0.01 + Math.sin(q * 0.23) * 0.03;
    t[F.RY] += br * 0.009; t[F.LY] += br * 0.009; t[F.RX] += br * 0.004; t[F.LX] -= br * 0.004; t[F.RZ] += sw * 0.008; t[F.LZ] -= sw * 0.008;
    t[F.RDY] += br * 0.02; t[F.RDX] += sw * 0.03;
    // A hand on a strap rides with the chest.
    if (s.strap) for (let i = F.LX; i <= F.LCURL; i++) t[i] = this.grip[i - F.LX];
  }

  private locomotion(t: Float32Array, dt: number) {
    const s = this.style, g = s.gait, v = this.spd, run = smooth(2.3, 4.4, v), fast = smooth(5.2, 7.4, v);
    // The style follows the speed a little late, so the first steps still look like walking.
    const eager = smooth(2.3, 4.4, Math.min(v, this.slow + 0.5));
    // With the weapon away nobody hurries: long low steps, the chest upright, the weight rolling from side to side.
    const easy = this.keeps ? run * (1 - fast) * (1 - smooth(HELD, OUT, this.out)) : 0;
    const lat = Math.abs(this.side), fw = this.fwd, sd = this.side, ds = smooth(-0.65, -0.25, fw) * 2 - 1;
    // Length of ground a foot covers while it carries weight; the share of the cycle follows, so it moves exactly with the ground.
    const cyc = lerp((0.72 + 0.3 * v) * g.pace, (0.95 + 0.38 * v) * g.stride * (1 + 0.1 * easy), run), amp = Math.min(lerp(0.62, 0.34, run) * cyc, lerp(0.78, 0.75 + 0.07 * fast + 0.04 * easy, run) - 0.1 * lat), duty = amp / cyc;
    const was = this.phase; this.phase = (this.phase + (v * dt) / (cyc * s.scale)) % 1; if (v > 0.4 && (this.phase < was || (was < 0.5 && this.phase >= 0.5))) this.steps = (this.steps & ~1) + (this.phase < was ? 2 : 1) + (this.phase < was || !(this.steps & 1) ? 0 : 2);
    t.set(s.base); s.carry(t, this.ready, this.dual);
    // Sideways, the hips turn towards the way she or he goes and the chest stays on the enemy.
    const hy0 = sd * 0.75 * ds, cx = Math.cos(hy0), sx = Math.sin(hy0), line = lerp(lerp(g.line, 0.9, lat), 0.55, run), wide = s.hw * line + 0.03 * lat;
    this.stride(t, F.FRX, 1, this.phase, duty, run, fast, amp, g.knee * lerp(0.7, 1 - 0.32 * easy, eager), fw, sd, wide * cx, -wide * sx, hy0);
    this.stride(t, F.FLX, -1, (this.phase + 0.5) % 1, duty, run, fast, amp, g.knee * lerp(0.7, 1 - 0.32 * easy, eager), fw, sd, wide * cx, -wide * sx, hy0);
    const w = 2 * Math.PI, c = Math.cos(w * (this.phase - 0.02)), mid = Math.cos(2 * w * (this.phase - duty / 2)), sn = Math.cos(w * (this.phase - duty / 2));
    // The chest answers the hips a moment later than they turn.
    const c2 = Math.cos(w * (this.phase - 0.07));
    t[F.HY] = lerp(-0.026 + 0.02 * mid, -g.low - 0.02 * fast - (g.bounce + 0.01 * fast - 0.008 * easy) * mid, run) - 0.03 * lat * run;
    t[F.HX] = sn * lerp(0.026, 0.012 + 0.009 * easy, run) * g.sway; t[F.HYAW] = -c * lerp(0.13, 0.2, run) * fw + hy0; t[F.HROL] = -sn * lerp(0.062, 0.04 + 0.015 * easy, run) * g.sway;
    t[F.HPIT] = lerp(0.015, g.lean[0] * (1 - 0.15 * easy) + g.dash * 0.5 * fast, eager) * fw;
    t[F.SYAW] = c2 * lerp(g.twist[0], g.twist[1], run) * fw - hy0; t[F.SPIT] = lerp(-0.01 + 0.012 * mid, g.lean[1] * (1 - 0.38 * easy) + g.dash * 0.5 * fast + 0.016 * mid, eager) * (fw > 0 ? 1 : 1 + fw * 0.6) + 0.05 * lat * run;
    t[F.SROL] = sn * lerp(0.065, 0.03 + 0.03 * easy, run) * g.sway - sd * 0.07 * run;
    t[F.GPIT] = lerp(-0.01, 0.01, run); t[F.GYAW] = this.turn * 0.09;
    const late = Math.cos(w * (this.phase - 0.13)) * fw, calm = Math.min(1, v / 1.2), arms = Math.min(eager + 0.15, this.ready); s.swing(t, arms, c2 * fw * calm, mid, this.dual, fast, late * calm); this.free(t, arms, c2 * fw * calm, mid, fast, late * calm);
  }
  private stride(t: Float32Array, i: number, hs: number, ph: number, duty: number, run: number, fast: number, amp: number, knee: number, fw: number, sd: number, wx: number, wz: number, yaw: number) {
    const g = this.style.gait, heel = -0.4 * (1 - run * 0.82) * fw, drive = run * smooth(0.2, 0.9, fw), toe = lerp(0.6, 0.95, run); let along: number, y = 0, pit: number, x = hs * wx;
    if (ph < duty) {
      // Heel, flat, then up over the ball of the foot.
      const p = ph / duty; along = 0.5 - p; pit = heel * (1 - smooth(0, 0.2, p)) + smooth(lerp(0.52, 0.4, run), 1, p) * toe;
    } else {
      const q = (ph - duty) / (1 - duty), kick = Math.sin(Math.PI * Math.pow(q, 0.62));
      along = -0.5 + smooth(0, 1, q) + Math.sin(q * Math.PI * 2) * -0.06;
      y = Math.pow(Math.sin(Math.PI * Math.pow(q, 0.8)), 1.2) * lerp(0.075, g.knee + 0.05 * fast, run) * (1 - 0.35 * Math.abs(sd));
      pit = lerp(toe + kick * 0.6 * run, heel, smooth(0.12, 0.92, q));
      // Running forwards the heel folds up behind the thigh, the knee drives through high and the foot reaches out and comes back to meet the ground.
      if (drive > 0) { along = lerp(along, curve(RUN_Z, q), drive); y = lerp(y, curve(RUN_Y, q) * knee, drive); pit = lerp(pit, curve(RUN_PIT, q), drive); }
      // It counts as landed only when the stride says so: locked to the ground any sooner, it would trail behind for the whole step.
      y = Math.max(y, 0.016 * Math.max(run, 0.98));
      // On a narrow line the foot goes round the other ankle.
      x += hs * Math.max(0, 0.95 - g.line) * this.style.hw * Math.sin(Math.PI * q) * (1 - run);
    }
    t[i] = x + along * amp * sd; t[i + 1] = y; t[i + 2] = along * amp * fw + hs * wz - run * (0.06 + 0.03 * fast) * fw;
    t[i + 3] = hs * g.toes + yaw * 0.9; t[i + 4] = pit * (1 - 0.45 * Math.abs(sd)) * (fw < -0.3 ? 0.7 : 1);
  }

  // ---------------------------------------------------------------- feet on the ground
  /** True when the right foot is the one further back. */
  private rearRight() { return this.pose[F.FRZ] < this.pose[F.FLZ]; }
  /**
   * Replaces the feet of the pose by feet that stand still in the world. A foot is let go when the pose lifts it, and
   * steps by itself when the body has moved away from it. The pose itself is put back by unplant().
   */
  private plant(e: Entity, dt: number, reset: boolean) {
    const p = this.pose, yaw = e.yaw + this.spin, s = Math.sin(yaw), c = Math.cos(yaw), k = this.scale, loco = this.walking * (CARRIED.has(e.action.name) ? 0 : 1);
    const air = p[F.AIR] > 0.5 || this.lift > 0.015, g0 = groundAt(e.x, e.z), low = 1 - clamp(this.lift * 5, 0, 1);
    for (let n = 0; n < 2; n++) {
      const f = this.feet[n], o = this.feet[1 - n], i = n ? F.FLX : F.FRX; for (let j = 0; j < 5; j++) f.raw[j] = p[i + j];
      const free = low * smooth(0.015, 0.09, p[i + 1]), wx = e.x + (p[i] * c + p[i + 2] * s) * k + this.lagX.x * free, wz = e.z + (-p[i] * s + p[i + 2] * c) * k + this.lagZ.x * free, wy = yaw + p[i + 3], up = air || p[i + 1] > 0.015;
      if (reset) { f.x = wx; f.z = wz; f.yaw = wy; f.down = true; f.t = 1; f.hop = 0; }
      if (f.down) {
        const err = Math.hypot(wx - f.x, wz - f.z) / k, ty = Math.abs(wrap(wy - f.yaw)), lim = lerp(0.075, 0.24, loco), wait = !o.down && o.t < 0.55 && o.hop > 0;
        const far = err > (loco > 0.02 ? 0.3 : 0.32) || ty > 1.3;
        if (up || far || ((err > lim || ty > lerp(0.42, 0.9, loco)) && !wait)) {
          f.down = false; f.t = 0; f.ox = f.x - wx; f.oz = f.z - wz; f.oyaw = wrap(f.yaw - wy);
          f.hop = up ? 0 : Math.min(0.1, 0.035 + err * 0.12); f.dur = up ? lerp(0.12, 0.2, loco * (1 - smooth(3, 7, this.spd))) : far ? 0.11 : 0.17;
        }
      }
      if (!f.down) {
        f.t = Math.min(1, f.t + dt / f.dur); const w = 1 - (f.hop > 0 ? smooth(0.13, 0.93, f.t) : smooth(0, 1, f.t)); // up first, then across
        f.x = wx + f.ox * w; f.z = wz + f.oz * w; f.yaw = wy + f.oyaw * w;
        if (!up && (f.t >= 1 || f.hop === 0)) { f.down = true; f.hop = 0; f.t = 1; }
      }
      const hop = f.down ? 0 : smooth(0, 0.36, f.t) * (1 - smooth(0.62, 1, f.t)) * f.hop, dx = (f.x - e.x) / k, dz = (f.z - e.z) / k;
      p[i] = dx * c - dz * s; p[i + 2] = dx * s + dz * c; p[i + 3] = wrap(f.yaw - yaw); p[i + 1] += hop; if (hop > 0) p[i + 4] = Math.max(p[i + 4], hop * 4);
      // Each foot finds its own ground, and lies along it.
      const a = Math.sin(f.yaw) * k, b = Math.cos(f.yaw) * k, heel = clamp((groundAt(f.x - a * 0.055, f.z - b * 0.055) - g0) / k, -0.36, 0.36), ball = clamp((groundAt(f.x + a * 0.115, f.z + b * 0.115) - g0) / k, -0.36, 0.36);
      const lie = 1 - smooth(0.02, 0.15, p[i + 1]), mid = heel + (ball - heel) * 0.32, rise = clamp((ball - heel) * lie, -0.08, 0.08); f.slope = Math.atan2(rise, 0.17) * low; f.gy = (mid - rise * 0.32) * low; f.ball = (mid + rise * 0.68) * low;
    }
  }
  private unplant() { for (let n = 0; n < 2; n++) { const i = n ? F.FLX : F.FRX, r = this.feet[n].raw; for (let j = 0; j < 5; j++) this.pose[i + j] = r[j]; } }

  // ---------------------------------------------------------------- solver
  private solve() {
    const { P, Q, J } = this, p = this.pose, hw = this.frame.hw;
    const air = p[F.AIR];
    // Lower the pelvis when a planted foot would otherwise be out of reach.
    let hy = J[B.hips].y + p[F.HY];
    if (air < 0.5) for (let s = 1; s > -2; s -= 2) {
      const i = s > 0 ? F.FRX : F.FLX, ax = p[i] - p[F.HX] - hw * s * Math.cos(p[F.HYAW]), az = p[i + 2] - p[F.HZ] + hw * s * Math.sin(p[F.HYAW]);
      const up = Math.max(0, Math.sin(p[i + 4])) * 0.1, L = (THIGH + SHIN) * 0.996;
      const top = ANKLE + up + p[i + 1] + this.feet[s > 0 ? 0 : 1].gy + Math.sqrt(Math.max(0.05, L * L - ax * ax - az * az)) + (J[B.hips].y - HIP_Y);
      // A leg never snaps straight: close to its full length the hips already begin to give.
      const m = 0.022 * this.walking + 0.004, over = hy - top + m; if (over > 0) hy = Math.max(top - m * Math.exp(-over / m), hy - 0.13);
    }
    // On the move the pelvis gives way softly instead of being pulled down from one frame to the next.
    const want = J[B.hips].y + p[F.HY], sag = want - hy; this.sag = this.started ? lerp(sag, this.sag, this.walking * Math.exp(-this.dt * 22)) : sag; hy = want - this.sag;
    P[B.hips].set(p[F.HX], hy, p[F.HZ]);
    Quaternion.RotationYawPitchRollToRef(p[F.HYAW], p[F.HPIT], p[F.HROL], Q[B.hips]);
    Quaternion.RotationYawPitchRollToRef(p[F.SYAW] * 0.45, p[F.SPIT] * 0.45, p[F.SROL] * 0.45, Q0);
    this.child(B.hips, B.spine); Q[B.hips].multiplyToRef(Q0, Q[B.spine]);
    Quaternion.RotationYawPitchRollToRef(p[F.SYAW] * 0.55, p[F.SPIT] * 0.55, p[F.SROL] * 0.55, Q0);
    this.child(B.spine, B.chest); Q[B.spine].multiplyToRef(Q0, Q[B.chest]);
    // Gaze is stabilised against torso motion so the face keeps looking where the character is going.
    Quaternion.RotationYawPitchRollToRef(p[F.GYAW] + this.gaze, p[F.GPIT], p[F.GROL], Q0);
    Q[B.chest].multiplyToRef(Q0, Q1); Quaternion.SlerpToRef(Q1, Q0, p[F.GAZE], Q[B.head]);
    Quaternion.SlerpToRef(Q[B.chest], Q[B.head], 0.45, Q[B.neck]);
    this.child(B.chest, B.neck); this.child(B.neck, B.head);
    this.leg(1); this.leg(-1); this.arm(1); this.arm(-1);
  }
  /** Position joint i as a rigid child of joint a. */
  private child(a: number, i: number) {
    this.J[i].subtractToRef(this.J[a], T0); T0.applyRotationQuaternionInPlace(this.Q[a]); this.P[a].addToRef(T0, this.P[i]);
  }
  private bend(S: Vector3, T: Vector3, a: number, b: number, pole: Vector3, mid: Vector3, soft = 0) {
    T.subtractToRef(S, T0); let d = T0.length(); const min = 0.12, full = (a + b) * 0.998, max = soft > 0 && d > full - soft ? full - soft * Math.exp((full - soft - d) / soft) : full;
    if (d < 1e-4) { T0.set(0, -1, 0); d = 1; }
    T0.scaleInPlace(1 / d); const dc = Math.min(max, Math.max(min, d));
    if (dc !== d) { S.addToRef(T1.copyFrom(T0).scaleInPlace(dc), T); d = dc; }
    const x = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x));
    const k = Vector3.Dot(pole, T0); T1.copyFrom(T0).scaleInPlace(-k).addInPlace(pole);
    if (T1.lengthSquared() < 1e-6) T1.set(0, 0, -1); T1.normalize();
    mid.copyFrom(S).addInPlace(T0.scaleInPlace(x)).addInPlace(T2.copyFrom(T1).scaleInPlace(h));
    pole.copyFrom(T1);
  }
  private arm(s: number) {
    const { P, Q } = this, p = this.pose, o = s > 0 ? 0 : 7, f = s > 0 ? F.RX : F.LX, si = s > 0 ? 0 : 1;
    let hx = p[f], hy = p[f + 1], hz = p[f + 2];
    const seat = this.seats[si], way = this.ways[si], held = !!seat && (s > 0 || this.dual), go = held ? this.reach : 0, pulled = held ? smooth(HELD, OUT, this.out) : 0;
    if (held) this.child(seat.bone, s > 0 ? B.scabR : B.scabL), Q[s > 0 ? B.scabR : B.scabL].copyFrom(Q[seat.bone]), this.inSeat[si].copyFrom(seat.dir).scaleInPlace(-pulled * way.pull).applyRotationQuaternionInPlace(Q[seat.bone]).addInPlace(P[s > 0 ? B.scabR : B.scabL]);
    if (go <= 0 && held) this.miss[si].setAll(0);
    if (go > 0) {
      // The wrist that puts the fist round the hilt, drawn out along the scabbard, seen from the chest.
      T3.copyFrom(seat.edge).scaleInPlace(-0.076).applyRotationQuaternionInPlace(Q[seat.bone]).addInPlace(this.inSeat[si]).subtractInPlace(P[B.chest]);
      Quaternion.InverseToRef(Q[B.chest], Q1); T3.applyRotationQuaternionInPlace(Q1); T3.addInPlace(this.miss[si]); T3.y -= SHOULDER_Y - this.J[B.chest].y;
      const b = 4 * go * (1 - go); hx = lerp(hx, T3.x, go) + way.bow.x * b; hy = lerp(hy, T3.y, go) + way.bow.y * b; hz = lerp(hz, T3.z, go) + way.bow.z * b;
    }
    // Shoulder girdle follows the hand part of the way.
    const raise = smooth(-0.2, 0.45, hy) * 0.38, fore = Math.max(-0.35, Math.min(0.45, (hz - 0.05) * 0.8)) + Math.max(0, -hx * s) * 0.5;
    Quaternion.RotationYawPitchRollToRef(-s * fore, 0, s * raise, Q0);
    this.child(B.chest, B.clavR + o); Q[B.chest].multiplyToRef(Q0, Q[B.clavR + o]); this.child(B.clavR + o, B.armR + o);
    const S = P[B.armR + o], W = P[B.handR + o];
    T3.set(hx, hy + SHOULDER_Y - this.J[B.chest].y, hz); T3.applyRotationQuaternionInPlace(Q[B.chest]); P[B.chest].addToRef(T3, W);
    const lift = held ? lerp(p[f + 6], way.elbow, go) : p[f + 6];
    T4.set(s * (0.45 + lift * 0.8), -0.8 + lift * 0.9, -0.42).applyRotationQuaternionInPlace(Q[B.chest]).normalize();
    // The elbow swings round at a limited pace, so it never jumps to the other side when the arm crosses its own pole.
    const E = this.elbow[si]; T3.copyFrom(W).subtractInPlace(S).normalize();
    if (this.started && this.dt > 0) {
      T1.copyFrom(E).applyRotationQuaternionInPlace(Q[B.chest]); T1.addInPlace(T2.copyFrom(T3).scaleInPlace(-Vector3.Dot(T1, T3)));
      T4.addInPlace(T2.copyFrom(T3).scaleInPlace(-Vector3.Dot(T4, T3)));
      const a = T1.length(), b = T4.length();
      if (a > 0.05) {
        T1.scaleInPlace(1 / a); const t = b > 1e-3 ? T4.scaleInPlace(1 / b) : T4.copyFrom(T1), step = this.dt * 17;
        const cos = clamp(Vector3.Dot(T1, t), -1, 1), ang = Math.acos(cos), go = Math.min(1, step / Math.max(1e-4, ang)) * smooth(0, 0.3, b);
        if (go < 1) { Vector3.CrossToRef(T1, t, T2); const sg = Vector3.Dot(T2, T3) < 0 ? -1 : 1; Quaternion.RotationAxisToRef(T3, ang * go * sg, Q1); T4.copyFrom(T1).applyRotationQuaternionInPlace(Q1); }
      }
    }
    this.bend(S, W, UPPER, FORE, T4, P[B.foreR + o]);
    Quaternion.InverseToRef(Q[B.chest], Q1); E.copyFrom(T4).applyRotationQuaternionInPlace(Q1);
    // Both bones turn about one hinge, so neither can roll over when the joint is folded right up.
    W.subtractToRef(S, T5); Vector3.CrossToRef(T4, T5, HINGE);
    P[B.foreR + o].subtractToRef(S, T5); look(T5, Vector3.CrossToRef(T5, HINGE, T2), Q0); Q0.multiplyToRef(this.restInv[si], Q[B.armR + o]);
    W.subtractToRef(P[B.foreR + o], T5); T5.normalize(); look(T5, Vector3.CrossToRef(T5, HINGE, T2), Q0); Q0.multiplyToRef(this.restInv[si], Q[B.foreR + o]);
    // T5 = forearm direction. Now the blade / thumb direction.
    const b = T3.set(p[f + 3], p[f + 4], p[f + 5]).applyRotationQuaternionInPlace(Q[B.chest]).normalize();
    // On its way out the blade first points down the scabbard, then swings round the outside of the body.
    const free = held ? 1 - smooth(OUT - 0.06, 1, this.out) : 0;
    if (go > 0) {
      const u = 1 - free, a = free * free, m = 2 * u * free, z = u * u;
      T1.copyFrom(seat.dir).applyRotationQuaternionInPlace(Q[seat.bone]); T2.copyFrom(way.over).applyRotationQuaternionInPlace(Q[B.chest]);
      if (this.grab > 0) b.scaleInPlace(z).addInPlace(T1.scaleInPlace(a)).addInPlace(T2.scaleInPlace(m)).normalize(); else b.scaleInPlace(1 - go).addInPlace(T1.scaleInPlace(go)).normalize();
    }
    if (this.style.armed) {
      if ((s > 0 || this.dual) && this.out > 0.8) {
        const w = GRIP.copyFrom(T5).scaleInPlace(0.076).addInPlace(W);
        this.clear(b, w, P[B.chest], 0.02, 0.13); this.clear(b, w, P[B.neck], -0.06, 0.13); this.clear(b, w, P[B.head], 0.085, 0.145);
        for (let i = 0; i < 2; i++) for (let l = 0; l < 8; l += 4) { const h = P[B.thighR + l], n = P[B.shinR + l]; T2.set((h.x + n.x) / 2, (h.y + n.y) / 2, (h.z + n.z) / 2); this.clear(b, w, T2, 0, 0.1); this.clear(b, w, n, 0, 0.09); }
      }
      // A point that would run into the floor slides along it instead.
      const y = (0.05 - this.lift - W.y) / 1.04;
      if (b.y < y && y < 0.2) { const h = Math.hypot(b.x, b.z) || 1e-4, n = Math.sqrt(1 - y * y) / h; b.set(b.x * n, y, b.z * n); }
    }
    const along = Vector3.Dot(b, T5);
    T1.copyFrom(T5).scaleInPlace(-along).addInPlace(b);
    this.roll(T1, T5, T4, si);                                         // thumb direction square to the forearm
    const wr = Math.max(-0.85, Math.min(1.0, Math.asin(Math.max(-1, Math.min(1, along))))), cw = Math.cos(wr), sw = Math.sin(wr);
    const g = T0.copyFrom(T1).scaleInPlace(cw).addInPlace(T2.copyFrom(T5).scaleInPlace(sw));
    const fin = T4.copyFrom(T5).scaleInPlace(cw).addInPlace(T2.copyFrom(T1).scaleInPlace(-sw));
    const gx = g.x, gy = g.y, gz = g.z;
    // Spread the forearm roll over the twist bone.
    X.copyFrom(FWD).applyRotationQuaternionInPlace(Q[B.foreR + o]);
    Vector3.CrossToRef(X, T1, Y); const roll = Math.atan2(Vector3.Dot(Y, T5), Vector3.Dot(X, T1));
    Quaternion.RotationAxisToRef(T5, roll * 0.55, Q1); Q1.multiplyToRef(Q[B.foreR + o], Q[B.twR + o]);
    P[B.twR + o].copyFrom(P[B.foreR + o]).addInPlace(T5.scaleInPlace(FORE * 0.5));
    T2.set(gx, gy, gz); look(T2, fin, Q0); Q0.multiplyToRef(this.restInv[2 + si], Q[B.handR + o]);
    const curl = held ? lerp(p[f + 7], this.grab > 0 ? 1 : 0.15, Math.max(go, this.grab)) : p[f + 7];
    // Fingers close towards the palm, about the grip axis.
    Quaternion.RotationAxisToRef(T2, -s * curl * 1.35, Q1); Q1.multiplyToRef(Q[B.handR + o], Q[B.finAR + o]);
    this.child(B.handR + o, B.finAR + o); this.child(B.finAR + o, B.finBR + o);
    Quaternion.RotationAxisToRef(T2, -s * curl * 2.9, Q1); Q1.multiplyToRef(Q[B.handR + o], Q[B.finBR + o]);
    const w = s > 0 ? B.wpnR : B.wpnL; this.child(B.handR + o, w);
    look(b, fin, Q0); Q0.multiplyToRef(this.restInv[2 + si], Q[w]);
    if (!held) return;
    // Putting it away begins with a flourish: one turn of the blade beside the body.
    if (!this.want && this.out < 1 && this.out > FLOURISH) { const k = 1 - smooth(FLOURISH, 1, this.out); T2.copyFrom(palmDir(s)).applyRotationQuaternionInPlace(Q[w]); Quaternion.RotationAxisToRef(T2, -s * Math.PI * 2 * k, Q1); Q1.multiplyToRef(Q[w], Q0); Q[w].copyFrom(Q0); }
    this.inHand[si].copyFrom(P[w]);
    if (this.out < 1) {
      const h = this.hold; Vector3.LerpToRef(this.inSeat[si], P[w], h, P[w]);
      // How the wrist bends decides where the fist ends up, so the hand homes in on the hilt over a few frames.
      if (go > 0) { Quaternion.InverseToRef(Q[B.chest], Q1); T3.copyFrom(this.inSeat[si]).subtractInPlace(this.inHand[si]).applyRotationQuaternionInPlace(Q1).scaleInPlace((1 - Math.exp(-this.dt * 40)) * go); const m = this.miss[si].addInPlace(T3), l = m.length(); if (l > 0.12) m.scaleInPlace(0.12 / l); }
      Q[seat.bone].multiplyToRef(this.seatQ[si], Q1); Quaternion.SlerpToRef(Q[w], Q1, 1 - h, Q[w]);
    }
  }
  /**
   * Blade and forearm in one line leave the roll of the wrist undecided, and a cut passes through that line. The hand keeps the roll it has
   * there and turns over at a wrist's pace instead of flipping from one side to the other.
   */
  private roll(t: Vector3, fore: Vector3, pole: Vector3, si: number) {
    const sure = t.length(), was = this.wrist[si], q = this.Q[B.chest];
    if (sure < 0.1) t.addInPlace(T2.copyFrom(pole).scaleInPlace(-0.1)); t.normalize();
    if (this.started && this.dt > 0) {
      T2.copyFrom(was).applyRotationQuaternionInPlace(q); T2.addInPlace(ROLL.copyFrom(fore).scaleInPlace(-Vector3.Dot(T2, fore))); const l = T2.length();
      if (l > 0.05) {
        T2.scaleInPlace(1 / l); const ang = Math.acos(clamp(Vector3.Dot(T2, t), -1, 1)), k = Math.min(1, (this.dt * 34 * smooth(0, 0.5, sure)) / Math.max(1e-4, ang));
        if (k < 1) { Vector3.CrossToRef(T2, t, ROLL); const sg = Vector3.Dot(ROLL, fore) < 0 ? -1 : 1; Quaternion.RotationAxisToRef(fore, ang * k * sg, Q1); t.copyFrom(T2).applyRotationQuaternionInPlace(Q1).normalize(); }
      }
    }
    Quaternion.InverseToRef(q, Q1); was.copyFrom(t).applyRotationQuaternionInPlace(Q1);
  }
  /** Turns blade direction b, held at w, out of a ball of the own body. */
  private clear(b: Vector3, w: Vector3, c: Vector3, up: number, r: number) {
    const cx = c.x - w.x, cy = c.y + up - w.y, cz = c.z - w.z, t = clamp(cx * b.x + cy * b.y + cz * b.z, 0.2, 1.02);
    const x = b.x * t - cx, y = b.y * t - cy, z = b.z * t - cz, d = Math.sqrt(x * x + y * y + z * z);
    if (d >= r || d < 1e-4) return;
    const k = (r - d) / (d * t); b.set(b.x + x * k, b.y + y * k, b.z + z * k).normalize();
  }
  private leg(s: number) {
    const { P, Q } = this, p = this.pose, o = s > 0 ? 0 : 4, f = s > 0 ? F.FRX : F.FLX;
    const yaw = p[f + 3], ft = this.feet[s > 0 ? 0 : 1], own = p[f + 4], pit = own - ft.slope;
    this.child(B.hips, B.thighR + o);
    Quaternion.RotationYawPitchRollToRef(yaw, pit, 0, Q[B.footR + o]);
    // Heel-up rolls about the ball of the foot, toe-up about the heel.
    const pz = own > 0 ? 0.115 : -0.055, py = own > 0 ? 0.02 : 0;
    T3.set(0, ANKLE - py, -pz).applyRotationQuaternionInPlace(Q[B.footR + o]);
    const sy = Math.sin(yaw), cy = Math.cos(yaw), A = P[B.footR + o];
    A.set(p[f] + sy * pz, p[f + 1] + (own > 0 ? ft.ball : ft.gy) + py, p[f + 2] + cy * pz).addInPlace(T3);
    const out = 0.12 + p[F.KNEE];
    T4.set(sy * 0.7 + s * out, 0.05, cy * 0.7).addInPlace(T5.set(0, 0, 0.6).applyRotationQuaternionInPlace(Q[B.hips])).normalize();
    this.bend(P[B.thighR + o], A, THIGH, SHIN, T4, P[B.shinR + o], 0.03 * smooth(0.01, 0.08, p[f + 1] + this.lift));
    A.subtractToRef(P[B.thighR + o], T5); Vector3.CrossToRef(T4, T5, HINGE);
    P[B.shinR + o].subtractToRef(P[B.thighR + o], T5); look(T5, Vector3.CrossToRef(T5, HINGE, T2), Q0); Q0.multiplyToRef(this.restInv[4], Q[B.thighR + o]);
    A.subtractToRef(P[B.shinR + o], T5); look(T5, Vector3.CrossToRef(T5, HINGE, T2), Q0); Q0.multiplyToRef(this.restInv[4], Q[B.shinR + o]);
    this.child(B.footR + o, B.toeR + o);
    const ground = 1 - smooth(0.02, 0.12, p[f + 1]);
    Quaternion.RotationYawPitchRollToRef(yaw, own > 0 ? own * (1 - ground) - 0.12 * (1 - ground) - ft.slope : pit, 0, Q[B.toeR + o]);
  }

  // ---------------------------------------------------------------- cloth and hair
  private toWorld(l: Vector3, yaw: number, e: Entity, out: Vector3) {
    const s = Math.sin(yaw), c = Math.cos(yaw), k = this.scale, x = l.x * k, z = l.z * k;
    return out.set(e.x + x * c + z * s, (l.y + this.lift) * k, e.z - x * s + z * c);
  }
  private simulate(e: Entity, dt: number, time: number, reset: boolean) {
    if (!this.sims.length) return;
    const yaw = e.yaw + this.spin, sn = Math.sin(yaw), cs = Math.cos(yaw), k = this.scale;
    const { P, Q } = this;
    const steps = dt > 0 ? Math.max(1, Math.min(3, Math.ceil(dt / 0.0125))) : 0, h = steps ? Math.min(dt, 0.04) / steps : 0;
    for (const s of this.sims) {
      const pq = Q[s.c.parent], pp = P[s.c.parent];
      if (reset) for (let i = 0; i <= s.n; i++) {
        T0.copyFrom(s.rest[i]).applyRotationQuaternionInPlace(pq).addInPlace(pp); this.toWorld(T0, yaw, e, s.pos[i]); s.old[i].copyFrom(s.pos[i]);
      }
      const g = (s.c.gravity ?? 7) * h * h, damp = Math.exp(-h * 4.2);
      for (let st = 0; st < steps; st++) {
        T0.copyFrom(s.rest[0]).applyRotationQuaternionInPlace(pq).addInPlace(pp); this.toWorld(T0, yaw, e, T1);
        s.pos[0].addInPlace(T2.copyFrom(T1).subtractInPlace(s.pos[0]).scaleInPlace(1 / (steps - st)));
        for (let i = 1; i <= s.n; i++) {
          const q = s.pos[i], o = s.old[i], vx = (q.x - o.x) * damp, vy = (q.y - o.y) * damp, vz = (q.z - o.z) * damp;
          o.copyFrom(q);
          const w = Math.sin(time * 2.1 + q.x * 1.7 + q.z * 1.3 + this.seed) * 0.5 * h * h * i;
          q.x += vx + w; q.y += vy - g; q.z += vz + w * 0.6;
          // Pull towards the tailored shape; looser further down.
          T0.copyFrom(s.rest[i]).applyRotationQuaternionInPlace(pq).addInPlace(pp); this.toWorld(T0, yaw, e, T1);
          const st2 = 1 - Math.exp(-(h * s.c.stiff) / (i * i * 0.6 + 0.4));
          q.x += (T1.x - q.x) * st2; q.y += (T1.y - q.y) * st2; q.z += (T1.z - q.z) * st2;
        }
        for (let it = 0; it < 2; it++) {
          if (s.c.legs) for (let i = 1; i <= s.n; i++) for (const l of [B.thighR, B.shinR, B.thighL, B.shinL]) this.push(s.pos[i], P[l], P[l + 1], l === B.thighR || l === B.thighL ? 0.128 : 0.104, yaw, e);
          for (let i = 1; i <= s.n; i++) {
            const a = s.pos[i - 1], b = s.pos[i]; b.subtractToRef(a, T0); const L = T0.length() || 1; b.copyFrom(a).addInPlace(T0.scaleInPlace((s.len[i - 1] * k) / L));
            if (b.y < 0.04) b.y = 0.04;
          }
        }
      }
    }
    // Neighbouring coat columns may not drift apart, or the panel between them would stretch.
    for (let a = 0; a + 1 < this.sims.length; a++) {
      const A = this.sims[a], C = this.sims[a + 1];
      if (A.c.group === undefined || A.c.group !== C.c.group) continue;
      for (let i = 1; i <= A.n; i++) {
        const max = Vector3.Distance(A.c.pts[i], C.c.pts[i]) * k * 1.12; C.pos[i].subtractToRef(A.pos[i], T0); const L = T0.length();
        if (L > max) { T0.scaleInPlace(((L - max) / L) * 0.5); A.pos[i].addInPlace(T0); C.pos[i].subtractInPlace(T0); }
      }
    }
    for (const s of this.sims) {
      T3.copyFrom(s.c.out).applyRotationQuaternionInPlace(Q[s.c.parent]);
      for (let i = 0; i < s.n; i++) {
        const b = s.first + i;
        this.toLocal(s.pos[i], sn, cs, e, P[b]); this.toLocal(s.pos[i + 1], sn, cs, e, T1);
        T1.subtractInPlace(P[b]); look(T1, T3, Q0); Q0.multiplyToRef(s.restQ[i], Q[b]);
      }
    }
  }
  private toLocal(w: Vector3, sn: number, cs: number, e: Entity, out: Vector3) {
    const x = w.x - e.x, z = w.z - e.z, k = 1 / this.scale; out.set((x * cs - z * sn) * k, w.y * k - this.lift, (x * sn + z * cs) * k);
  }
  private push(q: Vector3, a: Vector3, b: Vector3, r: number, yaw: number, e: Entity) {
    this.toWorld(a, yaw, e, T1); this.toWorld(b, yaw, e, T2);
    T2.subtractInPlace(T1); q.subtractToRef(T1, T3);
    const u = Math.max(0, Math.min(1, Vector3.Dot(T3, T2) / T2.lengthSquared()));
    T3.subtractInPlace(T2.scaleInPlace(u)); const d = T3.length(), rr = r * this.scale;
    if (d < rr && d > 1e-4) q.addInPlace(T3.scaleInPlace((rr - d) / d));
  }
  private upload() {
    const bones = this.skeleton.bones;
    for (let i = 0; i < bones.length; i++) Matrix.ComposeToRef((i === B.wpnL || i === B.scabL) && !this.dual ? ZERO : ONE, this.Q[i], this.P[i], bones[i].getLocalMatrix());
    bones[0].markAsDirty();
  }
  /** Model-space point between the palms. */
  palms(out: Vector3) { this.carry(B.handL, this.J[B.wpnL], out); const x = out.x, y = out.y, z = out.z; this.carry(B.handR, this.J[B.wpnR], out); return out.set((out.x + x) / 2, (out.y + y) / 2, (out.z + z) / 2); }
  /** Model-space position of a point given in the bind pose, carried by bone b. */
  carry(b: number, bind: Vector3, out: Vector3) {
    bind.subtractToRef(this.J[b], out); out.applyRotationQuaternionInPlace(this.Q[b]); return out.addInPlace(this.P[b]);
  }
}
const ZERO = new Vector3(1e-4, 1e-4, 1e-4);
