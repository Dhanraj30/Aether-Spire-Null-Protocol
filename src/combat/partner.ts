import { LAYOUT } from '../core/data';
import { groundAt } from '../core/height';
import { isleAt } from '../core/sky';
import type { Entity, V2 } from '../core/types';
import type { Core } from './core';
import { clampToArea, dist, inTelegraph, pushOut, turnTo, yawTo } from './geometry';
import { FLIP, ROLL } from './glide';
import { Hop, JUMP } from './jump';
import { JOINT, PARTNER, PLAYER } from './tuning';

const AT: V2 = { x: 0, z: 0 };

export class Partner {
  private guard = 0;
  private aggro = 0;
  private downT = 0;
  private hitWait = 1;
  private dash: { t: number; dx: number; dz: number } | null = null;
  private evade = { id: -1, go: false };
  private side = 1;
  private readonly hop = new Hop();
  /** Height while gliding beside the leader; null = on foot. */
  private sky: number | null = null;
  private vx = 0; private vz = 0; private apart = 0; private seen: Entity['tumble'];
  /** Time until the partner jumps after the leader; below zero = no jump to follow. */
  private follow = -1;

  /** Before joining: where to stand, and whether to fight what comes near. */
  private post: (V2 & { yaw: number }) | null = null;
  private brawl = false;

  constructor(private core: Core, post: (V2 & { yaw: number }) | null = null) { this.post = post; }
  get fighting(): boolean { return !!this.post && this.brawl; }
  /** Holds the post against whatever is near it. */
  hold(on: boolean): void { this.brawl = on; }
  /** From now on beside the player. */
  join(): void { this.post = null; this.brawl = false; this.core.state.alone = false; this.core.forgetRoutes(); }
  grounded(): void { this.follow = -1; this.fold(); this.hop.stop(this.core.state.partner); if (this.core.state.partner.action.name === 'jump') this.core.act(this.core.state.partner, 'idle', 1); }
  get hasAggro(): boolean { return this.aggro > 0 && this.core.state.partner.alive; }

  private threat(): Entity | null {
    const { core } = this, s = core.state, l = core.byId(s.lockId);
    if (this.post) return this.brawl ? core.nearestFoe(s.partner, 9) : null;
    return l && l.alive && core.enemies.engaged(l) ? l : core.nearestFoe(s.player, 12, true);
  }

  doSwitch(): void {
    const { core } = this, s = core.state, me = s.partner, foe = this.threat(), window = s.switchWindow;
    if (this.post || !me.alive || s.switchCooldown > 0 || !foe) {
      core.bus.emit('switch', { success: false, window: false });
      const why = this.post ? 'You are on your own for now.' : !me.alive ? `${me.name} is down.` : !foe ? 'Nothing to cover you from.' : `${me.name} needs ${Math.ceil(s.switchCooldown)} s.`;
      core.bus.emit('toast', { text: why, tone: 'info' });
      return;
    }
    s.switchCooldown = PARTNER.switchCooldown; s.switchWindow = false;
    const p = s.player, a = yawTo(foe, p) + 0.35 * this.side, r = foe.radius + me.radius + 0.7;
    this.dash = { t: 0, dx: foe.x + Math.sin(a) * r - me.x, dz: foe.z + Math.cos(a) * r - me.z };
    this.guard = PARTNER.guard; this.aggro = PARTNER.aggro; this.hitWait = 1.2;
    me.yaw = yawTo(me, foe);
    core.act(me, 'dash', PARTNER.switchDash);
    core.player.relieved(core.mods.perks?.switchBonus ?? 0);
    core.bus.emit('switch', { success: true, window });
    core.callouts.say('guard');
  }

  /** Two as One: across to the far side of the enemy, then blow for blow with the player's burst. */
  together(): void {
    const { core } = this, me = core.state.partner, foe = this.threat(); if (!core.mods.joint || this.post || !me.alive || !foe || dist(me, foe) > 14) return;
    const a = yawTo(core.state.player, foe), r = foe.radius + me.radius + 0.7; this.guard = 0; this.pair = { foe, t: -JOINT.dash, n: 0 };
    this.dash = { t: PARTNER.switchDash - JOINT.dash, dx: 0, dz: 0 }; const k = PARTNER.switchDash / JOINT.dash; this.dash.dx = (foe.x + Math.sin(a) * r - me.x) * k; this.dash.dz = (foe.z + Math.cos(a) * r - me.z) * k;
    me.yaw = yawTo(me, foe); core.act(me, 'dash', JOINT.dash); core.bus.emit('combo', { name: 'Two as One' });
  }
  private pair: { foe: Entity; t: number; n: number } | null = null;
  private strikeTogether(dt: number): void {
    const { core } = this, q = this.pair!, me = core.state.partner; if (q.t < 0) { q.t = 0; core.act(me, 'skill', JOINT.dur, 'zed'); }
    q.t += dt; if (q.foe.alive) me.yaw = yawTo(me, q.foe);
    while (q.n < JOINT.hits.length && q.t >= JOINT.hits[q.n] * JOINT.dur) { q.n++; if (q.foe.alive && dist(me, q.foe) - q.foe.radius < 4) core.damageFoe(q.foe, me, JOINT.dmg * core.mods.damage.burst, q.n === JOINT.hits.length); }
    if (q.t >= JOINT.dur) { this.pair = null; core.act(me, 'idle', 1); }
  }

  /** True when Lyra's raised guard absorbs this hit. */
  tryGuard(foe: Entity): boolean {
    const { core } = this, me = core.state.partner;
    if (this.guard <= 0 || !me.alive) return false;
    this.guard = 0;
    core.act(me, 'parry', 0.5);
    core.bus.emit('parry', { x: (me.x + foe.x) / 2, y: 1.2, z: (me.z + foe.z) / 2, streak: core.state.parryStreak, by: 'partner' });
    core.enemies.interrupt(foe);
    return true;
  }

  incoming(foe: Entity, dmg: number): void {
    const { core } = this, me = core.state.partner;
    if (!me.alive || this.tryGuard(foe)) return;
    const amount = Math.max(1, Math.round(dmg * PARTNER.hitTaken));
    me.hp = Math.max(0, me.hp - amount);
    core.bus.emit('hit', { attacker: foe.id, target: me.id, amount, x: me.x, y: 1.1, z: me.z, heavy: false });
    if (me.hp > 0) { if (me.action.name === 'idle' || me.action.name === 'move') core.act(me, 'hurt', 0.25); return; }
    core.callouts.say('down');
    me.alive = false; this.downT = PARTNER.reviveTime; this.aggro = this.guard = 0; this.dash = this.pair = null;
    core.act(me, 'downed', PARTNER.reviveTime);
  }
  revive(): void {
    const { core } = this, me = core.state.partner;
    me.alive = true; me.hp = Math.round(me.maxHp * PARTNER.reviveFrac);
    core.act(me, 'idle', 1); core.callouts.say('back');
  }

  /** Follows the leader's jump a moment later, on the way somewhere and never in a fight. */
  private leap(dt: number, calm: boolean): void {
    const { core } = this, me = core.state.partner, p = core.state.player;
    if (this.hop.on) {
      const now = this.hop.tick(me, dt); if (!now) return;
      core.bus.emit(now === 'up' ? 'jump' : 'land', { id: me.id, x: me.x, z: me.z });
      if (now === 'land' && me.action.name === 'jump') core.act(me, 'idle', 1);
      return;
    }
    if (!calm || !me.alive) { this.follow = -1; return; }
    if (this.follow < 0) { if (core.player.airborne && p.action.name === 'jump' && p.action.t < 0.1 && p.speed > 2) this.follow = JUMP.hopAfter + core.rand() * 0.08; return; }
    this.follow -= dt;
    if (this.follow < 0 && me.action.name === 'move') { this.hop.start(); core.act(me, 'jump', JUMP.crouch + JUMP.time, 'run'); }
  }

  private fold(): void { const me = this.core.state.partner; this.sky = null; if (me.fly) { me.fly = me.glide = false; me.air = me.bank = me.dive = 0; me.tumble = undefined; } }
  /** Takes off after the leader, keeps to one side and a little behind, and comes down next to them. */
  private glide(dt: number): boolean {
    const { core } = this, me = core.state.partner, p = core.state.player, f = core.player.flying;
    if (this.sky === null) {
      if (!f || !f.open || !me.alive || this.post || this.dash || this.pair || dist(me, p) > 30 || p.air! < 0.9) return false;
      this.hop.stop(me); this.sky = groundAt(me.x, me.z) + (me.air ?? 0); this.vx = this.vz = 0; me.fly = me.glide = true; me.bank = 0; /* First off the ground, then over. */ me.tumble = { kind: 'open', t: -0.24, dur: FLIP }; core.act(me, 'idle', 1); core.bus.emit('glide', { id: me.id, open: true });
    }
    // Answers a barrel roll with one the other way, a moment later.
    const q = p.tumble; if (f && q && q !== this.seen && q.t > 0.16 && (q.kind === 'left' || q.kind === 'right')) { this.seen = q; me.tumble = { kind: q.kind === 'left' ? 'right' : 'left', t: 0, dur: ROLL }; } me.dive = f ? p.dive ?? 0 : -0.8;
    const sn = Math.sin(p.yaw), cs = Math.cos(p.yaw), out = f ? 5.4 : 1.6, back = f ? -2.6 : 0.6; AT.x = p.x - cs * out - sn * back; AT.z = p.z + sn * out - cs * back;
    if (!f) { clampToArea(AT, 'all', me.radius); for (const c of core.colliders) pushOut(AT, me.radius, c); }
    const dx = AT.x - me.x, dz = AT.z - me.z, d = Math.hypot(dx, dz), v = Math.min(f ? 17 : 9, d * 2.6) / (d || 1), k = 1 - Math.exp(-5 * dt);
    this.vx += (dx * v - this.vx) * k; this.vz += (dz * v - this.vz) * k; me.x += this.vx * dt; me.z += this.vz * dt;
    const yaw = f || d < 1.5 ? p.yaw : Math.atan2(dx, dz), was = me.yaw; me.yaw = turnTo(me.yaw, yaw, 3 * dt); me.bank! += ((f ? p.bank ?? 0 : Math.max(-1, Math.min(1, (me.yaw - was) / dt))) - me.bank!) * k * 0.7;
    const g = groundAt(me.x, me.z), want = f ? f.height + 0.6 : d > 1 ? Math.max(groundAt(AT.x, AT.z) + 1, this.sky - 2 * dt) : groundAt(AT.x, AT.z) - 0.2, step = (f ? 7 : 4.6) * dt;
    this.sky += Math.max(-step, Math.min(step, want - this.sky)); me.air = this.sky - g;
    if (!f && d < 0.6 && me.air <= 0) { me.x = AT.x; me.z = AT.z; this.fold(); core.act(me, 'idle', 1); core.bus.emit('land', { id: me.id, x: me.x, z: me.z }); }
    // Leaves and the edge of an isle may lie between: never through the ground.
    else if (!f && me.air < 0.02) { this.sky = g + 0.02; me.air = 0.02; }
    return true;
  }
  /** Left behind on another isle, or across the void: there is no way to walk there. */
  private strand(dt: number): void {
    const { core } = this, me = core.state.partner, p = core.state.player, floor = core.state.floor;
    if (this.post || p.fly || !me.alive || !p.alive || (isleAt(floor, p.x, p.z) === isleAt(floor, me.x, me.z) && dist(me, p) < 60)) { this.apart = 0; return; }
    if ((this.apart += dt) > 2) { this.apart = 0; this.beside(); }
  }

  tick(dt: number): void {
    const { core } = this, s = core.state, me = s.partner, p = s.player;
    s.switchCooldown = Math.max(0, s.switchCooldown - dt);
    const foe = s.playerDown ? null : this.threat();
    const after = core.player.sinceSkill < core.mods.switchWindow && core.player.recovering;
    s.switchWindow = !this.post && !!foe && me.alive && s.switchCooldown <= 0 &&
      (after || (foe.kind === 'boss' && core.enemies.winding(foe)));
    if (me.alive && this.glide(dt)) return;
    this.strand(dt);
    this.leap(dt, !foe && !this.post);
    if (!me.alive) { this.downT -= dt; if (this.downT <= 0) this.revive(); return; }
    this.aggro -= dt; this.guard -= dt; this.hitWait -= dt;

    if (this.dash) {
      const d = this.dash, k = Math.min(dt, PARTNER.switchDash - d.t) / PARTNER.switchDash;
      d.t += dt;
      core.move(me, d.dx * k, d.dz * k, this.area());
      if (d.t >= PARTNER.switchDash - 1e-6) { this.dash = null; if (!this.pair) core.act(me, 'parry', PARTNER.guard); }
      return;
    }
    if (this.pair) { this.strikeTogether(dt); return; }
    const a = me.action, busy = a.name !== 'idle' && a.name !== 'move' && a.name !== 'jump' && a.t < a.dur;
    if (a.name === 'parry' && this.guard > 0) { if (foe) me.yaw = turnTo(me.yaw, yawTo(me, foe), 10 * dt); return; }
    if (busy) return;
    if (!foe) {
      me.hp = Math.min(me.maxHp, me.hp + PARTNER.regen * 4 * dt);
      if (this.post) { if (dist(me, this.post) > 0.5) this.go(this.post.x, this.post.z, dt, 0.4, null); else { me.yaw = turnTo(me.yaw, dist(me, p) < 7 ? yawTo(me, p) : this.post.yaw, 5 * dt); core.loop(me, 'idle'); } return; }
      const yaw = p.yaw, tx = p.x + Math.cos(yaw) * 1.5 - Math.sin(yaw) * 1.4, tz = p.z - Math.sin(yaw) * 1.5 - Math.cos(yaw) * 1.4;
      this.go(tx, tz, dt, 0.6, null);
      return;
    }
    me.hp = Math.min(me.maxHp, me.hp + PARTNER.regen * dt);
    if (this.dodgeArea(dt)) return;
    const reach = dist(me, foe) - foe.radius;
    if (reach < PARTNER.reach && this.hitWait <= 0) {
      this.hitWait = PARTNER.every * (0.8 + core.rand() * 0.4);
      if (core.rand() < 0.3) this.side = -this.side;
      me.yaw = yawTo(me, foe);
      core.act(me, 'skill', 0.45, 'basic');
      core.damageFoe(foe, me, PARTNER.dmg * core.mods.damage.basic, false);
      return;
    }
    // Flank: about 110 degrees round the enemy from the player.
    const ang = yawTo(foe, p) + 1.9 * this.side, r = foe.radius + 1.3;
    this.go(foe.x + Math.sin(ang) * r, foe.z + Math.cos(ang) * r, dt, 0.4, foe);
  }

  private dodgeArea(dt: number): boolean {
    const { core } = this, me = core.state.partner;
    for (const t of core.state.telegraphs) {
      if (!inTelegraph(t, me.x, me.z)) continue;
      if (this.evade.id !== t.id) { this.evade.id = t.id; this.evade.go = core.rand() < PARTNER.evadeChance; }
      if (!this.evade.go || t.t < 0.25) continue;
      let bx = 0, bz = 0, best = Infinity;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        for (let d = 1.5; d <= 6; d += 1.5) {
          const x = me.x + Math.sin(a) * d, z = me.z + Math.cos(a) * d;
          if (d < best && !inTelegraph(t, x, z) && Math.hypot(x, z) < 17) { best = d; bx = x; bz = z; }
        }
      }
      if (best < Infinity) { this.go(bx, bz, dt, 0.05, null); return true; }
    }
    return false;
  }

  private go(x: number, z: number, dt: number, near: number, face: Entity | null): void {
    const { core } = this, me = core.state.partner, dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz);
    if (d < near) {
      if (face) me.yaw = turnTo(me.yaw, yawTo(me, face), 8 * dt);
      if (!this.hop.on) core.loop(me, 'idle');
      return;
    }
    // Far behind (a dash, a respawn): run faster rather than teleport.
    const v = Math.min(d > 8 ? PLAYER.sprint * 1.8 : PARTNER.speed, Math.max(1.5, d * 4));
    // Speed comes from the distance to the goal, heading from the next corner.
    const to = core.steer(me, x, z, this.area()), hx = to.x - me.x, hz = to.z - me.z, h = Math.hypot(hx, hz) || 1;
    me.yaw = turnTo(me.yaw, face && d < 3 ? yawTo(me, face) : Math.atan2(hx, hz), 10 * dt);
    core.move(me, (hx / h) * v * dt, (hz / h) * v * dt, this.area(), true);
    if (!this.hop.on) core.loop(me, 'move');
  }
  private area(): 'all' | 'arena' { return this.core.state.sealed ? 'arena' : 'all'; }
  /** The gate closes behind the player: a partner still outside slips through first. */
  joinInside(): void {
    const { arena, gateZ } = LAYOUT, me = this.core.state.partner; if (this.post) return;
    if (Math.hypot(me.x - arena.x, me.z - arena.z) > arena.r - me.radius) { me.x = arena.x + 1; me.z = gateZ + 1.2; }
  }

  /** Brought along by a warp crystal, wounds and all. */
  beside(): void {
    const { partner: me, player: p } = this.core.state; if (this.post) return;
    me.x = p.x + 1.6; me.z = p.z - 1; me.yaw = p.yaw; clampToArea(me, 'all', me.radius);
    this.dash = this.pair = null; this.guard = this.aggro = 0;
    this.grounded();
    if (me.alive) this.core.act(me, 'idle', 1);
  }
  reset(): void {
    const { partner: me, player: p } = this.core.state;
    me.alive = true; me.hp = me.maxHp; me.x = this.post?.x ?? p.x + 1.6; me.z = this.post?.z ?? p.z - 1; me.yaw = this.post?.yaw ?? p.yaw;
    this.dash = this.pair = null; this.guard = this.aggro = 0;
    this.grounded();
    this.core.state.switchCooldown = 0; this.core.act(me, 'idle', 1);
  }
}
