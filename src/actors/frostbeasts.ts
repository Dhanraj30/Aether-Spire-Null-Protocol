import type { Stage } from '../render/stage';
import { hinge } from './monsters-parts';
import { black, cracks, fill, flat, mottle, seq, strokes } from './monsters-paint';
import { Look, Rig, Sheet } from './monsters-rig';
import { add, atlas, atlasBump, Bind, clamp, Clay, Col, hex, mix, mixC, mixV, noise, norm, samp, sampV, smooth, sub, V } from './sculpt';
import { Clips, Cragstag, Four, SJ } from './wildbeasts';

/**
 * Beasts of the Locked Shore: the rime wolf, lean and hungry, and the hoar bear that slept until the sea closed over its
 * den. One way of sculpting for both; the numbers in `Build` are what makes one a wolf and the other a bear.
 */
interface Build {
  body: V; chest: V; rump: V; n0: V; n1: V; head: V; jaw: V; ear: V; tail: V[]; leg: V[][];
  tr: { z: number[]; y: number[]; x: number[]; u: number[]; d: number[] }; neck: { p: V[]; x: number[]; f: number[]; b: number[] };
  /** Head sections, from the head joint. */ skull: { p: V[]; x: number[]; u: number[]; d: number[] }; low: { p: V[]; x: number[] };
  eye: { a: number; v: number; s: number }; earR: number; earL: number; round: boolean; /** Head scale. */ hs: number; limb: number; paw: number; tailR: number;
  back: Col; side: Col; belly: Col; dark: Col; fur: number; furR: number; ice: [number, number, number, number, number][];
}
const ICE0 = hex('#2c6f96'), ICE1 = hex('#8fd6f2'), ICE2 = hex('#f0fcff', 1.15), FROST: Col = [1.12, 1.16, 1.22];
const flip = (p: V, s: number): V => [p[0] * s, p[1], p[2]];
const joints = (B: Build) => (r: Rig): SJ => {
  const body = r.j('body', -1, B.body), chest = r.j('chest', body, B.chest), rump = r.j('rump', body, B.rump), n0 = r.j('neck', chest, B.n0), n1 = r.j('neck', n0, B.n1), head = r.j('head', n1, B.head), jaw = r.j('jaw', head, add(B.head, B.jaw, B.hs));
  const ear = [-1, 1].map((k) => r.j('ear', head, add(B.head, flip(B.ear, k), B.hs))), t0 = r.j('tail', rump, B.tail[0]), t1 = r.j('tail', t0, B.tail[1]);
  const leg = [0, 1, 2, 3].map((i) => { let p = i < 2 ? chest : rump; return B.leg[0].map((_v, k) => (p = r.j('leg', p, flip(B.leg[i >> 1][k], i & 1 ? 1 : -1)))); });
  const ruff = new Sheet(r, 1, 4, n0, (_i, k) => add(add(B.neck.p[1], [0, -samp(B.neck.f, 0.34), 0.04]), [0, -0.07 * k, 0.01]), [{ a: body, b: n0, r: samp(B.neck.f, 0) }], 'ruff'); ruff.stiff = 24; ruff.gravity = 6; ruff.drag = 5;
  return { body, chest, rump, n0, n1, head, jaw, ear, t0, t1, leg, ruff, moss: [] as Sheet[] };
};
const sculpt = (B: Build, lod: number) => (c: Clay, j: SJ) => {
  c.lod = lod; const up: V = [0, 1, 0], T = B.tr, H = B.head, R = B.limb;
  const coat = (a: number, v: number): Col => { const h = Math.cos(a), n = noise(a * 2, v * 7, 3) * 0.25; return mixC(mixC(B.belly, B.side, smooth(-0.75, -0.1, h + n)), B.back, smooth(0.15, 0.85, h + n)); };
  const tip = (base: Col) => (v: number, k: number): Col => mixC(mixC(base, B.dark, 0.10 * (1 - v)), FROST, smooth(0.2, 1, v) * (0.10 + 0.34 * k));
  const trunk: Bind = (p) => { const f = smooth(0, B.chest[2] + 0.25, p[2]), h = smooth(-0.1, B.rump[2] - 0.15, p[2]); return [j.body, 1 - f - h, j.chest, f, j.rump, h]; };
  const hide = (t: number, a: number, k = 1): V => { const s = Math.sin(a), q = Math.cos(a); return [s * samp(T.x, t) * k, samp(T.y, t) + q * samp(q > 0 ? T.u : T.d, t) * k, samp(T.z, t)]; };
  c.set({ layer: 'body', cell: 0, bone: trunk });
  c.loft(T.z.map((z, i): V => [0, T.y[i], z]), { rx: T.x, rf: T.u, rb: T.d, seg: 22, rings: 18, front: up, rep: [3, 3], col: (u, v) => coat(u * 6.283, v) });
  c.pelt((u, v) => hide(0.06 + v * 0.86, u * 2.5, 0.99), { nu: 26, nv: 19, l: B.fur * 1.25, r: B.furR * 0.62, seg: 4, lift: 0.14, curl: 0.25, noAO: true, seed: 4, comb: (u) => [Math.sin(u * 2.5) * 0.15, -0.35 - 0.5 * Math.abs(u), -1], out: (u) => [Math.sin(u * 2.5), Math.cos(u * 2.5), 0], col: (v, k) => tip(mixC(B.side, B.back, k))(v, k) });
  for (let i = 0; i < 12; i++) { const t = 0.3 + i * 0.045; c.tuft(hide(t, Math.PI + (i % 3 - 1) * 0.4), [0, -1, 0], [0, -0.5, -1], B.fur * 1.25, B.furR, { seg: 4, lift: 0.3, noAO: true, col: (_u, v) => mixC(B.belly, FROST, v * 0.7) }); }
  // neck and the great ruff
  const N = B.neck, nb = (v: number): number[] => { const a = smooth(0.02, 0.3, v), b = smooth(0.36, 0.7, v), d = smooth(0.82, 1, v); return [j.chest, 1 - a, j.n0, a * (1 - b), j.n1, b * (1 - d), j.head, d]; };
  c.loft(N.p, { rx: N.x, rf: N.f, rb: N.b, seg: 18, rings: 12, front: [0, -1, 0.4], rep: [2, 2], bone: (_p, _u, v) => nb(v), col: (u, v) => coat(Math.PI + u * 6.283, v) });
  const neckAt = (a: number, v: number): V => { const m = sampV(N.p, v), d = norm(sub(sampV(N.p, Math.min(1, v + 0.05)), sampV(N.p, Math.max(0, v - 0.05)))), s = Math.sin(a), q = Math.cos(a), h = q * samp(q > 0 ? N.b : N.f, v); return [m[0] + s * samp(N.x, v), m[1] + d[2] * h, m[2] - d[1] * h]; };
  for (let row = 0; row < 6; row++) { const v = 0.88 - row * 0.145, n = 27; for (let i = 0; i < n; i++) { const a = ((i + (row & 1) * 0.5) / n) * 6.283, p = neckAt(a, v), under = smooth(0.3, -0.8, Math.cos(a)), out: V = [Math.sin(a), Math.cos(a), 0.1], k = (i * 0.618 + row * 0.37) % 1; c.tuft(p, out, [Math.sin(a) * 0.25, -0.1 - 1.0 * under, -1 + 0.75 * under], B.fur * (1.45 + 0.5 * k + 0.3 * under), B.furR * 0.85, { seg: 4, lift: 0.24, curl: 0.3, noAO: true, col: (_u, t) => tip(mixC(mixC(B.back, B.side, smooth(0.9, 0, Math.cos(a))), B.belly, under * 0.8))(t, k), bone: (x) => { const s = under * smooth(p[1], p[1] - B.fur * 1.6, x[1]) * 0.8, q = j.ruff.bind(0.5, clamp(s)); return s > 0.01 ? [j.n0, 1 - s, q[0], q[1] * s, q[2], q[3] * s] : nb(v); } }); } }
  // head
  const S = B.skull, K = (a: number, v: number, out = 0): V => { const p = sampV(S.p, v), s = Math.sin(a), q = Math.cos(a); return [s * (samp(S.x, v) + out), p[1] + q * (samp(q > 0 ? S.u : S.d, v) + out), p[2]]; }, L = S.p[S.p.length - 1][2], face = (a: number, v: number): Col => mixC(mixC(B.belly, mixC(B.side, B.back, smooth(0.1, 0.9, Math.cos(a))), smooth(-0.35, 0.35, Math.cos(a))), B.dark, 0.55 * smooth(0.5, 0.95, v) * smooth(0.2, 0.9, Math.cos(a)));
  c.frame(H, [B.hs, 0, 0], [0, B.hs, 0], [0, 0, B.hs], () => {
    c.set({ bone: j.head }); const was = c.lod; c.lod = 1; const E = B.eye;
    c.loft(S.p, { rx: S.x, rf: S.u, rb: S.d, front: up, pow: [2, 2.1, 2.2, 2.4, 2.5, 2.3, 2], seg: 22, rings: 18, rep: [2, 2], col: (u, v) => face(u * 6.283, v), disp: (u, v) => { const a = Math.abs(u > 0.5 ? u - 1 : u) * 6.283; return samp(S.x, 0.4) * (0.13 * Math.exp(-(((a - 0.7) / 0.3) ** 2) - ((v - E.v + 0.05) / 0.06) ** 2) - 0.16 * Math.exp(-(((a - E.a) / 0.3) ** 2) - ((v - E.v) / 0.06) ** 2) + 0.1 * Math.exp(-(((a - 1.7) / 0.4) ** 2) - ((v - 0.34) / 0.12) ** 2)); } });
    const n: V = S.p[S.p.length - 1], w = S.x[S.x.length - 1]; c.loft([add(n, [0, 0.01, -w * 0.5]), add(n, [0, 0.012, w * 0.3]), add(n, [0, -0.01, w * 0.75])], { rx: [w * 0.75, w * 0.85, w * 0.45], rf: [w * 0.5, w * 0.55, w * 0.3], front: up, seg: 12, rings: 5, cell: 2, noAO: true, col: hex('#2a2a36') });
    const P = B.low.p, J0 = P[0]; c.loft(P, { rx: B.low.x, rf: B.low.x.map((x) => x * 0.25), rb: B.low.x.map((x) => x * 0.6), front: up, pow: 2.4, seg: 14, rings: 9, bone: j.jaw, rep: [2, 2], col: (u) => mixC(B.belly, hex('#5d3a48'), smooth(0.2, 0.06, Math.min(u, 1 - u))) });
    c.loft(P.map((p): V => [0, p[1] + samp(B.low.x, 0.4) * 0.22, mix(J0[2], p[2], 0.94)]), { rx: B.low.x.map((x) => x * 0.55), rf: 0.012, front: up, seg: 8, rings: 6, bone: j.jaw, layer: 'glow', col: (_u, v) => mixC([0.25, 0.75, 1], [0.25, 0.35, 0.6], v) });
    c.both((k) => {
      const ep = K(E.a, E.v, E.s * 0.12); c.onto(ep, norm([Math.sin(E.a) * 1.15, Math.cos(E.a) * 0.55, 0.62]), () => { const o = { rings: 2, front: up, cap: 'flat' as const, noAO: true, seg: 12 }; c.loft([[0, 0, -0.01], [0, 0, 0.006]], { ...o, rx: E.s * 1.45, rf: E.s * 0.95, pow: 1.5, col: hex('#20202c') }); c.loft([[0, 0, 0], [0, 0, 0.012]], { ...o, rx: [E.s, E.s * 0.7], rf: [E.s * 0.56, E.s * 0.4], pow: 1.5, layer: 'glow', col: [0.45, 0.95, 1.25] }); c.loft([[0, 0, 0.006], [0, 0, 0.0145]], { ...o, rx: E.s * 0.2, rf: E.s * 0.42, layer: 'glow', col: [0.02, 0.06, 0.12] }); c.loft([[-E.s * 1.5, -E.s * 0.5, 0], [0, E.s * 0.72, 0.016], [E.s * 1.5, E.s * 0.62, 0]], { rx: [0.003, E.s * 0.3, 0.003], seg: 6, rings: 6, noAO: true, col: B.dark }); });
      // teeth: upper from the lip, lower on the jaw
      for (const [v, l] of [[0.97, 0.7], [0.9, 1.7], [0.8, 0.8], [0.72, 0.7], [0.64, 0.6]] as const) { const p = K(1.95, v, -0.008), q = E.s * l * 1.1; c.horn([p, add(p, [0, -q * 0.6, 0.004]), add(p, [-0.004, -q, -q * 0.15])], E.s * 0.26, { seg: 6, rings: 4, cell: 3, noAO: true, col: hex('#f4f2e6') }); }
      for (const [t, l] of [[0.97, 0.6], [0.88, 1.35], [0.74, 0.6], [0.6, 0.55]] as const) { const p = add(sampV(P, t), [samp(B.low.x, t) * 0.8, 0.005, 0]), q = E.s * l; c.horn([p, add(p, [0, q * 0.6, 0]), add(p, [-0.003, q, -q * 0.12])], E.s * 0.24, { seg: 6, rings: 4, cell: 3, noAO: true, bone: j.jaw, col: hex('#f4f2e6') }); }
      const e = B.ear, r = B.earR, eL = B.earL; c.shell((u, v) => { const ww = B.round ? r * Math.sqrt(Math.max(0, 1 - (v * 0.96) ** 2)) + 0.01 : r * (1 - v ** 1.5) + 0.004; return [e[0] + u * ww * 0.85 + v * eL * 0.22, e[1] - eL * 0.12 + v * eL, e[2] - 0.1 * v * eL - (1 - u * u) * r * 0.5 * (1 - v * 0.5)]; }, { nu: 6, nv: 7, th: 0.02, trim: 0, bevel: 0.006, col: mixC(B.belly, hex('#8c7f95'), 0.5), edgeCol: FROST, backCol: B.back, out: [0, 0, 1], bone: j.ear[k] });
      for (let i = 0; i < 4; i++) c.tuft(add(e, [(i - 1.5) * r * 0.4, 0, -r * 0.2]), [0, 0, 1], [0.1, 1, 0.15], eL * 0.62, r * 0.25, { seg: 4, lift: 0.15, noAO: true, bone: j.ear[k], col: B.belly });
      for (let i = 0; i < 28; i++) { const a = 0.95 + (i % 7) * 0.27, v = 0.32 - 0.055 * Math.floor(i / 7); c.tuft(K(a, v), [Math.sin(a), Math.cos(a), -0.1], [0.3, -0.35 - 0.1 * (i % 3), -1], B.fur * (0.75 + 0.2 * (i % 3)), B.furR * 0.55, { seg: 4, lift: 0.22, curl: 0.3, noAO: true, col: (_u, t) => tip(mixC(B.side, B.belly, 0.5))(t, (i * 0.37) % 1) }); }
      for (let i = 0; i < 5; i++) c.tuft(K(0.5 + i * 0.12, 0.3 - i * 0.02), [0.2, 1, 0], [0.15, 0.2, -1], B.fur * 0.7, B.furR * 0.7, { seg: 4, lift: 0.15, noAO: true, col: (_u, t) => tip(B.back)(t, 0.5) });
    });
    for (let i = 0; i < 5; i++) { const x = (i - 2) * B.low.x[1] * 0.4; c.tuft([x, P[1][1] - B.low.x[1] * 0.5, P[1][2]], [0, -1, 0.1], [x * 2, -1, -0.5], B.fur * 0.8, B.furR * 0.7, { seg: 4, lift: 0.1, noAO: true, bone: j.jaw, col: (_u, t) => mixC(B.belly, FROST, t) }); } void L;
    c.lod = was;
  });
  // legs
  c.both((k, s) => { for (const h of [0, 2]) {
    const Q = j.leg[h + k], [A, E, N2, F, O] = B.leg[h >> 1], fr = h === 0, W = R * 0.5;
    const chain: Bind = (p) => { const b = smooth(E[1] + R, E[1] - R * 0.8, p[1]), n = smooth(N2[1] + W, N2[1] - W, p[1]), f = smooth(F[1] + 0.05, F[1] - 0.03, p[1]); return [Q[0], 1 - b, Q[1], b * (1 - n), Q[2], n * (1 - f), Q[3], f]; };
    const path: V[] = [add(A, [-R * 0.35, R * 0.3, 0]), mixV(A, E, 0.5), E, mixV(E, N2, 0.5), N2, mixV(N2, F, 0.55), F, add(F, [0, -F[1] * 0.4, 0.03])], k2 = fr ? [1.15, 1.35, 1.02, 0.78, 0.66, 0.5, 0.56, 0.5] : [1.2, 1.75, 1.35, 0.85, 0.6, 0.46, 0.55, 0.5];
    c.loft(path, { rx: k2.map((x) => x * R), rf: k2.map((x, i) => x * R * (i < 3 ? 1.35 : 1.05)), rb: k2.map((x, i) => x * R * (i < 3 ? 1.45 : 1.1)), seg: 14, rings: 17, rep: [2, 3], bone: chain, col: (_u, v) => mixC(B.side, mixC(B.belly, B.dark, B.round ? 0.25 : 0.05), smooth(0.35, 0.8, v)) });
    for (let i = 0; i < (fr ? 34 : 46); i++) { const t = (i + 0.5) / (fr ? 34 : 46), a = i * 2.4, m = sampV(path, t * 0.66), q = samp(k2, t * 0.66) * R * 1.12; c.tuft(add(m, [Math.sin(a) * q, 0, Math.cos(a) * q]), [Math.sin(a), 0, Math.cos(a)], [Math.sin(a) * 0.1, -1, -0.45], B.fur * (1.1 - 0.35 * t), B.furR * 0.7, { seg: 4, lift: 0.08, curl: 0.3, noAO: true, bone: chain, col: (_u, v) => tip(B.side)(v, (i * 0.37) % 1) }); }
    // paw with four toes and claws of ice
    const p = B.paw; c.loft([add(F, [0, -F[1] * 0.3, -p * 0.3]), [O[0], p * 0.55, mix(F[2], O[2], 0.45)], [O[0], p * 0.42, O[2] - p * 0.15]], { rx: [p * 0.62, p * 0.95, p * 0.9], rf: [p * 0.6, p * 0.6, p * 0.4], rb: [p * 0.5, p * 0.5, p * 0.38], front: up, seg: 12, rings: 6, bone: Q[3], col: mixC(B.belly, B.dark, B.round ? 0.3 : 0.1) });
    for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.5, b: V = [O[0] + x * p, p * 0.42, O[2] - p * 0.25 * Math.abs(x)]; c.loft([add(b, [0, 0, -p * 0.35]), add(b, [x * p * 0.1, p * 0.05, p * 0.15]), add(b, [x * p * 0.15, -p * 0.1, p * 0.45])], { rx: [p * 0.28, p * 0.3, p * 0.18], rf: p * 0.32, rb: p * 0.3, front: up, seg: 8, rings: 5, bone: Q[3], col: B.belly }); const l = B.round ? 1.0 : 0.5; c.horn([add(b, [x * p * 0.15, 0, p * 0.38]), add(b, [x * p * 0.2, p * 0.08 * l, p * (0.42 + 0.45 * l)]), add(b, [x * p * 0.24, -p * 0.34, p * (0.42 + 0.75 * l)])], p * 0.13, { seg: 6, rings: 5, cell: 1, noAO: true, bone: Q[3], col: (_u, v) => mixC(ICE0, ICE2, v) }); }
    void s; void hinge;
  } });
  // tail
  const tl = B.tail, tb: Bind = (p) => { const t = smooth(tl[1][2] + 0.1, tl[1][2] - 0.1, p[2]); return [j.t0, 1 - t, j.t1, t]; }; c.loft(tl, { rx: [B.tailR * 0.5, B.tailR * 0.8, B.tailR, B.tailR * 0.3], seg: 10, rings: 9, front: up, bone: tb, col: B.side });
  for (let i = 0; i < 52; i++) { const t = 0.06 + i / 52 * 0.9, a = i * 2.4, q = B.tailR * 0.75, m = sampV(tl, t), d = norm(sub(sampV(tl, Math.min(1, t + 0.1)), sampV(tl, Math.max(0, t - 0.1)))); c.tuft([m[0] + Math.sin(a) * q, m[1] + Math.cos(a) * q * 0.8, m[2]], [Math.sin(a), Math.cos(a), 0], [d[0] + Math.sin(a) * 0.3, d[1] + Math.cos(a) * 0.25, d[2]], B.fur * (B.round ? 0.8 : 1.5), B.furR * 0.75, { seg: 4, lift: 0.1, curl: 0.2, noAO: true, bone: tb, col: (_u, v) => tip(mixC(B.back, B.side, 0.5))(v, (i * 0.37) % 1) }); }
  // rime grown solid along the spine: [place, angle, length, radius, lean back]
  for (const [t, a, l, r, lean] of B.ice) for (let q = 0; q < 3; q++) { const p = hide(t + (q - 1) * 0.022, a + (q - 1) * 0.16, 0.9), k = q === 1 ? 1 : 0.62, d = norm([Math.sin(a) * 1.0 + (q - 1) * 0.3, Math.cos(a), -lean]); c.crystal(p, add(p, d, l * k + 0.05), r * k, { layer: 'fin', facets: 5, bone: trunk, noAO: true, col: (_u, v) => [...mixC(mixC(ICE0, ICE1, smooth(0, 0.55, v)), ICE2, smooth(0.5, 1, v)).slice(0, 3), 1] as Col }); }
  c.occlude(B.round ? 0.1 : 0.06, 0.5, [0.52, 0.58, 0.72]);
};
const pelt = seq(fill('#e4e6ec'), mottle(40, '70,80,110', '255,255,255', 0.2), strokes(200, '120,130,160', '255,255,255', 0.10, [0.08, 0.28], 0.012, [1.4, 1.75], 0.6), strokes(620, '90,100,135', '255,255,255', 0.15, [0.02, 0.08], 0.003, [1.35, 1.8], 0.55)), peltH = seq(flat, strokes(190, '40,40,40', '220,220,220', 0.25, [0.08, 0.28], 0.012, [1.4, 1.75])), iceP = seq(fill('#dfeaf2'), mottle(30, '60,110,160', '255,255,255', 0.3));
const look = (k: string): Look => ({ glow: '#dff6ff', fin: { alpha: 1, emissive: '#0c3c5c', rough: 0.12 }, surf: (s) => ({ body: { rough: 0.74, metal: 0, rim: 0.8, map: atlas(s, k + 'A', 1024, [pelt, iceP, fill('#d0ccd4'), fill('#e8e4dc')]), heat: atlas(s, k + 'H', 256, [black, seq(black, cracks(6, 'rgba(60,160,255,.4)', '#a8e8ff', 0.008)), black, black]), bump: atlasBump(s, k + 'B', 512, [peltH, flat, flat, flat], 0.32) } }) });

const WOLF: Build = {
  body: [0, 1.04, -0.04], chest: [0, 1.05, 0.24], rump: [0, 1.04, -0.3], n0: [0, 1.14, 0.46], n1: [0, 1.27, 0.68], head: [0, 1.38, 0.86], jaw: [0, -0.03, 0.05], ear: [0.1, 0.13, -0.05], tail: [[0, 1.12, -0.76], [0, 1.0, -0.98], [0, 0.8, -1.2], [0, 0.64, -1.46]],
  leg: [[[0.15, 1.02, 0.42], [0.18, 0.72, 0.31], [0.165, 0.38, 0.4], [0.165, 0.11, 0.36], [0.165, 0, 0.46]], [[0.14, 1.02, -0.52], [0.19, 0.72, -0.36], [0.165, 0.4, -0.7], [0.165, 0.11, -0.64], [0.165, 0, -0.54]]],
  tr: { z: [-0.84, -0.7, -0.44, -0.12, 0.22, 0.48, 0.66, 0.76], y: [1.06, 1.06, 1.04, 1.06, 1.04, 1.03, 1.06, 1.08], x: [0.05, 0.155, 0.195, 0.175, 0.22, 0.225, 0.16, 0.06], u: [0.06, 0.15, 0.19, 0.17, 0.21, 0.24, 0.17, 0.07], d: [0.07, 0.15, 0.17, 0.18, 0.29, 0.33, 0.24, 0.08] },
  neck: { p: [[0, 1.1, 0.42], [0, 1.2, 0.6], [0, 1.31, 0.76], [0, 1.39, 0.86]], x: [0.2, 0.17, 0.15, 0.13], f: [0.25, 0.2, 0.16, 0.12], b: [0.2, 0.17, 0.15, 0.13] },
  skull: { p: [[0, 0.03, -0.16], [0, 0.06, -0.04], [0, 0.068, 0.06], [0, 0.035, 0.14], [0, 0.018, 0.21], [0, 0.01, 0.28], [0, 0.006, 0.325]], x: [0.11, 0.165, 0.155, 0.105, 0.08, 0.07, 0.048], u: [0.1, 0.125, 0.118, 0.078, 0.06, 0.055, 0.042], d: [0.1, 0.1, 0.085, 0.062, 0.055, 0.046, 0.026] },
  low: { p: [[0, -0.025, 0.03], [0, -0.046, 0.11], [0, -0.046, 0.19], [0, -0.038, 0.27]], x: [0.115, 0.09, 0.066, 0.042] }, eye: { a: 0.98, v: 0.43, s: 0.028 }, earR: 0.085, earL: 0.19, round: false, hs: 1.22, limb: 0.082, paw: 0.085, tailR: 0.1,
  back: hex('#56657f'), side: hex('#a9b7cb'), belly: hex('#f1f4fa'), dark: hex('#36415a'), fur: 0.17, furR: 0.042, ice: [[0.8, 0, 0.3, 0.05, 0.7], [0.68, 0.25, 0.26, 0.045, 0.8], [0.66, -0.3, 0.3, 0.045, 0.8], [0.54, 0.05, 0.24, 0.04, 0.9], [0.42, -0.15, 0.2, 0.036, 1], [0.3, 0.12, 0.17, 0.032, 1.1], [0.74, 1.0, 0.16, 0.035, 0.9], [0.74, -1.0, 0.16, 0.035, 0.9]],
};
const BEAR: Build = {
  body: [0, 1.3, -0.05], chest: [0, 1.36, 0.36], rump: [0, 1.28, -0.5], n0: [0, 1.42, 0.78], n1: [0, 1.47, 1.06], head: [0, 1.48, 1.3], jaw: [0, -0.07, 0.06], ear: [0.2, 0.31, -0.02], tail: [[0, 1.4, -1.08], [0, 1.32, -1.2], [0, 1.2, -1.3], [0, 1.08, -1.34]],
  leg: [[[0.36, 1.3, 0.62], [0.41, 0.86, 0.46], [0.39, 0.44, 0.56], [0.39, 0.15, 0.52], [0.39, 0, 0.7]], [[0.33, 1.22, -0.7], [0.42, 0.82, -0.5], [0.37, 0.44, -0.84], [0.37, 0.15, -0.8], [0.37, 0, -0.62]]],
  tr: { z: [-1.16, -0.98, -0.58, -0.08, 0.38, 0.72, 0.98, 1.1], y: [1.26, 1.28, 1.3, 1.32, 1.38, 1.42, 1.38, 1.34], x: [0.12, 0.4, 0.54, 0.56, 0.56, 0.52, 0.38, 0.14], u: [0.12, 0.38, 0.48, 0.45, 0.54, 0.62, 0.4, 0.14], d: [0.14, 0.36, 0.5, 0.58, 0.6, 0.56, 0.42, 0.14] },
  neck: { p: [[0, 1.42, 0.7], [0, 1.45, 0.96], [0, 1.48, 1.16], [0, 1.48, 1.3]], x: [0.46, 0.4, 0.34, 0.27], f: [0.46, 0.4, 0.33, 0.25], b: [0.5, 0.42, 0.34, 0.26] },
  skull: { p: [[0, 0.04, -0.22], [0, 0.09, -0.06], [0, 0.09, 0.09], [0, 0.03, 0.2], [0, -0.01, 0.3], [0, -0.015, 0.38], [0, -0.015, 0.435]], x: [0.2, 0.3, 0.29, 0.205, 0.165, 0.15, 0.1], u: [0.18, 0.22, 0.205, 0.135, 0.115, 0.105, 0.08], d: [0.19, 0.19, 0.165, 0.13, 0.11, 0.095, 0.05] },
  low: { p: [[0, -0.08, 0.04], [0, -0.115, 0.15], [0, -0.115, 0.26], [0, -0.095, 0.37]], x: [0.21, 0.175, 0.14, 0.095] }, eye: { a: 0.86, v: 0.47, s: 0.034 }, earR: 0.115, earL: 0.14, round: true, hs: 1.24, limb: 0.195, paw: 0.19, tailR: 0.09,
  back: hex('#8ba0bd'), side: hex('#cfd9e6'), belly: hex('#eef1f6'), dark: hex('#4a5872'), fur: 0.26, furR: 0.075, ice: [[0.8, 0, 0.55, 0.11, 0.45], [0.72, 0.5, 0.5, 0.1, 0.6], [0.72, -0.55, 0.58, 0.1, 0.6], [0.6, 0.1, 0.6, 0.12, 0.7], [0.5, -0.4, 0.44, 0.09, 0.8], [0.48, 0.45, 0.46, 0.09, 0.8], [0.36, 0, 0.42, 0.085, 0.9], [0.24, 0.2, 0.3, 0.07, 1], [0.76, 1.1, 0.36, 0.085, 0.6], [0.76, -1.1, 0.34, 0.085, 0.6]],
};
const WOLF_CLIPS: Clips = {
  // sinks back on its haunches, lips open, then snaps
  'windup:swipeA': [{ t: 0.45, e: 'out', p: { pz: -0.2, py: -0.12, pp: 4, np: 16, hp: -12, jaw: 0.5, ear: 1, heat: 1.3 } }, { t: 1, p: { pz: -0.3, py: -0.17, pp: 6, np: 20, hp: -16, jaw: 0.8, shake: 0.8, heat: 1.7 } }, { s: 0, e: 'in', p: { pz: 0.34, py: -0.04, pp: -4, np: -2, hp: -14, jaw: 1.7, shake: 0 } }, { s: 0.13, p: {} }],
  'attack:swipeA': [{ t: 0.28, e: 'out', p: { pz: 0.4, np: 12, hp: 12, hw: 20, hr: 24, jaw: 0, ear: 1, heat: 1.5 } }, { t: 0.55, p: { hw: -22, hr: -24, pz: 0.28 } }, { t: 1, p: { pz: 0.05, hw: 0, hr: 0, np: 4, hp: 0, heat: 1 } }],
  // chest to the snow, then everything at once
  'windup:swipeB': [{ t: 0.4, e: 'out', p: { pz: -0.26, py: -0.22, pp: 10, np: 6, hp: -16, ear: 1, brace: 0.3, heat: 1.3 } }, { t: 1, p: { pz: -0.38, py: -0.32, pp: 13, np: 2, hp: -18, brace: 0.5, shake: 1, jaw: 0.4, heat: 1.9 } }, { s: 0, e: 'in', p: { pz: 0.25, py: 0.3, pp: -20, np: 4, hp: 6, fs: 0.8, jaw: 1.6, brace: 0, shake: 0 } }, { s: 0.14, p: {} }],
  'attack:swipeB': [{ t: 0.3, e: 'out', p: { pz: 0.3, py: 0.1, pp: -6, fs: 0.3, np: 14, hp: 8, jaw: 1.2, ear: 1, heat: 1.6 } }, { t: 0.5, e: 'in', p: { py: -0.22, pp: 9, fs: 0, np: 18, jaw: 0, hr: 16 } }, { t: 1, p: { pz: 0, py: -0.05, pp: 2, np: 4, hr: 0, heat: 1 } }],
  stagger: [{ t: 0.14, e: 'out', p: { pp: -9, pz: -0.2, np: -18, hp: -20, hr: 24, jaw: 1, ear: 1, heat: 0.4 } }, { t: 0.4, e: 'in', p: { pp: 10, py: -0.24, np: 26, hp: 12, hr: -14, pr: 6, jaw: 0.3 } }, { t: 0.7, p: { hw: 16, hr: 14, py: -0.2, pr: -3 } }, { t: 1, p: 'stance' }],
  hurt: [{ t: 0.3, e: 'out', p: { pp: -5, pz: -0.1, np: -10, nw: 16, hp: -8, hr: 16, jaw: 0.7, ear: 1 } }, { t: 1, p: 'stance' }],
  death: [{ t: 0.25, e: 'out', p: { pp: -10, np: -22, hp: -18, jaw: 1, heat: 1.8 } }, { t: 0.7, e: 'in', p: { pp: 4, py: -0.62, np: 24, hp: 10, pr: 34, hr: 20, jaw: 0.3, heat: 0.3 } }, { t: 1, p: { heat: 0.05, py: -0.68, pr: 46, np: 32 } }],
};
const BEAR_CLIPS: Clips = {
  // lifts the right paw across its body and rakes
  'windup:swipeA': [{ t: 0.45, e: 'out', p: { pw: 22, pz: -0.16, pp: -10, py: 0.02, aR: 1, Rx: 0.9, Ry: 1.25, Rz: 0.75, nw: -14, np: -4, hp: 6, jaw: 0.7, ear: 1, heat: 1.3 } }, { t: 1, p: { pw: 30, pp: -14, Rx: 1.05, Ry: 1.5, Rz: 0.6, shake: 0.8, jaw: 1.1, heat: 1.7 } }, { s: 0, e: 'in', p: { pw: -8, pp: 3, pz: 0.25, Rx: 0.25, Ry: 0.7, Rz: 1.75, nw: 6, shake: 0 } }, { s: 0.16, p: {} }],
  'attack:swipeA': [{ t: 0.3, e: 'out', p: { pw: -30, pp: 7, pz: 0.3, py: -0.1, aR: 1, Rx: -0.55, Ry: 0.3, Rz: 1.2, nw: 20, np: 8, hr: -12, jaw: 1, heat: 1.5 } }, { t: 1, p: { pw: -6, pp: 0, pz: 0.05, aR: 0, Rx: 0.3, Ry: 0, Rz: 0.7, nw: 0, jaw: 0.3, hr: 0, heat: 1 } }],
  // rears to its full height and falls on its forepaws
  'windup:swipeB': [{ t: 0.4, e: 'out', p: { pp: -34, py: 0.2, pz: -0.35, fs: 1, fa: 0.15, np: 22, hp: 12, jaw: 1.3, ear: 1, heat: 1.4 } }, { t: 1, p: { pp: -46, py: 0.3, pz: -0.45, fs: 1.5, fa: 0.3, np: 26, hp: -14, jaw: 1.9, shake: 1, heat: 2 } }, { s: 0, e: 'in', p: { pp: 10, py: -0.26, pz: 0.25, fs: 0, fa: 0, np: 20, hp: 4, jaw: 0.6, shake: 0 } }, { s: 0.2, p: {} }],
  'attack:swipeB': [{ t: 0.12, e: 'out', p: { pp: 13, py: -0.34, pz: 0.25, np: 26, hp: 6, brace: 0.5, jaw: 0.8, shake: 2, heat: 1.8 } }, { t: 0.5, p: { shake: 0, py: -0.28 } }, { t: 1, p: { pp: 2, py: -0.06, pz: 0, np: 6, brace: 0, heat: 1 } }],
  stagger: [{ t: 0.15, e: 'out', p: { pp: -12, pz: -0.2, np: -14, hp: -18, hr: 22, jaw: 1.2, ear: 1, heat: 0.4 } }, { t: 0.4, e: 'in', p: { pp: 10, py: -0.34, np: 24, hp: 12, hr: -14, pr: 5, jaw: 0.4 } }, { t: 0.7, p: { nw: 14, hr: 16, py: -0.3, pr: -3 } }, { t: 1, p: 'stance' }],
  hurt: [{ t: 0.3, e: 'out', p: { pp: -4, pz: -0.08, np: -8, nw: 12, hr: 12, jaw: 0.8, ear: 1 } }, { t: 1, p: 'stance' }],
  death: [{ t: 0.28, e: 'out', p: { pp: -24, fs: 0.8, np: -14, hp: -16, jaw: 1.6, heat: 1.8 } }, { t: 0.72, e: 'in', p: { pp: 4, py: -0.72, fs: 0, np: 22, hp: 12, pr: 16, hr: 14, jaw: 0.3, heat: 0.3 } }, { t: 1, p: { heat: 0.05, py: -0.78, np: 28 } }],
};
const wolf: Four = { kind: 'rimewolf', height: 1.6, joints: joints(WOLF), leg: WOLF.leg, look: look('rw'), stance: { heat: 0.8, np: 6, hp: -2, Rx: 0.16, Rz: 0.5 }, clips: WOLF_CLIPS, sculpt: sculpt(WOLF, 0.72), graze: 0.3, arc: [[0.05, 1.5, 1.0], [0.07, 1.33, 1.28]], color: '#bff0ff', hop: 0.7 };
const bear: Four = { kind: 'hoarbear', height: 2.4, joints: joints(BEAR), leg: BEAR.leg, look: look('hb'), stance: { heat: 0.7, np: 6, Rx: 0.39, Rz: 0.7 }, clips: BEAR_CLIPS, sculpt: sculpt(BEAR, 0.8), graze: 0.25, arc: [[0.3, 1.1, 1.6], [0.45, 0.7, 1.9]], color: '#bfe6ff', hop: 0.8 };
class Rimewolf extends Cragstag { constructor(stage: Stage) { super(stage, wolf); } }
class Hoarbear extends Cragstag { constructor(stage: Stage) { super(stage, bear); } }
export const FROST_BEASTS = { rimewolf: Rimewolf, hoarbear: Hoarbear };
