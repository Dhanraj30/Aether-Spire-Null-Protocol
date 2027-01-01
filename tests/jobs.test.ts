import { describe, expect, it } from 'vitest';
import { Bus } from '../src/core/bus';
import { FLOORS, HALL, inHall, placeAt } from '../src/core/data';
import type { FloorId } from '../src/core/types';
import { Sim } from '../src/combat/sim';
import { Growth } from '../src/growth/growth';
import { HANDS, JOB, JOBS, SHOWN, tidyJobs } from '../src/growth/jobs';

const setup = (saved?: string) => { const bus = new Bus(), g = new Growth(bus, saved); return { bus, g, jobs: g.jobs }; };
const kill = (bus: Bus, x: number, z: number) => bus.emit('death', { id: 9, archetype: 'shardling', kind: 'mob', x, z });
const by = (kind: string) => JOBS.find((j) => j.kind === kind && j.floor === 1)!;
/** Finishes a hunt and hands it in. */
const work = (s: ReturnType<typeof setup>, id: string) => { s.jobs.take(id); for (let k = 0; k < JOB[id].need; k++) kill(s.bus, JOB[id].at.x, JOB[id].at.z); return s.jobs.claim(id); };

describe('work from the board', () => {
  it('hangs up work for open floors only, and no more than fits', () => {
    const { g, jobs } = setup(); expect(jobs.board().length).toBeLessThanOrEqual(SHOWN); expect(jobs.board().every((j) => j.floor === 1)).toBe(true);
    expect(jobs.take(JOBS.find((j) => j.floor === 22)!.id)).toBe(false); g.state.unlocked.push(22); expect(jobs.take(JOBS.find((j) => j.floor === 22)!.id)).toBe(true);
  });
  it('allows a handful at once, and none twice', () => {
    const { jobs } = setup(), ids = jobs.board().map((j) => j.id); for (let k = 0; k < HANDS; k++) expect(jobs.take(ids[k])).toBe(true);
    expect(jobs.take(ids[HANDS])).toBe(false); jobs.drop(ids[0]); expect(jobs.take(ids[1])).toBe(false); expect(jobs.take(ids[HANDS])).toBe(true);
  });
  it('counts monsters only in the right place, and pays once', () => {
    const s = setup(), j = by('hunt'), held = () => s.g.state.items.find((i) => i.id === j.item)?.count ?? 0, had = held(); s.jobs.take(j.id); kill(s.bus, j.at.x + 80, j.at.z); expect(s.jobs.progress(j.id)).toBe(0); expect(s.jobs.claim(j.id)).toBe(false);
    for (let k = 0; k < j.need + 2; k++) kill(s.bus, j.at.x, j.at.z); expect(s.jobs.progress(j.id)).toBe(j.need); expect(s.jobs.claim(j.id)).toBe(true); expect(s.jobs.claim(j.id)).toBe(false); expect(s.jobs.total).toBe(1);
    expect(held() - had).toBeGreaterThanOrEqual(j.count);
  });
  it('sees arrival, and a parcel reaches only its person', () => {
    const { jobs } = setup(), a = by('see'), b = by('carry'); jobs.take(a.id); jobs.take(b.id); jobs.tick(a.at.x + a.r + 2, a.at.z); expect(jobs.ready(a.id)).toBe(false); jobs.tick(a.at.x, a.at.z); expect(jobs.ready(a.id)).toBe(true);
    expect(jobs.meet('Corin')).toBeNull(); expect(jobs.meet(b.who!)?.lines[0]).toBe(b.then); expect(jobs.meet(b.who!)).toBeNull(); expect(jobs.ready(b.id)).toBe(true);
  });
  it('raises the name in the ledger', () => { const s = setup(), first = s.jobs.rank; for (let k = 0; k < 3; k++) expect(work(s, by('hunt').id)).toBe(true); expect(s.jobs.rank).not.toBe(first); });
  it('keeps work in the save, and repairs a damaged one', () => {
    const s = setup(), j = by('hunt'); s.jobs.take(j.id); kill(s.bus, j.at.x, j.at.z); const t = setup(s.g.serialize()); expect(t.jobs.progress(j.id)).toBe(1); expect(t.g.state.jobs.track).toBe(j.id);
    expect(tidyJobs({ active: [null, { id: 'nope' }, { id: '__proto__' }, { id: j.id, n: 1e9 }, { id: j.id }], done: { [j.id]: -4, nope: 3 }, track: 7 })).toEqual({ active: [{ id: j.id, n: j.need }], done: {}, track: j.id });
    for (const bad of [undefined, null, 5, [], 'x']) expect(tidyJobs(bad)).toEqual({ active: [], done: {}, track: null });
  });
  it('brings fallen monsters back to the place, and only there', () => {
    const sim = new Sim(new Bus(), 1, setup().g.modifiers(), { seed: 3 }), foes = sim.state.entities.filter((e) => e.kind === 'mob'), j = JOB.road, near = foes.filter((e) => Math.hypot(e.x - j.at.x, e.z - j.at.z) < j.r);
    expect(near.length).toBeGreaterThanOrEqual(j.need); for (const e of foes) { e.alive = false; e.hp = 0; } sim.wake(j.at.x, j.at.z, j.r + 2);
    for (const e of near) { expect(e.alive).toBe(true); expect(e.hp).toBe(e.maxHp); } expect(foes.some((e) => !e.alive)).toBe(true);
  });
  it('sends people to places that exist, with enough to do there', () => {
    for (const j of JOBS) {
      const F = FLOORS[j.floor as FloorId]; if (j.kind === 'carry') expect(F.npcs.some((n) => n.name === j.who)).toBe(true);
      if (j.kind === 'hunt' && !j.guild) expect([...F.mobs, ...F.wildMobs].filter((m) => Math.hypot(m.x - j.at.x, m.z - j.at.z) < j.r + 4).length, j.id).toBeGreaterThanOrEqual(j.need);
    }
  });
  it('keeps the hall apart from everything else', () => { expect(placeAt(1, HALL.start.x, HALL.start.z, 'town').id).toBe('hall'); for (const n of FLOORS[1].npcs) if (n.x > 150) expect(inHall(n.x, n.z)).toBe(true); expect(inHall(HALL.door.x, HALL.door.z)).toBe(false); });
});
