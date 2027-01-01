import { LAYOUT } from '../core/data';
import { RECRUITS, type Recruit, type Role } from '../core/recruits';
import { isleAt } from '../core/sky';
import type { Entity, V2 } from '../core/types';
import type { Core } from './core';
import { clampToArea, dist, inTelegraph, isWalkable, pushOut, turnTo, yawTo } from './geometry';
import { FRIENDS } from './friends';
import { PLAYER } from './tuning';

/** keep: how near they want to be to the enemy (body to body); hits: when in the movement the blow lands; taken: share of damage that gets through. */
export const ALLY: Record<Role, { hp: number; dmg: number; every: number; keep: number; reach: number; dur: number; hits: number; taken: number }> = {
  tank: { hp: 420, dmg: 4.5, every: 2.5, keep: 1.1, reach: 2.2, dur: 0.95, hits: 0.55, taken: 0.4 },
  twin: { hp: 230, dmg: 2.6, every: 1.3, keep: 0.9, reach: 1.9, dur: 0.5, hits: 0.5, taken: 0.55 },
  support: { hp: 300, dmg: 3.6, every: 2.3, keep: 1.4, reach: 2.5, dur: 0.85, hits: 0.55, taken: 0.5 },
  archer: { hp: 200, dmg: 5, every: 2.3, keep: 7.5, reach: 12, dur: 1, hits: 0.6, taken: 0.55 },
  mage: { hp: 190, dmg: 4.2, every: 3, keep: 6.5, reach: 11, dur: 1, hits: 0.55, taken: 0.6 },
  healer: { hp: 220, dmg: 2.4, every: 2.7, keep: 6, reach: 10, dur: 0.9, hits: 0.55, taken: 0.55 },
};
export const PARTY = { max: 3, reviveTime: 12, reviveFrac: 0.5, heal: 0.2, healEvery: 7, healAt: 0.7, healRange: 16, song: 6, songEvery: 14, songBonus: 0.15, taunt: 4, tauntEvery: 10, blast: 2.6, team: 3, bossHp: 0.15, speed: 6.3 };
/** Where each walks: beside the leader and never straight behind, where the camera is. The partner has the near right. */
const SLOT: [number, number][] = [[-1.8, -0.7], [3.1, -0.9], [-3.3, -1.3]];
interface Member { e: Entity; who: Recruit; home: V2 & { yaw: number }; wait: number; special: number; downT: number; side: number; apart: number; rush: number; boost: number; dash: { t: number; dx: number; dz: number } | null; blow: { at: number; go: () => void } | null; evade: { id: number; go: boolean } }

/** Guild members on the road with the leader. Until they join they are townspeople at the lodge, and they go back to being that. */
export class Party {
  readonly list: Member[] = [];
  private going: Member[] = [];
  private song = 0; private taunt: { who: Member; t: number } | null = null; private grown = 1;
  constructor(private core: Core) {}

  get alive(): Entity[] { return this.list.filter((m) => m.e.alive).map((m) => m.e); }
  /** More damage for everybody while the song lasts. */
  get bonus(): number { return this.song > 0 ? 1 + PARTY.songBonus : 1; }
  /** Who shouts loudest is attacked first. */
  get taunter(): Entity | null { return this.taunt && this.taunt.who.e.alive ? this.taunt.who.e : null; }

  set(ids: readonly string[], here = false): void {
    const { core } = this, want = ids.slice(0, PARTY.max);
    for (const m of [...this.list]) if (!want.includes(m.who.id)) {
      this.list.splice(this.list.indexOf(m), 1); Object.assign(m.e, { kind: 'npc', alive: true, hp: 100, maxHp: 100, armed: false }); m.blow = m.dash = null; if (this.taunt?.who === m) this.taunt = null; core.npcs.push(m.e); this.going.push(m); core.act(m.e, 'idle', 1);
    }
    for (const id of want) {
      if (this.list.some((m) => m.who.id === id)) continue; const who = RECRUITS.find((r) => r.id === id); if (!who) continue;
      const old = this.going.findIndex((m) => m.who.id === id), e = old >= 0 ? this.going[old].e : core.npcs.find((n) => n.name === who.name); if (!e) continue;
      const home = old >= 0 ? this.going.splice(old, 1)[0].home : { x: e.x, z: e.z, yaw: e.yaw }; core.npcs.splice(core.npcs.indexOf(e), 1); e.kind = 'ally'; e.alive = true; e.maxHp = this.life(who.role); e.hp = e.maxHp; core.act(e, 'idle', 1);
      const m: Member = { e, who, home, wait: 1, special: 3, downT: 0, side: this.list.length % 2 ? 1 : -1, apart: 0, rush: -1, boost: 1, dash: null, blow: null, evade: { id: -1, go: false } }; this.list.push(m); if (here) this.beside(m);
    }
    this.scale();
  }
  /** A guardian is not impressed by numbers. */
  scale(): void {
    const { core } = this; if (core.friends.guest) return; const k = 1 + PARTY.bossHp * this.list.length + FRIENDS.bossHp * core.friends.groups.size, b = core.boss; if (!core.state.bossActive && k !== this.grown) { b.maxHp = Math.round((b.maxHp / this.grown) * k); if (b.alive) b.hp = b.maxHp; this.grown = k; }
  }
  private life(r: Role): number { return Math.round(ALLY[r].hp * (this.core.mods.maxHp / 120)); }
  private slot(m: Member): V2 { const p = this.core.state.player, [a, b] = SLOT[this.list.indexOf(m)] ?? SLOT[1], s = Math.sin(p.yaw), c = Math.cos(p.yaw); return { x: p.x + c * a + s * b, z: p.z - s * a + c * b }; }
  private beside(m: Member): void { const q = this.slot(m), { core } = this; m.e.x = q.x; m.e.z = q.z; m.e.yaw = core.state.player.yaw; for (const c of core.colliders) pushOut(m.e, m.e.radius, c); clampToArea(m.e, this.area(), m.e.radius); m.dash = m.blow = null; m.apart = 0; if (m.e.alive) core.act(m.e, 'idle', 1); }
  /** Everybody next to the leader: through a door, a gate crystal, a warp. */
  gather(): void { for (const m of this.list) this.beside(m); this.core.forgetRoutes(); }
  reset(): void { this.song = 0; this.taunt = null; for (const m of this.list) { m.e.alive = true; m.e.maxHp = this.life(m.who.role); m.e.hp = m.e.maxHp; m.rush = -1; this.beside(m); } }
  joinInside(): void { const { arena, gateZ } = LAYOUT; this.list.forEach((m, i) => { if (Math.hypot(m.e.x - arena.x, m.e.z - arena.z) > arena.r - m.e.radius) { m.e.x = arena.x - 1 - i; m.e.z = gateZ + 1.4; } }); }
  private area(): 'all' | 'arena' { return this.core.state.sealed ? 'arena' : 'all'; }

  incoming(foe: Entity, dmg: number, e: Entity): void {
    const { core } = this, m = this.list.find((q) => q.e === e); if (!m || !e.alive) return;
    const amount = Math.max(1, Math.round(dmg * ALLY[m.who.role].taken)); e.hp = Math.max(0, e.hp - amount);
    core.bus.emit('hit', { attacker: foe.id, target: e.id, amount, x: e.x, y: 1.1, z: e.z, heavy: false });
    if (e.hp > 0) { if (e.action.name === 'idle' || e.action.name === 'move') core.act(e, 'hurt', 0.25); return; }
    e.alive = false; m.downT = PARTY.reviveTime; m.blow = m.dash = null; if (this.taunt?.who === m) this.taunt = null; core.act(e, 'downed', PARTY.reviveTime); core.bus.emit('toast', { text: `${e.name} is down`, tone: 'danger' });
  }

  private threat(m: Member): Entity | null { const { core } = this, s = core.state, l = core.byId(s.lockId); return s.playerDown || s.finisher ? null : l && l.alive && core.enemies.engaged(l) ? l : core.nearestFoe(s.player, 13, true) ?? core.nearestFoe(m.e, 8, true); }
  /** The leader's burst is everybody's: one after another they fall on the same enemy. */
  together(): void {
    let n = 0; for (const m of this.list) { if (!m.e.alive) continue; const foe = this.threat(m); if (!foe || dist(m.e, foe) > 16) continue; m.rush = 0.3 + n++ * 0.28; m.boost = PARTY.team; m.blow = null; }
    if (n) this.core.bus.emit('combo', { name: n > 1 ? 'All as One' : 'Side by Side' });
  }

  tick(dt: number): void {
    const { core } = this; this.song -= dt; if (this.taunt && (this.taunt.t -= dt) <= 0) this.taunt = null;
    for (let i = this.going.length - 1; i >= 0; i--) { const m = this.going[i], p = core.state.player; // on the way home, or there at once when nobody sees it
      if (dist(m.e, m.home) < 0.5 || (dist(m.e, p) > 45)) { Object.assign(m.e, m.home); core.loop(m.e, 'idle'); this.going.splice(i, 1); } else this.go(m.e, m.home.x, m.home.z, dt, 0.4, null, 2.4); }
    for (const m of this.list) this.one(m, dt);
    // Nobody stands inside anybody else.
    for (const a of this.list) for (const b of [core.state.partner, ...this.list.map((q) => q.e)]) { const dx = a.e.x - b.x, dz = a.e.z - b.z, d = Math.hypot(dx, dz); if (b === a.e || d > 0.85 || d < 1e-4 || !a.e.alive) continue; core.move(a.e, (dx / d) * (0.85 - d) * 0.2, (dz / d) * (0.85 - d) * 0.2, this.area()); }
  }

  private one(m: Member, dt: number): void {
    const { core } = this, s = core.state, e = m.e, p = s.player, A = ALLY[m.who.role];
    if (!p.fly && p.alive && (isleAt(s.floor, p.x, p.z) !== isleAt(s.floor, e.x, e.z) || dist(e, p) > 45)) { if ((m.apart += dt) > 1.5) this.beside(m); } else m.apart = 0;
    if (!e.alive) { const help = this.list.some((q) => q.who.role === 'healer' && q.e.alive && dist(q.e, e) < PARTY.healRange); m.downT -= dt * (help ? 2.5 : 1); if (m.downT <= 0) { e.alive = true; e.hp = Math.round(e.maxHp * PARTY.reviveFrac); core.act(e, 'idle', 1); core.bus.emit('ally', { what: 'heal', id: e.id, x: e.x, z: e.z, tx: e.x, tz: e.z }); } return; }
    m.wait -= dt; m.special -= dt; const foe = this.threat(m);
    if (m.dash) { const d = m.dash, k = Math.min(dt, 0.16 - d.t) / 0.16; d.t += dt; core.move(e, d.dx * k, d.dz * k, this.area()); if (d.t < 0.16 - 1e-6) return; m.dash = null; if (foe) this.strike(m, foe); return; }
    if (m.rush > 0 && (m.rush -= dt) <= 0) {
      if (!foe) m.boost = 1; else if (A.reach < 4) { const a = yawTo(foe, e), r = foe.radius + A.keep * 0.9; m.dash = { t: 0, dx: foe.x + Math.sin(a) * r - e.x, dz: foe.z + Math.cos(a) * r - e.z }; e.yaw = yawTo(e, foe); core.act(e, 'dash', 0.16); return; } else { this.strike(m, foe); return; }
    }
    const a = e.action, busy = a.name !== 'idle' && a.name !== 'move' && a.t < a.dur;
    if (m.blow && a.t / a.dur >= m.blow.at) { const b = m.blow; m.blow = null; b.go(); }
    if (busy) { if (foe && m.blow) e.yaw = turnTo(e.yaw, yawTo(e, foe), 7 * dt); return; }
    if (this.extra(m, foe)) return;
    if (!foe) { e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.06 * dt); const q = this.slot(m); this.go(e, q.x, q.z, dt, 0.7, null); return; }
    if (this.dodge(m, dt)) return;
    const gap = dist(e, foe) - foe.radius;
    if (gap < A.reach && m.wait <= 0 && (A.reach < 4 || !core.blocked(e, foe.x, foe.z) || gap < 4)) { this.strike(m, foe); return; }
    // Blades go round to the sides, bows and books keep their distance.
    const behind = Math.abs(Math.atan2(Math.sin(yawTo(foe, p) - yawTo(foe, e)), Math.cos(yawTo(foe, p) - yawTo(foe, e)))) < 0.6;
    if (A.reach > 4 && !behind && gap > A.keep - 2.5 && gap < A.reach - 1) { e.yaw = turnTo(e.yaw, yawTo(e, foe), 8 * dt); core.loop(e, 'idle'); return; }
    const from = A.reach > 4 ? yawTo(foe, p) + (this.list.indexOf(m) % 2 ? 1.15 : -1.15) : yawTo(foe, p) + (m.who.role === 'tank' ? 0.5 : 2.6) * m.side, r = foe.radius + A.keep; this.go(e, foe.x + Math.sin(from) * r, foe.z + Math.cos(from) * r, dt, 0.4, foe);
  }

  private strike(m: Member, foe: Entity): void {
    const { core } = this, e = m.e, A = ALLY[m.who.role], dmg = A.dmg * m.boost * core.mods.damage.basic, big = m.boost > 1; m.boost = 1; m.rush = -1; m.wait = A.every * (0.85 + core.rand() * 0.3); if (core.rand() < 0.3) m.side = -m.side; e.yaw = yawTo(e, foe); core.act(e, 'attack', A.dur);
    const shot = (what: 'arrow' | 'star' | 'bolt') => core.bus.emit('ally', { what, id: e.id, x: e.x, z: e.z, tx: foe.x, tz: foe.z });
    m.blow = { at: A.hits, go: () => {
      if (!foe.alive) return;
      if (A.reach < 4) { if (dist(e, foe) - foe.radius < A.reach + 0.6) core.damageFoe(foe, e, dmg, big || m.who.role === 'tank'); return; }
      shot(m.who.role === 'archer' ? 'arrow' : m.who.role === 'mage' ? 'star' : 'bolt');
      if (m.who.role !== 'mage') { core.damageFoe(foe, e, dmg, big); return; }
      for (const f of core.foes) if (f.alive && (f === foe || core.enemies.engaged(f)) && dist(f, foe) < PARTY.blast + f.radius) core.damageFoe(f, e, f === foe ? dmg : dmg * 0.7, big);
    } };
  }
  /** What only this one can do. */
  private extra(m: Member, foe: Entity | null): boolean {
    if (m.special > 0) return false; const { core } = this, s = core.state, e = m.e, say = (what: 'heal' | 'song' | 'taunt', to: Entity) => core.bus.emit('ally', { what, id: e.id, x: e.x, z: e.z, tx: to.x, tz: to.z });
    if (m.who.role === 'healer') {
      const hurt = [s.player, s.partner, ...this.alive].filter((q) => q.alive && !(q === s.partner && s.alone) && q.hp / q.maxHp < PARTY.healAt && dist(q, e) < PARTY.healRange).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]; if (!hurt) return false;
      m.special = PARTY.healEvery; core.act(e, 'attack', 1, 'bless'); m.blow = { at: 0.55, go: () => { if (!hurt.alive) return; hurt.hp = Math.min(hurt.maxHp, hurt.hp + Math.round(hurt.maxHp * PARTY.heal)); say('heal', hurt); } }; return true;
    }
    if (!foe) return false;
    if (m.who.role === 'support') { m.special = PARTY.songEvery; core.act(e, 'attack', 1.1, 'bless'); m.blow = { at: 0.55, go: () => { this.song = PARTY.song; say('song', e); } }; return true; }
    if (m.who.role === 'tank' && dist(e, foe) < 8) { m.special = PARTY.tauntEvery; this.taunt = { who: m, t: PARTY.taunt }; e.yaw = yawTo(e, foe); core.act(e, 'parry', 0.6); say('taunt', e); return true; }
    return false;
  }
  private dodge(m: Member, dt: number): boolean {
    const { core } = this, e = m.e;
    for (const t of core.state.telegraphs) {
      if (!inTelegraph(t, e.x, e.z)) continue; if (m.evade.id !== t.id) m.evade = { id: t.id, go: core.rand() < (m.who.role === 'tank' ? 0.35 : 0.7) }; if (!m.evade.go || t.t < 0.25) continue;
      let bx = 0, bz = 0, best = Infinity; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; for (let d = 1.5; d <= 6; d += 1.5) { const x = e.x + Math.sin(a) * d, z = e.z + Math.cos(a) * d; if (d < best && !inTelegraph(t, x, z) && isWalkable(x, z, 0.5)) { best = d; bx = x; bz = z; } } }
      if (best < Infinity) { this.go(e, bx, bz, dt, 0.05, null); return true; }
    }
    return false;
  }
  private go(e: Entity, x: number, z: number, dt: number, near: number, face: Entity | null, top = PARTY.speed): void {
    const { core } = this, d = Math.hypot(x - e.x, z - e.z); if (d < near) { e.yaw = turnTo(e.yaw, face ? yawTo(e, face) : core.state.player.yaw, 5 * dt); core.loop(e, 'idle'); return; }
    const v = Math.min(d > 9 && top > 4 ? PLAYER.sprint * 1.7 : top, Math.max(1.2, d * 3)), to = core.steer(e, x, z, this.area()), hx = to.x - e.x, hz = to.z - e.z, h = Math.hypot(hx, hz) || 1;
    e.yaw = turnTo(e.yaw, face && d < 3 ? yawTo(e, face) : Math.atan2(hx, hz), 10 * dt); core.move(e, (hx / h) * v * dt, (hz / h) * v * dt, this.area(), !!face); core.loop(e, 'move');
  }
}
