import { LAYOUT } from '../core/data';
import type { Entity, SkillId, SimState, Telegraph } from '../core/types';
import { packBody, type Body, type Deed, type Row } from '../net/wire';
import { ART } from './arts';
import type { Core } from './core';
import { dist, turnTo, wrap, zoneAt } from './geometry';
import { FINISH, RARE_XP } from './tuning';
import { FLOORS } from '../core/data';

export const FRIENDS = { max: 3, /** More health for a guardian per friend. */ bossHp: 0.6, rise: 0.45, near: 45, follow: 14 };
export type Side = 'solo' | 'host' | 'guest';
interface Puppet { e: Entity; to: Body | null; seq: number; raw?: Row }
export interface Group { name: string; names: [string, string]; bodies: (Puppet | null)[]; /** The monster this friend has thrown up. */ lifted?: Entity }
const A = { alive: 1, armed: 2, dual: 4, fly: 8, glide: 16 };

/**
 * Real players in the same fight. The host's computer moves the monsters; everybody moves their own two people.
 * A blow by a monster is judged where it lands, on the screen of the one who has to parry it, and a blow by a friend is counted by the host.
 */
export class Friends {
  side: Side = 'solo';
  /** What the others have to hear about; emptied by whoever sends it. */
  readonly out: Deed[] = [];
  readonly groups = new Map<string, Group>();
  private foes: Puppet[] = [];
  private nextId = 50000;
  private finishing = 0;
  private fresh = true;
  constructor(private core: Core) {}

  get on(): boolean { return this.side !== 'solo'; }
  get guest(): boolean { return this.side === 'guest'; }
  setSide(side: Side): void {
    this.side = side; this.out.length = 0; this.fresh = true; this.finishing = 0; if (side === 'solo') for (const id of [...this.groups.keys()]) this.drop(id);
    this.foes = this.core.foes.map((e) => ({ e, to: null, seq: -1 })); this.core.party.scale();
  }

  // ---------- the friends themselves ----------
  meet(id: string, name: string, names: [string, string]): void { const g = this.groups.get(id); if (g) { g.name = name; g.names = names; } else if (this.groups.size < FRIENDS.max) this.groups.set(id, { name, names, bodies: [null, null] }); this.core.party.scale(); }
  drop(id: string): void {
    const g = this.groups.get(id); if (!g) return; if (g.lifted) g.lifted.air = 0; const list = this.core.state.entities; for (const q of g.bodies) if (q) { const i = list.indexOf(q.e); if (i >= 0) list.splice(i, 1); } this.groups.delete(id); this.core.party.scale();
  }
  /** The friends, not their partners, who are on their feet. */
  get players(): Entity[] { const o: Entity[] = []; for (const g of this.groups.values()) { const e = g.bodies[0]?.e; if (e?.alive) o.push(e); } return o; }
  private get standing(): Entity[] { const o: Entity[] = []; for (const g of this.groups.values()) for (const q of g.bodies) if (q?.e.alive) o.push(q.e); return o; }
  /** Somebody who can help the fallen up. */
  helper(e: Entity): boolean { return this.players.some((q) => dist(q, e) < FRIENDS.near && zoneAt(q.x, q.z) !== 'town'); }
  /** The nearest friend a monster can go for. */
  prey(e: Entity): Entity | null { let best: Entity | null = null, d = Infinity; if (this.side === 'host') for (const q of this.standing) if (zoneAt(q.x, q.z) === 'field' && dist(q, e) < d) { d = dist(q, e); best = q; } return best; }
  inArena(): Entity[] { return this.side === 'host' ? this.players.filter((q) => zoneAt(q.x, q.z) === 'arena') : []; }
  get busy(): boolean { return this.finishing > 0; }

  /** My own two, for the others. */
  mine(): Row[] { const s = this.core.state, one = (e: Entity) => packBody(e, e.archetype === 'vanguard' ? 1 : 0, (e.alive && !(e === s.player && s.playerDown) ? A.alive : 0) | (e.armed !== false ? A.armed : 0) | (e.dual ? A.dual : 0) | (e.fly ? A.fly : 0) | (e.glide ? A.glide : 0)); return s.alone ? [one(s.player)] : [one(s.player), one(s.partner)]; }
  /** What a friend last said about their two, to be passed on. */
  rows(g: Group): Row[] { return g.bodies.flatMap((q) => (q?.to ? [q.raw!] : [])); }
  show(id: string, bodies: Body[]): void {
    const g = this.groups.get(id), list = this.core.state.entities; if (!g) return;
    for (let i = 0; i < 2; i++) {
      const b = bodies[i]; let q = g.bodies[i]; if (!b) { if (q) { list.splice(list.indexOf(q.e), 1); g.bodies[i] = null; } continue; }
      const who = b.who === 1 ? 'vanguard' : 'hero'; if (q && q.e.archetype !== who) { list.splice(list.indexOf(q.e), 1); q = null; } // they changed places: a new body is built
      if (!q) { const e: Entity = { id: this.nextId++, kind: 'ally', archetype: who, name: i === 0 ? g.name : g.names[b.who === 1 ? 1 : 0], friend: id, x: b.x, z: b.z, yaw: b.yaw, speed: 0, strafe: 0, hp: b.hp, maxHp: b.maxHp, alive: true, radius: 0.4, phase: 1, dual: false, armed: false, action: { name: 'idle', t: 0, dur: 1, seq: 0 } }; q = g.bodies[i] = { e, to: b, seq: -1 }; list.push(e); }
      q.e.name = i === 0 ? g.name : g.names[b.who === 1 ? 1 : 0]; this.take(q, b); const e = q.e, f = b.flags; e.alive = !!(f & A.alive); e.armed = !!(f & A.armed); e.dual = !!(f & A.dual); e.fly = !!(f & A.fly); e.glide = !!(f & A.glide); e.air = b.air; e.bank = b.bank; e.dive = b.dive;
    }
  }
  private take(q: Puppet, b: Body): void {
    const e = q.e; q.to = b; if (e.friend) { q.raw = packBody({ ...e, x: b.x, z: b.z, yaw: b.yaw, hp: b.hp, maxHp: b.maxHp, air: b.air, bank: b.bank, dive: b.dive, action: { name: b.act, t: b.t, dur: b.dur, variant: b.variant, seq: b.seq } }, b.who, b.flags); } e.hp = b.hp; e.maxHp = b.maxHp;
    if (b.seq !== q.seq) { q.seq = b.seq; this.core.act(e, b.act, b.dur, b.variant); e.action.t = b.t; } else if (Math.abs(e.action.t - b.t) > 0.3) { e.action.t = b.t; e.action.dur = b.dur; }
  }
  private glide(q: Puppet, dt: number): void { const { e, to } = q; if (!to) return; const far = Math.hypot(to.x - e.x, to.z - e.z), k = far > 7 ? 1 : 1 - Math.exp(-FRIENDS.follow * dt); e.x += (to.x - e.x) * k; e.z += (to.z - e.z) * k; e.yaw = k === 1 ? to.yaw : turnTo(e.yaw, to.yaw, Math.abs(wrap(to.yaw - e.yaw)) * k); }

  /** A friend's sky chain: the monster goes up with them on every screen, and the host keeps it from fighting back meanwhile. */
  private lift(g: Group): void {
    const e = g.bodies[0]?.e, a = e?.action, up = !!e && a!.name === 'skill' && a!.variant === 'sky';
    if (up && !g.lifted) { let d = ART.sky.reach + 1; for (const f of this.core.foes) if (f.kind === 'mob' && f.alive && dist(e!, f) - f.radius < d) { d = dist(e!, f) - f.radius; g.lifted = f; } if (g.lifted && !this.guest) this.core.enemies.pin(g.lifted, Math.max(0.1, a!.dur - a!.t)); }
    if (!g.lifted) return; g.lifted.air = up && g.lifted.alive ? (e!.air ?? 0) * 0.9 : 0; if (!up) g.lifted = undefined;
  }
  tick(dt: number): void {
    if (!this.on) return; for (const g of this.groups.values()) { for (const q of g.bodies) if (q) this.glide(q, dt); this.lift(g); }
    if (this.finishing > 0 && (this.finishing -= dt) <= 0) this.core.state.finish = false;
  }

  // ---------- as a guest: the monsters as the host sees them ----------
  tickFoes(dt: number): void { for (const q of this.foes) if (q.e.alive) this.glide(q, dt); }
  /** The monsters, for the guests. */
  monsters(): Row[] { return this.core.foes.map((e, i) => packBody(e, i, this.core.enemies.flags(e))); }
  world(): number { const s = this.core.state; return (s.bossActive ? 1 : 0) | (s.sealed ? 2 : 0) | (s.finish && !s.finisher ? 4 : 0) | (s.floorCleared ? 8 : 0); }
  see(bodies: Body[], marks: Telegraph[], shots: SimState['projectiles'], world: number): void {
    if (!this.guest) return; const { core } = this, s = core.state, { bus } = core, first = this.fresh; this.fresh = false; let fell: Entity | null = null;
    for (const b of bodies) {
      const q = this.foes[b.who]; if (!q) continue; const e = q.e, was = e.alive, now = !!(b.flags & 1), turn = b.seq !== q.seq, up = b.phase > e.phase;
      if (first || (now && !was)) { e.x = b.x; e.z = b.z; e.yaw = b.yaw; } this.take(q, b); e.phase = b.phase; e.alive = now; core.enemies.setFlags(e, b.flags);
      if (first) continue;
      if (up) { bus.emit('bossPhase', { id: e.id, phase: e.phase }); core.callouts.say('phase'); }
      if (turn && now && b.act === 'windup' && b.variant) { bus.emit('windup', { id: e.id, attack: b.variant as never, dur: b.dur }); if (e.kind === 'boss') core.callouts.say(b.variant as never); }
      if (was && !now) { if (s.lockId === e.id) s.lockId = null; if (e.kind === 'boss') fell = e; else bus.emit('death', { id: e.id, archetype: e.archetype, kind: e.kind, x: e.x, z: e.z, worth: e.size || e.archetype === FLOORS[s.floor].rare ? RARE_XP : 1 }); }
    }
    // Marks on the ground keep their object, because the picture on the ground follows it.
    for (let i = s.telegraphs.length - 1; i >= 0; i--) { const t = s.telegraphs[i], n = marks.find((m) => m.id === t.id); if (n) Object.assign(t, n); else s.telegraphs.splice(i, 1); }
    for (const m of marks) if (!s.telegraphs.some((t) => t.id === m.id)) s.telegraphs.push(m);
    s.projectiles.length = 0; s.projectiles.push(...shots);
    const fight = !!(world & 1), shut = !!(world & 2); if (!s.finisher) { const f = !!(world & 4); if (f && !s.finish) bus.emit('finishReady', { id: core.boss.id }); s.finish = f; }
    if (fight !== s.bossActive) { s.bossActive = fight; if (fight) { if (zoneAt(s.player.x, s.player.z) === 'arena') s.lockId = core.boss.id; bus.emit('bossStart', { id: core.boss.id, name: core.boss.name }); core.callouts.say('start'); } }
    if (shut !== s.sealed) { s.sealed = shut; if (shut) { this.pullIn(); core.callouts.say('sealed'); } bus.emit('sealed', { on: shut }); }
    const clear = !!(world & 8); if (fell) { bus.emit('death', { id: fell.id, archetype: fell.archetype, kind: 'boss', x: fell.x, z: fell.z, worth: 1 }); s.floorCleared = true; bus.emit('floorCleared', { floor: s.floor }); core.callouts.say('won'); } else s.floorCleared = clear;
  }
  /** The doors close with everybody inside. */
  pullIn(): void { const { core } = this, p = core.state.player, { arena, gateZ } = LAYOUT; if (!core.state.playerDown && zoneAt(p.x, p.z) !== 'arena') { core.player.grounded(); p.x = arena.x; p.z = gateZ + 2.2; p.yaw = 0; } core.partner.joinInside(); core.party.joinInside(); }

  // ---------- deeds ----------
  private no(e: Entity): number { return this.core.foes.indexOf(e); }
  /** A guest's blow: shown at once, counted by the host. */
  strike(foe: Entity, by: Entity, n: number, heavy: boolean, skill?: SkillId): void { this.out.push({ k: 'hit', f: this.no(foe), n, heavy, skill, slot: by === this.core.state.player ? 0 : 1 }); }
  parry(foe: Entity): void { this.out.push({ k: 'parry', f: this.no(foe) }); }
  stop(foe: Entity): void { this.out.push({ k: 'stop', f: this.no(foe) }); }
  finish(done: boolean): void { if (this.guest) this.out.push({ k: 'finish', done }); }
  wake(x: number, z: number, r: number, boss: boolean): void { this.out.push({ k: 'wake', x, z, r, boss }); }
  /** The host's monster strikes: every guest looks for themselves whether they stood in it. */
  land(foe: Entity, n: number, heavy: boolean, tg: Telegraph): void { if (this.side === 'host' && this.groups.size) this.out.push({ k: 'land', f: this.no(foe), n: Math.round(n), heavy, tg: { ...tg } }); }
  /** Charges reach one body after another. */
  swept(foe: Entity, n: number, heavy: boolean, tg: Telegraph, done: number[], reach: (e: Entity) => boolean): void {
    if (this.side !== 'host') return; for (const [id, g] of this.groups) g.bodies.forEach((q, slot) => { if (q?.e.alive && !done.includes(q.e.id) && reach(q.e)) { done.push(q.e.id); this.out.push({ k: 'land', f: this.no(foe), n: Math.round(n), heavy, tg: { ...tg }, to: id, slot }); } });
  }

  /** Something a friend did, or, for a guest, something the host's monsters did. */
  hear(id: string, d: Deed): void {
    const { core } = this, s = core.state, foe = 'f' in d ? core.foes[d.f] : null; if ('f' in d && !foe) return; const by = this.groups.get(id)?.bodies[d.k === 'hit' ? d.slot : 0]?.e;
    if (this.guest) {
      if (d.k === 'hit' && foe) core.bus.emit('hit', { attacker: by?.id ?? -1, target: foe.id, amount: d.n, x: foe.x, y: 1.1, z: foe.z, heavy: d.heavy });
      if (d.k === 'land' && foe) { if (d.slot !== 1) core.player.incoming(foe, d.n, d.heavy, d.tg); if (d.slot !== 0 && !s.alone && s.partner.alive && core.enemies.hits(d.tg, s.partner)) core.partner.incoming(foe, d.n); }
      return;
    }
    if (this.side !== 'host' || !by) return;
    if (d.k === 'hit') core.friendHit(foe!, by, Math.max(1, Math.min(900, Math.round(d.n))), d.heavy, d.skill, d.slot === 0);
    else if (d.k === 'parry') core.enemies.onParried(foe!);
    else if (d.k === 'stop') { if (dist(foe!, by) < 25) core.enemies.interrupt(foe!); }
    else if (d.k === 'wake') core.enemies.revive(d.x, d.z, d.r, d.boss);
    else if (d.k === 'finish') { if (!d.done) { if (s.finish && !s.finisher) { s.finish = false; this.finishing = FINISH.dur + 1.5; } } else if (this.finishing > 0) { this.finishing = 0; core.enemies.end(core.boss); } }
  }
}
