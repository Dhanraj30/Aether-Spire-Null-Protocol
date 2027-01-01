import { afterAll, describe, expect, it } from 'vitest';
import { isWalkable, useFloor } from '../src/combat/geometry';
import { openCells } from '../src/combat/nav';
import type { Circle } from '../src/core/types';

describe('the walking map', () => {
  afterAll(() => useFloor(1));
  for (const floor of [1, 22, 41, 75] as const) it(`agrees with the rules of the ground on floor ${floor}`, () => {
    useFloor(floor, floor !== 22); let seed = 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const deep of [false, true]) {
      const e = openCells([], deep), W = e.cols * 0.2, H = e.rows * 0.2, stones: Circle[] = Array.from({ length: 60 }, () => ({ x: e.left + r() * W, z: e.z0 + r() * H, r: 0.3 + r() * 5 })), g = openCells(stones, deep); let wrong = 0, open = 0;
      for (let k = 0; k < g.cells.length; k += 7) { const x = g.left + (k % g.cols + 0.5) * 0.2, z = g.z0 + Math.floor(k / g.cols) * 0.2 + 0.1, ok = isWalkable(x, z) && !stones.some((c) => Math.hypot(x - c.x, z - c.z) < c.r); if (ok) open++; if (ok !== (g.cells[k] === 1)) wrong++; }
      expect(open).toBeGreaterThan(100); expect(wrong).toBe(0);
    }
  });
});
