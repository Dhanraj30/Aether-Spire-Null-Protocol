import { Quaternion, Vector3 } from '@babylonjs/core';
import type { Entity } from '../core/types';
import type { Stage } from '../render/stage';
import { black, cells, fill, flat, leather, metal, metalH, mottle, scales, seq, strokes } from './monsters-paint';
import { Key, Poser } from './monsters-pose';
import { aim, damp, ik2, Look, MonsterView, Rig, Sheet, Spring, wrap } from './monsters-rig';
import { add, atlas, atlasBump, Bind, clamp, Clay, Col, hex, mix, mixC, noise, norm, samp, smooth, V } from './sculpt';

/** Vael: an armoured, finned serpent-beast. The body is one chain; head and chest are posed, everything behind follows. */
const N = 20, SEG = 0.43, CH = 5, REST = 2.4; // spine joints, spacing, chest index, rest height
const BACK = hex('#2f7078'), DEEP = hex('#1f4a58'), BELLY = hex('#f0ecc8'), SHELL = hex('#4f8a86'), RIDGE = hex('#c8dcc0'), HORN = hex('#d8c8a0'), ROPE = hex('#b08a58'), BRASS = hex('#d8a860');
const AQ = [0.25, 1, 0.95] as Col;
const RX = [0.3, 0.33, 0.37, 0.45, 0.58, 0.68, 0.66, 0.6, 0.56, 0.52, 0.47, 0.42, 0.37, 0.32, 0.27, 0.22, 0.18, 0.14, 0.11, 0.08], radius = (i: number) => samp(RX, i / (N - 1));

const CHANS = ['turn', 'hx', 'hy', 'hz', 'hw', 'hp', 'hr', 'cx', 'cy', 'cz', 'k1', 'k2', 'und', 'jaw', 'flare', 'lift', 'ax', 'ay', 'az', 'ty', 'heat', 'shake'] as const;
type C = (typeof CHANS)[number]; type K = Key<C>[];
const ANG = new Set<C>(['turn', 'hw', 'hp', 'hr', 'k1', 'k2']);
const STANCE: Partial<Record<C, number>>[] = [
  { hx: 0.1, hy: 2.65, hz: 1.75, hp: 12, cx: 0, cy: 1.08, cz: 0.45, k1: 120, k2: 190, und: 1, jaw: 0.12, flare: 0.35, ax: 1.05, az: 1.0, heat: 0.7, ty: 0 },
  { hy: 2.35, hz: 1.95, hp: 8, cy: 0.98, jaw: 0.3, flare: 0.7, heat: 1.1, und: 1.4 },
];
const CLIPS: Record<string, K> = {
  // winds the coil, looks back over its shoulder, then the whole tail comes round twice
  'windup:tail': [
    { t: 0.45, e: 'out', p: { turn: -62, hx: 0.9, hy: 2.1, hz: 1.35, hw: 58, hp: 6, cx: 0.1, cy: 0.95, cz: 0.3, k1: 60, k2: 60, ty: 1.1, flare: 0.9, jaw: 0.25, heat: 1, und: 0.5 } },
    { t: 1, p: { turn: -78, hw: 72, ty: 1.7, k1: 40, k2: 50, cy: 0.85, shake: 1, heat: 1.4 } }, { s: 0, e: 'in', p: { turn: 185, hw: -30, ty: 0.35, k1: -30, k2: -40, shake: 0, hy: 1.8, hz: 1.7, hx: -0.4 } }, { s: 0.24, p: {} }],
  'attack:tail': [{ t: 0.46, e: 'lin', p: { turn: 275, hw: -60, hx: -0.4, hy: 1.7, hz: 1.7, ty: 0.3, k1: -30, k2: -50, cy: 0.9, flare: 1, heat: 1.2 } }, { t: 1, e: 'out', p: { turn: 352, hw: 0, hx: 0.1, hy: 2.3, ty: 0.1, k1: 60, k2: 110 } }],
  // three heaves; each lines up with a gob leaving the jaw
  'windup:spit': [
    { t: 0.8, e: 'out', p: { hx: 0, hy: 3.35, hz: 0.75, hp: -24, cy: 1.35, cz: 0.15, jaw: 0.35, flare: 1, heat: 1.6, shake: 0.6 } }, { s: 0.7, e: 'in', p: { hy: 2.7, hz: 2.2, hp: -4, jaw: 1, cy: 1.2, cz: 0.4 } },
    { s: 0.55, e: 'out', p: { hy: 3.1, hz: 1.3, hp: -18, jaw: 0.5 } }, { s: 0.4, e: 'in', p: { hy: 2.7, hz: 2.2, hp: -4, jaw: 1, hx: 0.25 } }, { s: 0.22, e: 'out', p: { hy: 3.1, hz: 1.3, hp: -18, jaw: 0.5, hx: -0.1 } }, { s: 0.05, e: 'in', p: { hy: 2.6, hz: 2.25, hp: 0, jaw: 1, hx: -0.25 } }, { s: 0, p: {} }],
  'attack:spit': [{ t: 0.5, e: 'out', p: { hy: 2.5, hz: 2.0, hp: 6, jaw: 0.6, flare: 0.8, cy: 1.15, heat: 1.2 } }, { t: 1, p: { jaw: 0.2, flare: 0.5, heat: 0.8 } }],
  // flattens and gathers, then uncoils like a spear
  'windup:lunge': [
    { t: 0.45, e: 'out', p: { hx: 0, hy: 1.35, hz: 0.95, hp: 2, cy: 0.72, cz: -0.45, k1: 150, k2: 230, jaw: 0.35, flare: 0.1, ax: 1.25, az: 0.5, heat: 1.1, und: 0 } },
    { t: 1, p: { hy: 1.15, hz: 0.55, cz: -0.8, cy: 0.62, jaw: 0.6, shake: 1.2, heat: 1.5, k1: 170 } }, { s: 0, e: 'in', p: { hy: 1.35, hz: 3.0, hp: -4, cz: 0.9, cy: 0.95, jaw: 1, k1: 40, k2: 60, shake: 0, lift: 1, ay: 0.6, az: 0.4, ax: 1.0 } }, { s: 0.16, p: {} }],
  'attack:lunge': [{ t: 0.7, e: 'lin', p: { hx: 0, hy: 1.3, hz: 3.0, hp: -2, cz: 0.9, cy: 0.9, jaw: 0.95, k1: 10, k2: 10, lift: 1, ay: 0.55, az: 0.1, ax: 0.95, und: 2.5, heat: 1.5 } }, { t: 1, e: 'out', p: { jaw: 0, hy: 1.5, hz: 2.4, cz: 0.6, lift: 0, k1: 60, k2: 90, heat: 1 } }],
  // rears to full height and drops its whole weight
  'windup:wave': [
    { t: 0.5, e: 'out', p: { hx: 0, hy: 4.3, hz: 0.55, hp: -18, cy: 2.35, cz: -0.35, k1: 60, k2: 200, flare: 1, jaw: 0.5, lift: 1, ax: 1.15, ay: 2.5, az: 0.75, heat: 1.3, und: 0.2 } },
    { t: 1, p: { hy: 4.6, hz: 0.25, hp: -30, cy: 2.6, cz: -0.5, ay: 3.0, az: 0.5, ax: 1.35, jaw: 0.85, shake: 1, heat: 1.7 } }, { s: 0, e: 'in', p: { hy: 1.35, hz: 2.5, hp: 14, cy: 0.72, cz: 0.75, ay: 0.05, az: 1.7, ax: 1.1, lift: 0, shake: 0, jaw: 1 } }, { s: 0.2, p: {} }],
  'attack:wave': [
    { t: 0.06, e: 'out', p: { hx: 0, hy: 1.2, hz: 2.5, hp: 16, cy: 0.62, cz: 0.75, flare: 1, jaw: 0.9, ax: 1.15, az: 1.6, shake: 2, heat: 1.7 } }, { t: 0.25, e: 'out', p: { hy: 2.4, hz: 1.7, hp: -8, cy: 1.5, cz: 0.3, lift: 1, ay: 1.4, az: 1.2, shake: 0 } }, { t: 0.428, e: 'in', p: { hy: 1.3, hz: 2.4, hp: 12, cy: 0.66, cz: 0.7, lift: 0, ay: 0.05, az: 1.6, shake: 2 } },
    { t: 0.66, e: 'out', p: { hy: 2.4, hz: 1.7, hp: -8, cy: 1.5, cz: 0.3, lift: 1, ay: 1.4, az: 1.2, shake: 0 } }, { t: 0.857, e: 'in', p: { hy: 1.3, hz: 2.4, hp: 12, cy: 0.66, cz: 0.7, lift: 0, ay: 0.05, az: 1.6, shake: 2 } }, { t: 1, p: { shake: 0.3, jaw: 0.4 } }],
  stagger: [{ t: 0.16, e: 'out', p: { hx: -0.9, hy: 2.5, hz: 0.7, hw: -45, hp: -20, hr: 25, cy: 1.2, cz: 0, jaw: 0.8, flare: 0.1, heat: 0.4 } }, { t: 0.5, p: { hx: 0.4, hy: 0.95, hz: 1.9, hw: 25, hp: 18, hr: 14, cy: 0.75, cz: 0.3, jaw: 0.5 } }, { t: 0.82, p: { hy: 1.05 } }, { t: 1, p: 'stance' }],
  hurt: [{ t: 0.3, e: 'out', p: { hy: 2.7, hz: 1.2, hp: -12, hw: 18, jaw: 0.6 } }, { t: 1, p: 'stance' }],
  phase: [{ t: 0.3, e: 'out', p: { hx: 0, hy: 1.1, hz: 1.2, hp: 24, cy: 0.7, cz: -0.1, flare: 0, jaw: 0, shake: 1.2, heat: 1.2 } }, { t: 0.5, e: 'out', p: { hy: 3.7, hz: 1.5, hp: -22, cy: 1.8, cz: 0.1, flare: 1, jaw: 1, shake: 3, heat: 2, lift: 1, ax: 1.3, ay: 1.6, az: 1.1 } }, { t: 0.85, p: { shake: 2 } }, { t: 1, p: 'stance' }],
  death: [{ t: 0.3, e: 'out', p: { hx: 0.2, hy: 3.3, hz: 0.9, hp: -28, hw: -20, cy: 1.5, jaw: 1, flare: 1, heat: 1.4, shake: 1.5 } }, { t: 0.72, e: 'in', p: { hx: 0.7, hy: 0.36, hz: 2.4, hp: 4, hw: 24, hr: 42, cy: 0.6, cz: 0.3, flare: 0, jaw: 0.45, shake: 0, lift: 0, ax: 1.35, und: 0 } }, { t: 1, p: { hy: 0.32, jaw: 0.25, heat: 0.08, cy: 0.55 } }],
};

interface J { s: number[]; head: number; jaw: number; gill: number[]; sh: number[]; el: number[]; wr: number[]; bell: Sheet[]; barb: Sheet[]; fin: number[] }
const HS = 1.2; // head scale
const O: V = [0, REST, 0], at = (i: number): V => [0, REST, -i * SEG];
const BELLS: V[] = [[0.3, 0.33, -0.3], [-0.22, 0.42, -0.4]];
function joints(r: Rig): J {
  const s: number[] = []; for (let i = 0; i < N; i++) s.push(r.j('s' + i, -1, at(i)));
  const head = r.j('head', s[0], O), jaw = r.j('jaw', head, add(O, [0, -0.09, 0.02])), c = at(CH), j: J = { s, head, jaw, gill: [], sh: [], el: [], wr: [], bell: [], barb: [], fin: [] };
  for (const k of [-1, 1]) {
    j.gill.push(r.j('gill', s[1], [0.27 * k, REST + 0.05, -0.32])); const sh = r.j('sh', s[CH], [0.52 * k, REST - 0.12, c[2] + 0.1]), el = r.j('el', sh, [0.95 * k, REST - 0.78, c[2] - 0.1]);
    j.sh.push(sh); j.el.push(el); j.wr.push(r.j('wr', el, [1.0 * k, REST - 1.5, c[2] + 0.12])); j.fin.push(r.j('fin', s[12], [0.33 * k, REST - 0.08, at(12)[2]]));
  }
  for (const b of BELLS) j.bell.push(new Sheet(r, 1, 5, head, (_i, k) => add(O, add([b[0] * HS, b[1] * HS, b[2] * HS], [0, -k * 0.13 * HS, 0])), [], 'bell'));
  for (const k of [-1, 1]) { const b = new Sheet(r, 1, 6, jaw, (_i, q) => add(O, [(0.12 * k + 0.03 * k * q) * HS, (-0.16 - q * 0.13) * HS, (0.6 - q * 0.05) * HS]), [], 'barb'); b.gravity = 4; b.wind = 2; j.barb.push(b); }
  return j;
}

function sculpt(c: Clay, j: J) {
  c.lod = 0.97;
  const spine: Bind = (p) => { const x = clamp(-p[2] / SEG, 0, N - 1.001), i = Math.floor(x), f = x - i; return [j.s[i], 1 - f, j.s[i + 1], f]; };
  // --- trunk: ringed hide, pale segmented belly, lateral light line
  c.set({ layer: 'body', cell: 0, bone: spine });
  const zs = Array.from({ length: N }, (_, i) => at(i));
  c.loft([add(O, [0, 0, 0.12]), ...zs], { rx: [0.28, ...RX], rf: [0.27, ...RX.map((x, i) => x * (i > 3 && i < 9 ? 0.94 : 1.05))], rb: [0.24, ...RX.map((x) => x * 0.86)], front: [0, 1, 0], pow: 2.2, seg: 26, rings: 70, rep: [4, 22],
    disp: (u, v) => { const under = smooth(0.32, 0.42, u) * smooth(0.68, 0.58, u); return under * 0.022 * Math.sin(v * 190) + 0.02 * noise(u * 9, v * 40, 2); },
    col: (u, v) => { const d = Math.abs(u - 0.5) * 2, belly = smooth(0.42, 0.28, d); return mixC(mixC(BACK, DEEP, smooth(0.5, 1, d) * 0.7 + 0.2 * noise(u * 20, v * 40, 5)), BELLY, belly); } });
  const ring = (i: number, a: number, k = 1): V => { const r = radius(i) * k; return [Math.sin(a) * r, REST + Math.cos(a) * r * 1.0, -i * SEG]; };
  for (let i = 0; i < 30; i++) for (const s of [-1, 1]) { const x = 0.9 + i * 0.58, p = ring(x, 1.78 * s, 1.0), q = 0.045 * (1 - i / 42); c.onto(p, [s, -0.2, 0], () => c.loft([[0, 0, -0.01], [0, 0, 0.016]], { rx: [q, q * 0.55], rf: [q * 1.7, q], rings: 2, seg: 8, cap: 'flat', layer: 'glow', col: AQ, front: [0, 0, 1] })); }
  // shingled shell plates: a keeled centre row and two flanking rows, each overlapping the one behind
  for (let i = 0; i < 27; i++) {
    const x = 1.2 + i * 0.62, big = 1 - i / 38;
    for (const [a, w, l] of [[0, 0.44, 0.44], [0.86, 0.36, 0.36], [-0.86, 0.36, 0.36]]) if (a === 0 || i < 22) c.shell((u, v) => {
      const xx = x + (v - 0.3) * l / SEG * (1.15 - 0.35 * u * u) + (a ? 0.3 : 0), p = ring(xx, a + u * w * (1 - 0.25 * v), 1.03 + 0.16 * v * v), up = (1 - Math.abs(u)) ** 1.5 * (a ? 0.02 : 0.075) * big; return add(p, norm([Math.sin(a), Math.cos(a), 0]), up);
    }, { nu: a ? 3 : 4, nv: 2, th: 0.035, trim: 0.03, trimH: 0.01, bevel: 0.012, sides: { t: false }, cell: 1, col: (u, v) => mixC(mixC(SHELL, DEEP, 0.45 * (1 - v)), RIDGE, 0.35 * (1 - Math.abs(u)) * v), trimCol: RIDGE, edgeCol: RIDGE, out: [Math.sin(a), Math.cos(a), 0] });
  }
  // dorsal sail with spines, tail fluke
  const sailH = (x: number) => 0.62 * Math.sin(clamp((x - 2.2) / 15) * Math.PI) ** 0.7 * (0.82 + 0.18 * Math.cos(x * Math.PI * 1.0));
  c.shell((u, v) => { const x = 2.4 + (u * 0.5 + 0.5) * 14, h = sailH(x) * v; return [0.0, REST + radius(x) + h, -x * SEG - h * 0.55]; }, { nu: 42, nv: 5, th: 0.012, trim: 0, bevel: 0.004, layer: 'fin', out: [1, 0, 0], col: (u, v) => finCol(v, u * 40), backCol: undefined });
  for (let i = 0; i < 14; i++) { const x = 3 + i, h = sailH(x) * 1.12, b: V = [0, REST + radius(x) - 0.03, -x * SEG]; c.horn([b, add(b, [0, h * 0.55, -h * 0.25]), add(b, [0, h, -h * 0.66])], 0.032, { rings: 5, seg: 6, col: (_u, v) => mixC(SHELL, HORN, v) }); }
  const tip = at(N - 1); for (const s of [1, -1]) {
    c.shell((u, v) => { const a = (0.12 + v * 0.95) * s, l = 0.55 + 0.75 * Math.sin((0.2 + v * 0.8) * 2.4) * (1 - 0.12 * Math.cos(v * 30)); const q = u * 0.5 + 0.5; return [0.0 + 0.02 * u, tip[1] + Math.sin(a) * l * q, tip[2] + 0.55 - Math.cos(a) * l * q - q * 0.25]; }, { nu: 6, nv: 12, th: 0.012, trim: 0, bevel: 0.004, layer: 'fin', bone: j.s[N - 1], out: [1, 0, 0], col: (u, v) => finCol(u * 0.5 + 0.5, v * 18) });
    for (let i = 0; i < 4; i++) { const a = (0.25 + i * 0.27) * s, l = 1.25 - i * 0.06; c.horn([[0, tip[1], tip[2] + 0.5], [0, tip[1] + Math.sin(a) * l * 0.5, tip[2] + 0.4 - Math.cos(a) * l * 0.55], [0, tip[1] + Math.sin(a) * l, tip[2] + 0.3 - Math.cos(a) * l]], 0.03, { rings: 5, seg: 6, bone: j.s[N - 1], col: SHELL }); }
  }
  c.both((k, s) => side(c, j, k, s));
  head(c, j);
  c.occlude(0.1, 0.55, [0.5, 0.62, 0.72]);
}
const finCol = (v: number, stripe: number): Col => { const g = 0.76 + 0.24 * Math.sin(stripe), t = smooth(0.0, 1, v); return [mix(0.03, 0.36, t) * g, mix(0.3, 0.95, t) * g, mix(0.4, 0.88, t) * g, mix(0.95, 0.55, t)]; };

function side(c: Clay, j: J, k: 0 | 1, s: number) {
  void s; const z = at(CH)[2], sh: V = [0.52, REST - 0.12, z + 0.1], el: V = [0.95, REST - 0.78, z - 0.1], wr: V = [1.0, REST - 1.5, z + 0.12];
  c.set({ layer: 'body', cell: 0 });
  const arm: Bind = (p) => { const y = p[1], a = smooth(el[1] + 0.14, el[1] - 0.14, y); return [j.sh[k], 1 - a, j.el[k], a]; };
  c.loft([add(sh, [-0.22, 0.14, 0]), sh, add(el, [-0.06, 0.12, 0.02]), add(el, [0.01, -0.2, 0]), add(wr, [0, 0.08, -0.02])], { rx: [0.3, 0.32, 0.22, 0.215, 0.13], rf: [0.36, 0.34, 0.23, 0.2, 0.12], seg: 18, rings: 18, rep: [3, 4], bone: arm, disp: (u, v) => 0.012 * noise(u * 12, v * 14, 1), col: (u, v) => mixC(BACK, BELLY, 0.5 * smooth(0.55, 0.75, u) * smooth(0.95, 0.75, u) + 0.12 * v) });
  // shoulder and forearm shell, elbow fin
  c.shell((u, v) => { const a = 0.15 + v * 1.35, t = u * 1.2, r = 0.4 + 0.03 * v; return [sh[0] - 0.06 + Math.sin(a) * Math.cos(t) * r, sh[1] + Math.cos(a) * r, sh[2] + Math.sin(t) * r * 1.05]; }, { nu: 8, nv: 6, th: 0.045, trim: 0.045, trimH: 0.014, bone: j.sh[k], cell: 1, col: SHELL, trimCol: RIDGE, out: [1, 1, 0] });
  c.shell((u, v) => { const a = 0.55 + v * 1.2, t = u * 1.0, r = 0.37; return [sh[0] + 0.05 + Math.sin(a) * Math.cos(t) * r, sh[1] - 0.12 + Math.cos(a) * r, sh[2] + Math.sin(t) * r]; }, { nu: 6, nv: 4, th: 0.04, trim: 0.04, trimH: 0.012, bone: j.sh[k], cell: 1, col: DEEP, trimCol: RIDGE, out: [1, 0.5, 0] });
  c.limb(el, wr, [0, 0, 1], (L) => {
    for (let i = 0; i < 3; i++) c.plate({ path: [[0, -0.08 - i * 0.17, 0], [0, -0.32 - i * 0.17, 0]], rx: [0.225 - i * 0.025, 0.24 - i * 0.03], rz: [0.225 - i * 0.025, 0.24 - i * 0.03], ang: 1.35, yaw: 0.9, tip: 0.3, keel: 0.03, nu: 6, nv: 3, th: 0.035, trim: 0.03, trimH: 0.01, sides: { t: false }, bone: j.el[k], cell: 1, col: i % 2 ? DEEP : SHELL, trimCol: RIDGE });
    c.shell((u, v) => { const y = -0.02 - v * L * 0.9, w = 0.42 * Math.sin(Math.min(1, v * 1.2 + 0.12) * Math.PI) ** 0.8; return [0.02, y + (u * 0.5 + 0.5) * w * 0.35, -0.12 - (u * 0.5 + 0.5) * w]; }, { nu: 4, nv: 8, th: 0.012, trim: 0, bevel: 0.004, layer: 'fin', bone: j.el[k], out: [1, 0, 0], col: (u, v) => finCol(u * 0.5 + 0.5, v * 24) });
    for (let i = 0; i < 4; i++) c.horn([[0.02, -0.08 - i * 0.16, -0.12], [0.02, -0.03 - i * 0.16, -0.3], [0.02, 0.06 - i * 0.16, -0.5 + i * 0.05]], 0.026, { rings: 4, seg: 6, bone: j.el[k], col: HORN });
  });
  // webbed hand, palm on the ground at wrist height 0.16
  const p = wr; c.set({ bone: j.wr[k] });
  c.loft([add(p, [0, 0.05, -0.08]), add(p, [0, -0.02, 0.06]), add(p, [0, -0.07, 0.24])], { rx: [0.13, 0.19, 0.2], rf: [0.13, 0.1, 0.07], rb: [0.1, 0.09, 0.07], front: [0, 1, 0.4], pow: 2.6, seg: 14, rings: 6, col: BACK });
  const fing = [-0.62, -0.2, 0.2, 0.62].map((a, i) => { const L = [0.38, 0.5, 0.48, 0.36][i], b = add(p, [Math.sin(a) * 0.17, -0.06, 0.2 + Math.cos(a) * 0.03]), d: V = [Math.sin(a), 0, Math.cos(a)]; return { b, m: add(add(b, d, L * 0.5), [0, 0.09, 0]), e: add(add(b, d, L), [0, -0.05, 0]), d }; });
  for (const f of fing) { c.loft([f.b, f.m, f.e], { rx: [0.07, 0.062, 0.045], front: [0, 1, 0], seg: 9, rings: 7, col: (_u, v) => mixC(BACK, RIDGE, v * 0.4) }); c.horn([add(f.e, f.d, -0.03), add(add(f.e, f.d, 0.12), [0, 0.03, 0]), add(add(f.e, f.d, 0.24), [0, -0.06, 0])], 0.045, { rings: 6, seg: 8, col: HORN }); }
  for (let i = 0; i < 3; i++) { const a = fing[i], b = fing[i + 1], pt = (f: typeof a, t: number): V => [samp([f.b[0], f.m[0], f.e[0]], t), samp([f.b[1], f.m[1], f.e[1]], t), samp([f.b[2], f.m[2], f.e[2]], t)]; c.shell((u, v) => { const t = v * (0.62 + 0.26 * u * u), q = u * 0.5 + 0.5, A = pt(a, t), B = pt(b, t); return [mix(A[0], B[0], q), mix(A[1], B[1], q) - 0.02, mix(A[2], B[2], q)]; }, { nu: 4, nv: 4, th: 0.012, trim: 0, bevel: 0.004, layer: 'fin', out: [0, 1, 0], col: (_u, v) => finCol(v, 0) }); }
  // gill frill: three stacked fans on their own joint so they can flare
  const g: V = [0.27, REST + 0.05, -0.32];
  for (let q = 0; q < 3; q++) {
    const L = 0.95 - q * 0.17, off = -q * 0.15, A = (v: number) => mix(1.25, -0.95, v) - q * 0.06;
    c.shell((u, v) => { const t = u * 0.5 + 0.5, a = A(v), l = L * t * (0.86 + 0.14 * Math.cos(v * Math.PI * 10)); return [g[0] + Math.cos(a) * l * 0.62 + 0.02, g[1] + Math.sin(a) * l, g[2] + off - l * 0.62]; }, { nu: 5, nv: 20, th: 0.012, trim: 0, bevel: 0.004, layer: 'fin', bone: j.gill[k], out: [1, 0, 0.8], col: (u, v) => finCol(u * 0.5 + 0.5, v * 31.4) });
    for (let i = 0; i < 6; i++) { const a = A(i / 5), l = L * 1.08; c.horn([[g[0], g[1], g[2] + off], [g[0] + Math.cos(a) * l * 0.34, g[1] + Math.sin(a) * l * 0.5, g[2] + off - l * 0.27], [g[0] + Math.cos(a) * l * 0.62, g[1] + Math.sin(a) * l, g[2] + off - l * 0.62]], 0.026, { rings: 5, seg: 6, bone: j.gill[k], col: (_u, v) => mixC(SHELL, HORN, v) }); }
  }
  // rear steering fin
  const f: V = [0.33, REST - 0.08, at(12)[2]];
  c.shell((u, v) => { const t = u * 0.5 + 0.5, l = 0.95 * t * (0.5 + 0.5 * Math.sin(v * 2.6 + 0.3)); return [f[0] + l * 0.85, f[1] - l * 0.25, f[2] + 0.18 - v * 0.42 - l * 0.6]; }, { nu: 5, nv: 9, th: 0.014, trim: 0, bevel: 0.004, layer: 'fin', bone: j.fin[k], out: [0, 1, 0], col: (u, v) => finCol(u * 0.5 + 0.5, v * 28) });
  for (let i = 0; i < 4; i++) { const v = i / 3, l = 0.98 * (0.5 + 0.5 * Math.sin(v * 2.6 + 0.3)); c.horn([[f[0] - 0.05, f[1], f[2] + 0.18 - v * 0.42], [f[0] + l * 0.42, f[1] - l * 0.1, f[2] + 0.18 - v * 0.42 - l * 0.28], [f[0] + l * 0.86, f[1] - l * 0.25, f[2] + 0.18 - v * 0.42 - l * 0.61]], 0.03, { rings: 5, seg: 6, bone: j.fin[k], col: SHELL }); }
}

function head(c: Clay, j: J) {
  c.frame(O, [HS, 0, 0], [0, HS, 0], [0, 0, HS], () => {
    c.set({ layer: 'body', cell: 0, bone: j.head });
    const zs = [-0.22, 0.0, 0.2, 0.4, 0.6, 0.8, 0.96], cy = [0.02, 0.07, 0.08, 0.03, 0.0, 0.01, 0.0], rx = [0.28, 0.36, 0.36, 0.27, 0.225, 0.22, 0.13], up = [0.25, 0.26, 0.24, 0.16, 0.125, 0.125, 0.07], dn = [0.2, 0.17, 0.13, 0.08, 0.06, 0.06, 0.04];
    c.loft(zs.map((z, i) => [0, cy[i], z] as V), { rx, rf: up, rb: dn, front: [0, 1, 0], pow: 2.7, seg: 30, rings: 28, rep: [4, 4],
      disp: (u, _v, p) => { const a = u * Math.PI * 2, t = Math.cos(a), s = Math.abs(Math.sin(a)), z = p[2]; return 0.06 * Math.exp(-(((z - 0.24) / 0.09) ** 2)) * smooth(0.1, 0.7, t) * s - 0.035 * Math.exp(-(((z - 0.42) / 0.07) ** 2)) * smooth(-0.2, 0.4, t) + 0.03 * Math.exp(-(((z - 0.82) / 0.07) ** 2)) * smooth(0.2, 0.8, t) * s + 0.01 * noise(p[0] * 14, p[1] * 14, z * 14); },
      col: (u, v, p) => mixC(mixC(BACK, DEEP, 0.5 + 0.4 * noise(p[0] * 7, p[2] * 7, 3)), BELLY, 0.75 * smooth(0.28, 0.42, Math.min(u, 1 - u)) + 0.1 * v) });
    c.loft([[0, -0.1, 0.0], [0, -0.2, 0.2], [0, -0.2, 0.5], [0, -0.16, 0.78], [0, -0.13, 0.9]], { rx: [0.3, 0.27, 0.2, 0.18, 0.1], rf: 0.05, rb: [0.13, 0.13, 0.1, 0.08, 0.05], front: [0, 1, 0], pow: 2.6, seg: 22, rings: 16, rep: [3, 4], bone: j.jaw, col: (u) => mixC(BELLY, hex('#a04a58'), smooth(0.2, 0.08, Math.min(u, 1 - u))) });
    // palate and gullet light, tongue
    c.loft([[0, -0.05, -0.1], [0, -0.055, 0.12], [0, -0.05, 0.42], [0, -0.04, 0.72]], { rx: [0.14, 0.2, 0.15, 0.11], rf: 0.03, front: [0, 1, 0], seg: 14, rings: 8, layer: 'glow', col: (_u, v) => mixC([0.5, 1, 0.92], [0.06, 0.3, 0.36], smooth(0.05, 0.75, v)) });
    c.loft([[0, -0.15, 0.08], [0, -0.13, 0.35], [0, -0.12, 0.58], [0, -0.14, 0.72]], { rx: [0.12, 0.1, 0.07, 0.02], rf: 0.03, front: [0, 1, 0], seg: 12, rings: 8, bone: j.jaw, col: hex('#b05068'), cell: 3 });
    c.both((k) => {
      void k;
      for (let i = 0; i < 13; i++) { const t = i / 12, z = 0.2 + t * 0.7, big = i % 4 === 3 || i === 11, x = samp([0.31, 0.24, 0.2, 0.195, 0.12], t) * 0.96, l = (big ? 0.19 : 0.1) * (1 - 0.15 * t); c.horn([[x, -0.035, z], [x + 0.025, -0.035 - l * 0.55, z + 0.015], [x + 0.005, -0.035 - l, z - 0.02]], big ? 0.027 : 0.018, { rings: 4, seg: 6, col: hex('#fff8e0', 1.35), noAO: true, layer: 'soft', cell: 2 }); }
      for (let i = 0; i < 11; i++) { const t = i / 10, z = 0.2 + t * 0.62, big = i % 4 === 1 || i === 9, x = samp([0.25, 0.2, 0.175, 0.15, 0.1], t) * 0.95, l = big ? 0.17 : 0.09; c.horn([[x, -0.14, z], [x + 0.03, -0.14 + l * 0.55, z + 0.02], [x + 0.02, -0.14 + l, z - 0.01]], big ? 0.025 : 0.017, { rings: 4, seg: 6, col: hex('#fff8e0', 1.35), noAO: true, bone: j.jaw, layer: 'soft', cell: 2 }); }
      // two pairs of eyes under shelving brows
      for (const [e, n, q] of [[[0.322, 0.178, 0.265], [1, 0.3, 0.7], 0.072], [[0.268, 0.075, 0.44], [1, 0.2, 0.6], 0.046]] as [V, V, number][]) c.onto(e, n, () => {
        c.loft([[0, 0, -0.03], [0, 0, 0.012]], { rx: [q * 1.5, q * 1.32], rf: [q * 1.15, q * 0.98], front: [0, 1, 0], seg: 16, rings: 2, cap: 'flat', col: hex('#16323c') });
        c.loft([[0, 0, 0.0], [0, 0, q * 0.3], [0, 0, q * 0.55]], { rx: [q * 1.2, q * 1.0, q * 0.4], rf: [q * 0.85, q * 0.7, q * 0.28], front: [0, 1, 0], seg: 16, rings: 5, cap: 'flat', layer: 'glow', col: (_u, v) => mixC([0.05, 0.5, 0.55], [0.85, 1, 0.75], smooth(0.1, 0.9, v)) });
        c.loft([[0, q * 0.62, q * 0.38], [0, 0, q * 0.62], [0, -q * 0.62, q * 0.38]], { rx: [0.002, q * 0.17, 0.002], rf: [0.004, q * 0.12, 0.004], front: [0, 0, 1], seg: 8, rings: 6, col: hex('#0a1418'), noAO: true });
      });
      c.shell((u, v) => { const z = 0.5 - v * 0.62; return [0.2 + 0.12 * v + u * 0.09 + 0.03 * (1 - u * u), 0.18 + 0.15 * Math.sin(v * 2.0) - Math.max(0, u) * 0.05, z]; }, { nu: 4, nv: 7, th: 0.05, trim: 0.02, trimH: 0.01, cell: 1, col: SHELL, trimCol: RIDGE, out: [0.4, 1, 0] });
      // crest: swept horns, the lower ones shorter
      [[0.1, 0.27, -0.12, 0.85, 0.62, 0.075], [0.22, 0.22, -0.12, 0.74, 0.42, 0.068], [0.3, 0.12, -0.1, 0.56, 0.18, 0.058], [0.32, 0.0, -0.08, 0.42, -0.04, 0.048]].forEach(([x, y, z, l, h, r]) =>
        c.horn([[x, y, z + 0.08], [x * 1.35, y + h * 0.42, z - l * 0.38], [x * 1.7, y + h * 0.85, z - l * 0.75], [x * 1.6, y + h * 1.2, z - l]], r, { ridges: 7, depth: 0.12, rings: 16, seg: 10, taper: 0.62, layer: 'soft', cell: 2, col: (_u, v) => mixC(mixC(hex('#5a6a60'), HORN, smooth(0, 0.4, v)), hex('#3fb8b0'), smooth(0.7, 1, v) * 0.7) }));
      for (let i = 0; i < 4; i++) c.horn([[0.34 - i * 0.02, -0.02, 0.05 + i * 0.12], [0.41 - i * 0.03, -0.05, 0.0 + i * 0.12], [0.45 - i * 0.04, -0.04, -0.09 + i * 0.12]], 0.035, { rings: 5, seg: 7, layer: 'soft', cell: 2, col: HORN });
      c.onto([0.09, 0.115, 0.89], [0.4, 1, 0.5], () => c.loft([[0, 0, -0.01], [0, 0, 0.012]], { rx: 0.026, rf: 0.016, rings: 1, seg: 9, front: [0, 1, 0], col: hex('#0c2028') }));
    });
    c.horn([[0, 0.28, 0.14], [0, 0.42, -0.02], [0, 0.66, -0.32], [0, 0.72, -0.62]], 0.085, { ridges: 8, depth: 0.14, rings: 18, seg: 10, taper: 0.6, layer: 'soft', cell: 2, col: (_u, v) => mixC(hex('#5a6a60'), HORN, smooth(0, 0.4, v)) });
    // barnacles
    for (let i = 0; i < 26; i++) {
      const a = (noise(i * 1.7, 3, 1)) * 1.5, z = 0.3 - (i / 26) * 0.5 + 0.06 * noise(i, 9, 2), q = 0.022 + 0.024 * Math.abs(noise(i * 2.3, 1, 1)), R = samp(rx, (z + 0.22) / 1.18) + 0.015, U = samp(up, (z + 0.22) / 1.18) + 0.015, p: V = [Math.sin(a) * R, 0.07 + Math.cos(a) * U, z];
      c.onto(p, [Math.sin(a), Math.cos(a), 0], () => { c.loft([[0, 0, -0.02], [0, 0, q * 0.9], [0, 0, q * 0.5]], { rx: [q * 1.5, q * 0.8, q * 0.5], rings: 4, seg: 8, cap: 'flat', straight: true, front: [0, 1, 0], layer: 'soft', cell: 2, col: (_u, v) => mixC(hex('#e8e0cc'), hex('#4a4a50'), smooth(0.6, 0.9, v)) }); });
    }
    // old mooring rope wound through the crest
    const wind: V[] = []; for (let i = 0; i <= 44; i++) { const t = i / 44, a = t * Math.PI * 2 * 2.6 + 0.6; wind.push([Math.sin(a) * (0.36 - 0.02 * t), 0.13 + Math.cos(a) * (0.29 + 0.02 * Math.sin(t * 21)), -0.1 - t * 0.2 + 0.03 * Math.sin(a * 2)]); }
    c.loft(wind, { rx: 0.028, seg: 6, rings: 60, layer: 'soft', cell: 1, rep: [1, 40], col: ROPE, disp: (u, v) => 0.006 * Math.sin(v * 320 + u * 6.28) });
    BELLS.forEach((b, i) => {
      const S = j.bell[i], bind: Bind = (p) => S.bind(0, (REST + b[1] * HS - p[1]) / (0.52 * HS)), y0 = b[1];
      c.loft([b, add(b, [0, -0.36, 0])], { rx: 0.018, seg: 6, rings: 12, layer: 'soft', cell: 1, rep: [1, 8], col: ROPE, bone: bind });
      const Y = y0 - 0.34, last = S.joints[3], sc = i ? 0.8 : 1, cut = i ? 0.55 : 0.25;
      c.shell((u, v) => { const a = u * Math.PI, vv = v * (1 - cut * smooth(0.2, 1, Math.sin(a * 1.5 + 0.6)) * 0.7), r = samp([0.03, 0.095, 0.115, 0.17], vv) * sc; return [b[0] + Math.sin(a) * r, Y - vv * 0.25 * sc, b[2] + Math.cos(a) * r]; }, { nu: 16, nv: 6, th: 0.02, trim: 0.02, trimH: 0.008, sides: { s: false, t: false }, bevel: 0.006, cell: 2, bone: last, col: BRASS, trimCol: hex('#f4d49a'), backCol: hex('#4a3a30') });
      c.loft([[b[0], Y - 0.08 * sc, b[2]], [b[0], Y - 0.27 * sc, b[2]]], { rx: [0.012, 0.035], rings: 3, seg: 8, cell: 2, bone: last, col: hex('#6a5a50') });
    });
  });
  c.frame(O, [HS, 0, 0], [0, HS, 0], [0, 0, HS], () => c.both((k) => { const S = j.barb[k], z0: V = [0.12, -0.16, 0.6], bind: Bind = (p) => S.bind(0, (REST - 0.16 * HS - p[1]) / (0.65 * HS));
    c.loft([z0, add(z0, [0.075, -0.32, -0.12]), add(z0, [0.15, -0.65, -0.25])], { rx: [0.03, 0.02, 0.008], seg: 7, rings: 14, bone: bind, col: BACK }); c.loft([add(z0, [0.14, -0.6, -0.23]), add(z0, [0.155, -0.69, -0.265])], { rx: [0.018, 0.034], rings: 3, seg: 9, bone: S.joints[5], layer: 'glow', col: AQ }); }));
}

const LOOK: Look = {
  glow: '#c8fff4', fin: { alpha: 0.9, emissive: '#04262e', rough: 0.2 },
  surf: (s) => ({
    body: {
      rough: 0.25, metal: 0, rim: 0.8, map: atlas(s, 'levA', 1024, [seq(scales(12, 128, 240), mottle(24, '20,40,50', '255,255,240', 0.2)), seq(cells(4, 5, ['#d8d8d0', '#c8ccc4', '#e4e0d4', '#d0d0cc'], '#7a8480', 0.008, 0.35), strokes(70, '30,50,56', '255,255,245', 0.4, [0.03, 0.2], 0.004, [1.2, 1.9]), mottle(30, '30,50,50', '255,255,240', 0.25)), metal('#c4c4bc'), seq(fill('#d8d0d0'), mottle(40, '80,40,50', '255,240,240', 0.25))]),
      heat: atlas(s, 'levH', 512, [black, black, black, black]),
      bump: atlasBump(s, 'levB', 1024, [scales(12, 60, 200), seq(cells(4, 5, ['#909090', '#888888', '#989898'], '#404040', 0.012, 0.3), strokes(80, '40,40,40', '200,200,200', 0.3, [0.05, 0.3], 0.006, [1.3, 1.8])), metalH, flat], 0.7),
    },
    soft: { rough: 0.88, metal: 0, rim: 0.4, map: atlas(s, 'levS', 512, [leather, seq(fill('#b8b0a4'), strokes(120, '60,40,20', '255,240,210', 0.5, [0.2, 0.5], 0.02, [0.5, 0.8])), seq(fill('#cfcac0'), strokes(120, '70,60,50', '255,250,235', 0.3, [0.2, 0.7], 0.008, [1.4, 1.75]), mottle(20, '60,70,60', '255,250,230', 0.25)), leather]) },
  }),
};

const UP = Vector3.Up(), FWD = Vector3.Forward(), vec = () => new Vector3();
export class Leviathan extends MonsterView {
  height = 3.6; private j: J; private poser = new Poser<C>(CHANS, ANG, STANCE, CLIPS);
  private wp: Vector3[] = Array.from({ length: N }, vec); private lp: Vector3[] = Array.from({ length: N }, vec); private up = vec(); private d = vec(); private a = vec(); private b = vec(); private c = vec(); private q = new Quaternion();
  private jaw = new Spring(260, 20); private flare = new Spring(120, 11); private jolt = new Spring(130, 12); private land = new Spring(160, 14); private phase = 0; private grow = 1;
  private hands = [0, 1].map(() => ({ w: vec(), from: vec(), t: 1, d: 0.3 })); private seg = [0, 1].map(() => ({ base: vec(), tip: vec(), color: '#6fe9f5' }));
  constructor(stage: Stage) { const r = new Rig(), j = joints(r); super(stage, 'leviathan', r, LOOK); this.j = j; this.sheets.push(...j.bell, ...j.barb); this.assemble((c) => sculpt(c, j)); }
  protected override struck() { this.jolt.v += 2.2; }
  protected pose(e: Entity, dt: number, time: number) {
    const { rig: r, j, poser: P, lp, wp } = this, name = P.update(e, dt, this.jumped), g = (c: C) => P.get(c), sp = Math.hypot(this.vx, this.vz), shk = g('shake'), tr = (k: number) => shk * 0.02 * noise(time * 31, k * 7, 1);
    this.heat = g('heat') * (0.92 + 0.08 * Math.sin(time * 3)); this.jolt.step(0, dt); this.land.step(0, dt); this.phase += dt * (1.2 + sp * 1.5);
    const turn = g('turn'), st = Math.sin(turn), ct = Math.cos(turn), calm = name === 'idle' || name === 'move' ? 1 : 0.35, walk = clamp(sp / 2.6), Y = (x: number, z: number, o: Vector3, y: number) => o.set(x * ct + z * st, y, -x * st + z * ct);
    // head and chest
    const sway = Math.sin(time * 0.9) * 0.16 * calm, H = Y(g('hx') + sway + Math.sin(this.phase * 1.6) * 0.2 * walk + tr(1), g('hz') - this.jolt.x * 0.9, lp[0], g('hy') + Math.sin(time * 1.7) * 0.05 * calm - walk * 0.25 + tr(2) + this.jolt.x * 0.3);
    const C5 = Y(g('cx') + Math.sin(this.phase * 1.6 - 1) * 0.08 * walk, g('cz') - this.jolt.x * 0.3, lp[CH], g('cy') + Math.sin(time * 1.7 - 0.6) * 0.02 + this.land.x * 0.5);
    const hy = g('hw') + sway * 0.5 + (turn - wrap(turn)) * 0, hp = g('hp') - this.jolt.x * 0.5;
    Quaternion.RotationYawPitchRollToRef(turn + hy, hp, g('hr'), r.q[j.head]); this.a.set(0, 0, -1).rotateByQuaternionToRef(r.q[j.head], this.a); // back of the skull
    const cv = Math.min(1.1, Vector3.Distance(H, C5) * 0.45);
    for (let i = 1; i < CH; i++) { // neck: cubic from skull to chest
      const t = i / CH, u = 1 - t, b0 = u * u * u, b1 = 3 * u * u * t, b2 = 3 * u * t * t, b3 = t * t * t, fx = st, fz = ct;
      lp[i].set(b0 * H.x + b1 * (H.x + this.a.x * cv) + b2 * (C5.x + fx * cv * 0.5) + b3 * C5.x, b0 * H.y + b1 * (H.y + this.a.y * cv) + b2 * (C5.y + cv * 0.85) + b3 * C5.y, b0 * H.z + b1 * (H.z + this.a.z * cv) + b2 * (C5.z + fz * cv * 0.5) + b3 * C5.z);
    }
    // body: heading integrated along the coil, travelling wave on top, lagged in world space so it follows the leader
    const k1 = g('k1') * (1 - walk * 0.75), k2 = g('k2') * (1 - walk * 0.8), n1 = 7, n2 = N - CH - 1 - n1, und = g('und'), ty = g('ty'), rise = C5.y - radius(CH) * 0.9; let head = turn + Math.PI;
    let x = C5.x, z = C5.z;
    for (let i = CH + 1; i < N; i++) {
      const k = i - CH, t = k / (N - 1 - CH); head += k <= n1 ? k1 / n1 : k2 / n2; const wob = und * (0.16 + 0.5 * walk) * Math.sin(this.phase * 2 - k * 0.55) * (0.3 + 0.7 * t);
      const drop = Math.max(0, rise) * Math.exp(-((k / 3.2) ** 2)), slope = Math.max(0, rise) * (Math.exp(-(((k - 1) / 3.2) ** 2)) - Math.exp(-((k / 3.2) ** 2))), L = Math.sqrt(Math.max(0.03, SEG * SEG - slope * slope));
      x += Math.sin(head + wob) * L; z += Math.cos(head + wob) * L; this.a.set(x, radius(i) * 0.88 + drop + ty * t * t * (1 + 0.15 * Math.sin(time * 5)) + 0.12 * t * t * (1 + Math.sin(time * 1.3)), z); this.world(this.a, this.a);
      if (this.jumped) wp[i].copyFrom(this.a); else Vector3.LerpToRef(wp[i], this.a, 1 - Math.exp(-mix(34, e.action.variant === 'tail' ? 24 : e.action.name === 'attack' ? 20 : 9, t) * dt), wp[i]);
    }
    this.world(C5, wp[CH]);
    for (let i = CH + 1; i < N; i++) { const p = wp[i], o = wp[i - 1]; p.subtractToRef(o, this.a); const l = this.a.length() || 1; p.copyFrom(this.a.scaleInPlace(SEG / l)).addInPlace(o); p.y = Math.max(p.y, radius(i) * 0.8); this.local(p, lp[i]); }
    // orientation, up vector carried from tail to head
    this.up.copyFrom(UP);
    for (let i = N - 1; i >= 0; i--) {
      if (i === 0) this.d.set(0, 0, 1).rotateByQuaternionToRef(r.q[j.head], this.d); else lp[i - 1].subtractToRef(lp[Math.min(N - 1, i + 1)], this.d);
      this.d.normalize(); const k = Vector3.Dot(this.up, this.d); this.up.subtractInPlace(this.b.copyFrom(this.d).scaleInPlace(k)).normalize(); r.p[j.s[i]].copyFrom(lp[i]); aim(FWD, UP, this.d, this.up, r.q[j.s[i]]);
      if (i === 1) r.q[j.s[0]].copyFrom(r.q[j.s[1]]);
    }
    Quaternion.SlerpToRef(r.q[j.s[1]], r.q[j.head], 0.7, r.q[j.s[0]]); r.p[j.head].copyFrom(H);
    const open = this.jaw.step(g('jaw') + 0.05 * Math.sin(time * 1.7), dt); r.lq[j.jaw].set(Math.sin(open * 0.42), 0, 0, Math.cos(open * 0.42)); r.fk(j.jaw);
    const fl = this.flare.step(g('flare') + 0.08 * Math.sin(time * 2.1), dt);
    for (let k = 0; k < 2; k++) {
      const s = k ? 1 : -1, w = (1 - fl) * 0.75 - 0.45; Quaternion.RotationYawPitchRollToRef(s * w, 0, s * w * 0.15, r.lq[j.gill[k]]); r.fk(j.gill[k]); r.s[j.gill[k]] = 0.8 + 0.25 * fl;
      Quaternion.RotationYawPitchRollToRef(0, 0, s * 0.25 * Math.sin(time * 1.8 + k + walk * this.phase * 3), r.lq[j.fin[k]]); r.fk(j.fin[k]);
      this.arm(k, s, dt, g, st, ct, sp);
    }
  }
  /** Heavy forelimbs: the palms stay planted in the world until the body outruns them. */
  private arm(k: number, s: number, dt: number, g: (c: C) => number, st: number, ct: number, sp: number) {
    const { rig: r, j } = this, h = this.hands[k], lift = g('lift'), ax = g('ax') * s, az = g('az') + (k ? 0 : 0.22);
    this.world(this.a.set(ax * ct + az * st, 0, -ax * st + az * ct), this.a); if (this.jumped) { h.w.copyFrom(this.a); h.t = 1; }
    if (h.t < 1) {
      h.t = Math.min(1, h.t + dt / h.d); const q = h.t * h.t * (3 - 2 * h.t), lead = (1 - h.t) * h.d + 0.16; this.b.set(this.a.x + this.vx * lead, 0, this.a.z + this.vz * lead); Vector3.LerpToRef(h.from, this.b, q, h.w); h.w.y = Math.sin(Math.PI * h.t) * 0.34;
      if (h.t >= 1) { h.w.y = 0; this.land.v -= 0.6 + Math.min(1, sp * 0.3); }
    } else { const o = this.hands[1 - k], err = Vector3.Distance(h.w, this.a); if (err > 0.2 && (o.t >= 1 || err > 1) && !(o.t >= 1 && Vector3.Distance(o.w, this.a) < 0)) { h.t = 0; h.d = clamp(0.42 - sp * 0.05, 0.16, 0.42); h.from.copyFrom(h.w); } }
    this.local(h.w, this.b); this.b.y += 0.16; this.c.set(ax * ct + az * st, g('ay') + 0.16, -ax * st + az * ct); Vector3.LerpToRef(this.b, this.c, lift, this.b);
    r.place(j.sh[k]); this.c.set(s * 0.9, 0.5, -0.8).rotateByQuaternionToRef(r.q[j.s[CH]], this.c); REL.copyFrom(r.rest[j.el[k]]).subtractInPlace(r.rest[j.sh[k]]); ik2(r, j.sh[k], j.el[k], j.wr[k], this.b, this.c, REL.set(s * 0.8, 0, -0.6));
    const yaw = Math.atan2(st, ct) + s * 0.25; Quaternion.RotationYawPitchRollToRef(yaw, lift * 0.9 - (h.t < 1 ? 0.5 * Math.sin(Math.PI * h.t) * -1 : 0), 0, r.q[j.wr[k]]);
  }
  blades() {
    const r = this.rig, S = this.seg; r.point(this.j.jaw, this.a.set(0, REST - 0.1, 0.35), this.b); this.world(this.b, S[0].base); r.point(this.j.head, this.a.set(0, REST, 0.95), this.b); this.world(this.b, S[0].tip);
    this.world(r.p[this.j.s[N - 5]], S[1].base); r.point(this.j.s[N - 1], this.a.set(0, REST, at(N - 1)[2] - 0.6), this.b); this.world(this.b, S[1].tip); return S;
  }
}
const REL = vec();
