import type { Bus } from '../core/bus';
import { LAYOUT } from '../core/data';
import type { Circle, Difficulty, Entity, FloorId, Intent, Modifiers, MoveAxes, SimState } from '../core/types';
import { Adapt } from './adapt';
import { readiness, type Threat } from './armed';
import { Callouts } from './callouts';
import { Core } from './core';
import { Enemies } from './enemies';
import { useFloor } from './geometry';
import type { Nav } from './nav';
import { Partner } from './partner';
import { Player } from './player';
import { PLAYER, TIME, LEVELS } from './tuning';

/** The whole fight, without rendering: feed it input, read `state`, listen to the bus. */
export class Sim {
  readonly state: SimState;
  private core: Core;
  private px = new Float64Array(0);
  private pz = new Float64Array(0);

  constructor(bus: Bus, floor: FloorId, mods: Modifiers, opts: { seed?: number; potions?: number; warps?: number; gate?: boolean; lead?: 'hero' | 'vanguard' } = {}) {
    const core = (this.core = new Core(bus, floor, mods, opts.seed ?? (Math.random() * 2 ** 32) >>> 0, opts.potions ?? PLAYER.potions, opts.warps ?? PLAYER.warps, opts.gate ?? true, opts.lead));
    core.callouts = new Callouts(core); core.adapt = new Adapt(core);
    core.enemies = new Enemies(core); core.player = new Player(core); core.partner = new Partner(core);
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
    q.x = x - Math.cos(yaw) * 1.4 - Math.sin(yaw) * 0.6; q.z = z + Math.sin(yaw) * 1.4 - Math.cos(yaw) * 0.6; q.yaw = yaw;
    this.core.player.grounded(); this.core.partner.grounded(); this.core.forgetRoutes(); return true;
  }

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
    for (const e of s.entities) e.action.t += dt;
    for (const n of core.npcs) {
      const a = n.action;
      if ((a.name === 'talk' || a.name === 'hurt') && a.t >= a.dur) core.act(n, n.archetype === 'smith' ? 'work' : 'idle', 1);
    }
    core.callouts.tick(dt); core.adapt.tick(dt);
    core.player.tick(dt, axes, camYaw);
    core.enemies.tick(dt);
    core.partner.tick(dt);
    core.tickShots(dt);
    this.arm(s.player, 0, dt); this.arm(s.partner, 1, dt);
  }
  private readonly out = [0, 0];
  private readonly threat: Threat = { who: undefined!, locked: false, boss: false, finisher: false, foe: Infinity };
  private arm(e: Entity, i: 0 | 1, dt: number): void {
    const { core, state: s, threat: t } = this;
    t.who = e; t.locked = s.lockId !== null; t.boss = s.bossActive; t.finisher = !!s.finisher || s.finish; t.foe = Infinity;
    for (const f of core.foes) if (f.alive && core.enemies.engaged(f)) t.foe = Math.min(t.foe, Math.hypot(f.x - e.x, f.z - e.z) - f.radius);
    this.out[i] = readiness(this.out[i], t, dt); e.armed = this.out[i] > 0;
  }

  private respawn(): void {
    const { core, state: s } = this, p = s.player;
    core.enemies.resetAll(); core.forgetRoutes();
    s.telegraphs.length = 0; s.projectiles.length = 0;
    p.x = LAYOUT.spawn.x; p.z = LAYOUT.spawn.z; p.yaw = LAYOUT.spawn.yaw; p.hp = p.maxHp;
    s.playerDown = false; s.lockId = null; s.parryStreak = 0; s.potions = Math.max(s.potions, PLAYER.potions); s.burst = 0; s.zone = 'town'; s.stamina = 1; s.cooldowns = {}; s.finish = false; s.finisher = null;
    this.out.fill(0);
    core.player.resetAfterFall(); core.partner.reset();
    core.act(p, 'idle', 1);
    core.bus.emit('respawn', {});
    core.bus.emit('zone', { zone: 'town' });
  }
}
