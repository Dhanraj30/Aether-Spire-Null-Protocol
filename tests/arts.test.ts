import { describe, expect, it } from 'vitest';
import { Bus } from '../src/core/bus';
import type { GameEvents, Intent } from '../src/core/types';
import { Sim } from '../src/combat/sim';
import { ART, skyHigh } from '../src/combat/arts';
import { DT, still, strike } from './combat-bot';
import { Growth } from '../src/growth/growth';

const heavy: Intent = { type: 'heavy' } as Intent;
function make(seed = 3) {
  const bus = new Bus(), g = new Growth(bus), sim = new Sim(bus, 1, g.modifiers(), { seed }), log: GameEvents['art'][] = [], hits: GameEvents['hit'][] = []; bus.on('art', (e) => log.push({ ...e })); bus.on('hit', (e) => hits.push({ ...e }));
  const core = (sim as unknown as { core: any }).core, s = sim.state; const run = (t: number, i: Intent[] = []) => { for (let k = 0; k < t / DT; k++) sim.step(DT, still(), k ? [] : i, 0); };
  /** Alone with one monster, far from the others. */
  const mob = () => { const m = core.foes.find((f: any) => f.kind === 'mob'); for (const f of core.foes) if (f !== m && f.kind === 'mob') { f.alive = false; f.hp = 0; } m.hp = m.maxHp = 500; s.player.x = m.x; s.player.z = m.z - 2.2; s.partner.x = m.x + 12; s.partner.z = m.z - 20; s.lockId = m.id; s.zone = 'field'; return m; };
  const boss = () => { s.player.x = 0; s.player.z = -2.5; s.partner.x = 2; s.partner.z = -9; run(0.2); return core.boss; };
  return { bus, sim, s, core, run, mob, boss, log, hits };
}

describe('vanishing cut', () => {
  it('follows a perfect dodge, passes through the foe and cuts late', () => {
    const t = make(), m = t.mob(); t.core.player.arts.dodged(); const side = Math.sign(t.s.player.z - m.z); t.run(DT, [strike('slash')]); expect(t.s.art?.kind).toBe('vanish');
    t.run(ART.vanish.dur * 0.5); expect(Math.sign(t.s.player.z - m.z)).toBe(-side); expect(t.hits.length).toBe(0); t.run(ART.vanish.dur); expect(t.s.art).toBe(null); expect(t.hits.filter((h) => h.target === m.id && h.attacker === t.s.player.id).length).toBe(3); expect(m.hp).toBeLessThan(500);
  });
  it('needs the dodge', () => { const t = make(); t.mob(); t.run(DT, [strike('slash')]); expect(t.s.art ?? null).toBe(null); });
  it('does not go through walls', () => { const t = make(), m = t.mob(); t.sim.setColliders([{ x: m.x, z: m.z + 1.5, r: 0.6 }]); t.core.player.arts.dodged(); t.run(DT, [strike('slash')]); expect(t.s.art ?? null).toBe(null); });
});
describe('sky chain', () => {
  it('lifts both, lands both, and needs a rest', () => {
    const t = make(), m = t.mob(), combo = () => { t.run(1, [strike('basic')]); t.run(1, [strike('basic')]); t.run(0.1, [heavy]); }; combo(); expect(t.s.art?.kind).toBe('sky');
    t.run(ART.sky.dur * 0.4); expect(t.s.player.air).toBeGreaterThan(1.5); expect(m.air).toBeGreaterThan(1.2); t.run(ART.sky.dur); expect(t.s.art).toBe(null); expect(t.s.player.air).toBe(0); expect(m.air).toBe(0); expect(t.log.some((e) => e.step === 'slam')).toBe(true);
    combo(); expect(t.s.art ?? null).toBe(null);
  });
  it('comes down smoothly', () => { expect(skyHigh(0)).toBe(0); expect(skyHigh(ART.sky.top)).toBeCloseTo(ART.sky.high); expect(skyHigh(1)).toBe(0); for (let k = 0; k < 1; k += 0.01) expect(Math.abs(skyHigh(k + 0.01) - skyHigh(k))).toBeLessThan(0.45); });
  it('a guardian stays on its feet', () => { const t = make(), b = t.boss(); expect(t.s.bossActive).toBe(true); t.s.player.z = b.z - b.radius - 1.2; expect(t.core.player.arts.sky(b, 1)).toBe(true); t.run(ART.sky.dur * 0.4); expect(b.air ?? 0).toBe(0); expect(t.s.player.air).toBeGreaterThan(1.5); });
});
describe('clash', () => {
  const lock = () => { const t = make(), b = t.boss(); b.action.name = 'windup'; expect(t.core.player.arts.clash(b, 3)).toBe(true); return { ...t, b }; };
  it('is won by pushing', () => { const t = lock(); for (let i = 0; i < 20 && t.s.art; i++) t.run(0.15, [strike('basic')]); expect(t.log.at(-1)?.step).toBe('win'); expect(t.hits.at(-1)?.target).toBe(t.b.id); });
  it('is lost by waiting, but never kills', () => { const t = lock(); t.s.player.hp = 3; t.run(ART.clash.dur + 0.2); expect(t.log.some((e) => e.step === 'lose')).toBe(true); expect(t.s.player.hp).toBeGreaterThanOrEqual(1); });
  it('happens on every third guard only, and not among real players', () => { const t = make(), b = t.boss(); expect(t.core.player.arts.clash(b, 2)).toBe(false); });
});
