import { describe, expect, it } from 'vitest';
import { Bus } from '../src/core/bus';
import { FLOORS, MEET, NAMES } from '../src/core/data';
import { BASE_LOOK } from '../src/core/look';
import type { Intent, MoveAxes } from '../src/core/types';
import { Growth } from '../src/growth/growth';
import { CHATTY } from '../src/growth/chatter';
import { Sim } from '../src/combat/sim';
import { Opening } from '../src/story/opening';
import type { Dialogue } from '../src/ui/types';

const STILL: MoveAxes = { x: 0, y: 0, look: 0, sprint: false };
function game(saved?: string, who: 'hero' | 'vanguard' = 'hero') {
  const bus = new Bus(), g = new Growth(bus, saved); if (!saved) g.begin(who, 'Arin', { ...BASE_LOOK[who], hair: '#6e4027' });
  const sim = new Sim(bus, 1, g.modifiers(), { seed: 5, lead: g.state.lead, names: g.state.names, ...(!g.joined && { post: MEET }) });
  const log: string[] = []; let open: Dialogue | null = null; bus.on('callout', (e) => log.push(`${e.who}: ${e.text}`));
  const story = new Opening(bus, g, sim, { film: (s, done) => { log.push(`film ${s.length}`); done(); }, talk: (e, d) => { log.push(`talk ${e.name}`); open = d; }, busy: () => !!open });
  g.onDialogue = (d) => { open = d; };
  const run = (sec: number, act?: () => Intent[]) => { for (let t = 0; t < sec; t += 1 / 30) { sim.step(1 / 30, STILL, act?.() ?? [], 0); story.update(1 / 30); } };
  /** Answers with the first choice, or just closes it. */
  const answer = (choose = true) => { for (let i = 0; i < 5 && open; i++) { const d: Dialogue = open; open = null; if (choose) d.choices?.[0].pick(); } };
  return { bus, g, sim, s: sim.state, story, run, answer, log, talking: () => open };
}
const fight = (o: ReturnType<typeof game>) => { for (let i = 0; i < 60 && o.story.beat === 'fight'; i++) { const p = o.s.player, f = o.s.entities.find((e) => e.kind === 'mob' && e.alive && Math.hypot(e.x - MEET.x, e.z - MEET.z) < 12); p.hp = p.maxHp; if (f) o.sim.place(f.x, f.z - 1.5, 0); else o.sim.place(o.s.partner.x, o.s.partner.z - 2, 0); let first = true; o.run(0.8, () => (first ? ((first = false), [{ type: 'strike', shape: 'slash', angle: 0.7, confidence: 1 }]) : [])); } };

describe('the opening', () => {
  for (const who of ['hero', 'vanguard'] as const) it(`goes from the ledger to walking as two, playing ${who}`, () => {
    const o = game(undefined, who), mate = who === 'hero' ? NAMES.partner : NAMES.hero;
    expect(o.s.alone).toBe(true); expect(o.s.player.name).toBe('Arin'); expect(o.s.partner.name).toBe(mate); expect(Math.hypot(o.s.partner.x - MEET.x, o.s.partner.z - MEET.z)).toBeLessThan(0.1);
    expect(o.g.goal()?.text).toContain(NAMES.registrar);
    o.run(1.5); expect(o.log).toContain(`talk ${NAMES.registrar}`); expect(o.story.beat).toBe('sign'); o.answer(); o.run(1);
    expect(o.g.flags.has('ledger')).toBe(true); expect(o.g.goal()?.text).toContain(mate); o.run(3); expect(o.s.partner.z).toBeCloseTo(MEET.z, 0);
    o.sim.place(0, -60, 0); o.run(0.5); expect(o.story.beat).toBe('fight'); fight(o);
    expect(o.story.beat).toBe('meet'); expect(o.log.at(-1)).toBe(`talk ${mate}`); o.answer(); o.run(1);
    expect(o.story.beat).toBe('done'); expect(o.s.alone).toBe(false); expect(o.g.joined).toBe(true);
    o.sim.place(-100, -50, 0); o.run(14); expect(o.g.flags.has('home')).toBe(true); expect(o.log.some((l) => l.startsWith(`${mate}: Smoke`))).toBe(true); expect(o.g.state.quests.find((q) => q.id === 'first')?.done).toBe(true);
    expect(Math.hypot(o.s.partner.x - o.s.player.x, o.s.partner.z - o.s.player.z)).toBeLessThan(5);
  });
  it('goes on when a conversation is closed without an answer', () => {
    const o = game(); o.run(1.5); o.answer(false); o.run(1); expect(o.g.flags.has('ledger')).toBe(true);
  });
  it('leaves the last blow to the player, and picks up again after a fall or a reload', () => {
    const o = game(); o.run(1.5); o.answer(); o.run(1); o.sim.place(0, -61, 0); o.run(0.5); o.s.player.hp = 1e6; o.sim.place(0, -80, 0); o.run(12);
    expect(o.s.entities.filter((e) => e.kind === 'mob' && !e.alive).length).toBe(0); expect(o.story.beat).toBe('fight');
    const again = game(o.g.serialize()); expect(again.g.state.names.hero).toBe('Arin'); expect(again.g.state.look.hero.hair).toBe('#6e4027'); expect(again.s.alone).toBe(true); expect(again.story.beat).toBe('walk');
  });
  it('refuses to switch or change who leads while alone', () => {
    const o = game(), said: string[] = []; o.bus.on('toast', (e) => said.push(e.text)); o.sim.step(1 / 30, STILL, [{ type: 'command', command: 'switch', source: 'key' }, { type: 'lead' }], 0);
    expect(said).toEqual(['You are on your own for now.', 'You are on your own for now.']); expect(o.s.player.archetype).toBe('hero');
  });
  it('gives climbs from before the opening their partner at once', () => {
    const old = JSON.stringify({ v: 1, level: 4, lead: 'vanguard', cleared: [], flags: ['map-asked'] }), o = game(old); expect(o.g.joined).toBe(true); expect(o.s.alone).toBe(false); expect(o.s.player.name).toBe(NAMES.partner); expect(o.story.beat).toBe('done');
  });
});
describe('people', () => {
  it('everyone has something to say, and one place to be', () => {
    for (const f of [1, 22, 41, 75] as const) for (const n of FLOORS[f].npcs) { const g = new Growth(new Bus()); g.floor = f; const d = g.dialogue(n.name); expect(d.lines[0], n.name).not.toBe('...'); expect(n.look ?? n.archetype === 'climber', n.name).toBeTruthy(); }
    expect(CHATTY.length).toBeGreaterThan(15);
  });
  it('those who walk get around and come back', () => {
    const o = game(), v = o.s.entities.find((e) => e.name === 'Vesna')!, x0 = v.x, z0 = v.z; let far = 0; for (let i = 0; i < 60; i++) { o.run(1); far = Math.max(far, Math.hypot(v.x - x0, v.z - z0)); if (o.talking()) o.answer(); } expect(far).toBeGreaterThan(8);
  });
});
