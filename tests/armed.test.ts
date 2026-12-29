import { describe, expect, it } from 'vitest';
import { ARMED, readiness, type Threat } from '../src/combat/armed';
import { JUMP } from '../src/combat/jump';
import { Bus } from '../src/core/bus';
import type { Entity, Intent, Modifiers } from '../src/core/types';
import { Sim } from '../src/combat/sim';
import { DT, still, strike } from './combat-bot';

const mods = (): Modifiers => ({ damage: { basic: 1, heavy: 1, slash: 1, zed: 1, circle: 1, cross: 1, burst: 1 }, maxHp: 100, parryWindow: 0.6, switchWindow: 1.2, twinFang: false });
const who = (name: string) => ({ action: { name, t: 0, dur: 1, seq: 0 } }) as unknown as Entity;
const calm = (o: Partial<Threat> = {}): Threat => ({ who: who('idle'), locked: false, boss: false, finisher: false, foe: Infinity, ...o });

describe('when the sword is out', () => {
  it('stays in the scabbard in peace', () => { for (const a of ['idle', 'move', 'talk', 'jump', 'heal']) expect(readiness(0, calm({ who: who(a) }), DT)).toBe(0); });
  it('comes out for every kind of threat at once', () => {
    for (const t of [calm({ locked: true }), calm({ boss: true }), calm({ finisher: true }), calm({ foe: 5 }), ...['skill', 'dodge', 'parry', 'hurt', 'stagger'].map((a) => calm({ who: who(a) }))]) expect(readiness(0, t, DT)).toBe(ARMED.linger);
  });
  it('goes back 4 to 5 s after the last threat', () => {
    let left = readiness(0, calm({ foe: 3 }), DT), t = 0;
    while (left > 0 && t < 20) { left = readiness(left, calm(), DT); t += DT; }
    expect(t).toBeGreaterThan(4); expect(t).toBeLessThan(5);
  });
  it('does not flicker while an enemy hovers at the edge', () => {
    const edge = (ARMED.near + ARMED.keep) / 2;
    expect(readiness(0, calm({ foe: edge }), DT)).toBe(0);
    let left = ARMED.linger; for (let i = 0; i < 1200; i++) left = readiness(left, calm({ foe: edge }), DT);
    expect(left).toBe(ARMED.linger);
  });
});

function play(sim: Sim, secs: number, first: Intent[] = [], axes = still(), each?: () => void) { for (let i = 0; i < Math.round(secs / DT); i++) { sim.step(DT, axes, i ? [] : first, 0); each?.(); } }
const leap = (auto = false): Intent => ({ type: 'jump', dir: 0, auto });

describe('jump and sword in the fight itself', () => {
  it('starts sheathed, draws in the same step as an attack, and calms down again', () => {
    const sim = new Sim(new Bus(), 1, mods(), { seed: 3 }), p = sim.state.player; play(sim, 0.5);
    expect(p.armed).toBe(false); expect(sim.state.partner.armed).toBe(false);
    sim.step(DT, still(), [strike('basic')], 0); expect(p.action.name).toBe('skill'); expect(p.armed).toBe(true);
    play(sim, 7); expect(p.armed).toBe(false);
  });
  it('rises about 1.2 m and is back after about 0.62 s, keeping the run', () => {
    const bus = new Bus(), sim = new Sim(bus, 1, mods(), { seed: 3 }), p = sim.state.player; const seen: string[] = [];
    bus.on('jump', (e) => { if (e.id === p.id) seen.push('jump'); }); bus.on('land', (e) => { if (e.id === p.id) seen.push('land'); });
    const run = { ...still(), y: 1 }; play(sim, 0.3, [], run); const z = p.z; let top = 0, air = 0;
    play(sim, 0.9, [leap(true)], run, () => { top = Math.max(top, p.air ?? 0); if (p.air) air += DT; });
    expect(top).toBeGreaterThan(1.1); expect(top).toBeLessThan(1.25); expect(Math.abs(air - JUMP.time)).toBeLessThan(0.05);
    expect(seen).toEqual(['jump', 'land']); expect(p.z - z).toBeGreaterThan(3.8); expect(p.air).toBe(0); expect(p.action.name).toBe('move');
  });
  it('the shared key dodges while the sword is out, and V still jumps', () => {
    const sim = new Sim(new Bus(), 1, mods(), { seed: 3 }), p = sim.state.player; play(sim, 1.2, [strike('basic')]);
    sim.step(DT, still(), [leap(true)], 0); expect(p.action.name).toBe('dodge'); play(sim, 1);
    sim.step(DT, still(), [leap()], 0); expect(p.action.name).toBe('jump');
  });
  it('no jump during a blow; a blow pressed in the air lands after the jump', () => {
    const sim = new Sim(new Bus(), 1, mods(), { seed: 3 }), p = sim.state.player; play(sim, 0.1, [strike('slash')]);
    sim.step(DT, still(), [leap()], 0); expect(p.action.name).toBe('skill');
    play(sim, 4); play(sim, 0.2, [leap()]); expect(p.air).toBeGreaterThan(0.3);
    sim.step(DT, still(), [strike('basic')], 0); expect(p.action.name).toBe('jump');
    play(sim, 0.55); expect(p.action.name).toBe('skill'); expect(p.air).toBe(0);
  });
});
