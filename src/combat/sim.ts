import type { Bus } from '../core/bus';
import type { Who } from '../core/look';
import { LAYOUT } from '../core/data';
import type { Circle, Difficulty, Entity, FloorId, Intent, Modifiers, MoveAxes, SimState, V2 } from '../core/types';
import { Adapt } from './adapt';
import { readiness, type Threat } from './armed';
import { Callouts } from './callouts';
import { Core } from './core';
import { Enemies } from './enemies';
import { dist, turnTo, useFloor, yawTo } from './geometry';
import type { Nav } from './nav';
import { Partner } from './partner';
import { Party } from './party';
import { Friends } from './friends';
import { Player } from './player';
import { PLAYER, TIME, LEVELS } from './tuning';

/** The whole fight, without rendering: feed it input, read `state`, listen to the bus. */
export class Sim {
  readonly state: SimState;
  private core: Core;
  private px = new Float64Array(0);
  private pz = new Float64Array(0);

  constructor(bus: Bus, floor: FloorId, mods: Modifiers, opts: { seed?: number; potions?: number; warps?: number; gate?: boolean; lead?: Who; names?: Record<Who, string>; /** The partner waits here until join(). */ post?: V2 & { yaw: number }; /** Guild members on the road, by id. */ party?: readonly string[] } = {}) {
    const core = (this.core = new Core(bus, floor, mods, opts.seed ?? (Math.random() * 2 ** 32) >>> 0, opts.potions ?? PLAYER.potions, opts.warps ?? PLAYER.warps, opts.gate ?? true, opts.lead, opts.names, opts.post));
    core.callouts = new Callouts(core); core.adapt = new Adapt(core);
    core.enemies = new Enemies(core); core.player = new Player(core); core.partner = new Partner(core, opts.post); core.party = new Party(core); core.friends = new Friends(core); if (opts.party?.length) core.party.set(opts.party, true);
    core.respawn = () => this.respawn();
    this.state = core.state;
    this.px = new Float64Array(core.state.entities.length);
    this.pz = new Float64Array(core.state.entities.length);
  }

  setColliders(c: Circle[]): void { this.core.colliders = c; this.core.clearPickups(); }

  /** Optional pathfinding; null walks in straight lines. The caller disposes the old one. */
  setNav(nav: Nav | null): void { this.core.nav = nav; this.core.forgetRoutes(); }

  /** The sigil was found: the way into the arena is open. Pathfinding has to be rebuilt by the caller. */
  openGate(): void { useFloor(this.state.floor, true); this.core.forgetRoutes(); }
  /** Puts the player and the partner somewhere else, such as into a dungeon. Refused during a guardian fight. */
  place(x: number, z: number, yaw: number): boolean {
    const { player: p, partner: q } = this.state;
    if (this.state.sealed || this.state.bossActive || this.state.playerDown) return false;
    p.x = x; p.z = z; p.yaw = yaw; this.state.lockId = null;
    if (!this.state.alone) { q.x = x - Math.cos(yaw) * 1.4 - Math.sin(yaw) * 0.6; q.z = z + Math.sin(yaw) * 1.4 - Math.cos(yaw) * 0.6; q.yaw = yaw; }
    this.core.player.grounded(); this.core.partner.grounded(); this.core.party.gather(); return true;
  }

  /** The one who waits on the road starts to fight what is near, or stops. */
  hold(on: boolean): void { this.core.partner.hold(on); }
  wake(x: number, z: number, r: number, guardian = false): void { this.core.enemies.revive(x, z, r, guardian); }
  /** Who of the guild walks along; the others go back to the lodge. */
  setParty(ids: readonly string[]): void { this.core.party.set(ids); }
  get party(): readonly Entity[] { return this.core.party.list.map((m) => m.e); }
  foeIndex(id: number): number { return this.core.foes.findIndex((f) => f.id === id); }
  /** Real players in the same fight. */
  get friends(): Friends { return this.core.friends; }
  join(): void { this.core.partner.join(); }

  /** Can change at any time; enemies keep the share of health they have left. */
  setDifficulty(d: Difficulty): void {
    const old = this.core.level, now = LEVELS[d]; if (old === now) return; this.core.level = now;
    for (const f of this.core.foes) { const share = f.hp / f.maxHp; f.maxHp = Math.round((f.maxHp / old.hp) * now.hp); f.hp = f.alive ? Math.max(1, share * f.maxHp) : f.hp; }
  }

  setModifiers(m: Modifiers): void {
    const p = this.state.player, up = m.maxHp - p.maxHp;
    this.core.mods = { ...m, damage: { ...m.damage } };
    p.maxHp = m.maxHp;
    if (!this.state.playerDown) p.hp = Math.min(p.maxHp, p.hp + Math.max(0, up));
    p.dual = m.twinFang && p.archetype === 'hero';
  }

  /** First person: the player faces where the camera looks and steps sideways, instead of turning to walk. */
  set facing(on: boolean) { this.core.player.facing = on; }

  /** camYaw: movement is camera-relative when not locked on. rawDt is unscaled seconds. */
  step(rawDt: number, axes: MoveAxes, intents: Intent[], camYaw: number): void {
    const raw = Number.isFinite(rawDt) ? Math.min(TIME.maxStep, Math.max(0, rawDt)) : 0;
    if (raw === 0) return;
    const { core, state: s } = this, list = s.entities;
    if (list.length > this.px.length) { this.px = new Float64Array(list.length + 8); this.pz = new Float64Array(list.length + 8); }
    for (let i = 0; i < list.length; i++) { this.px[i] = list[i].x; this.pz[i] = list[i].z; }
    for (const i of intents) core.player.intent(i, axes, camYaw);

    const n = Math.max(1, Math.ceil(raw / TIME.subStep - 1e-6));
    let scaled = 0;
    for (let k = 0; k < n; k++) {
      const dt = (raw / n) * s.timeScale;
      scaled += dt;
      this.advance(dt, axes, camYaw);
      core.player.tickReal(raw / n);
    }
    for (let i = 0; i < list.length; i++) {
      const e = list[i], vx = (e.x - this.px[i]) / scaled, vz = (e.z - this.pz[i]) / scaled, v = Math.hypot(vx, vz);
      // A respawn is not movement.
      const moved = e.alive && v < 200;
      e.speed = moved ? v : 0;
      e.strafe = moved ? vx * Math.cos(e.yaw) - vz * Math.sin(e.yaw) : 0;
    }
  }

  private advance(dt: number, axes: MoveAxes, camYaw: number): void {
    const { core, state: s } = this;
    s.time += dt;
    for (const e of s.entities) { e.action.t += dt; if (e.tumble && (e.tumble.t += dt) >= e.tumble.dur) e.tumble = undefined; }
    for (const n of core.npcs) {
      const a = n.action;
      if ((a.name === 'talk' || a.name === 'hurt') && a.t >= a.dur) core.act(n, n.archetype === 'smith' ? 'work' : 'idle', 1);
    }
    this.stroll(dt);
    core.callouts.tick(dt); core.adapt.tick(dt);
    core.player.tick(dt, axes, camYaw);
    core.enemies.tick(dt);
    core.partner.tick(dt); core.party.tick(dt); core.friends.tick(dt);
    core.tickShots(dt);
    this.arm(s.player, 0, dt); this.arm(s.partner, 1, dt); core.party.list.forEach((m, i) => this.arm(m.e, i + 2, dt));
  }
  /** Townspeople on their way somewhere. They stop for the player and for a talk. */
  private stroll(dt: number): void {
    const { core, state: s } = this;
    for (const w of core.walkers) {
      const e = w.e, a = e.action.name, far = dist(e, s.player), near = far < 3.2;
      if (far > 60) { if (a === 'move') core.loop(e, 'idle'); continue; } // nobody is there to see it
      if (a === 'talk' || a === 'hurt') { w.rest = Math.max(w.rest, 2.5); continue; }
      if (near || (w.rest -= dt) > 0) { if (near) w.rest = Math.max(w.rest, 1.2); core.loop(e, 'idle'); continue; }
      const to = w.path[w.at], d = dist(e, to);
      if (d < 0.35) { w.at = (w.at + 1) % w.path.length; w.rest = 2.5 + core.rand() * 5; continue; }
      const yaw = yawTo(e, to); e.yaw = turnTo(e.yaw, yaw, 4 * dt);
      const go = Math.max(0, Math.cos(yaw - e.yaw)) * w.pace * dt, x = e.x, z = e.z; core.move(e, Math.sin(e.yaw) * go, Math.cos(e.yaw) * go);
      // Something stands in the way: give up on this place and go to the next.
      if (go > 0.004 && Math.hypot(e.x - x, e.z - z) < go * 0.25) { w.at = (w.at + 1) % w.path.length; w.rest = 0.6; }
      core.loop(e, 'move');
    }
  }
  private readonly out = [0, 0, 0, 0, 0];
  private readonly threat: Threat = { who: undefined!, locked: false, boss: false, finisher: false, foe: Infinity };
  private arm(e: Entity, i: number, dt: number): void {
    const { core, state: s, threat: t } = this;
    t.who = e; t.locked = s.lockId !== null; t.boss = s.bossActive; t.finisher = !!s.finisher || s.finish; t.foe = Infinity;
    for (const f of core.foes) if (f.alive && core.enemies.engaged(f)) t.foe = Math.min(t.foe, Math.hypot(f.x - e.x, f.z - e.z) - f.radius);
    this.out[i] = e.fly ? 0 : readiness(this.out[i], t, dt); e.armed = this.out[i] > 0;
  }

  private respawn(): void {
    const { core, state: s } = this, p = s.player;
    core.enemies.resetAll(); core.forgetRoutes();
    if (!core.friends.on) s.telegraphs.length = s.projectiles.length = 0; if (core.friends.guest) s.sealed = false;
    p.x = LAYOUT.spawn.x; p.z = LAYOUT.spawn.z; p.yaw = LAYOUT.spawn.yaw; p.hp = p.maxHp;
    s.playerDown = false; s.lockId = null; s.parryStreak = 0; s.potions = Math.max(s.potions, PLAYER.potions); s.burst = 0; s.zone = 'town'; s.stamina = 1; s.cooldowns = {}; s.finish = false; s.finisher = null; s.art = null;
    this.out.fill(0);
    core.player.resetAfterFall(); core.partner.reset(); core.party.reset();
    core.act(p, 'idle', 1);
    core.bus.emit('respawn', {});
    core.bus.emit('zone', { zone: 'town' });
  }
}
