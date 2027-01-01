import { describe, expect, it } from 'vitest';
import { Bus } from '../src/core/bus';
import { CAMPS, FLOORS, placeAt } from '../src/core/data';
import { atLodge, LODGES, lodgeColliders, lodgePeople } from '../src/core/lodge';
import { RECRUITS } from '../src/core/recruits';
import type { FloorId, GameEvents } from '../src/core/types';
import { ALLY, PARTY } from '../src/combat/party';
import { isWalkable, useFloor } from '../src/combat/geometry';
import { Sim } from '../src/combat/sim';
import { GUILD_NAMES, tidyGuild } from '../src/growth/guild';
import { Growth } from '../src/growth/growth';
import { JOB, JOBS } from '../src/growth/jobs';

const STILL = { x: 0, y: 0, look: 0, sprint: false }, F: FloorId[] = [1, 22, 41, 75];
const make = (party: string[] = [], floor: FloorId = 1) => { const bus = new Bus(), g = new Growth(new Bus()), sim = new Sim(bus, floor, g.modifiers(), { seed: 5, party }); return { bus, sim, s: sim.state }; };
const run = (sim: Sim, secs: number, each?: () => void) => { for (let t = 0; t < secs; t += 1 / 30) { each?.(); sim.step(1 / 30, STILL, [], 0); } };
/** The party beside one monster, and nothing else near. */
const brawl = (party: string[]) => { const q = make(party), foe = q.s.entities.find((e) => e.kind === 'mob')!; for (const e of q.s.entities) if (e.kind === 'mob' && e !== foe) e.alive = false; q.sim.place(foe.x, foe.z + 5, Math.PI); foe.hp = foe.maxHp = 1e5; return { ...q, foe }; };

describe('guild lodge', () => {
  it('stands on open ground near the village on every floor, with room for everybody', () => {
    for (const f of F) {
      useFloor(f); const L = LODGES[f], V = FLOORS[f].village, C = lodgeColliders(f); expect(Math.hypot(L.x - V.x, L.z - V.z)).toBeLessThan(32); expect(placeAt(f, L.x, L.z + 1, 'field').id).toBe('lodge'); expect(Math.hypot(CAMPS[f].x - L.x, CAMPS[f].z - L.z)).toBeGreaterThan(L.r);
      for (const n of [...lodgePeople(f), { name: 'board', ...L.board }]) { expect(isWalkable(n.x, n.z, 0.4), `${n.name} on floor ${f}`).toBe(true); expect(atLodge(f, n.x, n.z)).toBe(true); for (const c of C) expect(Math.hypot(c.x - n.x, c.z - n.z), `${n.name} on floor ${f}`).toBeGreaterThan(c.r + (n.name === 'board' ? -0.2 : 0.3)); }
      for (const m of [...FLOORS[f].wildMobs, FLOORS[f].rareAt]) expect(Math.hypot(m.x - L.x, m.z - L.z), `monster at the lodge, floor ${f}`).toBeGreaterThan(9 + 4);
      for (const r of RECRUITS) expect(FLOORS[f].npcs.filter((n) => n.name === r.name)).toHaveLength(1);
    }
  });
  it('gives every fighter a body and a weapon of their own', () => { expect(new Set(RECRUITS.map((r) => r.gear)).size).toBe(RECRUITS.length); expect(new Set(RECRUITS.map((r) => r.look.build)).size).toBe(RECRUITS.length); });
});

describe('party', () => {
  it('takes three, walks with the leader, and sends one home again', () => {
    const { sim, s } = make(['hadric', 'maelle', 'rook', 'sorrel']); expect(sim.party.map((e) => e.name)).toEqual(['Hadric', 'Maelle', 'Rook']); sim.place(0, -60, 0); run(sim, 3); for (const e of sim.party) expect(Math.hypot(e.x - s.player.x, e.z - s.player.z)).toBeLessThan(6);
    sim.place(LODGES[1].x, LODGES[1].z + 4, Math.PI); run(sim, 1); sim.setParty(['maelle']); expect(sim.party.map((e) => e.name)).toEqual(['Maelle']); run(sim, 8); const h = s.entities.find((e) => e.name === 'Hadric')!, home = lodgePeople(1).find((n) => n.name === 'Hadric')!; expect(h.kind).toBe('npc'); expect(Math.hypot(h.x - home.x, h.z - home.z)).toBeLessThan(0.6);
    sim.setParty(['hadric']); expect(h.kind).toBe('ally'); expect(s.entities.filter((e) => e.name === 'Hadric')).toHaveLength(1);
  });
  it('everybody hurts the enemy in their own way', () => {
    for (const r of RECRUITS) { const q = brawl([r.id]), by = new Set<number>(); let n = 0; q.bus.on('hit', (e) => { if (e.target === q.foe.id) { by.add(e.attacker); if (e.attacker === q.sim.party[0].id) n++; } }); run(q.sim, 9, () => { q.s.player.hp = q.s.player.maxHp; }); expect(n, r.name).toBeGreaterThan(0); expect(ALLY[r.role].dmg).toBeGreaterThan(0); }
  });
  it('the healer closes wounds, the singer cheers, the shield is hated', () => {
    const q = brawl(['maelle', 'isaura', 'hadric']), seen = new Set<GameEvents['ally']['what']>(), hurt = new Set<number>(); q.bus.on('ally', (e) => seen.add(e.what)); q.bus.on('hit', (e) => { if (e.attacker === q.foe.id) hurt.add(e.target); });
    q.s.partner.hp = 20; run(q.sim, 14, () => { q.s.player.hp = q.s.player.maxHp; }); for (const w of ['heal', 'song', 'taunt'] as const) expect(seen.has(w), w).toBe(true); expect(hurt.has(q.sim.party.find((e) => e.name === 'Hadric')!.id)).toBe(true);
  });
  it('the fallen get up again, and a respawn mends all', () => {
    const q = brawl(['rook']), e = q.sim.party[0]; e.hp = 1; let down = false; q.s.player.x -= 0; run(q.sim, 20, () => { q.s.player.hp = q.s.player.maxHp; if (!down && e.alive) { e.hp = 1; e.x = q.foe.x; e.z = q.foe.z - 1.2; } down ||= !e.alive; }); if (down) { q.foe.alive = false; run(q.sim, PARTY.reviveTime + 1); } expect(e.alive).toBe(true); expect(e.hp).toBeGreaterThan(0);
  });
  it('never lands the last blow on a guardian, who grows with the party', () => {
    const a = make(), b = make(['rook', 'sorrel', 'corvane']), boss = (q: typeof a) => q.s.entities.find((e) => e.kind === 'boss')!; expect(boss(b).maxHp).toBeCloseTo(boss(a).maxHp * (1 + 3 * PARTY.bossHp), -1);
    b.sim.place(0, -10, 0); run(b.sim, 1); expect(b.s.bossActive).toBe(true); boss(b).hp = 3; run(b.sim, 12, () => { b.s.player.hp = b.s.player.maxHp; }); expect(boss(b).alive).toBe(true); expect(boss(b).hp).toBeGreaterThan(0); b.sim.setParty([]); expect(boss(b).maxHp).toBeGreaterThan(boss(a).maxHp);
  });
  it('comes along everywhere, floor after floor', () => { for (const f of F) { const q = make(['hadric', 'corvane', 'isaura'], f); q.sim.place(200, -100, 0); run(q.sim, 2); for (const e of q.sim.party) { expect(Math.hypot(e.x - 200, e.z + 100)).toBeLessThan(8); expect(isWalkable(e.x, e.z, 0.2)).toBe(true); } } });
});

describe('guild', () => {
  const growth = (saved?: string) => new Growth(new Bus(), saved), press = (d: { choices?: { label: string; pick(): void }[] }, t: string) => d.choices!.find((c) => c.label.startsWith(t))!.pick();
  it('is founded by asking somebody along, and is kept in the save', () => {
    const g = growth(), said: string[] = [], sent: string[][] = []; g.guild.onParty = (p) => sent.push([...p]); g.onDialogue = (d) => { said.push(d.lines.join(' ')); if (d.choices?.some((c) => c.label === GUILD_NAMES[2])) press(d, GUILD_NAMES[2]); };
    press(g.dialogue('Hadric'), 'Join us'); expect(g.state.guild).toEqual({ name: GUILD_NAMES[2], party: ['hadric'] }); press(g.dialogue('Rook'), 'Join us'); press(g.dialogue('Maelle'), 'Join us'); press(g.dialogue('Isaura'), 'Join us'); expect(g.state.guild.party).toEqual(['hadric', 'rook', 'maelle']); expect(said.at(-1)).toContain('Five on the road');
    expect(growth(g.serialize()).state.guild).toEqual(g.state.guild); press(g.dialogue('Rook'), 'Wait'); expect(sent.at(-1)).toEqual(['hadric', 'maelle']);
  });
  it('repairs a damaged save', () => { for (const bad of [undefined, null, 4, [], 'x', { party: 7, name: 3 }]) expect(tidyGuild(bad)).toEqual({ name: null, party: [] }); expect(tidyGuild({ name: 'x', party: ['rook', 'rook', '__proto__', null, 'hadric', 'maelle', 'sorrel'] })).toEqual({ name: null, party: ['rook', 'hadric', 'maelle'] }); });
  it('has missions of its own on every floor, and only the lodge shows them', () => {
    for (const f of F) { const mine = JOBS.filter((j) => j.guild && j.floor === f); expect(mine).toHaveLength(3); for (const j of mine.filter((q) => !q.boss)) { const q = make([], f), D = [...q.s.entities].filter((e) => e.kind === 'mob' && Math.hypot(e.x - j.at.x, e.z - j.at.z) < j.r); expect(D.length, j.id).toBeGreaterThanOrEqual(j.need); } }
    const g = growth(); expect(g.jobs.board().some((j) => j.guild)).toBe(false); expect(g.jobs.board(true).every((j) => j.guild && j.floor === 1)).toBe(true); expect(g.jobs.board(true).some((j) => j.boss)).toBe(false);
    g.state.cleared.push(1); expect(g.jobs.board(true).some((j) => j.boss)).toBe(true); g.jobs.take('g1-boss'); g.bus.emit('death', { id: 1, archetype: 'shardling', kind: 'mob', x: 0, z: 0 }); expect(g.jobs.ready('g1-boss')).toBe(false); g.bus.emit('death', { id: 1, archetype: 'ignis', kind: 'boss', x: 0, z: 2 }); expect(g.jobs.ready('g1-boss')).toBe(true); expect(JOB['g1-boss'].xp).toBeGreaterThan(300); expect(g.jobs.claim('g1-boss')).toBe(true);
  });
  it('puts a fallen guardian back at its post for the mission', () => { const q = make(), b = q.s.entities.find((e) => e.kind === 'boss')!; b.alive = false; b.hp = 0; q.sim.wake(0, 0, 20, true); expect(b.alive).toBe(true); expect(b.hp).toBe(b.maxHp); });
});
