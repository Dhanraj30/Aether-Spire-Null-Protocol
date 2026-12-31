import { describe, expect, it } from 'vitest';
import { Bus } from '../src/core/bus';
import { Sim } from '../src/combat/sim';
import type { Modifiers } from '../src/core/types';
import { DT, still, strike } from './combat-bot';

const mods = (): Modifiers => ({ damage: { basic: 1, heavy: 1, slash: 1, zed: 1, circle: 1, cross: 1, burst: 1 }, maxHp: 100, parryWindow: 0.6, switchWindow: 1.2, twinFang: false });
/** The player at (0, -45) looking along +z, one enemy left alive at the given place. */
function set(facing: boolean, x: number, z: number) {
  const sim = new Sim(new Bus(), 1, mods(), { seed: 3 }); sim.facing = facing; sim.place(0, -45, 0); const foes = sim.state.entities.filter((e) => e.kind === 'mob');
  foes.forEach((f, i) => { if (i) { f.alive = false; f.x = 500; } else { f.x = x; f.z = z; } }); return { sim, p: sim.state.player, foe: foes[0] };
}
describe('first person', () => {
  it('steps sideways without turning; the other views turn to walk', () => {
    for (const on of [true, false]) { const { sim, p } = set(on, 60, 60); for (let i = 0; i < 30; i++) sim.step(DT, { ...still(), x: 1 }, [], 0); expect(p.x).toBeGreaterThan(0.5); on ? expect(p.yaw).toBeCloseTo(0) : expect(Math.abs(p.yaw)).toBeGreaterThan(1); }
  });
  it('looks where the camera looks, even standing', () => { const { sim, p } = set(true, 60, 60); sim.step(DT, still(), [], 1.2); expect(p.yaw).toBeCloseTo(1.2); });
  it('strikes what is in view and ignores what is behind', () => {
    const a = set(true, 0.5, -42); a.sim.step(DT, still(), [strike('basic')], 0); expect(Math.abs(a.p.yaw)).toBeLessThan(0.4); expect(a.p.yaw).not.toBe(0);
    const b = set(true, 0, -48.5); b.sim.step(DT, still(), [strike('basic')], 0); expect(b.p.yaw).toBeCloseTo(0);
    const c = set(false, 0, -48.5); c.sim.step(DT, still(), [strike('basic')], 0); expect(Math.abs(c.p.yaw)).toBeGreaterThan(2.5);
  });
});
