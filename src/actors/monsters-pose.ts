import type { Entity } from '../core/types';
import { DEG, wrap } from './monsters-rig';
import { settleAll } from './inertia';
import { clamp } from './sculpt';

/** t: fraction of the action. s: seconds before the end instead, for snaps that land exactly when the hit lands. */
export interface Key<C extends string = string> { t?: number; s?: number; e?: 'io' | 'in' | 'out' | 'lin'; p: Partial<Record<C, number>> | 'stance' }
interface Compiled { t: number; s: number; e: string; v: Float32Array }
/**
 * Turns an entity's action into a flat vector of pose channels: keyframed clips per action (and per phase),
 * what is left of the previous pose and its speed dies away as an offset, so any action can interrupt any other without a pop or a stop.
 */
export class Poser<C extends string> {
  cur: Float32Array; private tgt: Float32Array; private off: Float32Array; private vel: Float32Array; private pace: Float32Array; private last: Float32Array; private rate = 20; private fresh = false; private seq = -1; private key = '';
  private idx: Record<C, number>; private ang: boolean[]; private st: Float32Array[] = []; private cache = new Map<string, Compiled[] | null>();
  constructor(chans: readonly C[], angles: ReadonlySet<C>, stances: Partial<Record<C, number>>[], private clips: Record<string, Key<C>[]>) {
    this.idx = Object.fromEntries(chans.map((c, i) => [c, i])) as Record<C, number>; this.ang = chans.map((c) => angles.has(c));
    const n = chans.length; this.cur = new Float32Array(n); this.tgt = new Float32Array(n); this.off = new Float32Array(n); this.vel = new Float32Array(n); this.pace = new Float32Array(n); this.last = new Float32Array(n);
    stances.forEach((s, i) => this.st.push(this.fill(i ? this.st[0] : new Float32Array(n), s))); this.cur.set(this.st[0]);
  }
  private fill(base: Float32Array, p: Partial<Record<C, number>>) { const v = new Float32Array(base); for (const k in p) { const i = this.idx[k as C]; v[i] = p[k as C]! * (this.ang[i] ? DEG : 1); } return v; }
  private clip(ph: number): Compiled[] | null {
    const id = this.key + '#' + ph; let c = this.cache.get(id); if (c !== undefined) return c;
    let src: Key<C>[] | undefined; for (let p = ph; p >= 1 && !src; p--) src = this.clips[`${p}/${this.key}`]; src ??= this.clips[this.key];
    const st = this.st[Math.min(ph, this.st.length) - 1]; let prev = st;
    c = src ? src.map((k) => { const v = k.p === 'stance' ? st : this.fill(prev, k.p); prev = v; return { t: k.t ?? -1, s: k.s ?? -1, e: k.e ?? 'io', v }; }) : null;
    this.cache.set(id, c); return c;
  }
  get(c: C) { return this.cur[this.idx[c]]; }
  private eval(e: Entity, out: Float32Array) {
    const st = this.st[Math.min(e.phase, this.st.length) - 1] ?? this.st[0], A = e.action, c = this.clip(e.phase); if (!c) { out.set(st); return; }
    const last = c[c.length - 1]; let snap = 0; for (const k of c) if (k.s > snap) snap = k.s;
    const S = Math.min(snap, A.dur * 0.8), q = snap ? S / snap : 0, body = A.dur - S, t = Math.min(A.t, A.dur), T = (k: Compiled) => (k.s >= 0 ? A.dur - k.s * q : k.t * body);
    if (t >= T(last)) { out.set(last.v); return; }
    let i = 0; while (i < c.length && T(c[i]) <= t) i++;
    const k1 = c[i], v0 = i ? c[i - 1].v : st, t0 = i ? T(c[i - 1]) : 0, x = clamp((t - t0) / Math.max(1e-4, T(k1) - t0));
    const f = k1.e === 'in' ? x * x * x : k1.e === 'out' ? 1 - (1 - x) ** 3 : k1.e === 'lin' ? x : x * x * (3 - 2 * x);
    for (let n = 0; n < out.length; n++) out[n] = v0[n] + (k1.v[n] - v0[n]) * f;
  }
  /** Returns the resolved action name. */
  update(e: Entity, dt: number, cut: boolean, alias?: (e: Entity, key: string) => string): string {
    const A = e.action; let name: string = A.name; if (!e.alive) name = 'death'; if (name === 'recover' || name === 'dodge') name = 'idle';
    let key = name === 'windup' || name === 'attack' ? `${name}:${A.variant}` : name; if (alias) key = alias(e, key);
    this.eval(e, this.tgt); const { off, vel, pace, last, tgt, cur, ang } = this, n = cur.length;
    if (A.seq !== this.seq || key !== this.key) {
      this.seq = A.seq; this.key = key; this.eval(e, tgt); this.fresh = !cut;
      for (let i = 0; i < n; i++) { const o = cur[i] + pace[i] * dt - tgt[i]; off[i] = cut ? 0 : ang[i] ? wrap(o) : o; vel[i] = 0; }
      this.rate = 5 / (name === 'attack' ? 0.07 : name === 'windup' ? 0.28 : A.name === 'recover' ? 0.75 : name === 'idle' || name === 'move' ? 0.45 : 0.16);
    } else {
      if (this.fresh && dt > 0) { this.fresh = false; for (let i = 0; i < n; i++) vel[i] = clamp(pace[i] - (tgt[i] - last[i]) / dt, -6, 6); }
      settleAll(off, vel, this.rate, dt);
    }
    last.set(tgt);
    for (let i = 0; i < n; i++) { const v = tgt[i] + off[i]; if (dt > 0) pace[i] = cut ? 0 : clamp((v - cur[i]) / dt, -10, 10); cur[i] = v; }
    return name;
  }
}
