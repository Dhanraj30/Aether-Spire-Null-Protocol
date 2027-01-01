import { describe, expect, it } from 'vitest';
import { Bus } from '../src/core/bus';
import type { Difficulty, FloorId, Modifiers, ShapeId } from '../src/core/types';
import { Sim } from '../src/combat/sim';
import { Growth } from '../src/growth/growth';
import { inTelegraph } from '../src/combat/geometry';
import { Bot, bossFight, DT, still, strike } from './combat-bot';

/** Plays every floor from the town gate with real growth, retrying after defeats. */
function campaign(seed: number): { mods: Partial<Record<FloorId, Modifiers>>; growth: Growth; falls: number } {
  const bus = new Bus(), growth = new Growth(bus), mods: Partial<Record<FloorId, Modifiers>> = {};
  let falls = 0;
  bus.on('playerDown', () => falls++);
  for (const floor of [1, 22, 41, 75] as FloorId[]) {
    const sim = new Sim(bus, floor, growth.modifiers(), { seed: seed + floor });
    const offs = [bus.on('levelUp', () => sim.setModifiers(growth.modifiers())), bus.on('bossStart', () => { mods[floor] = growth.modifiers(); })];
    const bot = new Bot(sim, seed + floor);
    for (let t = 0; t < 2400 && !sim.state.floorCleared; t += DT) bot.tick();
    offs.forEach((f) => f());
    if (!sim.state.floorCleared) throw new Error(`stuck on floor ${floor} at ${sim.state.player.x.toFixed(1)}, ${sim.state.player.z.toFixed(1)}`);
    const best = growth.state.weapons.reduce((a, b) => (b.power > a.power ? b : a));
    growth.equip(best.id);
  }
  return { mods, growth, falls };
}

describe('whole fights', () => {
  const run = campaign(5);
  it('a bot can climb every floor with real growth', () => {
    expect(run.growth.state.cleared).toEqual([1, 22, 41, 75]);
    console.log(`campaign: level ${run.growth.state.level}, falls ${run.falls}, skills ${JSON.stringify(Object.fromEntries(Object.entries(run.growth.state.skills).map(([k, v]) => [k, v.level])))}`);
  });
  for (const floor of [1, 22, 41, 75] as FloorId[]) {
    it(`floor ${floor}: winnable, 100-200 s, and punishes standing still`, () => {
      const N = 40, mods = run.mods[floor]!, rs = Array.from({ length: N }, (_, i) => bossFight(floor, mods, i + 1, (s) => new Bot(s, i + 1)));
      const wins = rs.filter((r) => r.win), mean = wins.reduce((a, r) => a + r.time, 0) / wins.length;
      const idle = Array.from({ length: 10 }, (_, i) => bossFight(floor, mods, i + 1, (s) => ({ tick: () => s.step(DT, still(), [], 0) })));
      console.log(`floor ${floor}: bot wins ${wins.length}/${N}, mean win ${mean.toFixed(0)} s, damage taken ${(rs.reduce((a, r) => a + r.taken, 0) / N).toFixed(0)} of ${mods.maxHp} hp, best streak ${Math.max(...rs.map((r) => r.streak))}; idle wins ${idle.filter((r) => r.win).length}/10, idle falls after ${(idle.reduce((a, r) => a + r.time, 0) / 10).toFixed(0)} s; hit x${mods.damage.zed.toFixed(2)}`);
      expect(wins.length / N).toBeGreaterThan(0.5);
      expect(mean).toBeGreaterThan(95); expect(mean).toBeLessThan(200);
      expect(idle.every((r) => !r.win && r.time < 120)).toBe(true);
    }, 60000);
  }
  it('easy, medium and hard are really different, and hard can be won', () => {
    const N = 48, play = (floor: FloorId, d: Difficulty) => {
      const rs = Array.from({ length: N }, (_, i) => bossFight(floor, run.mods[floor]!, i + 1, (s) => { s.setDifficulty(d); return new Bot(s, i + 1); }));
      return { wins: rs.filter((r) => r.win).length, rate: rs.reduce((a, r) => a + r.taken, 0) / rs.reduce((a, r) => a + r.time, 0) };
    };
    for (const floor of [1, 22, 41, 75] as FloorId[]) {
      const [e, m, h] = (['easy', 'medium', 'hard'] as const).map((d) => play(floor, d));
      console.log(`floor ${floor}: wins of ${N} easy ${e.wins}, medium ${m.wins}, hard ${h.wins}; damage per second ${[e, m, h].map((r) => r.rate.toFixed(2)).join(' / ')}`);
      expect(e.rate).toBeLessThan(m.rate); expect(m.rate).toBeLessThan(h.rate);
      expect(e.wins).toBeGreaterThanOrEqual(m.wins); expect(h.wins).toBeGreaterThan(0);
    }
  }, 120000);
  it('the Sentinel punishes a player who repeats one skill', () => {
    const rate = (spam: ShapeId | null) => {
      const rs = Array.from({ length: 40 }, (_, i) => bossFight(75, run.mods[75]!, i + 1, (s) => new Bot(s, i + 1, 0.22, spam)));
      return { wins: rs.filter((r) => r.win).length, perSecond: rs.reduce((a, r) => a + r.taken, 0) / rs.reduce((a, r) => a + r.time, 0) };
    };
    const varied = rate(null), spam = rate('zed');
    console.log(`sentinel: varied ${varied.wins}/40 wins, ${varied.perSecond.toFixed(2)} hp/s taken; zed only ${spam.wins}/40 wins, ${spam.perSecond.toFixed(2)} hp/s taken`);
    expect(spam.perSecond).toBeGreaterThan(varied.perSecond);
  }, 60000);
  it('a player who parries everything reaches fifteen in one Ignis fight', () => {
    const best = Array.from({ length: 10 }, (_, seed) => bossFight(1, { ...run.mods[1]!, }, seed + 1, (sim) => ({ tick: () => {
      const p = sim.state.player, t = sim.state.telegraphs.find((x) => inTelegraph(x, p.x, p.z) && x.dur - x.t < 0.15);
      const foe = sim.state.entities.find((e) => e.kind === 'boss')!, free = p.action.name === 'idle' || p.action.name === 'move';
      const axes = still(); if (Math.hypot(foe.x - p.x, foe.z - p.z) > 4) axes.y = 1;
      sim.step(DT, axes, t && free ? [strike('circle')] : [], 0);
    } })).streak);
    console.log(`parry-only player, best streak per fight: ${best.join(' ')}`);
    expect(best.filter((b) => b >= 15).length).toBeGreaterThanOrEqual(5);
  }, 60000);
});
