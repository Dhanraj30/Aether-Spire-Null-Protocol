import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { Bus } from '../src/core/bus';
import { Growth } from '../src/growth/growth';
import { Sim } from '../src/combat/sim';
import { isWalkable, useFloor, zoneAt } from '../src/combat/geometry';
import { FLOORS } from '../src/core/data';
import { setGround } from '../src/core/height';
import { isleAt, isleRim, isleTop, SKIES, windAt } from '../src/core/sky';

const sky = SKIES[1]!, LAND = 3, H = (x: number, z: number) => { const q = isleAt(1, x, z); return q ? isleTop(q, x, z) : isWalkable(x, z) || isWalkable(x, z - 5) ? LAND : -52; };
const jump = { type: 'jump', dir: 0, auto: true } as never, still = { x: 0, y: 0 } as never;
function game() {
  const bus = new Bus(), sim = new Sim(bus, 1, new Growth(bus).modifiers(), { seed: 7 }), s = sim.state, log: string[] = [];
  bus.on('carried', (e) => log.push(e.on ? 'lost' : 'home')); bus.on('land', (e) => { if (e.id === s.player.id) log.push('land'); });
  const step = (n = 1, axes = still, i: never[] = []) => { for (let k = 0; k < n; k++) sim.step(1 / 60, axes, k ? [] : i, 0); };
  const leap = () => { step(1, still, [jump]); step(14); step(1, still, [jump]); };
  /** Steers at a place by the keys alone, as a player would. */
  const to = (x: number, z: number, max = 30) => {
    for (let t = 0; t < max * 60 && s.player.fly; t++) { const p = s.player, a = Math.atan2(x - p.x, z - p.z) - p.yaw, w = Math.atan2(Math.sin(a), Math.cos(a)), d = Math.hypot(x - p.x, z - p.z); step(1, { x: Math.max(-1, Math.min(1, w * 2.5)), y: 0 } as never, d < 4 && p.glide ? [jump] : []); }
  };
  return { sim, s, log, step, leap, to, y: () => H(s.player.x, s.player.z) + (s.player.air ?? 0) };
}
/** Rises in the nearest wind, then glides across. */
const cross = (g: ReturnType<typeof game>, w: { x: number; z: number; top: number }, x: number, z: number) => {
  g.sim.place(w.x, w.z, Math.atan2(x - w.x, z - w.z)); g.leap(); expect(g.s.player.fly).toBe(true);
  // The wind holds and lifts; turning towards the goal meanwhile.
  for (let t = 0; t < 60 * 14 && g.y() < w.top - 1.5; t++) { const p = g.s.player, a = Math.atan2(x - p.x, z - p.z) - p.yaw; g.step(1, { x: Math.max(-1, Math.min(1, 2 * Math.atan2(Math.sin(a), Math.cos(a)))), y: 0 } as never); }
  expect(g.y()).toBeGreaterThan(w.top - 2);
  g.to(x, z);
};

describe('gliding', () => {
  beforeEach(() => { useFloor(1); setGround(H); });
  afterAll(() => setGround());
  const isle = (id: string) => sky.isles.find((q) => q.id === id)!, from = (x: number, z: number) => [...sky.winds].filter((w) => !isleAt(1, w.x, w.z)).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];

  it('opens with a second press in the air and folds with a third, but not in a fight or underground', () => {
    const g = game(); g.sim.place(-118, -42, Math.PI); g.step(5); g.step(1, still, [jump]); expect(g.s.player.fly).toBeFalsy(); g.step(14); g.step(1, still, [jump]); expect(g.s.player.glide).toBe(true);
    g.step(1, still, [jump]); expect(g.s.player.glide).toBe(false); expect(g.s.player.fly).toBe(true); g.step(240); expect(g.s.player.fly).toBe(false); expect(g.log).toContain('land');
    const u = game(); u.sim.place(200, -40, 0); u.leap(); expect(u.s.player.fly).toBeFalsy();
  });
  it('has every wind and every find of the isles on ground one can stand on', () => {
    for (const w of sky.winds) expect(isWalkable(w.x, w.z, 0.5), `wind ${w.x} ${w.z}`).toBe(true);
    for (const q of sky.isles) { for (let a = 0; a < 6.3; a += 0.05) expect(isleRim(q, a)).toBeGreaterThan(q.r); expect(sky.winds.some((w) => isleAt(1, w.x, w.z) === q), q.id).toBe(true); expect(zoneAt(q.x, q.z)).toBe('field'); }
    for (const f of FLOORS[1].finds.filter((q) => q.id.startsWith('f1-drift'))) { expect(isleAt(1, f.x, f.z), f.id).not.toBeNull(); expect(isWalkable(f.x, f.z, 1.2), f.id).toBe(true); expect(windAt(1, f.x, f.z), f.id).toBeNull(); }
  });
  it('reaches every isle and comes back from it, with the partner', () => {
    for (const [id, start] of [['colonnade', null], ['orchard', 'colonnade'], ['bells', null], ['spring', null], ['nest', 'orchard']] as const) {
      const q = isle(id), g = game(), a = start ? isle(start) : null, w = a ? sky.winds.find((v) => isleAt(1, v.x, v.z) === a)! : from(q.x, q.z);
      cross(g, w, q.x, q.z); expect(g.log, id).toEqual(['land']); expect(isleAt(1, g.s.player.x, g.s.player.z), id).toBe(q);
      g.step(300); expect(isleAt(1, g.s.partner.x, g.s.partner.z), `${id}: partner`).toBe(q); expect(g.s.partner.fly).toBe(false);
      const back = from(q.x, q.z), up = sky.winds.find((v) => isleAt(1, v.x, v.z) === q)!; cross(g, up, back.x, back.z - 4); expect(isleAt(1, g.s.player.x, g.s.player.z), `${id}: back`).toBeNull(); expect(g.log, `${id}: back`).toEqual(['land', 'land']);
    }
  }, 30000);
  it('carries a lost flier back to where they took off, unhurt', () => {
    const g = game(), w = sky.winds[0], hp = g.s.player.hp; g.sim.place(w.x, w.z, 0); g.leap(); g.step(20); g.step(1, still, [jump]); g.step(600, { x: 0, y: 1 } as never);
    const h = game(); h.sim.place(-57, -50, 0); h.leap(); const at = { x: h.s.player.x, z: h.s.player.z }; for (let t = 0; t < 60 * 20 && !h.log.includes('home'); t++) h.step(1, { x: 0, y: 1 } as never); expect(h.log.slice(0, 2)).toEqual(['lost', 'home']); expect(Math.hypot(h.s.player.x - at.x, h.s.player.z - at.z)).toBeLessThan(1); expect(h.s.player.hp).toBe(hp); expect(h.s.playerDown).toBe(false);
  });
  it('rolls to the side, answers with the partner, and lands on one knee or over the shoulder', () => {
    const g = game(), w = sky.winds[1], p = g.s.player; g.sim.place(w.x, w.z, 0); g.leap(); expect(p.tumble?.kind).toBe('open'); g.step(200); g.step(40, { x: 0, y: 1 } as never); const x = p.x; g.step(1, still, [{ type: 'dodge', dir: -1 } as never]); expect(p.tumble?.kind).toBe('left'); g.step(20); expect(g.s.partner.tumble?.kind).toBe('right');
    g.step(40); expect(p.tumble).toBeUndefined(); expect(x - p.x).toBeGreaterThan(2.5);
    const h = game(), q = isle('bells'); h.sim.place(w.x, w.z, 0); h.leap(); for (let t = 0; t < 700 && h.y() < w.top - 1.5; t++) h.step(); let kind = ''; for (let t = 0; t < 1500 && h.s.player.fly; t++) { h.to(q.x, q.z, 1); } kind = h.s.player.tumble?.kind ?? ''; expect(isleAt(1, h.s.player.x, h.s.player.z)).toBe(q); expect(kind).toBe('plant');
    h.step(80); expect(h.s.player.tumble).toBeUndefined();
  });
  it('never gets past the sealed gate', () => {
    for (let k = 0; k < 40; k++) {
      const bus = new Bus(), sim = new Sim(bus, 1, new Growth(bus).modifiers(), { seed: k, gate: false }), s = sim.state, w = k % 2 ? sky.winds[0] : sky.winds[3]; sim.place(w.x, w.z, 1 + k * 0.05);
      for (let t = 0; t < 60 * 12; t++) { const i = t === 1 || t === 16 ? [jump] : []; sim.step(1 / 60, { x: k % 3 === 0 && t > 200 ? 0.15 : 0, y: k % 4 ? 0 : 1 } as never, i, 0); expect(s.zone).not.toBe('arena'); expect(Math.hypot(s.player.x, s.player.z)).toBeGreaterThan(18); }
    }
  });
});
