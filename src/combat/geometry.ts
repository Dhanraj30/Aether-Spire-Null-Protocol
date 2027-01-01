import { DUNGEON, FLOORS, HALL, SHRINE, inHall, LAYOUT } from '../core/data';
import { SKIES } from '../core/sky';
import type { Circle, FloorId, Telegraph, V2, ZoneId } from '../core/types';
import { GATE_HALF } from './tuning';

export const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const yawTo = (a: V2, b: V2): number => Math.atan2(b.x - a.x, b.z - a.z);
export const dist = (a: V2, b: V2): number => Math.hypot(a.x - b.x, a.z - b.z);
export function turnTo(from: number, to: number, max: number): number {
  return wrap(from + clamp(wrap(to - from), -max, max));
}

/** The damage test. Telegraphs are drawn from the same object, so what you see is what hits. */
export function inTelegraph(t: Telegraph, x: number, z: number): boolean {
  const dx = x - t.x, dz = z - t.z, d = Math.hypot(dx, dz);
  switch (t.shape) {
    case 'circle': return d <= t.radius;
    case 'ring': return d <= t.radius && d >= t.inner;
    case 'cone': return d <= t.radius && (d < 1e-6 || Math.abs(wrap(Math.atan2(dx, dz) - t.yaw)) <= t.angle / 2);
    case 'line': {
      const s = Math.sin(t.yaw), c = Math.cos(t.yaw), along = dx * s + dz * c;
      return along >= 0 && along <= t.length && Math.abs(dx * c - dz * s) <= t.width / 2;
    }
  }
}

type Region = { r: number; x: number; z: number } | { x0: number; x1: number; z0: number; z1: number };
const { town, field, arena } = LAYOUT;
const TOWN: Region = { ...town };
const FIELD: Region = { x0: -field.halfW, x1: field.halfW, z0: field.z0 - 2, z1: field.z1 };
const GATE: Region = { x0: -GATE_HALF, x1: GATE_HALF, z0: field.z1 - 2, z1: -arena.r + 3 };
const ARENA: Region = { ...arena };
/** Mobs keep clear of the town circle, whose edge reaches z = -54. */
const MOB_FIELD: Region = { x0: -field.halfW, x1: field.halfW, z0: town.z + town.r + 0.2, z1: field.z1 };

export type AreaId = 'all' | 'arena' | 'mobs';
export const AREAS: Record<AreaId, readonly Region[]> = { all: [], arena: [ARENA], mobs: [] };
/** Each floor has its own open country. The simulation calls this when it starts on a floor. */
const DEEP: Region[] = [DUNGEON.hall, DUNGEON.gallery, DUNGEON.secret, DUNGEON.vault, ...DUNGEON.ways], CHAMBER: Region = { x: SHRINE.x, z: SHRINE.z, r: SHRINE.r }, ROOM: Region = { x0: HALL.x0, x1: HALL.x1, z0: HALL.z0, z1: HALL.z1 };
/** With the gate shut, the arena cannot be reached on foot. */
export function useFloor(floor: FloorId, gate = true): void {
  const w = FLOORS[floor].wilds;
  AREAS.all = [TOWN, FIELD, ...(gate ? [GATE] : []), ARENA, ...w, ...(SKIES[floor]?.isles ?? []), ...DEEP, CHAMBER, ROOM];
  AREAS.mobs = [MOB_FIELD, ...w, ...DEEP];
}
export const underground = (x: number): boolean => x > DUNGEON.x;
useFloor(1);
/** Corners of the walkable world. */
export function bounds(deep: boolean): { x0: number; x1: number; z0: number; z1: number } {
  const b = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
  for (const r of AREAS.all) {
    if ((r === ROOM || r === CHAMBER || DEEP.includes(r)) !== deep) continue;
    const [x0, x1, z0, z1] = 'r' in r ? [r.x - r.r, r.x + r.r, r.z - r.r, r.z + r.r] : [r.x0, r.x1, r.z0, r.z1];
    b.x0 = Math.min(b.x0, x0); b.x1 = Math.max(b.x1, x1); b.z0 = Math.min(b.z0, z0); b.z1 = Math.max(b.z1, z1);
  }
  return b;
}

/** Nearest point of the area to p, keeping `margin` from its edge. Writes into p. */
export function clampToArea(p: V2, area: AreaId, margin: number): void {
  let best = Infinity, bx = p.x, bz = p.z;
  for (const r of AREAS[area]) {
    let x: number, z: number;
    if ('r' in r) {
      const dx = p.x - r.x, dz = p.z - r.z, d = Math.hypot(dx, dz), m = r.r - margin;
      if (d <= m) return;
      x = r.x + (dx / d) * m; z = r.z + (dz / d) * m;
    } else {
      // The ends of the gate and the passages lie inside the neighbouring regions, so only their sides need the margin.
      const mz = r === GATE || DUNGEON.ways.includes(r) ? 0 : margin, mx = r === DUNGEON.ways[1] ? 0 : margin;
      x = clamp(p.x, r.x0 + mx, r.x1 - mx);
      z = clamp(p.z, r.z0 + (r === DUNGEON.ways[1] ? margin : mz), r.z1 - (r === DUNGEON.ways[1] ? margin : mz));
      if (x === p.x && z === p.z) return;
    }
    const d = (x - p.x) ** 2 + (z - p.z) ** 2;
    if (d < best) { best = d; bx = x; bz = z; }
  }
  p.x = bx; p.z = bz;
}
export function isWalkable(x: number, z: number, margin = 0): boolean {
  const p = { x, z }; clampToArea(p, 'all', margin);
  return Math.abs(p.x - x) < 1e-6 && Math.abs(p.z - z) < 1e-6;
}
export function zoneAt(x: number, z: number): ZoneId {
  if (z >= LAYOUT.gateZ && Math.abs(x) < 24 && !underground(x)) return 'arena';
  return inHall(x, z) || Math.hypot(x - town.x, z - town.z) <= town.r ? 'town' : 'field';
}
export function pushOut(p: V2, r: number, c: Circle): void {
  const dx = p.x - c.x, dz = p.z - c.z, min = c.r + r, d = Math.hypot(dx, dz);
  if (d >= min) return;
  if (d < 1e-5) { p.x += min; return; }
  p.x = c.x + (dx / d) * min; p.z = c.z + (dz / d) * min;
}
