import { Quaternion, Vector3 } from '@babylonjs/core';
import type { Entity } from '../core/types';
import type { Stage } from '../render/stage';
import { Biped, bipedJoints, BipedJoints, BipedSpec, Clip } from './monsters-biped';
import { black, cracks, fill, flat, mottle, seq, strokes, wood } from './monsters-paint';
import { hinge } from './monsters-parts';
import { Look, Rig, Sheet } from './monsters-rig';
import { add, atlas, atlasBump, Bind, Clay, Col, hex, LoftOpts, mix, mixC, mixV, noise, norm, rng, smooth, V } from './sculpt';

/**
 * Orrum, the Crystal Giant: the ice under Nethermere grew up around what had sunk there. He carries the harbour bell
 * where a heart should be, a ship's ribs on one shoulder and a broken mast through the other.
 */
const DEEP = hex('#153f66'), MID = hex('#3f9fcb'), PALE = hex('#a9e2f5'), LIT = hex('#f4fdff', 1.12), SNOW: Col = [1.02, 1.07, 1.14], BRONZE = hex('#b98a4a'), VERD = hex('#4f9a8c'), PLANK = hex('#7c5a48');
const throws = (n: number, at: (i: number) => number): Clip => { const k: Clip = []; for (let i = 0; i < n; i++) { const R = i % 2 === 0, s = R ? 1 : -1, a = R ? 'R' : 'L', b = R ? 'L' : 'R', t = Math.max(0.001, at(i)); k.push({ t, e: 'in', p: { cw: -22 * s, cp: 16, pw: -8 * s, [a + 'x']: 0.5 * s, [a + 'y']: 3.1, [a + 'z']: 2.0, [a + 'a']: 0, [a + 'b']: -20, [b + 'x']: -1.45 * s, [b + 'y']: 3.9, [b + 'z']: -0.35, [b + 'a']: 0, [b + 'b']: 110, ['o' + a]: 1, ['o' + b]: 0, heat: 1.7 } as never }); k.push({ t: t + 0.09, e: 'out', p: { [a + 'y']: 2.1, [a + 'z']: 1.6, [a + 'b']: -50, cw: -32 * s } as never }); } return k; };
const SPEC: BipedSpec = {
  hips: 2.06, hipX: 0.46, legs: [0.82, 0.82], shoulder: [1.06, 3.62, 0.06], arms: [1.08, 1.06], spine: 2.35, chest: 2.85, neck: 4.0, fist: 0.34, ankle: 0.36, stepH: 0.26, strideDur: 0.6, off: [-0.44, -0.56, 0.6],
  stance: [
    { py: -0.16, pw: 6, pp: 5, cp: 14, hp: -4, Rx: 1.35, Ry: 1.72, Rz: 0.7, Ra: -10, Rb: 0, Lx: -1.4, Ly: 1.82, Lz: 0.55, La: 10, Lb: 0, fRx: 0.72, fRz: -0.24, fRw: 20, fLx: -0.7, fLz: 0.3, fLw: -14, heat: 0.75, two: 0 },
    { py: -0.34, pw: -8, pp: 10, cp: 22, hp: -8, Rx: 1.4, Ry: 1.5, Rz: 0.85, Ra: -14, Rb: -8, Lx: -1.4, Ly: 1.5, Lz: 0.9, La: 14, Lb: -8, fRx: 0.78, fRz: 0.2, fRw: 24, fLx: -0.78, fLz: -0.3, fLw: -24, heat: 1.2, two: 0 },
  ],
  clips: {
    // both fists, straight over his head, and the whole of him behind them
    'windup:crush': [
      { t: 0.5, e: 'out', p: { pw: 0, cw: 0, cp: -16, pp: -5, py: 0.02, pz: -0.12, hp: -6, Rx: 0.6, Ry: 5.05, Rz: 0.15, Ra: 0, Rb: 100, Lx: -0.6, Ly: 5.05, Lz: 0.15, La: 0, Lb: 100, fRx: 0.75, fRz: -0.3, fLx: -0.75, fLz: 0.2, heat: 1.2 } },
      { t: 1, p: { cp: -25, pz: -0.22, Rz: -0.25, Lz: -0.25, Ry: 5.0, Ly: 5.0, shake: 1, heat: 1.7 } },
      { s: 0, e: 'in', p: { cp: 40, pp: 20, py: -0.7, pz: 0.15, hp: -16, Rx: 0.42, Ry: 0.75, Rz: 2.0, Rb: -5, Lx: -0.42, Ly: 0.75, Lz: 2.0, Lb: -5, shake: 0, fLz: 0.55 } }, { s: 0.2, p: {} },
    ],
    'attack:crush': [{ t: 0.12, e: 'out', p: { cp: 44, pp: 22, py: -0.78, pz: 0.15, hp: -18, pw: 0, cw: 0, Rx: 0.42, Ry: 0.55, Rz: 2.0, Ra: 0, Rb: -6, Lx: -0.42, Ly: 0.55, Lz: 2.0, La: 0, Lb: -6, fLz: 0.55, shake: 3, heat: 1.6 } }, { t: 0.6, p: { shake: 0.3 } }, { t: 1, p: { shake: 0, cp: 36, heat: 1 } }],
    // drives one fist into the ice and then the other; what rises, rises somewhere else
    'windup:spires': [
      { t: 0.45, e: 'out', p: { pw: 30, cw: 34, cp: 4, py: -0.28, pz: -0.1, Rx: 1.35, Ry: 4.3, Rz: -0.75, Ra: 20, Rb: 80, Lx: -0.75, Ly: 2.3, Lz: 1.4, La: 20, Lb: 10, hw: 4, fRx: 0.8, fRz: -0.7, fLx: -0.65, fLz: 0.6, heat: 1.2 } },
      { t: 1, p: { pw: 38, cw: 42, Ry: 4.5, Rz: -0.95, shake: 1, heat: 1.7 } },
      { s: 0, e: 'in', p: { pw: -14, cw: -20, cp: 42, pp: 18, py: -0.74, pz: 0.2, Rx: 0.35, Ry: 0.5, Rz: 1.9, Ra: 0, Rb: -10, Lx: -1.3, Ly: 2.6, Lz: -0.2, La: -10, Lb: 20, shake: 0 } }, { s: 0.17, p: {} },
    ],
    'attack:spires': [{ t: 0.1, e: 'out', p: { pw: -16, cw: -22, cp: 44, pp: 18, py: -0.78, pz: 0.2, Rx: 0.35, Ry: 0.42, Rz: 1.9, Ra: 0, Rb: -10, Lx: -1.3, Ly: 2.8, Lz: -0.4, La: -10, Lb: 30, shake: 2.5, heat: 1.6, fLz: 0.6 } }, { t: 0.5, e: 'io', p: { cw: -36, cp: 12, pp: 6, py: -0.35, Lx: -1.2, Ly: 4.3, Lz: -0.6, Lb: 80, Rx: 0.8, Ry: 1.6, Rz: 1.3, shake: 0.5 } }, { t: 0.77, e: 'in', p: { pw: 14, cw: 20, cp: 44, pp: 18, py: -0.78, Lx: -0.35, Ly: 0.42, Lz: 1.9, La: 0, Lb: -10, Rx: 1.3, Ry: 2.4, Rz: 0, shake: 2.5, heat: 1.8 } }, { t: 1, p: { shake: 0, cp: 34, heat: 1 } }],
    // breaks the ice off his own shoulders and throws it
    'windup:hail': [
      { t: 0.45, e: 'out', p: { pw: 0, cw: 0, cp: 20, pp: 6, py: -0.3, Rx: -0.62, Ry: 3.75, Rz: 0.75, Ra: -60, Rb: 30, Lx: 0.5, Ly: 3.45, Lz: 0.95, La: 60, Lb: 30, hp: 8, fRz: -0.3, fLz: 0.3, heat: 1.1 } },
      { t: 0.72, p: { shake: 2, cp: 24, heat: 1.6 } }, { s: 0, e: 'in', p: { cp: -14, cw: 26, Rx: 1.4, Ry: 4.3, Rz: -0.5, Ra: 0, Rb: 110, Lx: -1.4, Ly: 3.3, Lz: 0.4, La: 0, Lb: 60, hp: -6, shake: 0 } }, { s: 0.2, p: {} },
    ],
    'attack:hail': [...throws(4, (i) => i * 0.231), { t: 1, p: { cp: 14, cw: 0, pw: 0, oR: 0, oL: 0, heat: 1 } }],
    // one foot up as high as it goes; the second foot sends the second ring
    'windup:quake': [
      { t: 0.5, e: 'out', p: { pw: 0, px: -0.3, pr: 8, cr: -6, cp: -4, py: 0.02, Rx: 1.75, Ry: 3.1, Rz: 0.1, Ra: 30, Rb: 30, Lx: -1.8, Ly: 2.9, Lz: 0.1, La: -30, Lb: 20, fRy: 1.0, fRx: 0.62, fRz: 0.35, fLx: -0.5, fLz: 0, heat: 1.2 } },
      { t: 1, p: { fRy: 1.25, cp: -10, px: -0.38, Ry: 3.5, Ly: 3.3, shake: 1, heat: 1.8 } }, { s: 0, e: 'in', p: { px: 0.05, pr: 0, cr: 0, cp: 26, pp: 10, py: -0.62, fRy: 0, Ry: 1.5, Ly: 1.5, Rz: 0.7, Lz: 0.7, shake: 0 } }, { s: 0.16, p: {} },
    ],
    'attack:quake': [{ t: 0.08, e: 'out', p: { px: 0.05, cp: 28, pp: 10, py: -0.68, fRx: 0.72, fRz: 0.35, fLx: -0.7, fLz: -0.1, Rx: 1.5, Ry: 1.4, Rz: 0.7, Ra: 20, Rb: 0, Lx: -1.5, Ly: 1.4, Lz: 0.7, La: -20, Lb: 0, shake: 3, heat: 1.7 } }, { t: 0.45, e: 'io', p: { px: 0.34, pr: -8, cp: -6, pp: 0, py: 0, fLy: 1.15, fLz: 0.3, Ry: 3.1, Ly: 3.3, shake: 0.6 } }, { t: 0.7, e: 'in', p: { px: 0, pr: 0, cp: 28, pp: 10, py: -0.68, fLy: 0, Ry: 1.4, Ly: 1.4, shake: 3, heat: 2 } }, { t: 1, p: { shake: 0, heat: 1 } }],
    // the shoulder with the ship's ribs goes first
    'windup:ram': [
      { t: 0.45, e: 'out', p: { pw: 48, cw: 12, cp: 30, pp: 12, py: -0.55, pz: -0.3, hw: -6, Rx: 1.3, Ry: 1.6, Rz: -0.5, Ra: 30, Rb: -20, Lx: -0.3, Ly: 2.5, Lz: 1.35, La: 70, Lb: 20, fRx: 0.55, fRz: -1.0, fRw: 40, fLx: -0.5, fLz: 0.5, heat: 1.3 } },
      { t: 1, p: { py: -0.72, pz: -0.45, cp: 36, shake: 1.5, heat: 1.9 } }, { s: 0, e: 'in', p: { pz: 0.35, py: -0.5, shake: 0, fRz: 0.3, fLz: -0.4 } }, { s: 0.13, p: {} },
    ],
    'attack:ram': [{ t: 0.75, e: 'lin', p: { pw: 44, cw: 10, cp: 38, pp: 20, py: -0.48, pz: 0.3, Rx: 1.3, Ry: 1.6, Rz: -0.5, Ra: 30, Rb: -20, Lx: -0.3, Ly: 2.5, Lz: 1.35, La: 70, Lb: 20, fRx: 0.42, fRz: 0, fRw: 0, fLx: -0.42, fLz: 0, heat: 1.8 } }, { t: 1, p: { pw: 10, cp: 24, py: -0.55, pz: -0.1, Lx: -1.3, Lz: 0.8, La: 0, fLz: 0.7, fRz: -0.5, fRx: 0.75, heat: 1 } }],
    stagger: [{ t: 0.14, e: 'out', p: { cp: -14, pp: -8, cw: 20, cr: 8, py: -0.2, pz: -0.3, hp: -14, Rx: 1.8, Ry: 2.9, Rz: 0.2, Lx: -1.8, Ly: 3.0, Lz: 0.2, fRz: -0.8, heat: 0.4, shake: 2 } }, { t: 0.5, e: 'in', p: { cp: 40, pp: 14, cw: 6, py: -0.85, pz: -0.1, hp: 18, Rx: 0.9, Ry: 0.6, Rz: 1.4, Rb: -10, Lx: -1.2, Ly: 1.2, Lz: 0.9, shake: 0 } }, { t: 0.8, p: { cp: 36, py: -0.8 } }, { t: 1, p: 'stance' }],
    hurt: [{ t: 0.3, e: 'out', p: { cp: 2, cw: 14, py: -0.2, pz: -0.1 } }, { t: 1, p: 'stance' }],
    phase: [{ t: 0.25, e: 'out', p: { cp: 42, pp: 14, py: -0.75, hp: 18, pw: 0, cw: 0, Rx: -0.3, Ry: 2.8, Rz: 1.25, Ra: -50, Rb: 20, Lx: 0.3, Ly: 2.5, Lz: 1.3, La: 50, Lb: 20, shake: 1, heat: 1.4 } }, { t: 0.44, e: 'in', p: { shake: 3, heat: 2 } }, { t: 0.55, e: 'out', p: { cp: -18, pp: -5, hp: -14, py: -0.05, Rx: 2.0, Ry: 3.9, Rz: 0.1, Ra: 40, Rb: 40, Lx: -2.0, Ly: 3.9, Lz: 0.1, La: -40, Lb: 40, oR: 1, oL: 1, shake: 4, heat: 2.4 } }, { t: 0.85, p: { shake: 2, cp: -15, heat: 1.8 } }, { t: 1, p: 'stance' }],
    death: [{ t: 0.2, e: 'out', p: { cp: -12, py: -0.2, hp: -16, Rx: 1.5, Ry: 2.9, Rz: 0.5, Lx: -1.5, Ly: 2.7, Lz: 0.5, oR: 1, oL: 1, shake: 2.5, heat: 2.2 } }, { t: 0.55, e: 'in', p: { py: -1.15, cp: 24, pp: 10, hp: 20, fRx: 0.55, fRz: -0.8, fLx: -0.6, fLz: 0.55, Rx: 0.9, Ry: 0.65, Rz: 1.3, Ra: 0, Rb: -10, Lx: -0.8, Ly: 0.65, Lz: 1.3, La: 0, Lb: -10, shake: 1 } }, { t: 0.8, e: 'out', p: { py: -1.25, cp: 48, pp: 16, hp: 32, heat: 0.3, shake: 0 } }, { t: 1, p: { heat: 0.04, cp: 52 } }],
  },
};
interface J extends BipedJoints { bell: number; clap: number; grow: number[]; net: Sheet }
const BELL: V = [0, 3.42, 0.46], GROW: [V, V, number, 'chest' | 'sh' | 'el', number][] = [[[0.5, 4.2, -0.4], [0.5, 1, -0.55], 1.25, 'chest', 1], [[-0.55, 4.15, -0.42], [-0.55, 1, -0.5], 1.4, 'chest', 0], [[0.05, 4.25, -0.52], [0.05, 1, -0.8], 1.6, 'chest', 0], [[1.5, 3.85, -0.05], [0.9, 0.9, -0.2], 0.95, 'sh', 1], [[-1.5, 3.85, -0.05], [-0.9, 0.9, -0.2], 0.95, 'sh', 0], [[1.5, 2.35, -0.15], [0.9, 0.25, -0.6], 0.75, 'el', 1], [[-1.5, 2.35, -0.15], [-0.9, 0.25, -0.6], 0.75, 'el', 0]];
function joints(r: Rig): J {
  const b = bipedJoints(r, SPEC) as J; b.bell = r.j('bell', b.chest, BELL); b.clap = r.j('clap', b.bell, add(BELL, [0, -0.1, 0])); b.grow = GROW.map(([p, , , at, k]) => r.j('grow', at === 'chest' ? b.chest : b[at][k], p));
  b.net = new Sheet(r, 3, 5, b.hips, (i, k) => [(i - 1) * 0.42, 2.2 - k * 0.24, 0.52 - Math.abs(i - 1) * 0.1 + k * 0.02], [0, 1].flatMap((k) => [{ a: b.th[k], b: b.kn[k], r: 0.36 }]), 'net'); b.net.stiff = 2; return b;
}
/** Colour of ice: dark where it is thick, pale where an edge lets the light through. `k` turns from facet to facet. */
const ice = (k: number, lo = 0, hi = 1) => (u: number, v: number): Col => { const f = 0.5 + 0.5 * noise(Math.floor(u * 6.001) * 1.7 + k, k * 0.7, 1), t = mix(lo, hi, v); return mixC(mixC(DEEP, MID, smooth(0, 0.55, t * 0.75 + f * 0.4)), mixC(PALE, LIT, f), smooth(0.45, 1.1, t * 0.8 + f * 0.42)); };
function sculpt(c: Clay, R: Rig, j: J) {
  c.lod = 1; const q = rng(41), rest = (i: number): V => [R.rest[i].x, R.rest[i].y, R.rest[i].z], up: V = [0, 1, 0];
  /** One block of ice from a to b: six hard faces, no two alike. */
  const block = (a: V, b: V, r: number[], o: Partial<LoftOpts> & { k?: number; lo?: number; hi?: number } = {}) => { const k = o.k ?? q() * 90, d: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], n = r.length - 1, path = r.map((_x, i) => add(a, d, i / n)); c.loft(path, { rx: r, facets: 6, straight: true, rings: n, cap: 'flat', twist: (q() - 0.5) * 0.25, disp: (u, v) => r[Math.min(n, Math.round(v * n))] * 0.2 * noise(Math.round(u * 6) * 2.3 + k, Math.round(v * n) * 1.9, k), col: ice(k, o.lo ?? 0.15, o.hi ?? 0.85), rep: [1, 1], ...o }); };
  const shard = (p: V, d: V, l: number, r: number, o: Partial<LoftOpts> = {}) => c.crystal(add(p, norm(d), -r * 0.8), add(p, norm(d), l), r, { facets: 6, col: ice(q() * 90, 0.1, 1.25), ...o });
  const snow = (p: V, n: V, r: number, h: number, o: Partial<LoftOpts> = {}) => c.onto(p, n, () => c.loft([[0, 0, -0.06], [0, 0, h * 0.35], [0, 0, h * 0.8], [0, 0, h]], { rx: [r, r * 0.96, r * 0.68, r * 0.2], seg: 13, rings: 6, front: up, cap: 'round', layer: 'soft', cell: 0, col: (_u, v) => mixC([0.72, 0.82, 0.96], SNOW, smooth(0.1, 0.6, v)), disp: (u, v) => r * 0.16 * noise(u * 5, v * 2, r * 31), ...o }));
  c.set({ layer: 'body', cell: 0, bone: j.hips });
  // pelvis and belly: stacked floes, narrow at the waist
  block([0, 1.72, 0], [0, 2.3, 0.02], [0.34, 0.62, 0.58, 0.46], { rf: [0.3, 0.5, 0.48, 0.38], lo: 0, hi: 0.6 });
  for (const s of [-1, 1]) { block([s * 0.5, 1.72, 0.02], [s * 0.62, 2.32, 0.02], [0.14, 0.32, 0.22], {}); shard([s * 0.66, 2.12, -0.05], [s, 0.25, -0.3], 0.42, 0.15); }
  const gut: Bind = (p) => { const t = smooth(2.2, 2.75, p[1]); return [j.spine, 1 - t, j.chest, t]; };
  block([0, 2.2, 0], [0, 2.95, 0.02], [0.44, 0.52, 0.6, 0.7], { rf: [0.36, 0.42, 0.46, 0.5], bone: gut, lo: 0, hi: 0.5 });
  for (let i = 0; i < 6; i++) { const a = (i - 2.5) * 0.42; block([Math.sin(a) * 0.5, 2.3, Math.cos(a) * 0.4], [Math.sin(a) * 0.66, 2.82 + 0.08 * (i % 2), Math.cos(a) * 0.5], [0.08, 0.17, 0.12], { bone: gut }); }
  // chest: a cage of great slabs round an opening where the bell hangs
  c.set({ bone: j.chest });
  c.loft([[0, 2.8, -0.16], [0, 3.3, -0.22], [0, 3.85, -0.16], [0, 4.1, -0.05]], { rx: [0.62, 0.95, 1.0, 0.55], rf: [0.4, 0.34, 0.34, 0.34], rb: [0.4, 0.55, 0.52, 0.34], facets: 8, rings: 5, straight: true, cap: 'flat', col: ice(3, 0, 0.55) });
  c.loft([[0, 2.82, 0.0], [0, 3.35, 0.1], [0, 3.95, 0.08]], { rx: [0.34, 0.5, 0.4], rf: 0.1, rb: 0.1, seg: 14, rings: 6, layer: 'glow', col: (u, v) => mixC([0.05, 0.32, 0.55], [0.35, 0.95, 1.2], Math.sin(v * 3.14) * smooth(-0.4, 1, Math.cos(u * 6.283))) });
  c.both((_k, s) => {
    block([0.62, 2.86, 0.3], [0.92, 4.06, 0.22], [0.2, 0.4, 0.44, 0.28], { rf: [0.24, 0.42, 0.4, 0.24], k: 11 + s }); block([0.98, 2.95, -0.1], [1.06, 3.9, -0.12], [0.2, 0.36, 0.36, 0.2], { k: 21 + s });
    for (let i = 0; i < 3; i++) { const y = 2.98 + i * 0.3, x = [0.3, 0.42, 0.4][i]; c.loft([[0.72, y + 0.05, 0.42], [x + 0.16, y + 0.02, 0.72], [x - 0.08, y - 0.06, 0.82]], { rx: [0.13, 0.1, 0.025], facets: 5, rings: 4, straight: true, cap: 'flat', col: ice(31 + i * 3 + s, 0.3, 1.2) }); }
    block([0.28, 4.0, 0.14], [0.72, 4.2, 0.1], [0.2, 0.3, 0.2], { k: 41 + s }); shard([0.72, 2.9, 0.42], [0.6, -0.7, 0.5], 0.42, 0.13);
    for (let i = 0; i < 5; i++) shard([0.3 + i * 0.17, 4.0 - i * 0.05, -0.42 - (i % 2) * 0.1], [0.35 + i * 0.1, 1, -0.7 - 0.2 * (i % 2)], [0.75, 1.0, 0.62, 0.8, 0.45][i] * (s > 0 ? 1 : 0.86), 0.17 - i * 0.012);
    for (let i = 0; i < 3; i++) shard([0.35 + i * 0.28, 3.3 - i * 0.14, -0.66 + i * 0.07], [0.3 + i * 0.3, 0.5, -1], 0.5, 0.15);
  });
  shard([0, 4.02, -0.5], [0, 1, -0.75], 1.05, 0.2); shard([0, 3.5, -0.75], [0, 0.5, -1], 0.6, 0.17); snow([0, 4.12, -0.2], [0, 1, -0.2], 0.55, 0.16, { rf: [0.3, 0.28, 0.2, 0.08] });
  // the harbour bell, green with sea
  c.set({ bone: j.bell }); const by = BELL[1], bz = BELL[2];
  c.loft([[0, by, bz], [0, by - 0.07, bz], [0, by - 0.2, bz], [0, by - 0.38, bz], [0, by - 0.47, bz]], { rx: [0.06, 0.15, 0.19, 0.24, 0.3], seg: 18, rings: 10, cap: 'flat', layer: 'soft', cell: 3, col: (u, v) => mixC(BRONZE, VERD, smooth(0.1, 0.5, noise(u * 7, v * 4, 2) + v * 0.3)) }); for (const y of [0.13, 0.4]) c.loft([[0, by - y, bz], [0, by - y - 0.03, bz]], { rx: y > 0.2 ? 0.265 : 0.185, seg: 18, rings: 1, layer: 'soft', cell: 3, col: BRONZE }); c.loft([[0, by + 0.14, bz - 0.04], [0, by - 0.02, bz]], { rx: 0.05, seg: 8, rings: 2, layer: 'soft', cell: 3, col: hex('#4b4550') });
  c.loft([[0, by - 0.2, bz], [0, by - 0.5, bz], [0, by - 0.6, bz]], { rx: [0.02, 0.03, 0.06], seg: 8, rings: 5, layer: 'soft', cell: 3, bone: j.clap, col: hex('#54505c') });
  // head: a wedge of ice under a crown of spires, a beard of icicles, two lamps for eyes
  const H = rest(j.head); c.set({ bone: j.head }); c.loft([add(H, [0, -0.28, -0.06]), add(H, [0, 0.1, 0.06])], { rx: [0.34, 0.28], facets: 6, rings: 1, straight: true, cap: 'flat', col: ice(51, 0, 0.5), bone: (p) => { const t = smooth(H[1] - 0.2, H[1] + 0.05, p[1]); return [j.chest, 1 - t, j.head, t]; } });
  c.frame(add(H, [0, 0, 0.1]), [1, 0, 0], up, [0, 0, 1], () => {
    c.loft([[0, -0.1, 0.08], [0, 0.12, 0.08], [0, 0.36, 0.03], [0, 0.6, -0.04], [0, 0.72, -0.08]], { rx: [0.17, 0.3, 0.33, 0.28, 0.16], rf: [0.2, 0.3, 0.26, 0.2, 0.1], rb: [0.14, 0.26, 0.3, 0.26, 0.14], facets: 8, rings: 4, straight: true, cap: 'flat', col: ice(7, 0.25, 0.85) });
    // eye hollow, brow, nose, cheek
    c.loft([[-0.25, 0.36, 0.235], [0, 0.35, 0.3], [0.25, 0.36, 0.235]], { rx: [0.05, 0.07, 0.05], rf: 0.05, seg: 8, rings: 4, front: [0, 0, 1], col: hex('#0c2238'), noAO: true }); c.loft([[0, 0.44, 0.3], [0, 0.26, 0.4], [0, 0.14, 0.36]], { rx: [0.055, 0.075, 0.05], facets: 4, rings: 2, straight: true, cap: 'flat', col: ice(77, 0.6, 1.1) });
    c.both((_k, s) => {
      c.onto([0.135, 0.355, 0.325], [0.35, 0, 1], () => c.loft([[0, 0, -0.03], [0, 0, 0.018], [0, 0, 0.03]], { rx: [0.07, 0.062, 0.03], rf: [0.034, 0.028, 0.012], pow: 1.5, seg: 10, rings: 2, cap: 'flat', front: up, layer: 'glow', col: [0.75, 1.15, 1.3] }));
      c.loft([[0.01, 0.43, 0.36], [0.16, 0.46, 0.36], [0.34, 0.54, 0.2]], { rx: [0.05, 0.075, 0.03], rf: [0.05, 0.08, 0.04], facets: 5, rings: 3, straight: true, cap: 'flat', col: ice(61 + s, 0.5, 1.2) }); block([0.2, 0.3, 0.27], [0.24, 0.02, 0.24], [0.06, 0.1, 0.06], { k: 65 + s, lo: 0.5, hi: 0.9 });
      for (let i = 0; i < 4; i++) shard([0.07 + i * 0.085, 0.6 - i * 0.035, 0.06 - i * 0.1], [0.18 + i * 0.32, 1, -0.25 - i * 0.12], [0.62, 0.5, 0.56, 0.36][i] * (s > 0 ? 1 : 0.9), 0.075);
      for (let i = 0; i < 4; i++) c.horn([[0.05 + i * 0.07, 0.08 + i * 0.03, 0.34 - i * 0.045], [0.05 + i * 0.065, -0.14 + i * 0.04, 0.4 - i * 0.05], [0.04 + i * 0.05, -0.42 + i * 0.09, 0.38 - i * 0.05]], 0.055 - i * 0.004, { seg: 6, rings: 4, layer: 'fin', noAO: true, col: (_u, v) => [...mixC(MID, LIT, v).slice(0, 3), 1] as Col });
    });
    shard([0, 0.66, 0.12], [0, 1, -0.05], 0.78, 0.09); c.horn([[0, 0.06, 0.37], [0, -0.22, 0.46], [0, -0.56, 0.42]], 0.07, { seg: 6, rings: 4, layer: 'fin', noAO: true, col: (_u, v) => [...mixC(MID, LIT, v).slice(0, 3), 1] as Col }); snow([0, 0.68, -0.1], up, 0.2, 0.1);
  });
  c.both((k, s) => limb(k, s));
  function limb(k: 0 | 1, s: number) {
    const at = (i: number): V => { const p = rest(i); return [p[0] * s, p[1], p[2]]; }, sh = at(j.sh[k]), el = at(j.el[k]), wr = at(j.wr[k]), th = at(j.th[k]), kn = at(j.kn[k]), an = at(j.an[k]);
    c.set({ layer: 'body', cell: 0, bone: j.sh[k] });
    // shoulder boulder, upper arm, forearm like a pier, fist
    block(add(sh, [-0.16, -0.38, 0]), add(sh, [0.3, 0.42, 0]), [0.28, 0.5, 0.48, 0.24], { rf: [0.3, 0.52, 0.5, 0.24], k: 81 + s }); for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.55; shard(add(sh, [0.28, 0.16, Math.sin(a) * 0.32]), [0.8, 0.75, Math.sin(a) * 0.9], [0.42, 0.6, 0.8, 0.6, 0.4][i] * (s > 0 ? 0.75 : 1), 0.15); }
    block(add(sh, [0.02, -0.2, 0]), add(el, [0, 0.02, 0]), [0.27, 0.3, 0.25, 0.2], { k: 85 + s, lo: 0, hi: 0.6 }); snow(add(sh, [0.1, 0.44, -0.02]), [0.35, 1, 0], 0.34, 0.18);
    c.set({ bone: j.el[k] }); c.loft([add(el, [0, 0.14, 0]), add(el, [0, -0.14, 0])], { rx: [0.17, 0.2], facets: 6, rings: 1, straight: true, cap: 'flat', col: ice(91, 0, 0.5) });
    block(add(el, [0.01, -0.08, 0]), add(wr, [0, 0.06, 0]), [0.22, 0.37, 0.4, 0.3], { rf: [0.22, 0.36, 0.38, 0.28], k: 93 + s }); for (let i = 0; i < 4; i++) shard(add(mixV(el, wr, 0.15 + i * 0.22), [0.24, 0, -0.1 + 0.08 * (i % 2)]), [0.9, 0.55, -0.35], 0.5 - i * 0.06, 0.13);
    c.set({ bone: j.wr[k] }); block(add(wr, [0, 0.08, 0]), add(wr, [0, -0.34, 0.03]), [0.24, 0.36, 0.34], { rf: [0.24, 0.38, 0.36], k: 97 + s, lo: 0.2, hi: 0.9 });
    for (let i = 0; i < 4; i++) { const z = (i - 1.5) * 0.17, a: V = [wr[0] + 0.12, wr[1] - 0.3, wr[2] + z], b: V = [wr[0] + 0.08, wr[1] - 0.56, wr[2] + z * 1.05], e: V = [wr[0] - 0.14, wr[1] - 0.6, wr[2] + z * 1.05]; block(a, b, [0.095, 0.115, 0.1], { bone: j.f1[k], k: 100 + i }); block(b, e, [0.1, 0.1, 0.07], { bone: j.f2[k], k: 105 + i, lo: 0.4, hi: 1 }); } block([wr[0] - 0.12, wr[1] - 0.12, wr[2] + 0.28], [wr[0] - 0.22, wr[1] - 0.42, wr[2] + 0.3], [0.1, 0.12, 0.07], { k: 111 });
    // legs: two bergs that learned to walk
    c.set({ bone: j.th[k] }); block(add(th, [0, 0.16, 0]), add(kn, [0, 0.06, 0]), [0.3, 0.42, 0.38, 0.27], { k: 121 + s, lo: 0.05, hi: 0.7 }); shard(add(mixV(th, kn, 0.4), [0.3, 0, 0.1]), [0.9, 0.5, 0.2], 0.4, 0.15);
    c.set({ bone: j.kn[k] }); block(add(kn, [0, 0.18, 0.1]), add(kn, [0, -0.24, 0.12]), [0.18, 0.28, 0.16], { k: 125 + s, lo: 0.4, hi: 1 }); shard(add(kn, [0.02, 0.04, 0.3]), [0.1, 0.75, 1], 0.34, 0.12); block(add(kn, [0, 0.02, -0.02]), add(an, [0, -0.02, 0]), [0.25, 0.38, 0.4, 0.34], { k: 129 + s }); void hinge;
    c.set({ bone: j.an[k] }); const f: V = [an[0], 0, an[2]]; block(add(f, [0, 0.42, -0.02]), add(f, [0, 0.0, 0.08]), [0.3, 0.42, 0.44], { rf: [0.32, 0.54, 0.6], rb: [0.3, 0.38, 0.4], front: [0, 0, 1], k: 133 + s }); for (let i = 0; i < 3; i++) block(add(f, [(i - 1) * 0.26, 0.17, 0.38]), add(f, [(i - 1) * 0.32, 0.08, 0.72]), [0.16, 0.17, 0.08], { k: 137 + i, lo: 0.4, hi: 1.1 }); snow(add(f, [0, 0.36, 0.28]), [0, 1, 0.4], 0.26, 0.08);
  }
  // left shoulder: the ribs and strakes of a boat; right: a mast driven through the ice
  c.set({ layer: 'soft', cell: 2 }); const SL = rest(j.sh[0]); c.set({ bone: j.sh[0] });
  for (let i = 0; i < 4; i++) { const z = (i - 1.5) * 0.3, p: V[] = [[SL[0] + 0.28, SL[1] + 0.52, SL[2] + z * 0.8], [SL[0] - 0.32, SL[1] + 0.56, SL[2] + z], [SL[0] - 0.68, SL[1] + 0.12, SL[2] + z * 1.1], [SL[0] - 0.62, SL[1] - 0.46, SL[2] + z * 1.15]]; c.loft(p, { rx: 0.055, rf: 0.065, pow: 4, seg: 8, rings: 9, cap: 'flat', col: mixC(PLANK, [0.3, 0.2, 0.2], 0.3) }); }
  for (let i = 0; i < 5; i++) { const t = i / 4, P: V = mixV(mixV([SL[0] + 0.1, SL[1] + 0.63, SL[2]], [SL[0] - 0.64, SL[1] + 0.42, SL[2]], Math.min(1, t * 2)), [SL[0] - 0.74, SL[1] - 0.32, SL[2]], Math.max(0, t * 2 - 1)), L = 0.62 - 0.1 * (i % 2); c.loft([add(P, [0.02, -0.02, -L]), add(P, [0, 0.01, 0]), add(P, [0.02, -0.04, L * (i === 2 ? 0.7 : 1)])], { rx: 0.03, rf: 0.1, pow: 4, seg: 8, rings: 6, cap: 'flat', front: norm([0.4 - t * 0.2, t * 1.4 - 0.4, 0]), col: mixC(PLANK, hex('#9a4b40'), i === 1 ? 0.6 : 0) }); }
  c.set({ bone: j.chest }); c.loft([[0.5, 2.55, -0.5], [0.72, 3.9, -0.52], [0.95, 5.3, -0.62]], { rx: [0.085, 0.095, 0.075], seg: 10, rings: 8, cap: 'flat', col: PLANK }); c.loft([[0.42, 4.95, -0.35], [1.32, 4.78, -0.85]], { rx: [0.035, 0.045, 0.03], seg: 8, rings: 3, col: PLANK }); for (let i = 0; i < 5; i++) c.horn([[0.5 + i * 0.17, 4.91 - i * 0.035, -0.4 - i * 0.095], [0.5 + i * 0.17, 4.75 - i * 0.03, -0.4 - i * 0.095], [0.5 + i * 0.17, 4.62 - (i % 2) * 0.16, -0.4 - i * 0.095]], 0.03, { seg: 5, rings: 3, layer: 'fin', noAO: true, col: (_u, v) => [...mixC(PALE, LIT, v).slice(0, 3), 1] as Col });
  c.loft(Array.from({ length: 9 }, (_, i): V => { const a = i / 8 * 6.283; return [0.8 + Math.sin(a) * 0.12, 4.3 + Math.cos(a) * 0.03, -0.55 + Math.cos(a) * 0.12]; }), { rx: 0.03, seg: 6, rings: 16, cap: 'none', col: hex('#b9a68c') });
  // anchor chain round the waist, a torn net from it
  c.set({ bone: j.hips, cell: 3 }); for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283, p: V = [Math.sin(a) * 0.68, 2.2 - 0.07 * Math.cos(a) + 0.03 * Math.sin(a * 2), Math.cos(a) * 0.56]; c.onto(p, i % 2 ? [Math.sin(a), 0.1, Math.cos(a)] : [Math.sin(a) * 0.3, 1, Math.cos(a) * 0.3], () => { const t: V[] = Array.from({ length: 7 }, (_, n) => [Math.cos(n / 6 * 6.283) * 0.105, Math.sin(n / 6 * 6.283) * 0.06, 0]); c.loft(t, { rx: 0.024, seg: 6, rings: 9, cap: 'none', col: mixC(hex('#5d5862'), hex('#8f6a52'), (i * 0.37) % 1 * 0.6) }); }, [Math.cos(a), 0, -Math.sin(a)]); }
  c.set({ cell: 2 }); const net = (u: number, v: number): V => { const i = u * 2 - 1; return [i * 0.42, 2.2 - v * 0.96, 0.55 - Math.abs(i) * 0.1 + v * 0.08]; }, nb: Bind = (_p, _u, _v) => j.net.bind(0.5, 0); void nb; for (let i = 0; i <= 6; i++) for (const d of [-1, 1]) { const P: V[] = []; for (let n = 0; n <= 6; n++) { const v = n / 6 * (0.72 + 0.28 * noise(i, d, 4)), u = Math.min(1, Math.max(0, i / 6 + d * n * 0.05)); P.push(net(u, v)); } c.loft(P, { rx: 0.016, seg: 4, rings: 9, cap: 'none', noAO: true, col: hex('#a99c86'), bone: (p) => j.net.bind(Math.min(1, Math.max(0, p[0] / 0.84 + 0.5)), Math.min(1, Math.max(0, (2.2 - p[1]) / 0.96))) }); }
  // what breaks out of him in the second half
  GROW.forEach(([p, d, l], i) => { for (let n = 0; n < 3; n++) { const e = norm(add(norm(d), [(n - 1) * 0.35, n ? -0.1 : 0, n === 2 ? 0.25 : 0])); c.crystal(add(p, e, -0.1), add(p, e, l * (n ? 0.6 : 1)), n ? 0.11 : 0.17, { facets: 6, layer: 'fin', noAO: true, bone: j.grow[i], col: (_u, v) => [...mixC(mixC(hex('#1d6ea8'), hex('#6fe0ff'), smooth(0, 0.6, v)), LIT, smooth(0.55, 1, v)).slice(0, 3), 1] as Col }); } });
  c.occlude(0.1, 0.5, [0.45, 0.58, 0.78]);
}
const facet = seq(fill('#dde8ef'), mottle(36, '50,110,160', '255,255,255', 0.3), strokes(60, '60,120,170', '255,255,255', 0.22, [0.15, 0.7], 0.004, [0.5, 1.2], 0.6), cracks(3, 'rgba(255,255,255,.28)', 'rgba(255,255,255,.75)', 0.005)), snowP = seq(fill('#f0f2f6'), mottle(50, '150,170,210', '255,255,255', 0.25));
const LOOK: Look = { glow: '#dff8ff', fin: { alpha: 1, emissive: '#0d4a72', rough: 0.1 }, surf: (s) => ({
  body: { rough: 0.2, metal: 0, rim: 0.95, map: atlas(s, 'colA', 1024, [facet, facet, facet, facet]), heat: atlas(s, 'colH', 1024, [0, 1, 2, 3].map((i) => seq(black, cracks(3 + (i % 2), 'rgba(30,130,230,.35)', '#8fe6ff', 0.006)))), bump: atlasBump(s, 'colB', 512, [0, 1, 2, 3].map(() => seq(flat, mottle(40, '90,90,90', '170,170,170', 0.35), cracks(5, 'rgba(90,90,90,.4)', 'rgba(50,50,50,.7)', 0.008))), 0.5) },
  soft: { rough: 0.85, metal: 0, rim: 0.5, map: atlas(s, 'colS', 512, [snowP, snowP, wood, seq(fill('#cfc8c0'), mottle(60, '40,50,50', '255,245,225', 0.35))]) } }) };
export class Colossus extends Biped {
  height = 4.9; private j: J; private p2 = 0; private started = false; private seg = [0, 1].map(() => ({ base: new Vector3(), tip: new Vector3(), color: '#9fe8ff' })); private A = new Vector3(); private ring = 0; private ringV = 0; private cp = 0;
  constructor(stage: Stage) {
    const r = new Rig(), j = joints(r); super(stage, 'colossus', r, LOOK, SPEC); this.j = this.J = j; this.sheets.push(j.net); this.assemble((c) => sculpt(c, r, j));
    if (this.finM) { this.finM.separateCullingPass = false; this.finM.backFaceCulling = true; for (const m of this.meshes) if (m.material === this.finM) m.hasVertexAlpha = false; }
  }
  protected override struck() { super.struck(); this.ringV += 3; }
  protected override onStep() { this.ringV += 0.8; }
  protected extra(e: Entity, dt: number, time: number) {
    const { rig: r, j } = this, A = e.action, second = e.phase >= 2 && !(A.name === 'phase' && e.phase === 2 && A.t < A.dur * 0.5); if (!this.started) { this.started = true; this.p2 = second ? 1 : 0; }
    this.p2 = second ? Math.min(1, this.p2 + dt * 3.2) : 0; const pop = this.p2 < 1 ? this.p2 * (2.2 - 1.2 * this.p2) : 1; for (const g of j.grow) { r.follow(g); r.s[g] = pop; }
    // the bell swings with him, its clapper a little later
    const lean = this.ch('cp') + this.ch('pp'), push = (this.cp - lean) * 9; this.cp = lean; this.ringV += (-this.ring * 34 - this.ringV * 1.9) * dt + push * dt * 9; this.ring = Math.max(-0.5, Math.min(0.5, this.ring + this.ringV * dt));
    Quaternion.RotationYawPitchRollToRef(0, this.ring - lean * 0.45, 0.05 * Math.sin(time * 1.3), r.lq[j.bell]); r.fk(j.bell); Quaternion.RotationYawPitchRollToRef(0, -this.ring * 1.5, 0, r.lq[j.clap]); r.fk(j.clap);
    if (this.finM) { const h = Math.max(0, this.heat - 0.5); this.finM.emissiveColor.set(0.03 + 0.06 * h, 0.16 + 0.24 * h, 0.28 + 0.34 * h); }
  }
  blades() { for (let k = 0; k < 2; k++) { const s = this.seg[k], w = this.rig.p[this.j.wr[k]], g = k ? this.gripR : this.gripL; this.world(w, s.base); this.world(this.A.copyFrom(g).subtractInPlace(w).scaleInPlace(2.2).addInPlace(w), s.tip); } return this.seg; }
}
