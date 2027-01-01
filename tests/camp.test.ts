import { describe, expect, it } from 'vitest';
import { Bus } from '../src/core/bus';
import { JOINT_BOND, MEAL_TIME, TALKS } from '../src/growth/camp';
import { Growth } from '../src/growth/growth';
import { Sim } from '../src/combat/sim';
import { isWalkable, useFloor } from '../src/combat/geometry';
import { CAMPS, FLOORS, FLOOR_ORDER } from '../src/core/data';

describe('the camp', () => {
  it('opens its talks by bond, one after another, and keeps them in the save', () => {
    const g = new Growth(new Bus()); g.state.bond = 0; g.camp.speak(); expect(g.state.bond).toBe(7); expect(g.camp.ready).toBe(false);
    g.camp.speak(); expect(g.state.bond).toBe(7); // too early: nothing is used up
    g.state.bond = 60; expect(new Growth(new Bus(), g.serialize()).camp.talk).toBe(1);
    for (let i = 1; i < TALKS.length; i++) { expect(g.camp.ready).toBe(true); expect(g.camp.speak().lines.join()).not.toContain('{me}'); }
    expect(g.camp.talk).toBe(-1); const b = g.state.bond; g.camp.speak(); expect(g.state.bond).toBe(b);
  });
  it('cooks only with what is there, and the meal wears off', () => {
    const g = new Growth(new Bus()), hp = g.modifiers().maxHp; expect(g.camp.cook('stew')).toBe(false);
    g.give('scale', 3); expect(g.camp.cook('stew')).toBe(true); expect(g.count('scale')).toBe(1); expect(g.modifiers().maxHp).toBe(hp + 30);
    g.camp.tick(100); expect(new Growth(new Bus(), g.serialize()).camp.meal).toEqual({ id: 'stew', left: MEAL_TIME - 100 });
    g.camp.tick(MEAL_TIME); expect(g.modifiers().maxHp).toBe(hp); expect(new Growth(new Bus(), '{"meal":["nope",5]}').camp.meal).toBeNull();
  });
  it('lets the partner strike with the burst once the bond is there', () => {
    const run = (bond: number) => {
      const bus = new Bus(), g = new Growth(bus); g.state.bond = bond; const sim = new Sim(bus, 1, g.modifiers()), s = sim.state, foe = s.entities.find((e) => e.kind === 'mob')!;
      foe.hp = foe.maxHp = 1e6; sim.place(foe.x, foe.z - 2.2, 0); s.burst = 1; let hits = 0, named = false; bus.on('hit', (h) => { if (h.attacker === s.partner.id) hits += h.amount; }); bus.on('combo', (c) => { named ||= c.name === 'Two as One'; });
      sim.step(1 / 60, { x: 0, y: 0 } as never, [], 0); s.lockId = foe.id; sim.step(1 / 60, { x: 0, y: 0 } as never, [{ type: 'command', command: 'burst' } as never], 0);
      for (let i = 0; i < 90; i++) sim.step(1 / 60, { x: 0, y: 0 } as never, [], 0); return { hits, named, name: s.partner.action.name };
    };
    const far = run(JOINT_BOND - 1), near = run(JOINT_BOND); expect(far.named).toBe(false); expect(near.named).toBe(true); expect(near.hits).toBeGreaterThan(far.hits + 8); expect(near.name).not.toBe('dash');
  });
});

describe('the rings of stones', () => {
  it('stand where one can walk, apart from people, creatures and things to find', () => {
    for (const f of FLOOR_ORDER) { useFloor(f); const c = CAMPS[f], D = FLOORS[f]; expect(isWalkable(c.x, c.z, 1.5), `floor ${f}`).toBe(true); for (const q of [...D.finds, ...D.npcs, ...D.mobs, ...D.wildMobs, D.cave]) expect(Math.hypot(q.x - c.x, q.z - c.z), `floor ${f}`).toBeGreaterThan(6); }
    useFloor(1);
  });
});
