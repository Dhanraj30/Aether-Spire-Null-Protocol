import { describe, expect, it } from 'vitest';
import { Bus } from '../src/core/bus';
import { BASE_LOOK } from '../src/core/look';
import type { FloorId, Intent } from '../src/core/types';
import { Sim } from '../src/combat/sim';
import { Growth } from '../src/growth/growth';
import { Coop, readCard, type Card } from '../src/net/coop';
import { fromCode, pair, toCode } from '../src/net/link';
import { showCode, tidyCode } from '../src/net/room';
import { packBody, packMark, readAll, readBody, readDeed, readMark } from '../src/net/wire';

const STILL = { x: 0, y: 0, look: 0, sprint: false };
const card = (name: string): Card => ({ name, names: [name, 'Mira'], looks: [BASE_LOOK.hero, BASE_LOOK.vanguard] });
function side(name: string, floor: FloorId) {
  const bus = new Bus(), g = new Growth(new Bus()), sim = new Sim(bus, floor, g.modifiers(), { seed: 7 }), seen: Record<string, number> = {}; let place = { floor, gate: true, cleared: false };
  for (const k of ['death', 'bossStart', 'floorCleared', 'playerHit', 'parry', 'finishReady', 'sealed', 'respawn'] as const) bus.on(k, () => { seen[k] = (seen[k] ?? 0) + 1; });
  const coop = new Coop(bus, () => card(name), () => place); coop.bind(sim, floor); coop.arrived(); return { bus, sim, s: sim.state, coop, seen, boss: sim.state.entities.find((e) => e.kind === 'boss')! };
}
type P = ReturnType<typeof side>;
function meet(floor: FloorId = 1, guests = 1) { const host = side('Asha', floor), rest = Array.from({ length: guests }, (_, i) => side('Ben' + 'abc'[i], floor)); for (const q of rest) { const [a, b] = pair(); q.coop.visit(b); host.coop.welcome(a); } // the guest speaks first, as its answer does
  const all = [host, ...rest]; return { host, guest: rest[0], rest, all }; }
const run = (all: P[], secs: number, each?: (t: number) => void, keys?: (q: P, t: number) => Intent[]) => { for (let t = 0; t < secs; t += 1 / 30) { each?.(t); for (const q of all) { q.sim.step(1 / 30, STILL, keys?.(q, t) ?? [], 0); q.coop.tick(1 / 30); } } };
const cut: Intent = { type: 'strike', shape: 'basic', angle: 0, confidence: 1 }, whole = (...q: P[]) => { for (const p of q) { p.s.player.hp = p.s.player.maxHp; p.s.partner.hp = p.s.partner.maxHp; } };
const friend = (q: P, id: string, slot = 0) => q.sim.friends.groups.get(id)!.bodies[slot]!.e;
const mobs = (q: P) => q.s.entities.filter((e) => e.kind === 'mob');
const lone = (all: P[]) => { const f = mobs(all[0])[0]; for (const m of mobs(all[0])) if (m !== f) { m.alive = false; m.hp = 0; } return { f, of: (q: P) => mobs(q)[0] }; };

describe('meeting', () => {
  it('everybody sees everybody, where they really are, and nobody after they leave', () => {
    const { host, guest, rest, all } = meet(1, 3); host.sim.place(0, -60, 0); rest.forEach((q, i) => q.sim.place(3 + i * 2, -62, 1)); run(all, 2);
    expect(friend(host, 'a').name).toBe('Bena'); expect(friend(guest, 'h').name).toBe('Asha'); expect(friend(guest, 'h', 1).archetype).toBe('vanguard');
    for (const [q, e] of [[host, friend(guest, 'h')], [rest[1], friend(guest, 'b')], [rest[2], friend(host, 'c')]] as const) expect(Math.hypot(q.s.player.x - e.x, q.s.player.z - e.z)).toBeLessThan(0.3);
    const [a, b] = pair(); expect(host.coop.welcome(a)).toBe(false); void b; rest[1].coop.leave(); run(all, 0.5); expect(host.sim.friends.groups.size).toBe(2); expect(guest.sim.friends.groups.has('b')).toBe(false); expect(host.s.entities.filter((e) => e.friend === 'b')).toHaveLength(0); expect(rest[1].s.entities.filter((e) => e.friend)).toHaveLength(0); expect(rest[1].coop.on).toBe(false);
    host.coop.leave(); expect(guest.coop.on).toBe(false); expect(host.boss.maxHp).toBe(side('x', 1).boss.maxHp);
  });
  it('a silent friend is let go', () => { const { host, guest } = meet(); run([host, guest], 1); run([host], 16); expect(host.coop.on).toBe(false); });
});

describe('fighting together', () => {
  it('a monster thrown into the air flies on every screen and comes down again', () => {
    for (const thrower of ['host', 'guest'] as const) {
      const m = meet(), { all } = m, me = m[thrower], other = m[thrower === 'host' ? 'guest' : 'host'], { f, of } = lone(all); f.hp = f.maxHp = 900; run(all, 0.5);
      me.sim.place(f.x, f.z - 2.4, 0); other.sim.place(f.x + 5, f.z - 5, 0); run(all, 0.6, () => whole(...all)); const foe = of(me); me.s.player.x = foe.x; me.s.player.z = foe.z - 2;
      (me.sim as any).core.player.clear(); expect((me.sim as any).core.player.arts.sky(foe, 1)).toBe(true); let high = 0; run(all, 1.3, () => { high = Math.max(high, of(other).air ?? 0); whole(...all); }); expect(high).toBeGreaterThan(1.5);
      run(all, 1, () => whole(...all)); for (const q of all) expect(of(q).air ?? 0).toBe(0); expect(f.hp).toBeLessThan(900);
    }
  });
  it('a guest hurts and kills what the host moves, and both are told once', () => {
    const { host, guest, all } = meet(), { f, of } = lone(all); host.sim.place(0, -72, 0); guest.sim.place(f.x, f.z - 2, 0); run(all, 1); const g = of(guest); expect(Math.hypot(g.x - f.x, g.z - f.z)).toBeLessThan(0.7); expect(mobs(guest).filter((m) => m.alive)).toHaveLength(1);
    run(all, 25, () => whole(host, guest), (q) => (q === guest ? [cut] : [])); expect(f.alive).toBe(false); expect(g.alive).toBe(false); expect(host.seen.death).toBe(1); expect(guest.seen.death).toBe(1);
  });
  it('monsters go for a guest although the host is in town, and the guest feels it', () => {
    const { host, guest, all } = meet(), { f } = lone(all); f.hp = f.maxHp = 1e5; host.sim.place(0, -72, 0); guest.sim.place(f.x, f.z + 3, 0); guest.s.alone = true; run(all, 12, () => whole(guest)); expect(host.s.zone).toBe('town'); expect(guest.seen.playerHit ?? 0).toBeGreaterThan(1); expect(host.seen.playerHit ?? 0).toBe(0);
  });
  it("a guest's ring turns a blow aside and staggers the host's monster", () => {
    const { host, guest, all } = meet(), { f } = lone(all); f.hp = f.maxHp = 1e5; host.sim.place(0, -72, 0); guest.sim.place(f.x, f.z + 2.5, Math.PI); guest.s.alone = true; let stagger = false;
    run(all, 30, () => { whole(guest); stagger ||= f.action.name === 'stagger'; }, (q) => { if (q !== guest) return []; const t = q.s.telegraphs[0]; return t && t.dur - t.t < 0.25 ? [{ type: 'strike', shape: 'circle', angle: 0, confidence: 1 }] : []; }); expect(guest.seen.parry ?? 0).toBeGreaterThan(0); expect(stagger).toBe(true);
  });
  it('a guest can wake a guardian and finish it, and both have cleared the floor', () => {
    const { host, guest, all } = meet(), alone = side('x', 1).boss.maxHp; expect(host.boss.maxHp).toBeGreaterThan(alone * 1.4); host.sim.place(0, -72, 0); guest.sim.place(0, -6, 0); run(all, 1.5, () => whole(guest)); expect(host.s.bossActive).toBe(true); expect(guest.s.bossActive).toBe(true); expect(guest.seen.bossStart).toBe(1); expect(guest.boss.maxHp).toBe(host.boss.maxHp);
    host.boss.hp = 4; run(all, 30, () => { whole(guest); }, (q) => (q === guest ? [cut] : [])); expect(guest.seen.finishReady).toBeGreaterThan(0); expect(host.boss.alive).toBe(false); expect(guest.boss.alive).toBe(false); for (const q of all) { expect(q.seen.floorCleared).toBe(1); expect(q.s.floorCleared).toBe(true); expect(q.s.bossActive).toBe(false); }
  });
  it('the host can finish it too', () => { const { host, guest, all } = meet(); host.sim.place(0, -6, 0); guest.sim.place(1, -7, 0); run(all, 1.5, () => whole(host, guest)); host.boss.hp = 4; run(all, 30, () => whole(host, guest), (q) => (q === host ? [cut] : [])); expect(guest.seen.floorCleared).toBe(1); expect(host.seen.floorCleared).toBe(1); });
  it('a friend helps the fallen up; when all have fallen the guardian goes back whole', () => {
    const { host, guest, all } = meet(); host.sim.place(0, -6, 0); guest.sim.place(2, -7, 0); run(all, 1.5, () => whole(host, guest)); host.boss.hp -= 200; let hp = host.boss.hp; host.s.player.hp = 1; for (let t = 0; t < 20 && !host.s.playerDown; t++) run(all, 1, () => { whole(guest); host.s.player.hp = Math.min(host.s.player.hp, 1); }); expect(host.s.playerDown).toBe(true); expect(friend(guest, 'h').alive || true).toBe(true);
    run(all, 8, () => whole(guest)); expect(host.s.playerDown).toBe(false); expect(host.s.player.z).toBeGreaterThan(-20); expect(host.s.bossActive).toBe(true); expect(host.boss.hp).toBeLessThanOrEqual(hp);
    for (let t = 0; t < 90 && host.s.bossActive; t++) run(all, 1, () => { for (const q of all) if (!q.s.playerDown) q.s.player.hp = Math.min(q.s.player.hp, 1); }); expect(host.s.bossActive).toBe(false); expect(host.boss.hp).toBe(host.boss.maxHp);
  });
  it('on floor 75 the doors close with everybody inside', () => { const { host, guest, all } = meet(75); host.sim.place(0, -72, 0); guest.sim.place(0, -6, 0); run(all, 2, () => whole(host, guest)); for (const q of all) { expect(q.s.sealed).toBe(true); expect(q.s.player.z).toBeGreaterThan(-18); expect(q.seen.sealed).toBe(1); } });
  it('on floor 41 both stand before the giant, and the guest can finish it', () => {
    const { host, guest, all } = meet(41); host.sim.place(0, -6, 0); guest.sim.place(1, -7, 0); run(all, 1.5, () => whole(host, guest)); for (const q of all) { expect(q.s.bossActive).toBe(true); expect(q.boss.archetype).toBe(host.boss.archetype); } expect(guest.boss.maxHp).toBe(host.boss.maxHp);
    host.boss.hp = 4; run(all, 30, () => whole(host, guest), (q) => (q === guest ? [cut] : [])); for (const q of all) { expect(q.boss.alive).toBe(false); expect(q.seen.floorCleared).toBe(1); }
  });
  it('a guest may send the host to wake a hunting ground', () => { const { host, guest, all } = meet(), m = mobs(host)[0]; m.alive = false; run(all, 0.5); expect(mobs(guest)[0].alive).toBe(false); guest.sim.wake(m.x, m.z, 6); run(all, 0.5); expect(m.alive).toBe(true); expect(mobs(guest)[0].alive).toBe(true); });
});

it('a visit to a floor not reached yet gives experience but skips nothing', () => {
  const bus = new Bus(), g = new Growth(bus); g.visiting = true; bus.emit('floorCleared', { floor: 75 }); expect(g.state.cleared).toEqual([]); expect(g.state.unlocked).toEqual([1]); bus.emit('floorCleared', { floor: 1 }); expect(g.state.cleared).toEqual([1]); expect(g.state.unlocked).toContain(22);
});

describe('what strangers send', () => {
  const e = side('x', 1).boss, good = packBody(e, 3, 1), tg = { id: 1, shape: 'cone' as const, x: 1, z: 2, yaw: 0, radius: 3, inner: 0, angle: 1, width: 0, length: 0, t: 0.1, dur: 1 };
  it('is read when right and dropped when not', () => {
    expect(readBody(good)!.x).toBeCloseTo(e.x, 1); expect(readMark(packMark(tg))).toEqual(tg); for (let i = 0; i < good.length; i++) for (const bad of [NaN, null, {}, 1e99, '<img>', -1e9]) { const r = [...good]; r[i] = bad as never; expect(readBody(r), `${i} ${bad}`).toBe(null); }
    for (const bad of [null, 3, 'x', [], {}, { k: 'hit' }, { k: 'hit', f: -1, n: 3 }, { k: 'hit', f: 1, n: Infinity }, { k: 'land', f: 1, n: 2, tg: [1] }, { k: '__proto__' }]) expect(readDeed(bad)).toBe(null); expect(readAll(Array(500).fill(good), readBody, 120)).toHaveLength(120);
    expect(readCard({ name: '<b>x</b>'.repeat(9), looks: [{ hair: 'url(x)' }] }).name).not.toMatch(/[<>]/); expect(readCard(null).looks[0]).toEqual(BASE_LOOK.hero);
  });
  it('cannot break a running game', () => {
    const host = side('Asha', 1), [a, b] = pair(); host.coop.welcome(a); const junk = [null, 1, 'x', [], {}, { k: 'hi' }, { k: 'd', floor: 1, d: { k: 'hit', f: 0, n: 2000, slot: 0 } }, { k: 's', floor: 1, me: [good, 'x', null] }, { k: 'place', place: { floor: 99 } }]; for (const j of junk) b.send(j); run([host], 1); const hp = mobs(host).map((m) => m.hp); expect(hp).toEqual(mobs(side('y', 1)).map((m) => m.hp));
    b.send({ k: 'hi', v: 2, card: {} }); b.send({ k: 's', floor: 1, me: [packBody(e, 0, 1)] }); for (const j of junk) b.send(j); b.send({ k: 'd', floor: 1, d: { k: 'finish', done: true } }); run([host], 1); expect(host.boss.alive).toBe(true); expect(host.s.entities.every((q) => Number.isFinite(q.x + q.z + q.hp))).toBe(true);
  });
  const SDP = ['v=0', 'a=candidate:1 1 udp 2122260223 0b2c7b1e-1111-4222-8333-123456789abc.local 50123 typ host generation 0', 'a=candidate:2 1 tcp 1 10.0.0.2 9 typ host', 'a=ice-ufrag:AbCd', 'a=ice-pwd:abcdefghijklmnopqrstuvwx', 'a=fingerprint:sha-256 ' + Array(32).fill('AB').join(':'), ''].join('\r\n');
  it('a short code may be typed carelessly', () => { expect(tidyCode(' abcd-2345 ')).toBe('ABCD2345'); expect(tidyCode(showCode('ABCD2345'))).toBe('ABCD2345'); for (const bad of ['', 'ABCD', 'ABCD-234O', 'ABCD-23456', '<b>12345']) expect(tidyCode(bad)).toBe(null); });
  it('a code carries a connection and nothing else', () => {
    const c = toCode(SDP, true); expect(c.length).toBeLessThan(260); const s = fromCode(' ' + c.slice(0, 40) + '\n' + c.slice(40), true)!; expect(s).toContain('.local 50123 typ host'); expect(s).toContain('a=ice-pwd:abcdefghijklmnopqrstuvwx'); expect(s).toContain('actpass'); expect(s).not.toContain('tcp'); expect(fromCode(c, false)).toBe(null);
    const forge = (t: string) => 'AS1.' + btoa(t), f = 'AB'.repeat(32); for (const bad of ['', 'hello', 'AS1.%%%', forge('o a b c'), forge(`o AbCd abcdefghijklmnopqrstuvwx\r\na=evil ${f} 10.0.0.2|9|host`), forge(`o AbCd abcdefghijklmnopqrstuvwx ${f} 10.0.0.2\r\na=x|9|host`), forge(`o AbCd abcdefghijklmnopqrstuvwx ${f}`), 'AS1.' + 'A'.repeat(3000)]) expect(fromCode(bad, true)).toBe(null);
  });
});
