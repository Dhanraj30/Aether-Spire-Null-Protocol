import { describe, expect, it } from 'vitest';
import { Bus } from '../src/core/bus';
import type { AttackId, FloorId, GameEvents, Intent, Modifiers, SkillId, Telegraph } from '../src/core/types';
import { FLOORS, LAYOUT } from '../src/core/data';
import { LINES } from '../src/combat/callouts';
import { clampToArea, inTelegraph, isWalkable, zoneAt } from '../src/combat/geometry';
import { Sim } from '../src/combat/sim';
import { ATTACKS, BASE_MODS, MOBS } from '../src/combat/tuning';
import { cmd, DT, still, strike } from './combat-bot';

const mods = (over: Partial<Modifiers> = {}): Modifiers => ({
  damage: { basic: 1, heavy: 1, slash: 1, zed: 1, circle: 1, cross: 1, burst: 1 }, ...BASE_MODS, twinFang: false, ...over,
});
function rig(floor: FloorId = 1, over: Partial<Modifiers> = {}, z = 0) {
  const bus = new Bus(), log: { k: keyof GameEvents; e: any }[] = [];
  const keys: (keyof GameEvents)[] = ['hit', 'playerHit', 'parry', 'dodge', 'switch', 'windup', 'bossPhase', 'bossAdapt', 'death', 'floorCleared', 'playerDown', 'respawn', 'sealed', 'callout', 'toast', 'unlockTwinFang', 'townHit', 'skillStart', 'assist', 'heal', 'burst', 'bossStart', 'pickup', 'warp'];
  for (const k of keys) bus.on(k, (e: any) => log.push({ k, e }));
  const sim = new Sim(bus, floor, mods(over), { seed: 3 }), s = sim.state;
  s.player.z = z; s.partner.z = z - 2;
  const step = (n = 1, intents: Intent[] = [], axes = still()) => { for (let i = 0; i < n; i++) sim.step(DT, axes, i ? [] : intents, 0); };
  const until = (f: () => boolean, max = 3600) => { let i = 0; while (!f() && i++ < max) step(); expect(i).toBeLessThan(max); };
  const of = <K extends keyof GameEvents>(k: K): GameEvents[K][] => log.filter((l) => l.k === k).map((l) => l.e);
  const boss = s.entities.find((e) => e.kind === 'boss')!;
  /** Takes the partner out of the picture for exact checks. */
  const alone = () => { s.partner.alive = false; s.partner.hp = 0; s.partner.x = 60; };
  const threat = () => s.telegraphs.find((t) => inTelegraph(t, s.player.x, s.player.z));
  return { bus, sim, s, step, until, of, log, boss, alone, threat };
}

describe('walkable area', () => {
  it('joins town, field and arena and keeps everything else out', () => {
    for (let z = -101; z < 17; z += 0.25) expect(isWalkable(0, z, 0.45), `z ${z}`).toBe(true);
    for (const [x, z] of [[14, -40], [8, -18.5], [0, 19], [30, -78]]) expect(isWalkable(x, z)).toBe(false);
    const p = { x: 40, z: -40 }; clampToArea(p, 'all', 0.45);
    expect(p.x).toBeCloseTo(10.55);
    expect([zoneAt(0, -90), zoneAt(0, -40), zoneAt(0, -10)]).toEqual(['town', 'field', 'arena']);
  });
  it('a sprinting, dashing player never leaves it or enters a collider', () => {
    const r = rig(1, {}, -90), rock = { x: 3, z: -60, r: 2 };
    r.sim.setColliders([rock]);
    for (let i = 0; i < 6000; i++) {
      const a = i * 0.013;
      r.sim.step(DT, { x: Math.sin(a * 3), y: Math.cos(a), look: 0, sprint: true }, i % 50 ? [] : [i % 100 ? strike('zed') : { type: 'dodge', dir: 1 }], a);
      expect(isWalkable(r.s.player.x, r.s.player.z, 0.4)).toBe(true);
      expect(Math.hypot(r.s.player.x - rock.x, r.s.player.z - rock.z)).toBeGreaterThan(2.3);
    }
  });
  it('mobs never enter the town, and town heals', () => {
    const r = rig(1, {}, -51);
    r.step(60); expect(r.s.lockId).not.toBeNull();
    r.s.player.z = -70; r.s.player.hp = 20;
    r.step(900);
    expect(r.s.player.hp).toBe(120);
    for (const e of r.s.entities) if (e.kind === 'mob') expect(zoneAt(e.x, e.z)).toBe('field');
  });
  it('moves at walking and sprinting speed, camera-relative', () => {
    const r = rig(1, {}, -90); r.alone();
    r.sim.step(DT, { x: 0, y: 1, look: 0, sprint: false }, [], Math.PI / 2);
    expect(r.s.player.x).toBeCloseTo(5 * DT, 3);
    r.sim.step(DT, { x: 0, y: 1, look: 0, sprint: true }, [], 0);
    expect(r.s.player.speed).toBeCloseTo(7.5, 1);
  });
});

describe('telegraphs', () => {
  it('every attack warns for at least 0.9 s, and stays put for 0.7 s before landing', () => {
    for (const a of Object.values(ATTACKS)) for (const s of a.strikes) {
      expect(s.lead, a.key).toBeGreaterThanOrEqual(0.9);
      expect(s.lead - (s.track ?? 0), a.key).toBeGreaterThanOrEqual(0.7);
    }
  });
  it('damage lands exactly when the player stands inside the drawn area', () => {
    let inside = 0, outside = 0;
    for (const floor of [1, 22, 41, 75] as FloorId[]) {
      const r = rig(floor, { maxHp: 1e6 }); r.alone(); r.step(5);
      let seen: Telegraph[] = [];
      const hits = () => r.of('playerHit').length;
      for (let i = 0; i < 14000; i++) {
        seen = r.s.telegraphs.map((t) => ({ ...t }));
        const before = hits(), a = i * 0.004;
        if (i === 9000) r.boss.hp = r.boss.maxHp * 0.3;
        r.sim.step(DT, { x: Math.sin(a), y: Math.cos(a * 1.7), look: 0, sprint: false }, [], 0);
        const p = r.s.player, covered = seen.some((t) => t.t > 0.7 && inTelegraph(t, p.x, p.z));
        if (hits() > before) { inside++; expect(covered).toBe(true); }
        else if (seen.length && !covered) outside++;
      }
    }
    expect(inside).toBeGreaterThan(60); expect(outside).toBeGreaterThan(1000);
  });
});

describe('parry', () => {
  it('negates the hit, counts it, opens the guardian and answers', () => {
    const r = rig(); r.alone();
    r.until(() => !!r.threat() && r.threat()!.dur - r.threat()!.t < 0.2);
    r.step(1, [strike('circle')]);
    r.until(() => r.of('parry').length > 0, 60);
    expect(r.of('playerHit')).toHaveLength(0);
    expect(r.s.parryStreak).toBe(1);
    r.until(() => r.of('hit').some((h) => h.skill === 'circle'), 90);
    r.until(() => r.boss.action.name === 'stagger', 120);
  });
  it('fifteen in a row unlocks the second blade; any damage resets the streak', () => {
    const r = rig(1, { maxHp: 1e6 }); r.alone();
    r.until(() => r.of('playerHit').length > 0);
    r.boss.hp = r.boss.maxHp * 0.49;
    for (let i = 0; i < 60 * 240 && !r.of('unlockTwinFang').length; i++) {
      const t = r.threat();
      r.step(1, t && t.dur - t.t < 0.12 && r.s.player.action.variant !== 'circle' && r.s.player.action.name !== 'parry' ? [strike('circle')] : []);
      const p = r.of('parry'), h = r.log.filter((l) => l.k === 'playerHit' || l.k === 'parry').at(-1);
      if (h?.k === 'playerHit') expect(r.s.parryStreak).toBe(0); else if (p.length) expect(r.s.parryStreak).toBeGreaterThan(0);
    }
    expect(r.of('unlockTwinFang')).toHaveLength(1);
    expect(r.s.player.dual).toBe(true);
  });
});

describe('skills', () => {
  const uses = (id: SkillId, over = {}) => {
    const r = rig(1, over); r.alone(); r.step(3);
    r.step(1, [strike(id as any)]); const slow = r.s.timeScale;
    r.step(200);
    return { start: r.of('skillStart')[0], hits: r.of('hit').filter((h) => h.skill).length, toast: r.of('toast'), slow, r };
  };
  it('recognised shapes slow time and dash into range; a basic cut does not', () => {
    const z = uses('zed');
    expect(z.slow).toBe(0.3); expect(z.hits).toBe(4); expect(z.r.of('assist').map((a) => a.on)).toEqual([true, false]);
    expect(uses('basic').slow).toBe(1);
  });
  it('Twin-Fang needs the unlock, else it falls back with a hint', () => {
    const no = uses('cross'), yes = uses('cross', { twinFang: true, maxHp: 1e6 });
    expect(no.start.skill).toBe('slash'); expect(no.toast.length).toBeGreaterThan(0);
    expect(yes.start).toMatchObject({ skill: 'cross', hits: 16 }); expect(yes.hits).toBe(16);
  });
  it('a strike with nobody around still plays, and one buffered during recovery follows', () => {
    const r = rig(1, {}, -96); r.step(1, [strike('slash')]);
    expect(r.s.player.action).toMatchObject({ name: 'skill', variant: 'slash' });
    r.step(70); r.step(1, [strike('zed')]); r.step(90);
    expect(r.of('skillStart').map((s) => s.skill)).toEqual(['slash', 'zed']);
  });
  it('striking a townsperson is noticed once per swing', () => {
    const r = rig(1, {}, -90), pell = r.s.entities.find((e) => e.name === 'Pell')!;
    r.s.player.x = pell.x; r.s.player.z = pell.z - 1.2;
    r.step(120, [strike('zed')]);
    expect(r.of('townHit')).toHaveLength(1);
  });
});

describe('dodge, switch, heal, burst', () => {
  it('dodging through a live hit costs nothing and charges the meter', () => {
    const r = rig(); r.alone();
    r.until(() => !!r.threat() && r.threat()!.dur - r.threat()!.t < 0.12);
    const x = r.s.player.x;
    r.step(18, [{ type: 'dodge', dir: 1 }]);
    expect(r.of('playerHit')).toHaveLength(0);
    expect(r.of('dodge').some((d) => d.perfect)).toBe(true);
    expect(r.s.burst).toBeGreaterThan(0.15);
    // Facing +Z toward the guardian, a right step goes to +X.
    expect(r.s.player.x).toBeGreaterThan(x + 1);
  });
  it('switch brings the partner in within 0.1 s, blocks the next hit and boosts the next strike', () => {
    const r = rig();
    r.until(() => r.s.switchWindow && !!r.threat() && r.threat()!.dur - r.threat()!.t < 0.5);
    r.step(1, [cmd('switch')]); r.step(6);
    expect(Math.hypot(r.s.partner.x - r.boss.x, r.s.partner.z - r.boss.z)).toBeLessThan(3);
    r.until(() => r.of('parry').some((p) => p.by === 'partner'), 60);
    expect(r.of('playerHit')).toHaveLength(0);
    expect(r.of('switch')[0]).toEqual({ success: true, window: true });
    expect(r.s.switchCooldown).toBeGreaterThan(4);
    r.step(1, [cmd('switch')]); expect(r.of('switch')[1].success).toBe(false);
  });
  it('potions heal 45 % and run out; burst needs a full meter', () => {
    const r = rig(1, {}, -53); r.alone();
    r.s.player.hp = 10; r.step(1, [cmd('heal')]);
    expect(r.s.player.hp).toBeGreaterThanOrEqual(64); expect(r.s.potions).toBe(2);
    r.step(1, [cmd('burst')]); expect(r.of('burst')).toHaveLength(0);
    r.s.burst = 1; r.step(1, [cmd('burst')]); expect(r.of('burst')).toHaveLength(1); expect(r.s.burst).toBe(0);
  });
});

describe('guardians', () => {
  it('Ignis changes from axe to blades at half health', () => {
    const r = rig(1, { maxHp: 1e6 }); r.alone(); r.step(3600);
    const before = new Set(r.of('windup').map((w) => w.attack));
    r.boss.hp = r.boss.maxHp * 0.5 + 1; r.s.player.x = r.boss.x; r.s.player.z = r.boss.z - 2;
    r.until(() => { r.step(1, [strike('slash')]); return r.of('bossPhase').length > 0; }, 600);
    const n = r.of('windup').length; r.step(3600);
    const after = new Set(r.of('windup').slice(n).map((w) => w.attack));
    expect(r.boss.phase).toBe(2);
    for (const a of ['flurry', 'spin'] as AttackId[]) { expect(before.has(a)).toBe(false); expect(after.has(a)).toBe(true); }
    expect(after.has('cleave')).toBe(false);
  });
  it('the partner cannot finish a guardian; the player clears the floor', () => {
    const r = rig(1, { maxHp: 1e6 }); r.step(5); r.boss.phase = 2; r.boss.hp = 3;
    r.step(1800); expect(r.boss.hp).toBe(1);
    r.until(() => { r.step(1, [strike('zed')]); return r.s.floorCleared; }, 600);
    expect(r.of('floorCleared')).toEqual([{ floor: 1 }]);
  });
  it('floor 75 seals on start, thins potions and opens again on defeat', () => {
    const r = rig(75, { maxHp: 1000 }); r.step(3);
    expect(r.s.sealed).toBe(true);
    r.step(300, [], { x: 0, y: -1, look: 0, sprint: true });
    expect(zoneAt(r.s.player.x, r.s.player.z)).toBe('arena');
    r.s.player.hp = 100; r.step(1, [cmd('heal')]);
    expect(r.of('heal')[0].amount).toBe(225);
    r.s.player.hp = 1; r.until(() => r.s.playerDown);
    r.until(() => !r.s.playerDown, 240);
    expect(r.s).toMatchObject({ sealed: false, bossActive: false, zone: 'town' });
    expect(r.s.player).toMatchObject({ x: LAYOUT.spawn.x, z: LAYOUT.spawn.z, hp: 1000 });
    expect(r.boss.hp).toBe(FLOORS[75].bossHp);
  });
  it('the Sentinel learns an overused skill, answers it, and forgets when the player varies', () => {
    const r = rig(75, { maxHp: 1e6 }); r.alone(); r.step(3); r.boss.maxHp = r.boss.hp = 1e6;
    const use = (id: any) => { r.step(1, [strike(id)]); r.step(150); };
    for (let i = 0; i < 10; i++) use('zed');
    expect(r.s.adapt.zed!).toBeGreaterThan(0.55);
    expect(r.of('bossAdapt')[0].habit).toBe('zed');
    expect(r.of('windup').some((w) => w.attack === 'riposte')).toBe(true);
    for (let i = 0; i < 8; i++) use((['slash', 'basic', 'circle'] as const)[i % 3]);
    expect(r.s.adapt.zed!).toBeLessThan(0.3);
    expect(Object.values(r.s.adapt).every((v) => v! < 0.55)).toBe(true);
  });
  it('learns a favoured dodge side and aims an extra thrust there', () => {
    const r = rig(75, { maxHp: 1e6 }); r.alone(); r.step(3);
    for (let i = 0; i < 12; i++) r.step(60, [{ type: 'dodge', dir: -1 }]);
    expect(r.s.adapt.dodgeLeft!).toBeGreaterThan(0.55);
    r.until(() => r.s.telegraphs.filter((t) => t.shape === 'line').length === 1 && r.s.telegraphs.length === 2 || r.s.telegraphs.filter((t) => t.shape === 'line').length === 2, 7200);
  });
});

describe('crystals', () => {
  it('two heal and one warp crystal stand off the centre line and are taken on contact', () => {
    for (const floor of [1, 22, 41, 75] as FloorId[]) {
      const r = rig(floor, {}, -90), k = r.s.pickups!;
      expect(k.map((p) => p.kind).sort()).toEqual(['heal', 'heal', 'warp']);
      for (const p of k) { expect(zoneAt(p.x, p.z)).toBe('field'); expect(Math.abs(p.x)).toBeGreaterThan(5); }
      expect([r.s.potions, r.s.maxPotions, r.s.warps]).toEqual([3, 5, 1]);
      for (const p of k) { r.s.player.x = p.x + 0.8; r.s.player.z = p.z; r.step(2); }
      expect([r.s.potions, r.s.warps]).toEqual([5, 2]);
      expect(r.of('pickup')).toHaveLength(3); expect(k.every((p) => p.taken)).toBe(true);
    }
  });
  it('a full pouch leaves them, and scenery never buries them', () => {
    const r = rig(1, {}, -90), k = r.s.pickups!, h = k.find((p) => p.kind === 'heal')!, w = k.find((p) => p.kind === 'warp')!;
    r.sim.setColliders([{ x: h.x, z: h.z, r: 1.5 }]);
    expect(Math.hypot(h.x + 8.6, h.z + 44)).toBeGreaterThan(1.9);
    r.s.potions = 5; r.s.warps = 3;
    for (const p of [h, w]) { r.s.player.x = p.x; r.s.player.z = p.z; r.step(2); expect(p.taken).toBe(false); }
  });
  it('a warp takes 0.8 s, brings both home and resets an active guardian', () => {
    const r = rig(1, { maxHp: 1e6 }); r.step(3); expect(r.s.bossActive).toBe(true); r.boss.hp = 700;
    r.step(1, [{ type: 'warp' }]); r.step(42); expect(r.of('warp')).toHaveLength(0);
    r.step(10);
    expect(r.of('warp')).toEqual([{ ok: true }]); expect(r.s.warps).toBe(0);
    expect(r.s).toMatchObject({ zone: 'town', bossActive: false, lockId: null });
    expect(zoneAt(r.s.partner.x, r.s.partner.z)).toBe('town');
    expect(r.boss.hp).toBe(r.boss.maxHp);
    r.s.player.z = -50; r.step(1); r.step(80, [{ type: 'warp' }]); expect(r.of('warp')).toHaveLength(1);
  });
  it('damage interrupts it and keeps the crystal', () => {
    const r = rig(1, { maxHp: 1e6 }); r.alone();
    r.until(() => !!r.threat() && r.threat()!.dur - r.threat()!.t < 0.4);
    r.step(70, [{ type: 'warp' }]);
    expect(r.of('playerHit').length).toBeGreaterThan(0);
    expect(r.of('warp')).toHaveLength(0); expect(r.s.warps).toBe(1); expect(r.s.zone).toBe('arena');
  });
  it('fails under the floor 75 seal, costs nothing, and the partner reacts', () => {
    const r = rig(75, { maxHp: 1e6 }); r.step(240);
    const n = r.of('callout').length;
    r.step(1, [{ type: 'warp' }]);
    expect(r.of('warp')).toEqual([{ ok: false }]); expect(r.s.warps).toBe(1); expect(r.s.zone).toBe('arena');
    expect(LINES.noWarp.text).toContain(r.of('callout').slice(n)[0]?.text);
  });
});

it('partner lines never contain a voice command word', () => {
  for (const l of Object.values(LINES).flatMap((x) => x.text)) expect(l).not.toMatch(/switch|heal|burst/i);
});
it('every floor has a tuned mob', () => { for (const f of Object.values(FLOORS)) expect(MOBS[f.mob]).toBeDefined(); });
it('ignores bad frame times', () => {
  const r = rig(); r.sim.step(NaN, still(), [], 0); r.sim.step(-1, still(), [], 0); expect(r.s.time).toBe(0);
  r.sim.step(30, still(), [], 0); expect(r.s.time).toBeLessThanOrEqual(0.051);
});
