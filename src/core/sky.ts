import type { FloorId } from './types';

/** A floating island: walkable within r, drawn a little wider. y is the height of its middle. */
export interface Isle { id: string; x: number; z: number; r: number; y: number; seed: number }
/** A column of rising wind. It carries a glider up to `top`. */
export interface Wind { x: number; z: number; r: number; top: number }
export interface Sky { name: string; isles: Isle[]; winds: Wind[]; /** Nobody glides out of this box. */ x0: number; x1: number; z0: number; z1: number }

export const SKIES: Partial<Record<FloorId, Sky>> = {
  1: {
    name: 'The Drift Isles', x0: -215, x1: -40, z0: -62, z1: 66,
    isles: [
      { id: 'colonnade', x: -50, z: -12, r: 7.5, y: 0, seed: 5 },
      { id: 'orchard', x: -82, z: 5, r: 9, y: 5, seed: 26 },
      { id: 'bells', x: -116, z: -1, r: 8, y: 2, seed: 11 },
      { id: 'spring', x: -150, z: 7, r: 8, y: 3, seed: 41 },
      // Only the strong wind of the orchard reaches this one.
      { id: 'nest', x: -102, z: 40, r: 6.5, y: 15, seed: 17 },
    ],
    winds: [
      { x: -63, z: -51, r: 2.4, top: 15 }, { x: -152.5, z: -32, r: 2.4, top: 17 },
      { x: -46.5, z: -8.5, r: 2, top: 15 }, { x: -87, z: 9, r: 2.4, top: 26 }, { x: -112, z: 2.6, r: 2, top: 17 }, { x: -154, z: 10.5, r: 2, top: 17 }, { x: -99, z: 36.8, r: 1.8, top: 24 },
    ],
  },
};

const TAU = Math.PI * 2;
/** How far the grass of an isle reaches in direction a. Always past the walkable circle. */
export const isleRim = (q: Isle, a: number): number => q.r + 1.1 + 0.55 * Math.sin(a * 3 + q.seed) + 0.35 * Math.sin(a * 5 + q.seed * 2.3) + 0.2 * Math.sin(a * 9 + q.seed * 0.7);
/** Height of its turf: a low dome with a soft swell, rounding off at the rim. */
export function isleTop(q: Isle, x: number, z: number): number {
  const dx = x - q.x, dz = z - q.z, k = Math.hypot(dx, dz) / q.r;
  return q.y + 0.5 * (1 - k * k) + 0.14 * Math.sin(dx * 0.55 + q.seed) * Math.cos(dz * 0.6 + q.seed * 1.7) * Math.max(0, 1 - k * 0.7);
}
export function isleAt(floor: FloorId, x: number, z: number): Isle | null {
  for (const q of SKIES[floor]?.isles ?? []) { const d = Math.hypot(x - q.x, z - q.z); if (d < q.r || (d < q.r + 2.3 && d < isleRim(q, (Math.atan2(x - q.x, z - q.z) + TAU) % TAU))) return q; }
  return null;
}
export function windAt(floor: FloorId, x: number, z: number): Wind | null {
  for (const w of SKIES[floor]?.winds ?? []) if (Math.hypot(x - w.x, z - w.z) < w.r) return w;
  return null;
}
