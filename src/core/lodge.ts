import { RECRUITS } from './recruits';
import type { Circle, FloorId, NpcSpawn, V2 } from './types';

/**
 * The guild's own ground on every floor: a yard with a fire and, along its far side, an open-fronted lodge.
 * Everything is measured from the middle of the yard; the lodge looks towards +z, where the village lies.
 */
export interface Lodge { x: number; z: number; r: number; name: string; /** Width, depth and middle of the building. */ w: number; d: number; cz: number; board: V2 }
const lodge = (x: number, z: number, r: number, name: string): Lodge => { const w = r * 0.62 + 1.4, d = 2.2 + (r - 5) * 0.25, cz = -(r - d / 2 - 0.1); return { x, z, r, name, w, d, cz, board: { x: x + w / 2 + 0.8, z: z + cz + d / 2 + 0.5 } }; };
export const LODGES: Record<FloorId, Lodge> = { 1: lodge(-118, -76, 7.5, 'Hollowbrook Guildhouse'), 22: lodge(-79, -92, 5, 'Fernmere Guildhouse'), 41: lodge(-79, -89.5, 5.5, 'Netherstrand Guildhouse'), 75: lodge(-81.5, -70.5, 5.5, 'Candlewick Guildhouse') };
/** Who waits where: angle round the fire and share of the yard's radius. */
const SPOTS: Record<string, [number, number]> = { hadric: [-1.5, 0.5], maelle: [-0.72, 0.6], rook: [0.72, 0.6], sorrel: [1.3, 0.64], corvane: [1.92, 0.48], isaura: [-2.2, 0.48] };
export const atLodge = (f: FloorId, x: number, z: number, more = 0): boolean => Math.hypot(x - LODGES[f].x, z - LODGES[f].z) < LODGES[f].r + more;
/** Metres outside the yard and the building, for everything that grows. */
export function yardD(f: FloorId, x: number, z: number): number { const L = LODGES[f], dx = x - L.x, dz = z - L.z; return Math.min(Math.hypot(dx, dz) - L.r * 0.8, Math.max(Math.abs(dx) - L.w / 2 - 0.5, Math.abs(dz - L.cz) - L.d / 2 - 0.5)); }
export function lodgePeople(f: FloorId): NpcSpawn[] {
  const L = LODGES[f]; return RECRUITS.map((q) => { const [a, k] = SPOTS[q.id], x = Math.sin(a) * k * L.r, z = Math.cos(a) * k * L.r; return { archetype: 'townsfolk', name: q.name, x: L.x + x, z: L.z + z, yaw: Math.atan2(-x, -z + 0.5), look: q.look }; });
}
export const DUMMIES = (L: Lodge): V2[] => [-0.35, 0.12].map((k) => ({ x: L.x - L.r * 0.93, z: L.z + L.r * k }));
export const POLES = (L: Lodge): V2[] => [-1, 1].map((s) => ({ x: L.x + s * L.r * 0.56, z: L.z + L.r * 0.84 }));
export function lodgeColliders(f: FloorId): Circle[] {
  const L = LODGES[f], out: Circle[] = [{ x: L.x, z: L.z, r: 0.8 }, { x: L.board.x, z: L.board.z - 0.35, r: 0.5 }], R = L.d / 2, n = Math.ceil(L.w / R);
  for (let i = 0; i <= n; i++) out.push({ x: L.x - L.w / 2 + R * 0.8 + (L.w - R * 1.6) * (i / n), z: L.z + L.cz, r: R + 0.1 });
  for (const p of DUMMIES(L)) out.push({ ...p, r: 0.35 }); for (const p of POLES(L)) out.push({ ...p, r: 0.15 });
  return out;
}
