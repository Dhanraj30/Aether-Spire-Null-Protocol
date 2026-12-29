import { Matrix, Quaternion, Vector3 } from '@babylonjs/core';

/**
 * Cloth and hair of imported characters. The file carries short bone chains named spring_<group>_<column>_<segment>.
 *
 * A garment is not a net of loose points: every column only leans, by two angles per segment (`out` = away from the body,
 * `side` = along the hem), from the way it was cut. All columns feel the same push, neighbours and segments may only differ
 * by a little, and legs lift the cloth by the smallest lean that clears them. So a panel cannot crumple, stretch, turn inside
 * out or pass through itself, whatever the body does.
 */
interface Feel {
  /** Spring rate at the top and at the hem, 1/s. */ quick: [number, number];
  /** Lean per m/s of speed, and the most that speed alone may cause. */ drag: number; most: number;
  /** How far the garment hangs straight down instead of tilting with the body, top to hem. */ hang: [number, number];
  wind: number; legs: boolean; arms: boolean;
  /** Lean that sets the resting shape of side and front pieces (minus = closer to the body), and the most that air alone may lift them outward. */ rest: number; flare: number;
  /** Share of the backward pull that side pieces follow. */ trail: number;
  /** Largest difference between neighbouring columns / segments, radians. */ gap: number; bend: number;
}
const FEEL: Record<string, Feel> = {
  coat: { quick: [13, 8], drag: 0.075, most: 0.5, hang: [0.25, 0.85], wind: 0.022, legs: true, arms: false, rest: -0.11, flare: 0.05, trail: 0.95, gap: 0.32, bend: 0.42 },
  skirt: { quick: [14, 10], drag: 0.045, most: 0.32, hang: [0.2, 0.7], wind: 0.016, legs: true, arms: false, rest: -0.05, flare: 0.08, trail: 0.7, gap: 0.24, bend: 0.36 },
  cape: { quick: [10, 6.5], drag: 0.105, most: 0.8, hang: [0.3, 0.75], wind: 0.035, legs: true, arms: true, rest: 0, flare: 1, trail: 0.45, gap: 0.16, bend: 0.3 },
  hair: { quick: [17, 17], drag: 0.03, most: 0.2, hang: [0.15, 0.15], wind: 0.03, legs: false, arms: false, rest: 0, flare: 1, trail: 0.45, gap: 9, bend: 9 },
};
/** A body joint as posed this frame: place and turn away from the bind pose, in the character's own space. */
export interface Post { bind: Vector3; pos: Vector3; rot: Quaternion }
export interface Limb { a: Post; b: Post; r: number; kind: 'leg' | 'arm' | 'body' }
interface Chain {
  group: string; feel: Feel; host: Post; bind: Vector3[]; n: number; ox: number; oz: number; front: number; aim: number; wide: number; low: number; phase: number; turn: Quaternion[];
  out: Float64Array; side: Float64Array; vo: Float64Array; vs: Float64Array;   // lean and its speed, per segment
  need: Float64Array; lift: Float64Array; use: Float64Array;                   // lean that clears the limbs: now, eased; and the lean shown
  room: Float64Array[]; joints: Vector3[]; frame: Quaternion[]; like: Chain | null;
}

const T0 = new Vector3(), T1 = new Vector3(), T2 = new Vector3(), T3 = new Vector3(), Q0 = new Quaternion(), Q1 = new Quaternion(), YAW = new Quaternion(), INV = new Matrix();
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v), ease = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const PASSES = 16;

export class Drape {
  private chains: Chain[] = []; private groups = new Map<string, Chain[]>(); private fresh = true; private along = 0;
  private last = new Vector3(); private vel = new Vector3(); private yaw = new Map<Post, { at: number; rate: number }>(); private P: Vector3[] = Array.from({ length: 9 }, () => new Vector3());
  constructor(private limbs: Limb[]) {}

  /** points = bind positions of every joint of the chain and its free end. Returns the turns to give its bones, updated by step(). */
  add(group: string, host: Post, points: Vector3[]): Quaternion[] {
    const feel = FEEL[group.replace(/[LR]$/, '')] ?? FEEL.hair, n = points.length - 1, end = points[n], z = end.z - host.bind.z; let x = end.x - host.bind.x;
    // An open coat parts to the sides in front; a cape is one sheet that moves away from the back.
    if (group === 'cape') x *= 0.3;
    let dx = x, dz = z;
    if (/^coat/.test(group)) { const a = Math.atan2(Math.abs(x), z) * 57.3, b = (96 + 78 * ease(100, 155, a)) / 57.3; dx = Math.sin(b) * Math.sign(x || 1); dz = Math.cos(b); }   // the tail leans back, everything before it only sideways
    const l = Math.hypot(dx, dz) || 1, f = () => new Float64Array(n), like = group === 'panel' ? this.nearest('skirt', end) : null;
    // Where the cut already runs close to a limb, that is close enough.
    const room = this.limbs.map((m) => { const r = new Float64Array(n * 2); for (let k = 0; k < n * 2; k++) { Vector3.LerpToRef(points[k >> 1], points[(k >> 1) + 1], k & 1 ? 1 : 0.5, T0); r[k] = Math.max(0.02, Math.min(m.r, this.gapTo(T0, m.a.bind, m.b.bind) - 0.004)); } return r; });
    const c: Chain = { group, feel, host, bind: points, n, ox: dx / l, oz: dz / l, front: /^coat/.test(group) ? 1 - ease(50, 112, Math.abs(Math.atan2(x, z)) * 57.3) : 0, aim: Math.atan2(dx, dz), wide: 0, low: 0, phase: Math.atan2(x, z), turn: Array.from({ length: n }, () => Quaternion.Identity()), out: f(), side: f(), vo: f(), vs: f(), need: f(), lift: f(), use: f(), room, joints: [], frame: Array.from({ length: n }, () => Quaternion.Identity()), like };
    if (group === 'skirt') c.joints = points.map((q) => q.clone());
    this.chains.push(c); const g = this.groups.get(group); if (g) g.push(c); else this.groups.set(group, [c]); return c.turn;
  }
  private nearest(group: string, p: Vector3): Chain | null { let b: Chain | null = null, d = 1e9; for (const c of this.groups.get(group) ?? []) { const q = Vector3.DistanceSquared(c.bind[c.n], p); if (q < d) { d = q; b = c; } } return b; }
  /** Distance from p to the line a-b; leaves the way out of it in T1. */
  private gapTo(p: Vector3, a: Vector3, b: Vector3): number {
    b.subtractToRef(a, T2); p.subtractToRef(a, T1); const u = (this.along = clamp(Vector3.Dot(T1, T2) / Math.max(1e-9, T2.lengthSquared()), 0, 1)); T1.subtractInPlace(T2.scaleInPlace(u)); return T1.length();
  }
  /** Turn of segment i for a given lean. The lean is applied to the cut, then the whole follows the body or hangs down. */
  private pose(c: Chain, i: number, out: number, side: number, to: Quaternion) {
    const x = c.ox * out + c.oz * side, z = c.oz * out - c.ox * side, a = Math.hypot(x, z), s = a > 1e-6 ? Math.sin(a / 2) / a : 0.5;
    Q0.set(-z * s, 0, x * s, Math.cos(a / 2)); c.frame[i].multiplyToRef(Q0, to);
  }
  private lay(c: Chain, lean: Float64Array) {
    const P = this.P; c.bind[0].subtractToRef(c.host.bind, P[0]); P[0].applyRotationQuaternionInPlace(c.host.rot).addInPlace(c.host.pos);
    for (let i = 0; i < c.n; i++) { this.pose(c, i, lean[i], c.side[i], Q1); c.bind[i + 1].subtractToRef(c.bind[i], P[i + 1]); P[i + 1].applyRotationQuaternionInPlace(Q1).addInPlace(P[i]); }
  }

  /** W places the character in the world. Everything below works in the character's own space, metres and radians. */
  step(W: Matrix, scale: number, dt: number, time: number) {
    W.getTranslationToRef(T0); W.invertToRef(INV); const jumped = this.fresh || Vector3.DistanceSquared(T0, this.last) > Math.max(2.2, dt * 45) ** 2; this.fresh = false; dt = Math.min(dt, 0.05);
    if (jumped) this.vel.setAll(0);
    else if (dt > 0) { T0.subtractToRef(this.last, T1); Vector3.TransformNormalToRef(T1, INV, T1); T1.scaleInPlace(1 / Math.max(dt, 0.004)); const l = T1.length(); if (l > 14) T1.scaleInPlace(14 / l); Vector3.LerpToRef(this.vel, T1, 1 - Math.exp(-dt * 16), this.vel); }
    if (dt > 0 || jumped) this.last.copyFrom(T0);
    const floor = Vector3.TransformCoordinates(T0, INV).y + 0.02 / scale, speed = Math.hypot(this.vel.x, this.vel.z), steps = Math.max(1, Math.ceil(dt / 0.009)), h = dt / steps, world = Math.atan2(W.m[8], W.m[10]);
    // Which leg is in front, -1..1: the whole garment swings a little to and fro with the steps.
    const [A, , B] = this.limbs, stride = clamp(((A.b.pos.z - A.a.pos.z) - (B.b.pos.z - B.a.pos.z)) / 0.6, -1, 1);

    for (const c of this.chains) {
      const f = c.feel, q = c.host.rot, l = Math.hypot(q.y, q.w) || 1, up = 1 - 2 * (q.x * q.x + q.z * q.z); YAW.set(0, q.y / l, 0, q.w / l);
      // Upside down in a roll there is no "straight down" to hang to: the cloth stays with the body.
      const loose = ease(0.15, 0.75, up); for (let i = 0; i < c.n; i++) Quaternion.SlerpToRef(q, YAW, (f.hang[0] + (f.hang[1] - f.hang[0]) * (c.n > 1 ? i / (c.n - 1) : 0)) * loose, c.frame[i]);
      let y = this.yaw.get(c.host); const now = world + 2 * Math.atan2(YAW.y, YAW.w); if (!y) this.yaw.set(c.host, (y = { at: now, rate: 0 }));
      if (c === this.first(c.host)) { if (jumped) y.rate = 0; else if (dt > 0) { let d = (now - y.at) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; y.rate += (clamp(d / Math.max(dt, 0.004), -11, 11) - y.rate) * (1 - Math.exp(-dt * 14)); } y.at = now; }
      if (dt <= 0 && !jumped) continue;
      // Air against this column: its own speed, turning included, seen in the direction the body faces.
      const e = c.bind[c.n], rx = e.x - c.host.bind.x, rz = e.z - c.host.bind.z, a = -2 * Math.atan2(YAW.y, YAW.w), ca = Math.cos(a), sa = Math.sin(a), vx = this.vel.x * ca + this.vel.z * sa + y.rate * rz, vz = this.vel.z * ca - this.vel.x * sa - y.rate * rx;
      // A thigh turned out to the side would run along a front piece that only moves sideways: then the piece goes over it, forward.
      // Standing still it closes in front of the thigh in the same way.
      const calm = 1 - ease(0.3, 1.8, speed), shut = -Math.sign(c.ox) * 0.2 * c.front * calm;
      if (c.front > 0) { const L = A.a.bind.x * c.ox > 0 ? A : B, tx = L.b.pos.x - L.a.pos.x, tz = L.b.pos.z - L.a.pos.z, over = ease(0, 0.5, c.front), spread = ease(0.2, 0.55, ((tx * ca + tz * sa) * Math.sign(c.ox)) / 0.42), wide = Math.max(spread, calm) * over, g = c.aim * (1 - 0.55 * wide); c.ox = Math.sin(g); c.oz = Math.cos(g); c.wide = Math.max(0.055 * spread, 0.03 * calm * over); }
      const push = Math.hypot(vx, vz), lean = push > 1e-4 ? (f.most * Math.tanh((push * f.drag) / f.most)) / push : 0, x = -vx * lean + (c.group === 'hair' ? 0 : 0.055 * stride), z = -vz * lean, sway = f.wind * (1 + Math.min(speed, 8) * 0.35);
      // Heavy cloth trails behind; it does not open. Only a fall or a spin may lift the sides.
      const flank = clamp((c.oz + 0.75) / 0.55, 0, 1); let o = x * c.ox + z * c.oz; if (o > 0) o += (Math.min(o, f.flare) - o) * flank; const snug = f.rest * flank + shut * c.ox; o += snug; c.low = c.group === 'hair' || f.arms ? 0 : Math.min(0, snug * 1.3 - 0.05);
      const lift = clamp(-this.vel.y * 0.05, -0.05, 0.4) * (c.group === 'hair' ? 0.3 : 1) + Math.min(0.22, Math.max(0, Math.abs(y.rate) - 2.5) ** 2 * 0.008); if (o < 0 && c.group !== 'hair') o = Math.max(o, c.low || -0.03); o += lift;
      const s = clamp((x * c.oz - z * c.ox) * f.trail + shut * c.oz, -0.42, 0.42);
      for (let i = 0; i < c.n; i++) {
        const low = c.n > 1 ? i / (c.n - 1) : 1, k = f.quick[0] + (f.quick[1] - f.quick[0]) * low, wave = sway * (0.4 + 0.6 * low), ph = time * (2.1 + Math.min(speed, 8) * 0.9) - i * 0.9;
        const to = o * (0.6 + 0.4 * low) + wave * (0.6 + Math.sin(ph + c.phase * 1.3) * 0.7 + Math.sin(ph * 0.43 + c.phase) * 0.5), ts = s * (0.6 + 0.4 * low) + wave * 0.5 * Math.sin(ph * 0.8 + 1);
        if (jumped) { c.out[i] = to; c.side[i] = ts; c.vo[i] = c.vs[i] = 0; continue; }
        for (let r = 0; r < steps; r++) { c.vo[i] += ((to - c.out[i]) * k * k - 1.7 * k * c.vo[i]) * h; c.out[i] += c.vo[i] * h; c.vs[i] += ((ts - c.side[i]) * k * k - 1.7 * k * c.vs[i]) * h; c.side[i] += c.vs[i] * h; }
      }
    }

    for (const [name, g] of this.groups) {
      const f = g[0].feel;
      if (f.legs) for (const c of g) if (!c.like) this.clear(c, floor);
      if (f.legs) this.even(g, 'need');
      for (const c of g) for (let i = 0; i < c.n; i++) {
        const d = c.need[i] - c.lift[i]; c.lift[i] = jumped ? c.need[i] : c.lift[i] + d * (1 - Math.exp(-dt * (d > 0 ? 38 : 19)));
        // Resting on a leg: the spring takes over from there, without a kick.
        if (c.out[i] < c.lift[i] && dt > 0) { c.out[i] += (c.lift[i] - c.out[i]) * (1 - Math.exp(-dt * 20)); if (c.vo[i] < 0) c.vo[i] = 0; }
        c.use[i] = Math.max(c.out[i], c.lift[i]);
      }
      if (name !== 'hair') this.even(g, 'use');
      for (const c of g) for (let i = 0; i < c.n; i++) {
        if (c.like) { const j = Math.min(i, c.like.n - 1); c.use[i] = c.like.use[j] + 0.02; c.side[i] = c.like.side[j]; }
        this.pose(c, i, c.use[i], c.side[i], c.turn[i]);
      }
      for (const c of g) if (c.joints.length) { this.lay(c, c.use); c.joints.forEach((j, i) => j.copyFrom(this.P[i])); }
    }
  }
  private firsts = new Map<Post, Chain>();
  private first(h: Post) { let c = this.firsts.get(h); if (!c) { c = this.chains.find((q) => q.host === h)!; this.firsts.set(h, c); } return c; }

  /** The smallest outward lean of each segment that keeps this column off the limbs and the ground. */
  private clear(c: Chain, floor: number) {
    const P = this.P, need = c.need, skirt = c.group === 'cape' ? this.groups.get('skirt') : undefined; need.fill(c.low);   // from the closest it may hang, outwards
    for (let it = 0; it < PASSES; it++) {
      this.lay(c, need); let hit = false; const yq = c.frame[c.n - 1], cx = c.ox, cz = c.oz; T3.set(-cz, 0, cx).applyRotationQuaternionInPlace(yq);   // axis of the outward lean
      for (let k = 0; k < c.n * 2; k++) {
        const i = k >> 1; Vector3.LerpToRef(P[i], P[i + 1], k & 1 ? 1 : 0.5, T0); const rx = T0.x - P[0].x, ry = T0.y - P[0].y, rz = T0.z - P[0].z, arm = Math.hypot(rx, ry, rz); if (arm < 0.05) continue;
        const mx = (T3.y * rz - T3.z * ry) / arm, my = (T3.z * rx - T3.x * rz) / arm, mz = (T3.x * ry - T3.y * rx) / arm; let more = 0;   // the way this point moves when the column leans
        for (let q = 0; q < this.limbs.length; q++) {
          const l = this.limbs[q]; if (l.kind === 'arm' ? !c.feel.arms || arm < 0.14 : l.kind === 'body' && !c.feel.arms) continue;
          const d = this.gapTo(T0, l.a.pos, l.b.pos), r = c.room[q][k] * (l.kind === 'leg' && c.group !== 'skirt' ? 1 - 0.2 * this.along : 1) + (c.group === 'skirt' ? 0.015 : c.wide); if (d >= r) continue;
          const g = d > 1e-5 ? (T1.x * mx + T1.y * my + T1.z * mz) / d : 0; let w = (r - d * Math.sign(g || 1)) / (arm * Math.max(0.45, Math.abs(g))); if (l.kind === 'arm') w = Math.min(w, 0.55 - need[i]); else if (l.kind === 'leg') { if (arm < 0.12) continue; w = Math.min(w, 1.25 * ease(0.1, 0.22, arm) - need[i]); } more = Math.max(more, w);   // the crease under the belt is the trousers' own
        }
        if (skirt) { const w = this.under(skirt, T0); if (w > 0) { const h = Math.hypot(T0.x - skirt[0].host.pos.x, T0.z - skirt[0].host.pos.z) || 1; more = Math.max(more, w / (arm * Math.max(0.5, (mx * (T0.x - skirt[0].host.pos.x) + mz * (T0.z - skirt[0].host.pos.z)) / h))); } }
        if (T0.y < floor) more = Math.max(more, (floor - T0.y) / (arm * Math.max(0.35, my)));
        if (more > 0.004) { hit = true; const to = Math.min(1.35, need[i] + Math.min(more, 0.11)); for (let j = 0; j <= i; j++) need[j] = Math.max(need[j], to - (i - j) * 0.02); }
      }
      if (!hit) break;
    }
  }
  /** A cape lies over the skirt: how much further out p must be to clear the two skirt columns next to it. */
  private under(skirt: Chain[], p: Vector3): number {
    const o = skirt[0].host.pos, x = p.x - o.x, z = p.z - o.z, l = Math.hypot(x, z) || 1; let r = 0, a1 = -2, a2 = -2, r1 = 0, r2 = 0;
    for (const c of skirt) {
      const J = c.joints, n = c.n; if (p.y > J[0].y || p.y < J[n].y - 0.04) continue; let i = 0; while (i < n - 1 && p.y < J[i + 1].y) i++;
      const u = clamp((J[i].y - p.y) / Math.max(1e-4, J[i].y - J[i + 1].y), 0, 1), qx = J[i].x + (J[i + 1].x - J[i].x) * u - o.x, qz = J[i].z + (J[i + 1].z - J[i].z) * u - o.z; r = Math.hypot(qx, qz); const a = (qx * x + qz * z) / (l * (r || 1));
      if (a > a1) { a2 = a1; r2 = r1; a1 = a; r1 = r; } else if (a > a2) { a2 = a; r2 = r; }
    }
    return a1 < 0.6 ? 0 : Math.max(r1, a2 > 0.6 ? r2 : 0) + 0.075 - l;
  }
  /** Raise whatever lags behind its neighbours, so lifted cloth falls away in a slope and never in a crease. */
  private even(g: Chain[], what: 'need' | 'use') {
    const f = g[0].feel, m = g.length;
    for (let pass = 0; pass < 2; pass++) {
      for (let s = 1; s < m * 2 - 1; s++) { const j = s < m ? s : 2 * m - 2 - s, k = s < m ? j - 1 : j + 1, a = g[j][what], b = g[k][what]; for (let i = 0; i < a.length && i < b.length; i++) if (a[i] < b[i] - f.gap) a[i] = b[i] - f.gap; }
      for (const c of g) { const a = c[what]; for (let i = 1; i < c.n; i++) if (a[i] < a[i - 1] - f.bend) a[i] = a[i - 1] - f.bend; for (let i = c.n - 2; i >= 0; i--) if (a[i] < a[i + 1] - f.bend) a[i] = a[i + 1] - f.bend; }
    }
  }
}
