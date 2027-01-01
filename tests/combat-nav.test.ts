import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Bus } from '../src/core/bus';
import { LAYOUT } from '../src/core/data';
import type { Circle, FloorId, Intent, Modifiers, V2 } from '../src/core/types';
import { isWalkable } from '../src/combat/geometry';
import { createNav, type Nav } from '../src/combat/nav';
import { Sim } from '../src/combat/sim';
import { BASE_MODS } from '../src/combat/tuning';
import { Bot, bossFight, DT, still, strike } from './combat-bot';

const mods = (k = 1, over: Partial<Modifiers> = {}): Modifiers => ({
  damage: { basic: k, heavy: k, slash: k, zed: k, circle: k, cross: k, burst: k }, ...BASE_MODS, twinFang: false, ...over,
});
const wall = (x0: number, z0: number, x1: number, z1: number, r = 0.7): Circle[] => {
  const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / r);
  return Array.from({ length: n + 1 }, (_, i) => ({ x: x0 + ((x1 - x0) * i) / n, z: z0 + ((z1 - z0) * i) / n, r }));
};
const { smith } = LAYOUT;
/** A stand-in smithy, open on its north side, plus gate posts and rocks on the walkway. */
const SMITHY = [...wall(smith.x + 1, smith.z - 4, smith.x + 1, smith.z + 4), ...wall(smith.x - 4, smith.z - 4, smith.x + 1, smith.z - 4), ...wall(smith.x - 4, smith.z - 4, smith.x - 4, smith.z + 4)];
const GATE_POSTS: Circle[] = [{ x: -4.2, z: -19, r: 1.6 }, { x: 4.2, z: -19, r: 1.6 }];
const ROCKS = wall(-4, -40, 4, -40, 0.8);
const ALL = [...SMITHY, ...GATE_POSTS, ...ROCKS];

let nav: Nav;
beforeAll(async () => { const t = performance.now(); nav = await createNav(ALL); console.log(`navmesh: loaded and built in ${(performance.now() - t).toFixed(0)} ms`); });
afterAll(() => nav.dispose());

const walk = (from: V2, to: V2) => {
  const p = { ...from }, c = { x: 0, z: 0 }; let len = 0, clear = Infinity;
  for (let i = 0; i < 3000 && Math.hypot(p.x - to.x, p.z - to.z) > 0.2; i++) {
    nav.next(p, to, c);
    const d = Math.hypot(c.x - p.x, c.z - p.z), s = Math.min(0.1, d);
    p.x += ((c.x - p.x) / d) * s; p.z += ((c.z - p.z) / d) * s; len += s;
    for (const o of ALL) clear = Math.min(clear, Math.hypot(p.x - o.x, p.z - o.z) - o.r);
  }
  return { end: p, len, clear };
};

describe('navmesh', () => {
  it('leads round an obstacle with room for a body, and straight ahead when nothing is there', () => {
    const w = walk({ x: 0, z: -44 }, { x: 0, z: -36 });
    expect(Math.hypot(w.end.x, w.end.z + 36)).toBeLessThan(0.21);
    expect(w.len).toBeGreaterThan(9); expect(w.len).toBeLessThan(20); expect(w.clear).toBeGreaterThan(0.42);
    expect(nav.next({ x: 0, z: -90 }, { x: 3, z: -80 }, { x: 0, z: 0 })).toEqual({ x: 3, z: -80 });
    const far = walk({ x: 0, z: -95 }, { x: 0, z: 10 });
    expect(far.end.z).toBeGreaterThan(9.7); expect(isWalkable(far.end.x, far.end.z)).toBe(true);
  });
  it('is cheap over many queries and harmless once disposed', async () => {
    const out = { x: 0, z: 0 }, t = performance.now(), N = 100000;
    for (let i = 0; i < N; i++) nav.next({ x: (i % 7) - 3, z: -95 }, { x: 0, z: 10 }, out);
    console.log(`navquery: ${(((performance.now() - t) / N) * 1000).toFixed(1)} us per full-map query`);
    const n = await createNav([]); n.dispose(); n.dispose();
    expect(n.next({ x: 0, z: -90 }, { x: 1, z: 2 }, out)).toEqual({ x: 1, z: 2 });
  }, 60000);
});

/** Longest halt while still far from the player. */
function stuck(from: V2, player: V2, withNav: boolean): { worst: number; end: number } {
  const sim = new Sim(new Bus(), 1, mods(1, { maxHp: 1e6 }), { seed: 4 }), { partner, player: p } = sim.state;
  sim.setColliders(ALL); if (withNav) sim.setNav(nav);
  for (const e of sim.state.entities) if (e.kind === 'mob') { e.alive = false; e.hp = 0; }
  Object.assign(p, player); Object.assign(partner, from);
  let worst = 0, halt = 0, lx = from.x, lz = from.z;
  for (let t = 0; t < 15; t += DT) {
    sim.step(DT, still(), [], 0);
    if (Math.hypot(partner.x - p.x, partner.z - p.z) < 4 || Math.hypot(partner.x - lx, partner.z - lz) > 0.8) { halt = 0; lx = partner.x; lz = partner.z; }
    else worst = Math.max(worst, (halt += DT));
  }
  return { worst, end: Math.hypot(partner.x - p.x, partner.z - p.z) };
}

describe('walkers on the navmesh', () => {
  const cases: [string, V2, V2][] = [
    ['smithy', { x: smith.x - 1.5, z: smith.z - 2 }, { x: 4, z: smith.z - 2 }],
    ['gate, from outside', { x: -8, z: -21 }, { x: -7, z: -14.8 }],
    ['gate, from inside', { x: 8, z: -14 }, { x: 9, z: -22 }],
    ['rocks', { x: 0, z: -41.5 }, { x: 0, z: -33 }],
  ];
  it.each(cases)('partner is never held up over 2 s: %s', (name, from, to) => {
    const a = stuck(from, to, true), b = stuck(from, to, false);
    console.log(`halt at ${name}: ${a.worst.toFixed(1)} s with nav, ${b.worst.toFixed(1)} s without`);
    expect(a.worst).toBeLessThan(2); expect(a.end).toBeLessThan(4);
  });
  it('without a navmesh the walk is a straight line, exactly as before', () => {
    const run = (set: boolean) => {
      const sim = new Sim(new Bus(), 1, mods(), { seed: 8 }); if (set) { sim.setNav(nav); sim.setNav(null); }
      const bot = new Bot(sim, 8); for (let i = 0; i < 3000; i++) bot.tick();
      return JSON.stringify(sim.state);
    };
    expect(run(true)).toBe(run(false));
  });
  it('nobody passes the sealed gate, and the partner is shut in with the player', () => {
    const sim = new Sim(new Bus(), 75, mods(1, { maxHp: 1e6 }), { seed: 2 }), s = sim.state;
    sim.setNav(nav); s.player.z = -12; s.partner.x = 2; s.partner.z = -30;
    sim.step(DT, still(), [], 0); sim.step(DT, still(), [], 0);
    expect(s.sealed).toBe(true);
    for (let i = 0; i < 3600; i++) {
      sim.step(DT, { x: 0, y: -1, look: 0, sprint: true }, [], 0);
      expect(Math.hypot(s.partner.x, s.partner.z)).toBeLessThanOrEqual(LAYOUT.arena.r);
    }
  });
  it('mobs chase round obstacles and stay on the walkway; heavy hits push them back', () => {
    const sim = new Sim(new Bus(), 1, mods(0.1, { maxHp: 1e6 }), { seed: 2 }), s = sim.state, mobs = s.entities.filter((e) => e.kind === 'mob');
    sim.setColliders(ALL); sim.setNav(nav);
    for (const m of mobs.slice(1)) { m.alive = false; m.hp = 0; }
    s.partner.alive = false; s.partner.hp = 0; s.partner.x = 60;
    const m = mobs[0]; Object.assign(m, { x: 0, z: -43 }); Object.assign(s.player, { x: 0, z: -37 });
    let near = Infinity;
    for (let i = 0; i < 900; i++) { sim.step(DT, still(), [], 0); near = Math.min(near, Math.hypot(m.x - s.player.x, m.z - s.player.z)); }
    expect(near).toBeLessThan(3.2);
    let pushed = 0;
    for (let i = 0; i < 1500; i++) {
      const before = Math.hypot(m.x - s.player.x, m.z - s.player.z), hit: Intent[] = i % 150 ? [] : [strike('slash')];
      sim.step(DT, still(), hit, 0);
      if (m.action.name === 'hurt') pushed = Math.max(pushed, Math.hypot(m.x - s.player.x, m.z - s.player.z) - before);
      expect(isWalkable(m.x, m.z, m.radius - 0.01)).toBe(true); expect(m.z).toBeGreaterThan(-54);
    }
    expect(pushed).toBeGreaterThan(0.05);
  });
});

describe('fights with the navmesh', () => {
  // Levels and weapons a first-time climber has, from the campaign in combat-fights.test.ts.
  const POWER: Record<FloorId, [number, number]> = { 1: [1.05, 130], 22: [1.5, 160], 41: [1.72, 176], 75: [2, 190] };
  const rate = {} as Record<FloorId, number>;
  it.each([1, 22, 41, 75] as FloorId[])('floor %i', async (floor) => {
    const open = await createNav([]), [k, maxHp] = POWER[floor], m = mods(k, { maxHp }), N = 200;
    const rs = Array.from({ length: N }, (_, i) => bossFight(floor, m, i + 1, (s) => new Bot(s, i + 1), 600, open)), wins = rs.filter((r) => r.win);
    const off = Array.from({ length: N }, (_, i) => bossFight(floor, m, i + 1, (s) => new Bot(s, i + 1))).filter((r) => r.win).length;
    const idle = Array.from({ length: 10 }, (_, i) => bossFight(floor, m, i + 1, (s) => ({ tick: () => s.step(DT, still(), [], 0) }), 600, open));
    const mean = wins.reduce((a, r) => a + r.time, 0) / wins.length; rate[floor] = wins.length / N;
    console.log(`nav floor ${floor}: bot wins ${wins.length}/${N} (nav off ${off}/${N}), mean win ${mean.toFixed(0)} s, taken ${(rs.reduce((a, r) => a + r.taken, 0) / N / maxHp).toFixed(2)}x hp; idle wins ${idle.filter((r) => r.win).length}/10 after ${(idle.reduce((a, r) => a + r.time, 0) / 10).toFixed(0)} s`);
    open.dispose();
    expect(mean).toBeGreaterThan(100); expect(mean).toBeLessThan(200); expect(idle.some((r) => r.win)).toBe(false);
  }, 60000);
  it('get harder floor by floor', () => { expect(rate[1]).toBeGreaterThan(rate[22]); expect(rate[22]).toBeGreaterThan(rate[41]); expect(rate[41]).toBeGreaterThan(rate[75]); });
});
