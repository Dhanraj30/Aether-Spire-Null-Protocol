import { BaseTexture, Color3, Constants, Mesh, ShaderMaterial, VertexData } from '@babylonjs/core';
import { DUNGEON } from '../core/data';
import { fx, FX_FOG, FX_HEAD } from './flame';
import { Bag, clamp, lerp, rng, type P } from './floor22geo';
import { corner, frame, side, TAU, world, type DKit, type Fr, type Room } from './dungeon-kit';
import type { Ctx } from './dungeon-themes';

/**
 * The spire's own old script: lines of light let into the stone. Every line knows how many metres of line lie between it and the
 * sigil (s), so one wave running down s makes all of them, on any surface, flow the same way: towards the vault.
 */
type P2 = [number, number];
/** Lays a flat drawing (a, b in metres) onto a surface. */
type Surf = (a: number, b: number) => P;
const MARGIN = 0.075;

class Net {
  private p: number[] = []; private u: number[] = []; private v: number[] = []; private i: number[] = [];
  get empty() { return !this.i.length; }
  private row(S: Surf, l: P2, r: P2, s: number, k: number, seed: number) { const b = this.p.length / 3; this.p.push(...S(l[0], l[1]), ...S(r[0], r[1])); this.u.push(-MARGIN, s, MARGIN, s); this.v.push(k, seed, k, seed); return b; }
  /** One line from its downstream end, s0 metres from the sigil, going upstream. step: longest piece, for bent surfaces. Returns s at the far end. */
  line(S: Surf, pts: P2[], s0: number, k: number, seed: number, step = 99, off = 0): number {
    const n = pts.length, dir = (a: number): P2 => { const x = pts[a + 1][0] - pts[a][0], y = pts[a + 1][1] - pts[a][1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
    const mit = pts.map((_, a): P2 => { const p = dir(Math.max(0, a - 1)), q = dir(Math.min(n - 2, a)), x = -(p[1] + q[1]), y = p[0] + q[0], d = (x * x + y * y) / 2 || 1; return [x / d, y / d]; });
    let s = s0, last = -1; const put = (a: number, t: number, sv: number) => { const e = Math.min(n - 1, a + 1), m: P2 = [lerp(mit[a][0], mit[e][0], t), lerp(mit[a][1], mit[e][1], t)], c: P2 = [lerp(pts[a][0], pts[e][0], t), lerp(pts[a][1], pts[e][1], t)], at = (q: number): P2 => [c[0] + m[0] * q, c[1] + m[1] * q]; const b = this.row(S, at(off - MARGIN), at(off + MARGIN), sv, k, seed); if (last >= 0) this.i.push(last, last + 1, b + 1, last, b + 1, b); last = b; };
    for (let a = 0; a < n - 1; a++) { const L = Math.hypot(pts[a + 1][0] - pts[a][0], pts[a + 1][1] - pts[a][1]), m = Math.max(1, Math.ceil(L / step)); for (let q = a ? 1 : 0; q <= m; q++) put(a, q / m, s + L * q / m); s += L; }
    return s;
  }
  /** Circle round a node, optionally open for part of its turn. */
  ring(S: Surf, a: number, b: number, R: number, s: number, k: number, seed: number, from = 0, to = TAU) {
    const n = Math.max(7, Math.round((R < 0.12 ? 9 : 26) * (to - from) / TAU)), m = Math.min(MARGIN, R); let last = -1;
    for (let q = 0; q <= n; q++) { const f = lerp(from, to, q / n), c = Math.cos(f), e = Math.sin(f), i = this.row(S, [a + c * (R - m), b + e * (R - m)], [a + c * (R + MARGIN), b + e * (R + MARGIN)], s, k, seed); this.u[i * 2] = -m; if (last >= 0) this.i.push(last, last + 1, i + 1, last, i + 1, i); last = i; }
  }
  build(name: string, m: ShaderMaterial, bag: Bag): Mesh { const q = new Mesh(name, bag.stage.scene), d = new VertexData(); d.positions = this.p; d.uvs = this.u; d.uvs2 = this.v; d.indices = this.i; d.applyToMesh(q); q.material = m; q.alphaIndex = 6; return bag.still(q, { receive: false }); }
}

/** A run of parallel lines that turn together, with short branches ending in nodes. Returns s at the upstream end. */
function bus(N: Net, S: Surf, r: () => number, pts: P2[], n: number, s0: number, k: number, o: { gap?: number; step?: number; stubs?: number; far?: number; ends?: boolean } = {}): number {
  const gap = o.gap ?? 0.15, step = o.step ?? 99; let end = s0; const len = pts.slice(1).map((q, a) => Math.hypot(q[0] - pts[a][0], q[1] - pts[a][1])), all = len.reduce((a, b) => a + b, 0);
  for (let q = 0; q < n; q++) {
    const off = (q - (n - 1) / 2) * gap, last = pts.length - 1, cut = o.ends ? Math.min(len[last - 1] * 0.8, Math.abs(((q * 2.6 + 1) % 3) - 1) * 0.45 + r() * 0.2) : 0, d: P2 = [(pts[last][0] - pts[last - 1][0]) / len[last - 1], (pts[last][1] - pts[last - 1][1]) / len[last - 1]], e: P2 = [pts[last][0] - d[0] * cut, pts[last][1] - d[1] * cut], seed = r();
    end = Math.max(end, N.line(S, [...pts.slice(0, last), e], s0, k * (0.8 + r() * 0.3), seed, step, off)); if (o.ends) N.ring(S, e[0] - d[1] * off + d[0] * 0.05, e[1] + d[0] * off + d[1] * 0.05, 0.05, s0 + all - cut, k, seed);
  }
  for (let q = 0; q < (o.stubs ?? 0); q++) {
    let t = (q + 0.2 + r() * 0.6) / (o.stubs ?? 1) * all, a = 0; while (a < len.length - 1 && t > len[a]) t -= len[a++]; if (len[a] < 0.7) continue; t = clamp(t, 0.15, len[a] - 0.45);
    const d: P2 = [(pts[a + 1][0] - pts[a][0]) / len[a], (pts[a + 1][1] - pts[a][1]) / len[a]], g = r() < 0.5 ? -1 : 1, off = g * (n - 1) / 2 * gap, w = 0.16 + r() * (o.far ?? 0.5), l = 0.2 + r() * 1.1, at = (x: number, y: number): P2 => [pts[a][0] + d[0] * x - d[1] * y, pts[a][1] + d[1] * x + d[0] * y];
    let s = s0 + t; for (let e = 0; e < a; e++) s += len[e]; const R = r() < 0.3 ? 0.1 : 0.05, path = [at(t, off), at(t + w, off + g * w), at(t + w + l, off + g * w)], seed = r();
    if (r() < 0.35) { path.push(at(t + w + l, off + g * (w + 0.3))); const f = at(t + w + l, off + g * (w + 0.3 + R)); const e = N.line(S, path, s, k * 0.8, seed, step); N.ring(S, f[0], f[1], R, e, k, seed); } else { const f = at(t + w + l + R, off + g * w), e = N.line(S, path, s, k * 0.8, seed, step); N.ring(S, f[0], f[1], R, e, k, seed); if (R > 0.08) N.ring(S, f[0], f[1], 0.028, e, k, seed); }
  }
  return end;
}
/** Two or three rings inside each other, the outer ones broken: the script's full stop. */
function emblem(N: Net, S: Surf, a: number, b: number, R: number, s: number, k: number, turn = 0) { N.ring(S, a, b, R, s, k, 0.3, turn + 0.35, turn + TAU - 0.35); N.ring(S, a, b, R * 0.72, s, k * 0.8, 0.5, turn + 2.2, turn + 7.2); N.ring(S, a, b, 0.05, s, k * 1.2, 0.3); for (let q = 0; q < 4; q++) { const f = turn + (q + 0.5) * TAU / 4, c = Math.cos(f), e = Math.sin(f); N.line(S, [[a + c * R * 0.72, b + e * R * 0.72], [a + c * R, b + e * R]], s, k * 0.8, 0.4); } }

export interface LineLook { color: Color3; /** Colour of a passing pulse. */ hot: Color3; idle: number; pulse: number; /** Extra dimming of lines underfoot, where attack warnings have to win. */ floor: number }
export class SpireLines {
  /** Lines on walls, columns and arches; a polished floor may mirror them. */ upper: Mesh; private mats: ShaderMaterial[] = []; private quiet = 0; private goal = 0;
  constructor(bag: Bag, data: BaseTexture, D: DKit, X: Ctx, private look: LineLook, piers: number[], h: { spring: number; rise: number }) {
    const G = new Net(), U = new Net(), r = rng(4177), F: Surf = (a, b) => [a, 0.017, b], { hall, gal, vault } = X;
    // Floor, from the sigil back to the stair. a is world x, b is world z.
    const sx = DUNGEON.elder.x, sz = -19.5; G.ring(F, sx, sz, 1.5, 1.5, 1, 0.2); G.ring(F, sx, sz, 1.28, 1.4, 0.7, 0.6, 0.4, 5.4); for (let q = 0; q < 12; q++) { const f = q / 12 * TAU, c = Math.cos(f), e = Math.sin(f); G.line(F, [[sx + c * 1.28, sz + e * 1.28], [sx + c * (q % 3 ? 1.4 : 1.5), sz + e * (q % 3 ? 1.4 : 1.5)]], 1.4, 0.8, 0.2); }
    let end = 0; for (const s of [-1, 1]) end = bus(G, F, r, [[sx + s * 1.62, sz - 0.2], [sx + s * 4.6, sz - 0.2], [sx + s * 10.1, sz - 5.7], [sx + s * 10.1, -32.5], [sx + s * 1.3, -41.3], [sx + s * 1.3, -53.2]], 3, 1.6, 0.9, { stubs: 9, far: 0.55 });
    const A = 8.25, e0 = end; for (const s of [-1, 1]) end = bus(G, F, r, [[sx + s * 1.3, -53.2], [sx + s * 1.3, -55.65], [sx + s * A, -62.6], [sx + s * A, -69.4], [sx + s * 1.3, -76.35], [sx + s * 1.3, -88]], 3, e0, 0.9, { stubs: 9, far: 0.4 });
    const e1 = end; for (const s of [-1, 1]) end = bus(G, F, r, [[sx + s * 1.3, -88], [sx + s * 1.3, -93.2], [sx + s * 5.0, -96.9], [sx + s * 5.0, -102.4], [sx + s * 2.6, -104.8]], 3, e1, 0.8, { stubs: 6, far: 0.6, ends: true }); bus(G, F, r, [[sx, -88], [sx, -102]], 2, e1, 0.55, { gap: 0.3, stubs: 3, ends: true });
    // One thin line runs in from the secret way, for whoever wonders where it comes from.
    const eg = e0 + 16.3; bus(G, F, r, [[sx + A + 0.2, -66.6], [214.5, -66.6], [215.1, -66], [227.6, -66]], 1, eg, 0.6, { stubs: 3, far: 0.3, ends: true });

    // Piers: down the shaft, over the foot, out to the ring of lines on the floor.
    const R = 0.78, H = h.spring - 0.9 - R * 1.25 - 0.26, seg = D.style === 'ember' ? 20 : D.style === 'sunken' ? 24 : 40;
    const rad = (k: number, t: number) => { const a = k / seg * TAU; return D.style === 'ember' ? R * (1 - 0.1 * t * t) + 0.004 : D.style === 'sunken' ? R * [0.95, 0.98, 0.95, 0.9, 0.86].reduce((m, _v, q, l) => (t * 4 >= q ? lerp(l[q], l[Math.min(4, q + 1)], clamp(t * 4 - q)) : m), 0.95) * (0.95 + 0.05 * Math.cos(a * 12)) : R * 0.98 * (0.72 + 0.34 * Math.pow(Math.abs(Math.cos(a * 4)), 0.8)); };
    const shaft = (x: number, z: number, ry: number, face: number): Surf => { const f: Fr = { x, z, ry }; return (a, b) => { const g = ((face + a / R) / TAU % 1 + 1) % 1 * seg, k = Math.floor(g), w = g - k, t = clamp((b - 0.9) / H), q = (e: number): P2 => { const c = rad(e % seg, t) + 0.012, u = e / seg * TAU; return [Math.cos(u) * c, Math.sin(u) * c]; }, m = q(k), n = q(k + 1); return world(f, lerp(m[0], n[0], w), b, lerp(m[1], n[1], w)); }; };
    const near = (x: number, z: number) => { const dx = Math.abs(x - 200), dz = Math.abs(z + 66), t = clamp((dx - 1.3 + 10.4 - dz) / 1.414, 0, 9.83); return e0 + 2.45 + (z > -66 ? t : 9.83 * 2 + 6.8 - t); };
    for (const k of piers) { const [x, z] = X.piers[k], f = (k + 0.5) / 8 * TAU, S = shaft(x, z, f, -Math.PI / 2), s0 = near(x, z), top = 0.9 + H - 0.12, j = k & 1 ? 1 : -1;
      const c = Math.sin(f), e = Math.cos(f), foot: Surf = (a, b) => [x - c * (1.2 + b) + e * a, 0.018, z - e * (1.2 + b) - c * a]; bus(G, foot, r, [[0, 0.32], [0, -0.02]], 4, s0, 0.8, { gap: 0.16 });
      bus(U, S, r, [[0, 0.98], [0, 1.45], [j * 0.42, 1.87], [j * 0.42, 2.7], [0, 3.12], [0, top]], 4, s0 + 1.3, 1, { gap: 0.105, step: 0.13, stubs: 5, far: 0.3, ends: true }); emblem(U, S, -j * 0.42, 3.1, 0.2, s0 + 3.4, 1, Math.PI / 2); bus(U, S, r, [[-j * 0.42, 2.88], [-j * 0.42, 2.2], [-j * 0.18, 1.96]], 1, s0 + 3.2, 0.9, { step: 0.13 });
      for (const q of [-1, 1]) bus(U, S, r, [[q * 1.15, 1.0], [q * 1.15, 1.9], [q * 0.95, 2.1], [q * 0.95, 3.4 + q * 0.3]], 2, s0 + 1.6, 0.85, { gap: 0.12, step: 0.13, stubs: 2, far: 0.2, ends: true }); }

    // Undersides of the high arches between the piers, flowing from the crown down to both feet.
    const Pd = 10.5 * Math.cos(Math.PI / 8), ai = Pd - 0.5, ao = Pd + 0.55, L0 = side(gal, ai), L1 = side(gal, ao);
    const arch = (k: number): { S: Surf; half: number } => { const f = frame(gal, k, ai), t: P2[] = []; for (let e = 0; e <= 24; e++) t.push([e / 12 - 1, h.spring + h.rise * D.arch(e / 12 - 1)]); const len = [0]; for (let e = 1; e <= 24; e++) len.push(len[e - 1] + Math.hypot((t[e][0] - t[e - 1][0]) * L0 / 2, t[e][1] - t[e - 1][1])); const half = len[12];
      return { half, S: (a, b) => { const q = clamp(a + half, 0, half * 2 - 1e-4); let e = 1; while (e < 24 && len[e] < q) e++; const w = (q - len[e - 1]) / (len[e] - len[e - 1]), x = lerp(t[e - 1][0], t[e][0], w), y = lerp(t[e - 1][1], t[e][1], w), nx = -(t[e][1] - t[e - 1][1]), ny = (t[e][0] - t[e - 1][0]) * L0 / 2, nl = Math.hypot(nx, ny), v = b / (ao - ai); return world(f, x * lerp(L0, L1, v) / 2 - nx / nl * 0.014, y - ny / nl * 0.014, -b); } }; };
    for (const k of D.style === 'ember' ? [1, 3, 5, 6, 7, 0] : [0, 1, 3, 4, 6, 7]) { const { S, half: M } = arch(k), s0 = near(...corner(gal, k, Pd)) + 5.4; for (const g of [-1, 1]) { const T: Surf = (a, b) => S(g * (M - a), b); bus(U, T, r, [[0.1, 0.6], [1.0, 0.6], [1.16, 0.76], [2.1, 0.76], [2.3, 0.56], [M - 0.36, 0.56]], 3, s0, 1, { gap: 0.11, step: 0.3, stubs: 3, far: 0.14 }); if (g > 0) emblem(U, T, M, 0.56, 0.27, s0 + M, 1.1, 0); bus(U, T, r, [[0.6, 0.32], [1.7, 0.32], [1.84, 0.4], [2.7, 0.4]], 1, s0 + 0.4, 0.8, { step: 0.3, ends: true }); } }

    // Passage walls at shoulder height: whoever stands there sees which way the light goes.
    const wall = (g: number): Surf => (a, b) => [200 + g * 2.586, b, a]; for (const [z1, z0, s1] of [[-43.9, -50.2, e0 - 9.3], [-81.9, -88.9, e1 - 6]] as const) for (const g of [-1, 1]) { const y = g > 0 ? 1.5 : 1.75; bus(U, wall(g), r, [[z1, y], [lerp(z1, z0, 0.3), y], [lerp(z1, z0, 0.3) - 0.4, y + 0.4], [lerp(z1, z0, 0.72), y + 0.4], [lerp(z1, z0, 0.72) - 0.3, y + 0.1], [z0, y + 0.1]], 4, s1, 0.95, { gap: 0.13, stubs: 6, far: 0.35 }); }
    // Flat wall beside the openings that matter: into the way on, and either side of the sigil.
    const onWall = (R0: Room, k: number, z = 0.014): Surf => { const f = frame(R0, k); return (a, b) => world(f, a, b, z); };
    for (const g of [-1, 1]) { bus(U, onWall(hall, 0), r, [[g * 3.05, 1.2], [g * 3.05, 2.6], [g * 3.3, 2.85], [g * 3.3, 4.1]], 2, e1 + 5, 0.9, { gap: 0.12, stubs: 2, far: 0.12, ends: true }); }
    const V = onWall(vault, 0); for (const g of [-1, 1]) { if (D.style !== 'sunken') bus(U, V, r, [[g * 1.2, 7.05], [g * 2.35, 7.05], [g * 2.6, 6.8], [g * 3.1, 6.3], [g * 3.1, 5.2]], 2, 5, 0.9, { gap: 0.11, ends: true }); const nx = 2.85, S: Surf = (a, b) => world(frame(vault, 0), g * (nx - 0.02), b, -a); bus(U, S, r, [[1.0, 0.5], [1.0, 1.6], [1.4, 2.0], [1.4, 3.1], [1.1, 3.4], [1.1, 4.1]], 3, 4.5, 1, { gap: 0.13, stubs: 4, far: 0.3, ends: true }); }
    const make = (name: string, k: number) => { const m = fx(bag, name, `${FX_HEAD} attribute vec2 uv; attribute vec2 uv2; varying vec2 vU; varying vec2 vV; varying vec3 vP; void main(){ vU=uv; vV=uv2; vP=position; gl_Position=viewProjection*vec4(position,1.); gl_Position.z-=.0004*gl_Position.w; }`,
      `precision highp float; varying vec2 vU; varying vec2 vV; varying vec3 vP; uniform sampler2D nz; uniform vec3 uCol,uHot; uniform vec4 uK; ${FX_FOG}
void main(){ float d=abs(vU.x), aa=max(fwidth(vU.x),.0006), w=mix(.0042,.0085,fract(vV.y*7.3)); float core=smoothstep(w+aa,max(w-aa,0.),d)*min(1.,.35+w*1.3/aa), skirt=pow(max(1.-d/${MARGIN.toFixed(3)},0.),2.4);
  float dist=distance(vP,uCam); vec2 q=vP.xz*.11+vP.y*vec2(.09,.13); float n=texture2D(nz,q).r, f=texture2D(nz,q*4.3).b; float worn=smoothstep(.30,.52,n*.65+f*.35);
  float s=vU.y+vV.y*1.1+uT*2.6, a=fract(s/15.), b=fract(s/15.+.42+vV.y*.1); float p=smoothstep(0.,.012,a)*exp(-a*11.)+.45*smoothstep(0.,.01,b)*exp(-b*20.);
  p*=mix(1.,.10,uK.w); float idle=uK.x*mix(.10,1.,worn)*(.88+.12*sin(uT*.7+vP.x*.4+vP.z*.3))*mix(1.,.45,uK.w);
  vec3 c=uCol*idle*(core+skirt*.17)+mix(uCol,uHot,.55)*p*uK.y*(core*1.25+skirt*.34); c*=vV.x*uK.z*smoothstep(.5,1.6,dist)*max(fogK(vP),.25); gl_FragColor=vec4(c,0.); }`,
      { attributes: ['uv', 'uv2'], uniforms: ['uCol', 'uHot', 'uK'], samplers: ['nz'], blend: 'add' }); m.alphaMode = Constants.ALPHA_ONEONE; m.setTexture('nz', data); (m as any).dgK = k; this.mats.push(m); return m; };
    G.build('dgLinesFloor', make('dgLinesFloor', look.floor), bag); this.upper = U.build('dgLinesUpper', make('dgLinesUpper', 1), bag);
  }
  /** The sigil is taken: the current stops and the lines sink to an even, faint glow. */
  calm(on: boolean, now: boolean) { this.goal = on ? 1 : 0; if (now) this.quiet = this.goal; }
  update(dt: number) { this.quiet += clamp(this.goal - this.quiet, -dt / 3, dt / 3); const q = this.quiet * this.quiet * (3 - 2 * this.quiet), L = this.look; for (const m of this.mats) { m.setColor3('uCol', L.color); m.setColor3('uHot', L.hot); m.setVector4('uK', { x: L.idle, y: L.pulse, z: (m as any).dgK, w: q } as any); } }
}

/** Panes of glass hanging in the air, written over in the same invented script: no letters, only strokes and rings on a small grid. */
export function panels(bag: Bag, at: { x: number; y: number; z: number; ry: number; w: number; h: number; tilt?: number }[], color: Color3): Mesh {
  const p: number[] = [], u: number[] = [], v: number[] = [], ix: number[] = []; at.forEach((o, k) => { const c = Math.cos(o.ry), s = Math.sin(o.ry), t = o.tilt ?? 0; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const x = a * o.w / 2, y = b * o.h / 2 * Math.cos(t), z = b * o.h / 2 * Math.sin(t); p.push(o.x + x * c + z * s, o.y + y, o.z - x * s + z * c); u.push(a * o.w / 2, b * o.h / 2); v.push(o.w / 2 + k * 10, o.h / 2); } ix.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3); });
  const m = fx(bag, 'dgPanel', `${FX_HEAD} attribute vec2 uv; attribute vec2 uv2; varying vec2 vU; varying vec2 vV; varying vec3 vP; void main(){ vec3 q=position; q.y+=.035*sin(uT*.8+floor(uv2.x/10.)*2.); vU=uv; vV=uv2; vP=q; gl_Position=viewProjection*vec4(q,1.); }`,
    `precision highp float; varying vec2 vU; varying vec2 vV; varying vec3 vP; uniform vec3 uCol; ${FX_FOG}
float h1(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float sg(vec2 p,vec2 a,vec2 b){ vec2 d=b-a; return length(p-a-d*clamp(dot(p-a,d)/max(dot(d,d),1e-4),0.,1.)); }
vec2 kn(float r){ float k=floor(r*8.99); return (vec2(mod(k,3.),floor(k/3.))-1.)*.27; }
float glyph(vec2 p,vec2 id){ if(h1(id+.3)<.16) return 1.; vec2 a=kn(h1(id+1.1)),b=vec2(kn(h1(id+2.3)).x,a.y),c=vec2(b.x,kn(h1(id+3.7)).y); float d=min(sg(p,a,b),sg(p,b,c)); float r=h1(id+5.9); if(r<.4) d=min(d,abs(length(p-a)-.12)); else if(r<.7) d=min(d,length(p-kn(h1(id+7.7)))-.02); return d; }
void main(){ float k=floor(vV.x/10.); vec2 H=vec2(vV.x-k*10.,vV.y), q=vU, e=H-abs(q); float ed=min(e.x,e.y), cut=(H.x+H.y-.09)-(abs(q.x)+abs(q.y)); ed=min(ed,cut*.707); if(ed<0.) discard; float aa=fwidth(q.x)*1.2;
  float line=smoothstep(aa+.003,0.,abs(ed-.012))+.45*smoothstep(aa+.002,0.,abs(ed-.045)); float ink=0.;
  vec2 g=vec2(q.x+H.x-.12,H.y-.13-q.y); float side=step(H.x*1.22,g.x); vec2 sz=vec2(.072,.098); vec2 id=floor(g/sz), c=fract(g/sz)-.5; float in_=step(0.,g.x)*step(0.,g.y)*step(.09,ed);
  float lenr=.45+.55*h1(vec2(id.y,k+4.)); float wr=step(g.x,H.x*1.12*lenr)*(1.-side); float tw=fract(uT*.05+k*.37)*(H.y*2./sz.y+6.); float fresh=exp(-abs(id.y-tw)*.9);
  ink+=wr*in_*smoothstep(aa/sz.x+.035,.02,glyph(c,id+k*17.))*(.65+fresh*.9);
  vec2 o=q-vec2(H.x*.56,H.y*.12); float R=min(H.x*.30,H.y*.52), l=length(o), an=atan(o.y,o.x); ink+=smoothstep(aa+.002,0.,abs(l-R))*step(.12,fract(an*.4775+uT*.02))+.7*smoothstep(aa+.002,0.,abs(l-R*.68))*step(.3,fract(an*.3183-uT*.03))+smoothstep(aa+.002,0.,abs(l-R*.16)); ink+=.7*smoothstep(aa+.002,0.,abs(l-R*.84))*step(.5,fract(an*3.8197));
  float near=smoothstep(.8,2.2,distance(vP,uCam)); float sheen=.5+.5*sin((q.x+q.y)*5.+uT*.3); vec3 col=uCol*(.10+.05*sheen+.10*smoothstep(.16,0.,ed)+line*.55+ink*.85); gl_FragColor=vec4(col*near*max(fogK(vP),.4),.20*near); }`,
    { attributes: ['uv', 'uv2'], uniforms: ['uCol'] }); m.alphaMode = Constants.ALPHA_PREMULTIPLIED; m.setColor3('uCol', color);
  const q = new Mesh('dgPanel', bag.stage.scene), d = new VertexData(); d.positions = p; d.uvs = u; d.uvs2 = v; d.indices = ix; d.applyToMesh(q); q.material = m; q.alphaIndex = 38; return bag.still(q, { receive: false });
}

/** Dust that only shows where it drifts through a beam: a few grains per beam, one draw. */
export function beamDust(bag: Bag, beams: { a: P; b: P; w0: number; w1: number }[], per: number, color: Color3): Mesh {
  const r = rng(77), p: number[] = [], u: number[] = [], v: number[] = [], w: number[] = [], ix: number[] = []; for (const o of beams) for (let k = 0; k < per; k++) { const e = p.length / 3, s = r(), g = r(), R = r(); for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(...o.a); w.push(o.b[0] - o.a[0], o.b[1] - o.a[1], o.b[2] - o.a[2], lerp(o.w0, o.w1, 0.6)); u.push(x, y); v.push(s, g + Math.floor(R * 99)); } ix.push(e, e + 1, e + 2, e, e + 2, e + 3); }
  const m = fx(bag, 'dgBeamDust', `${FX_HEAD} attribute vec2 uv; attribute vec2 uv2; attribute vec4 axis; varying vec2 vU; varying float vA; varying vec3 vP;
void main(){ float R=floor(uv2.y)/99., g=fract(uv2.y); float t=fract(uv2.x+uT*(.006+.008*g)); float f=g*6.283+uT*.06*(R-.5); vec3 c=position+axis.xyz*t+vec3(cos(f),sin(f*1.7+uT*.1)*.6,sin(f))*sqrt(R)*axis.w*.75;
  vec3 ri=vec3(view[0][0],view[1][0],view[2][0]),up=vec3(view[0][1],view[1][1],view[2][1]); float z=.010+.014*g*g; vec3 q=c+(ri*uv.x+up*uv.y)*z; vU=uv; vP=q; vA=smoothstep(0.,.12,t)*smoothstep(1.,.75,t)*(1.-R*.6)*(.55+.45*sin(uT*(.5+g)+g*40.)); gl_Position=viewProjection*vec4(q,1.); }`,
    `precision highp float; varying vec2 vU; varying float vA; varying vec3 vP; uniform vec3 uCol; ${FX_FOG} void main(){ float a=pow(max(1.-length(vU),0.),1.5)*vA*smoothstep(.6,2.,distance(vP,uCam)); gl_FragColor=vec4(uCol*a,0.); }`, { attributes: ['uv', 'uv2', 'axis'], uniforms: ['uCol'], blend: 'add' }); m.alphaMode = Constants.ALPHA_ONEONE; m.setColor3('uCol', color);
  const q = new Mesh('dgBeamDust', bag.stage.scene), d = new VertexData(); d.positions = p; d.uvs = u; d.uvs2 = v; d.indices = ix; d.applyToMesh(q); q.setVerticesData('axis', w, false, 4); q.material = m; q.alwaysSelectAsActiveMesh = true; q.isPickable = false; q.alphaIndex = 36; bag.add(q); return q;
}
