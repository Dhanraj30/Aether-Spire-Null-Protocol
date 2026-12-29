import { Quaternion, Vector3 } from '@babylonjs/core';
import type { Entity } from '../core/types';
import type { Stage } from '../render/stage';
import { black, cells, cloth, clothH, cracks, fill, flat, metal, metalH, mottle, seq, strokes } from './monsters-paint';
import { hinge } from './monsters-parts';
import { Key, Poser } from './monsters-pose';
import { ik2, Look, MonsterView, Rig, Sheet, Spring } from './monsters-rig';
import { atlas, atlasBump, clamp, Clay, Col, hex, mix, mixC, noise, smooth, V } from './sculpt';

/**
 * Floor mobs. Every mob attack arrives as variant 'swipe', so the two attacks of a kind are told apart by windup
 * length: 1.02 s or longer is the second one (leap, stomp, halo).
 */
const CH = ['px', 'py', 'pz', 'pw', 'pp', 'pr', 'hy', 'hz', 'hw', 'hp', 'hr', 'jaw', 'aR', 'Rx', 'Ry', 'Rz', 'aL', 'Lx', 'Ly', 'Lz', 'ext', 'lift', 'heat', 'shake'] as const;
type C = (typeof CH)[number];
type Clips = Record<string, Key<C>[]>;
const ANG = new Set<C>(['pw', 'pp', 'pr', 'hw', 'hp', 'hr']), vec = () => new Vector3();
const FIRE: [Col, Col] = [[0.95, 0.98, 1], [0.2, 0.48, 1]];

abstract class Mob extends MonsterView {
  protected P: Poser<C>; protected g = (c: C) => this.P.get(c); protected name = 'idle'; protected speed = 0; protected gait = 0; protected jolt = new Spring(170, 13);
  private second = false; protected a = vec(); protected b = vec(); protected q = new Quaternion(); protected seg = [0, 1].map(() => ({ base: vec(), tip: vec(), color: '#ffffff' })); private feet: { home: Vector3; w: Vector3; from: Vector3; t: number; pair: number }[] = [];
  constructor(stage: Stage, kind: string, rig: Rig, look: Look, stance: Partial<Record<C, number>>, clips: Clips) { super(stage, kind, rig, look); this.P = new Poser<C>(CH, ANG, [stance], clips); }
  private alias = (e: Entity, key: string) => { if (e.action.name === 'windup') this.second = e.action.dur >= 1.02; return key.endsWith(':swipe') ? key + (this.second ? 'B' : 'A') : key; };
  protected override struck() { this.jolt.v += 2.6; }
  protected begin(e: Entity, dt: number, time: number) {
    this.name = this.P.update(e, dt, this.jumped, this.alias); this.speed = Math.hypot(this.vx, this.vz) / this.size; this.gait += dt * (2 + this.speed * 4.2); this.jolt.step(0, dt); this.heat = this.g('heat') * (0.93 + 0.07 * Math.sin(time * 4));
  }
  protected tremble(time: number, k: number) { return this.g('shake') * 0.014 * noise(time * 34, k * 7, 2); }
  /** Body joint from the pose channels, with breathing, gait bob and hit reaction. */
  protected trunk(j: number, time: number, bob: number, roll: number) {
    const { rig: r, g } = this, w = clamp(this.speed / 2), J = this.jolt.x;
    r.p[j].set(g('px') + this.tremble(time, 1), r.rest[j].y + g('py') + bob * w * Math.abs(Math.sin(this.gait)) + 0.012 * Math.sin(time * 2.4) + this.tremble(time, 2), g('pz') - J * 0.35);
    Quaternion.RotationYawPitchRollToRef(g('pw'), g('pp') - J * 0.7 + 0.05 * w, g('pr') + roll * w * Math.sin(this.gait), r.q[j]);
  }
  protected turn(j: number, yaw: number, pitch: number, roll: number) { Quaternion.RotationYawPitchRollToRef(yaw, pitch, roll, this.rig.lq[j]); this.rig.fk(j); }
  protected plant(homes: Vector3[]) { homes.forEach((h, i) => this.feet.push({ home: h, w: vec(), from: vec(), t: 1, pair: (i ^ (i >> 1)) & 1 })); }
  private busy(pair: number) { for (const q of this.feet) if (q.t < 0.7 && q.pair !== pair) return true; return false; }
  /** World-planted feet that scuttle in diagonal pairs. Writes the root-space foot into out. */
  protected foot(i: number, dt: number, lift: number, h: number, out: Vector3, body: number) {
    const f = this.feet[i], lead = 0.09; this.world(f.home, this.a); this.a.x += this.vx * lead; this.a.z += this.vz * lead;
    if (this.jumped) { f.w.copyFrom(this.a); f.t = 1; }
    if (f.t < 1) { f.t = Math.min(1, f.t + dt / clamp(0.26 - this.speed * 0.045, 0.09, 0.24)); const k = smooth(0, 1, f.t); Vector3.LerpToRef(f.from, this.a, k, f.w); }
    else { const dx = f.w.x - this.a.x, dz = f.w.z - this.a.z; if (dx * dx + dz * dz > (this.speed > 0.4 ? 0.014 : 0.05) * this.size * this.size && !this.busy(f.pair)) { f.t = 0; f.from.copyFrom(f.w); } }
    this.settle(f.w, f.home.y + (f.t < 1 ? h * Math.sin(Math.PI * f.t) : 0)); this.local(f.w, out);
    if (lift > 0) { this.rig.point(body, f.home, this.b); this.b.y -= 0.06; this.b.x *= 0.92; Vector3.LerpToRef(out, this.b, lift, out); if (lift > 0.9) { this.world(this.b, f.w); f.t = 1; } }
    return out;
  }
  blades() { return this.seg; }
}
const v3 = (p: V) => new Vector3(...p);
const flip = (p: V, s: number): V => [p[0] * s, p[1], p[2]];
const eye = (c: Clay, p: V, n: V, rx: number, ry: number, iris: Col, rim: Col, slit: number) => c.onto(p, n, () => {
  const lod = c.lod; c.lod = 1;
  c.loft([[0, 0, -0.03], [0, 0, 0.012]], { rx: [rx * 1.3, rx * 1.16], rf: [ry * 1.35, ry * 1.18], seg: 12, rings: 1, front: [0, 1, 0], cap: 'flat', col: rim });
  c.loft([[0, 0, 0], [0, 0, 0.02], [0, 0, 0.034]], { rx: [rx, rx * 0.86, rx * 0.3], rf: [ry, ry * 0.86, ry * 0.3], seg: 12, rings: 2, front: [0, 1, 0], cap: 'flat', layer: 'glow', noAO: true, col: (_u, v) => mixC(mixC(iris, [0, 0, 0], 0.35), iris, v) });
  c.loft([[0, 0, 0.026], [0, 0, 0.041]], { rx: rx * slit, rf: ry * 0.62, seg: 8, rings: 1, front: [0, 1, 0], cap: 'flat', layer: 'glow', noAO: true, col: [0.05, 0.01, 0.02] });
  c.loft([[rx * 0.34, ry * 0.38, 0.03], [rx * 0.34, ry * 0.38, 0.044]], { rx: rx * 0.16, seg: 6, rings: 1, front: [0, 1, 0], cap: 'flat', layer: 'glow', noAO: true, col: [1.4, 1.4, 1.4] }); c.lod = lod;
});

// ---------- shardling: basalt whelp with a back full of ember crystal ----------
const SF: V[] = [[-0.33, 0.05, 0.4], [0.33, 0.05, 0.4], [-0.36, 0.05, -0.34], [0.36, 0.05, -0.34]], SK: V[] = [[-0.42, 0.42, 0.24], [0.42, 0.42, 0.24], [-0.46, 0.46, -0.32], [0.46, 0.46, -0.32]], SHI: V[] = [[-0.2, 0.52, 0.24], [0.2, 0.52, 0.24], [-0.2, 0.5, -0.28], [0.2, 0.5, -0.28]];
function shardJoints(r: Rig) {
  const body = r.j('body', -1, [0, 0.55, 0]), head = r.j('head', body, [0, 0.62, 0.34]), jaw = r.j('jaw', head, [0, 0.55, 0.42]), ear = [-1, 1].map((k) => r.j('ear', head, [0.16 * k, 0.8, 0.4]));
  const hip = SHI.map((p) => r.j('hip', body, p)), knee = SK.map((p, i) => r.j('knee', hip[i], p)), foot = SF.map((p, i) => r.j('foot', knee[i], p)), t0 = r.j('tail', body, [0, 0.5, -0.5]), t1 = r.j('tail', t0, [0, 0.52, -0.74]), spine = r.j('shards', body, [0, 0.72, -0.1]);
  return { body, head, jaw, ear, hip, knee, foot, t0, t1, spine };
}
type SJ = ReturnType<typeof shardJoints>;
function shardSculpt(c: Clay, j: SJ) {
  c.lod = 0.82;
  const HIDE = hex('#b4705a'), DARK = hex('#7c4650'), BELLY = hex('#f0b884'), CLAW = hex('#3a2028'), tone = (u: number, v: number): Col => { const up = Math.cos(u * Math.PI * 2); return mixC(BELLY, mixC(HIDE, DARK, smooth(0.3, 1, up) * 0.6 + 0.2 * Math.abs(v - 0.5)), smooth(-0.75, -0.25, up)); };
  const amber = (_u: number, v: number): Col => { const k = mixC(hex('#e2500c'), hex('#ffb848'), smooth(0.25, 1, v)); return [k[0], k[1], k[2], mix(0.98, 0.86, v)]; }, front: V = [0, 1, 0];
  c.set({ layer: 'body', cell: 0, bone: j.body });
  c.loft([[0, 0.46, -0.56], [0, 0.53, -0.36], [0, 0.57, -0.08], [0, 0.58, 0.2], [0, 0.62, 0.4]], { rx: [0.11, 0.25, 0.31, 0.26, 0.17], rf: [0.09, 0.19, 0.24, 0.2, 0.15], rb: [0.09, 0.17, 0.22, 0.2, 0.13], seg: 18, rings: 14, front, col: tone, rep: [2, 1], bone: (p) => { const t = smooth(0.24, 0.42, p[2]); return [j.body, 1 - t, j.head, t]; } });
  c.set({ bone: j.head });
  c.loft([[0, 0.62, 0.26], [0, 0.7, 0.42], [0, 0.69, 0.58], [0, 0.62, 0.76], [0, 0.585, 0.9]], { rx: [0.15, 0.25, 0.245, 0.15, 0.085], rf: [0.14, 0.2, 0.17, 0.1, 0.06], rb: [0.08, 0.12, 0.09, 0.05, 0.035], seg: 18, rings: 13, front, col: tone, rep: [2, 1] });
  c.loft([[0, 0.555, 0.4], [0, 0.53, 0.58], [0, 0.54, 0.76], [0, 0.56, 0.86]], { rx: [0.13, 0.18, 0.125, 0.06], rf: 0.03, rb: [0.06, 0.07, 0.05, 0.03], seg: 12, rings: 7, front, col: (u) => (Math.cos(u * 6.283) > 0.1 ? hex('#b8323a') : BELLY), bone: j.jaw });
  c.both((k, s) => {
    eye(c, [0.19, 0.735, 0.6], [0.66, 0.28, 0.76], 0.092, 0.104, [1, 0.66, 0.16], hex('#201018'), 0.24);
    c.shell((u, v) => [0.1 + 0.19 * v, 0.842 + 0.02 * v + u * 0.02, 0.7 - 0.2 * v + u * 0.045], { nu: 2, nv: 4, th: 0.04, trim: 0, bevel: 0.014, cell: 1, col: DARK, edgeCol: hex('#c07048'), out: [0, 1, 0.4] });
    c.horn([[0.15, 0.8, 0.38], [0.24, 0.93, 0.3], [0.31, 1.0, 0.12]], 0.07, { bone: j.ear[k], cell: 1, col: (_u, v) => mixC(DARK, hex('#ffb060'), v * v), rings: 6 });
    for (let i = 0; i < 3; i++) { c.horn([[0.12 - i * 0.033, 0.585, 0.68 + i * 0.07], [0.125 - i * 0.033, 0.55, 0.69 + i * 0.07], [0.12 - i * 0.033, i ? 0.52 : 0.48, 0.69 + i * 0.07]], 0.02, { rings: 3, seg: 5, cell: 1, col: hex('#fff0d8') }); }
    c.onto([0.035, 0.63, 0.895], [0.3, 0.2, 1], () => c.loft([[0, 0, -0.02], [0, 0, 0.004]], { rx: 0.013, seg: 6, rings: 1, cap: 'flat', col: hex('#180a10') }));
    for (const f of [0, 2]) {
      const i = f + k, H = flip(SHI[i], s), K = flip(SK[i], s), F = flip(SF[i], s), fr = f === 0;
      c.loft([[H[0] - 0.06, H[1], H[2]], H, K, [F[0], F[1] + 0.05, F[2]]], { rx: fr ? [0.08, 0.13, 0.095, 0.08] : [0.08, 0.14, 0.09, 0.06], seg: 10, rings: 9, col: (_u, v) => mixC(HIDE, DARK, v), bone: hinge(j.hip[i], j.knee[i], [K[0] * s, K[1], K[2]], [0.2 * s, -1, 0], 0.06) });
      c.crystal([K[0] - 0.02, K[1], K[2]], [K[0] + 0.14, K[1] + 0.13, K[2] - 0.05], 0.045, { layer: 'fin', col: amber, bone: j.knee[i], noAO: true });
      const w = fr ? 0.11 : 0.085; c.loft([[F[0], 0.09, F[2] - 0.07], [F[0], 0.07, F[2] + 0.03], [F[0], 0.05, F[2] + 0.12]], { rx: [w * 0.7, w, w * 0.8], rf: [0.05, 0.065, 0.04], rb: [0.07, 0.06, 0.04], front, seg: 10, rings: 4, bone: j.foot[i], col: DARK });
      for (let q = -1; q <= 1; q++) c.horn([[F[0] + q * w * 0.62, 0.06, F[2] + 0.11], [F[0] + q * w * 0.8, 0.075, F[2] + 0.2], [F[0] + q * w * 0.85, 0.0, F[2] + (fr ? 0.31 : 0.24)]], fr ? 0.036 : 0.025, { rings: 5, seg: 6, cell: 1, bone: j.foot[i], col: (_u, v) => mixC(CLAW, hex('#ffb870'), v * v) });
    }
  });
  c.loft([[0, 0.48, -0.48], [0, 0.5, -0.66], [0, 0.53, -0.82], [0, 0.6, -0.95]], { rx: [0.11, 0.08, 0.055, 0.04], seg: 10, rings: 7, col: HIDE, bone: hinge(j.t0, j.t1, [0, 0.52, -0.74], [0, 0, -1], 0.05) });
  for (const [x, y, z, r] of [[0, 0.95, -1.12, 0.07], [0.13, 0.8, -1.1, 0.05], [-0.13, 0.8, -1.1, 0.05], [0, 0.7, -1.22, 0.05]]) c.crystal([0, 0.6, -0.93], [x, y, z], r, { layer: 'fin', col: amber, bone: j.t1, noAO: true });
  // the shard ridge: one tall blade, neighbours shrinking away from it
  c.set({ layer: 'fin', bone: j.spine });
  for (const [x, z, l, lx, lz, r] of [[0, -0.08, 0.66, 0, -0.32, 0.115], [0.02, 0.14, 0.44, 0.05, -0.12, 0.09], [-0.02, -0.32, 0.5, -0.04, -0.6, 0.09], [0.15, -0.02, 0.5, 0.42, -0.3, 0.085], [-0.15, -0.04, 0.54, -0.44, -0.26, 0.09], [0.16, -0.26, 0.38, 0.6, -0.6, 0.07], [-0.16, -0.27, 0.34, -0.62, -0.6, 0.07], [0.15, 0.17, 0.28, 0.55, 0.05, 0.06], [-0.15, 0.16, 0.3, -0.5, 0.05, 0.06], [0.23, 0.07, 0.24, 1, -0.2, 0.05], [-0.23, 0.05, 0.24, -1, -0.2, 0.05], [0, -0.46, 0.28, 0, -1.1, 0.06]]) { const y = 0.72 - x * x * 2.4 - z * z * 0.5, n = Math.hypot(lx, 1, lz); c.crystal([x - lx / n * 0.08, y - 0.08, z - lz / n * 0.08], [x + lx / n * l, y + l / n, z + lz / n * l], r, { col: amber, noAO: true, twist: x * 2 }); }
  c.occlude(0.05, 0.5, [0.7, 0.45, 0.5]);
}
const SHARD_LOOK: Look = { glow: '#ffffff', fin: { alpha: 0.94, emissive: '#6a1e02', rough: 0.12 }, surf: (s) => ({ body: { rough: 0.6, metal: 0, rim: 0.7,
  map: atlas(s, 'shA', 512, [seq(cells(7, 3, ['#d8ccc8', '#c4b6b4', '#e8dcd4', '#b8aaaa'], '#5a4040', 0.014, 0.35), mottle(30, '60,30,30', '255,240,220', 0.2)), seq(fill('#d0c8c4'), strokes(80, '60,40,40', '255,250,240', 0.3, [0.2, 0.7], 0.01, [1.4, 1.75]))]),
  heat: atlas(s, 'shH', 512, [seq(black, cracks(7, 'rgba(255,70,0,.28)', '#ff9a30', 0.007)), black]), bump: atlasBump(s, 'shB', 512, [cells(7, 3, ['#909090', '#808080', '#a0a0a0'], '#303030', 0.03, 0.3), flat], 0.8) } }) };
const SHARD_CLIPS: Clips = {
  'windup:swipeA': [{ t: 0.4, e: 'out', p: { pw: 26, pp: -26, pr: -8, py: 0.1, pz: -0.12, aR: 1, Rx: 0.62, Ry: 0.98, Rz: 0.1, hw: -24, hp: 16, jaw: 0.5, heat: 1.1 } }, { t: 1, p: { pw: 36, pp: -32, Rx: 0.66, Ry: 1.12, Rz: -0.02, shake: 0.7, jaw: 0.8, heat: 1.6 } }, { s: 0, e: 'in', p: { pw: -18, pp: 6, pr: 6, py: -0.02, pz: 0.24, Rx: 0.05, Ry: 0.34, Rz: 0.98, hw: 10, hp: 0, shake: 0, jaw: 1 } }, { s: 0.11, p: {} }],
  'attack:swipeA': [{ t: 0.5, e: 'out', p: { pw: -34, pp: 8, pz: 0.26, aR: 1, Rx: -0.35, Ry: 0.16, Rz: 0.8, hw: 18, jaw: 0.6, heat: 1.4 } }, { t: 1, p: { aR: 0.6 } }],
  'windup:swipeB': [{ t: 0.3, e: 'out', p: { py: -0.2, pz: -0.16, pp: 6, hp: -12, jaw: 0.15, heat: 1.2 } }, { t: 0.45, p: { pr: 9 } }, { t: 0.6, p: { pr: -9 } }, { t: 0.75, p: { pr: 9 } }, { t: 1, p: { pr: 0, py: -0.24, pz: -0.24, shake: 0.9, heat: 1.7 } }, { s: 0.15, e: 'out', p: { py: 0.75, pz: 0, pp: -28, hp: 14, lift: 1, jaw: 1, shake: 0, aR: 1, Rx: 0.36, Ry: 1.5, Rz: 0.6, aL: 1, Lx: -0.36, Ly: 1.5, Lz: 0.6 } }, { s: 0, e: 'in', p: { py: -0.16, pp: 14, hp: -8, lift: 0, Ry: 0.06, Rz: 0.62, Ly: 0.06, Lz: 0.62 } }, { s: 0.32, p: {} }],
  'attack:swipeB': [{ t: 0.2, e: 'out', p: { py: -0.2, pp: 14, hp: -10, aR: 1, Rx: 0.4, Ry: 0.06, Rz: 0.6, aL: 1, Lx: -0.4, Ly: 0.06, Lz: 0.6, jaw: 0.9, shake: 1.5, heat: 1.7 } }, { t: 1, p: { py: -0.06, pp: 4, aR: 0, aL: 0, shake: 0, jaw: 0.3 } }],
  stagger: [{ t: 0.12, e: 'out', p: { pp: -24, pz: -0.18, py: 0.06, hp: -20, hr: 16, jaw: 0.9, heat: 0.5 } }, { t: 0.35, e: 'out', p: { pp: 12, py: -0.24, pr: 12, hp: 16, hr: -14, jaw: 0.4 } }, { t: 0.55, p: { hr: 14, hw: 14 } }, { t: 0.75, p: { hr: -10, hw: -12 } }, { t: 1, p: 'stance' }],
  hurt: [{ t: 0.3, e: 'out', p: { pp: -14, pz: -0.1, hp: -14, hr: 10, jaw: 0.8 } }, { t: 1, p: 'stance' }],
  death: [{ t: 0.25, e: 'out', p: { pp: -26, py: 0.16, hp: -24, jaw: 1, heat: 2 } }, { t: 0.65, e: 'in', p: { pp: 6, py: -0.3, pr: 26, hp: 24, hr: 18, jaw: 0.3, heat: 0.4 } }, { t: 1, p: { heat: 0.05, py: -0.32 } }],
};
class Shardling extends Mob {
  height = 1.35; private j: SJ; private t = vec(); private pole = [0, 1, 2, 3].map((i) => new Vector3(i & 1 ? 1 : -1, 0.9, 0));
  constructor(stage: Stage) { const r = new Rig(), j = shardJoints(r); super(stage, 'shardling', r, SHARD_LOOK, { heat: 0.75, jaw: 0.12, Rx: 0.33, Ry: 0.05, Rz: 0.4, Lx: -0.33, Ly: 0.05, Lz: 0.4 }, SHARD_CLIPS); this.j = j; this.plant(SF.map(v3)); this.seg.forEach((s) => (s.color = '#ffb04a')); this.assemble((c) => shardSculpt(c, j)); }
  protected pose(e: Entity, dt: number, time: number) {
    this.begin(e, dt, time); const { rig: r, j, g } = this, calm = this.name === 'idle' ? 1 : 0;
    this.trunk(j.body, time, 0.05, 0.07); const look = calm * 0.35 * clamp(noise(time * 0.5, 0, 0) * 2.5, -1, 1);
    this.turn(j.head, g('hw') + look, g('hp') + 0.04 * Math.sin(time * 2.4 - 0.8) - this.jolt.x * 0.8, g('hr') + look * 0.5); this.turn(j.jaw, 0, g('jaw') * 0.6, 0);
    for (let k = 0; k < 2; k++) this.turn(j.ear[k], 0, -0.3 * g('jaw') + 0.12 * noise(time * 1.6, k * 5, 0) + this.jolt.x, 0);
    const wag = Math.sin(time * 3.2) * 0.2 + Math.sin(this.gait) * 0.25 * clamp(this.speed); this.turn(j.t0, wag - g('pw') * 0.6, 0.15 - g('pp') * 0.5, 0); this.turn(j.t1, wag * 1.2, 0.12 * Math.sin(time * 2.1), 0);
    r.follow(j.spine); r.s[j.spine] = 0.97 + 0.06 * clamp(this.heat - 0.7);
    for (let i = 0; i < 4; i++) {
      this.foot(i, dt, g('lift'), 0.13, this.t, j.body); const arm = i === 1 ? g('aR') : i === 0 ? g('aL') : 0; if (arm > 0) { i ? this.a.set(g('Rx'), g('Ry'), g('Rz')) : this.a.set(g('Lx'), g('Ly'), g('Lz')); Vector3.LerpToRef(this.t, this.a, arm, this.t); }
      r.follow(j.hip[i]); ik2(r, j.hip[i], j.knee[i], j.foot[i], this.t, this.pole[i], this.pole[i]);
      if (i < 2) { const p = clamp((this.t.y - 0.25) * 1.6) * arm; Quaternion.RotationYawPitchRollToRef(0, -p * 1.1, 0, r.q[j.foot[i]]); const s = this.seg[i]; this.world(this.a.set(0, 0, 0.08).rotateByQuaternionToRef(r.q[j.foot[i]], this.a).addInPlace(r.p[j.foot[i]]), s.base); this.world(this.a.set(0, 0, 0.4).rotateByQuaternionToRef(r.q[j.foot[i]], this.a).addInPlace(r.p[j.foot[i]]), s.tip); }
    }
  }
}

// ---------- bogcrawler: toad-faced crab under a mossy shell ----------
const BH: V[] = [[-0.44, 0.42, 0.02], [0.44, 0.42, 0.02], [-0.4, 0.42, -0.3], [0.4, 0.42, -0.3]], BK: V[] = [[-0.76, 0.66, 0.06], [0.76, 0.66, 0.06], [-0.7, 0.64, -0.46], [0.7, 0.64, -0.46]], BF: V[] = [[-0.9, 0.02, 0.1], [0.9, 0.02, 0.1], [-0.8, 0.02, -0.62], [0.8, 0.02, -0.62]];
const BA: [V, V, V] = [[0.42, 0.44, 0.34], [0.74, 0.5, 0.42], [0.62, 0.34, 0.76]], TN = 7, TL = 6.6;
function bogJoints(r: Rig) {
  const body = r.j('body', -1, [0, 0.5, 0]), jaw = r.j('jaw', body, [0, 0.42, 0.18]), sac = r.j('sac', jaw, [0, 0.3, 0.4]), eye = [-1, 1].map((k) => r.j('eye', body, [0.27 * k, 0.78, 0.36])), hip = BH.map((p) => r.j('hip', body, p)), knee = BK.map((p, i) => r.j('knee', hip[i], p)), foot = BF.map((p, i) => r.j('foot', knee[i], p));
  const sh = [-1, 1].map((k) => r.j('sh', body, flip(BA[0], k))), el = [-1, 1].map((k, i) => r.j('el', sh[i], flip(BA[1], k))), wr = [-1, 1].map((k, i) => r.j('wr', el[i], flip(BA[2], k))), pin = [-1, 1].map((k, i) => r.j('pin', wr[i], [0.55 * k, 0.34, 0.84])), tongue = Array.from({ length: TN }, (_, i) => r.j('tongue', -1, [0, 0.46, 0.4 + i / (TN - 1) * TL]));
  return { body, jaw, sac, eye, hip, knee, foot, sh, el, wr, pin, tongue };
}
type BJ = ReturnType<typeof bogJoints>;
function bogSculpt(c: Clay, j: BJ) {
  c.lod = 0.74;
  const SKIN = hex('#6f8a4e'), DEEP = hex('#3f5a44'), BELLY = hex('#d8cf96'), SHELL = hex('#6a6448'), CHI = hex('#a8683e'), PALE = hex('#f0dcb0'), GLOW: Col = [0.72, 1, 0.3], front: V = [0, 1, 0];
  const tone = (u: number): Col => mixC(BELLY, mixC(SKIN, DEEP, smooth(0.4, 1, Math.cos(u * 6.283)) * 0.6), smooth(-0.5, 0, Math.cos(u * 6.283)));
  c.set({ layer: 'body', cell: 0, bone: j.body });
  c.loft([[0, 0.46, -0.52], [0, 0.5, -0.26], [0, 0.52, 0.06], [0, 0.52, 0.34], [0, 0.49, 0.56]], { rx: [0.24, 0.46, 0.52, 0.45, 0.28], rf: [0.14, 0.24, 0.27, 0.22, 0.09], rb: [0.14, 0.24, 0.2, 0.07, 0.03], seg: 20, rings: 13, front, col: tone, rep: [3, 2] });
  c.loft([[0, 0.38, 0.0], [0, 0.4, 0.3], [0, 0.44, 0.5], [0, 0.465, 0.59]], { rx: [0.4, 0.46, 0.37, 0.22], rf: [0.05, 0.045, 0.035, 0.02], rb: [0.12, 0.16, 0.12, 0.05], seg: 18, rings: 8, front, col: (u) => (Math.cos(u * 6.283) > 0.25 ? hex('#b0445a') : tone(u)), bone: j.jaw, rep: [3, 1] });
  c.loft([[0, 0.34, 0.22], [0, 0.28, 0.4], [0, 0.32, 0.54]], { rx: [0.16, 0.26, 0.12], seg: 14, rings: 6, front, col: hex('#e8dc90'), bone: j.sac });
  // mossy shell with growth rings, a skirt of lobes, and little lantern caps growing on it
  const dome = (u: number, v: number): V => { const a = u * 2.95 + Math.PI, r = 0.02 + v * 0.98; return [Math.sin(a) * r * 0.56, 0.96 - 0.44 * r * r + 0.02 * Math.sin(u * 22) * v, -0.1 + Math.cos(a) * r * 0.5]; };
  c.shell(dome, { nu: 22, nv: 5, th: 0.05, trim: 0.03, trimH: 0.014, bevel: 0.02, cell: 1, col: (_u, v) => mixC(SHELL, hex('#8a7a50'), v), trimCol: hex('#a08c5c'), out: [0, 1, 0] });
  c.pelt((u, v) => dome(u, v * 0.8), { nu: 9, nv: 4, l: 0.19, r: 0.068, seg: 3, cell: 2, seed: 9, lift: 0.5, out: () => [0, 1, 0], comb: (u) => [Math.sin(u * 2.5 + Math.PI), -0.4, Math.cos(u * 2.5 + Math.PI)], col: (v, k) => mixC(hex('#355a2c'), k > 0.5 ? hex('#9ccf52') : hex('#6fae48'), v), skip: (u, v) => noise(u * 3, v * 4, 5) > 0.25 });
  for (const [x, z, h, r] of [[0.12, -0.12, 0.3, 0.1], [-0.02, -0.26, 0.2, 0.075], [0.26, -0.26, 0.17, 0.065]]) { const y = 0.93 - (x * x + z * z) * 1.1; c.loft([[x, y - 0.04, z], [x + 0.02, y + h * 0.6, z], [x, y + h, z]], { rx: [0.03, 0.02, 0.02], seg: 7, rings: 4, col: PALE, cell: 3 }); c.loft([[x, y + h - 0.02, z], [x, y + h + r * 0.35, z], [x, y + h + r * 0.75, z]], { rx: [r, r * 0.85, r * 0.3], seg: 11, rings: 4, layer: 'glow', noAO: true, col: (_u, v) => mixC([0.25, 0.75, 0.55], [0.75, 1, 0.7], v) }); }
  const pus = (p: V, n: V, r: number, b = j.body) => c.onto(p, n, () => { c.loft([[0, 0, -r * 0.5], [0, 0, r * 0.25]], { rx: [r * 1.5, r * 1.1], seg: 8, rings: 1, front, cap: 'flat', col: DEEP, bone: b }); c.loft([[0, 0, 0], [0, 0, r * 0.6], [0, 0, r * 0.95]], { rx: [r, r * 0.8, r * 0.25], seg: 8, rings: 2, front, cap: 'flat', layer: 'glow', noAO: true, bone: b, col: (_u, v) => mixC(mixC(GLOW, [0.2, 0.35, 0.05], 0.4), GLOW, v) }); });
  c.both((k, s) => {
    pus([0.45, 0.6, 0.26], [0.8, 0.5, 0.4], 0.055); pus([0.5, 0.47, 0.13], [1, 0, 0.1], 0.04); pus([0.37, 0.66, 0.37], [0.5, 0.7, 0.6], 0.034); pus([0.3, 0.45, -0.52], [0.5, 0.2, -1], 0.06);
    c.set({ bone: j.eye[k] }); c.loft([[0.24, 0.64, 0.3], [0.27, 0.78, 0.36], [0.27, 0.87, 0.38]], { rx: [0.11, 0.135, 0.08], seg: 12, rings: 6, col: SKIN, cell: 0 }); eye(c, [0.295, 0.79, 0.475], [0.28, 0.12, 1], 0.082, 0.085, [1, 0.78, 0.18], hex('#22301c'), 0.62);
    c.shell((u, v) => { const a = u * 1.5 + 0.25, b = v * 0.9; return [0.27 + Math.sin(a) * 0.15 * Math.cos(b * 0.9), 0.835 + 0.1 * Math.sin(b * 1.5), 0.36 + Math.cos(a) * 0.155 * Math.cos(b * 0.9)]; }, { nu: 6, nv: 2, th: 0.025, trim: 0, bevel: 0.01, col: DEEP, out: [0, 0.3, 1] });
    for (const f of [0, 2]) { const i = f + k, H = flip(BH[i], s), K = flip(BK[i], s), F = flip(BF[i], s);
      c.loft([[H[0] - 0.08, H[1], H[2]], H, K], { rx: [0.07, 0.085, 0.06], seg: 9, rings: 5, col: CHI, cell: 3, bone: j.hip[i] }); c.loft([K, [(K[0] + F[0]) / 2 + 0.06, 0.36, (K[2] + F[2]) / 2], F], { rx: [0.065, 0.055, 0.008], seg: 8, rings: 7, col: (_u, v) => mixC(CHI, PALE, smooth(0.6, 1, v)), cell: 3, bone: j.knee[i] }); c.horn([[K[0], K[1] + 0.02, K[2]], [K[0] + 0.06, K[1] + 0.13, K[2]]], 0.035, { rings: 3, seg: 6, cell: 3, col: PALE, bone: j.knee[i] }); }
    const [A, B, W] = BA; c.loft([[A[0] - 0.08, A[1], A[2] - 0.04], A, B], { rx: [0.08, 0.09, 0.075], seg: 9, rings: 5, col: CHI, cell: 3, bone: j.sh[k] }); c.loft([B, [0.74, 0.42, 0.6], W], { rx: [0.08, 0.1, 0.07], seg: 9, rings: 5, col: CHI, cell: 3, bone: j.el[k] });
    // pincer: heavy upper jaw, moving thumb
    c.loft([[0.62, 0.35, 0.74], [0.65, 0.37, 0.9], [0.63, 0.38, 1.08], [0.5, 0.38, 1.3]], { rx: [0.07, 0.15, 0.12, 0.012], rf: [0.07, 0.13, 0.09, 0.012], seg: 11, rings: 9, front, cell: 3, bone: j.wr[k], col: (_u, v) => mixC(CHI, PALE, smooth(0.55, 1, v)) }); c.loft([[0.55, 0.34, 0.84], [0.43, 0.34, 0.98], [0.42, 0.35, 1.22]], { rx: [0.06, 0.065, 0.01], seg: 9, rings: 6, front, cell: 3, bone: j.pin[k], col: (_u, v) => mixC(CHI, PALE, smooth(0.4, 1, v)) });
    for (let i = 0; i < 1; i++) c.horn([[0.7, 0.45, 0.93 + i * 0.12], [0.74, 0.56, 0.86 + i * 0.12]], 0.035, { rings: 3, seg: 6, cell: 3, bone: j.wr[k], col: PALE }); pus([0.74, 0.4, 0.93], [1, 0.4, 0.1], 0.03, j.wr[k]);
  });
  const tb: Bind2 = (p) => { const t = clamp((p[2] - 0.4) / TL) * (TN - 1), i = Math.min(TN - 2, Math.floor(t)); return [j.tongue[i], 1 - t + i, j.tongue[i + 1], t - i]; };
  c.loft([[0, 0.46, 0.4], [0, 0.46, 3], [0, 0.46, 6.5], [0, 0.46, 6.85], [0, 0.46, 7.05]], { rx: [0.13, 0.085, 0.07, 0.2, 0.1], rf: [0.07, 0.06, 0.05, 0.13, 0.07], seg: 7, rings: 16, front, cell: 2, noAO: true, col: (_u, v) => mixC(hex('#c04468'), hex('#ff8aa0'), v), bone: tb });
  c.occlude(0.055, 0.5, [0.5, 0.62, 0.5]);
}
type Bind2 = (p: V) => number[];
const BOG_LOOK: Look = { glow: '#ffffff', surf: (s) => ({ body: { rough: 0.38, metal: 0, rim: 0.6,
  map: atlas(s, 'bgA', 512, [seq(fill('#d4d4cc'), mottle(60, '50,70,40', '255,255,220', 0.35), cells(9, 8, ['rgba(255,255,255,.1)', 'rgba(60,80,40,.18)'], 'rgba(60,70,40,.35)', 0.014, 0.1)), seq(cells(4, 6, ['#d0ccc0', '#bcb8ac', '#dcd8cc'], '#585440', 0.02, 0.4), strokes(60, '60,50,30', '255,250,220', 0.25, [0.1, 0.4], 0.008, [-0.2, 0.2])), seq(fill('#d8d4d0'), strokes(90, '60,60,40', '255,255,240', 0.25, [0.2, 0.6], 0.01, [1.4, 1.75])), seq(fill('#d8d0c8'), mottle(50, '90,40,20', '255,240,210', 0.3), strokes(30, '70,30,20', '255,240,220', 0.3, [0.05, 0.2], 0.006, [-0.3, 0.3]))]),
  bump: atlasBump(s, 'bgB', 512, [seq(flat, mottle(120, '0,0,0', '255,255,255', 0.3)), cells(4, 6, ['#909090', '#808080', '#a0a0a0'], '#303030', 0.03, 0.3), flat, seq(flat, mottle(60, '0,0,0', '255,255,255', 0.25))], 0.8) } }) };
const BOG_REST = { Rx: 0.56, Ry: 0.36, Rz: 0.76, Lx: -0.56, Ly: 0.36, Lz: 0.76, aR: 0.25, aL: 0.25 };
const BOG_CLIPS: Clips = {
  // rocks back with a swelling throat, then the tongue
  'windup:swipeA': [{ t: 0.4, e: 'out', p: { pp: -14, pz: -0.18, py: 0.02, hz: 0.9, jaw: 0.12, Rx: 0.86, Ry: 0.4, Rz: 0.55, Lx: -0.86, Ly: 0.4, Lz: 0.55, aR: 0.5, aL: 0.5, heat: 1.1 } }, { t: 1, p: { pp: -20, pz: -0.28, hz: 1.5, jaw: 0.2, shake: 0.9, heat: 1.7 } }, { s: 0, e: 'in', p: { pp: 5, pz: 0.16, hz: 0, jaw: 1, ext: 1, shake: 0 } }, { s: 0.09, p: {} }],
  'attack:swipeA': [{ t: 0.3, p: { pp: 5, pz: 0.16, jaw: 1, ext: 1, aR: 0.5, aL: 0.5, Rx: 0.86, Rz: 0.55, Lx: -0.86, Lz: 0.55, heat: 1.6 } }, { t: 0.95, e: 'in', p: { ext: 0, jaw: 0.6, pz: 0 } }, { t: 1, p: { jaw: 0.2 } }],
  // both pincers go up, the whole crab hops and lands flat
  'windup:swipeB': [{ t: 0.4, e: 'out', p: { pp: -12, py: 0.12, Rx: 0.76, Ry: 1.2, Rz: 0.46, Lx: -0.76, Ly: 1.2, Lz: 0.46, aR: 1, aL: 1, jaw: 0.5, heat: 1.2 } }, { t: 1, p: { pp: -8, py: -0.16, Ry: 1.24, Ly: 1.24, shake: 0.9, heat: 1.7, hz: 0.6 } }, { s: 0.13, e: 'out', p: { py: 0.62, lift: 1, pp: -10, shake: 0, jaw: 0.9, Ry: 1.75, Ly: 1.75 } }, { s: 0, e: 'in', p: { py: -0.26, lift: 0, pp: 4, hz: 0, Ry: 0.12, Rz: 0.8, Ly: 0.12, Lz: 0.8 } }, { s: 0.27, p: {} }],
  'attack:swipeB': [{ t: 0.2, e: 'out', p: { py: -0.28, pp: 4, aR: 1, aL: 1, Rx: 0.78, Ry: 0.1, Rz: 0.8, Lx: -0.78, Ly: 0.1, Lz: 0.8, jaw: 0.8, shake: 1.6, heat: 1.8 } }, { t: 1, p: { py: -0.08, shake: 0, jaw: 0.2 } }],
  stagger: [{ t: 0.14, e: 'out', p: { pp: -26, pz: -0.2, py: 0.08, jaw: 0.9, Rx: 0.95, Ry: 0.9, Lx: -0.95, Ly: 0.8, aR: 1, aL: 1, heat: 0.5, hp: 1 } }, { t: 0.4, e: 'out', p: { pp: 6, py: -0.26, pr: 8, jaw: 0.5, Ry: 0.15, Ly: 0.15, Rz: 0.7, Lz: 0.7 } }, { t: 0.75, p: { pr: -7 } }, { t: 1, p: 'stance' }],
  hurt: [{ t: 0.3, e: 'out', p: { pp: -10, pz: -0.1, py: -0.06, jaw: 0.6 } }, { t: 1, p: 'stance' }],
  death: [{ t: 0.3, e: 'out', p: { pp: -24, py: 0.2, jaw: 1, Rx: 0.8, Ry: 1.2, Lx: -0.8, Ly: 1.2, aR: 1, aL: 1, heat: 2 } }, { t: 0.7, e: 'in', p: { pp: 8, py: -0.3, pr: 10, jaw: 0.6, Ry: 0.08, Ly: 0.08, Rx: 0.9, Lx: -0.9, Rz: 0.6, Lz: 0.6 } }, { t: 1, p: { heat: 0.05, py: -0.32 } }],
};
class Bogcrawler extends Mob {
  height = 1.3; private j: BJ; private t = vec(); private pole = [0, 1, 2, 3].map((i) => new Vector3(i & 1 ? 0.7 : -0.7, 1, 0)); private armPole = [-1, 1].map((s) => new Vector3(s, 0.35, -0.2));
  constructor(stage: Stage) { const r = new Rig(), j = bogJoints(r); super(stage, 'bogcrawler', r, BOG_LOOK, { heat: 0.8, jaw: 0.08, ...BOG_REST }, BOG_CLIPS); this.j = j; this.plant(BF.map(v3)); this.seg.forEach((s) => (s.color = '#b6ff5a')); this.assemble((c) => bogSculpt(c, j)); }
  protected pose(e: Entity, dt: number, time: number) {
    this.begin(e, dt, time); const { rig: r, j, g } = this; this.trunk(j.body, time, 0.035, 0.06); this.turn(j.jaw, 0, g('jaw') * 0.5, 0);
    r.follow(j.sac); r.s[j.sac] = 0.92 + 0.1 * Math.max(0, Math.sin(time * 2.4)) + 0.5 * g('hz');
    for (let k = 0; k < 2; k++) {
      const s = k ? 1 : -1, dart = 0.25 * clamp(noise(Math.floor(time * 0.8) * 3.7, k, 0) * 3, -1, 1); this.turn(j.eye[k], dart, 0.1 * noise(time, k, 2) + 0.4 * this.jolt.x, 0); r.follow(j.sh[k]);
      k ? this.a.set(g('Rx'), g('Ry'), g('Rz')) : this.a.set(g('Lx'), g('Ly'), g('Lz')); this.a.y += 0.03 * Math.sin(time * 2 + k * 2) + 0.05 * clamp(this.speed) * Math.sin(this.gait + k * 3.1); this.t.copyFrom(this.a); ik2(r, j.sh[k], j.el[k], j.wr[k], this.t, this.armPole[k], this.armPole[k]);
      const up = clamp(this.t.y - 0.4, 0, 0.9); Quaternion.RotationYawPitchRollToRef(-s * 0.1, -up * 1.3, 0, r.q[j.wr[k]]); this.turn(j.pin[k], -s * g('aR') * 0.55 * (0.75 + 0.25 * Math.sin(time * 3 + k)) * 1, 0, 0);
      if (g('ext') < 0.03) { this.world(r.p[j.wr[k]], this.seg[k].base); this.world(this.a.set(-0.1 * s, 0.03, 0.55).rotateByQuaternionToRef(r.q[j.wr[k]], this.a).addInPlace(r.p[j.wr[k]]), this.seg[k].tip); }
    }
    for (let i = 0; i < 4; i++) { this.foot(i, dt, g('lift'), 0.14, this.t, j.body); r.follow(j.hip[i]); ik2(r, j.hip[i], j.knee[i], j.foot[i], this.t, this.pole[i], this.pole[i]); }
    // tongue: flat and straight along the telegraph, a little slack as it comes home
    const ext = g('ext'), out = ext > 0.03; this.a.set(0, 0.46, 0.4); r.point(j.body, this.a, this.b); for (let i = 0; i < TN; i++) { const f = i / (TN - 1), q = j.tongue[i]; r.p[q].set(this.b.x * (1 - f), mix(this.b.y, 0.42, f) + Math.sin(f * 9 - time * 30) * 0.12 * f * (1 - ext), this.b.z + f * TL * ext); r.s[q] = out ? 0.6 + 0.4 * ext : 0; }
    if (out) for (const s of this.seg) { this.world(r.p[j.tongue[TN - 3]], s.base); this.world(r.p[j.tongue[TN - 1]], s.tip); }
  }
}

// ---------- gravewisp: a lantern that wears its own shroud ----------
const WH: V = [0, 1.22, 0.06], WA: [V, V, V] = [[0.2, 1.06, 0], [0.42, 0.9, 0.04], [0.5, 0.7, 0.24]], ORBS = 5;
function wispJoints(r: Rig) {
  const body = r.j('body', -1, [0, 1.02, 0]), head = r.j('head', body, WH), fire = r.j('fire', head, [WH[0], WH[1] + 0.1, WH[2]]), sh = [-1, 1].map((k) => r.j('sh', body, flip(WA[0], k))), el = [-1, 1].map((k, i) => r.j('el', sh[i], flip(WA[1], k))), wr = [-1, 1].map((k, i) => r.j('wr', el[i], flip(WA[2], k)));
  const orb = Array.from({ length: ORBS }, (_, i) => r.j('orb', -1, [4 + i, 0.6, 0])), robe = new Sheet(r, 1, 6, body, (_i, k) => [0, 1.0 - k * 0.17, -0.02 - k * k * 0.008], [], 'robe'); robe.gravity = 5; robe.stiff = 5; robe.drag = 2.4; robe.wind = 1.6; robe.floor = 0.1;
  const cuff = [-1, 1].map((k, i) => { const q = new Sheet(r, 1, 3, wr[i], (_c, n) => [0.48 * k, 0.72 - n * 0.14, 0.17 - n * 0.02], [], 'cuff'); q.gravity = 6; q.wind = 1.5; return q; });
  return { body, head, fire, sh, el, wr, orb, robe, cuff };
}
type WJ = ReturnType<typeof wispJoints>;
function wispSculpt(c: Clay, j: WJ) {
  c.lod = 0.8;
  const CLOTH = hex('#98a4d0'), DARK = hex('#4a4a80'), IRON = hex('#8a90b0'), BONE = hex('#d8d4c8'), [hx, hy, hz] = WH;
  const robe = (p: V): number[] => { const v = (1.0 - p[1]) / 0.85; if (v <= 0) return [j.body, 1]; return j.robe.bind(0.5, v); }, hem = (_u: number, v: number): Col => mixC(CLOTH, DARK, smooth(0.35, 1, v));
  c.set({ layer: 'body', cell: 0, bone: j.body });
  c.loft([[0, 1.14, 0.0], [0, 1.04, 0], [0, 0.82, -0.01], [0, 0.56, -0.06], [0, 0.36, -0.12]], { rx: [0.13, 0.23, 0.2, 0.25, 0.2], rf: [0.1, 0.15, 0.15, 0.2, 0.15], seg: 18, rings: 11, cap: 'round', col: (_u, v) => mixC(CLOTH, DARK, smooth(0.2, 0.9, v)), bone: robe, rep: [2, 1], disp: (u, v) => 0.018 * v * Math.sin(u * 6.283 * 7) });
  // torn strips over the skirt, each its own length
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + 0.2, L = [0.78, 0.6, 0.86, 0.66, 0.9, 0.7, 0.82, 0.58, 0.74][i]; c.shell((u, v) => { const t = a + u * 0.36 * (1 - 0.72 * v ** 1.6), y = 0.98 - v * L, k = 1 - y, R = 0.2 + 0.14 * smooth(0, 0.7, k) + 0.05 * v * v; return [Math.sin(t) * R * 1.12, y, Math.cos(t) * R * 0.86 - 0.02 - 0.16 * k * k]; }, { nu: 2, nv: 6, th: 0.014, trim: 0, bevel: 0.004, col: hem, edgeCol: hex('#8890b4'), backCol: DARK, upright: true, out: [Math.sin(a), 0, Math.cos(a)], bone: robe }); }
  // tattered cowl: rises behind the lantern, falls to a point on the chest
  c.shell((u, v) => { const a = Math.PI + u * 2.55, f = Math.abs(u), top = 1.4 + 0.12 * (1 - f * f), y = mix(top - 0.3 * f, 0.98 - 0.14 * f * f - 0.03 * Math.sin(u * 17), v), R = 0.19 + 0.1 * v * v - 0.02 * (1 - v); return [Math.sin(a) * R * 1.15, y, hz - 0.04 + Math.cos(a) * R]; }, { nu: 16, nv: 6, th: 0.025, trim: 0.018, trimH: 0.008, bevel: 0.006, col: CLOTH, trimCol: hex('#a8b0d8'), backCol: DARK, upright: true, out: [0, 0, -1], bone: (p) => { const t = smooth(1.02, 1.24, p[1]) * 0.8; return [j.body, 1 - t, j.head, t]; } });
  // the lantern itself: footed base, bars, pagoda roof, ring
  c.set({ bone: j.head, cell: 1 }); const ring = (y: number, r: number, h: number, col = IRON) => c.loft([[hx, hy + y, hz], [hx, hy + y + h, hz]], { rx: r, facets: 6, rings: 1, cap: 'flat', col });
  ring(-0.09, 0.075, 0.03); ring(-0.06, 0.135, 0.035, hex('#8088a4')); ring(-0.025, 0.115, 0.02);
  for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * 6.283, x = Math.sin(a), z = Math.cos(a); if (z > 0.4) continue; c.loft([[hx + x * 0.112, hy - 0.01, hz + z * 0.112], [hx + x * 0.14, hy + 0.11, hz + z * 0.14], [hx + x * 0.118, hy + 0.24, hz + z * 0.118]], { rx: 0.0095, seg: 5, rings: 4, cap: 'none', col: IRON }); }
  c.loft([[hx, hy + 0.225, hz], [hx, hy + 0.25, hz], [hx, hy + 0.3, hz], [hx, hy + 0.36, hz], [hx, hy + 0.42, hz]], { rx: [0.19, 0.165, 0.09, 0.055, 0.02], facets: 6, rings: 5, cap: 'flat', col: (_u, v) => mixC(hex('#8088a4'), IRON, v) });
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, x = Math.sin(a), z = Math.cos(a); c.horn([[hx + x * 0.15, hy + 0.235, hz + z * 0.15], [hx + x * 0.215, hy + 0.23, hz + z * 0.215], [hx + x * 0.245, hy + 0.285, hz + z * 0.245]], 0.018, { rings: 3, seg: 5, col: hex('#a8b0cc') }); }
  { const pts: V[] = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * 6.283; pts.push([hx + Math.sin(a) * 0.05, hy + 0.465 + Math.cos(a) * 0.05, hz]); } c.loft(pts, { rx: 0.011, seg: 5, rings: 11, cap: 'none', col: IRON }); }
  // face in the fire
  const F = j.fire; c.loft([[hx, hy, hz], [hx, hy + 0.07, hz], [hx, hy + 0.15, hz], [hx, hy + 0.21, hz]], { rx: [0.05, 0.082, 0.055, 0.008], seg: 10, rings: 6, layer: 'glow', noAO: true, bone: F, col: (_u, v) => mixC([0.3, 0.55, 1], [0.85, 0.95, 1], v) });
  c.both(() => c.onto([hx + 0.036, hy + 0.095, hz + 0.074], [0.28, 0, 1], () => c.loft([[0, 0, 0], [0, 0, 0.014]], { rx: 0.018, rf: 0.034, seg: 13, rings: 1, front: [0.35, 1, 0], cap: 'flat', layer: 'glow', noAO: true, bone: F, col: [0.02, 0.03, 0.14] })));
  c.flame([hx, hy - 0.02, hz], [hx, hy + 0.3, hz], 0.1, ...FIRE, { bone: F }); c.flame([hx, hy + 0.2, hz - 0.05], [hx, hy + 0.62, hz - 0.12], 0.07, ...FIRE, { bone: F });
  c.both((k, s) => {
    const [A, B, W] = WA, bend = hinge(j.sh[k], j.el[k], [B[0] * s, B[1], B[2]], [0.4 * s, -0.8, 0.4], 0.06);
    c.loft([[A[0] - 0.08, A[1] + 0.02, A[2]], A, B, [0.48, 0.77, 0.17]], { rx: [0.07, 0.09, 0.085, 0.13], seg: 11, rings: 9, cap: 'flat', cell: 0, bone: bend, col: (_u, v) => mixC(CLOTH, DARK, v * 0.4) });
    for (let i = 0; i < 4; i++) { const a = i / 4 * 6.283 + 0.4, L = [0.3, 0.42, 0.36, 0.24][i]; c.shell((u, v) => { const t = a + u * 0.75 * (1 - 0.7 * v * v); return [0.48 + Math.sin(t) * (0.12 - 0.04 * v), 0.8 - v * L, 0.16 + Math.cos(t) * (0.12 - 0.04 * v) - 0.04 * v]; }, { nu: 2, nv: 4, th: 0.012, trim: 0, bevel: 0.004, cell: 0, upright: true, col: hem, edgeCol: hex('#8890b4'), backCol: DARK, out: [Math.sin(a), 0, Math.cos(a)], bone: (p) => j.cuff[k].bind(0.5, (0.72 - p[1]) / 0.28) }); }
    c.set({ bone: j.wr[k], cell: 2 }); c.loft([[0.48, 0.76, 0.18], W, [0.505, 0.665, 0.29]], { rx: [0.024, 0.046, 0.04], rf: 0.026, seg: 7, rings: 4, col: BONE });
    for (let i = 0; i < 3; i++) { const f = (i - 1) * 0.036; c.horn([[0.505 + f, 0.67, 0.28], [0.51 + f * 1.8, 0.665, 0.38], [0.51 + f * 2.2, 0.6, 0.47], [0.51 + f * 2.2, 0.52, 0.5]], 0.02, { rings: 5, seg: 5, taper: 0.6, col: (_u, v) => mixC(BONE, hex('#5a90ff'), v * v) }); }
    c.horn([[0.46, 0.68, 0.25], [0.42, 0.63, 0.32], [0.43, 0.56, 0.36]], 0.016, { rings: 4, seg: 5, taper: 0.6, col: BONE });
  });
  for (let i = 0; i < 4; i++) { const a = i / 4 * 6.283 + 0.6; c.flame([Math.sin(a) * 0.1, 0.44, -0.1 + Math.cos(a) * 0.08], [Math.sin(a) * 0.16, 0.12, -0.22 + Math.cos(a) * 0.1], 0.06, ...FIRE, { bone: robe }); }
  for (let i = 0; i < ORBS; i++) { c.loft([[4 + i, 0.55, 0], [4 + i, 0.6, 0], [4 + i, 0.67, 0]], { rx: [0.03, 0.05, 0.015], seg: 8, rings: 3, layer: 'glow', noAO: true, bone: j.orb[i], col: [0.8, 0.92, 1] }); c.flame([4 + i, 0.52, 0], [4 + i, 0.92, 0], 0.09, ...FIRE, { bone: j.orb[i] }); }
  c.occlude(0.05, 0.45, [0.5, 0.52, 0.85]);
}
const WISP_LOOK: Look = { glow: '#ffffff', surf: (s) => ({ body: { rough: 0.8, metal: 0, rim: 0.9, map: atlas(s, 'gwA', 512, [cloth, metal('#c8c8d0'), seq(fill('#d8d4cc'), strokes(60, '80,70,60', '255,250,240', 0.3, [0.2, 0.6], 0.01, [1.4, 1.75]))]), bump: atlasBump(s, 'gwB', 512, [clothH, metalH, flat], 0.7) } }) };
const WISP_CLIPS: Clips = {
  'windup:swipeA': [{ t: 0.4, e: 'out', p: { pw: 44, pp: -10, pz: -0.18, py: 0.12, Rx: 0.62, Ry: 1.45, Rz: -0.2, Lx: -0.2, Ly: 1.0, Lz: 0.45, hw: -36, heat: 1.2 } }, { t: 1, p: { pw: 58, Rx: 0.66, Ry: 1.55, Rz: -0.34, hw: -48, shake: 0.6, heat: 1.7 } }, { s: 0, e: 'in', p: { pw: -10, pp: 18, pz: 0.3, py: -0.05, Rx: 0.12, Ry: 0.88, Rz: 0.72, hw: 8, Lx: -0.62, Ly: 1.2, Lz: -0.05, shake: 0 } }, { s: 0.13, p: {} }],
  'attack:swipeA': [{ s: 0.35, e: 'out', p: { pw: -36, pp: 14, pz: 0.3, Rx: -0.42, Ry: 0.75, Rz: 0.42, Lx: -0.66, Ly: 1.4, Lz: -0.1, hw: 28, heat: 1.6 } }, { s: 0.19, e: 'in', p: { pw: 10, Rx: 0.3, Ry: 0.8, Rz: 0.1, Lx: -0.12, Ly: 0.88, Lz: 0.75, hw: -8 } }, { s: 0, e: 'out', p: { pw: 38, Lx: 0.42, Ly: 0.72, Lz: 0.42, hw: -28, heat: 1.2 } }],
  // lights go out to a ring; the space inside it is the safe place
  'windup:swipeB': [{ t: 0.45, e: 'out', p: { pp: 14, py: -0.08, hp: 18, Rx: 0.16, Ry: 1.02, Rz: 0.34, Lx: -0.16, Ly: 1.02, Lz: 0.34, ext: 0.12, heat: 1.4 } }, { t: 1, p: { pp: -6, py: 0.32, hp: -10, Rx: 0.62, Ry: 1.7, Rz: 0.0, Lx: -0.62, Ly: 1.7, Lz: 0.0, ext: 0.5, shake: 0.8, heat: 2 } }, { s: 0, e: 'in', p: { py: 0, pp: 10, Rx: 0.72, Ry: 0.92, Rz: 0.2, Lx: -0.72, Ly: 0.92, Lz: 0.2, ext: 1, shake: 0, hp: 6 } }, { s: 0.14, p: {} }],
  'attack:swipeB': [{ t: 0.5, e: 'out', p: { ext: 1.25, pp: 12, Rx: 0.72, Ry: 0.86, Rz: 0.2, Lx: -0.72, Ly: 0.86, Lz: 0.2, heat: 2, hp: 6 } }, { t: 1, p: { ext: 0.4, heat: 1, pp: 0 } }],
  stagger: [{ t: 0.14, e: 'out', p: { pp: -30, pz: -0.3, py: 0.1, hp: -20, hr: 18, Rx: 0.62, Ry: 1.3, Rz: 0.2, Lx: -0.62, Ly: 1.2, Lz: 0.2, heat: 0.3 } }, { t: 0.45, p: { pp: 24, py: -0.24, hp: 24, hr: -14, Rx: 0.3, Ry: 0.5, Rz: 0.3, Lx: -0.3, Ly: 0.5, Lz: 0.3, heat: 0.45 } }, { t: 0.75, p: { hr: 12, py: -0.18 } }, { t: 1, p: 'stance' }],
  hurt: [{ t: 0.3, e: 'out', p: { pp: -16, pz: -0.15, hr: 12, heat: 0.4 } }, { t: 1, p: 'stance' }],
  death: [{ t: 0.3, e: 'out', p: { pp: -24, py: 0.24, hp: -26, Rx: 0.6, Ry: 1.6, Rz: 0.1, Lx: -0.6, Ly: 1.6, Lz: 0.1, heat: 2.4 } }, { t: 0.75, e: 'in', p: { pp: 34, py: -0.55, hp: 36, hr: 14, Rx: 0.4, Ry: 0.2, Rz: 0.4, Lx: -0.4, Ly: 0.2, Lz: 0.4, heat: 0.4 } }, { t: 1, p: { heat: 0, py: -0.58 } }],
};
class Gravewisp extends Mob {
  height = 1.65; private j: WJ; private t = vec(); private pole = [-1, 1].map((s) => new Vector3(s, -0.35, -0.5)); private lagX = new Spring(60, 9); private lagZ = new Spring(60, 9);
  constructor(stage: Stage) { const r = new Rig(), j = wispJoints(r); super(stage, 'gravewisp', r, WISP_LOOK, { heat: 0.85, py: 0.02, Rx: 0.44, Ry: 0.82, Rz: 0.36, Lx: -0.44, Ly: 0.9, Lz: 0.3, ext: 0 }, WISP_CLIPS); this.j = j; this.sheets.push(j.robe, ...j.cuff); this.seg.forEach((s) => (s.color = '#6fa8ff')); this.assemble((c) => wispSculpt(c, j)); }
  protected pose(e: Entity, dt: number, time: number) {
    this.begin(e, dt, time); const { rig: r, j, g } = this, live = clamp(this.heat * 3), bob = 0.05 * Math.sin(time * 1.7) * live, fx = this.vx * this.cos - this.vz * this.sin, fz = this.vx * this.sin + this.vz * this.cos;
    this.trunk(j.body, time, 0, 0); r.p[j.body].y += bob; Quaternion.RotationYawPitchRollToRef(0, clamp(this.lagZ.step(fz, dt) * 0.11, -0.4, 0.5), clamp(-this.lagX.step(fx, dt) * 0.1, -0.35, 0.35), this.q); this.q.multiplyToRef(r.q[j.body], r.q[j.body]);
    this.turn(j.head, g('hw') + 0.12 * noise(time * 0.6, 1, 0), g('hp') + 0.06 * Math.sin(time * 1.7 - 1) - this.jolt.x, g('hr') + 0.09 * Math.sin(time * 1.3)); this.a.set(0, 0.03, 0).rotateByQuaternionToRef(r.q[j.head], this.a); r.follow(j.fire); r.p[j.fire].addInPlace(this.a); r.s[j.head] = 1.3; r.s[j.fire] = 1.3 * live * (0.92 + 0.1 * noise(time * 7, 0, 3) + 0.22 * clamp(this.heat - 1));
    for (let k = 0; k < 2; k++) {
      r.follow(j.sh[k]); k ? this.t.set(g('Rx'), g('Ry'), g('Rz')) : this.t.set(g('Lx'), g('Ly'), g('Lz')); this.t.y += bob * 0.6 + 0.03 * Math.sin(time * 1.9 + k * 2); this.t.x += this.tremble(time, 5 + k) * 2; ik2(r, j.sh[k], j.el[k], j.wr[k], this.t, this.pole[k], this.pole[k]);
      const w = r.p[j.wr[k]]; Quaternion.SlerpToRef(r.q[j.el[k]], r.q[j.body], 0.35, r.q[j.wr[k]]); Quaternion.RotationYawPitchRollToRef(0, -0.5 * clamp(w.y - 0.8), 0, this.q); r.q[j.wr[k]].multiplyToRef(this.q, r.q[j.wr[k]]);
      const s = this.seg[k]; this.world(w, s.base); this.world(this.a.set(0, -0.1, 0.42).rotateByQuaternionToRef(r.q[j.wr[k]], this.a).addInPlace(w), s.tip);
    }
    const x = g('ext'), R = mix(0.62, 3.2, clamp(x, 0, 1.3)); for (let i = 0; i < ORBS; i++) { const q = j.orb[i], a = time * (0.7 + x * 1.2) + i / ORBS * 6.283; r.p[q].set(Math.sin(a) * R, 0.85 + 0.16 * Math.sin(time * 1.5 + i * 2) - 0.45 * clamp(x), Math.cos(a) * R); r.q[q].set(0, 0, 0, 1); r.s[q] = live * (0.55 + 1.1 * clamp(x)); }
  }
}
export const MOBS = { shardling: Shardling, bogcrawler: Bogcrawler, gravewisp: Gravewisp };
