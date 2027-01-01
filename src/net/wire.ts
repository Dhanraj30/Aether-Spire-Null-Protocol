import type { ActionName, Entity, Projectile, SkillId, Telegraph, TelegraphShape } from '../core/types';

/**
 * What travels between friends, as short arrays. Everything that arrives was written by somebody else's computer,
 * so each reader returns null for anything that is not exactly right, and keeps numbers within sensible limits.
 */
export const ACTIONS: ActionName[] = ['idle', 'move', 'jump', 'dodge', 'hurt', 'stagger', 'death', 'recover', 'skill', 'parry', 'dash', 'windup', 'attack', 'phase', 'talk', 'work', 'heal', 'downed'];
const SHAPES: TelegraphShape[] = ['circle', 'ring', 'cone', 'line'], SKILLS: SkillId[] = ['basic', 'heavy', 'slash', 'zed', 'circle', 'cross', 'burst'];
export type Row = (number | string)[];
const r2 = (n: number | undefined) => Math.round((n ?? 0) * 100) / 100;
export const num = (v: unknown, lo: number, hi: number): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : null);
const FAR = 2000;

/** One body: where it is and what it is doing. `who`: 0 Kael, 1 Lyra; for monsters their place in the list. */
export interface Body { who: number; x: number; z: number; yaw: number; hp: number; maxHp: number; flags: number; air: number; bank: number; dive: number; phase: number; seq: number; act: ActionName; t: number; dur: number; variant?: string }
export const packBody = (e: Entity, who: number, flags: number): Row => [who, r2(e.x), r2(e.z), r2(e.yaw), Math.round(e.hp), Math.round(e.maxHp), flags, r2(e.air), r2(e.bank), r2(e.dive), e.phase, e.action.seq, ACTIONS.indexOf(e.action.name), r2(e.action.t), r2(e.action.dur), e.action.variant ?? ''];
const LIMITS: [number, number][] = [[0, 200], [-FAR, FAR], [-FAR, FAR], [-7, 7], [0, 1e6], [1, 1e6], [0, 1023], [-50, 500], [-2, 2], [-2, 2], [0, 9], [0, 1e9], [0, ACTIONS.length - 1], [0, 1e5], [0, 1e4]];
export function readBody(v: unknown): Body | null {
  if (!Array.isArray(v) || v.length !== LIMITS.length + 1) return null;
  const n: number[] = []; for (let i = 0; i < LIMITS.length; i++) { const q = num(v[i], ...LIMITS[i]); if (q === null) return null; n.push(q); }
  const variant = v[LIMITS.length]; if (typeof variant !== 'string' || !/^[a-zA-Z-]{0,24}$/.test(variant) || !Number.isInteger(n[12]) || !Number.isInteger(n[0])) return null;
  return { who: n[0], x: n[1], z: n[2], yaw: n[3], hp: n[4], maxHp: n[5], flags: n[6], air: n[7], bank: n[8], dive: n[9], phase: n[10], seq: n[11], act: ACTIONS[n[12]], t: n[13], dur: Math.max(0.01, n[14]), variant: variant || undefined };
}
export const packMark = (t: Telegraph): Row => [t.id, SHAPES.indexOf(t.shape), r2(t.x), r2(t.z), r2(t.yaw), r2(t.radius), r2(t.inner), r2(t.angle), r2(t.width), r2(t.length), r2(t.t), r2(t.dur)];
export function readMark(v: unknown): Telegraph | null {
  const lim: [number, number][] = [[0, 1e9], [0, 3], [-FAR, FAR], [-FAR, FAR], [-7, 7], [0, 60], [0, 60], [0, 7], [0, 60], [0, 80], [0, 60], [0, 60]]; if (!Array.isArray(v) || v.length !== lim.length) return null;
  const n: number[] = []; for (let i = 0; i < lim.length; i++) { const q = num(v[i], ...lim[i]); if (q === null) return null; n.push(q); } if (!SHAPES[n[1]]) return null;
  return { id: n[0], shape: SHAPES[n[1]], x: n[2], z: n[3], yaw: n[4], radius: n[5], inner: n[6], angle: n[7], width: n[8], length: n[9], t: n[10], dur: n[11] };
}
export const packShot = (p: Projectile): Row => [p.id, r2(p.x), r2(p.y), r2(p.z), r2(p.r), p.kind === 'nova' ? 1 : 0];
export function readShot(v: unknown): Projectile | null {
  if (!Array.isArray(v) || v.length !== 6) return null; const n = v.map((q, i) => num(q, i === 0 || i > 3 ? 0 : -FAR, i === 0 ? 1e9 : FAR)); if (n.includes(null)) return null;
  return { id: n[0]!, x: n[1]!, y: n[2]!, z: n[3]!, r: Math.min(3, n[4]!), kind: n[5] ? 'nova' : 'spit' };
}
/** At most `max` good ones; the rest is dropped. */
export function readAll<T>(v: unknown, f: (q: unknown) => T | null, max: number): T[] { const out: T[] = []; if (Array.isArray(v)) for (const q of v.slice(0, max)) { const r = f(q); if (r !== null) out.push(r); } return out; }

/** Things that happen once and must not be lost. `f` is a monster's place in the list; `slot` 0 the friend, 1 their partner. */
export type Deed =
  | { k: 'hit'; f: number; n: number; heavy: boolean; skill?: SkillId; slot: number }
  | { k: 'land'; f: number; n: number; heavy: boolean; tg: Telegraph; to?: string; slot?: number }
  | { k: 'parry'; f: number } | { k: 'stop'; f: number }
  | { k: 'finish'; done: boolean }
  | { k: 'wake'; x: number; z: number; r: number; boss: boolean };
export const packDeed = (d: Deed): unknown => (d.k === 'land' ? { ...d, tg: packMark(d.tg) } : d);
export function readDeed(v: unknown): Deed | null {
  if (!v || typeof v !== 'object') return null; const o = v as Record<string, unknown>, f = num(o.f, 0, 200), n = num(o.n, 0, 2000), slot = o.slot === undefined ? undefined : num(o.slot, 0, 1) ?? undefined;
  switch (o.k) {
    case 'hit': return f === null || n === null ? null : { k: 'hit', f, n, heavy: o.heavy === true, skill: SKILLS.find((s) => s === o.skill), slot: slot ?? 1 };
    case 'land': { const tg = readMark(o.tg); return f === null || n === null || !tg ? null : { k: 'land', f, n, heavy: o.heavy === true, tg, slot, to: typeof o.to === 'string' ? o.to.slice(0, 4) : undefined }; }
    case 'parry': case 'stop': return f === null ? null : { k: o.k, f };
    case 'finish': return { k: 'finish', done: o.done === true };
    case 'wake': { const x = num(o.x, -FAR, FAR), z = num(o.z, -FAR, FAR), r = num(o.r, 0, 60); return x === null || z === null || r === null ? null : { k: 'wake', x, z, r, boss: o.boss === true }; }
  }
  return null;
}
