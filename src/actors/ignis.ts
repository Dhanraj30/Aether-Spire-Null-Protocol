import { Vector3 } from '@babylonjs/core';
import type { Entity } from '../core/types';
import type { Stage } from '../render/stage';
import { Biped, bipedJoints, BipedJoints, BipedSpec, Clip } from './monsters-biped';
import { black, cloth, clothH, cracks, fur, furH, leather, metal, metalH, ruby, rubyH, rubyHeat, seq, wood } from './monsters-paint';
import { hand, hinge } from './monsters-parts';
import { aim, Look, Rig, Sheet } from './monsters-rig';
import { add, atlas, atlasBump, Bind, clamp, Clay, Col, hex, mix, mixC, mixV, noise, norm, PlateOpts, samp, smooth, V } from './sculpt';

/** Ignis Warlord: a wolf-headed warlord in bronze and iron, his plate split by the furnace inside him. */
const IRON = hex('#a59da6'), DARK = hex('#6d646c'), EDGE = hex('#e6dcdc'), BRONZE = hex('#dc8450'), GILT = hex('#f0c084'), CLOTH = hex('#c8323c'), BONE = hex('#d8c4a4');
const HORN = { layer: 'soft', cell: 2 };
const FUR0 = hex('#4e4244'), FUR1 = hex('#a4958e'), FUR2 = hex('#d6c8ba'), CHAR = hex('#33262a'), HIDE = hex('#5c4e4e');
const coat = (light: number) => (v: number, k: number): Col => mixC(mixC(FUR0, mixC(FUR1, FUR2, light * (0.4 + 0.6 * k)), smooth(0, 0.5, v)), k > 0.8 ? hex('#ff7a36') : CHAR, smooth(0.62, 1, v) * (k > 0.8 ? 0.9 : 0.75));

const SPEC: BipedSpec = {
  hips: 1.92, hipX: 0.33, legs: [0.78, 0.74], shoulder: [0.8, 3.0, 0.02], arms: [0.8, 0.78], spine: 2.12, chest: 2.5, neck: 3.16, fist: 0.18, ankle: 0.38, heel: 0.26,
  stepH: 0.22, strideDur: 0.44, off: [-0.44, -0.56, 0.6],
  stance: [
    { py: -0.24, pz: -0.06, pw: 12, pp: 6, cp: 16, cw: 6, Rx: 1.12, Ry: 1.72, Rz: 0.62, Ra: 42, Rb: 6, Rr: -20, Lx: -0.62, Ly: 2.12, Lz: 0.98, La: 20, Lb: 70, Lr: 0, two: 0, fRx: 0.68, fRz: -0.3, fRw: 26, fLx: -0.6, fLz: 0.42, fLw: -10, heat: 0.8, hp: 4 },
    { py: -0.46, pz: -0.1, pw: -18, pp: 16, cp: 26, cw: 4, hp: -4, Rx: 1.1, Ry: 1.65, Rz: 0.4, Ra: 48, Rb: 18, Rr: -40, Lx: -0.62, Ly: 1.95, Lz: 1.0, La: -28, Lb: 46, Lr: 30, fRx: 0.74, fRz: -0.6, fRw: 34, fLx: -0.62, fLz: 0.5, fLw: -10, heat: 1.2 },
  ],
  clips: {
    // one-handed, right to left, buckler thrown wide as a counterweight
    'windup:cleave': [
      { t: 0.42, e: 'out', p: { pw: 36, cw: 46, cr: -6, cp: 10, py: -0.34, px: 0.1, Rx: 1.25, Ry: 2.55, Rz: -0.55, Ra: 128, Rb: 24, Rr: -90, Lx: -0.35, Ly: 2.2, Lz: 1.15, La: 40, Lb: 60, fRx: 0.78, fRz: -0.6, fRw: 60, fLx: -0.55, fLz: 0.45, heat: 1.1, xb: 0.35 } },
      { t: 1, p: { pw: 44, cw: 54, py: -0.44, Ra: 148, Rb: 28, Rz: -0.75, shake: 1, heat: 1.5, xb: 0.5 } },
      { s: 0, e: 'in', p: { pw: -8, cw: 0, cp: 20, py: -0.44, pz: 0.25, Rx: 0.4, Ry: 1.75, Rz: 1.55, Ra: 4, Rb: -8, Rr: -90, Lx: -1.1, Ly: 2.0, Lz: 0.3, La: -50, Lb: 60, shake: 0, fLz: 0.8, fLx: -0.66, xb: 1 } }, { s: 0.17, p: {} },
    ],
    'attack:cleave': [
      { t: 0.35, e: 'out', p: { pw: -46, cw: -44, cp: 22, py: -0.5, pz: 0.28, Rx: -0.65, Ry: 1.8, Rz: 1.05, Ra: -112, Rb: 0, Rr: -90, Lx: -1.35, Ly: 2.05, Lz: -0.35, La: -90, Lb: 50, fLz: 0.8, fLx: -0.66, heat: 1.2, xb: 1 } },
      { t: 1, p: { pw: -50, cw: -50, Ra: -126, Rb: 4, heat: 0.9, xb: 0.3 } },
    ],
    // overhead, leaps in the last 0.3 s
    'windup:slam': [
      { t: 0.45, e: 'out', p: { pw: 0, cw: 8, cp: -20, pp: -6, py: -0.02, Rx: 0.18, Ry: 3.7, Rz: 0.1, two: 1, xb: 0.4, Ra: 0, Rb: 128, Rr: 0, hp: 4, fRx: 0.5, fRz: -0.35, fLx: -0.5, fLz: 0.25, heat: 1.05 } },
      { t: 1, p: { cp: -27, py: -0.34, Rb: 146, Ry: 3.72, Rz: -0.08, shake: 1, heat: 1.5, xb: 0.7 } },
      { s: 0.15, e: 'out', p: { cp: -18, py: 0.32, fRy: 0.42, fLy: 0.5, fRz: -0.5, fLz: 0.1, Rb: 128, Rz: 0.1, shake: 0 } },
      { s: 0, e: 'in', p: { cp: 34, pp: 16, py: -0.5, pz: 0.1, fRy: 0, fLy: 0, fRx: 0.62, fRz: -0.45, fLx: -0.58, fLz: 0.62, Rx: 0.12, Ry: 1.35, Rz: 1.35, Ra: 0, Rb: -26, Rr: 0, two: 1, xb: 1 } }, { s: 0.31, p: {} },
    ],
    'attack:slam': [
      { t: 0.18, e: 'out', p: { cp: 42, pp: 20, py: -0.62, pz: 0.1, pw: 0, cw: 8, fRx: 0.62, fRz: -0.45, fLx: -0.58, fLz: 0.62, Rx: 0.12, Ry: 1.2, Rz: 1.3, Ra: 0, Rb: -30, Rr: 0, two: 1, xb: 1, shake: 2.5, hp: -10, heat: 1.4 } },
      { t: 0.6, p: { shake: 0.4, Rb: -28, Ry: 1.24 } }, { t: 1, p: { shake: 0, heat: 1, xb: 0.2 } },
    ],
    // buckler rush: low behind the shield
    'windup:charge': [
      { t: 0.45, e: 'out', p: { pw: 46, cw: 10, cp: 30, pp: 12, cr: 6, py: -0.52, pz: -0.3, Rx: 1.1, Ry: 1.7, Rz: -0.75, Ra: 150, Rb: 10, Rr: 0, Lx: -0.12, Ly: 2.3, Lz: 1.25, La: 60, Lb: 40, hw: 0, hp: 2, fRx: 0.5, fRz: -0.95, fRw: 40, fLx: -0.45, fLz: 0.5, fLw: -10, heat: 1.1, xb: 0.2 } },
      { t: 1, p: { py: -0.66, pz: -0.45, cp: 36, shake: 1.2, heat: 1.5, xb: 0.5 } },
      { s: 0, e: 'in', p: { pz: 0.35, py: -0.46, cp: 38, pp: 20, shake: 0, fRz: 0.3, fLz: -0.4, xb: 1 } }, { s: 0.12, p: {} },
    ],
    'attack:charge': [
      { t: 0.75, e: 'lin', p: { pw: 42, cw: 8, cp: 38, pp: 20, py: -0.44, pz: 0.3, Rx: 1.1, Ry: 1.7, Rz: -0.75, Ra: 150, Rb: 10, Lx: -0.12, Ly: 2.3, Lz: 1.25, La: 60, Lb: 40, fRx: 0.38, fRz: 0, fRw: 0, fLx: -0.38, fLz: 0, heat: 1.5, xb: 1 } },
      { t: 1, p: { pw: 10, pp: 8, cp: 20, py: -0.5, pz: -0.1, Lx: -0.8, Lz: 1.2, La: -30, fLz: 0.7, fRz: -0.5, fRx: 0.6, heat: 1, xb: 0.3 } },
    ],
    '2/windup:charge': [
      { t: 0.45, e: 'out', p: { pw: -40, cw: -10, cp: 34, pp: 14, py: -0.75, pz: -0.3, two: 0, Rx: 0.95, Ry: 1.45, Rz: -0.55, Ra: 165, Rb: 14, Rr: 0, Lx: -0.95, Ly: 1.5, Lz: -0.5, La: -165, Lb: 14, Lr: 0, hp: -20, fRx: 0.5, fRz: -1, fRw: 40, fLx: -0.5, fLz: 0.5 } },
      { t: 1, p: { py: -0.86, pz: -0.45, shake: 1.2, heat: 1.45 } }, { s: 0, e: 'in', p: { pz: 0.3, py: -0.6, shake: 0, fRz: 0.3, fLz: -0.4 } }, { s: 0.12, p: {} },
    ],
    '2/attack:charge': [
      { t: 0.7, e: 'lin', p: { pw: -20, cw: 0, cp: 38, pp: 22, py: -0.55, pz: 0.3, two: 0, Rx: 0.95, Ry: 1.45, Rz: -0.55, Ra: 165, Rb: 14, Lx: -0.95, Ly: 1.5, Lz: -0.5, La: -165, Lb: 14, fRx: 0.35, fRz: 0, fRw: 0, fLx: -0.35, fLz: 0 } },
      { t: 1, e: 'out', p: { pw: -10, cp: 26, pp: 8, py: -0.6, Rx: 0.7, Ry: 1.7, Rz: 1.0, Ra: 30, Rb: -4, Rr: -90, Lx: -0.7, Ly: 1.7, Lz: 1.0, La: -30, Lb: -4, Lr: 90, fLz: 0.7, fRz: -0.5, fRx: 0.6 } },
    ],
    // five alternating cuts, one every 0.22 s; blades crossed high like shears first
    'windup:flurry': [
      { t: 0.4, e: 'out', p: { two: 0, pw: 0, cw: 0, cp: -8, pp: 4, py: -0.42, Rx: 0.72, Ry: 3.5, Rz: 0.35, Ra: -38, Rb: 62, Rr: 20, Lx: -0.72, Ly: 3.5, Lz: 0.35, La: 38, Lb: 62, Lr: -20, hp: -4, fRz: -0.45, fLz: 0.45 } },
      { t: 1, p: { cp: -16, py: -0.58, Rx: 0.98, Lx: -0.98, Ry: 3.4, Ly: 3.4, Ra: 40, La: -40, Rb: 100, Lb: 100, Rz: 0, Lz: 0, shake: 1.2, heat: 1.6, xb: 0.7 } },
      { s: 0, e: 'in', p: { cw: -24, cp: 18, Rx: 0.2, Ry: 2.1, Rz: 1.25, Ra: -8, Rb: 0, Rr: -45, Lx: -1.0, Ly: 3.2, Lz: 0.0, La: -50, Lb: 95, Lr: 45, shake: 0 } }, { s: 0.13, p: {} },
    ],
    'attack:flurry': ((): Clip => {
      const k: Clip = [], hit = (i: number, t: number) => {
        const m = i % 2, s = m ? 1 : -1, z = 0.14 * i;
        k.push({ t, e: 'in', p: { cw: 28 * s, cp: 22, pw: 12 * s, pz: z, py: -0.55, two: 0, [m ? 'Lx' : 'Rx']: -0.15 * s * -1, [m ? 'Ly' : 'Ry']: 2.0, [m ? 'Lz' : 'Rz']: 1.3, [m ? 'La' : 'Ra']: 10 * s, [m ? 'Lb' : 'Rb']: -4, [m ? 'Lr' : 'Rr']: 50 * s, heat: 1.5 } as any });
        k.push({ t: t + 0.07, e: 'out', p: { cw: 48 * s, [m ? 'Lx' : 'Rx']: 0.5 * s, [m ? 'Ly' : 'Ry']: 1.5, [m ? 'Lz' : 'Rz']: 0.85, [m ? 'La' : 'Ra']: 88 * s, [m ? 'Lb' : 'Rb']: -22, [m ? 'Rx' : 'Lx']: 0.95 * s, [m ? 'Ry' : 'Ly']: 3.1, [m ? 'Rz' : 'Lz']: 0.2, [m ? 'Ra' : 'La']: 60 * s, [m ? 'Rb' : 'Lb']: 70, [m ? 'Rr' : 'Lr']: -45 * s, fLz: 0.45 + z, fRz: -0.35 + z } as any });
      };
      for (let i = 0; i < 5; i++) hit(i, Math.max(0.001, (i * 0.22) / 1.2)); k.push({ t: 1, p: { cp: 24, heat: 1.2, xb: 0.3 } }); return k;
    })(),
    // whirl: arms out, body turns; root yaw is untouched so the pelvis channel does the turning
    'windup:spin': [
      { t: 0.42, e: 'out', p: { two: 0, pw: 62, cw: 42, cp: 12, pp: 6, py: -0.62, Rx: 0.75, Ry: 1.9, Rz: -0.85, Ra: 165, Rb: 4, Rr: -90, Lx: 0.55, Ly: 2.05, Lz: 0.55, La: 120, Lb: 6, Lr: -90, fRx: 0.45, fRz: -0.7, fLx: -0.45, fLz: 0.5 } },
      { t: 1, p: { pw: 74, cw: 50, py: -0.75, Ra: 185, La: 140, shake: 1.2, heat: 1.6, xb: 0.7 } },
      { s: 0, e: 'in', p: { pw: 0, cw: 0, cp: 14, Rx: 1.45, Ry: 1.95, Rz: 0.15, Ra: 85, Rb: 0, Lx: -1.45, Ly: 1.95, Lz: 0.15, La: -85, Lb: 0, shake: 0 } }, { s: 0.14, p: {} },
    ],
    'attack:spin': [
      { t: 0.75, e: 'lin', p: { two: 0, xa: -540, pw: 0, cw: 0, cp: 14, pp: 4, py: -0.5, Rx: 1.45, Ry: 1.95, Rz: 0.15, Ra: 85, Rb: 0, Rr: -90, Lx: -1.45, Ly: 1.95, Lz: 0.15, La: -85, Lb: 0, Lr: -90, heat: 1.5, fRx: 0.45, fRz: 0, fLx: -0.45, fLz: 0 } },
      { t: 1, e: 'out', p: { xa: -720, py: -0.7, cp: 24, Rz: 0.5, Lz: 0.5, heat: 1.1, fRx: 0.7, fRz: -0.4, fLx: -0.6, fLz: 0.5 } },
    ],
    stagger: [
      { t: 0.14, e: 'out', p: { xb: 0.9, cp: -14, pp: -8, cw: 22, cr: 8, py: -0.3, pz: -0.35, hp: -16, Rx: 0.85, Ry: 1.6, Rz: 0.35, Ra: 70, Rb: -35, two: 0, Lx: -1.15, Ly: 2.6, Lz: 0.2, La: -60, Lb: 40, oL: 0.9, fRz: -0.8, fLz: -0.1, heat: 0.5 } },
      { t: 0.5, p: { cp: 30, pp: 10, cw: 10, py: -0.62, pz: -0.2, hp: 18, Ry: 1.35, Rz: 0.8, Rb: -42, Lx: -0.55, Ly: 1.3, Lz: 0.55, La: 0, Lb: 0 } },
      { t: 0.8, p: { cp: 26, py: -0.55 } }, { t: 1, p: 'stance' },
    ],
    hurt: [{ t: 0.3, e: 'out', p: { xb: 0.6, cp: -4, cw: 16, py: -0.24, pz: -0.12 } }, { t: 1, p: 'stance' }],
    phase: [
      { t: 0.22, e: 'out', p: { cp: 34, pp: 10, py: -0.55, hp: 14, pw: 0, cw: 0, two: 0, Rx: 0.75, Ry: 1.7, Rz: 1.0, Ra: 0, Rb: 60, Lx: -0.6, Ly: 1.9, Lz: 1.1, fRx: 0.65, fRz: -0.2, fLx: -0.65, fLz: 0.2, shake: 1, heat: 1.2 } },
      { t: 0.42, e: 'in', p: { shake: 2.5, py: -0.62, heat: 1.6 } },
      { t: 0.54, e: 'out', p: { two: 0, xb: 1, cp: -14, pp: -4, hp: -16, py: -0.12, Rx: 1.35, Ry: 2.75, Rz: 0.1, Ra: 100, Rb: 25, Rr: -90, Lx: -1.35, Ly: 2.75, Lz: 0.1, La: -100, Lb: 25, Lr: 90, shake: 3 } },
      { t: 0.85, p: { shake: 2, xb: 1, cp: -12 } }, { t: 1, p: 'stance' },
    ],
    death: [
      { t: 0.2, e: 'out', p: { xb: 1, cp: -10, py: -0.3, hp: -20, two: 0, Rx: 0.9, Ry: 1.9, Rz: 0.3, Ra: 40, Rb: -20, Lx: -1.0, Ly: 2.2, Lz: 0.3, La: -60, Lb: 30, oL: 0.8, shake: 1.5, heat: 1.5 } },
      { t: 0.55, e: 'in', p: { py: -1.12, pz: -0.1, cp: 18, pp: 6, hp: 20, fRx: 0.4, fRz: -0.75, fLx: -0.42, fLz: 0.55, Rx: 0.55, Ry: 1.35, Rz: 0.75, Ra: 10, Rb: -28, Lx: -0.5, Ly: 1.05, Lz: 0.75, La: 0, Lb: -10, shake: 0 } },
      { t: 0.8, e: 'out', p: { py: -1.18, cp: 44, pp: 14, hp: 34, heat: 0.4, Ry: 1.1, Ly: 0.72 } }, { t: 1, p: { heat: 0.12, cp: 48 } },
    ],
  },
};

interface J extends BipedJoints { pa: number[]; tas: number[]; jaw: number; ear: number[]; axe: number; buck: number; bl: number[]; loin: Sheet; rag: Sheet; tail: Sheet }
const AXE: V = [5, 2, 0], BL: V[] = [[-7, 2, 0], [7, 2, 0]], BUCK: V = [-5, 2, 0], HEAD: V = [0, 3.16, 0.24], TAIL0: V = [0, 1.9, -0.34];
const tailAt = (t: number): V => [0, TAIL0[1] - 0.16 * t - 0.75 * t * t, TAIL0[2] - 1.35 * t + 0.1 * t * t];
function joints(r: Rig): J {
  const b = bipedJoints(r, SPEC) as J; r.rest[b.head].set(...HEAD);
  b.jaw = r.j('jaw', b.head, add(HEAD, [0, -0.02, 0.1])); b.ear = [-1, 1].map((k) => r.j('ear', b.head, add(HEAD, [0.2 * k, 0.3, -0.08])));
  b.pa = [-1, 1].map((k) => r.j('pa', b.chest, [0.72 * k, 3.08, 0])); b.tas = [-1, 1].map((k) => r.j('tas', b.hips, [0.34 * k, 1.98, 0.05]));
  b.axe = r.j('axe', -1, AXE); b.buck = r.j('buck', -1, BUCK); b.bl = BL.map((p) => r.j('bl', -1, p));
  const legs = [0, 1].flatMap((k) => [{ a: b.th[k], b: b.kn[k], r: 0.27 }, { a: b.kn[k], b: b.an[k], r: 0.2 }]);
  b.loin = new Sheet(r, 2, 5, b.hips, (i, k) => [(i - 0.5) * 0.4, 1.94 - k * 0.27, 0.4 + k * 0.02], legs, 'loin'); b.loin.stiff = 2;
  b.rag = new Sheet(r, 2, 5, b.hips, (i, k) => [(i - 0.5) * 0.62, 1.94 - k * 0.27, -0.36 - k * 0.03], legs, 'rag'); b.rag.stiff = 2;
  b.tail = new Sheet(r, 1, 8, b.hips, (_i, k) => tailAt(k / 7), legs, 'tail'); b.tail.stiff = 16; b.tail.gravity = 3; b.tail.wind = 2.2; b.tail.drag = 2.5; b.tail.floor = 0.2;
  return b;
}

function sculpt(c: Clay, R: Rig, j: J) {
  c.lod = 0.94;
  const rest = (i: number): V => [R.rest[i].x, R.rest[i].y, R.rest[i].z];
  const iron: Partial<PlateOpts> = { col: IRON, trimCol: EDGE, edgeCol: hex('#fff4ea'), backCol: hex('#3a3036'), cell: 0, th: 0.035, trim: 0.034, trimH: 0.015, bevel: 0.016 };
  const under = { sides: { t: false, s: false } };
  const brz: Partial<PlateOpts> = { ...iron, col: BRONZE, trimCol: IRON, edgeCol: hex('#ffe2ba') };
  const P = (o: PlateOpts, base = iron) => c.plate({ ...base, ...o } as PlateOpts);
  const pelt = { layer: 'soft', cell: 1 }, hide = { layer: 'soft', cell: 1, col: HIDE };

  // --- body under the plate
  const trunk: Bind = (p) => { const a = smooth(1.95, 2.25, p[1]), b = smooth(2.32, 2.62, p[1]); return [j.hips, 1 - a, j.spine, a * (1 - b), j.chest, a * b]; };
  c.loft([[0, 1.72, 0], [0, 2.02, 0], [0, 2.32, 0.02], [0, 2.7, 0.03], [0, 3.02, 0.0], [0, 3.2, 0.08]], { rx: [0.3, 0.38, 0.38, 0.6, 0.56, 0.3], rf: [0.24, 0.3, 0.29, 0.44, 0.34, 0.24], pow: 2.3, seg: 20, rings: 14, bone: trunk, rep: [4, 3], ...hide });
  // neck
  c.loft([[0, 2.95, -0.02], [0, 3.14, 0.1], add(HEAD, [0, 0.1, -0.04])], { rx: [0.4, 0.33, 0.24], seg: 14, rings: 6, front: [0, 0, 1], bone: (p) => { const t = smooth(2.98, 3.22, p[1]); return [j.chest, 1 - t, j.head, t]; }, ...hide });

  c.set({ layer: 'body', bone: j.chest, cell: 0 });
  const chestP: PlateOpts = { path: [[0, 3.08, 0.04], [0, 2.9, 0.04], [0, 2.62, 0.05], [0, 2.38, 0.02]], rx: [0.44, 0.66, 0.64, 0.45], rz: [0.36, 0.5, 0.52, 0.36], ang: [0.95, 1.32, 1.38, 1.2], keel: 0.08, tip: 0.1, tipT: 0.1, nu: 14, nv: 8, ...brz, th: 0.05, trim: 0.05, trimH: 0.02 };
  P(chestP, brz); const cAt = c.plateAt(chestP);
  c.rivets(cAt, [-0.93, 0.93].flatMap((u) => [0.12, 0.32, 0.52, 0.72, 0.88].map((v) => [u, v] as [number, number])), 0.024, [0, 0, 1], { col: EDGE });
  // overlaid iron sternum guard with the forge core
  c.shell((u, v) => { const w = 0.3 * (1 - v) ** 0.7 + 0.03, p = cAt(u * w * (1 + 0.5 * Math.abs(u) * (1 - v)), 0.06 + v * 0.8 - 0.1 * Math.abs(u) * (1 - v)); return add(p, norm([p[0] * 0.6, 0, p[2]]), 0.035); }, { ...iron, nu: 6, nv: 6, trim: 0.03, trimH: 0.016 });
  c.onto(add(cAt(0, 0.34), [0, 0, 0.05]), [0, 0.12, 1], () => {
    c.loft([[0, 0, -0.05], [0, 0, 0.02], [0, 0, 0.035]], { seg: 18, rx: [0.13, 0.125, 0.1], cap: 'flat', col: GILT, rings: 3, front: [0, 1, 0] });
    c.loft([[0, 0, 0], [0, 0, 0.05], [0, 0, 0.085]], { seg: 14, rx: [0.09, 0.075, 0.02], cap: 'flat', rings: 5, layer: 'glow', col: (_u, v) => mixC([1, 0.2, 0.08], [1, 0.7, 0.4], v), front: [0, 1, 0] });
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; c.horn([[Math.sin(a) * 0.1, Math.cos(a) * 0.1, 0.02], [Math.sin(a) * 0.15, Math.cos(a) * 0.15, 0.035], [Math.sin(a) * 0.2, Math.cos(a) * 0.2, 0.02]], 0.026, { rings: 3, seg: 6, col: IRON }); }
  });
  P({ path: [[0, 3.04, 0], [0, 2.85, -0.02], [0, 2.6, 0], [0, 2.38, 0]], rx: [0.48, 0.66, 0.6, 0.45], rz: [0.3, 0.46, 0.44, 0.33], ang: [1.1, 1.36, 1.35, 1.2], yaw: Math.PI, keel: 0.04, nu: 10, nv: 6 }, brz);
  for (let i = 0; i < 3; i++) P({ path: [[0, 2.48 - i * 0.14, 0.01], [0, 2.3 - i * 0.14, 0.01]], rx: [0.43 - i * 0.01, 0.45 - i * 0.01], rz: [0.36, 0.38], ang: 1.55, tip: 0.3, tipT: 0.26, keel: 0.03, nu: 10, nv: 2, ...under, bone: i < 2 ? j.spine : j.hips }, i % 2 ? brz : iron);
  for (let i = 0; i < 2; i++) P({ path: [[0, 2.46 - i * 0.18, 0], [0, 2.22 - i * 0.18, 0]], rx: 0.43, rz: 0.36, ang: 1.5, yaw: Math.PI, nu: 6, nv: 2, ...under, bone: j.spine });

  // --- belt
  c.set({ bone: j.hips });
  c.loft([[0, 1.88, 0], [0, 2.06, 0]], { rx: 0.46, rf: 0.38, pow: 2.3, seg: 24, rings: 2, col: hex('#7e4a36'), cell: 2, layer: 'soft' });
  for (const y of [1.89, 2.05]) c.loft([[0, y - 0.015, 0], [0, y + 0.015, 0]], { rx: 0.475, rf: 0.395, pow: 2.3, seg: 24, rings: 1, col: GILT });
  c.shell((u, v) => { const w = 0.24 * Math.sqrt(1 - (v * 2 - 1) ** 2 * 0.85); return [u * w, 2.13 - v * 0.38, 0.42 + 0.05 * (1 - u * u)]; }, { ...iron, nu: 6, nv: 5, trimCol: GILT });
  c.onto([0, 1.95, 0.485], [0, 0, 1], () => c.loft([[0, 0, 0], [0, 0, 0.05]], { seg: 14, rx: [0.07, 0.05], rings: 2, front: [0, 1, 0], layer: 'glow', col: [1, 0.3, 0.12] }));
  for (let i = 0; i < 9; i++) { const t = i / 8, a = mix(0.6, 1.9, t), y = 1.9 - Math.sin(t * Math.PI) * 0.17; c.onto([Math.sin(a) * 0.54, y, Math.cos(a) * 0.48], i % 2 ? [Math.sin(a), 0, Math.cos(a)] : [0.2, 1, 0], () => c.loft([[0, 0.045, 0], [0.03, 0, 0], [0, -0.045, 0], [-0.03, 0, 0], [0, 0.045, 0]], { rx: 0.012, seg: 5, rings: 8, cap: 'none', col: EDGE })); }

  c.both((k, s) => limbs(c, k, s, j, rest, P, iron, brz, pelt, hide));
  wolf(c, j, pelt);
  mane(c, j, pelt);

  // --- tail
  const tb: Bind = (p) => { let t = (TAIL0[2] - p[2]) / 1.3; t = clamp(t + 0.04 * t); return j.tail.bind(0, t); }, tr = [0.09, 0.15, 0.21, 0.22, 0.17, 0.05];
  c.loft(Array.from({ length: 8 }, (_, i) => tailAt(i / 7 * 0.94)), { rx: tr.map((x) => x * 0.8), seg: 10, rings: 14, front: [0, 1, 0], bone: tb, ...hide });
  c.pelt((u, v) => { const t = v * 0.94, p = tailAt(t), a = u * Math.PI, q = samp(tr, t) * 0.8; return [Math.sin(a) * q, p[1] + Math.cos(a) * q * 0.85, p[2] - Math.cos(a) * q * 0.5]; },
    { nu: 9, nv: 10, l: 0.38, r: 0.076, lift: 0.22, curl: 0.2, comb: (_u, v) => norm([0, -0.12 - 1.1 * v, -1]), out: (u) => [Math.sin(u * Math.PI), Math.cos(u * Math.PI), -0.4], col: coat(0.7), bone: tb, ...pelt });
  drapes(c, j);
  weapons(c, j);
  c.occlude(0.08, 0.6);
}

type Plate = (o: PlateOpts, base?: Partial<PlateOpts>) => void;
function limbs(c: Clay, k: 0 | 1, s: number, j: J, rest: (i: number) => V, P: Plate, iron: Partial<PlateOpts>, brz: Partial<PlateOpts>, pelt: { layer: string; cell: number }, hide: { layer: string; cell: number; col: Col }) {
  const at = (i: number): V => { const p = rest(i); return [p[0] * s, p[1], p[2]]; };
  const th = at(j.th[k]), kn = at(j.kn[k]), an = at(j.an[k]), sh = at(j.sh[k]), el = at(j.el[k]), wr = at(j.wr[k]);
  c.set({ layer: 'body', cell: 0 });
  // tassets: shingled lames that ride the thigh
  const lames = (yaw: number, n: number, w: number, L: number, bone: number) => { for (let i = n - 1; i >= 0; i--) { const y = 2.0 - (i * L) / n; P({ path: [[0.02, y, 0], [0.03, y - (L / n) * 1.35, 0]], rx: 0.46 + i * 0.035, rz: 0.4 + i * 0.035, ang: [w * (1 - i * 0.05), w * (1 - (i + 1) * 0.06)], yaw, tip: i === n - 1 ? 0.4 : 0.2, keel: 0.03, nu: 5, nv: 2, bone, sides: { t: false } }, i % 2 ? brz : iron); } };
  lames(0.7, 4, 0.36, 0.7, j.tas[k]); lames(1.5, 4, 0.42, 0.72, j.tas[k]); lames(2.4, 3, 0.42, 0.52, j.hips);

  // --- digitigrade leg
  c.loft([add(th, [0, 0.12, -0.02]), add(th, [0.03, -0.3, 0.0]), add(kn, [0, 0.06, 0.0]), add(kn, [0, -0.3, -0.03]), add(an, [0, 0.0, -0.02])], { rx: [0.28, 0.27, 0.18, 0.16, 0.085], rf: [0.26, 0.29, 0.18, 0.12, 0.08], rb: [0.3, 0.28, 0.17, 0.19, 0.1], seg: 12, rings: 13, rep: [3, 4], bone: hinge(j.th[k], j.kn[k], rest(j.kn[k]), [0, -1, 0], 0.12), ...hide });
  c.pelt((u, v) => { const a = Math.PI + u * 1.9, y = mix(th[1] - 0.2, kn[1] - 0.12, v), q = mix(0.28, 0.18, v); return [mix(th[0], kn[0], v) + Math.sin(a) * q, y, Math.cos(a) * q]; },
    { nu: 9, nv: 5, l: 0.32, r: 0.072, lift: 0.25, comb: () => [0, -1, -0.12], out: (u) => [Math.sin(Math.PI + u * 1.9), 0, Math.cos(Math.PI + u * 1.9)], col: coat(0.25), bone: hinge(j.th[k], j.kn[k], rest(j.kn[k]), [0, -1, 0], 0.12), seed: 5 + k, ...pelt });
  c.set({ bone: j.th[k] });
  c.limb(th, kn, [0, 0, 1], (L) => { for (const [a, b, r, i] of [[0.3, 0.62, 0.29, 1], [0.54, 0.92, 0.25, 0]]) P({ path: [[0, -a * L, 0.01], [0, -b * L, 0.01]], rx: [r, r - 0.03], rz: [r + 0.03, r], ang: 1.35, yaw: 0.35, keel: 0.045, tip: 0.18, nu: 8, nv: 3 }, i ? brz : iron); });
  c.set({ bone: j.kn[k] });
  c.limb(add(kn, [0, 0.16, 0]), add(kn, [0, -0.2, 0]), [0, 0, 1], () => {
    P({ path: [[0, 0.06, 0.03], [0, -0.14, 0.06], [0, -0.36, 0.02]], rx: [0.17, 0.225, 0.16], rz: [0.17, 0.25, 0.17], ang: [1.0, 1.5, 0.9], keel: 0.06, tip: 0.15, tipT: 0.3, nu: 10, nv: 6 });
    c.horn([[0, -0.14, 0.3], [0, -0.1, 0.42], [0, 0.02, 0.5]], 0.06, { ...HORN, col: BONE, seg: 9 });
  });
  c.limb(add(kn, [0, -0.2, 0]), an, [0, 0, 1], (L) => {
    P({ path: [[0, 0, 0.01], [0, -L * 0.4, 0.0], [0, -L * 0.9, 0.0]], rx: [0.185, 0.18, 0.13], rz: [0.18, 0.17, 0.14], ang: 1.6, keel: 0.06, nu: 8, nv: 6, tipT: 0.2 }, brz);
    P({ path: [[0, -0.02, -0.03], [0, -L * 0.4, -0.03], [0, -L * 0.86, -0.01]], rx: [0.18, 0.175, 0.13], rz: [0.2, 0.2, 0.13], ang: 1.45, yaw: Math.PI, nu: 6, nv: 4 }, iron);
  });
  // hock, wraps, paw
  c.set({ bone: j.an[k] }); const f = an[0], z0 = an[2];
  c.loft([[f, 0.42, z0 - 0.03], [f, 0.3, z0 + 0.03], [f, 0.13, z0 + 0.14], [f, 0.09, z0 + 0.3]], { rx: [0.09, 0.095, 0.125, 0.15], rf: [0.1, 0.09, 0.09, 0.09], rb: [0.09, 0.075, 0.07, 0.06], front: [0, 1, 0.6], seg: 12, rings: 8, ...hide });
  for (let i = 0; i < 3; i++) c.loft([[f, 0.33 - i * 0.055, z0 + 0.0 + i * 0.035], [f, 0.29 - i * 0.055, z0 + 0.025 + i * 0.035]], { rx: 0.118, rings: 1, seg: 12, front: [0, 0.4, 1], col: hex('#7a4638'), cell: 2, layer: 'soft' });
  for (let i = 0; i < 4; i++) {
    const a = (i - 1.5) * 0.3, dx = Math.sin(a), dz = Math.cos(a), b: V = [f + dx * 0.24, 0.075, z0 + 0.22 + dz * 0.1], t: V = [b[0] + dx * 0.17, 0.065, b[2] + dz * 0.17];
    c.loft([b, add(mixV(b, t, 0.55), [0, 0.035, 0]), t], { rx: [0.055, 0.062, 0.045], rf: [0.06, 0.07, 0.045], front: [0, 1, 0], seg: 9, rings: 5, ...hide });
    c.horn([add(t, [0, 0.01, 0]), add(t, [dx * 0.1, 0.015, dz * 0.1]), add(t, [dx * 0.17, -0.055, dz * 0.17])], 0.036, { seg: 7, rings: 5, ...HORN, col: BONE });
  }
  c.pelt((u, v) => [f + Math.sin(u * 1.5) * 0.13, 0.17 - Math.abs(u) * 0.07 + (1 - v) * 0.08, z0 + 0.1 + v * 0.16], { nu: 6, nv: 2, l: 0.15, r: 0.05, lift: 0.2, comb: (u) => [u * 0.4, -0.3, 1], out: (u) => [u, 1, 0.2], col: coat(0.2), ...pelt });
  c.horn([[f + 0.08, 0.38, z0 - 0.1], [f + 0.1, 0.42, z0 - 0.2], [f + 0.12, 0.52, z0 - 0.28]], 0.045, { ...HORN, col: BONE });

  // --- arm
  c.loft([add(sh, [-0.1, 0.02, 0]), add(sh, [0.04, -0.25, 0]), add(el, [0, 0.04, 0]), add(el, [0, -0.25, 0]), add(wr, [0, 0.02, 0])], { rx: [0.25, 0.22, 0.155, 0.165, 0.1], seg: 11, rings: 12, rep: [3, 4], bone: hinge(j.sh[k], j.el[k], rest(j.el[k]), [0, -1, 0], 0.09), ...hide });
  c.pelt((u, v) => { const a = u * Math.PI, y = mix(sh[1] - 0.22, el[1] + 0.12, v), q = mix(0.22, 0.165, v); return [mix(sh[0], el[0], (v + 0.3) / 1.3) + 0.02 + Math.sin(a) * q, y, sh[2] + Math.cos(a) * q]; },
    { nu: 8, nv: 4, l: 0.28, r: 0.07, lift: 0.28, comb: () => [0.05, -1, -0.1], out: (u) => [Math.sin(u * Math.PI), 0, Math.cos(u * Math.PI)], col: coat(0.35), bone: j.sh[k], seed: 9 + k, ...pelt });
  c.pelt((u, v) => { const a = -1.75 + u * 0.8, y = mix(el[1] + 0.02, el[1] - 0.42, v); return [el[0] + Math.sin(a) * 0.15, y, el[2] + Math.cos(a) * 0.15 - 0.06]; }, { nu: 3, nv: 5, l: 0.24, r: 0.07, lift: 0.4, comb: () => [-0.1, -1, -0.5], out: () => [-0.3, 0, -1], col: coat(0.4), bone: j.el[k], seed: 14, ...pelt });
  c.set({ bone: j.el[k] });
  c.onto(add(el, [0.02, 0.0, -0.05]), [0.6, 0.1, -1], () => {
    c.shell((u, v) => { const a = u * 1.3, b = (v - 0.5) * 2.3; return [Math.sin(a) * Math.cos(b) * 0.21, -Math.sin(b) * 0.2, Math.cos(a) * Math.cos(b) * 0.19 - 0.02]; }, { ...iron, nu: 9, nv: 6 });
    c.horn([[0, 0, 0.14], [0, 0.03, 0.27], [0, 0.12, 0.4]], 0.055, { ...HORN, col: BONE, seg: 9 });
  });
  c.limb(el, wr, [0, 0, 1], (L) => {
    P({ path: [[0, -0.2 * L, 0], [0, -0.45 * L, 0], [0, -0.9 * L, 0]], rx: [0.195, 0.2, 0.145], rz: [0.195, 0.2, 0.145], ang: 1.9, yaw: 1.4, keel: 0.05, tipT: 0.25, nu: 12, nv: 6 }, brz);
    P({ path: [[0, -0.22 * L, 0], [0, -0.86 * L, 0]], rx: [0.175, 0.135], rz: [0.175, 0.135], ang: 1.35, yaw: 1.4 + Math.PI, nu: 6, nv: 4 }, iron);
    P({ path: [[0, -0.76 * L, 0], [0, -1.0 * L, 0]], rx: [0.15, 0.2], rz: [0.15, 0.2], ang: 2.7, yaw: 1.4, tip: 0.2, nu: 14, nv: 3 }, iron);
    for (let i = 0; i < 3; i++) c.horn([[0.2, -0.3 * L - i * 0.13, 0.03], [0.29, -0.27 * L - i * 0.13, 0.03], [0.35, -0.17 * L - i * 0.13, 0.02]], 0.036 - i * 0.004, { col: EDGE, rings: 5 });
  });
  hand(c, wr, 0.18, j.wr[k], j.f1[k], j.f2[k], { palm: hex('#54474a'), plate: IRON, edge: EDGE, claw: BONE }, 1);

  // --- pauldron: three lames under a riveted dome, two great horns
  const pc: V = [0.74, 2.98, 0.02];
  const band = (p0: number, p1: number, r0: number, r1: number, w: number, bone: number, base: Partial<PlateOpts>): ((u: number, v: number) => V) => {
    const q = (u: number, v: number): V => { const g = (mix(p0, p1, v) + 9 * (1 - u * u) * v) * Math.PI / 180, r = mix(r0, r1, v * v), t = u * w * Math.PI / 180, kk = (1 - Math.abs(u)) * 0.03; return [pc[0] + Math.sin(g) * Math.cos(t) * (r + kk) * 1.05, pc[1] + Math.cos(g) * (r + kk) * 0.95, pc[2] + Math.sin(g) * Math.sin(t) * r * 1.05]; };
    c.shell(q, { nu: 12, nv: 4, ...base, out: [0.7, 0.7, 0], bone }); return q;
  };
  const tuck = { sides: { t: false }, nu: 10, nv: 2 }; band(84, 116, 0.38, 0.44, 96, j.sh[k], { ...brz, ...tuck }); band(64, 98, 0.4, 0.465, 100, j.pa[k], { ...iron, ...tuck }); band(42, 78, 0.42, 0.49, 102, j.pa[k], { ...brz, ...tuck });
  const top = band(4, 58, 0.45, 0.53, 108, j.pa[k], { ...iron, trim: 0.05, th: 0.05, trimH: 0.02 });
  c.rivets(top, [-0.9, -0.6, -0.3, 0, 0.3, 0.6, 0.9].map((u) => [u, 0.93] as [number, number]), 0.024, [0.7, 0.7, 0], { col: GILT, bone: j.pa[k] });
  c.set({ bone: j.pa[k] });
  for (const [u, h, r] of [[-0.42, 0.34, 0.09], [0.34, 0.5, 0.115]]) {
    const p = top(u, 0.5), n = norm([1, 1, u * 0.8]), q = (t: number, up: number): V => add(add(p, n, h * t), [0.06 * t, up * h, 0]);
    c.horn([add(p, n, -0.03), q(0.45, 0.02), q(0.85, 0.2), q(1.05, 0.55)], r, { ridges: 5, depth: 0.1, rings: 11, seg: 9, taper: 0.65, ...HORN, col: (_u, v) => mixC(mixC(hex('#6e4a3a'), BONE, smooth(0.05, 0.4, v)), hex('#7a2a20'), smooth(0.75, 1, v) * 0.7) });
    c.onto(p, n, () => c.loft([[0, 0, -0.02], [0, 0, 0.05]], { rx: [r * 1.35, r * 1.15], rings: 1, seg: 12, col: GILT, front: [0, 1, 0] }));
  }
}

function wolf(c: Clay, j: J, pelt: { layer: string; cell: number }) {
  c.frame(HEAD, [1, 0, 0], [0, 1, 0], [0, 0, 1], () => {
    const face = (_u: number, v: number, p: V): Col => { const y = p[1] - HEAD[1]; return mixC(mixC(FUR1, FUR2, smooth(0.12, -0.02, y) * 0.9 + 0.15), hex('#5a4c4c'), smooth(0.55, 0.95, v) * 0.75 * smooth(0.0, 0.08, y) + 0.25 * smooth(0.2, 0.34, y)); };
    const skull: V[] = [[0, 0.08, -0.26], [0, 0.15, -0.06], [0, 0.165, 0.12], [0, 0.12, 0.25], [0, 0.085, 0.37], [0, 0.06, 0.49], [0, 0.045, 0.58]];
    const rx = [0.2, 0.285, 0.27, 0.19, 0.148, 0.128, 0.08], up = [0.2, 0.225, 0.205, 0.13, 0.095, 0.09, 0.06], dn = [0.2, 0.2, 0.15, 0.105, 0.09, 0.075, 0.035];
    c.loft(skull, { rx, rf: up, rb: dn, front: [0, 1, 0], pow: [2, 2.1, 2.3, 2.5, 2.6, 2.4, 2], seg: 24, rings: 20, bone: j.head, ...pelt, rep: [4, 3], col: face,
      disp: (u, v, p) => { // brow shelf, cheekbones, snarl creases across the muzzle
        const a = u * Math.PI * 2, top = Math.cos(a), side = Math.abs(Math.sin(a)), z = p[2];
        return 0.045 * Math.exp(-(((z - 0.2) / 0.06) ** 2)) * smooth(0.2, 0.75, top) * side * 1.6 - 0.045 * Math.exp(-(((z - 0.275) / 0.045) ** 2)) * smooth(-0.1, 0.5, top) * side + 0.035 * Math.exp(-(((z - 0.12) / 0.09) ** 2)) * smooth(0.6, 1, side) + 0.012 * Math.sin(z * 95) * smooth(0.27, 0.34, z) * smooth(0.54, 0.46, z) * smooth(0.1, 0.8, top) * (v > 0 ? 1 : 0);
      } });
    // nose
    c.loft([[0, 0.095, 0.55], [0, 0.092, 0.61], [0, 0.075, 0.65]], { rx: [0.058, 0.07, 0.036], rf: [0.04, 0.046, 0.025], front: [0, 1, 0], seg: 12, rings: 5, bone: j.head, layer: 'body', cell: 3, col: hex('#4a3a40') });
    // lower jaw, gums, tongue, furnace throat
    c.loft([[0, -0.03, 0.04], [0, -0.085, 0.18], [0, -0.095, 0.34], [0, -0.075, 0.49]], { rx: [0.18, 0.14, 0.108, 0.062], rf: [0.05, 0.025, 0.02, 0.02], rb: [0.1, 0.075, 0.055, 0.035], front: [0, 1, 0], pow: 2.5, seg: 16, rings: 10, bone: j.jaw, ...pelt, rep: [3, 2], col: (u, _v) => mixC(FUR2, hex('#7a3030'), smooth(0.2, 0.06, Math.min(u, 1 - u))) });
    c.loft([[0, -0.05, 0.12], [0, -0.055, 0.3], [0, -0.045, 0.4], [0, -0.06, 0.46]], { rx: [0.07, 0.065, 0.05, 0.02], rf: 0.022, front: [0, 1, 0], seg: 10, rings: 8, bone: j.jaw, layer: 'glow', col: (_u, v) => mixC([1, 0.45, 0.16], [0.55, 0.05, 0.05], smooth(0, 0.8, v)) });
    c.loft([[0, 0.0, -0.04], [0, -0.01, 0.12], [0, 0.0, 0.3]], { rx: [0.1, 0.12, 0.07], rf: [0.04, 0.05, 0.02], front: [0, 1, 0], seg: 12, rings: 6, bone: j.head, layer: 'glow', col: (_u, v) => mixC([1, 0.75, 0.38], [0.9, 0.16, 0.06], smooth(0.1, 0.9, v)) });
    c.both((k) => {
      const tooth = (z: number, l: number, r: number, low: boolean) => {
        z *= 0.86; const t = clamp((z - 0.1) / 0.48), x = (low ? mix(0.13, 0.058, t) : mix(0.175, 0.1, t ** 1.1)) * 0.93, y = low ? -0.07 : mix(0.03, -0.015, t);
        c.horn([[x, y, z], [x + 0.008, y + (low ? l : -l) * 0.55, z + 0.004], [x - 0.004, y + (low ? l : -l), z - 0.012]], r, { seg: 6, rings: 4, bone: low ? j.jaw : j.head, col: hex('#fff6e4'), ...HORN, noAO: true });
      };
      for (let i = 0; i < 6; i++) tooth(0.27 + i * 0.05, 0.045 + (i % 2) * 0.012, 0.015, false); tooth(0.6, 0.135, 0.026, false); tooth(0.655, 0.05, 0.014, false);
      for (let i = 0; i < 5; i++) tooth(0.24 + i * 0.055, 0.042, 0.014, true); tooth(0.53, 0.11, 0.023, true);
      // eyes: slit embers under the brow
      c.onto([0.15, 0.2, 0.268], [0.6, 0.1, 1], () => {
        c.loft([[-0.08, -0.03, -0.01], [0, 0, 0.012], [0.082, 0.045, -0.022]], { rx: [0.01, 0.05, 0.01], rf: [0.008, 0.012, 0.006], front: [0, 0, 1], seg: 12, rings: 8, bone: j.head, ...pelt, col: hex('#2c2024') });
        c.loft([[-0.07, -0.028, 0.008], [0, -0.002, 0.026], [0.07, 0.036, -0.006]], { rx: [0.006, 0.032, 0.005], rf: [0.008, 0.016, 0.006], front: [0, 0, 1], seg: 12, rings: 10, bone: j.head, layer: 'glow', col: (_u, v) => mixC([1, 0.3, 0.08], [1, 0.92, 0.6], Math.exp(-(((v - 0.45) / 0.2) ** 2))) });
      });
      for (let i = 0; i < 6; i++) { const t = i / 5; c.tuft([mix(0.055, 0.235, t), mix(0.205, 0.285, t), mix(0.3, 0.19, t)], [0.2 + t * 0.6, 0.75, 0.7], [0.85, 0.5, -0.35], 0.13, 0.042, { ...pelt, bone: j.head, lift: 0.1, curl: 0.5, col: (_u, v) => mixC(FUR0, FUR1, v * 0.7) }); }
      // short face fur, swept back from the muzzle
      c.pelt((u, v) => { const a = 0.12 + (u * 0.5 + 0.5) * 1.75, z = mix(0.42, 0.02, v), t = clamp((z + 0.26) / 0.84), q = samp(rx, t), h = samp(up, t); return [Math.sin(a) * q, samp(skull.map((p) => p[1]), t) + Math.cos(a) * h, z]; },
        { nu: 6, nv: 7, l: 0.13, r: 0.036, lift: 0.14, curl: 0.3, comb: (_u, _v, n) => norm([n[0] * 0.35, 0.05, -1]), out: (u) => [Math.sin(0.12 + (u * 0.5 + 0.5) * 1.75), Math.cos(0.12 + (u * 0.5 + 0.5) * 1.75), 0.3], bone: j.head, seed: 41, ...pelt,
          col: (v, k) => mixC(mixC(FUR1, FUR2, k), mixC(FUR0, FUR1, 0.5), v * 0.6), skip: (u, v) => { const a = 0.12 + (u * 0.5 + 0.5) * 1.75; return a > 0.35 && a < 1.25 && v > 0.22 && v < 0.62; } });
      // ears
      const eo: V = [0.17, 0.33, -0.1], ea = (u: number, v: number): V => { const w = 0.135 * (1 - v ** 1.8) * (1 - 0.15 * v) + 0.004; return [eo[0] + u * w * 0.8 + 0.2 * v, eo[1] - 0.06 + v * 0.46, eo[2] - 0.055 * v - (1 - u * u) * 0.06 * (1 - v) + Math.abs(u) * 0.03]; };
      c.shell(ea, { nu: 6, nv: 6, th: 0.028, trim: 0, bevel: 0.012, bone: j.ear[k], ...pelt, col: (u, v) => mixC(hex('#a86a62'), FUR2, smooth(0.35, 0.9, Math.abs(u)) * 0.8 + v * 0.2), edgeCol: FUR2, backCol: FUR1, out: [0.2, 0, 1] });
      for (let i = 0; i < 5; i++) c.tuft(ea(-0.8 + i * 0.4, 0.05), [0.2, 0, 1], [0.1, 1, 0.1], 0.2, 0.035, { ...pelt, bone: j.ear[k], col: (_u, v) => mixC(FUR2, FUR1, v), lift: 0.15 });
      // cheek ruff: big swept clumps
      c.pelt((u, v) => { const a = 0.35 + (u * 0.5 + 0.5) * 2.25, q = 0.235 + 0.06 * v; return [Math.sin(a) * q * 1.05, 0.12 + Math.cos(a) * q * 0.95, 0.14 - v * 0.24]; },
        { nu: 8, nv: 3, l: 0.3, r: 0.072, lift: 0.5, curl: 0.25, comb: (_u, _v, n) => norm([n[0] * 0.5, -0.25, -1]), out: (u) => [Math.sin(0.35 + (u * 0.5 + 0.5) * 2.25), Math.cos(0.35 + (u * 0.5 + 0.5) * 2.25), 0], col: coat(0.95), bone: j.head, seed: 21, ...pelt });
      for (let i = 0; i < 3; i++) c.tuft([0.05 + i * 0.03, -0.12, 0.34 - i * 0.1], [0.3, -1, 0], [0.15, -0.6, -1], 0.17, 0.04, { ...pelt, bone: j.jaw, col: (_u, v) => coat(1)(v, 0.3) });
    });
    // forehead crest
    for (let i = 0; i < 6; i++) c.tuft([0, 0.27 + 0.08 * Math.sin(i * 0.5), 0.2 - i * 0.06], [0, 1, 0.2], [0, 0.35, -1], 0.2, 0.05, { ...pelt, bone: j.head, col: (_u, v) => coat(0.2)(v, i % 3 ? 0.4 : 0.9) });

    // --- broken crown: a bronze band over the brow, uneven shards, one horn whole, one snapped with fire in the stump
    c.set({ bone: j.head, layer: 'body', cell: 0 });
    const arc = (a: number, r = 0): V => [Math.sin(a) * (0.268 + r), 0.155 + Math.cos(a) * (0.215 + r), 0.06 - Math.abs(Math.sin(a)) * 0.1];
    c.shell((u, v) => { const p = arc(u * 1.5, 0.025); return [p[0], p[1], p[2] + (v - 0.5) * 0.085]; }, { th: 0.03, trim: 0.014, trimH: 0.008, bevel: 0.008, nu: 18, nv: 1, col: BRONZE, trimCol: GILT, out: [0, 1, 0] });
    [0.08, 0.13, 0.12, 0.24, 0.34, 0.19, 0.09, 0.14, 0.07].forEach((h, i) => {
      const a = (i - 4) * 0.27, p = arc(a, 0.02), n = norm([Math.sin(a), Math.cos(a) * 1.0, -0.35]), t: V = [Math.cos(a), -Math.sin(a), 0], snapped = h < 0.14, lean = ((i * 37) % 7 - 3) * 0.012;
      c.shell((u, v) => { const w = 0.042 * (1 - v * (snapped ? 0.2 : 0.94)), y = v * h * (1 + (snapped ? u * 0.5 : 0)); return add(add(p, n, y), t, u * w + lean * v); }, { th: 0.028, trim: 0, bevel: 0.009, nu: 2, nv: 4, col: BRONZE, trimCol: GILT, out: [0, 0, 1] });
    });
    const hc = (_u: number, v: number) => mixC(mixC(hex('#5a3c34'), BONE, smooth(0.05, 0.35, v)), hex('#e0532c'), smooth(0.75, 1, v) * 0.8);
    c.horn([[0.23, 0.24, 0.02], [0.42, 0.27, 0.0], [0.56, 0.42, 0.04], [0.53, 0.64, 0.12], [0.42, 0.79, 0.2]], 0.085, { ridges: 9, depth: 0.15, rings: 18, seg: 10, ...HORN, col: hc, taper: 0.6 });
    c.horn([[-0.23, 0.24, 0.02], [-0.42, 0.27, 0.0], [-0.545, 0.39, 0.03]], 0.085, { ridges: 5, depth: 0.15, rings: 11, seg: 10, ...HORN, col: hc, rx: [0.085, 0.08, 0.07, 0.062] });
    c.loft([[-0.53, 0.37, 0.026], [-0.565, 0.415, 0.036]], { rx: [0.055, 0.03], rings: 2, seg: 10, layer: 'glow', col: [1, 0.4, 0.14] });
    for (const x of [-0.25, 0.25]) c.onto([x, 0.243, 0.018], [Math.sign(x), 0.15, 0], () => c.loft([[0, 0, -0.02], [0, 0, 0.05]], { rx: [0.11, 0.098], rings: 1, seg: 14, col: GILT, front: [0, 1, 0] }));
  });
}

function mane(c: Clay, j: J, pelt: { layer: string; cell: number }) {
  // collar from behind the ears down over the shoulders and breast
  const at = (u: number, v: number): V => { const a = u * Math.PI, top = Math.cos(a); const q = mix(0.27, 0.58, v); return [Math.sin(a) * q * 1.12, mix(3.3, 3.02, v) + top * -0.02 - (1 - Math.abs(u)) * 0.12 * v, mix(0.12, 0.02, v) + top * mix(0.2, 0.4, v)]; };
  c.pelt(at, { nu: 26, nv: 5, l: 0.44, r: 0.088, lift: 0.45, curl: 0.5, comb: (u) => { const a = u * Math.PI; return norm([Math.sin(a) * 0.7, -0.8, Math.cos(a) * 0.6 - 0.25]); }, out: (u) => [Math.sin(u * Math.PI), 0.7, Math.cos(u * Math.PI)], col: coat(0.55), bone: (p) => { const t = smooth(3.02, 3.3, p[1]) * 0.6; return [j.chest, 1 - t, j.head, t]; }, seed: 31, ...pelt });
  // spine ridge down the back
  c.pelt((u, v) => [u * 0.2, mix(3.2, 2.5, v), -0.44 - 0.06 * Math.sin(v * 3)], { nu: 4, nv: 6, l: 0.36, r: 0.09, lift: 0.5, comb: (u) => [u * 0.25, -1, -0.2], out: () => [0, 0.2, -1], col: coat(0.1), bone: j.chest, seed: 33, ...pelt });
}

function drapes(c: Clay, j: J) {
  const drape = (S: Sheet, L: number, w0: number, w1: number, z: (u: number, v: number) => number, nu: number, seed: number, front: boolean) => {
    const cut = (u: number) => 1 - 0.32 * (0.3 + 0.7 * Math.abs((((u * 2.6 + seed) % 1) + 1) % 1 - 0.5) * 2) * (0.6 + 0.4 * noise(u * 7, seed, 0)) - 0.06 * Math.abs(noise(u * 23, seed, 2));
    c.shell((u, v) => { const vv = v * cut(u); return [u * mix(w0, w1, vv), 1.94 - vv * L, z(u, vv)]; }, { nu, nv: 9, th: 0.022, trim: 0, bevel: 0.006, cell: 0, layer: 'soft', upright: true, col: (_u, v) => mixC(CLOTH, hex('#6a1626'), smooth(0.3, 1, v)), backCol: hex('#6a1a28'), edgeCol: hex('#4c1220'), out: [0, 0, front ? 1 : -1],
      bone: (p) => { const v = (1.94 - p[1]) / L; return S.bind((p[0] / mix(w0, w1, clamp(v)) + 1) / 2, v); } });
  };
  drape(j.loin, 1.08, 0.22, 0.19, (u) => 0.42 + 0.02 * Math.sin(u * 7), 12, 0.1, true); drape(j.rag, 1.08, 0.34, 0.3, (u) => -0.38 + 0.03 * Math.sin(u * 9), 16, 0.6, false);
}

const CRYS = { cell: 2, layer: 'body', upright: true, noAO: true, col: [0.72, 0.62, 0.66] as Col };
function weapons(c: Clay, j: J) {
  const m = { noAO: true, cell: 0, layer: 'body' }, wrap = { noAO: true, cell: 2, layer: 'soft' };
  c.frame(add(AXE, [0, -0.35, 0]), [1, 0, 0], [0, 1, 0], [0, 0, 1], () => {
    c.set({ bone: j.axe });
    c.loft([[0, -0.4, 0], [0, 0.6, 0], [0, 2.05, 0]], { rx: [0.045, 0.05, 0.058], rings: 8, seg: 12, ...wrap, col: hex('#8a5444') });
    for (let i = 0; i < 6; i++) c.loft([[0, -0.2 + i * 0.22, 0], [0, -0.16 + i * 0.22, 0]], { rx: 0.068, rings: 1, seg: 12, ...m, col: i % 2 ? BRONZE : IRON });
    c.loft([[0, -0.6, 0], [0, -0.5, 0], [0, -0.38, 0]], { rx: [0.05, 0.1, 0.075], rings: 5, seg: 14, ...m, col: GILT }); c.crystal([0, -0.52, 0], [0, -0.86, 0], 0.07, { ...CRYS, facets: 6 });
    c.loft([[0, 1.08, 0], [0, 1.28, 0], [0, 1.52, 0], [0, 1.76, 0], [0, 1.96, 0]], { rx: [0.08, 0.125, 0.15, 0.125, 0.085], rf: [0.08, 0.11, 0.135, 0.11, 0.08], pow: 2.6, seg: 18, rings: 12, ...m, col: BRONZE });
    for (const y of [1.16, 1.88]) c.loft([[0, y - 0.03, 0], [0, y + 0.03, 0]], { rx: 0.125, rings: 1, seg: 16, ...m, col: GILT });
    for (const z of [-1, 1]) c.onto([0, 1.52, 0.12 * z], [0, 0, z], () => { c.loft([[0, 0, 0], [0, 0, 0.045]], { rx: [0.085, 0.07], rings: 2, seg: 14, front: [0, 1, 0], ...m, col: GILT }); c.loft([[0, 0, 0.03], [0, 0, 0.07]], { rx: [0.052, 0.02], rings: 3, seg: 12, front: [0, 1, 0], layer: 'glow', noAO: true, col: [1, 0.3, 0.14] }); });
    // iron bit with an engraved cheek; the cutting edge is grown crystal, chipped and uneven
    c.blade([[1.12, 0.08, 0.24, 0.03], [1.2, 0.08, 0.36, 0.065], [1.36, 0.08, 0.5, 0.075], [1.52, 0.08, 0.54, 0.08], [1.68, 0.08, 0.5, 0.075], [1.84, 0.08, 0.36, 0.065], [1.94, 0.1, 0.24, 0.03]], { ...m, col: IRON, edgeCol: EDGE, fuller: 0.12, bevel: 0.1 });
    const n = 30, st: [number, number, number, number][] = [];
    for (let i = 0; i <= n; i++) { const t = i / n, y = mix(0.72, 2.36, t), q = t * 2 - 1, arc = 1.0 - 0.4 * q * q, jag = 0.055 * Math.sin(i * 1.9) * (1 - q * q) + 0.05 * noise(i * 1.7, 0, 0), back = 0.34 + 0.36 * Math.abs(q) ** 1.7; st.push([y, Math.min(back, arc - 0.03), Math.max(arc + (i % n ? jag : 0), back + 0.01), 0.07 * Math.sqrt(1 - q * q) + 0.01]); }
    c.blade(st, { ...CRYS, fuller: -0.12, bevel: 0.16 });
    c.blade([[1.32, -0.1, -0.2, 0.05], [1.42, -0.1, -0.42, 0.06], [1.5, -0.1, -0.68, 0.045], [1.56, -0.1, -0.92, 0.012], [1.62, -0.1, -0.6, 0.045], [1.72, -0.1, -0.36, 0.055], [1.8, -0.1, -0.2, 0.045]], { ...CRYS, fuller: -0.1 });
    c.loft([[0, 1.92, 0], [0, 2.1, 0], [0.01, 2.5, 0]], { rx: [0.07, 0.085, 0.006], rings: 8, seg: 10, ...m, col: EDGE });
    for (let i = 0; i < 6; i++) { const t = i / 5, q = t * 2 - 1, y = mix(0.85, 2.24, t), x = 0.94 - 0.38 * q * q; c.flame([x - 0.04, y, 0], [x + 0.2 + 0.08 * (i % 2), y + 0.24, i % 2 ? 0.08 : -0.08], 0.07, [1, 0.3, 0.2], [0.85, 0.03, 0.1]); }
  });
  // buckler, facing local +Z
  c.frame(BUCK, [1, 0, 0], [0, 1, 0], [0, 0, 1], () => {
    c.set({ bone: j.buck }); const R0 = 0.66, dome = (r: number) => 0.16 * (1 - (r / R0) ** 2);
    c.loft([[0, 0, -0.03], [0, 0, 0.0]], { rx: R0 * 0.97, rings: 1, seg: 32, cap: 'flat', front: [0, 1, 0], layer: 'soft', cell: 3, col: hex('#7a4c38') });
    c.shell((u, v) => { const a = u * Math.PI, r = R0 * mix(0.2, 0.9, v); return [Math.sin(a) * r, Math.cos(a) * r, dome(r)]; }, { nu: 28, nv: 3, th: 0.03, trim: 0, layer: 'soft', cell: 3, rep: [4, 1], col: hex('#a8674a') });
    c.shell((u, v) => { const a = u * Math.PI, r = R0 * mix(0.86, 1.03, v); return [Math.sin(a) * r, Math.cos(a) * r, dome(r) + 0.03]; }, { ...{ th: 0.045, trim: 0.022, trimH: 0.014, bevel: 0.012 }, nu: 32, nv: 1, col: IRON, trimCol: EDGE, sides: { s: false }, rep: [8, 1] });
    c.shell((u, v) => { const a = u * Math.PI, r = R0 * mix(0.17, 0.42, v); return [Math.sin(a) * r, Math.cos(a) * r, dome(r) + 0.03]; }, { th: 0.04, trim: 0.022, trimH: 0.012, bevel: 0.012, nu: 28, nv: 2, col: BRONZE, trimCol: GILT, sides: { s: false }, rep: [4, 1] });
    c.loft([[0, 0, 0.12], [0, 0, 0.21], [0, 0, 0.27], [0, 0, 0.3]], { rx: [0.17, 0.155, 0.1, 0.03], rings: 8, seg: 20, front: [0, 1, 0], cap: 'flat', col: IRON });
    c.horn([[0, 0, 0.27], [0, 0, 0.36], [0, 0, 0.48]], 0.045, { col: EDGE, seg: 10 });
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2, x = Math.sin(a), y = Math.cos(a);
      c.shell((u, v) => { const r = R0 * mix(0.38, 0.92, v), w = 0.05 * (1 - 0.35 * v); return [x * r + y * u * w, y * r - x * u * w, dome(r) + 0.04]; }, { nu: 2, nv: 3, th: 0.03, trim: 0.014, trimH: 0.008, bevel: 0.008, col: BRONZE, trimCol: GILT, sides: { t: false, b: false } });
      c.horn([[x * 0.62, y * 0.62, 0.05], [x * 0.75, y * 0.75, 0.07], [x * 0.9, y * 0.9, 0.12]], 0.06, { seg: 9, rings: 7, col: EDGE });
      const b = a + Math.PI / 6; c.rivet([Math.sin(b) * R0 * 0.945, Math.cos(b) * R0 * 0.945, 0.08], [0, 0, 1], 0.03, { col: GILT });
    }
  });
  // phase 2 pair: hooked sabres grown from the same crystal
  BL.forEach((o, i) => c.frame(o, [1, 0, 0], [0, 1, 0], [0, 0, 1], () => {
    c.set({ bone: j.bl[i] });
    c.loft([[0, -0.3, 0], [0, 0.22, 0]], { rx: 0.046, rings: 4, seg: 10, ...wrap, col: hex('#8a3a3c') });
    c.loft([[0, -0.36, 0], [0, -0.3, 0]], { rx: [0.05, 0.07], rings: 2, seg: 12, ...m, col: GILT }); c.crystal([0, -0.32, 0], [-0.04, -0.56, 0], 0.05, { ...CRYS, facets: 6 });
    c.blade([[0.14, -0.26, 0.1, 0.03], [0.2, -0.22, 0.24, 0.06], [0.3, -0.1, 0.16, 0.065], [0.44, -0.08, 0.1, 0.035]], { ...m, col: BRONZE, edgeCol: GILT, fuller: 0.1 });
    c.horn([[0.14, 0.24, 0], [0.27, 0.27, 0], [0.34, 0.42, 0]], 0.045, { ...m, col: EDGE, seg: 9 });
    const n = 26, st: [number, number, number, number][] = [];
    for (let k = 0; k <= n; k++) { const t = k / n, y = 0.34 + t * 1.75, bend = -0.42 * t * t + 0.16 * Math.sin(t * Math.PI), w = 0.18 * (1 - t ** 3) + 0.01; st.push([y, bend - w * 0.55 - 0.03 * Math.max(0, Math.sin(k * 1.3)) * (1 - t), bend + w * 0.7 + 0.03 * Math.sin(k * 1.9) * (1 - t), 0.045 * (1 - t) + 0.008]); }
    c.blade(st, { ...CRYS, fuller: -0.12, bevel: 0.2 });
    for (let k = 0; k < 4; k++) { const t = 0.18 + k * 0.22, y = 0.34 + t * 1.75, x = -0.42 * t * t + 0.16 * Math.sin(t * Math.PI); c.flame([x, y, 0], [x - 0.22, y + 0.28, k % 2 ? 0.08 : -0.08], 0.065, [1, 0.34, 0.24], [0.9, 0.03, 0.1]); }
  }));
}

const LOOK: Look = {
  glow: '#ffe0c8',
  surf: (s) => ({
    body: {
      rough: 0.4, metal: 0.8, rim: 0.6,
      map: atlas(s, 'ignisA', 1024, [metal('#b8b8b8'), metal('#c8c8c8'), ruby, leather]),
      heat: atlas(s, 'ignisH', 1024, [seq(black, cracks(4, 'rgba(190,20,8,.4)', '#ff6a2c', 0.007)), black, rubyHeat, black]),
      bump: atlasBump(s, 'ignisB', 1024, [seq(metalH, cracks(4, 'rgba(60,60,60,.6)', 'rgba(10,10,10,.9)', 0.009)), metalH, rubyH, leather], 0.8),
    },
    soft: { rough: 0.86, metal: 0, rim: 0.7, map: atlas(s, 'ignisS', 1024, [cloth, fur, leather, wood]), bump: atlasBump(s, 'ignisSB', 1024, [clothH, furH, leather, wood], 0.6) },
  }),
};

const Z = Vector3.Forward(), DOWNV = new Vector3(0, -1, 0), UPV = new Vector3(0, 1, 0);
interface Toss { j: number; p: Vector3; v: Vector3; a: number; t: number; on: boolean; rest: number }
export class Ignis extends Biped {
  height = 4.2; private j: J; private p2 = 0; private started = false; private jaw = 0.2; private toss: Toss[];
  private seg = [0, 1].map(() => ({ base: new Vector3(), tip: new Vector3(), color: '#ff3b52' })); private one = [this.seg[0]]; private lagR = [0, 0]; private A = new Vector3(); private B = new Vector3();
  private still: Set<number>;
  constructor(stage: Stage) {
    const r = new Rig(), j = joints(r); super(stage, 'ignis', r, LOOK, SPEC); this.j = this.J = j; this.sheets.push(j.loin, j.rag, j.tail);
    this.still = new Set([...j.loin.joints, ...j.rag.joints, ...j.tail.joints, j.axe, j.buck]);
    this.toss = [j.axe, j.buck].map((q, i) => ({ j: q, p: new Vector3(), v: new Vector3(), a: 0, t: 9, on: false, rest: i ? 0.1 : 0.12 }));
    this.assemble((c) => sculpt(c, r, j));
  }
  protected extra(e: Entity, dt: number, time: number) {
    const { rig: r, j } = this, A = e.action, spin = this.ch('xa');
    const second = e.phase >= 2 && !(A.name === 'phase' && e.phase === 2 && A.t < A.dur * 0.46);
    if (!this.started) { this.started = true; this.p2 = second ? 1 : 0; if (second) this.toss.forEach((f) => { f.on = true; }); }
    this.wield(j.axe, 1);
    { // buckler rides the forearm but always turns its face to the front
      const el = r.p[j.el[0]], wr = r.p[j.wr[0]]; wr.subtractToRef(el, this.A).normalize(); this.B.set(-0.45, 0.12, 1); const lean = Vector3.Dot(this.A, this.B); this.B.set(this.B.x - this.A.x * lean, this.B.y - this.A.y * lean, this.B.z - this.A.z * lean).normalize();
      aim(Z, UPV, this.B, this.A, r.q[j.buck]); Vector3.LerpToRef(el, wr, 0.62, r.p[j.buck]); r.p[j.buck].addInPlace(this.B.scaleInPlace(0.2));
    }
    if (second && !this.toss[0].on) this.toss.forEach((f, i) => { f.on = true; f.t = f.a = 0; this.world(r.p[f.j], f.p); const s = i ? -1 : 1; f.v.set((s * 4.2) * this.cos + 0.6 * this.sin, 4, -(s * 4.2) * this.sin + 0.6 * this.cos); });
    this.p2 = second ? Math.min(1, this.p2 + dt * 5) : 0;
    if (spin) this.whirl(Math.sin(spin), Math.cos(spin), spin);
    for (const f of this.toss) {
      r.s[f.j] = 1; if (!f.on) continue; f.t += dt;
      if (f.t > 3.2) { r.s[f.j] = 0; r.p[f.j].set(0, 1, 0); continue; }
      f.v.y -= 11 * dt; f.p.addInPlaceFromFloats(f.v.x * dt, f.v.y * dt, f.v.z * dt); if (f.p.y < f.rest) { f.p.y = f.rest; f.v.y *= -0.25; f.v.x *= 0.6; f.v.z *= 0.6; if (Math.abs(f.v.y) < 0.7) f.v.y = 0; } else f.a += dt * 6;
      const flat = smooth(1.1, 0.7, f.p.y) * smooth(0.5, 0.8, f.t); this.local(f.p, r.p[f.j]);
      this.A.set(Math.sin(f.a) * (1 - flat), Math.cos(f.a) * (1 - flat), 0.3 + flat); this.B.set(0.2 * (1 - flat), 0.2 + flat, -0.3); f.j === j.buck ? aim(Z, UPV, this.B, this.A, r.q[f.j]) : aim(UPV, Z, this.A, this.B, r.q[f.j]); r.s[f.j] = 1 - smooth(2.4, 3.2, f.t);
    }
    for (let k = 0; k < 2; k++) {
      const s = k ? 1 : -1; r.rest[j.el[k]].subtractToRef(r.rest[j.sh[k]], this.A).normalize(); r.p[j.el[k]].subtractToRef(r.p[j.sh[k]], this.B).normalize();
      this.A.rotateByQuaternionToRef(r.q[j.chest], this.A); const up = clamp(this.B.y - this.A.y, 0, 1.6), t = (this.lagR[k] += (up * 0.42 - this.lagR[k]) * Math.min(1, dt * 14));
      r.lq[j.pa[k]].set(0, 0, Math.sin(s * t / 2), Math.cos(s * t / 2)); r.fk(j.pa[k]); r.p[j.pa[k]].y += t * 0.08;
      r.p[j.kn[k]].subtractToRef(r.p[j.th[k]], this.A).normalize(); this.B.set(s * 0.1, -1, 0.05).rotateByQuaternionToRef(r.q[j.hips], this.B); const f = Vector3.Dot(this.A, this.B); void f; Vector3.LerpToRef(this.B, this.A, this.A.z > 0 ? 0.72 : 0.25, this.A);
      this.B.set(0, 0, 1).rotateByQuaternionToRef(r.q[j.hips], this.B); aim(DOWNV, Z, this.A, this.B, r.q[j.tas[k]]); r.place(j.tas[k]);
      const tw = 0.12 * Math.max(0, noise(time * 1.3, k * 9, 2) - 0.35) + this.ch('xb') * 0.4; r.lq[j.ear[k]].set(-Math.sin(tw), 0, 0, Math.cos(tw)); r.fk(j.ear[k]);
    }
    const open = 0.2 + 0.05 * Math.sin(time * 1.7) + this.ch('xb') * 0.62; this.jaw += (open - this.jaw) * Math.min(1, dt * 16); r.lq[j.jaw].set(Math.sin(this.jaw / 2), 0, 0, Math.cos(this.jaw / 2)); r.fk(j.jaw);
    this.wield(j.bl[1], 1); this.wield(j.bl[0], 0); r.s[j.bl[0]] = r.s[j.bl[1]] = smooth(0.2, 1, this.p2);
    if (this.p2 === 0) for (const b of j.bl) r.p[b].set(0, 1.5, 0);
  }
  /** Rotate the whole solved pose about the vertical axis; cloth and tail then trail behind by themselves. */
  private whirl(s: number, c: number, a: number) {
    const r = this.rig, h = Math.sin(a / 2), k = Math.cos(a / 2), t = (p: Vector3) => { const x = p.x; p.x = x * c + p.z * s; p.z = -x * s + p.z * c; };
    for (let i = 0; i < r.p.length; i++) { if (this.still.has(i)) continue; t(r.p[i]); const q = r.q[i], { x, y, z, w } = q; q.set(k * x + h * z, k * y + h * w, k * z - h * x, k * w - h * y); }
    t(this.gripR); t(this.gripL); t(this.dirR); t(this.dirL); t(this.edgeR); t(this.edgeL);
  }
  blades() {
    const two = this.p2 > 0.5, S = this.seg;
    for (let i = 0; i < (two ? 2 : 1); i++) {
      const g = i ? this.gripL : this.gripR, d = i ? this.dirL : this.dirR, e = i ? this.edgeL : this.edgeR, a = two ? 0.4 : 0.45, b = two ? 2.0 : 1.95, x = two ? -0.2 : 0.62;
      this.world(this.A.copyFrom(d).scaleInPlace(a).addInPlace(g).addInPlace(this.B.copyFrom(e).scaleInPlace(two ? 0 : x)), S[i].base); this.world(this.A.copyFrom(d).scaleInPlace(b).addInPlace(g).addInPlace(this.B.copyFrom(e).scaleInPlace(x)), S[i].tip);
    }
    return two ? S : this.one;
  }
}
