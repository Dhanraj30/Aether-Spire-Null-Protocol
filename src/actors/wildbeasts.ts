import { Quaternion, StandardMaterial, Vector3 } from '@babylonjs/core';
import { groundAt } from '../core/height';
import type { Entity } from '../core/types';
import type { Stage } from '../render/stage';
import { Biped, bipedJoints, BipedJoints, BipedSpec, Clip } from './monsters-biped';
import { black, cells, cloth, clothH, cracks, fill, flat, fur, furH, metalH, mottle, rimWear, seq, strokes } from './monsters-paint';
import { hinge } from './monsters-parts';
import { Key, Poser } from './monsters-pose';
import { aim, damp, ik2, Look, MonsterView, Rig, Sheet, Spring, wrap } from './monsters-rig';
import { add, atlas, atlasBump, Bind, clamp, Clay, Col, hex, LoftOpts, mix, mixC, noise, norm, Paint, PlateOpts, mixV, samp, sampV, smooth, sub, V } from './sculpt';

/**
 * Rare beasts of the wilds: a stag grown into its mountain, a moth that carries a lamp, a suit of armour that outlived
 * its knight. As with the floor mobs both attacks arrive as 'swipe'; a windup of 1.02 s or more marks the second one.
 */
const CH = ['px', 'py', 'pz', 'pw', 'pp', 'pr', 'nw', 'np', 'hw', 'hp', 'hr', 'jaw', 'ear', 'aR', 'Rx', 'Ry', 'Rz', 'brace', 'fa', 'fs', 'wy', 'wr', 'ab', 'leg', 'heat', 'shake'] as const;
type C = (typeof CH)[number];
export type Clips = Record<string, Key<C>[]>;
const ANG = new Set<C>(['pw', 'pp', 'pr', 'nw', 'np', 'hw', 'hp', 'hr', 'wy', 'wr', 'ab', 'leg']);
const vec = () => new Vector3(), v3 = (p: V) => new Vector3(...p), flip = (p: V, s: number): V => [p[0] * s, p[1], p[2]], frac = (x: number) => x - Math.floor(x);
const second = (e: Entity, was: boolean) => (e.action.name === 'windup' ? e.action.dur >= 1.02 : was);

abstract class Beast extends MonsterView {
  protected P: Poser<C>; protected g = (c: C) => this.P.get(c); protected name = 'idle'; protected speed = 0; protected late = false; protected jolt = new Spring(170, 13);
  protected a = vec(); protected b = vec(); protected c = vec(); protected q = new Quaternion(); protected still = 0; protected turnRate = 0; private lastYaw = NaN; protected seg = [0, 1].map(() => ({ base: vec(), tip: vec(), color: '#ffffff' }));
  constructor(stage: Stage, kind: string, rig: Rig, look: Look, stance: Partial<Record<C, number>>, clips: Clips) { super(stage, kind, rig, look); this.P = new Poser<C>(CH, ANG, [stance], clips); }
  private alias = (e: Entity, key: string) => { this.late = second(e, this.late); return key.endsWith(':swipe') ? key + (this.late ? 'B' : 'A') : key; };
  protected override struck() { this.jolt.v += 2.2; }
  protected begin(e: Entity, dt: number, time: number) {
    this.name = this.P.update(e, dt, this.jumped, this.alias); this.speed = Math.hypot(this.vx, this.vz) / this.size; this.jolt.step(0, dt); this.heat = this.g('heat') * (0.93 + 0.07 * Math.sin(time * 4));
    this.still = this.name === 'idle' && this.speed < 0.3 ? this.still + dt : 0;
    if (this.jumped || Number.isNaN(this.lastYaw)) this.turnRate = 0; else if (dt > 1e-3) this.turnRate = damp(this.turnRate, clamp(wrap(e.yaw - this.lastYaw) / dt, -6, 6), 9, dt); if (dt > 1e-3 || this.jumped) this.lastYaw = e.yaw;
  }
  protected tremble(time: number, k: number) { return this.g('shake') * 0.014 * noise(time * 34, k * 7, 2); }
  protected turn(j: number, yaw: number, pitch: number, roll: number) { Quaternion.RotationYawPitchRollToRef(yaw, pitch, roll, this.rig.lq[j]); this.rig.fk(j); }
  blades() { return this.seg; }
}
/** Own section radii for a tuft: a root that dives into the coat instead of ending in a flat edge. */
const slim = (o: Partial<LoftOpts>): object => o;
/** A moth's compound eye: one glossy dome, ember below and night above, with the soft dark spot that seems to follow you. */
const domeEye = (c: Clay, p: V, n: V, rx: number, ry: number) => c.onto(p, n, () => {
  const lod = c.lod; c.lod = 1;
  c.loft([[0, 0, -0.03], [0, 0, 0.004]], { rx: rx * 1.1, rf: ry * 1.1, seg: 16, rings: 1, front: [0, 1, 0], cap: 'flat', col: hex('#4a3038') });
  const D = [0, 1, 2, 3, 4, 5].map((i) => i / 5 * 1.42);
  c.loft(D.map((a): V => [0, 0, Math.sin(a) * rx * 0.62]), { straight: true, rx: D.map((a) => rx * Math.cos(a)), rf: D.map((a) => ry * Math.cos(a)), seg: 20, rings: 10, front: [0, 1, 0], cap: 'flat', layer: 'glow', noAO: true, col: (u, v) => {
    const h = Math.cos(u * 6.283) * Math.cos(v * 1.42), side = Math.sin(u * 6.283) * Math.cos(v * 1.42), q = mixC(mixC(hex('#e8963c'), hex('#8a3a34'), smooth(-0.75, -0.2, h)), hex('#2a1a3e'), smooth(-0.3, 0.35, h)), spot = smooth(0.42, 0.2, Math.hypot(side * 1.15, h + 0.08)), cell = 0.95 + 0.1 * ((Math.round(u * 20) + Math.round(v * 10)) & 1);
    const w = smooth(0.2, 0.06, Math.hypot(side + 0.34, (h - 0.5) * 1.3)), z = mixC(q, [0.03, 0.02, 0.05], spot * 0.92).map((x) => x * cell) as V; return mixC(z, [0.95, 0.9, 1], w * 0.9); } });
  c.lod = lod;
}, [0, 1, 0]);

// ====================================================================================================================
// Cragstag: old enough that the hill has started to grow on it
// ====================================================================================================================
/** Legs in order front left, front right, hind left, hind right: shoulder or hip, elbow or stifle, knee or hock, fetlock, toe. */
const LEG: V[][] = [[[0.2, 1.74, 0.46], [0.235, 1.28, 0.36], [0.225, 0.74, 0.45], [0.22, 0.2, 0.4], [0.22, 0, 0.52]], [[0.2, 1.7, -0.6], [0.265, 1.25, -0.4], [0.225, 0.77, -0.86], [0.22, 0.2, -0.76], [0.22, 0, -0.64]]];
const legAt = (i: number, k: number): V => flip(LEG[i >> 1][k], i & 1 ? 1 : -1);
const HEAD: V = [0, 2.62, 1.12], NECK: V[] = [[0, 1.72, 0.52], [0, 1.98, 0.8], [0, 2.32, 0.99], [0, 2.62, 1.08]];
const STRAND: V[] = [[-0.56, 3.28, 0.83], [0.6, 3.29, 0.83]];
function stagJoints(r: Rig) {
  const body = r.j('body', -1, [0, 1.6, -0.08]), chest = r.j('chest', body, [0, 1.64, 0.22]), rump = r.j('rump', body, [0, 1.64, -0.3]), n0 = r.j('neck', chest, [0, 1.84, 0.62]), n1 = r.j('neck', n0, [0, 2.24, 0.92]), head = r.j('head', n1, HEAD), jaw = r.j('jaw', head, [0, 2.52, 1.24]);
  const ear = [-1, 1].map((k) => r.j('ear', head, [0.13 * k, 2.7, 1.02])), t0 = r.j('tail', rump, [0, 1.76, -0.98]), t1 = r.j('tail', t0, [0, 1.64, -1.12]);
  const leg = [0, 1, 2, 3].map((i) => { let p = i < 2 ? chest : rump; return LEG[0].map((_v, k) => (p = r.j('leg', p, legAt(i, k)))); });
  const chain = (at: number, p: V, n: number, d: V, name: string, caps: ConstructorParameters<typeof Sheet>[5] = []) => { const q = new Sheet(r, 1, n, at, (_i, k) => add(p, d, k), caps, name); q.drag = 2; return q; };
  const ruff = chain(n0, [0, 1.86, 0.98], 4, [0, -0.15, 0.015], 'ruff', [{ a: body, b: n0, r: 0.43 }]); ruff.stiff = 20; ruff.gravity = 6; ruff.drag = 5;
  const moss = STRAND.map((p) => { const q = chain(head, p, 4, [0, -0.11, 0], 'moss'); q.gravity = 6; q.wind = 1.6; return q; });
  return { body, chest, rump, n0, n1, head, jaw, ear, t0, t1, leg, ruff, moss };
}
export type SJ = ReturnType<typeof stagJoints>;
/** What makes a four-legged body: its bones, legs, skin and gestures. The class below does the walking. */
export interface Four { kind: string; height: number; joints(r: Rig): SJ; leg: V[][]; look: Look; stance: Partial<Record<C, number>>; clips: Clips; sculpt(c: Clay, j: SJ): void; /** 1 = drops its head to the grass when left alone, 0 = never. */ graze: number; /** Two points on the head, right side, that leave the trail of a blow. */ arc: [V, V]; color: string; /** How hard a hoof or paw is thrown upward in a stride. */ hop?: number }
/** Trunk sections from rump to breast: z, centre height, half width, up, down. */
const TR = { z: [-1.02, -0.86, -0.55, -0.15, 0.25, 0.6, 0.86, 1.0], y: [1.66, 1.64, 1.62, 1.6, 1.6, 1.62, 1.68, 1.72], x: [0.08, 0.23, 0.315, 0.315, 0.335, 0.31, 0.21, 0.08], u: [0.08, 0.23, 0.33, 0.3, 0.33, 0.39, 0.26, 0.1], d: [0.1, 0.22, 0.27, 0.32, 0.4, 0.42, 0.3, 0.1] };
/** Point on the hide; a = 0 is the spine. */
const hide = (t: number, a: number, k = 1): V => { const s = Math.sin(a), c = Math.cos(a); return [s * samp(TR.x, t) * k, samp(TR.y, t) + c * samp(c > 0 ? TR.u : TR.d, t) * k, samp(TR.z, t)]; };
/** Head sections from the nape to the nose. `skull(a, v)` is a point on it; a = 0 is the bridge, positive towards +X. */
const SKULL = { p: [[0, 2.62, 0.98], [0, 2.652, 1.06], [0, 2.63, 1.16], [0, 2.578, 1.255], [0, 2.518, 1.345], [0, 2.462, 1.425], [0, 2.43, 1.472]] as V[], x: [0.085, 0.13, 0.126, 0.092, 0.069, 0.062, 0.046], u: [0.085, 0.108, 0.102, 0.083, 0.069, 0.058, 0.036], d: [0.09, 0.112, 0.114, 0.09, 0.064, 0.048, 0.034] };
const bump3 = (a: number, v: number, a0: number, v0: number, wa: number, wv: number) => Math.exp(-(((a - a0) / wa) ** 2) - ((v - v0) / wv) ** 2);
/** What the bone does under the skin: socket, brow, cheekbone, hollow cheek, flat bridge, flared nostril. */
const bone3 = (u: number, v: number) => { const a = Math.abs(u > 0.5 ? u - 1 : u) * 6.283; return -0.02 * bump3(a, v, 1.2, 0.42, 0.36, 0.07) + 0.017 * bump3(a, v, 0.78, 0.36, 0.26, 0.09) + 0.012 * bump3(a, v, 1.75, 0.42, 0.3, 0.12) - 0.01 * bump3(a, v, 1.55, 0.64, 0.45, 0.09) - 0.008 * bump3(a, v, 0, 0.62, 0.35, 0.2) + 0.006 * bump3(a, v, 1.1, 0.94, 0.5, 0.06); };
const skull = (a: number, v: number, out = 0): V => { const p = sampV(SKULL.p, v), d = norm(sub(sampV(SKULL.p, Math.min(1, v + 0.01)), sampV(SKULL.p, Math.max(0, v - 0.01)))), s = Math.sin(a), c = Math.cos(a), h = out + bone3(Math.abs(a) / 6.283, v), y = c * samp(c > 0 ? SKULL.u : SKULL.d, v) + c * h; return [s * (samp(SKULL.x, v) + h), p[1] + d[2] * y, p[2] - d[1] * y]; };
/** Almond eye set to the side: dark wet amber with a wide level pupil, one small light, and a heavy upper lid. */
const stagEye = (c: Clay, p: V, rim: Col) => c.onto(p, [0.93, 0.2, 0.3], () => {
  const G = { rings: 1, front: [0, 1, 0] as V, cap: 'flat' as const, noAO: true, seg: 16 }, W = 0.038, H = 0.024;
  c.loft([[0, 0, -0.02], [0, 0, 0.006]], { ...G, rx: [W * 1.4, W * 1.28], rf: [H * 1.5, H * 1.35], pow: 1.45, col: rim });
  c.loft([[0, 0, 0], [0, 0, 0.012], [0, 0, 0.017]], { ...G, layer: 'glow', rings: 2, rx: [W, W * 0.8, W * 0.3], rf: [H, H * 0.8, H * 0.3], pow: [1.5, 1.7, 2], col: (u) => mixC(hex('#a85c18'), hex('#3a1a08'), smooth(-0.8, 0.5, Math.cos(u * 6.283))) });
  c.loft([[0, 0.001, 0.008], [0, 0.001, 0.0185]], { ...G, layer: 'glow', rx: W * 0.46, rf: H * 0.5, seg: 16, col: [0.02, 0.012, 0.014] });
  c.loft([[W * 0.2, H * 0.36, 0.01], [W * 0.2, H * 0.36, 0.0205]], { ...G, layer: 'glow', rx: 0.0042, seg: 7, col: [1.1, 1.08, 1] });
  c.loft([[-W * 1.35, -H * 0.1, 0.002], [-W * 0.6, H * 0.8, 0.012], [W * 0.2, H * 0.95, 0.014], [W * 0.95, H * 0.35, 0.01], [W * 1.4, -H * 0.4, 0.002]], { rx: [0.003, 0.008, 0.009, 0.007, 0.002], seg: 7, rings: 9, noAO: true, col: rim });
}, [0, 0.9, 0.42]);
function stagSculpt(c: Clay, j: SJ) {
  c.lod = 0.58;
  const COAT = hex('#b98a5e'), DARK = hex('#74503f'), CREAM = hex('#ffeccb', 1.1), LEGC = hex('#5f4438'), HOOF = hex('#40383a'), UMB = hex('#3b2622'), NOSE = hex('#2b2126'), STONE = hex('#a29e98'), MOSS = hex('#7fae48'), MOSS2 = hex('#4e7c38'), front: V = [0, 1, 0];
  const tone = (u: number, v: number): Col => { const up = Math.cos(u * 6.283); return mixC(mixC(CREAM, COAT, smooth(-0.85, -0.35, up) * smooth(0.03, 0.14, v)), DARK, smooth(0.45, 1, up) * 0.55 * smooth(0.05, 0.2, v) + 0.12 * Math.abs(v - 0.5)); };
  const trunk: Bind = (p) => { const f = smooth(0.0, 0.45, p[2]), h = smooth(-0.1, -0.5, p[2]); return [j.body, 1 - f - h, j.chest, f, j.rump, h]; };
  c.set({ layer: 'body', cell: 0, bone: trunk });
  c.loft(TR.z.map((z, i) => [0, TR.y[i], z]), { rx: TR.x, rf: TR.u, rb: TR.d, seg: 24, rings: 20, front, col: tone, rep: [3, 3] });
  // neck: deep at the shoulder, lean behind the jaw
  const nb = (v: number): number[] => { const a = smooth(0.02, 0.3, v), b = smooth(0.36, 0.7, v), d = smooth(0.82, 1, v); return [j.chest, 1 - a, j.n0, a * (1 - b), j.n1, b * (1 - d), j.head, d]; };
  c.loft(NECK, { rx: [0.25, 0.185, 0.14, 0.125], rf: [0.36, 0.25, 0.17, 0.13], rb: [0.24, 0.21, 0.16, 0.12], seg: 18, rings: 14, col: (u, v) => mixC(mixC(DARK, COAT, smooth(-0.9, -0.2, Math.cos(u * 6.283))), CREAM, smooth(0.45, 0.95, Math.cos(u * 6.283)) * (0.5 + 0.4 * v)), rep: [2, 2], bone: (_p, _u, v) => nb(v) });
  // mane: long locks that fall down the throat and swing with the ruff chain
  const locks = (n: number, v0: number, v1: number, w: number, l: number, seed: number) => { for (let i = 0; i < n; i++) {
    const k = i / (n - 1), v = mix(v0, v1, k), a = (((i * 0.618 + seed) % 1) * 2 - 1) * w, i0 = v * 3, q = Math.min(2, Math.floor(i0)), f = i0 - q, m: V = [0, mix(NECK[q][1], NECK[q + 1][1], f), mix(NECK[q][2], NECK[q + 1][2], f)], d = norm(add(NECK[q + 1], NECK[q], -1)), out: V = [Math.sin(a), -d[2] * Math.cos(a), d[1] * Math.cos(a)];
    const p = add(m, [out[0] * samp([0.25, 0.185, 0.14, 0.125], v), out[1] * samp([0.36, 0.25, 0.17, 0.13], v), out[2] * samp([0.36, 0.25, 0.17, 0.13], v)], 0.96), L = l * (0.8 + 0.4 * ((i * 0.37) % 1)), hang = smooth(1.2, 0.2, Math.abs(a));
    c.tuft(p, norm(out), [out[0] * 0.25, -1, 0.1], L, 0.06, { ...slim({ rx: [0.008, 0.062, 0.042, 0.002], rf: [0.004, 0.03, 0.02, 0.002] }), seg: 4, lift: 0.1, curl: 0.25, cell: 0, noAO: true, col: (_u, t) => mixC(mixC(CREAM, COAT, 0.45 * smooth(0.5, 1.4, Math.abs(a))), hex('#fff6e2', 1.15), t), bone: (x) => { const s = hang * smooth(p[1], p[1] - L, x[1]) * smooth(1.95, 1.7, x[1]); const b = j.ruff.bind(0.5, clamp((1.86 - x[1]) / 0.45)), nn = nb(v); return s > 0.02 ? [nn[2], (1 - s) * (1 - nn[5]), nn[4], (1 - s) * nn[5], b[0], b[1] * s, b[2], b[3] * s] : nn; } });
  } };
  locks(16, 0.6, 0.86, 1.5, 0.3, 0.1); locks(20, 0.3, 0.6, 1.4, 0.42, 0.5); locks(18, 0.08, 0.34, 1.15, 0.5, 0.3);
  // head: a red deer's wedge, wide at the brow and narrow at the nose, with sockets, cheekbones and a flat bridge pressed into it
  c.set({ bone: j.head }); const coatLod = c.lod; c.lod = 1;
  c.loft(SKULL.p, { rx: SKULL.x, rf: SKULL.u, rb: SKULL.d, seg: 22, rings: 16, front, rep: [2, 2], pow: [2, 2, 2.1, 2.3, 2.3, 2.3, 2.2], disp: (u, v) => bone3(u, v), col: (u, v) => {
    const a = Math.abs(u > 0.5 ? u - 1 : u) * 6.283, up = Math.cos(a); let q = mixC(CREAM, COAT, smooth(-0.72, -0.1, up)); q = mixC(q, DARK, smooth(0.45, 0.98, up) * 0.85);
    q = mixC(q, CREAM, 0.62 * bump3(a, v, 1.5, 0.47, 0.42, 0.075) + 0.7 * bump3(a, v, 1.75, 0.92, 0.75, 0.1)); return mixC(q, UMB, 0.55 * bump3(a, v, 0.95, 0.4, 0.42, 0.09) + 0.5 * bump3(a, v, 0, 0.93, 0.8, 0.07)); } });
  // jaw with a pale chin and a dark patch at the corner of the lip
  c.loft([[0, 2.565, 1.12], [0, 2.498, 1.23], [0, 2.438, 1.345], [0, 2.41, 1.42]], { rx: [0.1, 0.076, 0.055, 0.036], rf: [0.05, 0.04, 0.03, 0.02], rb: [0.1, 0.06, 0.032, 0.02], seg: 14, rings: 8, front, col: (_u, v) => mixC(mixC(COAT, CREAM, 0.45), CREAM, smooth(0.35, 0.9, v)), bone: j.jaw });
  // nose leather
  const N0 = skull(0, 0.95, -0.03), N1 = skull(0, 1, -0.02);
  c.loft([N0, add(N1, [0, 0.002, 0.004]), add(N1, [0, -0.016, 0.02])], { pow: 2.4, rx: [0.036, 0.043, 0.03], rf: [0.03, 0.032, 0.018], rb: [0.012, 0.022, 0.018], seg: 14, rings: 5, front, cell: 2, noAO: true, col: (u, v) => mixC(NOSE, hex('#6d5a62'), smooth(0.5, 1, Math.cos(u * 6.283)) * smooth(0.2, 0.6, v)) });
  for (let i = 0; i < 14; i++) { const k = i / 13 * 2 - 1; c.tuft(skull(k * 0.8, 0.14 + 0.045 * (i % 4)), [0, 1, 0.1], [k * 0.45 + 0.12 * (i % 3 - 1), 0.12, 0.9], 0.125 + 0.03 * (i % 2), 0.02, { ...slim({ rx: [0.006, 0.02, 0.013, 0.001], rf: [0.004, 0.011, 0.007, 0.001] }), seg: 4, lift: 0.02, curl: 0.15, noAO: true, col: (_u, v) => mixC(DARK, COAT, v) }); }
  for (let i = 0; i < 7; i++) c.tuft([(i - 3) * 0.018, 2.4 + 0.004 * Math.abs(i - 3), 1.4 - Math.abs(i - 3) * 0.03], [0, -1, 0.1], [(i - 3) * 0.1, -0.55, -1], 0.11, 0.024, { seg: 4, lift: 0.4, noAO: true, bone: j.jaw, col: CREAM });
  c.both((k, s) => {
    const on = (a: number, v: number, k0 = 0): V => skull(a, v, k0), line = (q: [number, number][], r: number[], o: Partial<LoftOpts>) => c.loft(q.map(([a, v]) => on(a, v, 0.001)), { rx: r, rf: r.map((x) => x * 0.55), seg: 6, rings: q.length * 2, noAO: true, front: [1, 0.4, 0.2], ...o });
    stagEye(c, on(1.14, 0.41, -0.004), UMB);
    // dark tear mark from the inner corner, mouth line, nostril under its wing
    line([[1.17, 0.462], [1.28, 0.51], [1.36, 0.565], [1.4, 0.61]], [0.006, 0.0055, 0.0035, 0.0005], { col: mixC(UMB, COAT, 0.25) });
    line([[2.3, 0.985], [2.13, 0.92], [2.1, 0.84], [2.16, 0.77], [2.2, 0.71]], [0.003, 0.004, 0.004, 0.0035, 0.0005], { col: hex('#2c1c20') });
    c.onto(add(N1, [0.028, 0, 0.0155]), [0.8, 0.12, 0.6], () => { c.loft([[0, 0, -0.01], [0, 0, 0.0085]], { rx: 0.0185, rf: 0.0115, pow: 1.6, seg: 10, rings: 1, front: [0.35, 1, 0], cap: 'flat', cell: 2, noAO: true, col: [0.02, 0.012, 0.016] }); c.loft([[-0.02, -0.002, 0], [-0.008, 0.013, 0.006], [0.01, 0.012, 0.006], [0.02, -0.002, 0]], { rx: [0.003, 0.006, 0.006, 0.003], seg: 6, rings: 6, cell: 2, noAO: true, col: hex('#4a3a40') }); });
    // cheek fur sweeps back off the jaw and over the seam with the neck
    for (let i = 0; i < 13; i++) { const a = 1.25 + (i % 5) * 0.32 + (i > 9 ? 0.15 : 0), v = 0.3 - 0.085 * Math.floor(i / 5) - 0.02 * (i % 2), p = on(a, v), n = norm([Math.sin(a), Math.cos(a), -0.1]); c.tuft(p, n, [0.12, -0.45 - 0.1 * (i % 3), -1], 0.13 + 0.02 * (i % 3), 0.036, { ...slim({ rx: [0.006, 0.036, 0.024, 0.001], rf: [0.004, 0.016, 0.01, 0.001] }), seg: 4, lift: 0.16, curl: 0.3, noAO: true, col: (_u, t) => mixC(mixC(COAT, CREAM, smooth(1.5, 2.4, a) * 0.8), mixC(COAT, CREAM, 0.55), t) }); }
    c.lod = coatLod;
    // ear: a cupped leaf with a pale lining
    c.shell((u, v) => { const w = 0.072 * Math.sin(Math.min(1, v * 0.86 + 0.14) * Math.PI) ** 0.75, L = v * 0.32; return [0.12 + L * 0.9, 2.7 + L * 0.42 + u * w, 1.02 - L * 0.22 - 0.045 * (1 - u * u) * Math.sin(v * 3)]; }, { nu: 6, nv: 7, th: 0.016, trim: 0, bevel: 0.006, col: hex('#f0d2b0'), edgeCol: DARK, backCol: COAT, out: [0.2, 0, 1], bone: j.ear[k] });
    for (let i = 0; i < 3; i++) c.tuft([0.16, 2.71 + i * 0.014, 1.015], [0, 0, 1], [1, 0.3 + i * 0.15, 0], 0.15, 0.02, { seg: 4, noAO: true, col: CREAM, bone: j.ear[k] });
    // legs
    for (const h of [0, 2]) {
      const i = h + k, L = j.leg[i], [A, B, K, F, T] = LEG[h >> 1], fr = h === 0, W = 0.06;
      const chain: Bind = (p) => { const b = smooth(B[1] + 0.13, B[1] - 0.09, p[1]), n = smooth(K[1] + W, K[1] - W, p[1]), f = smooth(F[1] + 0.05, F[1] - 0.03, p[1]); return [L[0], 1 - b, L[1], b * (1 - n), L[2], n * (1 - f), L[3], f]; };
      const shade = (_u: number, v: number): Col => mixC(mixC(COAT, DARK, 0.2), LEGC, smooth(0.4, 0.72, v));
      const path: V[] = fr ? [add(A, [0.0, 0.0, 0.02]), [0.235, 1.5, 0.42], B, [0.23, 1.0, 0.4], K, [0.222, 0.48, 0.43], F, [0.22, 0.12, 0.44]] : [[0.17, 1.78, -0.6], [0.225, 1.5, -0.54], [0.255, 1.22, -0.47], [0.24, 0.98, -0.66], add(K, [0, 0, 0.015]), [0.222, 0.48, -0.82], F, [0.22, 0.12, -0.72]];
      c.loft(path, { rx: fr ? [0.1, 0.13, 0.105, 0.075, 0.062, 0.045, 0.054, 0.045] : [0.075, 0.125, 0.12, 0.08, 0.06, 0.045, 0.054, 0.045], rf: fr ? [0.14, 0.17, 0.12, 0.085, 0.066, 0.045, 0.055, 0.045] : [0.14, 0.23, 0.165, 0.1, 0.066, 0.05, 0.055, 0.045], rb: fr ? [0.14, 0.17, 0.13, 0.08, 0.05, 0.048, 0.06, 0.05] : [0.18, 0.26, 0.18, 0.1, 0.075, 0.052, 0.06, 0.05], seg: 14, rings: fr ? 17 : 21, col: shade, bone: chain, rep: [1, 3] });
      if (!fr) c.loft([[0.23, 0.95, -0.76], [0.225, 0.83, -0.9], [0.223, 0.68, -0.88]], { rx: [0.014, 0.032, 0.02], seg: 7, rings: 5, col: LEGC, bone: hinge(L[1], L[2], [K[0] * s, K[1], K[2]], [0, -1, 0], 0.06) });
      // cloven hoof, dew claws and a feathered fetlock
      for (const q of [-1, 1]) {
        c.loft([[F[0] + q * 0.03, 0.115, F[2] + 0.02], [T[0] + q * 0.036, 0.06, T[2] - 0.03], [T[0] + q * 0.034, 0.012, T[2] + 0.055]], { rx: [0.034, 0.046, 0.03], rf: [0.04, 0.05, 0.014], rb: [0.05, 0.05, 0.012], front, seg: 8, rings: 5, cell: 2, col: HOOF, bone: L[3] });
        c.horn([[F[0] + q * 0.035, 0.18, F[2] - 0.04], [F[0] + q * 0.045, 0.13, F[2] - 0.075], [F[0] + q * 0.045, 0.09, F[2] - 0.07]], 0.02, { rings: 3, seg: 5, cell: 2, col: HOOF, bone: L[3] });
      }
      for (let n = 0; n < 5; n++) { const a = Math.PI + (n - 2) * 0.75, o: V = [Math.sin(a), 0.1, Math.cos(a)]; c.tuft([F[0] + o[0] * 0.046, F[1] + 0.05, F[2] + o[2] * 0.05], o, [o[0] * 0.3, -1, o[2] * 0.4], 0.17, 0.044, { seg: 4, lift: 0.2, noAO: true, col: (_u, v) => mixC(LEGC, CREAM, 0.15 + v * 0.6), bone: L[3] }); }
      if (!fr) for (let n = 0; n < 3; n++) c.tuft([0.245, 1.12 - n * 0.07, -0.73 - n * 0.035], [0.2, 0, -1], [0, -1, -0.35], 0.2, 0.045, { seg: 4, noAO: true, col: (_u, v) => mixC(COAT, CREAM, v * 0.5), bone: L[1] });
    }
  });
  // tail and pale rump
  c.loft([[0, 1.78, -0.94], [0, 1.68, -1.1], [0, 1.52, -1.17], [0, 1.4, -1.15]], { rx: [0.05, 0.062, 0.05, 0.012], seg: 9, rings: 7, col: (u) => mixC(CREAM, DARK, smooth(-0.2, 0.5, -Math.cos(u * 6.283))), bone: hinge(j.t0, j.t1, [0, 1.64, -1.12], [0, -1, -0.3], 0.05) });
  for (let i = 0; i < 7; i++) { const x = (i - 3) * 0.05; c.tuft([x, 1.72 - Math.abs(x) * 0.5, -1.0 + Math.abs(x) * 0.35], [x * 4, 0, -1], [x * 2, -1, -0.1], 0.24, 0.05, { seg: 4, lift: 0.12, noAO: true, col: CREAM, bone: j.rump }); }
  // the hill on its back: slabs that overlap like roof stones, moss in every seam
  const slab = (t: number, a: number, r: number, h: number, lean: number, k: number) => {
    const p = hide(t, a, 0.97), n = norm([Math.sin(a) * 1.1, Math.cos(a), lean]); c.onto(p, n, () => {
      const rough = (u: number, v: number) => r * 0.16 * noise(u * 5 + k * 3, v * 2, k);
      c.loft([[0, 0, -0.07], [0, 0, h * 0.45], [r * 0.08, 0, h * 0.86], [r * 0.1, 0, h]], { rx: [r, r * 1.04, r * 0.82, r * 0.5], rf: [r * 1.2, r * 1.25, r * 0.95, r * 0.55], facets: 6, twist: 0.12, rings: 4, straight: true, front: [0, 1, 0], cap: 'flat', cell: 1, disp: rough, col: (_u, v) => mixC(mixC(STONE, hex('#7c7680'), 0.5 * (k % 2)), MOSS, smooth(0.66, 0.95, v)), bone: trunk });
      c.loft([[r * 0.08, 0, h * 0.86], [r * 0.1, 0, h * 1.02], [r * 0.1, 0, h + r * 0.17]], { rx: [r * 0.9, r * 0.84, r * 0.4], rf: [r * 1.04, r * 0.96, r * 0.45], seg: 9, rings: 3, front: [0, 1, 0], cap: 'flat', cell: 3, rep: [2, 1], bone: trunk, disp: (u, v) => r * 0.12 * noise(u * 6, v * 2, k + 4), col: (_u, v) => mixC(MOSS2, hex('#a3c957'), v) });
      for (let i = 0; i < 4; i++) { const b = i / 4 * 6.283 + k, R = r * 0.72; c.tuft([Math.sin(b) * R, Math.cos(b) * R * 1.2, h * 0.95], [0, 0, 1], [Math.sin(b), Math.cos(b), -0.5], r * 0.6, r * 0.42, { seg: 4, lift: 0.1, curl: 0.9, cell: 3, noAO: true, bone: trunk, col: (_u, v) => mixC(MOSS2, i % 2 ? hex('#a8cf5c') : MOSS, v) }); }
    }, [0, 0, 1]);
  };
  slab(0.67, 0, 0.17, 0.2, -0.25, 1); slab(0.55, 0.12, 0.19, 0.17, -0.2, 2); slab(0.42, -0.1, 0.17, 0.14, -0.15, 3); slab(0.3, 0.08, 0.15, 0.11, -0.2, 4); slab(0.61, 0.82, 0.14, 0.11, -0.1, 5); slab(0.62, -0.86, 0.15, 0.12, -0.1, 6); slab(0.45, -0.8, 0.13, 0.09, 0, 7); slab(0.46, 0.8, 0.12, 0.09, 0, 8); slab(0.76, 0.48, 0.1, 0.09, 0.1, 9); slab(0.75, -0.5, 0.1, 0.1, 0.1, 10);
  c.pelt((u, v) => hide(0.24 + v * 0.55, u * 1.15, 1.0), { nu: 7, nv: 7, l: 0.16, r: 0.085, seg: 4, cell: 3, noAO: true, seed: 5, lift: 0.35, curl: 0.7, bone: trunk, out: (u) => [Math.sin(u * 1.15), Math.cos(u * 1.15), 0], comb: (u) => [Math.sin(u * 1.2) * 1.2, -Math.abs(u) * 0.8, -0.8], skip: (u, v) => noise(u * 3 + 4, v * 5, 2) > 0.35, col: (v, k) => mixC(MOSS2, k > 0.6 ? hex('#b2d466') : MOSS, v) });
  // meadow flowers that took root there
  for (const [t, a, s] of [[0.7, 0.35, 1], [0.6, -0.42, 1.15], [0.36, -0.3, 1.1]]) { const p = hide(t, a, 1.02), h = 0.17 * s, q = add(p, [Math.sin(a) * 0.09, h, -0.02]); c.loft([p, add(q, [0, -0.05, 0.02]), q], { rx: 0.008, seg: 5, rings: 3, cell: 3, noAO: true, col: MOSS2, bone: trunk }); for (let i = 0; i < 5; i++) { const b = i / 5 * 6.283; c.tuft(q, [0, 1, 0], [Math.sin(b), 0.1, Math.cos(b)], 0.07 * s, 0.028, { seg: 4, lift: 0.3, curl: 0.2, cell: 3, noAO: true, col: hex('#fffaf0'), bone: trunk }); } c.rivet(add(q, [0, 0.004, 0]), [0, 1, 0], 0.016, { cell: 3, noAO: true, col: hex('#ffc93a'), bone: trunk }); }
  // antlers: stone at the burr, clearing into crystal, light caught in the tips
  c.set({ bone: j.head }); c.lod = 1;
  const jade = (v: number): Col => { const k = mixC(mixC(hex('#35686a'), hex('#5cc4b0'), smooth(0, 0.5, v)), hex('#fff2bc', 1.25), smooth(0.55, 1, v)); return [k[0], k[1], k[2], 1]; };
  c.both((_k, s) => {
    const f = s > 0 ? 1 : 0.94, beam: V[] = [[0.085, 2.72, 1.05], [0.21, 2.92, 0.92], [0.46 * f, 3.12, 0.82], [0.68 * f, 3.4, 0.86], [0.74 * f, 3.72, 1.0], [0.66 * f, 3.98 * (s > 0 ? 1 : 0.985), 1.14]];
    c.loft([[0.07, 2.68, 1.07], [0.105, 2.76, 1.02], [0.15, 2.83, 0.97]], { rx: [0.07, 0.066, 0.05], seg: 9, rings: 4, cell: 1, col: (_u, v) => mixC(STONE, hex('#4f8f86'), v) });
    // every tine starts inside the beam, runs with it for a hand's width and then peels away, so the fork is one growth
    const BR = [0.056, 0.057, 0.052, 0.044, 0.031, 0.004], G = { layer: 'fin', noAO: true, cap: 'flat' as const }, B = (t: number) => sampV(beam, t);
    c.loft(beam, { ...G, rx: BR, seg: 8, rings: 15, col: (_u, v) => jade(v) });
    const tine = (t: number, w: number, p: V[], end = 1) => { const r = samp(BR, t); c.loft([B(t - 0.05), mixV(B(t), p[0], 0.12), ...p], { ...G, rx: [r * 0.55, r * 0.88, r * w, r * w * 0.62, 0.003], seg: 7, rings: 10, col: (_u, v) => jade(mix(t, end, smooth(0.15, 1, v))) }); };
    tine(0.1, 0.78, [[0.2, 2.9, 1.15], [0.235, 3.0, 1.31], [0.215, 3.18, 1.41]]); tine(0.27, 0.66, [[0.39, 3.08, 1.0], [0.44, 3.17, 1.13], [0.43, 3.32, 1.2]], 0.95);
    tine(0.46, 0.74, [[0.65 * f, 3.34, 1.0], [0.69, 3.47, 1.11], [0.68, 3.65, 1.16]]); tine(0.62, 0.8, [[0.83, 3.59, 0.86], [0.95, 3.72, 0.8], [0.98, 3.92, 0.84]]); if (s > 0) tine(0.8, 0.85, [[0.81, 3.86, 1.03], [0.89, 3.95, 1.06], [0.93, 4.08, 1.12]]);
  });
  c.lod = coatLod;
  // moss strands on the antlers
  STRAND.forEach((p, i) => { for (let n = 0; n < 4; n++) { const x = p[0] + (n - 1.5) * 0.034, z = p[2] + ((n * 0.4) % 1 - 0.5) * 0.03, L = [0.2, 0.33, 0.26, 0.16][n]; c.loft([[x, p[1] + (n - 1.5) * 0.034 * Math.sign(p[0]), z], [x + 0.01, p[1] - L * 0.5, z], [x, p[1] - L, z]], { rx: [0.012, 0.02, 0.003], rf: [0.008, 0.01, 0.003], seg: 5, rings: 4, cap: 'none', cell: 3, noAO: true, col: (_u, v) => mixC(MOSS2, hex('#b2d466'), v), bone: (q) => j.moss[i].bind(0.5, clamp((p[1] - q[1]) / 0.33)) }); } });
  c.occlude(0.075, 0.5, [0.62, 0.48, 0.5]);
}
/** Soft coat: broad light locks, no wood grain. */
const pelt: Paint = seq(fill('#e6dfd8'), mottle(40, '120,86,70', '255,250,240', 0.22), strokes(170, '110,80,66', '255,250,240', 0.11, [0.08, 0.28], 0.013, [1.4, 1.75], 0.6), strokes(620, '84,56,46', '255,250,238', 0.2, [0.02, 0.07], 0.0035, [1.35, 1.8], 0.55)), peltH: Paint = seq(flat, strokes(170, '40,40,40', '220,220,220', 0.22, [0.08, 0.28], 0.013, [1.4, 1.75]));
const leafy: Paint = seq(fill('#d4d4c8'), mottle(50, '60,90,40', '250,255,210', 0.35), strokes(160, '50,80,30', '255,255,220', 0.35, [0.05, 0.2], 0.012, [0.9, 2.2]));
const STAG_LOOK: Look = { glow: '#ffffff', fin: { alpha: 1, emissive: '#0c4a42', rough: 0.1 }, surf: (s) => ({ body: { rough: 0.72, metal: 0, rim: 0.7,
  map: atlas(s, 'csA', 1024, [pelt, seq(cells(4, 5, ['#d4d0cc', '#c0bcba', '#e2ded8'], '#6a6468', 0.012, 0.25), mottle(40, '70,70,80', '255,250,235', 0.3)), seq(fill('#d0c8c4'), strokes(60, '50,40,40', '255,250,240', 0.3, [0.2, 0.7], 0.012, [1.4, 1.75])), leafy]),
  heat: atlas(s, 'csH', 512, [black, seq(black, cracks(6, 'rgba(40,200,160,.35)', '#a8ffe0', 0.008)), black, black]), bump: atlasBump(s, 'csB', 512, [peltH, cells(4, 5, ['#909090', '#808080', '#a0a0a0'], '#303030', 0.03, 0.3), flat, furH], 0.7) } }) };
const STAG_CLIPS: Clips = {
  // looks away over the shoulder, then the whole crown comes round
  'windup:swipeA': [{ t: 0.42, e: 'out', p: { pw: 13, pz: -0.2, py: -0.05, pp: -3, nw: 34, np: 26, hw: 16, hp: 14, hr: 16, ear: 1, heat: 1.2 } }, { t: 1, p: { pw: 19, pz: -0.3, py: -0.11, nw: 44, np: 42, hp: 22, shake: 0.6, heat: 1.7 } }, { s: 0, e: 'in', p: { pw: -2, pz: 0.32, py: -0.08, pp: 5, nw: 4, np: 60, hw: 0, hp: 26, hr: -4, shake: 0 } }, { s: 0.15, p: {} }],
  'attack:swipeA': [{ t: 0.36, e: 'out', p: { pw: -17, pz: 0.4, py: -0.06, pp: 4, nw: -48, np: 46, hw: -18, hp: 18, hr: -20, ear: 1, heat: 1.6 } }, { t: 1, p: { pw: -8, pz: 0.16, pp: -3, nw: -26, np: 2, hw: -6, hp: -4, hr: -6, heat: 1 } }],
  // tosses its head, rakes the turf twice, coils back over its hocks
  'windup:swipeB': [{ t: 0.17, e: 'out', p: { pp: -6, py: 0.03, pz: -0.08, np: -18, hp: -14, hr: 8, jaw: 0.5, heat: 1.1 } }, { t: 0.33, p: { pp: 3, np: 34, hp: 16, hr: 0, jaw: 0, aR: 1, Rx: 0.24, Ry: 0.5, Rz: 0.86, ear: 1, heat: 1.3 } }, { t: 0.45, e: 'in', p: { Ry: 0.02, Rz: 0.2 } }, { t: 0.58, e: 'out', p: { Ry: 0.46, Rz: 0.84, np: 44, hp: 22 } }, { t: 0.7, e: 'in', p: { Ry: 0.02, Rz: 0.2 } }, { t: 1, e: 'out', p: { aR: 0, pp: 7, py: -0.2, pz: -0.36, np: 60, hp: 30, shake: 0.9, heat: 2 } }, { s: 0, e: 'in', p: { pz: 0.05, py: -0.08, pp: -2, np: 66, hp: 28, shake: 0 } }, { s: 0.12, p: {} }],
  'attack:swipeB': [{ t: 0.02, p: { np: 66, hp: 28, pp: 2, py: -0.08, pz: 0.05, ear: 1, heat: 2 } }, { t: 0.56, p: { np: 64, pz: 0.12 } }, { t: 0.7, e: 'out', p: { np: 26, hp: 10, pp: -13, py: -0.2, pz: -0.2, brace: 1, heat: 1.4 } }, { t: 1, p: { np: -6, hp: -8, pp: -4, py: -0.04, pz: -0.04, brace: 0.4, heat: 1 } }],
  stagger: [{ t: 0.12, e: 'out', p: { pp: -11, pz: -0.2, np: -26, hp: -22, hr: 22, jaw: 0.9, ear: 1, heat: 0.4 } }, { t: 0.32, e: 'in', p: { pp: 15, py: -0.42, pz: 0.05, np: 40, hp: 14, hr: -14, pr: 5, jaw: 0.4 } }, { t: 0.52, p: { nw: 14, hr: 20, py: -0.38 } }, { t: 0.7, p: { nw: -12, hr: -18, py: -0.34, pr: -3 } }, { t: 0.82, p: { nw: 0, hr: 0, np: 20, py: -0.2, pp: 6, pr: 0 } }, { t: 1, p: 'stance' }],
  hurt: [{ t: 0.3, e: 'out', p: { pp: -5, pz: -0.1, np: -12, nw: 14, hp: -8, hr: 12, jaw: 0.6, ear: 1 } }, { t: 1, p: 'stance' }],
  death: [{ t: 0.25, e: 'out', p: { pp: -9, np: -26, hp: -20, jaw: 1, heat: 2 } }, { t: 0.7, e: 'in', p: { pp: 10, py: -0.85, np: 38, hp: 18, pr: 14, hr: 16, jaw: 0.2, heat: 0.4 } }, { t: 1, p: { heat: 0.05, np: 58, py: -0.92 } }],
};
const STAG: Four = { kind: 'cragstag', height: 3.1, joints: stagJoints, leg: LEG, look: STAG_LOOK, stance: { heat: 0.7, Rx: 0.22, Rz: 0.5 }, clips: STAG_CLIPS, sculpt: stagSculpt, graze: 1, arc: [[0.2, 2.95, 1.35], [0.92, 3.9, 0.95]], color: '#8ff0d4' };
interface Leg { j: number[]; home: Vector3; w: Vector3; from: Vector3; yaw: number; fromYaw: number; t: number; dur: number; h: number; ph: number; rest: number; hop: number }
/** When each hoof lands, as a fraction of the stride: FL, FR, HL, HR. */
const WALK = [0.25, 0.75, 0, 0.5], TROT = [0.5, 1, 0, 0.5], RUN = [0.42, 0.52, 0, 0.1];
export class Cragstag extends Beast {
  height: number; private j: SJ; private legs: Leg[]; private phase = 0; private burst = 0; private air = 0; private tilt = 0; private lift = 0; private grazeT = 0; private lag = new Spring(120, 11); private sink = 0; private short = 0; private toe = vec(); private fet = vec(); private hq = new Quaternion();
  private readonly fwd = new Vector3(0, 0, 1); private readonly back = new Vector3(0, 0, -1);
  constructor(stage: Stage, private cfg: Four = STAG) {
    const r = new Rig(), j = cfg.joints(r), LEG = cfg.leg; super(stage, cfg.kind, r, cfg.look, cfg.stance, cfg.clips); this.height = cfg.height; this.j = j; this.sheets.push(j.ruff, ...j.moss); this.seg.forEach((s) => (s.color = cfg.color));
    this.legs = j.leg.map((q, i) => ({ j: q, home: v3(flip(LEG[i >> 1][4], i & 1 ? 1 : -1)), w: vec(), from: vec(), yaw: 0, fromYaw: 0, t: 1, dur: 0.3, h: 0.2, ph: 0, rest: Math.atan2(LEG[i >> 1][4][2] - LEG[i >> 1][0][2], LEG[i >> 1][0][1]), hop: 0 }));
    this.assemble((c) => cfg.sculpt(c, j)); if (this.finM) { const f = this.finM as StandardMaterial; f.separateCullingPass = false; f.backFaceCulling = true; for (const m of this.meshes) if (m.material === f) m.hasVertexAlpha = false; } // solid, so that a tine and its beam share one depth
  }
  private step(l: Leg, dur: number, h: number) { l.t = 0; l.dur = dur; l.h = h * (this.cfg.hop ?? 1); l.from.copyFrom(l.w); l.fromYaw = l.yaw; }
  private locomotion(e: Entity, dt: number) {
    const v = this.speed, going = v > 0.5, S = this.size, T = clamp(0.8 / Math.max(v, 0.3) + 0.35, 0.34, 1.2), duty = v < 3.5 ? mix(0.64, 0.44, smooth(1.6, 3.5, v)) : mix(0.44, 0.3, smooth(4.2, 7, v)), a = smooth(1.7, 3.1, v), b = smooth(4.4, 6.5, v);
    this.lift = damp(this.lift, going ? 1 : 0, 9, dt); this.air = damp(this.air, v > 11 ? 1 : 0, v > 11 ? 26 : 34, dt); this.burst = this.air > 0.02 || v > 11 ? this.burst + dt / 0.3 : 0; if (going) this.phase += dt / T;
    const brace = this.g('brace');
    this.legs.forEach((l, i) => {
      this.world(this.a.set(l.home.x * (1 + 0.15 * brace), 0, l.home.z + brace * (i < 2 ? 0.34 : 0.3)), this.a); const p = frac(this.phase - mix(mix(WALK[i], TROT[i], a), RUN[i], b)), was = l.ph; l.ph = p;
      if (this.jumped) { l.w.copyFrom(this.a); l.t = 1; l.yaw = e.yaw; }
      const err = Math.hypot(l.w.x - this.a.x, l.w.z - this.a.z) / S, off = err + Math.abs(wrap(e.yaw - l.yaw)) * 0.25;
      if (l.t >= 1) {
        const mate = this.legs[i ^ 1], diag = this.legs[3 - i];
        if (going) { if ((was < duty && p >= duty) || err > 0.6) this.step(l, Math.min((1 - duty) * T, 0.45), mix(0.17, 0.3, smooth(1.5, 6, v))); }
        else if (off > 0.13 && mate.t >= 0.75 && this.legs[(i + 2) % 4].t >= 0.6 && (diag.t >= 0.4 || diag.t < 0.3)) this.step(l, clamp(0.34 - off * 0.22, 0.13, 0.3), 0.14);
      }
      if (l.t < 1) {
        l.t = Math.min(1, l.t + dt / l.dur); let lead = going ? (1 - l.t) * l.dur + duty * T * 0.5 : 0; if (v * lead > 0.5) lead = 0.5 / v; this.b.set(this.a.x + this.vx * lead, 0, this.a.z + this.vz * lead);
        const k = smooth(0, 1, l.t); Vector3.LerpToRef(l.from, this.b, k, l.w); l.yaw = l.fromYaw + wrap(e.yaw - l.fromYaw) * k;
      }
      l.hop = l.t < 1 ? Math.sin(Math.PI * l.t ** 0.85) : 0; this.settle(l.w, l.hop * l.h);
    });
  }
  /** Hoof on its spot first, then the heel lifts just as far as the leg needs to reach it. */
  private leg(i: number, e: Entity) {
    const { rig: r, g } = this, l = this.legs[i], [A, B, K, F, H] = l.j, front = i < 2, toe = this.local(l.w, this.toe); let bend = l.t < 1 ? Math.sin(Math.PI * Math.min(1, l.t * 1.25)) * 1.05 - 0.28 * smooth(0.6, 0.85, l.t) * smooth(1, 0.9, l.t) : 0;
    if (this.air > 0.01) { const p = frac(this.burst - RUN[i] + 0.55) * 6.283, s = Math.sin(p); this.c.set(l.home.x * 0.85, 0.16 + 0.4 * Math.max(0, -s), l.home.z + (front ? 0.2 : -0.05) + 0.72 * Math.cos(p)); Vector3.LerpToRef(toe, this.c, this.air, toe); bend = mix(bend, 0.5 + 0.7 * Math.max(0, -s), this.air); }
    if (i === 1 && g('aR') > 0) { this.c.set(g('Rx'), g('Ry'), g('Rz')); Vector3.LerpToRef(toe, this.c, g('aR'), toe); bend = mix(bend, clamp(g('Ry') * 2.2), g('aR')); }
    if (front && g('fs') > 0) { const s = i ? 1 : -1; this.c.set(l.home.x * 0.9 + s * g('fa'), r.rest[A].y * (0.42 + 0.5 * g('fs')), l.home.z + 0.42); Vector3.LerpToRef(toe, this.c, Math.min(1, g('fs')), toe); bend = mix(bend, 0.9, Math.min(1, g('fs'))); } // reared up: both forepaws leave the ground
    r.fk(A); const dx = toe.z - r.p[A].z, dy = Math.max(0.4, r.p[A].y - toe.y), sw = clamp(Math.atan2(dx, dy) - l.rest, -0.8, 0.9), up = clamp(toe.y - 0.05, 0, 0.8);
    Quaternion.RotationYawPitchRollToRef(0, -sw * (front ? 0.8 : 0.5) - up * (front ? 0.55 : 0.75), 0, r.lq[A]); r.fk(A); r.place(B);
    const yaw = wrap(l.yaw - e.yaw), L = (Vector3.Distance(r.rest[B], r.rest[K]) + Vector3.Distance(r.rest[K], r.rest[F])) * 0.992; r.rest[F].subtractToRef(r.rest[H], this.b);
    const put = (p: number) => { Quaternion.RotationYawPitchRollToRef(yaw, p, 0, this.hq); this.b.rotateByQuaternionToRef(this.hq, this.fet); this.fet.addInPlace(toe); return Vector3.Distance(this.fet, r.p[B]) - L; };
    let over = put(bend); if (over > 0) {
      let lo = bend, hi = bend, best = bend, least = over; while (hi < 1.35 && over > 0) { lo = hi; hi += 0.15; over = put(hi); if (over < least) { least = over; best = hi; } }
      if (over <= 0) { for (let n = 0; n < 5; n++) { const m = (lo + hi) / 2; if (put(m) <= 0) hi = m; else lo = m; } put(hi); } else { put(best); if (l.t >= 1 && !(front && g('fs') > 0.05)) this.short = Math.max(this.short, least); }
    }
    const pole = front ? this.fwd : this.back; ik2(r, B, K, F, this.fet, pole, pole); r.q[F].copyFrom(this.hq); r.follow(H);
  }
  protected pose(e: Entity, dt: number, time: number) {
    this.begin(e, dt, time); this.locomotion(e, dt); const { rig: r, j, g } = this, v = this.speed, W = this.lift * (1 - this.air), ph = this.phase * 6.283, trot = smooth(1.7, 3.1, v), run = smooth(4.4, 6.5, v), S = this.size;
    // slope under the body, taken from the four feet's ground
    const gz = (z: number) => groundAt(e.x + this.sin * z * S, e.z + this.cos * z * S), gf = gz(0.5), gb = gz(-0.65), y0 = groundAt(e.x, e.z), slope = Math.atan2(gf - gb, 1.15 * S); this.tilt = this.jumped ? slope : damp(this.tilt, slope, 9, dt);
    const flex = this.air * Math.sin(this.burst * 6.283 + 0.6) + run * W * Math.sin(ph), bob = W * (mix(0.02, 0.05, trot) * Math.sin(ph * 2 + mix(0.4, 1.9, trot)) * (1 - run) + 0.08 * run * Math.sin(ph + 1)), breath = Math.sin(time * 1.5);
    const y = r.rest[j.body].y + g('py') - 0.1 * this.grazeT + bob + 0.1 * this.air + (Math.min((gf + gb) / 2, y0) - y0) / S - 0.045 * W - this.sink - this.jolt.x * 0.06;
    r.p[j.body].set(g('px') + 0.025 * W * (1 - trot) * Math.sin(ph) + this.tremble(time, 1), y + 0.008 * breath + this.tremble(time, 2), g('pz') - this.jolt.x * 0.2);
    Quaternion.RotationYawPitchRollToRef(g('pw'), g('pp') + 0.13 * this.grazeT - this.tilt * 0.85 - this.jolt.x * 0.22 + 0.05 * run * W * Math.cos(ph) + 0.09 * this.air * Math.cos(this.burst * 6.283), g('pr') + 0.035 * W * (1 - trot) * Math.sin(ph) - clamp(this.turnRate * v * 0.008, -0.14, 0.14), r.q[j.body]);
    const bend = clamp(this.turnRate * 0.05, -0.2, 0.2);
    this.turn(j.chest, bend, 0.13 * flex, 0); r.s[j.chest] = 1 + 0.008 * breath; this.turn(j.rump, -bend, -0.2 * flex - 0.04 * g('brace'), 0.04 * W * (1 - run) * Math.sin(ph + 0.9));
    // calm life: look about, drop the head to graze, start up again
    const calm = this.name === 'idle' ? smooth(0.4, 1.6, this.still) : 0, look = calm * clamp(noise(time * 0.28, 3, 0) * 2.6, -1, 1), cyc = this.still % 15; this.grazeT = damp(this.grazeT, this.still > 5 && cyc > 6 && cyc < 12.5 ? this.cfg.graze : 0, 2.6, dt);
    const gr = this.grazeT, nib = gr * Math.sin(time * 7) * smooth(0.7, 1, gr), nod = this.lag.step(-bob * 5 - (g('pp') * 0.3), dt), level = -(g('pp') - this.tilt * 0.85) * 0.5, walkNod = 0.07 * W * (1 - run) * Math.sin(ph * 2 + 1.2), np = g('np') + gr * 1.95 + nod + level + walkNod + 0.28 * run * W + this.air * 0.08 * Math.sin(this.burst * 6.283) - this.jolt.x * 0.45;
    const nw = g('nw') + look * 0.55 * (1 - gr) + gr * 0.16 * Math.sin(time * 0.6) + bend * 1.6;
    this.turn(j.n0, nw * 0.5, np * 0.6, 0); this.turn(j.n1, nw * 0.5, np * 0.4 + 0.02 * breath, 0);
    this.turn(j.head, g('hw') + look * 0.35 * (1 - gr), g('hp') - gr * 0.28 - walkNod * 0.7 - nod * 0.5 - 0.12 * run * W - this.jolt.x * 0.3 + this.tremble(time, 4) * 2, g('hr') + look * 0.12 * Math.sin(time * 0.4)); this.turn(j.jaw, 0, g('jaw') * 0.42 + 0.09 * Math.max(0, nib) + this.jolt.x * 0.3, 0);
    for (let k = 0; k < 2; k++) { const s = k ? 1 : -1, tw = Math.max(0, noise(time * 1.1, k * 9, 4) - 0.25) * 1.4; this.turn(j.ear[k], s * (-0.3 * tw * Math.sin(time * 22) * (1 - g('ear')) + g('ear') * 0.75 + 0.3 * run * W), 0, s * (0.12 * noise(time * 0.7, k * 4, 1) - 0.4 * g('ear') - this.jolt.x * 0.8)); }
    const flick = Math.max(0, noise(time * 0.8, 0, 7) - 0.2) * Math.sin(time * 15) * 0.8, up = -0.75 * Math.max(run * W, this.air) - 0.35 * g('ear'); this.turn(j.t0, flick * 0.6 + W * 0.1 * Math.sin(ph), -up + 0.05 * breath, 0); this.turn(j.t1, flick, -up * 0.5, 0);
    this.short = 0; for (let i = 0; i < 4; i++) this.leg(i, e); this.sink = damp(this.sink, Math.min(0.3, this.sink + this.short * 1.2), 30, dt); this.sink = damp(this.sink, 0, 3, dt); // crouch when a planted hoof is out of reach
    for (let k = 0; k < 2; k++) { const s = k ? 1 : -1; const [A, B] = this.cfg.arc; r.point(j.head, this.a.set(A[0] * s, A[1], A[2]), this.b); this.world(this.b, this.seg[k].base); r.point(j.head, this.a.set(B[0] * s, B[1], B[2]), this.b); this.world(this.b, this.seg[k].tip); }
    if (this.finM) { const h = Math.max(0, this.heat - 0.4) * 0.55; this.finM.emissiveColor.set(0.03 + 0.12 * h, 0.07 + 0.36 * h, 0.07 + 0.28 * h); }
  }
}

// ====================================================================================================================
// Lanternmoth: it swallowed a lamp once and has been trying to set it down ever since
// ====================================================================================================================
const FW: V = [0.12, 1.66, -0.1], HW: V = [0.11, 1.42, -0.12], MOTES = 12, AB: V[] = [[0, 1.3, -0.05], [0, 1.08, -0.1], [0, 0.84, -0.11], [0, 0.6, -0.06]];
/** Right wings, facing front. u: -1 leading edge .. 1 trailing edge, v: 0 root .. 1 margin. */
const foreWing = (u: number, v: number): V => {
  const q = (u + 1) / 2, a = mix(1.02, -0.3, q ** 0.9), R = 1.72 * (1 - 0.36 * smooth(0.05, 0.75, q) + 0.1 * smooth(0.7, 1, q)) * (0.9 + 0.1 * smooth(0, 0.12, q)) + 0.026 * Math.cos(q * 6.283 * 5) * smooth(0.15, 0.3, q), r = (0.03 + 0.97 * v) * R;
  return [FW[0] + Math.cos(a - 0.2 * v * v * (1 - q)) * r, FW[1] + Math.sin(a - 0.2 * v * v * (1 - q)) * r, FW[2] - 0.1 * v * v + 0.035 * Math.sin(q * 9) * v];
};
const hindWing = (u: number, v: number): V => {
  const q = (u + 1) / 2, a = mix(0.3, -1.38, q), tail = Math.exp(-(((q - 0.62) / 0.12) ** 2)), R = 1.0 + 0.1 * Math.sin(q * 3.1) + 0.5 * tail + 0.026 * Math.cos(q * 6.283 * 4), r = (0.03 + 0.97 * v) * R;
  return [HW[0] + Math.cos(a) * r, HW[1] + Math.sin(a) * r, HW[2] - 0.05 - 0.12 * v * v + 0.03 * Math.sin(q * 8) * v];
};
function mothJoints(r: Rig) {
  const body = r.j('body', -1, [0, 1.5, 0]), head = r.j('head', body, [0, 1.8, 0.08]), ab = AB.map(() => 0); AB.forEach((p, i) => (ab[i] = r.j('abdomen', i ? ab[i - 1] : body, p)));
  const wing = (W: V, L: number, dir: V) => [-1, 1].map((k) => { let p = body; return [0, 0.36, 0.72].map((t) => (p = r.j('wing', p, flip(add(W, dir, L * t), k)))); });
  const fore = wing(FW, 1.6, norm([0.86, 0.42, -0.04])), hind = wing(HW, 1.2, norm([0.72, -0.62, -0.08]));
  const ant = [-1, 1].map((k) => { const q = new Sheet(r, 1, 5, head, (_i, n) => [(0.06 + n * 0.085) * k, 1.96 + n * 0.115 - n * n * 0.008, 0.17 + n * 0.035], [], 'antenna'); q.gravity = 0; q.stiff = 26; q.drag = 5; q.wind = 1.4; return q; });
  const leg = [0, 1, 2].map((i) => [-1, 1].map((k) => { const a = r.j('leg', body, [0.09 * k, 1.58 - i * 0.1, 0.12]); return [a, r.j('leg', a, [(0.2 + i * 0.02) * k, 1.47 - i * 0.12, 0.27 - i * 0.05])]; }));
  const mote = Array.from({ length: MOTES }, (_, i) => r.j('mote', -1, [3 + i * 0.3, 0.3, 0])), flare = [0, 1].map((i) => r.j('flare', -1, [3 + i * 0.6, 1.2, 0]));
  return { body, head, ab, fore, hind, ant, leg, mote, flare };
}
type MJ = ReturnType<typeof mothJoints>;
function mothSculpt(c: Clay, j: MJ) {
  c.lod = 0.82;
  const FUR = hex('#f2e6d4'), WARM = hex('#d9a878'), UMBER = hex('#6b4a56'), BRASS = hex('#a8743c'), front: V = [0, 1, 0];
  const lampBone: Bind = (p) => { for (let i = 0; i < 3; i++) { const m = (AB[i][1] + AB[i + 1][1]) / 2; if (p[1] > m || i === 2) { const at = i === 0 ? AB[0] : AB[i], t = smooth(at[1] + 0.1, at[1] - 0.1, p[1]); return i === 0 ? [j.body, 1 - t, j.ab[0], t] : [j.ab[i - 1], 1 - t, j.ab[i], t]; } } return [j.ab[3], 1]; };
  // thorax and its great collar of fur
  c.set({ layer: 'body', cell: 0, bone: j.body });
  c.loft([[0, 1.8, 0.03], [0, 1.66, 0.02], [0, 1.48, 0.0], [0, 1.32, -0.04]], { rx: [0.13, 0.2, 0.18, 0.12], rf: [0.13, 0.19, 0.17, 0.12], seg: 16, rings: 9, col: (_u, v) => mixC(FUR, WARM, v * 0.8), rep: [2, 2] });
  const coat = (n: number, y: number, R: number, l: number, r: number, down: number, o: number) => { for (let i = 0; i < n; i++) { const a = (i + o) / n * 6.283, d: V = [Math.sin(a), 0, Math.cos(a)], w = i % 2; c.tuft([d[0] * R, y - w * 0.03, d[2] * R * 0.95 + 0.01], norm([d[0], 0.25, d[2]]), [d[0] * 0.5, -down, d[2] * 0.5], l * (w ? 1.12 : 0.92), r, { ...slim({ rx: [r * 0.3, r * 0.92, r * 0.6, 0.002], rf: [r * 0.2, r * 0.45, r * 0.28, 0.002] }), seg: 5, lift: 0.3, curl: 0.3, noAO: true, col: (_u, v) => mixC(mixC(WARM, FUR, 0.35 + 0.4 * w), hex('#fffaf0'), v) }); } };
  coat(10, 1.4, 0.13, 0.24, 0.085, 1.1, 0.2); coat(11, 1.52, 0.165, 0.26, 0.095, 1, 0); coat(12, 1.65, 0.18, 0.27, 0.1, 0.8, 0.5); coat(11, 1.76, 0.14, 0.27, 0.1, 0.45, 0.1);
  // head: owl-round, with the lamp's light in its eyes
  c.set({ bone: j.head });
  c.loft([[0, 1.77, 0.08], [0, 1.87, 0.12], [0, 1.98, 0.1]], { rx: [0.1, 0.142, 0.09], rf: [0.09, 0.13, 0.08], seg: 16, rings: 8, col: (u, v) => mixC(FUR, WARM, 0.3 * v + 0.2 * Math.abs(Math.sin(u * 6.283))) });
  c.both((k, s) => {
    const EP: V = [0.092, 1.872, 0.198], EN = norm([0.66, 0.02, 0.75]); domeEye(c, EP, EN, 0.058, 0.07);
    // short fur combed back past the dome closes its edge, so it sits in the face and not on it
    for (let i = 0; i < 20; i++) { const a = (i + 0.5) / 20 * 6.283, h = Math.cos(a), w = Math.sin(a), n = norm([EN[2] * w, h, -EN[0] * w]); c.tuft(add(add(EP, n, 0.056 + 0.011 * Math.abs(h)), EN, -0.012), norm(add(n, EN, 0.7)), [0.35 * n[0] + 0.1, 0.35 * n[1] - 0.12, -1], 0.1 + 0.05 * ((i * 0.38) % 1), 0.02, { ...slim({ rx: [0.012, 0.021, 0.013, 0.001], rf: [0.008, 0.012, 0.006, 0.001] }), seg: 4, lift: 0.1, curl: 0.2, noAO: true, col: (_u, v) => mixC(mixC(FUR, WARM, 0.55), FUR, smooth(0.05, 0.4, v)) }); }
    for (let i = 0; i < 4; i++) c.tuft([0.03 + i * 0.03, 1.955 + 0.012 * i, 0.17 - i * 0.02], [0.2, 0.6, 0.8], [0.35 + i * 0.25, 1, -0.4], 0.12, 0.034, { seg: 4, lift: 0.1, curl: -0.1, noAO: true, col: (_u, v) => mixC(WARM, FUR, v) });
    c.horn([[0.03, 1.8, 0.21], [0.035, 1.74, 0.25], [0.02, 1.7, 0.225]], 0.02, { rings: 4, seg: 5, cell: 3, col: UMBER });
    // antennae: a curved quill with combs that shorten towards the tip
    const A = (t: number): V => { const n = t * 4; return [0.06 + n * 0.085, 1.96 + n * 0.115 - n * n * 0.008, 0.17 + n * 0.035]; }, ab: Bind = (p) => j.ant[k].bind(0.5, clamp((Math.abs(p[0]) - 0.06) / 0.34));
    c.loft([0, 0.25, 0.5, 0.75, 1].map(A), { rx: [0.016, 0.014, 0.011, 0.008, 0.003], seg: 6, rings: 9, cell: 3, noAO: true, col: BRASS, bone: ab });
    for (let i = 0; i < 12; i++) { const t = 0.14 + i * 0.072, p = A(t), L = 0.125 * Math.sin(Math.min(1, t * 0.9 + 0.2) * Math.PI) + 0.02, B: Bind = () => j.ant[k].bind(0.5, t); for (const q of [-1, 1]) c.loft([p, add(p, [q * 0.55 * L, q * -0.5 * L + 0.2 * L, 0.02]), add(p, [q * 0.8 * L + 0.02, q * -0.72 * L + 0.55 * L, 0.0])], { rx: [0.009, 0.013, 0.002], rf: [0.005, 0.005, 0.002], seg: 5, rings: 3, cap: 'none', cell: 3, noAO: true, bone: B, col: (_u, v) => mixC(BRASS, hex('#ffe2b0'), v) }); }
    // legs folded under the ruff
    for (let i = 0; i < 3; i++) { const [a, b] = j.leg[i][k], S: V = [0.09, 1.58 - i * 0.1, 0.12], E: V = [0.2 + i * 0.02, 1.47 - i * 0.12, 0.27 - i * 0.05], F: V = [0.12 + i * 0.03, 1.29 - i * 0.15, 0.3 - i * 0.06]; c.loft([S, E, F, add(F, [-0.02, -0.06, 0.05])], { rx: [0.032, 0.026, 0.016, 0.006], seg: 7, rings: 9, cell: 3, noAO: true, bone: hinge(a, b, [E[0] * s, E[1], E[2]], [0, -1, 0], 0.03), col: (_u, v) => mixC(WARM, UMBER, smooth(0.2, 0.7, v)) }); for (let n = 0; n < 2; n++) c.tuft(add(S, [0.05 + n * 0.04, -0.03 - n * 0.04, 0.06 + n * 0.05]), [0, 0, 1], [0.3, -1, 0.2], 0.12, 0.035, { seg: 4, noAO: true, col: FUR, bone: a }); }
    // wings: shells with a painted face; three joints along the span let them bend
    const wb = (W: V, L: number, dir: V, q: number[]): Bind => (p) => { const t = ((Math.abs(p[0]) - W[0]) * dir[0] + (p[1] - W[1]) * dir[1]) / L, m = smooth(0.14, 0.5, t), e = smooth(0.52, 0.92, t); return [q[0], 1 - m, q[1], m * (1 - e), q[2], m * e]; };
    const sh = { th: 0.012, trim: 0, bevel: 0.004, noAO: true, upright: true, out: [0, 0, 1] as V, col: [1, 1, 1] as Col, edgeCol: hex('#ffe8c0'), backCol: [0.8, 0.78, 0.86] as Col };
    c.shell(foreWing, { ...sh, nu: 29, nv: 10, cell: 1, bone: wb(FW, 1.6, norm([0.86, 0.42, 0]), j.fore[k]) }); c.shell(hindWing, { ...sh, nu: 27, nv: 9, cell: 2, bone: wb(HW, 1.2, norm([0.72, -0.62, 0]), j.hind[k]) });
    c.loft([0, 0.2, 0.45, 0.7, 0.93].map((v) => foreWing(-0.985, v)), { rx: [0.04, 0.032, 0.022, 0.014, 0.004], seg: 7, rings: 10, cell: 3, noAO: true, col: (_u, v) => mixC(UMBER, BRASS, v), bone: wb(FW, 1.6, norm([0.86, 0.42, 0]), j.fore[k]) });
    for (let i = 0; i < 5; i++) c.tuft([0.13, 1.72 - i * 0.075, -0.1], [0.3, 0.2, 0.6 - 1.2 * (i % 2)], [1, 0.25 - i * 0.2, 0], 0.27, 0.06, { seg: 4, lift: 0.15, noAO: true, col: (_u, v) => mixC(WARM, FUR, v) });
  });
  // the lantern: a glass bulb of light held in banded ribs
  const R = (t: number) => 0.075 + 0.135 * Math.sin(Math.min(1, t * 0.93 + 0.1) * Math.PI) ** 0.8, at = (t: number): V => { const n = t * 3, i = Math.min(2, Math.floor(n)); return [0, mix(AB[i][1], AB[i + 1][1], n - i), mix(AB[i][2], AB[i + 1][2], n - i)]; };
  c.loft([0, 0.25, 0.5, 0.75, 1].map((t) => at(0.08 + t * 0.92)), { rx: [0.08, 0.17, 0.195, 0.165, 0.05], seg: 16, rings: 13, layer: 'glow', noAO: true, bone: lampBone, col: (u, v) => mixC(mixC([1, 0.42, 0.1], [1.05, 0.93, 0.6], Math.sin(v * Math.PI) ** 1.5), [1, 0.6, 0.2], 0.3 * Math.abs(Math.sin(u * 6.283 * 3))) });
  for (let i = 0; i < 3; i++) { const t = [0.14, 0.5, 0.86][i], p = at(t), n = R(t) * 1.02, h = i === 1 ? 0.016 : 0.034; c.loft([add(p, [0, h, 0]), p, add(p, [0, -h, 0])], { rx: [n * 0.96, n * 1.05, n * 0.98], seg: 16, rings: 2, cap: 'none', cell: 3, bone: lampBone, noAO: true, col: BRASS }); }
  for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * 6.283, q = (t: number): V => { const p = at(t), n = R(t) * 1.03; return [Math.sin(a) * n, p[1], p[2] + Math.cos(a) * n]; }; c.loft([0.06, 0.28, 0.5, 0.72, 0.95].map(q), { rx: [0.014, 0.012, 0.012, 0.012, 0.008], seg: 5, rings: 9, cell: 3, noAO: true, bone: lampBone, col: UMBER }); }
  c.loft([[0, 0.64, -0.07], [0, 0.57, -0.055], [0, 0.5, -0.03], [0, 0.44, 0.0]], { rx: [0.075, 0.06, 0.03, 0.006], seg: 10, rings: 6, cell: 3, noAO: true, bone: j.ab[3], col: (_u, v) => mixC(BRASS, UMBER, v) });
  for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; c.tuft([Math.sin(a) * 0.1, 1.31, -0.05 + Math.cos(a) * 0.1], [Math.sin(a), 0, Math.cos(a)], [Math.sin(a) * 0.4, -1, Math.cos(a) * 0.4], 0.2, 0.06, { seg: 4, lift: 0.25, noAO: true, bone: j.ab[0], col: (_u, v) => mixC(WARM, FUR, v) }); }
  // wing dust and the flares it throws
  for (let i = 0; i < MOTES; i++) c.loft([[3 + i * 0.3, 0.262, 0], [3 + i * 0.3, 0.3, 0], [3 + i * 0.3, 0.338, 0]], { rx: [0.002, 0.021, 0.028, 0.021, 0.002], seg: 6, rings: 4, straight: true, cap: 'none', layer: 'glow', col: [1, 0.8, 0.42], bone: j.mote[i] });
  for (let i = 0; i < 2; i++) { const x = 3 + i * 0.6; c.loft([[x, 1.09, 0], [x, 1.2, 0], [x, 1.31, 0]], { rx: [0.06, 0.11, 0.06], seg: 10, rings: 5, layer: 'glow', bone: j.flare[i], col: [1.2, 0.95, 0.55] }); }
  c.occlude(0.05, 0.4, [0.7, 0.5, 0.55]);
}
/** One wing in its own coordinates: x runs from the leading to the trailing edge, y from the root to the margin. */
const wingArt = (lit: boolean, spot: [number, number, number], hind: boolean): Paint => (c, s, r) => {
  const G = (stops: [number, string][]) => { const g = c.createLinearGradient(0, 0, 0, s); for (const [t, k] of stops) g.addColorStop(t, k); c.fillStyle = g; c.fillRect(0, 0, s, s); };
  const band = (y: number, amp: number, n: number, w: number, col: string) => { c.strokeStyle = col; c.lineWidth = s * w; c.lineCap = 'round'; c.beginPath(); for (let i = 0; i <= 60; i++) { const x = i / 60, Y = y + amp * Math.abs(Math.sin(x * Math.PI * n)) - 0.05 * Math.sin(x * 3); i ? c.lineTo(x * s, Y * s) : c.moveTo(x * s, Y * s); } c.stroke(); };
  if (lit) { c.fillStyle = '#000'; c.fillRect(0, 0, s, s); }
  else {
    G(hind ? [[0, '#e8c49a'], [0.22, '#a8788c'], [0.5, '#5c5a9a'], [0.76, '#3a4a80'], [0.9, '#2c2c54'], [1, '#e8c08a']] : [[0, '#ecc8a0'], [0.18, '#b48494'], [0.42, '#6e64a8'], [0.68, '#3f7288'], [0.87, '#2c3260'], [1, '#ecc690']]);
    mottle(70, '40,24,70', '190,220,240', 0.16)(c, s, r); strokes(320, '40,30,80', '220,230,250', 0.16, [0.05, 0.2], 0.004, [1.45, 1.7])(c, s, r);
    band(0.3, 0.05, 3, 0.035, 'rgba(244,222,190,.8)'); band(0.35, 0.05, 3, 0.012, 'rgba(60,34,70,.8)'); band(0.76, 0.05, 6, 0.03, 'rgba(248,226,186,.85)'); band(0.8, 0.05, 6, 0.012, 'rgba(40,28,66,.9)');
  }
  // veins fan out from the root
  for (let i = 0; i < 9; i++) { const x = (i + 0.5) / 9; c.strokeStyle = lit ? 'rgba(150,80,24,.32)' : 'rgba(44,28,62,.55)'; c.lineWidth = s * 0.006; c.beginPath(); c.moveTo((0.5 + (x - 0.5) * 0.9) * s, 0); c.bezierCurveTo(x * s, s * 0.3, (x + 0.03 * Math.sin(i * 2)) * s, s * 0.6, x * s, s); c.stroke(); if (i % 2) { c.beginPath(); c.moveTo(x * s, s * 0.55); c.quadraticCurveTo((x + 0.04) * s, s * 0.7, (x + 0.055) * s, s); c.stroke(); } }
  // margin lights
  for (let i = 0; i < 9; i++) { const x = (i + 0.5) / 9 * s, y = s * 0.92; c.fillStyle = lit ? '#e08a30' : '#ffdf9a'; c.beginPath(); c.ellipse(x, y, s * 0.02, s * 0.028, 0, 0, 7); c.fill(); }
  // eyespot
  const [X, Y, k] = spot, ring = (q: number, col: string, dy = 0) => { c.fillStyle = col; c.beginPath(); c.ellipse(X * s, (Y + dy) * s, k * q * s * 0.86, k * q * s, 0, 0, 7); c.fill(); };
  if (lit) { const g = c.createRadialGradient(X * s, Y * s, 0, X * s, Y * s, k * s * 1.3); g.addColorStop(0, 'rgba(255,170,70,0)'); g.addColorStop(0.5, 'rgba(255,150,50,.95)'); g.addColorStop(1, 'rgba(255,120,30,0)'); c.fillStyle = g; c.fillRect(0, 0, s, s); ring(0.42, '#120608'); ring(0.14, '#ffe0a0', -0.05); }
  else { ring(1.12, 'rgba(38,24,58,.9)'); ring(0.98, '#f4e0bc'); ring(0.82, '#e08a34'); ring(0.66, '#ffc85c'); ring(0.46, '#2a1838'); ring(0.32, '#4a6ab0', 0.012); ring(0.14, '#fff6e0', -k * 0.16); }
};
const MOTH_LOOK: Look = { glow: '#ffffff', surf: (s) => ({ body: { rough: 0.8, metal: 0, rim: 0.8,
  map: atlas(s, 'lmA', 1024, [pelt, wingArt(false, [0.4, 0.55, 0.15], false), wingArt(false, [0.42, 0.56, 0.14], true), seq(fill('#d8d0cc'), strokes(70, '60,40,40', '255,250,240', 0.3, [0.2, 0.6], 0.01, [-0.2, 0.2]))]),
  heat: atlas(s, 'lmH', 512, [black, wingArt(true, [0.4, 0.55, 0.15], false), wingArt(true, [0.42, 0.56, 0.14], true), black]), bump: atlasBump(s, 'lmB', 512, [peltH, flat, flat, flat], 0.6) } }) };
const MOTH_CLIPS: Clips = {
  // draws the wings up and back, then two great downbeats shake the dust loose
  'windup:swipeA': [{ t: 0.45, e: 'out', p: { py: 0.22, pp: -10, wr: 26, wy: -24, fa: 0.25, ab: 12, leg: 20, hp: 8, heat: 1.25 } }, { t: 1, p: { py: 0.42, pp: -16, wr: 38, wy: -42, fa: 0.08, ab: 18, shake: 0.7, heat: 1.7 } }, { s: 0, e: 'in', p: { py: 0.02, pp: 12, wr: -8, wy: 42, ab: -14, hp: -8, shake: 0 } }, { s: 0.14, p: {} }],
  'attack:swipeA': [{ t: 0.16, e: 'out', p: { py: -0.08, pp: 16, wr: -16, wy: 52, fa: 0, ab: -18, heat: 1.8 } }, { t: 0.4, p: { py: 0.18, pp: -8, wr: 28, wy: -32, ab: 12 } }, { t: 0.56, e: 'in', p: { py: 0, pp: 12, wr: -12, wy: 46, ab: -14 } }, { t: 0.72, e: 'out', p: { py: -0.05, wy: 50, wr: -14 } }, { t: 1, p: { py: 0, pp: 0, wr: 0, wy: 0, fa: 0.8, ab: 0, heat: 1 } }],
  // swings the lamp back like a sling and lets go twice, 0.45 s and 0.75 s in; both flares are in the air for 0.7 s
  'windup:swipeB': [{ t: 0.24, e: 'out', p: { py: 0.12, pp: 16, ab: 27, wr: 12, wy: -14, leg: 24, hp: -12, heat: 1.8, shake: 0.4 } }, { t: 0.39, e: 'in', p: { py: 0.26, pp: -24, ab: -34, wy: 26, wr: 6, hp: 16, shake: 0, heat: 1.3 } }, { t: 0.44, e: 'out', p: { ab: -42, pp: -27 } }, { t: 0.54, p: { pp: 10, ab: 22, wy: -12, heat: 1.7 } }, { t: 0.652, e: 'in', p: { py: 0.3, pp: -24, ab: -36, wy: 28, heat: 1.1 } }, { t: 0.71, e: 'out', p: { ab: -44, pp: -27 } }, { t: 1, p: { py: 0.16, pp: 4, ab: -6, wy: 0, wr: 8, hp: 4, fa: 1, heat: 0.7 } }],
  'attack:swipeB': [{ t: 0.12, e: 'out', p: { py: 0.12, pp: -7, wr: 14, wy: 8, heat: 1.5 } }, { t: 0.42, p: { pp: 2, heat: 0.8 } }, { t: 0.55, e: 'out', p: { pp: -7, heat: 1.5 } }, { t: 1, p: 'stance' }],
  stagger: [{ t: 0.12, e: 'out', p: { py: 0.1, pz: -0.35, pp: -30, pr: 14, hr: 16, wr: 30, wy: 34, fa: 0.1, ab: -26, leg: -30, heat: 0.35 } }, { t: 0.4, e: 'in', p: { py: -0.42, pz: -0.15, pp: 24, pr: -10, wr: -26, wy: -20, ab: 14, hp: 18, heat: 0.45 } }, { t: 0.6, p: { pr: 12, fa: 0.35, fs: 1.5, heat: 0.8 } }, { t: 0.78, p: { pr: -8, heat: 0.4 } }, { t: 1, p: 'stance' }],
  hurt: [{ t: 0.3, e: 'out', p: { pp: -16, pz: -0.18, pr: 8, wr: 18, ab: -16, heat: 0.4 } }, { t: 1, p: 'stance' }],
  death: [{ t: 0.3, e: 'out', p: { py: 0.25, pp: -28, wr: 32, wy: 30, fa: 0.1, heat: 2.4 } }, { t: 0.8, e: 'in', p: { py: -0.6, pp: 36, pr: 18, wr: -32, wy: 24, fa: 0, heat: 0.3 } }, { t: 1, p: { heat: 0, py: -0.66 } }],
};
class Lanternmoth extends Beast {
  height = 2.2; private j: MJ; private flap = 0; private lagX = new Spring(46, 8); private lagZ = new Spring(46, 8); private abZ = new Spring(70, 7); private abX = new Spring(70, 7); private fly = [0, 1].map(() => ({ p: vec(), v: vec(), t: 9 })); private spent = 0; private seq = -1;
  constructor(stage: Stage) { const r = new Rig(), j = mothJoints(r); super(stage, 'lanternmoth', r, MOTH_LOOK, { heat: 0.8, fa: 1, fs: 1 }, MOTH_CLIPS); this.j = j; this.sheets.push(...j.ant); this.seg.forEach((s) => (s.color = '#ffc46a')); this.assemble((c) => mothSculpt(c, j)); }
  protected pose(e: Entity, dt: number, time: number) {
    this.begin(e, dt, time); const { rig: r, j, g } = this, A = e.action, live = clamp(this.heat * 4), fa = g('fa'), run = clamp(this.speed / 3), fx = this.vx * this.cos - this.vz * this.sin, fz = this.vx * this.sin + this.vz * this.cos;
    this.flap += dt * (7.4 + 4.6 * run) * g('fs'); const beat = (d: number) => Math.sin(this.flap - d + 0.45 * Math.sin(this.flap - d)); // quick down, slow up
    const lz = this.lagZ.step(fz, dt), lx = this.lagX.step(fx, dt), drift = live * 0.05 * Math.sin(time * 0.9), y = r.rest[j.body].y + 0.05 + g('py') + live * (0.07 * fa * Math.sin(this.flap + 2.3) + 0.05 * Math.sin(time * 1.3)) - this.jolt.x * 0.12;
    r.p[j.body].set(g('px') + drift + this.tremble(time, 1), y + this.tremble(time, 2), g('pz') + 0.03 * fa * Math.sin(this.flap + 0.8) - this.jolt.x * 0.3);
    Quaternion.RotationYawPitchRollToRef(g('pw'), 0.1 + g('pp') + clamp(lz * 0.1, -0.3, 0.42) + 0.05 * fa * Math.sin(this.flap + 1.1) - this.jolt.x * 0.5, g('pr') - clamp(lx * 0.1, -0.35, 0.35) + 0.04 * Math.sin(time * 0.9 + 0.8), r.q[j.body]);
    const calm = this.name === 'idle' ? smooth(0.3, 1.2, this.still) : 0, look = calm * clamp(noise(time * 0.4, 2, 0) * 2.4, -1, 1);
    this.turn(j.head, g('hw') + look * 0.5, -0.1 + g('hp') - (g('pp') + clamp(lz * 0.1, -0.3, 0.42)) * 0.7 - this.jolt.x * 0.4, g('hr') + look * 0.22 * Math.sin(time * 0.7));
    // abdomen: a weighted pendulum that trails every move of the body
    const sz = this.abZ.step(-fz * 0.05 - g('pp') * 0.35 + (y - r.rest[j.body].y) * 0.1, dt), sx = this.abX.step(fx * 0.05 + drift * 1.5, dt); for (let i = 0; i < 4; i++) this.turn(j.ab[i], 0, g('ab') * (0.5 + 0.22 * i) - sz * (0.5 + 0.25 * i) + 0.045 * fa * Math.sin(this.flap - 0.7 * i), sx * 0.5 + 0.03 * Math.sin(time * 1.4 - i * 0.6));
    const puff = 1 + 0.03 * Math.sin(time * 2.2) + 0.13 * clamp(this.heat - 1); for (let i = 1; i < 4; i++) r.s[j.ab[i]] = puff;
    for (let k = 0; k < 2; k++) {
      const s = k ? 1 : -1, wy = g('wy'), wr = g('wr'), amp = fa * (0.62 + 0.12 * run) * live + 0.03;
      const w = (q: number[], d: number, sc: number, rest: number, raise: number) => { const b0 = beat(d), b1 = beat(d + 0.85), b2 = beat(d + 1.6); this.turn(q[0], -s * (wy * sc + rest + b0 * amp * sc), 0.12 * b1 * amp, s * (raise + wr * sc + 0.16 * beat(d - 1.3) * amp)); this.turn(q[1], -s * (wy * 0.3 * sc + 0.4 * b1 * amp - this.jolt.x * 0.3), 0, s * wr * 0.12); this.turn(q[2], -s * (0.5 * b2 * amp - wy * 0.12), 0, 0); };
      w(j.fore[k], 0, 1, -0.16, 0.02 - run * 0.1); w(j.hind[k], 0.55, 0.78, -0.24, -0.02);
      for (let i = 0; i < 3; i++) { const sway = 0.1 * Math.sin(time * 1.9 + i * 1.3 + k), d = g('leg') - sz * 0.6 + sway; this.turn(j.leg[i][k][0], s * 0.1 * sway, d * 0.6 + run * 0.3, 0); this.turn(j.leg[i][k][1], 0, d + run * 0.5 + 0.1 * Math.sin(time * 2.3 + i), 0); }
      const f = j.fore[k][2]; r.point(f, this.a.set(s * 0.9, 2.1, -0.15), this.b); this.world(this.b, this.seg[k].base); r.point(f, this.a.set(s * 1.55, 2.6, -0.2), this.b); this.world(this.b, this.seg[k].tip);
    }
    // dust: spirals into the lamp while it gathers, then two rings run out to the edge of the warned circle
    const gather = A.name === 'windup' && !this.late, blast = A.name === 'attack' && !this.late;
    for (let i = 0; i < MOTES; i++) {
      const q = j.mote[i], second = i & 1, a0 = i / MOTES * 6.283; let R = 0.75 + 0.35 * Math.sin(time * 0.5 + i * 1.9), y = 1.0 + 0.55 * Math.sin(time * 0.6 + i * 2.4), a = a0 + time * 0.35, z = 0.5 + 0.3 * Math.sin(time * 2.3 + i * 1.1);
      if (gather) { const t = clamp(A.t / A.dur), u = frac(t * 2.4 + i * 0.29); R = mix(2.1, 0.2, u); y = mix(0.3, 0.95 + g('py'), u); a += u * 2.6; z = mix(z, 1.5 * Math.sin(u * Math.PI), smooth(0, 0.15, t)); }
      else if (blast) { const t = (A.t - second * 0.28) / 0.3, k = clamp(t); R = mix(0.35, 4, 1 - (1 - k) ** 2); y = mix(1.0, 0.25, k) + 0.25 * Math.sin(k * Math.PI); z = t < 0 ? 0 : 2.6 * (1 - 0.75 * k) * smooth(1.5, 1, t); }
      r.p[q].set(Math.sin(a) * R, y, Math.cos(a) * R); Quaternion.RotationYawPitchRollToRef(time * 2 + i, 0, 0, r.q[q]); r.s[q] = live * z;
    }
    if (A.seq !== this.seq) { this.seq = A.seq; this.spent = 0; } if (A.name === 'windup' && this.late) for (; this.spent < 2 && A.t >= A.dur - [0.7, 0.4][this.spent]; this.spent++) { const f = this.fly[this.spent]; r.point(j.ab[3], this.a.set(0, 0.5, 0.05), f.p); f.v.set(this.spent ? 0.6 : -0.3, 5.6, 6.5); f.t = 0; }
    this.fly.forEach((f, i) => { f.t += dt; f.v.y -= 9 * dt; f.p.addInPlace(this.c.copyFrom(f.v).scaleInPlace(dt)); const q = j.flare[i]; r.p[q].copyFrom(f.p); r.q[q].set(0, 0, 0, 1); r.s[q] = f.t < 0.5 ? smooth(-0.04, 0.06, f.t) * smooth(0.5, 0.25, f.t) * 1.2 : 0; });
  }
}

// ====================================================================================================================
// Oathhusk: the vow is still standing; whoever swore it is not in there any more
// ====================================================================================================================
const PALE0: Col = [0.96, 1, 1], PALE1: Col = [0.42, 0.72, 1], HH: V = [0, 2.1, 0.03], GLAIVE: V = [4, 1.5, 0], LANCE = 5, /** Rest length; posed four times longer, which draws the fire out into streaks. */ LL = 2.4;
const HUSK_SPEC: BipedSpec = {
  hips: 1.27, hipX: 0.135, legs: [0.58, 0.56], shoulder: [0.35, 1.93, -0.01], arms: [0.46, 0.45], spine: 1.41, chest: 1.62, neck: 2.05, fist: 0.09, ankle: 0.12, stepH: 0.1, strideDur: 0.44, off: [-0.5, -0.72, 0.5],
  stance: [{ py: -0.03, pw: 10, cw: 4, cp: 2, Rx: 0.52, Ry: 1.16, Rz: 0.3, Ra: 15, Rb: 82, Rr: 0, Lx: -0.46, Ly: 1.05, Lz: 0.2, La: -10, Lb: -30, oL: 0.45, two: 0, fRx: 0.23, fRz: -0.12, fRw: 26, fLx: -0.19, fLz: 0.16, fLw: -8, heat: 0.8, hp: 5 }],
  clips: {
    // drawn right round behind the shoulder; one cut across, and the same road back 0.3 s later
    'windup:reap': [{ t: 0.42, e: 'out', p: { two: 1, pw: 38, cw: 46, cp: 4, cr: -4, py: -0.12, Rx: 0.4, Ry: 1.56, Rz: -0.1, Ra: 138, Rb: 24, Rr: -90, fRx: 0.32, fRz: -0.3, fRw: 60, fLx: -0.2, fLz: 0.28, heat: 1.2 } }, { t: 1, p: { pw: 46, cw: 54, py: -0.18, Ra: 156, Rb: 28, shake: 0.7, heat: 1.7 } }, { s: 0, e: 'in', p: { pw: -4, cw: 0, cp: 14, py: -0.2, pz: 0.18, Rx: 0.1, Ry: 1.12, Rz: 0.68, Ra: 4, Rb: -5, Rr: -90, shake: 0, fLz: 0.5 } }, { s: 0.17, p: {} }],
    'attack:reap': [{ t: 0.2, e: 'out', p: { two: 1, pw: -42, cw: -46, cp: 12, py: -0.2, pz: 0.2, Rx: -0.28, Ry: 1.2, Rz: 0.42, Ra: -122, Rb: 6, Rr: -90, fLz: 0.5, fRz: -0.24, heat: 1.7 } }, { t: 0.3, p: { Rr: 90, Ra: -134, Rb: 12 } }, { t: 0.546, e: 'in', p: { pw: 0, cw: 0, cp: 16, pz: 0.28, Rx: 0.08, Ry: 1.08, Rz: 0.72, Ra: 0, Rb: -5, Rr: 90, fRz: 0.22, fLz: 0.32 } }, { t: 0.76, e: 'out', p: { pw: 38, cw: 42, Rx: 0.4, Ry: 1.28, Rz: 0.28, Ra: 116, Rb: 6, heat: 1.2 } }, { t: 1, p: { Ra: 122, heat: 1 } }],
    // salutes with the blade, couches it at the hip, and keeps its promise in a straight line
    'windup:vow': [{ t: 0.24, e: 'out', p: { two: 1, pw: 0, cw: 0, cp: -6, py: 0, Rx: 0.08, Ry: 1.52, Rz: 0.36, Ra: 0, Rb: 88, Rr: 0, hp: 14, heat: 1.4, fRx: 0.2, fRz: -0.06, fRw: 14, fLx: -0.2, fLz: 0.06 } }, { t: 0.36, p: { hp: 18 } }, { t: 0.66, e: 'out', p: { pw: 56, cw: 24, cp: 10, py: -0.22, pz: -0.22, Rx: 0.32, Ry: 1.42, Rz: -0.24, Ra: -1, Rb: -3, Rr: 90, hp: 4, fRx: 0.24, fRz: -0.55, fRw: 68, fLx: -0.17, fLz: 0.34, fLw: 0, heat: 1.6 } }, { t: 1, p: { pz: -0.3, py: -0.29, Rz: -0.4, shake: 0.8, heat: 2 } }, { s: 0, e: 'in', p: { two: 0, pw: -20, cw: -32, cp: 24, pp: 10, py: -0.28, pz: 0.34, Rx: 0.1, Ry: 1.4, Rz: 0.95, Ra: 0, Rb: -3, shake: 0, Lx: -0.55, Ly: 1.5, Lz: -0.4, La: -150, Lb: 20, oL: 1, fLz: 0.62, xb: 1 } }, { s: 0.11, p: {} }],
    'attack:vow': [{ t: 0.4, e: 'out', p: { two: 0, pw: -22, cw: -36, cp: 27, pp: 12, py: -0.3, pz: 0.4, Rx: 0.1, Ry: 1.38, Rz: 1.02, Ra: 0, Rb: -3, Rr: 90, Lx: -0.56, Ly: 1.48, Lz: -0.42, La: -150, Lb: 20, oL: 1, fLx: -0.16, fLz: 0.64, fRx: 0.18, fRz: -0.5, heat: 2, xb: 1 } }, { t: 1, p: { cp: 16, pp: 3, pz: 0.22, Rz: 0.8, heat: 1, xb: 0 } }],
    stagger: [{ t: 0.14, e: 'out', p: { two: 0, cp: -24, pp: -8, cw: 18, cr: 9, pz: -0.22, hp: -24, Rx: 0.62, Ry: 1.2, Rz: 0.05, Ra: 70, Rb: 30, Lx: -0.66, Ly: 1.75, Lz: 0.1, La: -60, Lb: 40, oL: 1, fRz: -0.45, fLz: -0.05, heat: 0.35 } }, { t: 0.48, p: { cp: 32, pp: 9, cr: -4, py: -0.34, pz: -0.05, hp: 26, Rx: 0.42, Ry: 1.05, Rz: 0.42, Ra: 10, Rb: 76, Lx: -0.3, Ly: 1.0, Lz: 0.42, La: 0, Lb: 0 } }, { t: 0.8, p: { cp: 28, py: -0.31, heat: 0.6 } }, { t: 1, p: 'stance' }],
    hurt: [{ t: 0.3, e: 'out', p: { cp: -9, cw: 16, pz: -0.08, hp: -10, heat: 0.5 } }, { t: 1, p: 'stance' }],
    death: [{ t: 0.24, e: 'out', p: { two: 1, cp: -12, hp: -16, Rx: 0.06, Ry: 1.5, Rz: 0.45, Ra: 0, Rb: 86, shake: 1.5, heat: 2.2 } }, { t: 0.66, e: 'in', p: { py: -0.7, cp: 18, Ry: 1.05, Rz: 0.5, fRx: 0.18, fRz: -0.4, fLx: -0.17, fLz: 0.3, shake: 0, hp: 18 } }, { t: 1, p: { cp: 36, hp: 40, heat: 0.04 } }],
  } as Record<string, Clip>,
};
interface HJ extends BipedJoints { pa: number[]; tas: number[]; face: number; halo: number; fire: number[]; glaive: number; edge: number; lance: number[]; tab: Sheet; back: Sheet; ribbon: Sheet }
function huskJoints(r: Rig): HJ {
  const b = bipedJoints(r, HUSK_SPEC) as HJ; r.rest[b.head].set(...HH);
  b.pa = [-1, 1].map((k) => r.j('pauldron', b.chest, [0.31 * k, 1.99, 0])); b.tas = [-1, 1].map((k) => r.j('tasset', b.hips, [0.14 * k, 1.33, 0.01])); b.face = r.j('face', b.head, add(HH, [0, 0.12, 0.02])); b.halo = r.j('halo', b.head, add(HH, [0, 0.24, -0.16]));
  b.fire = [r.j('fire', b.spine, [0, 1.42, 0]), ...[0, 1].map((k) => r.j('fire', b.el[k], [0, 0, 0])), ...[0, 1].map((k) => r.j('fire', b.kn[k], [0, 0, 0]))]; [1, 2].forEach((i) => r.rest[b.fire[i]].copyFrom(r.rest[b.el[i - 1]])); [3, 4].forEach((i) => r.rest[b.fire[i]].copyFrom(r.rest[b.kn[i - 3]]));
  b.glaive = r.j('glaive', -1, GLAIVE); b.edge = r.j('edge', -1, GLAIVE); b.lance = Array.from({ length: LANCE }, (_, i) => r.j('lance', -1, [8, 1.3, i / (LANCE - 1) * LL]));
  b.ribbon = new Sheet(r, 1, 6, b.glaive, (_i, k) => [GLAIVE[0], GLAIVE[1] + 0.98 - k * 0.088, 0.03], [], 'ribbon'); b.ribbon.gravity = 5; b.ribbon.wind = 1.8; b.ribbon.drag = 2.4;
  const legs = [0, 1].flatMap((k) => [{ a: b.th[k], b: b.kn[k], r: 0.12 }, { a: b.kn[k], b: b.an[k], r: 0.1 }]);
  b.tab = new Sheet(r, 3, 7, b.hips, (i, k) => [(i - 1) * 0.15, 1.34 - k * 0.155, 0.175 + k * 0.008], legs, 'tabard'); b.tab.stiff = 1.4; b.tab.wind = 1.1; b.tab.drag = 2.2;
  b.back = new Sheet(r, 4, 7, b.hips, (i, k) => [(i - 1.5) * (0.13 + 0.014 * k), 1.36 - k * 0.165, -0.17 - k * 0.018], legs, 'train'); b.back.stiff = 1.2; b.back.wind = 1.3; b.back.drag = 2.4;
  return b;
}
/** Closed gauntlet round a grip along local Z; the plain cousin of `hand` for a figure this size. */
function gauntlet(c: Clay, [x, y, z]: V, g: number, bw: number, b1: number, b2: number, palm: Col, plate: Col, edge: Col) {
  const w = g * 0.62, o = { pow: 3, seg: 5, rings: 1, cap: 'flat' as const, straight: true };
  c.loft([[x + 0.01, y + 0.03, z], [x + 0.03, y - g * 0.95, z]], { ...o, rx: [g * 0.36, g * 0.28], rf: [g * 0.5, w], seg: 8, rings: 2, col: palm, bone: bw });
  c.shell((u, v) => [x + g * (0.44 + 0.12 * (1 - u * u)) + 0.012, y + 0.02 - v * g * 0.95, z + u * w * 1.08], { nu: 2, nv: 1, th: 0.016, trim: 0, bevel: 0.006, col: plate, edgeCol: edge, out: [1, 0, 0], bone: bw });
  for (let i = 0; i < 4; i++) { const f = z + (i - 1.5) * w * 0.5, r = g * 0.17; c.loft([[x + 0.036, y - g * 0.82, f], [x + 0.03, y - g * 1.28, f], [x - 0.012, y - g * 1.52, f]], { ...o, rings: 2, rx: r * 1.08, col: plate, bone: b1 }); c.loft([[x, y - g * 1.52, f], [x - 0.06, y - g * 1.42, f], [x - 0.066, y - g * 1.05, f]], { ...o, rings: 2, rx: [r, r, r * 0.65], col: palm, bone: b2 }); }
  c.loft([[x - 0.01, y - g * 0.35, z + w * 0.8], [x - 0.055, y - g * 0.75, z + w * 1.15], [x - 0.05, y - g * 1.1, z + w * 0.9]], { ...o, rings: 3, rx: [g * 0.2, g * 0.18, g * 0.12], col: plate, bone: bw });
}
function huskSculpt(c: Clay, R: Rig, j: HJ) {
  c.lod = 0.62;
  const STEEL = hex('#a9b0c4'), STEEL2 = hex('#767d94'), GOLD = hex('#d8b070'), DEEP = hex('#1a1c2c'), CLOTH = hex('#5f74b4'), WORN = hex('#2c3260'), LINEN = hex('#d8d2c4'), rest = (i: number): V => [R.rest[i].x, R.rest[i].y, R.rest[i].z];
  const pl: Partial<PlateOpts> = { col: STEEL, trimCol: GOLD, edgeCol: hex('#e8cf98'), backCol: DEEP, cell: 0, th: 0.018, trim: 0.013, trimH: 0.006, bevel: 0.006 }, dk: Partial<PlateOpts> = { ...pl, col: STEEL2, trim: 0, edgeCol: STEEL }, P = (o: PlateOpts, base = pl) => c.plate({ ...base, ...o } as PlateOpts), F = { layer: 'flame' }, F6 = { ...F, rings: 5, seg: 6 };
  c.set({ layer: 'body', cell: 0, bone: j.chest });
  // cuirass: an open shell, keeled, with the oath engraved on it
  const cw = (v: number) => mix(0.21, 0.255, smooth(0, 0.3, v)) * (1 - 0.34 * smooth(0.35, 1, v)), cz = (v: number) => mix(0.13, 0.185, smooth(0, 0.35, v)) * (1 - 0.26 * smooth(0.45, 1, v));
  c.shell((u, v) => { const a = u * 1.62, k = 1 - Math.abs(u); return [Math.sin(a) * cw(v), mix(1.99, 1.53, v) - 0.07 * k * v - 0.045 * k * (1 - v) * 2, 0.01 + Math.cos(a) * (cz(v) + 0.045 * k * k)]; }, { ...pl, cell: 1, nu: 18, nv: 9, out: [0, 0, 1] });
  c.shell((u, v) => { const a = Math.PI + u * 1.56; return [Math.sin(a) * cw(v) * 1.02, mix(2.0, 1.55, v), 0.0 + Math.cos(a) * cz(v) * 1.04]; }, { ...dk, nu: 12, nv: 6, out: [0, 0, -1] });
  P({ path: [[0, 2.115, 0.005], [0, 1.99, 0.0]], rx: [0.125, 0.2], rz: [0.12, 0.155], ang: 2.75, nu: 18, nv: 3, tip: 0.5, tipT: 0.25, sides: { s: false } });
  c.set({ bone: j.chest }); c.onto([0, 1.86, 0.238], [0, 0.08, 1], () => { c.loft([[0, 0, 0], [0, 0, 0.02]], { rx: [0.05, 0.04], seg: 12, rings: 1, front: [0, 1, 0], cap: 'flat', col: GOLD }); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; c.horn([[Math.sin(a) * 0.04, Math.cos(a) * 0.04, 0.01], [Math.sin(a) * (i % 2 ? 0.075 : 0.105), Math.cos(a) * (i % 2 ? 0.075 : 0.105), 0.006]], 0.013, { rings: 2, seg: 4, col: GOLD }); } });
  c.lod = 0.42;
  // faulds, with the fire showing between cuirass and belt
  for (let i = 0; i < 3; i++) P({ path: [[0, 1.41 - i * 0.055, 0], [0, 1.33 - i * 0.055, 0]], rx: [0.18 + i * 0.016, 0.196 + i * 0.016], rz: [0.142 + i * 0.012, 0.156 + i * 0.012], ang: 3.0, tip: 0.25, nu: 16, nv: 1, sides: { t: false, s: false }, bone: j.hips }, i % 2 ? dk : pl);
  c.set({ bone: j.hips }); c.loft([[0, 1.335, 0], [0, 1.385, 0]], { rx: 0.215, rf: 0.172, seg: 20, rings: 1, col: hex('#6a4a3c'), cap: 'none' }); c.onto([0, 1.358, 0.175], [0, 0, 1], () => c.loft([[0, 0, 0], [0, 0, 0.022]], { rx: [0.05, 0.042], rf: [0.036, 0.03], facets: 6, rings: 1, front: [0, 1, 0], cap: 'flat', col: GOLD }));
  // helm: tall, narrow, one dark slit in the shape of a keyhole cross; nothing behind it but light
  c.frame(HH, [1, 0, 0], [0, 1, 0], [0, 0, 1], () => {
    c.lod = 0.62; c.set({ bone: j.head, cell: 0 }); const R1 = (v: number) => 0.128 * (1 - (1 - Math.min(1, v * 1.5)) ** 2.6) ** 0.5 * (1 - 0.14 * smooth(0.6, 1, v));
    c.both(() => c.shell((u, v) => { const q = u * 0.5 + 0.5, slot = 0.1 + 0.42 * Math.exp(-(((v - 0.42) / 0.09) ** 2)) + 0.06 * smooth(0.6, 0.95, v), a = slot + q * (Math.PI - slot), r = R1(v) + 0.004, y = 0.42 - v * 0.46 - 0.1 * (1 - q) ** 2 * smooth(0.5, 1, v); return [Math.sin(a) * r, y, Math.cos(a) * r * (1.12 + 0.3 * (1 - q) ** 3 * smooth(0.15, 0.5, v))]; }, { ...pl, nu: 14, nv: 14, trim: 0.011, out: [1, 0, 0.2] }));
    for (let i = 0; i < 7; i++) { const a = 0.55 + i * 0.36; c.horn([[Math.sin(a - 1.6) * 0.0, 0.3 + Math.sin(a) * 0.125, 0.02 - Math.cos(a) * -0.135], [0, 0.32 + Math.sin(a) * 0.17, 0.02 + Math.cos(a) * 0.185]], 0.017, { rings: 2, seg: 4, col: GOLD }); }
    // sun-disc behind the helm, a third of its rays broken away
    c.lod = 0.36; c.set({ bone: j.halo }); const cy = 0.24, cz0 = -0.17, ring: V[] = []; for (let i = 0; i <= 28; i++) { const a = -2.35 + i / 28 * 4.7; ring.push([Math.sin(a) * 0.235, cy + Math.cos(a) * 0.235, cz0]); } c.loft(ring, { rx: 0.013, rf: 0.016, seg: 6, rings: 34, col: GOLD, noAO: true });
    for (let i = 0; i < 13; i++) { const a = (i - 6) * 0.375, l = [0.07, 0.15, 0.09, 0.19, 0.1, 0.22, 0.27, 0.22, 0.05, 0.19, 0.035, 0.06, 0.02][i], s = Math.sin(a), k = Math.cos(a); c.loft([[s * 0.225, cy + k * 0.225, cz0], [s * (0.24 + l * 0.35), cy + k * (0.24 + l * 0.35), cz0], [s * (0.24 + l), cy + k * (0.24 + l), cz0 - 0.015]], { rx: l < 0.08 ? [0.02, 0.022, 0.014] : [0.02, 0.026, 0.002], rf: [0.01, 0.011, 0.002], seg: 6, rings: 2, cap: 'flat', col: i % 2 ? GOLD : STEEL, noAO: true }); }
    // the tenant
    c.set({ bone: j.face }); c.lod = 1; c.flame([0, -0.13, -0.05], [0, 0.42, -0.04], 0.075, mixC(PALE1, [0.05, 0.1, 0.3], 0.45), mixC(PALE1, [0.03, 0.05, 0.2], 0.5), { ...F, rings: 7, seg: 7 });
    for (const s of [-1, 1]) { c.loft([[0.014 * s, 0.212, 0.118], [0.032 * s, 0.226, 0.124], [0.054 * s, 0.247, 0.112]], { rx: [0.003, 0.0125, 0.002], rf: [0.002, 0.008, 0.002], seg: 8, rings: 6, cap: 'none', layer: 'flame', noAO: true, front: [0, 0, 1], col: [1, 1, 1, 0.02] }); c.flame([0.04 * s, 0.235, 0.118], [0.105 * s, 0.36, 0.16], 0.016, PALE0, PALE1, { ...F, rings: 6, seg: 6 }); }
    c.flame([0.0, 0.3, -0.08], [0, 0.74, -0.2], 0.075, PALE0, PALE1, F6); c.flame([0.05, 0.3, -0.06], [0.11, 0.6, -0.17], 0.05, PALE0, PALE1, F6);
  });
  c.set({ bone: j.fire[0] }); for (const [x, z, h] of [[0, 0, 0.42], [0.13, 0.05, 0.34], [-0.13, 0.05, 0.36], [0, 0.13, 0.3], [0.05, -0.13, 0.34]]) c.flame([x, 1.34, z], [x * 1.05, 1.34 + h, z * 1.15], 0.1, PALE0, PALE1, F6); c.lod = 0.36;
  c.both((k, s) => {
    const m = (i: number): V => flip(rest(i), s), th = m(j.th[k]), kn = m(j.kn[k]), an = m(j.an[k]), sh = m(j.sh[k]), el = m(j.el[k]), wr = m(j.wr[k]), J = (at: V, r: number, h: number, b: number) => { for (let i = 0; i < 2; i++) c.flame(add(at, [0.02 * (i ? -1 : 1), -r * 0.8, 0]), add(at, [0.05 * (i ? -1 : 1), h, -0.03]), r, PALE0, PALE1, { ...F, rings: 14, seg: 14, bone: b }); };
    J(el, 0.08, 0.17, j.fire[1 + k]); J(kn, 0.08, 0.25, j.fire[3 + k]); J(add(sh, [-0.05, 0.02, -0.03]), 0.085, 0.27, j.chest);
    // leg plates, closed all round and hollow
    c.set({ bone: j.th[k] }); c.limb(th, kn, [0, 0, 1], (L) => { P({ path: [[0, -0.06 * L, 0], [0, -0.84 * L, 0]], rx: [0.108, 0.078], rz: [0.112, 0.085], ang: 3.05, keel: 0.02, nu: 14, nv: 3, sides: { s: false } }); });
    c.set({ bone: j.kn[k] }); c.limb(add(kn, [0, 0.07, 0]), add(kn, [0, -0.12, 0]), [0, 0, 1], () => P({ path: [[0, 0.05, 0.02], [0, -0.07, 0.03], [0, -0.19, 0.015]], rx: [0.05, 0.085, 0.05], rz: [0.055, 0.1, 0.07], ang: [0.8, 1.5, 0.7], keel: 0.045, tip: 0.2, tipT: 0.5, nu: 8, nv: 5 }));
    c.limb(add(kn, [0, -0.12, 0]), an, [0, 0, 1], (L) => P({ path: [[0, 0, 0], [0, -L * 0.35, -0.012], [0, -L, 0]], rx: [0.074, 0.086, 0.056], rz: [0.08, 0.098, 0.066], ang: 3.05, keel: 0.03, nu: 14, nv: 5, tipT: 0.15, sides: { s: false } }));
    c.set({ bone: j.an[k] }); const f = an[0]; c.loft([[f, 0.075, -0.09], [f, 0.075, 0.02], [f, 0.045, 0.14], [f, 0.02, 0.28]], { rx: [0.045, 0.06, 0.056, 0.012], rf: [0.06, 0.075, 0.04, 0.012], rb: [0.074, 0.074, 0.044, 0.018], front: [0, 1, 0], pow: 2.5, seg: 11, rings: 8, col: STEEL2 });
    for (let i = 0; i < 2; i++) c.shell((u, v) => { const z = 0.13 - i * 0.075 + v * 0.085, a = u * 1.45, r = 0.052 + i * 0.013; return [f + Math.sin(a) * (0.058 + i * 0.004), 0.022 + Math.cos(a) * r, z - 0.03 + (1 - Math.abs(u)) * 0.05]; }, { ...pl, nu: 6, nv: 1, out: [0, 1, 0], trim: 0 });
    // tassets
    for (const [yaw, L, w] of [[0.95, 0.4, 0.42], [1.75, 0.46, 0.4]]) P({ path: [[0, 1.35, 0], [0.02, 1.35 - L, 0]], rx: [0.215, 0.275], rz: [0.18, 0.235], ang: [w, w * 0.62], yaw, tip: 0.2, keel: 0.018, nu: 4, nv: 3, bone: j.tas[k] }, yaw > 1.5 ? dk : pl);
    // arms
    c.set({ bone: j.sh[k] }); c.limb(sh, el, [0, 0, 1], (L) => P({ path: [[0, -0.1 * L, 0], [0, -0.82 * L, 0]], rx: [0.088, 0.066], rz: [0.088, 0.066], ang: 3.05, yaw: 1.2, nu: 12, nv: 2, sides: { s: false } }, dk));
    c.set({ bone: j.el[k] }); c.onto(add(el, [0.015, 0, -0.02]), [0.6, 0.1, -1], () => c.shell((u, v) => { const a = u * 1.3, b = (v - 0.5) * 2.4; return [Math.sin(a) * Math.cos(b) * 0.08, -Math.sin(b) * 0.088, Math.cos(a) * Math.cos(b) * 0.082 - 0.01]; }, { ...pl, nu: 6, nv: 4 }));
    c.limb(el, wr, [0, 0, 1], (L) => P({ path: [[0, -0.16 * L, 0], [0, -0.36 * L, 0], [0, -0.94 * L, 0]], rx: [0.074, 0.082, 0.052], rz: [0.074, 0.082, 0.052], ang: 3.05, yaw: 1.4, keel: 0.02, tipT: 0.35, nu: 13, nv: 4, sides: { s: false } }));
    gauntlet(c, wr, 0.09, j.wr[k], j.f1[k], j.f2[k], STEEL2, STEEL, GOLD);
    // pauldrons: three broad lames like folded wings
    const pc: V = [0.31, 1.93, -0.01], lame = (p0: number, p1: number, r0: number, r1: number, up: number, base: Partial<PlateOpts>, bone: number) => c.shell((u, v) => { const g = mix(p0, p1, v) * Math.PI / 180, r = mix(r0, r1, v * v), t = u * 1.6, e = 1 - u * u; return [pc[0] + Math.sin(g) * Math.cos(t) * r * 1.05 + up * v * v * e * 0.6, pc[1] + Math.cos(g) * r + up * v * v * e, pc[2] + Math.sin(g) * Math.sin(t) * r]; }, { ...base, nu: 10, nv: 3, out: [0.7, 0.7, 0], bone } as PlateOpts);
    lame(76, 122, 0.135, 0.17, 0, dk, j.sh[k]); lame(44, 98, 0.15, 0.2, 0.02, pl, j.pa[k]); if (k) { lame(4, 62, 0.165, 0.235, 0.07, pl, j.pa[k]); c.rivet([0.45, 2.06, 0.02], [0.7, 0.7, 0.2], 0.022, { col: GOLD, bone: j.pa[k] }); } else lame(16, 58, 0.165, 0.2, 0.02, dk, j.pa[k]);
  });
  // cloth, torn at different lengths
  c.lod = 0.68;
  const torn = (seed: number, jag: number) => (u: number) => 1 - jag * (0.2 + 0.8 * Math.abs(frac(u * 2.4 + seed) - 0.5) * 2) * (0.6 + 0.4 * noise(u * 7, seed, 0)), rag = { th: 0.01, trim: 0, bevel: 0.003, layer: 'soft', cell: 0, upright: true, noAO: true, backCol: WORN, edgeCol: hex('#8a86a0') } as Partial<PlateOpts>;
  const t0 = torn(0.3, 0.3), t1 = torn(0.75, 0.42), dye = (_u: number, v: number): Col => mixC(CLOTH, WORN, smooth(0.45, 1, v));
  c.shell((u, v) => { const vv = v * t0(u); return [u * 0.158, 1.34 - vv * 0.93, 0.186 + 0.008 * vv * 6 + 0.012 * Math.sin(u * 8) * vv]; }, { ...rag, cell: 1, nu: 14, nv: 14, col: [1, 1, 1], bone: (p) => j.tab.bind(p[0] / 0.3 + 0.5, (1.34 - p[1]) / 0.93) } as PlateOpts);
  c.shell((u, v) => { const vv = v * t1(u); return [u * (0.195 + 0.075 * vv), 1.36 - vv * 0.99, -0.18 - 0.108 * vv + 0.02 * Math.sin(u * 11) * (0.3 + vv)]; }, { ...rag, nu: 20, nv: 13, col: dye, out: [0, 0, -1], bone: (p) => { const v = (1.36 - p[1]) / 0.99; return j.back.bind(p[0] / (0.39 + 0.084 * clamp(v)) + 0.5, v); } } as PlateOpts);
  // glaive
  c.lod = 0.6;
  c.frame(GLAIVE, [1, 0, 0], [0, 1, 0], [0, 0, 1], () => {
    const M = { noAO: true, layer: 'body', cell: 0 }; c.set({ bone: j.glaive });
    c.loft([[0, -1.02, 0], [0, 1.02, 0]], { rx: 0.021, seg: 7, rings: 2, ...M, cell: 3, col: hex('#5a4660') }); for (const y of [-0.62, -0.18, 0.22, 0.66]) c.loft([[0, y - 0.025, 0], [0, y + 0.025, 0]], { rx: 0.028, seg: 8, rings: 1, cap: 'flat', ...M, col: GOLD }); c.horn([[0, -0.98, 0], [0, -1.08, 0], [0, -1.22, 0]], 0.034, { ...M, facets: 4, col: STEEL });
    c.loft([[0, 0.94, 0], [0, 1.02, 0], [0, 1.12, 0]], { rx: [0.026, 0.05, 0.03], rf: [0.026, 0.036, 0.026], seg: 10, rings: 5, ...M, col: GOLD });
    const st: [number, number, number, number][] = []; for (let i = 0; i <= 18; i++) { const t = i / 18, bend = -0.2 * t * t * t, w = 0.155 * Math.sin(Math.min(1, 0.22 + t * 0.62) * Math.PI) * (1 - t ** 5) + 0.004; st.push([1.06 + t * 0.92, bend - 0.03 - 0.02 * (1 - t), bend + w + 0.012 * noise(i * 0.9, 2, 0), 0.02 * (1 - 0.6 * t) * (t > 0.94 ? 0.4 : 1)]); } c.blade(st, { ...M, cell: 2, upright: true, col: hex('#c8d2ea'), edgeCol: [1.1, 1.12, 1.15], fuller: 0.2 });
    c.horn([[-0.02, 1.12, 0], [-0.12, 1.16, 0], [-0.17, 1.3, 0]], 0.03, { ...M, col: GOLD }); c.horn([[0.02, 1.07, 0], [0.12, 1.02, 0], [0.16, 0.92, 0]], 0.026, { ...M, col: GOLD });
    for (const [q, L] of [[0, 1], [1, 0.72]]) c.shell((u, v) => { const w = 0.03 * (1 - 0.6 * v ** 3); return [u * w + q * 0.02, 0.98 - v * 0.44 * L, 0.03 + q * 0.012]; }, { ...rag, nu: 2, nv: 7, col: (_u: number, v: number) => mixC(LINEN, CLOTH, smooth(0.5, 1, v)), bone: (p) => j.ribbon.bind(0.5, (GLAIVE[1] + 0.98 - p[1]) / 0.44) } as PlateOpts);
    c.set({ bone: j.edge }); for (let i = 0; i < 5; i++) { const y = 1.12 + i * 0.17, x = 0.1 - 0.2 * (i / 5) ** 3; c.flame([x, y, 0], [x + 0.1, y + 0.3, i % 2 ? 0.04 : -0.04], 0.065, PALE0, PALE1, F); }
  });
  // the vow itself: a spear of pale fire, laid out along the whole warned line
  const lb: Bind = (p) => { const t = clamp(p[2] / LL) * (LANCE - 1), i = Math.min(LANCE - 2, Math.floor(t)); return [j.lance[i], 1 - t + i, j.lance[i + 1], t - i]; };
  for (const [x, y, r, a] of [[0.05, 0.05, 0.22, 0.72], [-0.05, -0.04, 0.2, 0.76], [0, 0, 0.13, 0.02]]) c.loft([[8 + x * 0.3, 1.3, 0], [8 + x, 1.3 + y, LL * 0.35], [8 + x, 1.3 + y, LL * 0.72], [8 + x * 0.5, 1.3 + y * 0.5, LL * 0.9], [8, 1.3, LL]], { rx: [0.02, r * 0.6, r * 0.9, r, 0.004], seg: 8, rings: 18, cap: 'none', layer: 'flame', noAO: true, bone: lb, col: (_u, v) => [...mixC(PALE1, PALE0, a < 0.1 ? 1 : v * 0.5).slice(0, 3), a + (a < 0.1 ? 0.25 : 0.1) * (1 - v)] as Col });
  c.occlude(0.045, 0.5, [0.45, 0.5, 0.85]);
}
/** Fine engraving: rays from the breastbone and lines of small script. */
const oath = (ground: Paint, ink: string, w: number): Paint => (c, s, r) => {
  ground(c, s, r); c.strokeStyle = ink; c.lineCap = 'round'; c.lineWidth = s * w;
  for (let i = -5; i <= 5; i++) { const a = i * 0.26; c.beginPath(); c.moveTo(s * (0.5 + Math.sin(a) * 0.2), s * (0.3 + Math.cos(a) * 0.16)); c.lineTo(s * (0.5 + Math.sin(a) * (i % 2 ? 0.34 : 0.44)), s * (0.3 + Math.cos(a) * (i % 2 ? 0.34 : 0.5))); c.stroke(); }
  for (let y = 0; y < 3; y++) for (let x = 0; x < 16; x++) { const X = s * (0.1 + x * 0.053), Y = s * (0.86 + y * 0.04); if (r() < 0.2) continue; c.beginPath(); c.moveTo(X, Y); c.lineTo(X + s * 0.02 * r(), Y - s * 0.02); c.lineTo(X + s * 0.024, Y + s * 0.006 * r()); c.stroke(); }
};
/** Tabard: faded blue with a pale border and a keyhole sun. */
const banner: Paint = (c, s, r) => {
  cloth(c, s, r); c.globalCompositeOperation = 'multiply'; const g = c.createLinearGradient(0, 0, 0, s); g.addColorStop(0, '#fff6e4'); g.addColorStop(0.55, '#e4dcd6'); g.addColorStop(0.8, '#9a9ab8'); g.addColorStop(1, '#4a4c78'); c.fillStyle = g; c.fillRect(0, 0, s, s); c.globalCompositeOperation = 'source-over';
  const X = s * 0.5, Y = s * 0.36, pale = 'rgba(44,66,150,.92)'; c.strokeStyle = c.fillStyle = pale; c.lineWidth = s * 0.018; c.beginPath(); c.arc(X, Y, s * 0.15, 0, 7); c.stroke(); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, R = i % 2 ? 0.25 : 0.32; c.beginPath(); c.moveTo(X + Math.sin(a - 0.1) * s * 0.18, Y + Math.cos(a - 0.1) * s * 0.18); c.lineTo(X + Math.sin(a) * s * R, Y + Math.cos(a) * s * R); c.lineTo(X + Math.sin(a + 0.1) * s * 0.18, Y + Math.cos(a + 0.1) * s * 0.18); c.fill(); }
  c.beginPath(); c.arc(X, Y - s * 0.03, s * 0.05, 0, 7); c.fill(); c.beginPath(); c.moveTo(X - s * 0.02, Y); c.lineTo(X + s * 0.02, Y); c.lineTo(X + s * 0.045, Y + s * 0.1); c.lineTo(X - s * 0.045, Y + s * 0.1); c.fill();
  mottle(26, '90,80,100', '255,250,240', 0.18)(c, s, r); strokes(70, '80,76,110', '220,226,255', 0.2, [0.3, 0.9], 0.006, [1.45, 1.7])(c, s, r);
};
const plateArt: Paint = seq(fill('#b8bac4'), mottle(46, '50,50,80', '245,248,255', 0.28), strokes(60, '40,40,70', '250,252,255', 0.35, [0.03, 0.16], 0.004, [-0.8, 0.4], 0.6), mottle(10, '110,140,130', '150,170,160', 0.25), rimWear(0.04, 0.12));
const HUSK_LOOK: Look = { glow: '#ffffff', surf: (s) => ({
  body: { rough: 0.32, metal: 0.55, rim: 0.8, map: atlas(s, 'ohA', 1024, [plateArt, oath(plateArt, 'rgba(60,56,84,.85)', 0.009), seq(fill('#d4d8e4'), mottle(20, '90,100,150', '255,255,255', 0.2), strokes(50, '90,100,140', '255,255,255', 0.16, [0.1, 0.5], 0.003, [1.3, 1.8])), seq(fill('#b4aab4'), strokes(120, '50,34,50', '240,226,236', 0.25, [0.3, 1], 0.006, [1.5, 1.64]))]), heat: atlas(s, 'ohH', 512, [black, oath(black, '#8fd0ff', 0.007), black, black]), bump: atlasBump(s, 'ohB', 512, [metalH, oath(flat, '#303030', 0.009), flat, flat], 0.7) },
  soft: { rough: 0.92, metal: 0, rim: 0.6, map: atlas(s, 'ohS', 1024, [cloth, banner]), bump: atlasBump(s, 'ohSB', 512, [clothH, clothH], 0.6) } }) };
const UPRIGHT = Quaternion.Identity(), DOWNW = new Vector3(0, -1, 0), AHEAD = new Vector3(0, 0, 1);
class Oathhusk extends Biped {
  height = 2.5; private j: HJ; private late = false; private act = { name: 'idle', t: 0, dur: 1, seq: 0 } as Entity['action']; private twin = {} as Entity; private level = false; private lagP = [0, 0]; private A = vec(); private B = vec(); private D = vec(); private seg = [{ base: vec(), tip: vec(), color: '#a8d8ff' }];
  constructor(stage: Stage) { const r = new Rig(), j = huskJoints(r); super(stage, 'oathhusk', r, HUSK_LOOK, HUSK_SPEC); this.j = this.J = j; this.sheets.push(j.tab, j.back, j.ribbon); this.assemble((c) => huskSculpt(c, r, j)); if (this.flameM) this.flameM.disableDepthWrite = true; } // eaten-away outer fire must not hide the core
  /** The shared biped keeps its feet as heights above flat ground; while it runs, give each foot the ground under it. */
  protected override world(p: Vector3, out: Vector3) { const y = p.y * this.size; super.world(p, out); if (this.level) out.y = y; return out; }
  protected override local(p: Vector3, out: Vector3) { const y = this.level ? (p.y + groundAt(p.x, p.z) - this.root.position.y) / this.size : NaN; super.local(p, out); if (this.level) out.y = y; return out; }
  protected override pose(e: Entity, dt: number, time: number) {
    this.late = second(e, this.late); Object.assign(this.act, e.action); if (e.action.variant === 'swipe') this.act.variant = this.late ? 'vow' : 'reap'; Object.assign(this.twin, e); this.twin.action = this.act;
    this.level = true; super.pose(this.twin, dt, time); this.level = false;
  }
  protected extra(_e: Entity, dt: number, time: number) {
    const { rig: r, j } = this, live = clamp(this.heat * 3), pulse = (k: number) => live * (0.88 + 0.14 * noise(time * 5, k * 3, 0) + 0.32 * clamp(this.heat - 1, 0, 1.4));
    this.wield(j.glaive, 1); r.p[j.edge].copyFrom(r.p[j.glaive]); r.q[j.edge].copyFrom(r.q[j.glaive]); r.s[j.edge] = live * smooth(0.95, 1.5, this.heat);
    // pieces hang in the fire rather than on a body: helm, halo and shoulders each drift a little on their own
    r.p[j.head].y += 0.012 * Math.sin(time * 1.6); r.follow(j.face); r.s[j.face] = pulse(0); r.lq[j.halo].set(0, 0, Math.sin(0.03 * Math.sin(time * 0.7)), 1).normalize(); r.fk(j.halo); r.p[j.halo].y += 0.015 * Math.sin(time * 1.6 - 0.9);
    j.fire.forEach((q, i) => { r.follow(q); Quaternion.SlerpToRef(r.q[q], UPRIGHT, 0.85, r.q[q]); r.s[q] = pulse(i + 1); });
    for (let k = 0; k < 2; k++) {
      const s = k ? 1 : -1; r.rest[j.el[k]].subtractToRef(r.rest[j.sh[k]], this.A).normalize(); r.p[j.el[k]].subtractToRef(r.p[j.sh[k]], this.B).normalize(); this.A.rotateByQuaternionToRef(r.q[j.chest], this.A);
      const t = (this.lagP[k] += (clamp(this.B.y - this.A.y, 0, 1.6) * 0.42 - this.lagP[k]) * Math.min(1, dt * 12)); r.lq[j.pa[k]].set(0, 0, Math.sin(s * t / 2), Math.cos(s * t / 2)); r.fk(j.pa[k]); r.p[j.pa[k]].y += t * 0.04 + 0.008 * Math.sin(time * 1.6 + 1 + k);
      r.p[j.kn[k]].subtractToRef(r.p[j.th[k]], this.A).normalize(); this.B.set(s * 0.08, -1, 0.04).rotateByQuaternionToRef(r.q[j.hips], this.B); Vector3.LerpToRef(this.B, this.A, this.A.z > 0 ? 0.75 : 0.3, this.A); this.B.set(0, 0, 1).rotateByQuaternionToRef(r.q[j.hips], this.B); aim(DOWNW, AHEAD, this.A, this.B, r.q[j.tas[k]]); r.place(j.tas[k]);
    }
    const x = clamp(this.ch('xb')); this.A.copyFrom(this.dirR).scaleInPlace(1.5).addInPlace(this.gripR);
    for (let i = 0; i < LANCE; i++) { const f = i / (LANCE - 1), q = j.lance[i]; this.D.set(this.A.x * (1 - f), mix(this.A.y, 1.05, f), mix(this.A.z, 12 - 0.2, f * smooth(0, 0.8, x))); r.p[q].copyFrom(this.D); r.q[q].set(0, 0, 0, 1); r.s[q] = x > 0.02 ? live * smooth(0, 0.6, x) * (1 + 0.2 * Math.sin(time * 40 + i * 2)) : 0; }
  }
  blades() { const s = this.seg[0]; this.world(this.A.copyFrom(this.dirR).scaleInPlace(1.05).addInPlace(this.gripR), s.base); this.world(this.A.copyFrom(this.dirR).scaleInPlace(1.95).addInPlace(this.gripR), s.tip); return this.seg; }
}
export const WILD = { cragstag: Cragstag, lanternmoth: Lanternmoth, oathhusk: Oathhusk };
