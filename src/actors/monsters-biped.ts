import { Quaternion, Vector3 } from '@babylonjs/core';
import type { Entity } from '../core/types';
import type { Stage } from '../render/stage';
import { aim, damp, ik2, Look, MonsterView, Rig, Spring, wrap } from './monsters-rig';
import { Key, Poser } from './monsters-pose';
import { clamp, noise, smooth, V } from './sculpt';

/**
 * Pose channels, authored in metres and degrees, root space (+Z front, +X the monster's right).
 * p* pelvis offset and yaw/pitch/roll; c* chest relative to pelvis; h* head;
 * R* / L* hand grip position, then weapon direction yaw a, pitch b (90 = up, >90 = behind the head) and edge roll r
 * (0 = edge down, -90 = edge to the left); two = left hand holds the right weapon; f* feet; o* open hand; x* free extras.
 */
const CH = ['px', 'py', 'pz', 'pw', 'pp', 'pr', 'cw', 'cp', 'cr', 'hw', 'hp', 'Rx', 'Ry', 'Rz', 'Ra', 'Rb', 'Rr', 'Lx', 'Ly', 'Lz', 'La', 'Lb', 'Lr', 'two',
  'fRx', 'fRy', 'fRz', 'fRw', 'fLx', 'fLy', 'fLz', 'fLw', 'oR', 'oL', 'heat', 'xa', 'xb', 'shake'] as const;
export type Ch = (typeof CH)[number];
export type Pose = Partial<Record<Ch, number>>;
const ANG = new Set<Ch>(['pw', 'pp', 'pr', 'cw', 'cp', 'cr', 'hw', 'hp', 'Ra', 'Rb', 'Rr', 'La', 'Lb', 'Lr', 'fRw', 'fLw', 'xa']);
export type Clip = Key<Ch>[];
export interface BipedSpec {
  hips: number; hipX: number; legs: [number, number]; shoulder: V; arms: [number, number]; spine: number; chest: number; neck: number;
  /** Fist centre below the wrist. */
  fist: number; ankle: number;
  stance: Pose[]; clips: Record<string, Clip>; off: [number, number, number];
  /** Digitigrade: the hock sits this far behind the paw. */
  heel?: number;
  stepH: number; strideDur: number;
}
interface Foot { w: Vector3; yaw: number; from: Vector3; fy: number; t: number; d: number; on: boolean }
export interface BipedJoints { hips: number; spine: number; chest: number; head: number; sh: number[]; el: number[]; wr: number[]; f1: number[]; f2: number[]; th: number[]; kn: number[]; an: number[]; w: number[] }

/** Index 0 = left, 1 = right throughout. */
export function bipedJoints(r: Rig, s: BipedSpec): BipedJoints {
  const hips = r.j('hips', -1, [0, s.hips, 0]), spine = r.j('spine', hips, [0, s.spine, 0]), chest = r.j('chest', spine, [0, s.chest, 0]), head = r.j('head', chest, [0, s.neck, 0.04]);
  const o: BipedJoints = { hips, spine, chest, head, sh: [], el: [], wr: [], f1: [], f2: [], th: [], kn: [], an: [], w: [] };
  for (const k of [-1, 1]) {
    const S = s.shoulder, sh = r.j('sh', chest, [S[0] * k, S[1], S[2]]), el = r.j('el', sh, [(S[0] + 0.1) * k, S[1] - s.arms[0], S[2] - 0.02]), wr = r.j('wr', el, [(S[0] + 0.12) * k, S[1] - s.arms[0] - s.arms[1], S[2] + 0.02]);
    o.sh.push(sh); o.el.push(el); o.wr.push(wr); const w = r.rest[wr];
    o.f1.push(r.j('f1', wr, [w.x - 0.0 * k, w.y - s.fist * 0.85, w.z])); o.f2.push(r.j('f2', o.f1[o.f1.length - 1], [w.x - 0.05 * k, w.y - s.fist * 1.5, w.z]));
    const th = r.j('th', hips, [s.hipX * k, s.hips - 0.02, 0]), kn = r.j('kn', th, [(s.hipX + 0.03) * k, s.hips - 0.02 - s.legs[0], 0.03]), an = r.j('an', kn, [(s.hipX + 0.05) * k, s.hips - 0.02 - s.legs[0] - s.legs[1], -0.02]);
    o.th.push(th); o.kn.push(kn); o.an.push(an);
  }
  return o;
}

const v = () => new Vector3(), UP = Vector3.Up(), FWD = new Vector3(0, 0, 1), BACK = new Vector3(0, 0, -1), DOWN = new Vector3(0, -1, 0), RIGHT = new Vector3(1, 0, 0);
export abstract class Biped extends MonsterView {
  height = 4; protected poser: Poser<Ch>; private feet: Foot[] = [];
  protected land = new Spring(190, 16); protected jolt = new Spring(150, 13); protected sway = new Spring(90, 12); protected gait = 0; private hipY = 0; private idleW = 1;
  protected gripR = v(); protected gripL = v(); protected dirR = v(); protected dirL = v(); protected edgeR = v(); protected edgeL = v();
  private a = v(); private b = v(); private c = v(); private d = v(); private pole = v(); private ankle = [v(), v()]; private fpitch = [0, 0];
  protected J!: BipedJoints;
  constructor(stage: Stage, kind: string, rig: Rig, look: Look, protected spec: BipedSpec) {
    super(stage, kind, rig, look);
    this.poser = new Poser<Ch>(CH, ANG, [{ heat: 1, ...spec.stance[0] }, ...spec.stance.slice(1)], spec.clips);
    for (let i = 0; i < 2; i++) this.feet.push({ w: v(), yaw: 0, from: v(), fy: 0, t: 1, d: 0.3, on: true });
    this.hipY = spec.hips;
  }
  ch(c: Ch) { return this.poser.get(c); }
  protected struck() { this.jolt.v += 1.6; }
  protected onStep(_foot: number) {}

  protected pose(e: Entity, dt: number, time: number) {
    const { spec: s, rig: r, J } = this, A = e.action, name = this.poser.update(e, dt, this.jumped);
    this.heat = this.ch('heat');

    // --- feet: planted in world space, they step only when the body leaves them behind
    const sp = Math.hypot(this.vx, this.vz), calm = name === 'idle' || name === 'move' || name === 'talk';
    this.idleW = damp(this.idleW, calm && sp < 0.4 ? 1 : 0, 5, dt);
    const stepD = clamp(s.strideDur - sp * 0.035, 0.15, 0.6); let need = -1, worst = 0;
    for (let k = 0; k < 2; k++) {
      const F = this.feet[k], x = this.ch(k ? 'fRx' : 'fLx'), z = this.ch(k ? 'fRz' : 'fLz'); this.world(this.a.set(x, 0, z), this.a);
      const yaw = e.yaw + this.ch(k ? 'fRw' : 'fLw');
      if (this.jumped) { F.w.copyFrom(this.a); F.yaw = yaw; F.t = 1; }
      if (F.t < 1) {
        F.t = Math.min(1, F.t + dt / F.d); const left = (1 - F.t) * F.d, lead = left + stepD * 0.42, q = F.t * F.t * (3 - 2 * F.t);
        this.b.set(this.a.x + this.vx * lead, 0, this.a.z + this.vz * lead); Vector3.LerpToRef(F.from, this.b, q, F.w); F.yaw = F.fy + wrap(yaw - F.fy) * q;
        F.w.y = Math.sin(Math.PI * F.t) * (s.stepH + Math.min(0.25, sp * 0.05)); this.fpitch[k] = Math.sin(Math.PI * 2 * F.t) * 0.45 * clamp(sp / 2, 0.35, 1);
        if (F.t >= 1) { F.w.y = 0; this.fpitch[k] = 0; this.land.v -= 0.5 + Math.min(1.4, sp * 0.25); this.onStep(k); }
      } else { const err = Vector3.Distance(F.w, this.a) + Math.abs(wrap(yaw - F.yaw)) * 0.35; if (err > worst) { worst = err; need = k; } }
    }
    const other = need < 0 ? 1 : this.feet[1 - need].t, thr = sp > 0.3 ? 0.1 : 0.14;
    if (need >= 0 && worst > thr && (other >= 1 || (worst > 0.55 && other > 0.45) || worst > 1.4)) { const F = this.feet[need]; F.t = 0; F.d = stepD * (A.name === 'attack' || A.name === 'windup' ? 0.7 : 1); F.from.copyFrom(F.w); F.from.y = 0; F.fy = F.yaw; }
    const lift = (this.feet[1].w.y - this.feet[0].w.y); this.gait = damp(this.gait, clamp(lift * 4, -1, 1), 12, dt);

    // --- trunk
    this.land.step(0, dt); this.jolt.step(0, dt); const breathe = Math.sin(time * 1.7), idle = this.idleW, shk = this.ch('shake'), tr = (k: number) => shk * noise(time * 31, k * 7, 1);
    const lean = clamp(sp * 0.035, 0, 0.22), fwd = this.vx * this.sin + this.vz * this.cos >= -0.2 ? 1 : -1;
    const ph = r.p[J.hips]; ph.set(this.ch('px') + this.gait * -0.07 + idle * 0.03 * Math.sin(time * 0.85) + tr(1) * 0.02, s.hips + this.ch('py') + this.land.x * 1.0 + idle * 0.018 * breathe, this.ch('pz'));
    let reach = 1e9; const L = (s.legs[0] + s.legs[1]) * 0.985;
    for (let k = 0; k < 2; k++) {
      const F = this.feet[k], an = this.local(F.w, this.ankle[k]), up = this.ch(k ? 'fRy' : 'fLy'); an.y += s.ankle + up + Math.abs(this.fpitch[k]) * 0.12; if (s.heel) { const q = wrap(F.yaw - e.yaw); an.x -= Math.sin(q) * s.heel; an.z -= Math.cos(q) * s.heel; }
      const hx = an.x - ph.x - s.hipX * (k ? 1 : -1), hz = an.z - ph.z, h2 = Math.min(hx * hx + hz * hz, L * L * 0.8); reach = Math.min(reach, an.y + Math.sqrt(L * L - h2) + 0.02);
    }
    this.hipY = this.jumped ? Math.min(ph.y, reach) : damp(this.hipY, Math.min(ph.y, reach), 22, dt); ph.y = Math.min(this.hipY, reach);
    Quaternion.RotationYawPitchRollToRef(this.ch('pw') + this.gait * 0.1, this.ch('pp') + lean * 0.5 * fwd, this.ch('pr') + this.gait * 0.045, r.q[J.hips]);
    const cw = this.ch('cw') - this.gait * 0.2, cp = this.ch('cp') + lean * 0.7 * fwd - this.jolt.x * 1.0 + idle * 0.018 * breathe + tr(2) * 0.02, cr = this.ch('cr') - this.gait * 0.03 + tr(3) * 0.015;
    Quaternion.RotationYawPitchRollToRef(cw * 0.45, cp * 0.45, cr * 0.45, r.lq[J.spine]); r.fk(J.spine);
    Quaternion.RotationYawPitchRollToRef(cw * 0.55, cp * 0.55, cr * 0.55, r.lq[J.chest]); r.fk(J.chest);
    const tw = this.ch('pw') + cw, tp = this.ch('pp') + cp;
    Quaternion.RotationYawPitchRollToRef(this.ch('hw') - tw * 0.7 + idle * 0.1 * noise(time * 0.35, 5, 5), this.ch('hp') - tp * 0.75 - this.jolt.x * 0.6 + tr(4) * 0.02, -this.ch('cr') * 0.5, r.lq[J.head]); r.fk(J.head);

    // --- legs
    for (let k = 0; k < 2; k++) {
      const F = this.feet[k], side = k ? 1 : -1, fy = wrap(F.yaw - e.yaw); r.place(J.th[k]);
      this.pole.set(Math.sin(fy) * 0.8 + side * 0.32, 0.1, Math.cos(fy)); ik2(r, J.th[k], J.kn[k], J.an[k], this.ankle[k], this.pole, FWD);
      Quaternion.RotationYawPitchRollToRef(fy, this.fpitch[k] + (this.ch(k ? 'fRy' : 'fLy') > 0.05 ? 0.35 : 0), 0, r.q[J.an[k]]);
    }

    // --- weapons and arms
    const bobY = (ph.y - s.hips - this.ch('py')) * 0.8 - this.jolt.x * 0.1, bobX = ph.x - this.ch('px'), swing = this.gait * 0.1;
    this.hand(1, bobX, bobY, -swing); this.hand(0, bobX, bobY, swing);
    const two = this.ch('two') > 0.5; this.arm(1, this.gripR, this.dirR, true);
    if (two) {
      const S = r.p[J.sh[0]]; r.place(J.sh[0]); const R = (s.arms[0] + s.arms[1]) * 0.95; let best = 1e9, bs = s.off[0];
      for (let i = 0; i <= 12; i++) { const q = s.off[1] + (s.off[2] - s.off[1]) * i / 12; if (Math.abs(q) < 0.28) continue; this.a.copyFrom(this.dirR).scaleInPlace(q).addInPlace(this.gripR); const o = Math.max(0, Vector3.Distance(this.a, S) - R), c = Math.abs(q - s.off[0]) * 0.4 + o * 10; if (c < best) { best = c; bs = q; } }
      this.slide = this.jumped ? bs : damp(this.slide, bs, 16, dt); this.gripL.copyFrom(this.dirR).scaleInPlace(this.slide).addInPlace(this.gripR); this.dirL.copyFrom(this.dirR);
    }
    this.arm(0, this.gripL, this.dirL, !two);
    this.fingers(1, this.ch('oR')); this.fingers(0, this.ch('oL'));
    this.extra(e, dt, time);
  }
  private slide = -0.6;
  private hand(k: 0 | 1, bx: number, by: number, bz: number) {
    const R = !!k, a = this.ch(R ? 'Ra' : 'La'), b = this.ch(R ? 'Rb' : 'Lb'), ro = this.ch(R ? 'Rr' : 'Lr'), g = R ? this.gripR : this.gripL, d = R ? this.dirR : this.dirL, ed = R ? this.edgeR : this.edgeL;
    g.set(this.ch(R ? 'Rx' : 'Lx') + bx, this.ch(R ? 'Ry' : 'Ly') + by, this.ch(R ? 'Rz' : 'Lz') + bz * (this.ch('two') > 0.5 ? 0.2 : 1));
    const sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b), c = Math.cos(ro), n = Math.sin(ro);
    d.set(sa * cb, sb, ca * cb); ed.set(sa * sb * c + ca * n, -cb * c, ca * sb * c - sa * n);
  }
  /** Solve one arm to a grip point; if it cannot reach, the grip itself is pulled in so hand and haft never part. */
  private arm(k: 0 | 1, grip: Vector3, dir: Vector3, own: boolean) {
    const { rig: r, J, spec: s } = this, side = k ? 1 : -1, S = r.p[J.sh[k]]; r.place(J.sh[k]);
    grip.subtractToRef(S, this.a); const dl = this.a.length(); S.addInPlace(this.b.copyFrom(this.a).scaleInPlace(0.09 * smooth(0.5, 1.1, dl / (s.arms[0] + s.arms[1])) / dl));
    grip.subtractToRef(S, this.a); aim(FWD, DOWN, dir, this.a, r.q[J.wr[k]]);
    this.c.set(0, -s.fist, 0).rotateByQuaternionToRef(r.q[J.wr[k]], this.c); grip.subtractToRef(this.c, this.b);
    this.b.subtractToRef(S, this.a); const R = (s.arms[0] + s.arms[1]) * 0.985, l = this.a.length();
    if (l > R) { this.a.scaleInPlace(R / l).addInPlace(S); if (own) grip.addInPlace(this.d.copyFrom(this.a).subtractInPlace(this.b)); this.b.copyFrom(this.a); }
    this.pole.set(side * 0.75, -0.75, -0.45).rotateByQuaternionToRef(r.q[J.chest], this.pole);
    ik2(r, J.sh[k], J.el[k], J.wr[k], this.b, this.pole, BACK);
  }
  private fingers(k: 0 | 1, open: number) {
    const r = this.rig, J = this.J, s = k ? 1 : -1; // rest pose is a closed fist
    Quaternion.RotationAxisToRef(FWD, s * open * 1.0, r.lq[J.f1[k]]); r.fk(J.f1[k]); Quaternion.RotationAxisToRef(FWD, s * open * 1.25, r.lq[J.f2[k]]); r.fk(J.f2[k]);
  }
  /** Weapon joint (rest: blade along +Y, edge along +X) carried by a grip. */
  protected wield(joint: number, k: 0 | 1) { aim(UP, RIGHT, k ? this.dirR : this.dirL, k ? this.edgeR : this.edgeL, this.rig.q[joint]); this.rig.p[joint].copyFrom(k ? this.gripR : this.gripL); }
  protected abstract extra(e: Entity, dt: number, time: number): void;
}
