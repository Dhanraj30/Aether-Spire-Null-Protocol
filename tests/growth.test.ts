import { describe, expect, it } from 'vitest';
import { Bus } from '../src/core/bus';
import { FLOORS } from '../src/core/data';
import type { SkillId } from '../src/core/types';
import { Growth, QUEST_ID } from '../src/growth/growth';
import { forgeCost, MAX_FORGE, WEAPONS } from '../src/growth/content';
import { swordShape } from '../src/actors/swords';
import { outline } from '../src/actors/sword-kit';
import type { Dialogue } from '../src/ui/types';

const setup = (saved?: string) => { const bus = new Bus(); return { bus, g: new Growth(bus, saved) }; };
const mob = (bus: Bus) => bus.emit('death', { id: 9, archetype: 'shardling', kind: 'mob', x: 0, z: 0 });
const use = (bus: Bus, skill: SkillId) => {
  bus.emit('skillStart', { skill, hits: 2, dur: 1, angle: 0 });
  for (let i = 0; i < 2; i++) bus.emit('hit', { attacker: 1, target: 9, amount: 1, x: 0, y: 0, z: 0, heavy: false, skill });
};
const pick = (d: Dialogue, i = 0) => d.choices![i].pick();
const quest = (g: Growth) => g.state.quests.find((q) => q.id === QUEST_ID);

describe('growth', () => {
  it('skills grow through use, more slowly when one is repeated on mobs', () => {
    const a = setup(), b = setup();
    for (let i = 0; i < 8; i++) { use(a.bus, 'zed'); use(b.bus, i % 2 ? 'zed' : 'slash'); }
    const xp = (g: Growth, id: SkillId) => g.state.skills[id].xp + (g.state.skills[id].level - 1) * 60;
    expect(xp(a.g, 'zed')).toBeGreaterThan(0);
    expect(xp(a.g, 'zed')).toBeLessThan(xp(b.g, 'zed') + xp(b.g, 'slash'));
  });
  it('levels, weapons and skills feed back into combat', () => {
    const { bus, g } = setup(), before = g.modifiers();
    for (let i = 0; i < 20; i++) mob(bus);
    expect(g.state.level).toBeGreaterThan(1);
    expect(g.modifiers().maxHp).toBeGreaterThan(before.maxHp);
    const power = g.modifiers().damage.zed;
    g.equip('nulledge'); expect(g.state.equipped).toBe('wayfarer');
    g.addWeapon('cinderbrand'); g.equip('cinderbrand');
    expect(g.modifiers().damage.zed).toBeCloseTo(power * 1.14);
  });
  it('karma falls for striking townspeople and can always be earned back', () => {
    const { bus, g } = setup();
    for (let i = 0; i < 10; i++) bus.emit('townHit', { id: 5 });
    expect(g.state.karma).toBe('crimson');
    for (let i = 0; i < 20 && g.state.karma !== 'green'; i++) pick(g.dialogue('Gate Guard'));
    expect(g.state.karma).toBe('green');
  });
  it('clearing a floor unlocks the next one and Twin-Fang is stored', () => {
    const { bus, g } = setup();
    expect(g.state.unlocked).toEqual([1]);
    bus.emit('floorCleared', { floor: 1 }); expect(g.state.unlocked).toEqual([1, 22]);
    bus.emit('unlockTwinFang', {}); expect(g.modifiers().twinFang).toBe(true);
  });
  it('every townsperson on every floor has something to say in every mood', () => {
    for (const karma of [-90, -20, 10, 80]) for (const cleared of [false, true]) {
      const { bus, g } = setup();
      if (cleared) for (const f of [1, 22, 41, 75] as const) bus.emit('floorCleared', { floor: f });
      g.addKarma(karma - g.state.karmaValue);
      for (const f of Object.values(FLOORS)) for (const n of f.npcs) {
        const d = g.dialogue(n.name); expect(d.who).toBe(n.name); expect(d.lines.join('').length).toBeGreaterThan(15);
      }
    }
  });
});

describe('The Unsigned Blade', () => {
  it.each(['clean', 'kind'])('completes by the %s route', (route) => {
    const { bus, g } = setup(), replies: Dialogue[] = []; g.onDialogue = (d) => replies.push(d);
    expect(quest(g)).toBeUndefined();
    pick(g.dialogue('Brannoc')); expect(quest(g)!.done).toBe(false); expect(replies).toHaveLength(1);
    expect(g.dialogue('Brannoc').choices).toBeUndefined();
    for (let i = 0; i < 3; i++) mob(bus);
    pick(g.dialogue('Brannoc')); expect(g.stage).toBe('trial'); expect(g.count('ember')).toBe(0);
    g.addKarma(-g.state.karmaValue);
    bus.emit('bossStart', { id: 1, name: '' });
    if (route === 'kind') bus.emit('heal', { amount: 1, hp: 1 });
    bus.emit('floorCleared', { floor: 1 });
    if (route === 'kind') {
      expect(g.trialPassed).toBe(false); expect(g.dialogue('Brannoc').choices!.some((c) => c.label === 'Sign it.')).toBe(false);
      pick(g.dialogue('Pell')); pick(g.dialogue('Isolde'));
    }
    pick(g.dialogue('Brannoc'));
    expect(quest(g)!.done).toBe(true); expect(quest(g)!.steps.every((s) => s.done)).toBe(true);
    expect(g.state.equipped).toBe('unsigned');
    g.equip('wayfarer'); g.equip('unsigned'); expect(g.state.equipped).toBe('unsigned');
  });
});

describe('saves', () => {
  it('round trips', () => {
    const { bus, g } = setup();
    for (let i = 0; i < 6; i++) { mob(bus); use(bus, 'zed'); }
    pick(g.dialogue('Brannoc')); pick(g.dialogue('Pell')); bus.emit('floorCleared', { floor: 1 }); bus.emit('unlockTwinFang', {}); g.equip('cinderbrand');
    const h = setup(g.serialize()).g;
    expect(h.state).toEqual(g.state); expect(h.stage).toBe(g.stage); expect(h.serialize()).toBe(g.serialize());
  });
  it('survives corrupt input', () => {
    const fresh = setup().g.state;
    for (const bad of ['', '{', 'null', '[]', '7', '"x"', '{"skills":null,"items":[null,[1,2],["ember",-4]],"weapons":["constructor",3],"level":"9"}']) {
      expect(setup(bad).g.state).toEqual(fresh);
    }
    const g = setup('{"level":1e9,"xp":-5,"karma":-1e9,"equipped":"nulledge","cleared":[1,1,99],"skills":{"zed":{"level":3}}}').g;
    expect(g.state).toMatchObject({ level: 40, xp: 0, karmaValue: -100, karma: 'crimson', equipped: 'wayfarer', cleared: [1], unlocked: [1, 22] });
    expect(g.state.skills.zed.level).toBe(3);
  });
});

describe('the smith', () => {
  const lit = (saved?: string) => { const s = setup(saved); s.g.discover(); s.g.give('ember', 3); s.g.handShards(); return s; };
  it('works no blade before his fire is lit, and offers it afterwards', () => {
    const { g } = setup(); g.give('ember', 50); expect(g.improve('wayfarer')).toBe(false); expect(g.count('ember')).toBe(50);
    const h = lit().g; let open = 0; h.onForge = () => { open++; };
    h.dialogue('Brannoc').choices!.find((c) => c.label === 'Improve a blade')!.pick(); expect(open).toBe(1);
  });
  it('takes the exact price, three times, and never without it', () => {
    for (const id of Object.keys(WEAPONS)) {
      const { g } = lit(); g.addWeapon(id);
      for (let l = 0; l < MAX_FORGE; l++) {
        const cost = forgeCost(id, l)!; expect(cost.length).toBeGreaterThan(0);
        for (const [i, n] of cost) g.give(i, n - 1);
        expect(g.improve(id)).toBe(false); expect(g.levelOf(id)).toBe(l);
        for (const [i] of cost) g.give(i, 1);
        expect(g.improve(id)).toBe(true); expect(g.levelOf(id)).toBe(l + 1); for (const [i] of cost) expect(g.count(i)).toBe(0);
      }
      expect(forgeCost(id, MAX_FORGE)).toBeNull(); expect(g.improve(id)).toBe(false);
    }
  });
  it('adds a little power, 12 % at most, to that blade alone, and tells the others', () => {
    const { bus, g } = lit(), before = g.modifiers().damage.basic, told: unknown[] = []; bus.on('weapon', (e) => told.push(e));
    g.addWeapon('cinderbrand'); g.give('ember', 99); g.give('scale', 99); for (let i = 0; i < 5; i++) g.improve('wayfarer');
    expect(g.modifiers().damage.basic).toBeCloseTo(before * 1.12); g.equip('cinderbrand'); expect(g.modifiers().damage.basic).toBeCloseTo(before * 1.14);
    expect(told).toEqual([{ id: 'cinderbrand', level: 0, fresh: true }, ...[1, 2, 3].map((level) => ({ id: 'wayfarer', level, fresh: false }))]);
  });
  it('is saved; old and damaged saves load', () => {
    const { g } = lit(); g.addWeapon('hartsong'); g.give('ember', 9); g.improve('hartsong'); g.improve('hartsong');
    const h = setup(g.serialize()).g; expect(h.levelOf('hartsong')).toBe(2); expect(h.state).toEqual(g.state);
    const old = JSON.parse(g.serialize()); delete old.forged;
    const o = setup(JSON.stringify(old)).g; expect(o.state.weapons.map((w) => [w.id, w.level])).toEqual([['wayfarer', 0], ['hartsong', 0]]);
    const bad = setup(JSON.stringify({ ...old, forged: { hartsong: 99, nulledge: 3, wayfarer: 'x', constructor: 2 } })).g; expect(bad.levelOf('hartsong')).toBe(3); expect(bad.levelOf('nulledge')).toBe(0); expect(bad.levelOf('wayfarer')).toBe(0);
  });
});

describe('swords', () => {
  it('every blade has its own shape, fits its scabbard, and keeps its length', () => {
    const seen = new Set<string>();
    for (const slim of [false, true]) for (const id of Object.keys(WEAPONS)) for (let lv = 0; lv <= MAX_FORGE; lv++) {
      const { sword, sheath, tip } = swordShape(id, lv, slim), z = sword.g.pos.filter((_, i) => i % 3 === 2), key = sword.g.pos.map((v) => v.toFixed(3)).join();
      expect(sword.g.pos.every(Number.isFinite)).toBe(true); expect(sword.g.tris).toBeLessThan(2500); expect(sheath.g.tris).toBeLessThan(700);
      const long = Math.max(...z) - Math.min(...z), was = slim ? 1.092 : 1.166; expect(Math.abs(long / was - 1), `${id} ${lv} ${slim}`).toBeLessThan(0.08); expect(tip).toBeCloseTo(Math.max(...z), 2);
      if (lv !== 1) { expect(seen.has(key)).toBe(false); seen.add(key); } // the first step is engraving only
      for (const b of sword.blades) { const at = outline(b), sh = sheath.scabbardAt!; for (let q = 0.16; q < b.z1; q += 0.02) { const o = at(q)!; expect(sh.F(q)).toBeGreaterThanOrEqual(o.f - 0.001); expect(sh.K(q)).toBeLessThanOrEqual(o.b + 0.001); } }
    }
  });
});
