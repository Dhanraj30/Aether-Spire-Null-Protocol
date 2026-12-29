import type { NavMesh, NavMeshQuery } from '@recast-navigation/core';
import type { Circle, V2 } from '../core/types';
import { bounds, isWalkable, underground } from './geometry';

export interface Nav {
  /** Writes the next corner on the way from -> to. When nothing is in the way that is `to` itself. */
  next(from: V2, to: V2, out: V2): V2;
  dispose(): void;
}

const CELL = 0.2;
/** Kept clear of obstacles, in cells: enough for every body smaller than a guardian. */
const CLEAR = 3;
/** Corners closer than this count as reached. */
const REACHED = 0.3;
const REACH = { x: 3, y: 2, z: 3 };

/** The walkable area minus obstacles as flat quads, one per run of free cells in each row. */
function floorMesh(colliders: Circle[], deep: boolean): { positions: number[]; indices: number[] } {
  const positions: number[] = [], indices: number[] = [];
  const b = bounds(deep), left = b.x0 - 1;
  const free = (x: number, z: number): boolean => isWalkable(x, z) && !colliders.some((c) => Math.hypot(x - c.x, z - c.z) < c.r);
  const cols = Math.ceil((b.x1 + 1 - left) / CELL), z0 = b.z0 - 1, rows = Math.ceil((b.z1 + 1 - z0) / CELL);
  for (let r = 0; r < rows; r++) {
    const z = z0 + r * CELL;
    let start = -1;
    for (let c = 0; c <= cols; c++) {
      const ok = c < cols && free(left + (c + 0.5) * CELL, z + CELL / 2);
      if (ok && start < 0) start = c;
      if (ok || start < 0) continue;
      const x0 = left + start * CELL, x1 = left + c * CELL, i = positions.length / 3;
      positions.push(x0, 0, z, x1, 0, z, x1, 0, z + CELL, x0, 0, z + CELL);
      indices.push(i, i + 2, i + 1, i, i + 3, i + 2);
      start = -1;
    }
  }
  return { positions, indices };
}

/** Loaded on demand, so the simulation can start before the WebAssembly arrives. */
export async function createNav(colliders: Circle[]): Promise<Nav> {
  const [core, gen] = await Promise.all([import('@recast-navigation/core'), import('@recast-navigation/generators')]);
  await core.init();
  // Two meshes, because the dungeon lies far from the floor and the gap between them would only cost time.
  const make = (deep: boolean): RecastNav => {
  const near = colliders.filter((c) => underground(c.x) === deep), { positions, indices } = floorMesh(near, deep);
  const built = gen.generateSoloNavMesh(positions, indices, {
    cs: CELL, ch: CELL, walkableRadius: CLEAR, walkableHeight: 8, walkableClimb: 1, minRegionArea: 20, maxSimplificationError: 0.8,
  });
  if (!built.success) throw new Error(`Navmesh: ${built.error}`);
  return new RecastNav(built.navMesh, new core.NavMeshQuery(built.navMesh));
  };
  const top = make(false), deep = make(true);
  return { next: (a, b, o) => (underground(a.x) ? deep : top).next(a, b, o), dispose() { top.dispose(); deep.dispose(); } };
}

class RecastNav implements Nav {
  private live = true;
  private a = { x: 0, y: 0, z: 0 };
  private b = { x: 0, y: 0, z: 0 };
  constructor(private mesh: NavMesh, private query: NavMeshQuery) {}

  next(from: V2, to: V2, out: V2): V2 {
    const tx = to.x, tz = to.z, { a, b, query } = this;
    out.x = tx; out.z = tz;
    if (!this.live) return out;
    a.x = from.x; a.z = from.z; b.x = tx; b.z = tz;
    const s = query.findNearestPoly(a, { halfExtents: REACH }), e = query.findNearestPoly(b, { halfExtents: REACH });
    if (!s.success || !e.success || !s.nearestRef || !e.nearestRef) return out;
    // Not computePath(): it never frees the arrays it allocates in WebAssembly memory.
    const route = query.findPath(s.nearestRef, e.nearestRef, s.nearestPoint, e.nearestPoint);
    if (route.success && route.polys.size > 0) {
      const line = query.findStraightPath(s.nearestPoint, e.nearestPoint, route.polys);
      if (line.success) {
        // The last point is the goal snapped to the mesh; the caller's own goal is better.
        for (let i = 0; i < line.straightPathCount - 1; i++) {
          const x = line.straightPath.get(i * 3), z = line.straightPath.get(i * 3 + 2);
          if (Math.hypot(x - from.x, z - from.z) > REACHED) { out.x = x; out.z = z; break; }
        }
      }
      line.straightPath.destroy(); line.straightPathFlags.destroy(); line.straightPathRefs.destroy();
    }
    route.polys.destroy();
    return out;
  }
  dispose(): void {
    if (!this.live) return;
    this.live = false;
    this.query.destroy(); this.mesh.destroy();
  }
}
