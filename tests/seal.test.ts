import { describe, expect, it } from 'vitest';
import { Bus } from '../src/core/bus';
import { DUNGEON, FLOORS, FLOOR_ORDER, inHall, inShrine, HALL, placeAt, SHRINE } from '../src/core/data';
import { isWalkable } from '../src/combat/geometry';
import { DESIGNS } from '../src/actors/sword-designs';
import { WEAPONS } from '../src/growth/content';
import { Growth } from '../src/growth/growth';
import { ORDER, Seal } from '../src/growth/seal';

describe('the seals', () => {
  for (const f of FLOOR_ORDER) it(`floor ${f}: opens in the right order only`, () => {
    const s = new Seal(f), [a, b, c] = ORDER[f]; expect([a, b, c].sort()).toEqual([0, 1, 2]);
    expect(s.touch(b)).toBe('wrong'); expect(s.touch(a)).toBe('lit'); expect(s.touch(a)).toBe('idle'); expect(s.touch(c)).toBe('wrong'); expect(s.lit).toEqual([]);
    expect([s.touch(a), s.touch(b), s.touch(c)]).toEqual(['lit', 'lit', 'open']); expect(s.touch(a)).toBe('idle'); expect(new Seal(f, true).open).toBe(true);
  });
  it('gives each floor its own sword, once, and keeps it in the save', () => {
    for (const f of FLOOR_ORDER) {
      const g = new Growth(new Bus()), find = FLOORS[f].finds.find((q) => q.kind === 'legend')!, w = find.reward.weapon!; expect(WEAPONS[w]).toBeDefined(); expect(DESIGNS[w]).toBeDefined(); expect(DESIGNS[w].glow).toMatch(/^#/);
      g.find(find); g.find(find); expect(g.state.weapons.filter((q) => (typeof q === 'string' ? q : q.id) === w)).toHaveLength(1); const h = new Growth(new Bus(), g.serialize()); expect(h.hasFound(find.id)).toBe(true); expect(h.state.weapons.some((q) => (typeof q === 'string' ? q : q.id) === w)).toBe(true);
    }
  });
  it('has places one can stand at, apart from the other rooms', () => {
    for (const q of [...DUNGEON.stones, DUNGEON.seal, SHRINE.start]) expect(isWalkable(q.x, q.z)).toBe(true);
    expect(inShrine(SHRINE.start.x, SHRINE.start.z)).toBe(true); expect(inShrine(DUNGEON.seal.x, DUNGEON.seal.z)).toBe(false); expect(inShrine(HALL.start.x, HALL.start.z)).toBe(false); expect(inHall(SHRINE.x, SHRINE.z + SHRINE.r)).toBe(false); expect(placeAt(22, SHRINE.x, SHRINE.z, 'field').id).toBe('shrine');
  });
});
