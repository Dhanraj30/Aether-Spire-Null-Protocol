import { Color3 } from '@babylonjs/core';
import type { ActorView } from '../actors/types';
import { groundAt } from '../core/height';
import type { Entity, SimState } from '../core/types';
import { A, Arcs } from './arcs';
import type { Fx } from './fx';
import { G, Ground } from './ground';
import { paintOf, type Paint, type RGB } from './paint';
import { K, Sprites } from './sprites';

const WHITE: RGB = [1, 1, 1], AMBER: RGB = [1, 0.56, 0.16], EMBER: RGB = [1, 0.26, 0.08], AZURE: RGB = [0.28, 0.6, 1], ICE: RGB = [0.3, 0.82, 1], TEAL: RGB = [0.12, 0.95, 0.72], VIOLET: RGB = [0.58, 0.3, 1], ROSE: RGB = [1, 0.22, 0.62], CYAN: RGB = [0.16, 0.8, 1], DEEP: RGB = [0.14, 0.26, 1], GOLD: RGB = [1, 0.7, 0.24], CRIMSON: RGB = [1, 0.16, 0.22], LEAF: RGB = [0.4, 1, 0.5], SUN: RGB = [0.95, 1, 0.45];
/** How a skill looks. c, d: edge and inside of its arcs (null = the blade's own colour); size, wide, life of an arc; body: light on the fighter. */
interface Style { c: RGB | null; d: RGB | null; size: number; wide: number; life: number; span: number; body: string | null; rest: number }
const BASIC: Style = { c: null, d: null, size: 1.08, wide: 0.52, life: 0.36, span: 2.5, body: null, rest: 0.16 };
const STYLE: Record<string, Style> = {
  basic: BASIC,
  heavy: { c: AMBER, d: EMBER, size: 1.4, wide: 0.72, life: 0.55, span: 2.9, body: '#4a2206', rest: 0.22 },
  slash: { c: ICE, d: AZURE, size: 1.22, wide: 0.5, life: 0.42, span: 2.7, body: '#0c264a', rest: 0.16 },
  zed: { c: TEAL, d: CYAN, size: 1.3, wide: 0.5, life: 0.62, span: 3, body: '#083428', rest: 0.13 },
  circle: { c: ICE, d: CYAN, size: 1, wide: 0.35, life: 0.35, span: 2.4, body: '#12343f', rest: 0.2 },
  cross: { c: CYAN, d: DEEP, size: 1.2, wide: 0.52, life: 0.42, span: 2.8, body: '#261040', rest: 0.11 },
  burst: { c: ICE, d: VIOLET, size: 1.35, wide: 0.55, life: 0.45, span: 3, body: '#182250', rest: 0.15 },
};
const FINISH: Style = { c: GOLD, d: AMBER, size: 1.35, wide: 0.6, life: 0.6, span: 3, body: '#4a340c', rest: 0.2 };
const PARTNER: Style = { c: GOLD, d: CRIMSON, size: 1.1, wide: 0.5, life: 0.36, span: 2.5, body: null, rest: 0.16 };
const FOE: Style = { ...BASIC, rest: 0.3 };
/** The three crossing arcs of the Tri-Arc each have a colour of their own. */
const THREE: [RGB, RGB][] = [[TEAL, CYAN], [AZURE, DEEP], [VIOLET, ROSE]];
const hues = new Map<string, [RGB, RGB]>();
/** Edge and inside colour for a blade: pure, with the grey taken out. */
function hue(hex: string): [RGB, RGB] {
  let h = hues.get(hex); if (h) return h; const c = Color3.FromHexString(hex), m = Math.min(c.r, c.g, c.b) * 0.7; const a: RGB = [c.r - m, c.g - m, c.b - m]; h = [a, [a[0] * 0.7, a[1] * 0.55, Math.min(1, a[2] * 0.9 + 0.1)]]; hues.set(hex, h); return h;
}
/** Strokes of one chain change their accent, never their hand. */
const tint = (p: Paint, n: number): [RGB, RGB] => (p.n > 1 ? [p.edge, p.body] : p.id === 'ink' ? [n % 3 === 2 ? [1, 0.6, 0.86] : p.edge, n % 3 === 1 ? [0.3, 0.08, 0.8] : p.body] : [n % 3 === 1 ? [1, 0.9, 0.62] : p.edge, n % 3 === 2 ? [1, 0.26, 0.05] : p.body]);
interface Track { id: number; blade: number; x: number; y: number; z: number; rest: number; seen: number; count: number }
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** What every move looks like. Arcs follow the real path of the blade; the rest is timed to the blows of each skill. */
export class Moves {
  private track: Track[] = []; private frame = 0; private was = ''; private seq = -1; private at = 0; private seqB = -1; private embers = 0; private ex = 0; private ey = 0; private ez = 0; private spit = 0;
  constructor(private fx: Fx, private arcs: Arcs, private ground: Ground, private sp: Sprites) { for (let i = 0; i < 8; i++) this.track.push({ id: -1, blade: 0, x: 0, y: 0, z: 0, rest: 0, seen: -9, count: 0 }); }

  update(s: SimState, dt: number, rich: boolean, near: boolean): void {
    this.frame++; this.spit -= dt;
    this.lead(s, dt, rich, near); this.mate(s.partner, rich);
    if (dt <= 0) return;
    for (const e of s.entities) { if (!e.alive || e.kind === 'npc') continue; const a = e.action.name; if (a !== 'skill' && a !== 'attack' && a !== 'dash') continue; const v = this.fx.view(e.id); if (v) this.swing(e, v, dt, rich, near); }
  }

  /** Watches a blade and lays a crescent along each fast sweep. */
  private swing(e: Entity, v: ActorView, dt: number, rich: boolean, near: boolean): void {
    const bl = v.blades(), me = e.kind === 'player', id = e.action.variant ?? '';
    for (let b = 0; b < bl.length; b++) {
      const T = bl[b].tip, B = bl[b].base; let t: Track | null = null, old = this.track[0]; for (const q of this.track) { if (q.id === e.id && q.blade === b) { t = q; break; } if (q.seen < old.seen) old = q; }
      if (!t) { t = old; t.id = e.id; t.blade = b; t.seen = -9; }
      const fresh = t.seen < this.frame - 2; if (fresh) { t.rest = 0; t.count = 0; } t.seen = this.frame; t.rest -= dt;
      const dx = T.x - t.x, dy = T.y - t.y, dz = T.z - t.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz), speed = fresh ? 0 : d / dt; t.x = T.x; t.y = T.y; t.z = T.z;
      const pt = paintOf(e), st = me || pt ? (id.startsWith('finish') ? FINISH : STYLE[id] ?? BASIC) : e.kind === 'partner' ? PARTNER : FOE, own = hue(bl[b].color);
      let c = st.c ?? own[0], g = st.d ?? own[1]; if (pt) { const q = tint(pt, t.count); c = q[0]; g = q[1]; } else if (id === 'cross' && b === 1) { c = ROSE; g = VIOLET; } else if (me && id === 'zed') { const q = THREE[t.count % 3]; c = q[0]; g = q[1]; } else if (me && id === 'burst' && t.count % 2) { c = VIOLET; g = ROSE; }
      if (pt?.who === 'lyra' && !near && e.action.name === 'skill') this.great(B, T, id === 'basic' ? 0.8 : id === 'heavy' || id === 'burst' || id === 'sky' || id.startsWith('finish') ? 1.25 : 1);
      else if (me && !near) this.sp.line(K.blade, B.x, B.y, B.z, T.x + (T.x - B.x) * 0.12, T.y + (T.y - B.y) * 0.12, T.z + (T.z - B.z) * 0.12, 0.13, c[0], c[1], c[2], 0.75);
      if (speed < 5 || speed > 90) continue;
      // Sparks and motes thrown off the point.
      if (rich && e.kind !== 'mob' && !near) for (let i = 0; i < (me ? 2 : 1); i++) { const f = Math.random(), q = rnd(0.12, 0.3); this.fx.throw_(i ? K.chip : K.spark, T.x - dx * f, T.y - dy * f - groundAt(T.x, T.z), T.z - dz * f, dx / dt * q + rnd(-1, 1), dy / dt * q + rnd(-0.6, 1.2), dz / dt * q + rnd(-1, 1), rnd(0.2, 0.5), i ? rnd(0.012, 0.032) : rnd(0.008, 0.017), i ? 0.8 : rnd(6, 13), i ? (pt ? pt.hot : c) : WHITE, 1.7, i ? 1 : 4, 1.6, false, i ? rnd(-8, 8) : 0); }
      if (speed < 9 || t.rest > 0) continue; t.rest = st.rest;
      const gy = groundAt(e.x, e.z) + (e.air ?? 0), cy = Math.min(1.15, v.height * 0.58) * (e.size ?? 1); let rx = T.x - e.x, ry = T.y - gy - cy, rz = T.z - e.z; const R = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1; rx /= R; ry /= R; rz /= R;
      const along = (dx * rx + dy * ry + dz * rz); let fx = dx - rx * along, fy = dy - ry * along, fz = dz - rz * along; const F = Math.sqrt(fx * fx + fy * fy + fz * fz); if (F < d * 0.45) continue; fx /= F; fy /= F; fz /= F; // a thrust draws no arc
      const big = id === '' || id === 'basic' ? 1 : 1.18, a = this.arcs.add(pt ? (pt.id === 'ink' ? A.ink : A.flame) : A.slash, e, 0, cy, 0, Math.max(0.95, R) * st.size * (pt ? big : 1), pt ? (pt.id === 'flame' ? Math.min(0.8, st.wide * 1.3) : st.wide) : st.wide, st.life * (pt ? 1.6 : 1), c, g, (me ? 1 : 0.8) * (near ? 0.4 : 1)); a.rx = rx; a.ry = ry; a.rz = rz; a.fx = fx; a.fy = fy; a.fz = fz; a.a0 = -0.6; a.span = st.span; if (pt) a.turn = pt.n; t.count++;
      if (pt && rich && !near) this.fling(pt, T.x, T.y - groundAt(T.x, T.z), T.z, dx / d, dy / d, dz / d, id === 'basic' || !me ? 2 : 4);
      if (me && rich && id !== 'basic' && !near) { const q = this.arcs.add(A.slash, e, 0, cy, 0, Math.max(0.95, R) * st.size * (pt ? 1.34 : 1.22), 0.2, st.life * (pt ? 1.2 : 0.8), pt ? pt.edge : c, pt ? pt.hot : g, 0.6, 0.03); q.rx = rx; q.ry = ry; q.rz = rz; q.fx = fx; q.fy = fy; q.fz = fz; q.a0 = -0.4; q.span = st.span * 0.86; }
      if (me && !near) { this.ground.add(G.pool, e.x, e.z, 1.5, 2.1, 0.3, ...(pt ? pt.hot : c), 0.26); if (st.body) v.flash(pt ? pt.flash : st.body, 0.28); }
    }
  }

  /** The played character: start, blows and end of a skill. */
  private lead(s: SimState, dt: number, rich: boolean, near: boolean): void {
    const p = s.player, a = p.action, id = a.name === 'skill' ? a.variant ?? '' : '', bl = this.fx.view(p.id)?.blades();
    if (id && bl?.length) { const T = bl[0].tip, B = bl[0].base; this.ex = (T.x + B.x) / 2; this.ey = (T.y + B.y) / 2; this.ez = (T.z + B.z) / 2; }
    if (id && a.seq !== this.seq) { this.seq = a.seq; this.at = 0; this.was = id; this.start(p, id, a.dur, rich, near); }
    if (!id) { if (this.was && this.was !== 'basic' && !near) this.embers = rich ? 0.45 : 0; this.was = ''; }
    else { const now = a.t / a.dur; this.beats(p, id, this.at, now, rich, near); this.at = now; }
    // The blade cools: glowing flakes rise from where it was.
    if (this.embers > 0 && dt > 0) { this.embers -= dt; if (this.spit <= 0) { this.spit = 0.03; const T = bl?.[0]?.tip, B = bl?.[0]?.base, f = Math.random(), x = T && B ? B.x + (T.x - B.x) * f : this.ex, y = T && B ? B.y + (T.y - B.y) * f : this.ey, z = T && B ? B.z + (T.z - B.z) * f : this.ez, c = paintOf(p)?.hot ?? CYAN; this.fx.throw_(K.chip, x, y - groundAt(x, z), z, rnd(-0.4, 0.4), rnd(0.3, 1.1), rnd(-0.4, 0.4), rnd(0.5, 1.1), rnd(0.012, 0.03), 0.8, c, 1.7, -0.4, 0.8, false, rnd(-5, 5)); } }
  }
  private last = 'basic';

  private start(p: Entity, id: string, dur: number, rich: boolean, near: boolean): void {
    this.last = id; if (id === 'basic') return; const st = STYLE[id] ?? FINISH, pt = paintOf(p), c = pt?.hot ?? st.c ?? CYAN, d = pt?.trail ?? st.d ?? CYAN, ICE = pt?.edge ?? AZURE, VIOLET = pt?.trail ?? ROSE, CY = pt?.hot ?? CYAN, k = near ? 0.4 : 1, { x, z } = p;
    this.ground.add(G.pool, x, z, 1.2, 2.6, Math.min(0.9, dur + 0.1), ...c, 0.38 * k); if (st.body) this.fx.view(p.id)?.flash(pt?.flash ?? st.body, 0.4);
    const w = this.arcs.add(A.swirl, p, 0, 0.13, 0, 0.9, 0.6, dur + 0.35, c, d, 0.75 * k); w.r1 = id === 'circle' ? 1.35 : 1.75; w.turn = id === 'heavy' ? 1.4 : 2.6;
    if (rich && !near) for (let i = 0; i < 12; i++) { const a = i * 0.524 + Math.random() * 0.4, r = rnd(0.9, 1.4); this.fx.throw_(K.chip, x + Math.cos(a) * r, rnd(0.05, 0.4), z + Math.sin(a) * r, -Math.cos(a) * r * 2 - Math.sin(a) * 1.6, rnd(1.2, 2.8), -Math.sin(a) * r * 2 + Math.cos(a) * 1.6, rnd(0.3, 0.55), rnd(0.014, 0.034), 0.8, i % 3 ? c : WHITE, 1.7, 0, 1.4, false, rnd(-6, 6)); }
    if (id === 'circle') this.hoop(p, 1.02, 1.12, 0.46, 0.95, 0.85, ICE, CY, k);
    if (id === 'cross') { const q = this.arcs.add(A.swirl, p, 0, 0.16, 0, 1.4, 0.45, dur + 0.3, CY, VIOLET, 0.8 * k); q.r1 = 2.5; q.turn = -2.8; this.ground.add(G.rune, x, z, 1, 2.6, dur, ...VIOLET, 0.6); }
    if (id === 'burst') { // everything runs inwards first
      const q = this.arcs.add(A.swirl, p, 0, 0.16, 0, 3.6, 0.5, 0.34, ICE, VIOLET, k); q.r1 = 0.7; q.turn = 3; const h = this.arcs.add(A.swirl, p, 0, 1.15, 0, 2.4, 0.5, 0.3, VIOLET, ICE, 0.8 * k); h.r1 = 0.4; h.turn = 3;
      for (let i = 0; i < (rich ? 34 : 12); i++) { const a = Math.random() * 6.283, r = rnd(2, 3.8), y = rnd(0.1, 2.6), t = 0.24; this.fx.throw_(K.spark, x + Math.cos(a) * r, y, z + Math.sin(a) * r, -Math.cos(a) * r / t, (1.1 - y) / t, -Math.sin(a) * r / t, t, rnd(0.01, 0.022), rnd(10, 20), i % 3 ? ICE : VIOLET, 1.6, 0, 0); }
    }
  }

  /** Fires what belongs to each blow as the action passes it. */
  private beats(p: Entity, id: string, a: number, b: number, rich: boolean, near: boolean): void {
    const on = (t: number) => a < t && b >= t, k = near ? 0.4 : 1, fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), { x, z } = p, pt = paintOf(p), ICE = pt?.edge ?? CYAN, VIOLET = pt?.hot ?? ROSE, AZURE = pt?.trail ?? DEEP, TEAL = pt?.trail ?? CYAN, AMBER = pt?.hot ?? GOLD, EMBER = pt?.body ?? CRIMSON, ROSE2 = pt?.body ?? ROSE;
    if (pt?.id === 'ink' && id === 'heavy') { if (on(0.6)) this.draw(p, pt, rich, k); }
    else if (pt?.id === 'flame' && id === 'heavy') { if (on(0.6)) this.planted(pt, x + fx * 0.75, z + fz * 0.75, p.yaw, rich, k); }
    else if (id === 'heavy' && on(0.6)) { // the ground gives way
      const X = x + fx * 1.25, Z = z + fz * 1.25; this.ground.add(G.crack, X, Z, 1.9, 2.5, 1.7, ...AMBER, 1, p.yaw); this.ground.add(G.shock, X, Z, 0.4, 3.6, 0.55, ...AMBER, 0.75); this.ground.add(G.pool, X, Z, 1.6, 2.8, 0.5, ...EMBER, 0.45);
      this.ground.add(G.crack, X, Z, 1.1, 1.5, 1.9, ...GOLD, 1, p.yaw, 0.03);
      for (let i = 0; i < (rich ? 9 : 4); i++) { const q = i * 0.7 + Math.random() * 0.4, r = 0.35 + (i % 3) * 0.45; this.fx.throw_(K.comet, X + Math.cos(q) * r, 0.1, Z + Math.sin(q) * r, Math.cos(q) * 1.4, rnd(5, 9) - r * 2, Math.sin(q) * 1.4, rnd(0.3, 0.48), rnd(0.07, 0.13), rnd(5, 7), i % 2 ? AMBER : EMBER, 1.4 * k, 9, 1); }
      this.fx.dust(X, Z, rich ? 16 : 7, 0.9); this.fx.debris(X, Z, rich ? 16 : 6, 6); if (rich) for (let i = 0; i < 14; i++) { const q = Math.random() * 6.283, v = rnd(1.5, 4); this.fx.throw_(K.spark, X, 0.15, Z, Math.cos(q) * v, rnd(3, 8), Math.sin(q) * v, rnd(0.3, 0.65), rnd(0.01, 0.022), rnd(7, 14), i % 3 ? AMBER : GOLD, 1.8, 12, 0.6, true); }
    } else if (id === 'slash') { for (let i = 0; i < 2; i++) if (on(i ? 0.56 : 0.24)) this.meteor(p, i ? -1 : 1, rich, k); }
    else if (id === 'zed') { if (on(0.8)) { this.ground.add(G.shock, x, z, 0.4, 3, 0.45, ...TEAL, 0.6); if (rich) this.fx.motes(x, z, 14, 1.2, TEAL, 1.4); } }
    else if (id === 'burst') {
      for (let i = 0; i < 8; i++) { if (!on((i + 1) / 9)) continue; const h = i % 2, c = h ? VIOLET : ICE, d = h ? ROSE2 : AZURE;
        const q = this.arcs.add(pt ? (pt.id === 'ink' ? A.ink : A.flame) : A.slash, p, 0, 0.55 + (i % 4) * 0.42, 0, 1.9 + i * 0.17, pt ? 0.6 : 0.42, pt ? 0.85 : 0.55, pt ? pt.edge : c, pt ? pt.body : d, 0.9 * k), y = Math.random() * 6.283, tl = rnd(-0.35, 0.35), ct = Math.cos(tl); q.rx = Math.cos(y); q.ry = 0; q.rz = Math.sin(y); q.fx = -Math.sin(y) * ct * (h ? 1 : -1); q.fy = Math.sin(tl); q.fz = Math.cos(y) * ct * (h ? 1 : -1); q.span = 4.4; if (pt) q.turn = pt.n;
        if (i === 0) { this.ground.add(G.shock, x, z, 0.5, 7.5, 0.75, ...ICE, 0.55); this.ground.add(G.shock, x, z, 0.3, 5, 0.9, ...VIOLET, 0.55); this.ground.add(G.crack, x, z, 2.2, 3.4, 1.7, ...AZURE, 0.9); this.fx.put(K.bubble, x, 1.1, z, 0.5, 0.4, 4.4, AZURE, 0.6 * k); this.fx.fan(x, 1.1, z, rich ? 34 : 14, 12, ICE, VIOLET); this.fx.debris(x, z, rich ? 14 : 6, 6); }
        if (pt && (i === 0 || i === 7)) { if (pt.id === 'ink') this.splashes(pt, x, z, i ? 2.6 : 1.8, rich); else if (i) this.planted(pt, x + fx * 0.6, z + fz * 0.6, p.yaw, rich, k); else this.pyre(pt, x, z, 1.6, rich ? 14 : 6); }
        if (i === 3 || i === 7) { this.ground.add(G.shock, x, z, 0.6, i > 4 ? 6 : 4.4, 0.6, ...(h ? VIOLET : ICE), 0.5); if (rich) this.fx.fan(x, 1, z, 14, 11, VIOLET, WHITE); }
        // Splinters of light standing up round the fighter.
        if (rich) for (let j = 0; j < 2; j++) { const g = Math.random() * 6.283, r = rnd(1.4, 3); this.fx.throw_(K.comet, x + Math.cos(g) * r, 0.2, z + Math.sin(g) * r, 0, rnd(6, 10), 0, rnd(0.25, 0.4), rnd(0.05, 0.09), rnd(6, 10), j ? c : d, 1.2 * k, 6, 1); } }
    }
  }
  /** A falling star along the cut, crossing in front of the fighter. */
  private meteor(p: Entity, side: number, rich: boolean, k: number): void {
    const pt = paintOf(p), ICE = pt?.edge ?? CYAN, AZURE = pt?.hot ?? DEEP, fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), rx = fz * side, rz = -fx * side; const vx = rx * 11 + fx * 5, vy = -8.5, vz = rz * 11 + fz * 5, X = p.x + fx * 0.8 - rx * 1.9, Z = p.z + fz * 0.8 - rz * 1.9;
    this.fx.throw_(K.comet, X, 2.6, Z, vx, vy, vz, 0.27, 0.2, 7, ICE, 1.5 * k, 0, 0, false, 0, 1, 0.12); this.fx.throw_(K.comet, X, 2.6, Z, vx, vy, vz, 0.3, 0.42, 4.6, AZURE, 0.8 * k, 0, 0, false, 0, 0.7, 0.2);
    if (rich) for (let i = 0; i < 16; i++) { const f = Math.random() * 0.26; this.fx.throw_(i % 3 ? K.chip : K.star, X + vx * f, 2.6 + vy * f, Z + vz * f, vx * 0.12 + rnd(-0.8, 0.8), rnd(-0.6, 1), vz * 0.12 + rnd(-0.8, 0.8), 0.25 + f + rnd(0, 0.4), i % 3 ? rnd(0.014, 0.03) : rnd(0.05, 0.1), 0.9, i % 2 ? ICE : AZURE, 1.6, 1.5, 0.8, false, rnd(-6, 6)); }
    if (pt?.id === 'ink') this.ground.add(G.splash, p.x + fx * 1.7, p.z + fz * 1.7, 0.5, 1.3, 1.3, ...pt.hot, 0.95 * k); else if (pt) this.pyre(pt, p.x + fx * 1.7, p.z + fz * 1.7, 0.7, rich ? 7 : 3);
    this.ground.add(G.pool, p.x + fx * 1.4, p.z + fz * 1.4, 1.6, 2.6, 0.4, ...AZURE, 0.7);
  }
  /** Lyra's blade of light, drawn over the rapier: as long as her arm again and a hand wide. */
  private great(B: { x: number; y: number; z: number }, T: { x: number; y: number; z: number }, k: number): void {
    const far = 0.35 * k, back = 0.06; this.sp.line(K.lattice, B.x - (T.x - B.x) * back, B.y - (T.y - B.y) * back, B.z - (T.z - B.z) * back, T.x + (T.x - B.x) * far, T.y + (T.y - B.y) * far, T.z + (T.z - B.z) * far, 0.15 * k, 1, 0.42, 0.1, 0.95, 1.05, 1);
  }
  /** What flies off a fast blade: drops of paint, or rags of fire. */
  private fling(pt: Paint, x: number, y: number, z: number, dx: number, dy: number, dz: number, n: number): void {
    for (let i = 0; i < n; i++) { const v = rnd(3, 7); if (pt.id === 'ink') this.fx.throw_(K.splat, x, y, z, dx * v + rnd(-1, 1), dy * v + rnd(0, 1.6), dz * v + rnd(-1, 1), rnd(0.45, 0.85), rnd(0.05, 0.13), 1, i % 3 ? pt.hot : pt.trail, 1.15, 7, 1.2, false, 0, 1, rnd(0.02, 0.08));
      else this.fx.throw_(K.tongue, x, y, z, dx * v * 0.6, dy * v * 0.6 + rnd(0.6, 2), dz * v * 0.6, rnd(0.42, 0.72), rnd(0.07, 0.14), rnd(2, 3), i % 2 ? pt.body : pt.hot, 1.1, -2, 1.6, false, 0, 1, 0.02); }
  }
  /** Magenta on the floor and in the air around a point. */
  splashes(pt: Paint, x: number, z: number, r: number, rich: boolean): void {
    this.ground.add(G.splash, x, z, r * 0.4, r, 2.6, ...pt.hot, 0.95); this.ground.add(G.shock, x, z, 0.4, r * 1.9, 0.5, ...pt.edge, 0.6);
    for (let i = 0; i < (rich ? 20 : 7); i++) { const a = Math.random() * 6.283, v = rnd(1.5, 5); this.fx.throw_(K.splat, x, 0.2, z, Math.cos(a) * v, rnd(2, 6), Math.sin(a) * v, rnd(0.45, 0.95), rnd(0.06, 0.2), 1, i % 4 ? pt.hot : pt.trail, 1.15, 11, 0.8, true, 0, 1, rnd(0.03, 0.1)); }
  }
  /** A ring of fire standing up for a moment. */
  pyre(pt: Paint, x: number, z: number, r: number, n: number): void {
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + rnd(-0.2, 0.2), q = r * rnd(0.5, 1); this.fx.throw_(K.tongue, x + Math.cos(a) * q, 0.3, z + Math.sin(a) * q, Math.cos(a) * 0.9, rnd(2.5, 5.5), Math.sin(a) * 0.9, rnd(0.5, 0.95), rnd(0.16, 0.3), rnd(2.2, 3.2), i % 3 ? pt.body : pt.hot, 1.1, 3, 1.4, false, 0, 1, 0.05); }
  }
  /** Kael's heavy: one drawn cut. A line across the air, held for a moment, then the paint comes down. */
  private draw(p: Entity, pt: Paint, rich: boolean, k: number): void {
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), X = p.x + fx * 1.7, Z = p.z + fz * 1.7, y = 1.15 + (p.air ?? 0);
    const line = (w: number, l: number, h: number, c: RGB, life: number, tilt: number, delay = 0) => this.fx.cutLine(X, h, Z, fz, tilt, -fx, w, l, c, life, k, delay);
    line(0.16, 3.4, y, pt.trail, 0.5, 0.3); line(0.05, 3.9, y + 0.02, WHITE, 0.42, 0.3); line(0.06, 2.6, y - 0.1, pt.hot, 0.55, 0.36, 0.06);
    this.splashes(pt, X, Z, 1.7, rich); this.fx.rush(X, groundAt(X, Z) + y, Z, 0.55);
  }
  /** Lyra's heavy: the blade goes into the ground and the ground gives way. */
  planted(pt: Paint, x: number, z: number, yaw: number, rich: boolean, k: number): void {
    this.ground.add(G.crack, x, z, 2.2, 3, 2.3, ...pt.hot, 1, yaw); this.ground.add(G.crack, x, z, 1.2, 1.7, 2.6, ...pt.edge, 1, yaw + 0.3, 0.03); this.ground.add(G.shock, x, z, 0.4, 4.4, 0.55, ...pt.body, 0.8); this.ground.add(G.pool, x, z, 1.8, 3.2, 0.9, ...pt.hot, 0.6);
    this.pyre(pt, x, z, 1.1, rich ? 12 : 5); this.rocks(pt, x, z, rich ? 18 : 7, 6); this.fx.dust(x, z, rich ? 12 : 5, 1);
    // Splinters of light shoot up from the point of the blade.
    for (let i = 0; i < (rich ? 10 : 4); i++) { const a = Math.random() * 6.283, v = rnd(1.5, 4); this.fx.throw_(K.comet, x, 0.15, z, Math.cos(a) * v, rnd(4, 8), Math.sin(a) * v, rnd(0.2, 0.38), rnd(0.04, 0.09), rnd(6, 9), i % 2 ? pt.edge : pt.hot, 1.5 * k, 6, 1); }
  }
  /** Isaura's song: silk winding outwards round the banner. */
  silk(own: Entity | undefined, pt: Paint): void { if (!own) return; for (let i = 0; i < 4; i++) { const a = this.arcs.add(A.flame, own, 0, 0.5 + i * 0.45, 0, 1.3, 0.45, 1, pt.edge, pt.body, 1, i * 0.12), y = i * 1.7; a.r1 = 2.3; a.rx = Math.cos(y); a.ry = 0.12; a.rz = Math.sin(y); a.fx = -Math.sin(y); a.fy = 0.1; a.fz = Math.cos(y); a.span = 4.6; a.turn = pt.n; } }
  /** The banner follows her thrust: one long gold line with two ribbons turning round it. */
  streamer(pt: Paint, own: Entity, x: number, y: number, z: number, dx: number, dz: number): void {
    const X = (own.x + x) / 2 + dx * 0.5, Z = (own.z + z) / 2 + dz * 0.5; this.fx.cutLine(X, y, Z, dx, 0, dz, 0.1, 2.1, pt.body, 0.34); this.fx.cutLine(X, y, Z, dx, 0, dz, 0.035, 2.3, WHITE, 0.26);
    for (let i = 0; i < 2; i++) { const a = this.arcs.add(A.flame, null, x - dx * 0.4, y - 0.1, z - dz * 0.4, 0.5, 0.5, 0.55, pt.edge, pt.body, 1, i * 0.07), g = i * 3.14; a.r1 = 1.15; a.rx = dz * Math.cos(g); a.ry = Math.sin(g); a.rz = -dx * Math.cos(g); a.fx = -dz * Math.sin(g); a.fy = Math.cos(g); a.fz = dx * Math.sin(g); a.span = 4; a.turn = pt.n; }
  }
  /** Hadric's call: stone breaks out of the ground all round him. */
  wall(pt: Paint, x: number, z: number, rich: boolean): void { this.ground.add(G.crack, x, z, 2.4, 3.4, 2.2, ...pt.hot, 1); this.ground.add(G.shock, x, z, 0.5, 6, 0.8, ...pt.hot); const n = rich ? 26 : 10; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, r = rnd(1.1, 1.7); this.fx.throw_(K.rock, x + Math.cos(a) * r, 0.05, z + Math.sin(a) * r, Math.cos(a) * 0.6, rnd(4, 6.5), Math.sin(a) * 0.6, rnd(0.8, 1.15), rnd(0.13, 0.3), 1, pt.hot, 1, 12, 0.3, true, rnd(-4, 4), 1, 0.1); } this.fx.dust(x, z, rich ? 18 : 8, 1.4); }
  rocks(pt: Paint, x: number, z: number, n: number, v: number): void { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, q = rnd(0.15, 0.6) * v; this.fx.throw_(K.rock, x + Math.cos(a) * 0.5, 0.1, z + Math.sin(a) * 0.5, Math.cos(a) * q, rnd(0.45, 1.1) * v, Math.sin(a) * q, rnd(0.7, 1.25), rnd(0.05, 0.19), rnd(0.7, 1), pt.hot, 1, 12, 0.3, true, rnd(-9, 9), 1, 0.05); } }
  /** Standing hoop of runes; span below a full turn leaves it open at the back. */
  private hoop(own: Entity | null, r0: number, r1: number, high: number, y: number, life: number, c: RGB, d: RGB, alpha: number, yaw = 0, span = 6.2832): void {
    const a = this.arcs.add(A.band, own, 0, y, 0, r0, high, life, c, d, alpha); a.r1 = r1; a.span = span; a.turn = span < 6 ? 1 : 0; a.a0 = Math.PI / 2 - yaw - span / 2;
  }

  /** The partner rushes in and holds the front: gold and crimson. */
  private mate(m: Entity, rich: boolean): void {
    const a = m.action; if (a.seq === this.seqB) return; this.seqB = a.seq; const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw), { x, z } = m, pt = paintOf(m), GOLD = pt?.edge ?? AMBER, CRIMSON = pt?.hot ?? EMBER;
    if (a.name === 'dash') { for (let i = 0; i < 3; i++) this.fx.throw_(K.comet, x + fz * (i - 1) * 0.35, 0.7 + i * 0.35, z - fx * (i - 1) * 0.35, fx * 16, 0, fz * 16, 0.3, 0.16, 7, i === 1 ? GOLD : CRIMSON, 1.2, 0, 1); this.ground.add(G.pool, x, z, 1.4, 2.4, 0.5, ...GOLD, 0.5); this.fx.view(m.id)?.flash(pt?.flash ?? '#6a3a10', 0.6); }
    else if (a.name === 'parry' && a.dur > 0.8) { this.hoop(m, 1.15, 1.3, 1.25, 0.95, a.dur + 0.15, GOLD, CRIMSON, 1.2, m.yaw, 3.4); this.ground.add(G.shock, x, z, 0.4, 2.8, 0.5, ...GOLD, 0.7); const w = this.arcs.add(A.swirl, m, 0, 0.13, 0, 0.8, 0.55, a.dur, GOLD, CRIMSON, 0.7); w.r1 = 1.5; if (rich) this.fx.motes(x, z, 12, 0.8, GOLD, 1.3); }
  }
  parry(own: Entity | undefined, partner: boolean): void {
    if (!own) return; const pt = paintOf(own), c = pt?.edge ?? (partner ? GOLD : ICE), d = pt?.hot ?? (partner ? CRIMSON : CYAN); this.hoop(own, 0.9, 2.3, partner ? 1 : 0.5, 0.98, 0.5, c, d, 0.9); const w = this.arcs.add(A.swirl, own, 0, 0.14, 0, 0.8, 0.5, 0.6, c, d, 0.9); w.r1 = 2.6; w.turn = 1.6; this.ground.add(G.pool, own.x, own.z, 1.6, 3, 0.5, ...c, 0.5);
  }
  heal(p: Entity, rich: boolean): void {
    for (let i = 0; i < 3; i++) { const a = this.arcs.add(A.swirl, p, 0, 0.1, 0, 0.95, 0.35, 0.95, LEAF, SUN, 0.85, i * 0.16); a.r1 = 0.55; a.vy = 1.7; a.turn = i % 2 ? -2 : 2; } this.ground.add(G.pool, p.x, p.z, 0.9, 2, 1.1, ...LEAF, 0.45); this.fx.view(p.id)?.flash('#143a1c', 0.7); if (rich) this.fx.motes(p.x, p.z, 26, 0.8, LEAF, 1.2);
  }
  level(p: Entity, rich: boolean): void {
    for (let i = 0; i < 4; i++) { const a = this.arcs.add(A.swirl, p, 0, 0.15, 0, 1.5 - i * 0.12, 0.3, 1.5, GOLD, AMBER, 0.8, i * 0.2); a.r1 = 0.85; a.vy = 1.6; a.turn = 2.4; } this.hoop(p, 0.8, 1.5, 0.5, 1.0, 1.9, GOLD, AMBER, 0.9); this.ground.add(G.pool, p.x, p.z, 1.4, 3.4, 1.6, ...GOLD, 0.45); this.fx.view(p.id)?.flash('#4a320c', 1);
    if (rich) for (let i = 0; i < 8; i++) { const g = i * 0.785; this.fx.throw_(K.comet, p.x + Math.cos(g) * 1.2, 0.1, p.z + Math.sin(g) * 1.2, 0, 5, 0, 0.8, 0.06, 9, i % 2 ? GOLD : AMBER, 1.2, 1, 0.4); }
  }
}
