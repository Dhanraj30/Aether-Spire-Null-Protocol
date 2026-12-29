import { Quaternion, Vector3 } from '@babylonjs/core';
import type { Entity } from '../core/types';
import type { Stage } from '../render/stage';
import { Biped, bipedJoints, BipedJoints, BipedSpec, Clip } from './monsters-biped';
import { black, cloth, clothH, cracks, fill, flat, leather, mail, mottle, ramp, rimWear, seq, strokes } from './monsters-paint';
import { hand, hinge } from './monsters-parts';
import { aim, Look, Rig, Sheet } from './monsters-rig';
import { add, atlas, atlasBump, Bind, clamp, Clay, Col, hex, mix, mixC, noise, norm, Paint, PlateOpts, rng, smooth, V } from './sculpt';

/** Abyssal Greatsword Sentinel: a hollow obsidian knight. A flame stands where the face should be. */
const OBS = hex('#5a5870'), OBS2 = hex('#45435a'), SILVER = hex('#e8e8f6'), PALE = hex('#ffffff', 1.1), LINING = hex('#8a1c30'), MANTLE = hex('#8c1626'), SUIT = hex('#4a465a');
const FL0 = [0.92, 0.98, 1] as Col, FL1 = [0.22, 0.5, 1] as Col, VI0 = [0.92, 0.7, 1] as Col, VI1 = [0.42, 0.12, 0.95] as Col;

const SPEC: BipedSpec = {
  hips: 2.28, hipX: 0.23, legs: [1.06, 1.0], shoulder: [0.6, 3.46, -0.02], arms: [0.92, 0.88], spine: 2.5, chest: 2.92, neck: 3.72, fist: 0.15, ankle: 0.2,
  stepH: 0.16, strideDur: 0.5, off: [-0.42, -0.56, 0.4],
  stance: [
    { py: -0.06, pw: 14, cp: 2, cw: 4, Rx: 0.95, Ry: 2.12, Rz: 0.42, Ra: 52, Rb: -34, Rr: 0, Lx: -0.86, Ly: 2.0, Lz: 0.32, La: -10, Lb: -25, Lr: 0, oL: 0.45, two: 0, fRx: 0.42, fRz: -0.24, fRw: 30, fLx: -0.34, fLz: 0.3, fLw: -8, heat: 0.75, hp: 6 },
    { py: -0.14, cp: 8, Rx: 0.98, Ry: 2.2, Rz: 0.5, Rb: -30, oL: 0.8, Lx: -0.98, Ly: 2.25, Lz: 0.45, Lb: 10, fRx: 0.5, fRz: -0.35, heat: 1 },
    { py: -0.26, cp: 14, pp: 4, Rx: 1.02, Ry: 2.3, Rz: 0.2, Ra: 100, Rb: 8, Rr: -60, Lx: -0.8, Ly: 2.5, Lz: 0.85, La: -20, Lb: 50, oL: 1, fRx: 0.58, fRz: -0.5, fLz: 0.42, heat: 1.3, hp: 0 },
  ],
  clips: {
    // two linked cuts: right to left on the hit, back again 0.34 s later
    'windup:greatcut': [
      { t: 0.42, e: 'out', p: { two: 1, pw: 40, cw: 50, cp: 4, cr: -4, py: -0.2, Rx: 0.75, Ry: 2.95, Rz: -0.25, Ra: 140, Rb: 26, Rr: -90, fRx: 0.55, fRz: -0.5, fRw: 60, fLx: -0.36, fLz: 0.5, heat: 1.1, xb: 0.5 } },
      { t: 1, p: { pw: 48, cw: 58, py: -0.3, Ra: 160, Rb: 30, shake: 0.8, heat: 1.6, xb: 1 } }, { s: 0, e: 'in', p: { pw: -4, cw: 0, cp: 14, py: -0.34, pz: 0.25, Rx: 0.2, Ry: 2.0, Rz: 1.3, Ra: 4, Rb: -8, Rr: -90, shake: 0, fLz: 0.85 } }, { s: 0.18, p: {} }],
    'attack:greatcut': [
      { t: 0.2, e: 'out', p: { two: 1, pw: -44, cw: -48, cp: 12, py: -0.36, pz: 0.28, Rx: -0.5, Ry: 2.2, Rz: 0.75, Ra: -125, Rb: 8, Rr: -90, fLz: 0.85, fRz: -0.4, heat: 1.6, xb: 1 } }, { t: 0.27, p: { Rr: 90, Ra: -135 } },
      { t: 0.453, e: 'in', p: { pw: 0, cw: 0, cp: 16, pz: 0.4, Rx: 0.15, Ry: 1.95, Rz: 1.35, Ra: 0, Rb: -6, Rr: 90, fRz: 0.35, fLz: 0.5 } }, { t: 0.68, e: 'out', p: { pw: 40, cw: 44, Rx: 0.75, Ry: 2.3, Rz: 0.5, Ra: 118, Rb: 6, heat: 1.1 } }, { t: 1, p: { Ra: 125, xb: 0.2 } }],
    // sword level at the ear, everything pulled back behind the point, then a dash
    'windup:pierce': [
      { t: 0.45, e: 'out', p: { two: 1, pw: 62, cw: 26, cp: 10, py: -0.36, pz: -0.35, Rx: 0.5, Ry: 3.15, Rz: -0.55, Ra: -2, Rb: -4, Rr: 90, hw: 0, fRx: 0.4, fRz: -0.95, fRw: 70, fLx: -0.3, fLz: 0.6, fLw: 0, heat: 1.2, xb: 0.6 } },
      { t: 1, p: { pz: -0.5, py: -0.5, Rz: -0.8, shake: 0.8, heat: 1.7, xb: 1 } }, { s: 0, e: 'in', p: { two: 0, pw: -20, cw: -34, cp: 26, pp: 10, py: -0.46, pz: 0.45, Rx: 0.2, Ry: 2.75, Rz: 1.65, Ra: 0, Rb: -5, shake: 0, Lx: -0.95, Ly: 2.7, Lz: -0.7, La: -150, Lb: 20, oL: 1, fLz: 0.95 } }, { s: 0.12, p: {} }],
    'attack:pierce': [{ t: 0.65, e: 'lin', p: { two: 0, pw: -22, cw: -36, cp: 28, pp: 12, py: -0.48, pz: 0.45, Rx: 0.2, Ry: 2.72, Rz: 1.65, Ra: 0, Rb: -6, Rr: 90, Lx: -0.95, Ly: 2.7, Lz: -0.7, La: -150, Lb: 20, oL: 1, fLx: -0.28, fLz: 0.35, fRx: 0.28, fRz: -0.3, heat: 1.6, xb: 1 } }, { t: 1, e: 'out', p: { cp: 14, pp: 2, Rz: 1.3, fLz: 0.8, fRz: -0.6, heat: 1, xb: 0.2 } }],
    // lifts the sword point down, plants it, the ground answers
    'windup:nova': [
      { t: 0.24, e: 'out', p: { two: 1, pw: 0, cw: 0, cp: -8, py: 0, Rx: 0.02, Ry: 3.95, Rz: 0.55, Ra: 0, Rb: -88, Rr: 90, hp: -6, heat: 1.2, fRx: 0.42, fRz: -0.1, fLx: -0.42, fLz: 0.12 } }, { t: 0.36, e: 'in', p: { cp: 14, py: -0.24, Ry: 2.5, Rz: 0.82, shake: 1.5, hp: 16, heat: 1.4 } },
      { t: 1, p: { cp: 20, py: -0.34, Ry: 2.42, shake: 1.6, heat: 2.4, hp: 24, xb: 1, xa: 1 } }, { s: 0, e: 'in', p: { cp: -14, py: -0.12, Ry: 2.55, Rz: 0.95, hp: -18, shake: 0, heat: 3 } }, { s: 0.14, p: {} }],
    'attack:nova': [{ t: 0.12, e: 'out', p: { two: 1, pw: 0, cw: 0, cp: -18, py: -0.1, Rx: 0.02, Ry: 2.55, Rz: 0.95, Ra: 0, Rb: -88, Rr: 90, hp: -20, heat: 3, shake: 2, xb: 1, xa: 1 } }, { t: 0.7, p: { cp: 4, shake: 0.6, heat: 2.4 } }, { t: 1, p: { cp: 6, shake: 0, heat: 1, xb: 0, xa: 0 } }],
    // still guard, then one flat counter
    'windup:riposte': [{ t: 0.22, e: 'out', p: { two: 1, pw: 18, cw: 10, cp: -2, py: -0.22, Rx: 0.42, Ry: 2.35, Rz: 0.8, Ra: -78, Rb: 52, Rr: -50, hp: 8, fRx: 0.45, fRz: -0.4, fLx: -0.35, fLz: 0.45, heat: 1.3 } }, { t: 1, p: { py: -0.3, heat: 2, cp: 2 } },
      { s: 0.14, e: 'out', p: { pw: 36, cw: 40, Rx: 0.8, Ry: 2.6, Rz: 0.1, Ra: 96, Rb: 30, Rr: -90 } }, { s: 0, e: 'in', p: { pw: -8, cw: -10, cp: 18, pz: 0.3, Rx: 0.1, Ry: 2.1, Rz: 1.35, Ra: -4, Rb: -10, Rr: -90, fLz: 0.9 } }, { s: 0.26, p: {} }],
    'attack:riposte': [{ t: 0.5, e: 'out', p: { two: 1, pw: -46, cw: -50, cp: 16, py: -0.35, pz: 0.32, Rx: -0.5, Ry: 2.1, Rz: 0.75, Ra: -128, Rb: 2, Rr: -90, fLz: 0.9, heat: 1.8, xb: 1 } }, { t: 1, p: { Ra: -135, heat: 1.1, xb: 0 } }],
    // open hand to the sky, then the fist closes
    'windup:cage': [{ t: 0.4, e: 'out', p: { two: 0, pw: -14, cw: -20, cp: -10, py: -0.04, Lx: -1.05, Ly: 5.0, Lz: 0.3, La: 90, Lb: 0, oL: 1.1, hp: -16, Rx: 1.05, Ry: 2.1, Rz: -0.1, Ra: 110, Rb: -35, heat: 1.4, fRx: 0.45, fLx: -0.4, xb: 0.7 } }, { t: 1, p: { cp: -16, Ly: 5.1, shake: 1, heat: 2.2, xb: 1 } }, { s: 0, e: 'in', p: { cp: 14, Ly: 2.7, Lz: 1.15, oL: 0, La: 20, Lb: 70, hp: 8, shake: 0, py: -0.2 } }, { s: 0.14, p: {} }],
    'attack:cage': [{ t: 0.15, e: 'out', p: { two: 0, cp: 16, pw: -10, cw: -20, py: -0.24, Lx: -0.5, Ly: 2.6, Lz: 1.15, La: 20, Lb: 70, oL: 0, Rx: 1.05, Ry: 2.1, Rz: -0.1, Ra: 110, Rb: -35, shake: 1.5, heat: 2, xb: 1 } }, { t: 0.5, e: 'out', p: { Ly: 4.4, Lz: 0.6, oL: 1, cp: -8, shake: 0 } }, { t: 0.79, e: 'in', p: { Ly: 2.4, Lz: 1.25, oL: 0, cp: 20, shake: 1.5 } }, { t: 1, p: { shake: 0, heat: 1, xb: 0 } }],
    stagger: [{ t: 0.14, e: 'out', p: { two: 0, cp: -24, pp: -8, cw: 18, cr: 8, pz: -0.35, hp: -22, Rx: 1.1, Ry: 2.0, Rz: 0.1, Ra: 80, Rb: -30, Lx: -1.2, Ly: 3.2, Lz: 0.1, La: -60, Lb: 40, oL: 1, fRz: -0.8, fLz: -0.1, heat: 0.4 } }, { t: 0.5, p: { cp: 32, pp: 10, py: -0.6, pz: -0.1, hp: 24, Rx: 0.55, Ry: 1.75, Rz: 0.85, Ra: 10, Rb: -26, Lx: -0.5, Ly: 1.7, Lz: 0.7, Lb: 0, La: 0 } }, { t: 0.8, p: { cp: 28, py: -0.55 } }, { t: 1, p: 'stance' }],
    hurt: [{ t: 0.3, e: 'out', p: { cp: -8, cw: 16, pz: -0.1, hp: -8 } }, { t: 1, p: 'stance' }],
    phase: [{ t: 0.3, e: 'out', p: { two: 0, cp: 36, pp: 8, py: -0.4, hp: 28, pw: 0, cw: 0, Rx: 0.55, Ry: 2.0, Rz: 0.8, Ra: 20, Rb: -24, Lx: -0.2, Ly: 2.95, Lz: 0.7, La: 60, Lb: 30, oL: 0.6, shake: 1.5, heat: 1.6 } }, { t: 0.48, e: 'out', p: { cp: -26, pp: -4, py: 0, hp: -26, Rx: 1.45, Ry: 2.95, Rz: -0.1, Ra: 95, Rb: 28, Lx: -1.45, Ly: 3.3, Lz: -0.1, La: -95, Lb: 25, oL: 1.1, shake: 3, heat: 3, xb: 0.4 } }, { t: 0.85, p: { shake: 2, cp: -22 } }, { t: 1, p: 'stance' }],
    // the sword stays upright; the knight kneels against it and goes out
    death: [{ t: 0.22, e: 'out', p: { two: 0, cp: -14, hp: -18, Rx: 0.7, Ry: 3.2, Rz: 0.7, Ra: 0, Rb: -80, Rr: 90, Lx: -0.8, Ly: 2.9, Lz: 0.4, La: -40, Lb: 30, oL: 1, shake: 1.5, heat: 2 } }, { t: 0.58, e: 'in', p: { two: 1, py: -1.32, pz: -0.05, cp: 16, pp: 4, Rx: 0.06, Ry: 2.3, Rz: 0.95, Rb: -88, fRx: 0.32, fRz: -0.7, fLx: -0.3, fLz: 0.55, shake: 0, hp: 16 } }, { t: 0.85, e: 'out', p: { cp: 34, hp: 40, py: -1.36, heat: 0.3 } }, { t: 1, p: { heat: 0.05, cp: 36 } }],
  } as Record<string, Clip>,
};

interface J extends BipedJoints { pa: number[]; tas: number[]; rib: number[]; core: number; flame: number; sword: number; burn: number; ghost: number[]; shard: number[]; mantle: Sheet; tab: Sheet; skirt: Sheet[] }
const SWORD: V = [6, 2, 0], GHOST: V[] = [[-6, 2, 0], [-8, 2, 0], [-10, 2, 0], [-12, 2, 0]], CORE: V = [0, 3.12, 0.16], HD: V = [0, 3.74, 0.06];
const MT = { top: 3.6, len: 3.35, w0: 0.6, w1: 1.15 };
const SH: { p: V; l: number; r: number; tilt: number }[] = [{ p: [0.98, 3.92, -0.04], l: 0.62, r: 0.1, tilt: 0.35 }, { p: [1.18, 3.7, 0.1], l: 0.44, r: 0.085, tilt: 0.6 }, { p: [1.2, 3.68, -0.24], l: 0.5, r: 0.085, tilt: 0.7 }, { p: [0.78, 4.1, -0.24], l: 0.5, r: 0.08, tilt: 0.12 }, { p: [1.34, 3.42, -0.06], l: 0.32, r: 0.07, tilt: 0.95 }];
function joints(r: Rig): J {
  const b = bipedJoints(r, SPEC) as J; r.rest[b.head].set(...HD);
  b.pa = [-1, 1].map((k) => r.j('pa', b.chest, [0.56 * k, 3.54, 0])); b.tas = [-1, 1].map((k) => r.j('tas', b.hips, [0.24 * k, 2.36, 0.02])); b.rib = [-1, 1].map((k) => r.j('rib', b.chest, [0.4 * k, 3.1, 0.04]));
  b.core = r.j('core', b.chest, CORE); b.flame = r.j('flame', b.head, add(HD, [0, 0.2, 0.02])); b.sword = r.j('sword', -1, SWORD); b.burn = r.j('burn', -1, SWORD); b.ghost = GHOST.map((p) => r.j('ghost', -1, p));
  b.shard = SH.flatMap((q) => [-1, 1].map((k) => r.j('shard', b.pa[k > 0 ? 1 : 0], [q.p[0] * k, q.p[1], q.p[2]])));
  const legs = [0, 1].flatMap((k) => [{ a: b.th[k], b: b.kn[k], r: 0.2 }, { a: b.kn[k], b: b.an[k], r: 0.17 }]), caps = [{ a: b.hips, b: b.chest, r: 0.34 }, ...legs];
  b.mantle = new Sheet(r, 6, 8, b.chest, (i, k) => { const v = k / 7, u = i / 5 * 2 - 1; return [u * mix(MT.w0, MT.w1, v), MT.top - v * MT.len, -0.3 - 0.36 * v + Math.abs(u) * 0.14 * (1 - v)]; }, caps, 'mantle'); b.mantle.wind = 1.3; b.mantle.gravity = 11; b.mantle.drag = 2.6; b.mantle.stiff = 1.6; b.mantle.behind = b.chest; b.mantle.behindZ = -0.24;
  b.tab = new Sheet(r, 2, 6, b.hips, (i, k) => [(i - 0.5) * 0.3, 2.34 - k * 0.3, 0.27 + k * 0.02], legs, 'tab'); b.tab.stiff = 2;
  b.skirt = [-1, 1].map((s) => { const q = new Sheet(r, 2, 6, b.hips, (i, k) => [s * (0.33 + 0.02 * k), 2.32 - k * 0.27, (i - 0.5) * 0.4 * s * -1 - 0.06 - k * 0.02], legs, 'skirt'); q.stiff = 2; return q; });
  return b;
}

/** Breastplate half width at height v (0 collar, 1 waist). */
const chestW = (v: number) => mix(0.36, 0.47, smooth(0, 0.28, v)) * (1 - 0.46 * smooth(0.3, 1, v));
const chestZ = (v: number, q: number) => mix(0.2, 0.3, smooth(0, 0.35, v)) * (1 - 0.3 * smooth(0.45, 1, v)) + 0.1 * (1 - q) ** 2 * smooth(0, 0.3, v);
function sculpt(c: Clay, R: Rig, j: J) {
  c.lod = 0.95;
  const rest = (i: number): V => [R.rest[i].x, R.rest[i].y, R.rest[i].z];
  const obs: Partial<PlateOpts> = { col: OBS, trimCol: SILVER, edgeCol: PALE, backCol: hex('#2c2838'), cell: 0, th: 0.03, trim: 0.018, trimH: 0.012, bevel: 0.012 }, fil: Partial<PlateOpts> = { ...obs, cell: 1, col: [1, 1, 1], trim: 0.022 };
  const P = (o: PlateOpts, base = obs) => c.plate({ ...base, ...o } as PlateOpts), suit = { layer: 'soft', cell: 1, col: SUIT };
  const trunk: Bind = (p) => { const a = smooth(2.32, 2.62, p[1]), b = smooth(2.72, 3.04, p[1]); return [j.hips, 1 - a, j.spine, a * (1 - b), j.chest, a * b]; };
  c.loft([[0, 2.12, 0], [0, 2.36, 0], [0, 2.66, 0.0], [0, 3.05, 0], [0, 3.42, -0.03], [0, 3.62, 0], [0, 3.78, 0.02]], { rx: [0.24, 0.28, 0.23, 0.36, 0.4, 0.16, 0.12], rf: [0.18, 0.2, 0.18, 0.2, 0.2, 0.14, 0.11], rb: [0.18, 0.2, 0.18, 0.26, 0.24, 0.14, 0.11], pow: 2.2, seg: 20, rings: 20, bone: trunk, rep: [6, 8], ...suit });
  // --- chest: two halves that swing open on their own joints, over a cavity
  c.set({ layer: 'body', cell: 0, bone: j.chest });
  c.both((k) => {
    c.shell((u, v) => { const q = u * 0.5 + 0.5, a = 0.02 + q * 1.42; return [Math.sin(a) * chestW(v) + 0.004, mix(3.54, 2.66, v) - 0.1 * (1 - q) * v, 0.02 + Math.cos(a) * chestZ(v, q)]; }, { ...fil, nu: 9, nv: 9, out: [0.3, 0, 1], bone: j.rib[k] });
    // raised pectoral plate, then ribs of silver that sweep down to the sternum like a cage
    c.shell((u, v) => { const q = u * 0.5 + 0.5, a = 0.06 + q * 1.3, vv = 0.04 + v * (0.42 - 0.12 * q); return [Math.sin(a) * chestW(vv) * 1.05 + 0.004, mix(3.54, 2.66, vv) - 0.07 * (1 - q) * v, 0.045 + Math.cos(a) * chestZ(vv, q)]; }, { ...obs, nu: 8, nv: 5, th: 0.035, out: [0.3, 0, 1], bone: j.rib[k] });
    for (let i = 0; i < 3; i++) { const pts: V[] = []; for (let n = 0; n <= 7; n++) { const q = n / 7, a = 0.05 + q * 1.4, vv = 0.6 + i * 0.13 - q * 0.17; pts.push([Math.sin(a) * chestW(vv) * 1.03, mix(3.54, 2.66, vv) - 0.1 * (1 - q) * vv, 0.03 + Math.cos(a) * chestZ(vv, q) * 1.03]); } c.loft(pts, { rx: [0.02, 0.026, 0.02, 0.006], rf: [0.014, 0.018, 0.014, 0.004], seg: 7, rings: 12, col: SILVER, bone: j.rib[k] }); }
    P({ path: [[0.02, 3.5, -0.02], [0.02, 3.2, -0.03], [0.02, 2.78, -0.01]], rx: [0.42, 0.44, 0.3], rz: [0.24, 0.31, 0.23], ang: 0.78, yaw: Math.PI - 0.8, nu: 7, nv: 6, tip: 0.1 });
    // spectral cavity ribs, seen only when the chest is open
    for (let i = 0; i < 4; i++) c.loft([[0.05, 3.38 - i * 0.15, -0.02], [0.24, 3.4 - i * 0.15, 0.1], [0.27, 3.34 - i * 0.15, 0.2], [0.13, 3.27 - i * 0.14, 0.25]], { rx: [0.02, 0.026, 0.024, 0.008], seg: 8, rings: 10, col: SILVER });
  });
  // void core
  c.loft([[0, 2.95, 0.16], [0, 3.03, 0.16], [0, 3.12, 0.16], [0, 3.21, 0.16], [0, 3.29, 0.16]], { rx: [0.05, 0.13, 0.155, 0.13, 0.05], seg: 18, rings: 10, bone: j.core, noAO: true, col: hex('#0c0818') });
  for (let i = 0; i < 3; i++) { const pts: V[] = []; for (let q = 0; q <= 24; q++) { const a = q / 24 * Math.PI * 2, t = i * 1.05; pts.push([Math.cos(a) * 0.2, 3.12 + Math.sin(a) * 0.2 * Math.cos(t), 0.16 + Math.sin(a) * 0.2 * Math.sin(t)]); } c.loft(pts, { rx: 0.011, seg: 6, rings: 30, cap: 'none', layer: 'glow', bone: j.core, noAO: true, col: i ? [0.55, 0.3, 1] : [0.8, 0.85, 1] }); }
  for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283; c.flame([Math.sin(a) * 0.1, 3.12 + Math.cos(a) * 0.1, 0.18], [Math.sin(a) * 0.36, 3.2 + Math.cos(a) * 0.36, 0.26], 0.07, VI0, VI1, { bone: j.core }); }
  // sternum gem and collar
  P({ path: [[0, 3.86, 0.0], [0, 3.52, 0.0]], rx: [0.2, 0.36], rz: [0.2, 0.28], ang: 2.0, yaw: Math.PI, nu: 14, nv: 4, tipT: -0.3 }); P({ path: [[0, 3.66, 0.02], [0, 3.46, 0.04]], rx: [0.2, 0.34], rz: [0.18, 0.28], ang: 1.7, tip: 0.6, nu: 12, nv: 3 }, fil);
  // waist
  for (let i = 0; i < 4; i++) P({ path: [[0, 2.8 - i * 0.12, 0.0], [0, 2.62 - i * 0.12, 0]], rx: [0.265 + Math.abs(i - 1) * 0.012, 0.275 + Math.abs(i - 1) * 0.012], rz: [0.21, 0.225], ang: 2.6, tip: 0.5, tipT: 0.4, keel: 0.03, nu: 14, nv: 1, sides: { t: false, s: false }, bone: i < 2 ? j.spine : j.hips });
  c.set({ bone: j.hips });
  c.loft([[0, 2.3, 0], [0, 2.42, 0]], { rx: 0.34, rf: 0.255, pow: 2.2, seg: 24, rings: 1, col: LINING, layer: 'soft', cell: 2 }); for (const y of [2.3, 2.43]) c.loft([[0, y - 0.01, 0], [0, y + 0.01, 0]], { rx: 0.35, rf: 0.265, pow: 2.2, seg: 24, rings: 1, col: SILVER });
  c.shell((u, v) => { const w = 0.15 * Math.sin(0.5 + v * 2.4); return [u * w, 2.5 - v * 0.34, 0.28 + 0.04 * (1 - u * u)]; }, { ...fil, nu: 5, nv: 5 }); c.onto([0, 2.37, 0.335], [0, 0, 1], () => c.loft([[0, 0, 0], [0, 0, 0.035]], { rx: [0.035, 0.02], rf: [0.06, 0.035], seg: 10, rings: 2, front: [0, 1, 0], layer: 'glow', col: [0.6, 0.8, 1] }));
  c.both((k, s) => limb(c, k, s, j, rest, P, obs, fil, suit));
  helm(c, j, obs, fil);
  drapes(c, j);
  sword(c, j);
  c.occlude(0.075, 0.55, [0.5, 0.5, 0.75]);
}

type Plate = (o: PlateOpts, base?: Partial<PlateOpts>) => void;
function limb(c: Clay, k: 0 | 1, s: number, j: J, rest: (i: number) => V, P: Plate, obs: Partial<PlateOpts>, fil: Partial<PlateOpts>, suit: { layer: string; cell: number; col: Col }) {
  const at = (i: number): V => { const p = rest(i); return [p[0] * s, p[1], p[2]]; }, th = at(j.th[k]), kn = at(j.kn[k]), an = at(j.an[k]), sh = at(j.sh[k]), el = at(j.el[k]), wr = at(j.wr[k]);
  c.set({ layer: 'body', cell: 0 });
  // long pointed tassets
  for (const [yaw, L, w] of [[0.75, 0.86, 0.34], [1.5, 0.98, 0.34], [2.25, 0.8, 0.34]]) for (let i = 1; i >= 0; i--) P({ path: [[0, 2.38, 0], [0.03, 2.38 - L * (i ? 1 : 0.55), 0]], rx: [0.34 + i * 0.012, 0.44 + i * 0.03], rz: [0.27 + i * 0.012, 0.37 + i * 0.03], ang: [w, w * (i ? 0.35 : 0.6)], yaw, tip: 0.18, keel: 0.03, nu: 4, nv: 5, bone: yaw < 2 ? j.tas[k] : j.hips }, i ? obs : fil);
  c.loft([add(th, [0, 0.08, 0]), add(th, [0.0, -0.4, 0]), add(kn, [0, 0, 0]), add(kn, [0, -0.35, -0.02]), an], { rx: [0.17, 0.15, 0.1, 0.105, 0.07], seg: 12, rings: 16, rep: [4, 10], bone: hinge(j.th[k], j.kn[k], rest(j.kn[k]), [0, -1, 0], 0.09), ...suit });
  c.set({ bone: j.th[k] }); c.limb(th, kn, [0, 0, 1], (L) => { P({ path: [[0, -0.22 * L, 0], [0, -0.88 * L, 0]], rx: [0.195, 0.135], rz: [0.2, 0.15], ang: 1.6, yaw: 0.25, keel: 0.045, tip: 0.1, nu: 8, nv: 5 }, fil); P({ path: [[0, -0.3 * L, 0], [0, -0.85 * L, 0]], rx: [0.175, 0.125], rz: [0.175, 0.125], ang: 1.2, yaw: Math.PI, nu: 5, nv: 3 }); });
  c.set({ bone: j.kn[k] });
  c.limb(add(kn, [0, 0.14, 0]), add(kn, [0, -0.2, 0]), [0, 0, 1], () => { P({ path: [[0, 0.1, 0.03], [0, -0.13, 0.05], [0, -0.36, 0.02]], rx: [0.09, 0.15, 0.09], rz: [0.1, 0.17, 0.12], ang: [0.8, 1.6, 0.7], keel: 0.07, tip: 0.2, tipT: 0.4, nu: 8, nv: 6 }, fil); c.horn([[0, -0.08, 0.24], [0, 0.04, 0.32], [0, 0.24, 0.34]], 0.045, { col: OBS, facets: 4 }); });
  c.limb(add(kn, [0, -0.17, 0]), an, [0, 0, 1], (L) => {
    P({ path: [[0, 0, 0], [0, -L * 0.35, 0.01], [0, -L, 0]], rx: [0.12, 0.142, 0.092], rz: [0.14, 0.165, 0.11], ang: 1.7, keel: 0.065, nu: 8, nv: 7, tipT: 0.2 }); P({ path: [[0, 0, -0.01], [0, -L * 0.35, -0.03], [0, -L, 0]], rx: [0.115, 0.135, 0.09], rz: [0.12, 0.15, 0.1], ang: 1.55, yaw: Math.PI, nu: 6, nv: 4 });
    for (let i = 0; i < 2; i++) c.horn([[0.12, -0.2 - i * 0.14, -0.06], [0.2, -0.14 - i * 0.14, -0.13], [0.25, 0.02 - i * 0.14, -0.17]], 0.028, { col: SILVER, rings: 5 });
  });
  c.set({ bone: j.an[k] }); const f = an[0];
  c.loft([[f, 0.13, -0.14], [f, 0.12, 0.02], [f, 0.07, 0.22], [f, 0.035, 0.46]], { rx: [0.075, 0.1, 0.1, 0.02], rf: [0.09, 0.12, 0.06, 0.02], rb: [0.12, 0.11, 0.06, 0.025], front: [0, 1, 0], pow: 2.5, seg: 12, rings: 9, col: OBS2 });
  for (let i = 0; i < 4; i++) c.shell((u, v) => { const z = 0.3 - i * 0.1 + v * 0.14, a = u * 1.4, r = 0.075 + i * 0.024; return [f + Math.sin(a) * (0.09 + i * 0.008), 0.04 + Math.cos(a) * r, z - 0.05 + (1 - Math.abs(u)) * 0.1]; }, { ...obs, nu: 6, nv: 1, out: [0, 1, 0], trim: 0.012, trimH: 0.008, sides: { t: false, s: false } });
  c.horn([[f, 0.15, -0.14], [f, 0.2, -0.24], [f, 0.34, -0.33]], 0.04, { col: SILVER });

  // arm
  c.loft([add(sh, [-0.1, 0.02, 0]), add(sh, [0.02, -0.25, 0]), el, add(el, [0, -0.3, 0]), wr], { rx: [0.15, 0.125, 0.09, 0.1, 0.06], seg: 11, rings: 14, rep: [4, 9], bone: hinge(j.sh[k], j.el[k], rest(j.el[k]), [0, -1, 0], 0.08), ...suit });
  c.set({ bone: j.sh[k] }); c.limb(sh, el, [0, 0, 1], (L) => { P({ path: [[0, -0.3 * L, 0], [0, -0.86 * L, 0]], rx: [0.155, 0.12], rz: [0.155, 0.12], ang: 2.1, yaw: 1.3, keel: 0.03, tip: 0.12, nu: 9, nv: 4 }); });
  c.set({ bone: j.el[k] });
  c.onto(add(el, [0.02, 0, -0.03]), [0.6, 0.1, -1], () => { c.shell((u, v) => { const a = u * 1.3, b = (v - 0.5) * 2.4; return [Math.sin(a) * Math.cos(b) * 0.135, -Math.sin(b) * 0.15, Math.cos(a) * Math.cos(b) * 0.14 - 0.01]; }, { ...fil, nu: 7, nv: 5 }); c.horn([[0, 0, 0.1], [0, 0.05, 0.24], [0, 0.2, 0.4]], 0.04, { col: OBS, facets: 4 }); });
  c.limb(el, wr, [0, 0, 1], (L) => {
    P({ path: [[0, -0.12 * L, 0], [0, -0.4 * L, 0], [0, -0.94 * L, 0]], rx: [0.12, 0.145, 0.095], rz: [0.12, 0.145, 0.095], ang: 1.9, yaw: 1.4, keel: 0.045, tipT: 0.3, nu: 9, nv: 6 }, fil); P({ path: [[0, -0.16 * L, 0], [0, -0.92 * L, 0]], rx: [0.11, 0.085], rz: [0.11, 0.085], ang: 1.35, yaw: 1.4 + Math.PI, nu: 5, nv: 3 });
    c.shell((u, v) => { const y = -0.05 * L - v * 0.85 * L, w = 0.2 * Math.sin(Math.min(1, v * 0.95 + 0.05) * Math.PI) ** 0.7; return [0.14 + (u * 0.5 + 0.5) * w, y + (u * 0.5 + 0.5) * w * 1.1, 0.0]; }, { ...obs, nu: 2, nv: 6, th: 0.022, trim: 0.012, trimH: 0.006, out: [0, 0, 1] });
  });
  hand(c, wr, 0.15, j.wr[k], j.f1[k], j.f2[k], { palm: OBS2, plate: OBS, edge: SILVER, claw: SILVER }, 1);
  // winged pauldron
  const pc: V = [0.56, 3.42, -0.02], wing = (p0: number, p1: number, r0: number, r1: number, w: number, base: Partial<PlateOpts>, up: number, bone: number) => c.shell((u, v) => {
    const g = (mix(p0, p1, v)) * Math.PI / 180, r = mix(r0, r1, v * v), t = u * w * Math.PI / 180, e = (1 - u * u); return [pc[0] + Math.sin(g) * Math.cos(t) * r * 1.05 + up * v * v * e * 0.9, pc[1] + Math.cos(g) * r + up * v * v * e, pc[2] + Math.sin(g) * Math.sin(t) * r];
  }, { ...base, nu: 10, nv: 4, out: [0.7, 0.7, 0], bone } as PlateOpts);
  wing(80, 122, 0.24, 0.3, 96, obs, 0, j.sh[k]); wing(56, 100, 0.27, 0.34, 100, obs, 0.02, j.pa[k]); wing(30, 78, 0.3, 0.4, 100, fil, 0.1, j.pa[k]); wing(4, 56, 0.32, 0.46, 96, obs, 0.24, j.pa[k]);
  SH.forEach((q, i) => { const d = norm([Math.sin(q.tilt), Math.cos(q.tilt), q.p[2] * 0.9]), b = j.shard[i * 2 + k]; const co = { facets: 6, bone: b, col: (_u: number, v: number) => mixC(OBS, SILVER, smooth(0.7, 1, v) * 0.5), rings: 6, noAO: true } as const; c.crystal(add(q.p, d, -q.l * 0.1), add(q.p, d, q.l * 0.55), q.r, co); c.crystal(add(q.p, d, -q.l * 0.1), add(q.p, d, -q.l * 0.5), q.r, { ...co, rings: 3 }); c.loft([add(add(q.p, d, -q.l * 0.3), [0, 0, q.r * 0.88]), add(add(q.p, d, q.l * 0.3), [0, 0, q.r * 0.75])], { rx: [0.004, 0.014, 0.014, 0.003], rings: 6, seg: 6, rf: 0.012, bone: b, layer: 'glow', col: [0.35, 0.6, 1], noAO: true }); });
}

function helm(c: Clay, j: J, obs: Partial<PlateOpts>, fil: Partial<PlateOpts>) {
  c.frame(HD, [1, 0, 0], [0, 1, 0], [0, 0, 1], () => {
    c.set({ bone: j.head, layer: 'body', cell: 0 });
    // dark inside, so the slot reads as empty behind the flame
    c.loft([[0, 0.0, -0.02], [0, 0.22, -0.03], [0, 0.46, -0.05]], { rx: [0.12, 0.155, 0.08], rf: [0.05, 0.06, 0.03], rb: [0.13, 0.17, 0.1], seg: 12, rings: 6, col: hex('#100c1c'), noAO: true });
    c.both(() => {
      // half helm: domed, drawn forward into a beak, tapering to a pointed chin; the slot stays open at the front
      const R1 = (v: number) => 0.205 * Math.sin(0.1 + Math.min(1, v * 1.55) * 1.5) ** 0.75 * (1 - 0.42 * smooth(0.5, 1, v));
      const face = (q: number, v: number, k: number): V => { const slot = 0.1 + 0.3 * Math.sin(clamp((v - 0.2) / 0.62) * Math.PI) ** 0.8, a = slot + q * (Math.PI - slot), r = R1(v) * k, y = 0.5 - v * 0.62 - 0.17 * (1 - q) ** 2 * smooth(0.45, 1, v); return [Math.sin(a) * r, y, Math.cos(a) * r * (1.15 + 0.5 * (1 - q) ** 2.4 * smooth(0.1, 0.45, v)) - 0.03]; };
      c.shell((u, v) => face(u * 0.5 + 0.5, v, 1), { ...obs, nu: 14, nv: 11, trim: 0.014, th: 0.024, out: [1, 0, 0.2] });
      // layered cheek guard sweeping back into a fin, and a heavy scowling brow
      c.shell((u, v) => { const q = u * 0.5 + 0.5, p = face(0.1 + q * 0.62, 0.5 + v * 0.42 * (1 - q * 0.75), 1.14); return [p[0] + 0.05 * q * q, p[1] + 0.1 * q * q, p[2] - 0.05 * q * q]; }, { ...fil, nu: 7, nv: 4, out: [1, 0, 0.3] });
      const brow: V[] = []; for (let n = 0; n <= 8; n++) { const q = n / 8, p = face(q * 0.6, 0.3 - q * 0.12, 1.1); brow.push([p[0], p[1] + 0.12 * q * q, p[2]]); } c.loft(brow, { rx: [0.02, 0.036, 0.034, 0.02, 0.004], rf: [0.016, 0.026, 0.022, 0.014, 0.003], seg: 8, rings: 14, col: SILVER });
      // horned crown: broad black horns, each larger towards the back
      ([[[0.07, 0.42, 0.1], [0.12, 0.56, 0.1], [0.13, 0.76, 0.02], [0.1, 0.96, -0.1]], [[0.15, 0.36, 0.0], [0.29, 0.46, -0.02], [0.38, 0.68, -0.08], [0.36, 1.02, -0.2]], [[0.17, 0.24, -0.06], [0.33, 0.27, -0.12], [0.47, 0.42, -0.2], [0.52, 0.68, -0.32]], [[0.16, 0.1, -0.1], [0.28, 0.08, -0.18], [0.4, 0.15, -0.27], [0.47, 0.3, -0.36]]] as V[][]).forEach((p, i) => c.horn(p, [0.05, 0.068, 0.056, 0.042][i], { rings: 14, seg: 9, col: (_u, v) => mixC(OBS2, SILVER, smooth(0.72, 1, v) * 0.7) }));
    });
    const crest: V[] = []; for (let n = 0; n <= 9; n++) { const a = -0.75 + n / 9 * 2.3; crest.push([0, 0.27 + Math.cos(a) * 0.255, -0.03 - Math.sin(a) * 0.27]); } c.loft(crest, { rx: [0.008, 0.024, 0.024, 0.012], rf: [0.02, 0.045, 0.045, 0.02], seg: 8, rings: 14, col: SILVER });
    // the face: one standing flame, and what escapes from the crown
    const F = j.flame; c.loft([[0, -0.08, 0.13], [0, 0.08, 0.17], [0, 0.26, 0.17], [0, 0.44, 0.12]], { rx: [0.008, 0.03, 0.036, 0.006], rf: [0.01, 0.03, 0.03, 0.008], seg: 9, rings: 12, layer: 'glow', bone: F, col: [0.86, 0.95, 1] });
    c.flame([0, -0.1, 0.12], [0, 0.62, 0.12], 0.1, FL0, FL1, { bone: F }); c.flame([0.02, 0.0, 0.16], [0.03, 0.5, 0.24], 0.06, FL0, FL1, { bone: F });
    for (const [x, z, h] of [[0, -0.06, 0.95], [0.07, -0.12, 0.78], [-0.07, -0.1, 0.84], [0, -0.2, 0.7]]) c.flame([x * 0.6, 0.4, z], [x * 1.8, h, z - 0.16], 0.075, FL0, FL1, { bone: F });
  });
}

function drapes(c: Clay, j: J) {
  const cutf = (seed: number, jag: number) => (u: number) => 1 - jag * (0.25 + 0.75 * Math.abs((((u * 3.3 + seed) % 1) + 1) % 1 - 0.5) * 2) * (0.55 + 0.45 * noise(u * 7, seed, 0)) - 0.05 * Math.abs(noise(u * 23, seed, 2));
  const base = { th: 0.02, trim: 0, bevel: 0.006, cell: 0, layer: 'soft', upright: true, backCol: hex('#5a1424'), edgeCol: hex('#3a0c18') }, tone = (_u: number, v: number) => mixC(MANTLE, hex('#3c0c1c'), smooth(0.35, 1, v));
  const cm = cutf(0.3, 0.36);
  c.shell((u, v) => { const vv = v * cm(u); return [u * mix(MT.w0, MT.w1, vv), MT.top - vv * MT.len, -0.3 - 0.36 * vv + Math.abs(u) * 0.14 * (1 - vv) + 0.05 * Math.sin(u * 14) * (0.25 + vv)]; }, { ...base, nu: 40, nv: 20, col: tone, out: [0, 0, -1], bone: (p) => { const v = (MT.top - p[1]) / MT.len; return j.mantle.bind((p[0] / mix(MT.w0, MT.w1, clamp(v)) + 1) / 2, v); } });
  c.loft([[-0.62, 3.6, -0.1], [-0.42, 3.68, -0.26], [0, 3.72, -0.32], [0.42, 3.68, -0.26], [0.62, 3.6, -0.1]], { rx: [0.04, 0.075, 0.09, 0.075, 0.04], seg: 10, rings: 20, cell: 0, layer: 'soft', col: MANTLE, bone: j.chest, disp: (u, v) => 0.014 * Math.sin(v * 70 + u * 9) });
  const ct = cutf(0.7, 0.3); c.shell((u, v) => { const vv = v * ct(u); return [u * mix(0.16, 0.13, vv), 2.34 - vv * 1.5, 0.275 + 0.015 * Math.sin(u * 7)]; }, { ...base, nu: 10, nv: 12, col: tone, bone: (p) => j.tab.bind(p[0] / 0.3 + 0.5, (2.34 - p[1]) / 1.5) });
  [-1, 1].forEach((s, i) => { const q = cutf(0.2 + i * 0.4, 0.4); c.shell((u, v) => { const vv = v * q(u); return [s * (0.34 + 0.1 * vv + 0.02 * Math.sin(u * 8)), 2.32 - vv * 1.35, u * 0.22 - 0.06 - 0.1 * vv]; }, { ...base, nu: 10, nv: 10, col: tone, out: [s, 0, 0], bone: (p) => j.skirt[i].bind(s < 0 ? (p[2] + 0.06) / 0.4 + 0.5 : 0.5 - (p[2] + 0.06) / 0.4, (2.32 - p[1]) / 1.35) }); });
}

const blade = (n: number, L: number, w: number, th: number): [number, number, number, number][] => { const st: [number, number, number, number][] = []; for (let i = 0; i <= n; i++) { const t = i / n, y = 0.34 + t * L, tip = t > 0.86 ? (1 - t) / 0.14 : 1, j = 0.012 * noise(i * 0.9, 4, 0) * tip, q = w * (1.06 - 0.2 * t + 0.1 * Math.exp(-(((t - 0.06) / 0.05) ** 2))) * tip ** 0.8; st.push([y, -q - j - 0.002, q + j * 0.7 + 0.002, th * (1 - 0.35 * t) * (0.15 + 0.85 * tip)]); } return st; };
function sword(c: Clay, j: J) {
  const m = { noAO: true, layer: 'body', cell: 0 };
  c.frame(SWORD, [1, 0, 0], [0, 1, 0], [0, 0, 1], () => {
    c.set({ bone: j.sword });
    c.loft([[0, -0.72, 0], [0, 0.16, 0]], { rx: [0.036, 0.042], seg: 10, rings: 8, layer: 'soft', cell: 2, noAO: true, col: hex('#6a2030') }); for (let i = 0; i < 6; i++) c.loft([[0, -0.6 + i * 0.13, 0], [0, -0.575 + i * 0.13, 0]], { rx: 0.05, rings: 1, seg: 10, ...m, col: SILVER });
    c.loft([[0, -0.86, 0], [0, -0.78, 0], [0, -0.7, 0]], { rx: [0.03, 0.08, 0.045], rf: [0.03, 0.05, 0.04], rings: 5, seg: 12, ...m, col: SILVER }); c.crystal([0, -0.8, 0], [0, -1.04, 0], 0.045, { ...m, cell: 2, facets: 6, col: [1, 0.9, 0.9] });
    // winged guard
    c.loft([[0, 0.12, 0], [0, 0.26, 0], [0, 0.44, 0]], { rx: [0.07, 0.17, 0.08], rf: [0.06, 0.1, 0.07], seg: 14, rings: 7, pow: 2.4, ...m, col: OBS });
    for (const s of [-1, 1]) { c.horn([[0.1 * s, 0.24, 0], [0.34 * s, 0.2, 0], [0.52 * s, 0.32, 0], [0.56 * s, 0.56, 0]], 0.075, { rings: 12, seg: 9, ...m, col: (_u, v) => mixC(OBS, SILVER, v) }); c.horn([[0.12 * s, 0.32, 0], [0.26 * s, 0.4, 0], [0.32 * s, 0.6, 0]], 0.05, { rings: 7, ...m, col: SILVER }); c.horn([[0.14 * s, 0.2, 0], [0.26 * s, 0.1, 0], [0.32 * s, -0.04, 0]], 0.04, { rings: 6, ...m, col: SILVER }); }
    for (const z of [-1, 1]) c.onto([0, 0.27, 0.09 * z], [0, 0, z], () => c.loft([[0, 0, 0], [0, 0, 0.035]], { rx: [0.05, 0.025], rf: [0.07, 0.04], seg: 12, rings: 2, front: [0, 1, 0], layer: 'glow', noAO: true, col: [1, 0.25, 0.3] }));
    // the blade: blood crystal either side of an obsidian spine with cut runes
    c.blade(blade(40, 2.72, 0.2, 0.05), { ...m, cell: 2, upright: true, col: [0.85, 0.72, 0.75], fuller: -0.1, bevel: 0.14 });
    c.blade([[0.34, -0.085, 0.085, 0.058], [0.6, -0.08, 0.08, 0.06], [1.9, -0.062, 0.062, 0.05], [2.35, -0.04, 0.04, 0.038], [2.62, -0.004, 0.004, 0.02]], { ...m, cell: 3, upright: true, col: [1, 1, 1], fuller: 0.0, bevel: 0.2 });
    c.set({ bone: j.burn });
    for (let i = 0; i < 9; i++) { const y = 0.5 + i * 0.29, s = i % 2 ? 1 : -1; c.flame([0.12 * s, y, 0.02 * s], [0.3 * s, y + 0.52, 0.05 * s], 0.13, VI0, VI1); }
  });
  GHOST.forEach((g, i) => c.frame(g, [1, 0, 0], [0, 1, 0], [0, 0, 1], () => {
    const a = (v: number): Col => [mix(0.55, 0.95, v), mix(0.3, 0.85, v), 1, 0.75]; c.set({ bone: j.ghost[i] });
    c.blade(blade(16, 1.75, 0.11, 0.025).map(([y, p, q, t]) => [y - 0.9, p, q, t]), { layer: 'fin', col: a(0), edgeCol: a(1), coreCol: a(0.7) }); c.blade([[-0.62, -0.3, 0.3, 0.012], [-0.56, -0.24, 0.24, 0.03], [-0.48, -0.06, 0.06, 0.02]], { layer: 'fin', col: a(0.4), edgeCol: a(1) }); c.loft([[0, -0.95, 0], [0, -0.55, 0]], { rx: 0.022, seg: 7, rings: 2, layer: 'fin', noAO: true, col: a(0.4) });
  }));
}

/** Silver scrollwork inlaid in black glass. */
const scroll = (ground: string, line: string, glint: string, w: number): Paint => (c, s) => {
  c.fillStyle = ground; c.fillRect(0, 0, s, s); const r = rng(4); c.lineCap = 'round';
  const curl = (x: number, y: number, a: number, k: number, dir: number, d: number): void => { const p: [number, number][] = [[x, y]]; for (let i = 0; i < 26; i++) { a += dir * (0.05 + i * 0.016); x += Math.cos(a) * k * s; y += Math.sin(a) * k * s; p.push([x, y]); if (d < 2 && (i === 5 || i === 11)) curl(x, y, a - dir * 0.9, k * 0.72, -dir, d + 1); }
    for (const [st, ww, o] of [[line, 1, 0], [glint, 0.35, -0.0015]] as const) { c.strokeStyle = st; for (let i = 1; i < p.length; i++) { c.lineWidth = s * w * ww * (1.15 - i / p.length * 0.8) * (d ? 0.75 : 1); c.beginPath(); c.moveTo(p[i - 1][0] + o * s, p[i - 1][1] + o * s); c.lineTo(p[i][0] + o * s, p[i][1] + o * s); c.stroke(); } } };
  for (const m of [1, -1]) for (const [y, a] of [[0.92, -1.35], [0.62, -1.1], [0.34, -0.9]]) curl(s * (0.5 + 0.03 * m), s * y, m > 0 ? a : Math.PI - a, 0.026 + r() * 0.002, m, 0);
};
const runes = (ground: string, ink: string, halo: string): Paint => (c, s) => { c.fillStyle = ground; c.fillRect(0, 0, s, s); const r = rng(12); c.lineCap = 'round'; for (const [col, w] of [[halo, 0.03], [ink, 0.011]] as const) { const q = rng(12); void r; for (let i = 0; i < 11; i++) { const y = (i + 0.5) / 11 * s, h = s * 0.034; for (const x0 of [0.27, 0.73]) { c.strokeStyle = col; c.lineWidth = s * w; c.beginPath(); const X = x0 * s; c.moveTo(X, y - h); c.lineTo(X, y + h); for (let k = 0; k < 2; k++) { const a = y + (q() - 0.5) * h * 1.6, b = y + (q() - 0.5) * h * 1.6, d = q() < 0.5 ? -1 : 1; c.moveTo(X, a); c.lineTo(X + d * s * 0.09, b); } c.stroke(); } } } };
const LOOK: Look = {
  glow: '#dfe8ff', fin: { alpha: 0.7, emissive: '#4a24a8', rough: 0.1 },
  surf: (s) => ({
    body: {
      rough: 0.16, metal: 0.7, rim: 0.9,
      map: atlas(s, 'senA', 1024, [seq(fill('#a8a8b4'), mottle(50, '40,36,60', '235,238,255', 0.3), strokes(40, '30,28,50', '245,248,255', 0.45, [0.03, 0.14], 0.003, [-0.9, 0.3], 0.7), rimWear(0.045, 0.16)), scroll('#4c4a60', '#c8c8dc', '#ffffff', 0.016), seq(ramp([[0, '#ff6a5a'], [0.16, '#a01424'], [0.42, '#4a0612'], [0.58, '#4a0612'], [0.84, '#a01424'], [1, '#ff6a5a']]), mottle(40, '20,0,10', '255,90,90', 0.22)), runes('#34324a', '#ffb0b0', '#802038')]),
      heat: atlas(s, 'senH', 1024, [black, black, seq(ramp([[0, '#ff4a40'], [0.1, '#8a0a16'], [0.4, '#1c0206'], [0.6, '#1c0206'], [0.9, '#8a0a16'], [1, '#ff4a40']]), cracks(6, 'rgba(210,12,28,.4)', '#ff5a4a', 0.006)), runes('#000000', '#ff7a6a', 'rgba(210,16,34,.6)')]),
      bump: atlasBump(s, 'senB', 1024, [seq(flat, mottle(70, '0,0,0', '255,255,255', 0.22), strokes(30, '20,20,20', '70,70,70', 0.5, [0.03, 0.14], 0.003, [-0.9, 0.3])), scroll('#707070', '#d0d0d0', '#ffffff', 0.016), seq(flat, cracks(8, 'rgba(60,60,60,.5)', 'rgba(20,20,20,.8)', 0.012)), runes('#808080', '#101010', '#606060')], 0.7),
    },
    soft: { rough: 0.9, metal: 0, rim: 0.6, map: atlas(s, 'senS', 1024, [cloth, mail, leather]), bump: atlasBump(s, 'senSB', 1024, [clothH, mail, leather], 0.6) },
  }),
};

const DOWN = new Vector3(0, -1, 0), UP = Vector3.Up(), Z = Vector3.Forward(), X = Vector3.Right();
export class Sentinel extends Biped {
  height = 4.6; private j: J; private open = 0; private burn = 0; private init = false; private seg = [{ base: new Vector3(), tip: new Vector3(), color: '#ff3b52' }]; private A = new Vector3(); private B = new Vector3(); private D = new Vector3(); private Q = new Quaternion(); private lag = [0, 0];
  private gp = GHOST.map(() => new Vector3()); private gq = GHOST.map(() => new Quaternion());
  constructor(stage: Stage) {
    const r = new Rig(), j = joints(r); super(stage, 'sentinel', r, LOOK, SPEC); this.j = this.J = j; this.sheets.push(j.mantle, j.tab, ...j.skirt); this.assemble((c) => sculpt(c, r, j));
  }
  protected extra(e: Entity, dt: number, time: number) {
    const { rig: r, j } = this, A = e.action, held = A.name === 'phase' && A.t < A.dur * 0.44 ? 1 : 0, ph = e.phase - held, k0 = this.init ? 1 - Math.exp(-7 * dt) : 1; this.init = true;
    this.open += ((ph >= 2 ? 1 : 0) - this.open) * k0; this.burn += ((ph >= 3 ? 1 : 0) - this.burn) * k0; const dead = this.heat < 0.35 ? smooth(0.04, 0.35, this.heat) : 1;
    this.wield(j.sword, 1); r.q[j.burn].copyFrom(r.q[j.sword]); r.p[j.burn].copyFrom(r.p[j.sword]); r.s[j.burn] = this.burn * dead;
    r.follow(j.core); r.lq[j.core].set(0, 0, 0, 1); Quaternion.RotationYawPitchRollToRef(time * 0.9, Math.sin(time * 0.7) * 0.5, time * 0.6, this.Q); r.q[j.core].multiplyToRef(this.Q, r.q[j.core]); r.s[j.core] = this.open * dead * (1 + 0.08 * Math.sin(time * 5) + 0.12 * clamp(this.heat - 1.2, 0, 2));
    this.D.set(0, 0, 0.1 * this.open).rotateByQuaternionToRef(r.q[j.chest], this.D); r.p[j.core].addInPlace(this.D);
    r.follow(j.flame); r.s[j.flame] = dead * (0.92 + 0.08 * noise(time * 6, 0, 0) + 0.18 * clamp(this.heat - 1, 0, 2));
    for (let k = 0; k < 2; k++) {
      const s = k ? 1 : -1; Quaternion.RotationYawPitchRollToRef(s * this.open * 0.75, 0, s * -this.open * 0.12, r.lq[j.rib[k]]); r.fk(j.rib[k]); this.A.set(s * 0.1 * this.open, 0, 0.04 * this.open).rotateByQuaternionToRef(r.q[j.chest], this.A); r.p[j.rib[k]].addInPlace(this.A);
      r.rest[j.el[k]].subtractToRef(r.rest[j.sh[k]], this.A).normalize(); r.p[j.el[k]].subtractToRef(r.p[j.sh[k]], this.B).normalize(); this.A.rotateByQuaternionToRef(r.q[j.chest], this.A); const up = clamp(this.B.y - this.A.y, 0, 1.6), t = (this.lag[k] += (up * 0.4 - this.lag[k]) * Math.min(1, dt * 12)); r.lq[j.pa[k]].set(0, 0, Math.sin(s * t / 2), Math.cos(s * t / 2)); r.fk(j.pa[k]); r.p[j.pa[k]].y += t * 0.06;
      r.p[j.kn[k]].subtractToRef(r.p[j.th[k]], this.A).normalize(); this.B.set(s * 0.08, -1, 0.04).rotateByQuaternionToRef(r.q[j.hips], this.B); Vector3.LerpToRef(this.B, this.A, this.A.z > 0 ? 0.75 : 0.3, this.A); this.B.set(0, 0, 1).rotateByQuaternionToRef(r.q[j.hips], this.B); aim(DOWN, Z, this.A, this.B, r.q[j.tas[k]]); r.place(j.tas[k]);
    }
    for (let i = 0; i < j.shard.length; i++) { // hover, breathe outwards with power
      const q = j.shard[i]; Quaternion.RotationYawPitchRollToRef(0.35 * Math.sin(time * 0.8 + i * 1.7), 0.12 * Math.sin(time * 1.1 + i), 0.1 * Math.sin(time * 0.9 + i * 2.1), r.lq[q]); r.fk(q); r.p[q].subtractToRef(r.p[r.parent[q]], this.A); r.p[q].addInPlace(this.A.scaleInPlace(0.12 * clamp(this.heat - 0.7, 0, 1.6) + 0.05 * Math.sin(time * 1.6 + i * 1.3))); r.p[q].y += 0.04 * Math.sin(time * 1.4 + i * 0.9) - (1 - dead) * 0.5;
    }
    // spectral blades: fanned like a halo at rest, levelled at the front with the strike
    const xb = clamp(this.ch('xb'));
    for (let i = 0; i < 4; i++) {
      const f = (i - 1.5), a = f * 0.42; this.A.set(f * 0.62, 0.75 - Math.abs(f) * 0.22 + 0.06 * Math.sin(time * 1.5 + i), -0.72).rotateByQuaternionToRef(r.q[j.chest], this.A).addInPlace(r.p[j.chest]); this.D.set(Math.sin(a), Math.cos(a), -0.2);
      this.B.set(f * 0.75, 3.7 + 0.35 * (1.5 - Math.abs(f)), 0.35); Vector3.LerpToRef(this.A, this.B, xb, this.A); this.B.copyFrom(this.dirR).scaleInPlace(0.8); this.B.y -= 0.12; this.B.x += f * 0.12; this.B.z += 0.25; Vector3.LerpToRef(this.D, this.B, xb, this.D);
      const k = this.jumped ? 1 : 1 - Math.exp(-(9 - i) * dt); Vector3.LerpToRef(this.gp[i], this.A, k, this.gp[i]); aim(UP, X, this.D, X, this.Q); Quaternion.SlerpToRef(this.gq[i], this.Q, k, this.gq[i]); r.p[j.ghost[i]].copyFrom(this.gp[i]); r.q[j.ghost[i]].copyFrom(this.gq[i]); r.s[j.ghost[i]] = this.burn * dead;
    }
  }
  blades() { const s = this.seg[0]; this.world(this.A.copyFrom(this.dirR).scaleInPlace(0.6).addInPlace(this.gripR), s.base); this.world(this.A.copyFrom(this.dirR).scaleInPlace(3.0).addInPlace(this.gripR), s.tip); s.color = this.burn > 0.5 ? '#a06bff' : '#ff3b52'; return this.seg; }
}
