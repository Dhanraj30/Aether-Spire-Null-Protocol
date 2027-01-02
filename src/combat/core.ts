import type { Bus } from '../core/bus';
import type { Who } from '../core/look';
import { DUNGEON, FLOORS, LAYOUT, NAMES } from '../core/data';
import type {
  ActionName, Archetype, Circle, Entity, EntityKind, FloorId, Modifiers, Projectile, SimState, SkillId, Telegraph, V2,
} from '../core/types';
import { clampToArea, dist, pushOut, useFloor, type AreaId } from './geometry';
import { BOSSES, DAMAGE, ELDER, MOBS, NAV, PARTNER, PICKUPS, PLAYER, LEVELS } from './tuning';
import type { Player } from './player';
import type { Partner } from './partner';
import type { Enemies } from './enemies';
import type { Party } from './party';
import type { Friends } from './friends';
import type { Callouts } from './callouts';
import type { Adapt } from './adapt';
import type { Nav } from './nav';

export interface Shot extends Projectile {
  t: number; dur: number; x0: number; z0: number; x1: number; z1: number; arc: number;
}
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Shared state and helpers for the combat controllers. */
export class Core {
  readonly state: SimState;
  readonly rand: () => number;
  readonly npcs: Entity[] = [];
  readonly foes: Entity[] = [];
  readonly boss: Entity;
  mods: Modifiers;
  level = LEVELS.medium;
  colliders: Circle[] = [];
  nav: Nav | null = null;
  private routes = new Map<number, { at: number; direct: boolean; corner: V2; goal: V2; px: number; pz: number }>();
  player!: Player; partner!: Partner; enemies!: Enemies; callouts!: Callouts; party!: Party; friends!: Friends; adapt!: Adapt;
  readonly walkers: { e: Entity; at: number; rest: number; path: V2[]; pace: number }[] = [];
  /** Set by Sim, which owns the reset order. */
  respawn: () => void = () => {};
  private nextId = 1;
  private nextFx = 1;

  constructor(readonly bus: Bus, floor: FloorId, mods: Modifiers, seed: number, potions: number, warps: number, gate = true, lead: Who = 'hero', names: Record<Who, string> = { hero: NAMES.hero, vanguard: NAMES.partner }, post: (V2 & { yaw: number }) | null = null) {
    useFloor(floor, gate);
    this.rand = rng(seed);
    this.mods = { ...mods, damage: { ...mods.damage } };
    const f = FLOORS[floor], s = LAYOUT.spawn;
    const player = this.make('player', lead, names[lead], s.x, s.z, s.yaw, mods.maxHp, PLAYER.radius);
    player.dual = mods.twinFang && lead === 'hero';
    const other: Who = lead === 'hero' ? 'vanguard' : 'hero';
    const partner = this.make('partner', other, names[other], post?.x ?? s.x + 1.6, post?.z ?? s.z - 1, post?.yaw ?? s.yaw, PARTNER.hp, PARTNER.radius);
    player.armed = partner.armed = false;
    const entities = [player, partner];
    for (const n of f.npcs) {
      const e = this.make('npc', n.archetype, n.name, n.x, n.z, n.yaw, 100, 0.45); if (n.look) { e.look = n.look; if (n.look.gear) { e.armed = false; e.dual = n.look.gear === 'twins'; } } if (n.walk) this.walkers.push({ e, at: 1, rest: 1 + this.walkers.length * 1.7, path: [{ x: n.x, z: n.z }, ...n.walk], pace: n.pace ?? 1.15 });
      this.npcs.push(e); entities.push(e);
    }
    const md = MOBS[f.mob]!;
    for (const m of [...f.mobs, ...f.wildMobs, ...DUNGEON.mobs]) {
      const e = this.make('mob', f.mob, f.mobName, m.x, m.z, Math.PI, md.hp, md.radius);
      this.foes.push(e); entities.push(e);
    }
    const rd = MOBS[f.rare]!, rare = this.make('mob', f.rare, f.rareName, f.rareAt.x, f.rareAt.z, Math.PI / 3, rd.hp, rd.radius);
    const elder = this.make('mob', f.mob, f.elderName, DUNGEON.elder.x, DUNGEON.elder.z, Math.PI, md.hp * ELDER.hp, md.radius * ELDER.size);
    elder.size = ELDER.size;
    this.foes.push(rare, elder); entities.push(rare, elder);
    this.boss = this.make('boss', f.boss, f.bossName, LAYOUT.arena.x, LAYOUT.arena.z + 4, Math.PI, f.bossHp, BOSSES[f.boss]!.radius);
    this.foes.push(this.boss); entities.push(this.boss);
    this.state = {
      time: 0, timeScale: 1, floor, zone: 'town', player, partner, entities, alone: !!post,
      telegraphs: [], projectiles: [], lockId: null, burst: 0,
      potions, maxPotions: PLAYER.maxPotions, switchCooldown: 0, switchWindow: false, parryStreak: 0,
      stamina: 1, cooldowns: {}, finish: false, finisher: null,
      sealed: false, bossActive: false, floorCleared: false, playerDown: false, adapt: {},
      pickups: PICKUPS.map((p) => ({ ...p, id: this.nextId++, taken: false })), warps,
    };
  }

  private make(
    kind: EntityKind, archetype: Archetype, name: string, x: number, z: number, yaw: number, hp: number, radius: number,
  ): Entity {
    return {
      id: this.nextId++, kind, archetype, name, x, z, yaw, speed: 0, strafe: 0, hp, maxHp: hp, alive: true, radius,
      phase: 1, dual: false,
      action: { name: archetype === 'smith' ? 'work' : 'idle', t: 0, dur: 1, seq: 0 },
    };
  }

  act(e: Entity, name: ActionName, dur: number, variant?: string): void {
    const a = e.action;
    a.name = name; a.t = 0; a.dur = dur; a.variant = variant; a.seq++;
  }
  /** Looping pose: does not restart when it is already playing. */
  loop(e: Entity, name: ActionName): void { if (e.action.name !== name) this.act(e, name, 1); }

  /** Moves with collisions, in short steps so that fast dashes cannot tunnel. */
  move(e: Entity, dx: number, dz: number, area: AreaId = 'all', solidFoes = false): void {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.35));
    for (let i = 0; i < n; i++) {
      e.x += dx / n; e.z += dz / n;
      this.settle(e, area, solidFoes);
    }
  }
  settle(e: Entity, area: AreaId, solidFoes: boolean): void {
    // The second pass resolves corners between a collider and the area's edge.
    for (let k = 0; k < 2; k++) {
      for (const c of this.colliders) pushOut(e, e.radius, c);
      if (e.kind === 'player') for (const n of this.npcs) { TMP.x = n.x; TMP.z = n.z; TMP.r = n.radius; pushOut(e, e.radius, TMP); }
      if (solidFoes) for (const f of this.foes) {
        if (f.alive && !this.enemies.passing(f)) { TMP.x = f.x; TMP.z = f.z; TMP.r = f.radius; pushOut(e, e.radius, TMP); }
      }
      clampToArea(e, area, e.radius);
    }
  }

  /** Where to head right now to end up at (x, z). Without a navmesh that is simply (x, z). */
  steer(e: Entity, x: number, z: number, area: AreaId): V2 {
    if (!this.nav) { AIM.x = x; AIM.z = z; return AIM; }
    let r = this.routes.get(e.id);
    if (!r) this.routes.set(e.id, (r = { at: -9, direct: true, corner: { x, z }, goal: { x, z }, px: x, pz: z }));
    r.goal.x = x; r.goal.z = z;
    // A sealed gate or the town wall must not be planned through, only up to.
    clampToArea(r.goal, area, e.radius);
    const age = this.state.time - r.at, near = !r.direct && dist(e, r.corner) < NAV.cornerReach;
    const jumped = Math.hypot(r.goal.x - r.px, r.goal.z - r.pz) > NAV.goalJump;
    if (age >= NAV.repath || ((near || jumped) && age >= NAV.repathMin)) {
      r.at = this.state.time; r.px = r.goal.x; r.pz = r.goal.z;
      this.nav.next(e, r.goal, r.corner);
      r.direct = r.corner.x === r.goal.x && r.corner.z === r.goal.z;
      clampToArea(r.corner, area, e.radius);
    }
    return r.direct ? r.goal : r.corner;
  }
  /** Crystals must stay within reach, whatever the floor puts next to them. */
  clearPickups(): void {
    for (const p of this.state.pickups!) for (let k = 0; k < 4; k++) {
      for (const c of this.colliders) pushOut(p, PLAYER.radius + 0.1, c);
      clampToArea(p, 'mobs', 0.6);
    }
  }
  forgetRoutes(): void { this.routes.clear(); }
  /** True when a collider stands between the body and the point. */
  blocked(e: Entity, x: number, z: number): boolean {
    const dx = x - e.x, dz = z - e.z, len2 = dx * dx + dz * dz || 1;
    for (const c of this.colliders) {
      const k = Math.max(0, Math.min(1, ((c.x - e.x) * dx + (c.z - e.z) * dz) / len2));
      if (Math.hypot(e.x + dx * k - c.x, e.z + dz * k - c.z) < c.r + e.radius) return true;
    }
    return false;
  }

  byId(id: number | null): Entity | null {
    if (id === null) return null;
    for (const e of this.state.entities) if (e.id === id) return e;
    return null;
  }
  nearestFoe(from: Entity, range: number, engagedOnly = false): Entity | null {
    let best: Entity | null = null, bd = range;
    for (const f of this.foes) {
      if (!f.alive || (engagedOnly && !this.enemies.engaged(f))) continue;
      const d = dist(from, f) - f.radius;
      if (d < bd) { bd = d; best = f; }
    }
    return best;
  }

  damageFoe(foe: Entity, by: Entity, base: number, heavy: boolean, skill?: SkillId): void {
    if (!foe.alive) return;
    let amount = base * (1 + (this.rand() * 2 - 1) * DAMAGE.variance) * this.enemies.damageTaken(foe, skill) * this.party.bonus;
    amount = Math.max(1, Math.round(amount));
    if (this.friends.guest) {
      // The host counts; here the number only shows at once, and the last step is left to the host.
      if (foe.kind === 'boss' && (!this.state.bossActive || this.state.finisher)) return; this.friends.strike(foe, by, amount, heavy, skill); foe.hp = Math.max(1, foe.hp - amount);
      this.bus.emit('hit', { attacker: by.id, target: foe.id, amount, x: foe.x, y: 1.1, z: foe.z, heavy, skill }); return;
    }
    // Only the player can land the finishing blow on a guardian.
    // A guardian, and the fight in which the two meet, are finished by the player.
    if ((by.kind === 'partner' || by.kind === 'ally') && (foe.kind === 'boss' || this.state.alone)) amount = Math.min(amount, foe.hp - 1);
    // A guardian is never cut down in passing: the blow that would do it brings it to its knees.
    if (foe.kind === 'boss' && by.kind === 'player' && amount >= foe.hp && !this.state.finisher) {
      amount = foe.hp - 1; foe.hp = 1;
      if (amount > 0) this.bus.emit('hit', { attacker: by.id, target: foe.id, amount, x: foe.x, y: 1.1, z: foe.z, heavy, skill });
      if (!this.state.finish) this.enemies.kneel(foe);
      return;
    }
    if (amount <= 0) return;
    foe.hp = Math.max(0, foe.hp - amount);
    this.bus.emit('hit', { attacker: by.id, target: foe.id, amount, x: foe.x, y: 1.1 + Math.max(foe.air ?? 0, by.air ?? 0) * 0.8, z: foe.z, heavy, skill });
    this.enemies.onDamaged(foe, heavy, skill, by);
  }
  /** A friend's blow, already worked out on their side. Growth looks at `skill`, so it is left out of the event. */
  friendHit(foe: Entity, by: Entity, amount: number, heavy: boolean, skill: SkillId | undefined, leader: boolean): void {
    if (!foe.alive || (foe.kind === 'boss' && (!this.state.bossActive || this.state.finisher || this.state.finish || this.friends.busy))) return;
    const kneel = foe.kind === 'boss' && amount >= foe.hp; if (kneel) amount = foe.hp - 1; if (kneel && leader) foe.hp = 1; else foe.hp = Math.max(0, foe.hp - amount);
    if (amount > 0) this.bus.emit('hit', { attacker: by.id, target: foe.id, amount, x: foe.x, y: 1.1, z: foe.z, heavy });
    if (kneel && leader) this.enemies.kneel(foe); else this.enemies.onDamaged(foe, heavy, skill, by);
  }

  telegraph(t: Omit<Telegraph, 'id' | 't'>): Telegraph {
    const tg: Telegraph = { ...t, id: this.nextFx++, t: 0 };
    this.state.telegraphs.push(tg);
    return tg;
  }
  dropTelegraph(t: Telegraph): void {
    const i = this.state.telegraphs.indexOf(t);
    if (i >= 0) this.state.telegraphs.splice(i, 1);
  }
  shoot(kind: Projectile['kind'], x0: number, z0: number, x1: number, z1: number, dur: number, arc: number, r: number): void {
    const p: Shot = { id: this.nextFx++, kind, x: x0, y: 1.6, z: z0, r, t: 0, dur, x0, z0, x1, z1, arc };
    this.state.projectiles.push(p);
  }
  tickShots(dt: number): void {
    const list = this.state.projectiles as Shot[];
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i]; p.t += dt;
      const k = p.t / p.dur;
      if (k >= 1) { list.splice(i, 1); continue; }
      p.x = p.x0 + (p.x1 - p.x0) * k; p.z = p.z0 + (p.z1 - p.z0) * k;
      p.y = (p.arc > 0 ? 1.6 * (1 - k) : 1) + 0.2 + p.arc * 4 * k * (1 - k);
    }
  }
}
const TMP: Circle = { x: 0, z: 0, r: 0 };
const AIM: V2 = { x: 0, z: 0 };
