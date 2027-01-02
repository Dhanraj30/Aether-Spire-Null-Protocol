import { LAYOUT, NAMES, SKILLS } from '../core/data';
import type { CommandId, Entity, Intent, MoveAxes, SkillId, Telegraph, V2 } from '../core/types';
import { Arts } from './arts';
import type { Core } from './core';
import { Flight } from './glide';
import { Hop, JUMP } from './jump';
import { dist, inTelegraph, turnTo, underground, wrap, yawTo, zoneAt } from './geometry';
import { FRIENDS } from './friends';
import { CHAIN, COMBOS, COOLDOWN, DAMAGE, FINISH, LEADS, METER, PLAYER, STAMINA, SKILL_HIT, TIME } from './tuning';

interface LiveSkill {
  id: SkillId; hits: number; dur: number; done: number; t: number; target: Entity | null;
  dash: number; dashDur: number; dashYaw: number; boost: number; npcHit: boolean;
}

export class Player {
  lockOff = false;
  /** Seconds since the last skill ended, used for the switch window. */
  sinceSkill = 99;
  private skill: LiveSkill | null = null;
  private recover = 0;
  private recoverAge = 0;
  private stagger = 0;
  private parryT = 0;
  private parryPose = 0;
  private parryFoe: Entity | null = null;
  private dodge = { t: 99, dir: 0, dx: 0, dz: 0, from: { x: 0, z: 0 } as V2, perfect: false, invuln: 0 };
  private invuln = 0;
  private readonly hop = new Hop();
  private drift = { x: 0, z: 0 };
  private assist = 0;
  private boost = 1;
  private buffer: { i: Intent; age: number } | null = null;
  private downT = 0;
  private warpT = 0;
  private breath = 0;
  private chain: SkillId[] = [];

  private readonly flight: Flight;

  readonly arts: Arts;
  constructor(private core: Core) { this.flight = new Flight(core); this.arts = new Arts(core, { charge: (v) => this.charge(v), open: () => { this.stagger = PLAYER.staggerDur; } }); }
  private get lead() { return LEADS[this.core.state.player.archetype] ?? LEADS.hero!; }
  private get perks() { return this.core.mods.perks ?? {}; }
  /** Spends stamina, or refuses when nothing is left. */
  private spend(v: number): boolean {
    const s = this.core.state;
    if (s.stamina < STAMINA.least) return false;
    s.stamina = Math.max(0, s.stamina - v); this.breath = STAMINA.wait; return true;
  }
  private refresh(v: number): void { const s = this.core.state; s.stamina = Math.min(1, s.stamina + v); }
  get airborne(): boolean { return this.hop.on; }
  get flying(): Flight | null { return this.flight.on ? this.flight : null; }
  get recovering(): boolean { return this.recover > 0; }
  get parrying(): boolean { return this.parryT > 0; }

  // ---------- real-time clock ----------
  tickReal(raw: number): void {
    if (this.assist <= 0) return;
    this.assist -= raw;
    if (this.assist <= 0) this.endAssist();
  }
  private startAssist(): void {
    if (this.core.friends.on) return; // time cannot slow down for one alone
    if (this.assist <= 0) this.core.bus.emit('assist', { on: true });
    this.assist = TIME.assistReal; this.core.state.timeScale = TIME.assistScale;
  }
  private endAssist(): void {
    this.assist = 0; this.core.state.timeScale = 1; this.core.bus.emit('assist', { on: false });
  }

  // ---------- intents ----------
  intent(i: Intent, axes: MoveAxes, camYaw: number): void {
    const s = this.core.state;
    if (s.playerDown || s.finisher) return;
    if (s.art) { if (s.art.kind === 'clash') { if (i.type === 'strike' || i.type === 'heavy') this.arts.push(); } else if (i.type !== 'lead' && i.type !== 'warp') this.buffer = { i, age: 0 }; return; }
    if (this.flight.on) { if (i.type === 'jump') { this.flight.toggle(s.player); this.core.bus.emit('glide', { id: s.player.id, open: this.flight.open }); } else if (i.type === 'dodge') this.flight.roll(s.player, i.dir); return; }
    switch (i.type) {
      case 'strike':
        this.core.bus.emit('strike', { shape: i.shape, angle: i.angle });
        if (this.free()) this.strike(i.shape, i.angle); else this.buffer = { i, age: 0 };
        break;
      case 'dodge':
        if (this.canDodge()) this.startDodge(i.dir, axes, camYaw); else this.buffer = { i, age: 0 };
        break;
      case 'jump':
        if (i.auto && s.player.armed) this.intent({ type: 'dodge', dir: i.dir }, axes, camYaw);
        else if (this.canGlide()) this.startGlide();
        else if (this.free()) this.startJump(axes, camYaw); else this.buffer = { i: { type: 'jump', dir: i.dir }, age: 0 };
        break;
      case 'heavy': if (this.free()) this.heavy(); else this.buffer = { i, age: 0 }; break;
      case 'lead': this.changeLead(); break;
      case 'command': this.command(i.command, i); break;
      case 'lock': this.cycleLock(); break;
      case 'interact': this.interact(); break;
      case 'warp': this.warp(i); break;
      case 'menu': break;
    }
  }
  private canGlide(): boolean {
    const s = this.core.state, p = s.player; return this.hop.on && !this.hop.rising && !p.armed && !this.skill && this.stagger <= 0 && !s.sealed && !s.bossActive && !underground(p.x);
  }
  private startGlide(): void {
    const { core } = this, p = core.state.player; this.hop.on = false; this.buffer = null; core.state.lockId = null;
    this.flight.start(p, Math.hypot(this.drift.x, this.drift.z)); core.act(p, 'idle', 1); core.bus.emit('glide', { id: p.id, open: true });
  }
  private tickGlide(dt: number, axes: MoveAxes): void {
    const { core, flight: f } = this, p = core.state.player, folded = !f.open, now = f.tick(p, dt, axes); this.invuln = 0.3; if (!now) return;
    if (now === 'land') {
      // From a height with the wing folded: down on one knee. Diving in: over the shoulder and on.
      if (folded && f.falling > 7) { p.tumble = { kind: 'plant', t: 0, dur: 0.95 }; this.recover = 0.4; this.recoverAge = 99; core.bus.emit('plant', { x: p.x, z: p.z }); }
      else if (!folded && axes.y > 0.3) p.tumble = { kind: 'roll', t: 0, dur: 0.6 };
      core.bus.emit('land', { id: p.id, x: p.x, z: p.z }); core.act(p, 'idle', 1); }
    else if (now === 'lost') core.bus.emit('carried', { on: true });
    else { const h = f.home; f.stop(p); p.x = h.x; p.z = h.z; p.yaw = h.yaw; core.settle(p, 'all', true); core.partner.beside(); core.party.gather(); core.forgetRoutes(); core.act(p, 'idle', 1); core.bus.emit('carried', { on: false }); }
  }
  private free(): boolean {
    return !this.core.state.art && !this.skill && !this.flight.on && !this.hop.on && this.warpT <= 0 && this.recover <= 0 && this.stagger <= 0 && this.parryPose <= 0 && this.dodge.t >= PLAYER.dodgeDur;
  }
  private canDodge(): boolean {
    if (this.core.state.stamina < STAMINA.least) return false;
    if (this.hop.on || this.stagger > 0 || this.parryPose > 0 || this.dodge.t < PLAYER.dodgeDur + PLAYER.dodgeGap) return false;
    if (this.skill) return this.skill.id === 'basic';
    return this.recover <= 0 || this.recoverAge >= PLAYER.dodgeCancelRecover;
  }

  private command(c: CommandId, i: Intent): void {
    const { core } = this, s = core.state, p = s.player;
    if (c === 'switch') { core.partner.doSwitch(); return; }
    if (c === 'heal') {
      if (s.potions <= 0) { core.bus.emit('toast', { text: 'No potions left.', tone: 'danger' }); return; }
      if (p.hp >= p.maxHp) { core.bus.emit('toast', { text: 'Already at full health.', tone: 'info' }); return; }
      const amount = Math.min(p.maxHp - p.hp, Math.round(p.maxHp * PLAYER.healFrac * (s.sealed ? PLAYER.sealedPotion : 1)));
      s.potions--; p.hp += amount;
      if (this.free()) core.act(p, 'heal', 0.5);
      core.bus.emit('heal', { amount, hp: p.hp });
      return;
    }
    if (s.finish && this.free() && this.finisher()) return;
    if (s.burst < 1) { core.bus.emit('toast', { text: `${NAMES.burst} is still charging.`, tone: 'info' }); return; }
    if (this.skill || this.hop.on || this.stagger > 0 || this.parryPose > 0 || this.dodge.t < PLAYER.dodgeDur) { this.buffer = { i, age: 0 }; return; }
    s.burst = 0; this.recover = 0;
    core.bus.emit('burst', {}); core.partner.together(); core.party.together();
    this.startSkill('burst', 0);
    this.invuln = PLAYER.burstInvuln;
  }

  // ---------- crystals ----------
  private warp(i: Intent): void {
    const { core } = this, s = core.state;
    if (this.warpT > 0) return;
    if (s.sealed) { this.warpFails(); return; }
    if (s.zone === 'town') { core.bus.emit('toast', { text: 'You are already in town.', tone: 'info' }); return; }
    if (!s.warps) { core.bus.emit('toast', { text: 'No warp crystals left.', tone: 'danger' }); return; }
    if (!this.free()) { this.buffer = { i, age: 0 }; return; }
    this.warpT = PLAYER.warpChannel;
    core.act(s.player, 'heal', PLAYER.warpChannel);
  }
  private warpFails(): void {
    this.core.bus.emit('warp', { ok: false }); this.core.callouts.say('noWarp');
  }
  private tickWarp(dt: number): void {
    const { core } = this, s = core.state;
    this.warpT -= dt;
    if (this.warpT > 0) return;
    this.warpT = 0;
    core.act(s.player, 'idle', 1);
    if (s.sealed) { this.warpFails(); return; }
    s.warps = (s.warps ?? 1) - 1;
    if (s.bossActive) core.enemies.resetBoss();
    const { x, z, yaw } = LAYOUT.spawn;
    s.player.x = x; s.player.z = z; s.player.yaw = yaw;
    core.partner.beside(); core.party.gather(); core.forgetRoutes();
    core.bus.emit('warp', { ok: true });
  }
  private collect(): void {
    const { core } = this, s = core.state, p = s.player;
    for (const c of s.pickups!) {
      if (c.taken || dist(p, c) > PLAYER.pickupReach) continue;
      // A full pouch leaves the crystal standing for later.
      if (c.kind === 'heal' ? s.potions >= s.maxPotions : s.warps! >= PLAYER.maxWarps) continue;
      c.taken = true;
      if (c.kind === 'heal') s.potions++; else s.warps!++;
      core.bus.emit('pickup', { id: c.id, kind: c.kind, x: c.x, z: c.z });
    }
  }

  private interact(): void {
    const { core } = this, s = core.state, p = s.player;
    if (!s.partner.alive && dist(p, s.partner) < 2.6) {
      core.partner.revive(); core.bus.emit('helped', { who: core.state.partner.name });
      return;
    }
    let best: Entity | null = null, bd = 3;
    for (const n of core.npcs) { const d = dist(p, n); if (d < bd) { bd = d; best = n; } }
    if (!best) return;
    best.yaw = yawTo(best, p); core.act(best, 'talk', 2.5);
    if (this.free()) p.yaw = yawTo(p, best);
  }

  private cycleLock(): void {
    const { core } = this, s = core.state;
    const near = core.foes
      .filter((f) => f.alive && dist(f, s.player) - f.radius < (f.kind === 'boss' ? 40 : PLAYER.lockBreak) && (f.kind !== 'boss' || s.zone === 'arena'))
      .sort((a, b) => dist(a, s.player) - dist(b, s.player));
    const cur = near.findIndex((f) => f.id === s.lockId);
    const next = s.lockId === null ? near[0] : near.filter((f) => f.id > (s.lockId ?? 0)).sort((a, b) => a.id - b.id)[0];
    if (!next || (cur >= 0 && near.length === 1)) { s.lockId = null; this.lockOff = near.length > 0; return; }
    s.lockId = next.id; this.lockOff = false;
  }

  // ---------- skills ----------
  private heavy(): void {
    if (this.finisher()) return;
    if (this.core.state.stamina < STAMINA.heavy) { this.startSkill('basic', 0); return; }
    this.spend(STAMINA.heavy); this.startSkill('heavy', Math.PI / 2);
  }
  private changeLead(): void {
    const { core } = this, s = core.state, p = s.player, q = s.partner;
    if (s.alone) { core.bus.emit('toast', { text: 'You are on your own for now.', tone: 'info' }); return; }
    if (s.bossActive || !this.free() || !q.alive || core.nearestFoe(p, 14, true)) { core.bus.emit('toast', { text: 'Not in the middle of a fight.', tone: 'info' }); return; }
    [p.archetype, q.archetype] = [q.archetype, p.archetype]; [p.name, q.name] = [q.name, p.name];
    p.dual = core.mods.twinFang && p.archetype === 'hero';
    core.bus.emit('lead', { name: p.name });
  }
  /** The last blow against a kneeling guardian, played out as one scene. */
  private finisher(): boolean {
    const { core } = this, s = core.state, p = s.player, b = core.boss;
    if (!s.finish || dist(p, b) > FINISH.reach) return false;
    if (this.assist > 0) this.endAssist();
    this.clear(); s.finish = false; s.lockId = null;
    s.finisher = { t: 0, dur: FINISH.dur, boss: b.id, hit: false };
    const a = yawTo(b, p), r = b.radius + p.radius + 1.3;
    this.pass = { x0: p.x, z0: p.z, x1: b.x + Math.sin(a) * r, z1: b.z + Math.cos(a) * r, a, r };
    p.yaw = yawTo(p, b); b.yaw = yawTo(b, p);
    core.act(p, 'skill', FINISH.dur, `finish-${b.archetype}`); core.act(b, 'stagger', FINISH.dur);
    core.bus.emit('finisher', { id: b.id, archetype: b.archetype, dur: FINISH.dur }); core.friends.finish(false);
    return true;
  }
  private pass = { x0: 0, z0: 0, x1: 0, z1: 0, a: 0, r: 0 };
  private tickFinisher(dt: number): void {
    const { core } = this, s = core.state, f = s.finisher!, p = s.player, b = core.boss, m = this.pass;
    f.t += dt;
    const k = f.t / f.dur, near = Math.min(1, k / FINISH.close), e = near * near * (3 - 2 * near);
    p.x = m.x0 + (m.x1 - m.x0) * e; p.z = m.z0 + (m.z1 - m.z0) * e;
    // The Sentinel is passed in a single stroke; the player ends up behind it.
    if (b.archetype === 'sentinel' && k > FINISH.blow - 0.05) {
      const q = Math.min(1, (k - FINISH.blow + 0.05) / 0.09), r = m.r * (1 - 2.1 * q);
      p.x = b.x + Math.sin(m.a) * r; p.z = b.z + Math.cos(m.a) * r;
    }
    if (!f.hit && k >= FINISH.blow) { f.hit = true; if (core.friends.guest) core.friends.finish(true); else core.damageFoe(b, p, FINISH.dmg, true, 'heavy'); }
    if (f.t >= f.dur) { s.finisher = null; core.act(p, 'idle', 1); this.sinceSkill = 99; }
  }
  private strike(shape: SkillId, angle: number): void {
    if (this.finisher()) return;
    if ((this.core.state.cooldowns[shape]?.left ?? 0) > 0) shape = 'basic';
    if (shape === 'cross' && !this.core.mods.twinFang) {
      this.core.bus.emit('toast', { text: 'Your off hand answers, but it holds nothing yet. Turn aside fifteen blows in a row.', tone: 'info' });
      shape = 'slash';
    }
    this.startSkill(shape, angle);
  }

  private startSkill(id: SkillId, angle: number): void {
    const { core } = this, s = core.state, p = s.player, def = SKILLS[id];
    const lock = core.byId(s.lockId);
    const range = PLAYER.dashCap + SKILL_HIT[id].reach;
    const target = lock?.alive ? lock : this.facing ? this.foeAhead(id === 'basic' ? 6 : range) : core.nearestFoe(p, id === 'basic' ? 6 : range);
    const k: LiveSkill = {
      id, hits: def.hits, dur: def.dur, done: 0, t: 0, target, dash: 0, dashDur: 0, dashYaw: p.yaw, boost: this.boost, npcHit: false,
    };
    const combo = this.link(k);
    if (!this.hop.on && id !== 'circle' && id !== 'burst' && id !== 'cross' && this.arts.vanish(target, this.boost)) { this.boost = 1; this.buffer = null; this.sinceSkill = 0; return; }
    if (combo === 'Gatebreaker' && this.arts.sky(target, k.boost)) { this.boost = 1; this.buffer = null; this.sinceSkill = 0; return; }
    const wait = COOLDOWN[id];
    if (wait) { const dur = wait * (1 - (this.perks.cooldown ?? 0)); s.cooldowns[id] = { left: dur, dur }; }
    this.boost = 1; this.buffer = null; this.sinceSkill = 0; this.warpT = 0;
    if (target) p.yaw = k.dashYaw = yawTo(p, target);
    else { const n = this.npcInReach(3.2); if (n) p.yaw = k.dashYaw = yawTo(p, n); }
    if (id !== 'basic' && id !== 'heavy') this.startAssist();
    if (id === 'circle') this.parryT = core.mods.parryWindow + this.lead.parry;
    else if (target) {
      const need = dist(p, target) - target.radius - p.radius - 0.7;
      k.dash = Math.max(0, Math.min(need, id === 'basic' ? PLAYER.basicLunge : PLAYER.dashCap));
    } else if (!this.npcInReach(3.2)) k.dash = PLAYER.emptyStep;
    k.dashDur = id === 'basic' ? 0.14 : TIME.assistReal * TIME.assistScale;
    this.skill = k;
    core.act(p, 'skill', def.dur, id);
    core.bus.emit('skillStart', { skill: id, hits: def.hits, dur: def.dur, angle });
    core.adapt.skill(id);
    core.enemies.onPlayerSkill(id);
  }

  facing = false;
  /** Seen through the character's eyes, a blow goes to what is in view, never to something behind. */
  private foeAhead(range: number): Entity | null {
    const p = this.core.state.player; let best: Entity | null = null, low = Infinity;
    for (const f of this.core.foes) {
      const d = dist(p, f) - f.radius, off = Math.abs(wrap(yawTo(p, f) - p.yaw));
      if (f.alive && d < range && (off < 0.95 || d < 0.9) && d + off * 2 < low) { low = d + off * 2; best = f; }
    }
    return best;
  }

  /** Skills used without a long pause form a chain; the last one of a named row lands harder. */
  private link(k: LiveSkill): string | undefined {
    if (k.id === 'burst' || k.id === 'circle') return;
    if (this.chainAge > CHAIN.gap) this.chain.length = 0;
    this.chain.push(k.id); if (this.chain.length > 4) this.chain.shift();
    const c = COMBOS.find((q) => q.seq.every((id, i) => this.chain[this.chain.length - q.seq.length + i] === id));
    if (!c || !k.target) return;
    k.boost *= c.bonus + (this.perks.combo ?? 0); this.chain.length = 0;
    this.core.bus.emit('combo', { name: c.name }); return c.name;
  }
  private chainAge = 99;
  private tickSkill(dt: number): void {
    const { core } = this, k = this.skill!, p = core.state.player, before = k.t;
    k.t += dt;
    if (k.dash > 0 && before < k.dashDur) {
      const step = k.dash * (Math.min(k.t, k.dashDur) - before) / k.dashDur;
      core.move(p, Math.sin(k.dashYaw) * step, Math.cos(k.dashYaw) * step, this.area(), true);
    }
    const target = k.target?.alive ? k.target : null;
    if (target) {
      p.yaw = turnTo(p.yaw, yawTo(p, target), 12 * dt);
      const far = dist(p, target) - target.radius - p.radius - 1.2;
      if (k.id !== 'circle' && k.id !== 'basic' && k.t > k.dashDur && far > 0) {
        const step = Math.min(far, PLAYER.chase * dt);
        core.move(p, Math.sin(p.yaw) * step, Math.cos(p.yaw) * step, this.area(), true);
      }
    }
    // Blows land as the blade passes: at() in actors/people-moves.ts uses the same spacing.
    const blow = (i: number) => k.id === 'circle' ? 0.9 : k.id === 'heavy' ? 0.62 : (i + 1) / (k.hits + 1); this.chainAge = 0;
    while (this.skill === k && k.done < k.hits && k.t >= Math.max(k.dash > 0 ? k.dashDur : 0, blow(k.done) * k.dur)) {
      k.done++;
      this.swing(k, k.done === k.hits, k.id === 'circle' ? DAMAGE.whiffCounter : 1);
    }
    if (this.skill === k && k.t >= k.dur) {
      this.finish(k.id === 'basic' ? PLAYER.recoverBasic : k.id === 'heavy' ? PLAYER.recoverHeavy : k.id === 'circle' ? PLAYER.recoverWhiff : PLAYER.recover);
    }
  }

  private finish(recover: number): void {
    this.skill = null; this.parryT = 0; this.recover = recover; this.recoverAge = 0; this.sinceSkill = 0;
    this.core.act(this.core.state.player, 'recover', recover);
  }

  private swing(k: LiveSkill, last: boolean, scale: number): void {
    const { core } = this, s = core.state, p = s.player, h = SKILL_HIT[k.id];
    let landed = false;
    for (const f of core.foes) {
      if (!f.alive || (f.kind === 'boss' && !s.bossActive)) continue;
      if (dist(p, f) - f.radius > h.reach + this.lead.reach || (f !== k.target && Math.abs(wrap(yawTo(p, f) - p.yaw)) > h.arc)) continue;
      landed = true;
      core.damageFoe(f, p, h.dmg * core.mods.damage[k.id] * (this.lead.damage[k.id] ?? 1) * k.boost * scale, last && k.id !== 'basic', k.id);
    }
    if (landed) this.charge(h.meter);
    else if (!k.npcHit && k.id !== 'circle' && k.id !== 'burst' && !core.nearestFoe(p, 10)) {
      const n = this.npcInReach(PLAYER.npcReach);
      if (n) { k.npcHit = true; core.act(n, 'hurt', 0.7); core.bus.emit('townHit', { id: n.id }); }
    }
  }
  private npcInReach(r: number): Entity | null {
    const p = this.core.state.player;
    let best: Entity | null = null, bd = r;
    for (const n of this.core.npcs) {
      const d = dist(p, n);
      if (d < bd && Math.abs(wrap(yawTo(p, n) - p.yaw)) < PLAYER.npcArc) { bd = d; best = n; }
    }
    return best;
  }
  charge(v: number): void { const s = this.core.state; s.burst = Math.min(1, s.burst + v * (1 + (this.perks.burst ?? 0))); }
  /** Lyra took the front: recovery ends and the next strike lands harder. */
  relieved(extra = 0): void {
    this.boost = PLAYER.switchBonus + extra;
    if (this.recover > 0) { this.recover = 0; this.core.act(this.core.state.player, 'idle', 1); }
  }

  // ---------- dodge ----------
  private startDodge(dir: -1 | 0 | 1, axes: MoveAxes, camYaw: number): void {
    const { core } = this, p = core.state.player, d = this.dodge, lock = this.locked();
    const face = lock ? yawTo(p, lock) : camYaw;
    this.spend(STAMINA.dodge * (1 - (this.perks.dodgeCost ?? 0)));
    let ax: number = dir, ay = 0;
    if (dir === 0) {
      ax = axes.x; ay = axes.y;
      if (Math.hypot(ax, ay) < 0.15) { ax = 0; ay = -1; }
    }
    const n = Math.hypot(ax, ay) || 1, sn = Math.sin(face), cs = Math.cos(face);
    d.dx = (sn * ay + cs * ax) / n; d.dz = (cs * ay - sn * ax) / n;
    d.dir = lock && Math.abs(ax) > Math.abs(ay) ? Math.sign(ax) : 0;
    d.t = 0; d.perfect = false; d.invuln = PLAYER.dodgeInvuln; d.from.x = p.x; d.from.z = p.z;
    this.skill = null; this.recover = 0; this.buffer = null; this.parryT = this.warpT = 0;
    if (!lock && !this.facing) p.yaw = Math.atan2(d.dx, d.dz);
    core.act(p, 'dodge', PLAYER.dodgeDur, d.dir < 0 ? 'left' : d.dir > 0 ? 'right' : 'back');
    core.bus.emit('dodge', { perfect: false });
    core.adapt.dodge(Math.abs(ax) > Math.abs(ay) ? (ax < 0 ? -1 : 1) : 0);
  }
  private tickDodge(dt: number): void {
    const { core } = this, d = this.dodge, p = core.state.player, step = (PLAYER.dodgeDist / PLAYER.dodgeDur) * dt;
    const lock = this.locked();
    if (d.dir && lock) this.orbit(lock, d.dir * step, 0);
    else core.move(p, d.dx * step, d.dz * step, this.area(), true);
    if (lock) p.yaw = yawTo(p, lock);
  }

  // ---------- jump ----------
  /** Where the movement keys point, as a speed over the ground. */
  private wish(axes: MoveAxes, camYaw: number): V2 {
    const m = Math.hypot(axes.x, axes.y), lock = this.locked(); if (m < 0.08) return { x: 0, z: 0 };
    const a = lock ? yawTo(this.core.state.player, lock) : camYaw, sn = Math.sin(a), cs = Math.cos(a), v = ((axes.sprint ? PLAYER.sprint : PLAYER.walk) * Math.min(1, m)) / m;
    return { x: (sn * axes.y + cs * axes.x) * v, z: (cs * axes.y - sn * axes.x) * v };
  }
  private startJump(axes: MoveAxes, camYaw: number): void {
    const { core } = this, p = core.state.player;
    this.buffer = null; this.drift = this.wish(axes, camYaw); this.hop.start();
    core.act(p, 'jump', JUMP.crouch + JUMP.time, Math.hypot(this.drift.x, this.drift.z) > 1 ? 'run' : 'stand');
  }
  /** Runs whatever else happens: a blow in mid-air does not stop the fall. */
  private tickJump(dt: number, axes: MoveAxes, camYaw: number): void {
    const { core, drift: v } = this, p = core.state.player, m = Math.hypot(axes.x, axes.y);
    // What the run gave stays; the keys bend it, and letting go hardly brakes.
    if (m >= 0.08 && this.stagger <= 0 && !core.state.playerDown) {
      const w = this.wish(axes, camYaw), dx = w.x - v.x, dz = w.z - v.z, d = Math.hypot(dx, dz), k = Math.min(1, (JUMP.steer * dt) / (d || 1));
      v.x += dx * k; v.z += dz * k;
    }
    core.move(p, v.x * dt, v.z * dt, this.area(), true);
    const lock = this.locked();
    if (lock) p.yaw = turnTo(p.yaw, yawTo(p, lock), PLAYER.turn * dt);
    else if (this.facing) p.yaw = camYaw;
    else if (Math.hypot(v.x, v.z) > 1) p.yaw = turnTo(p.yaw, Math.atan2(v.x, v.z), PLAYER.turn * 0.4 * dt);
    const now = this.hop.tick(p, dt); if (!now) return;
    core.bus.emit(now === 'up' ? 'jump' : 'land', { id: p.id, x: p.x, z: p.z });
    if (now === 'land' && p.action.name === 'jump') core.loop(p, m >= 0.08 ? 'move' : 'idle');
  }

  // ---------- movement ----------
  private locked(): Entity | null { const l = this.core.byId(this.core.state.lockId); return l?.alive ? l : null; }
  private area(): 'all' | 'arena' { return this.core.state.sealed ? 'arena' : 'all'; }
  /** side > 0 moves to the player's own right while facing the target. */
  private orbit(t: Entity, side: number, inward: number): void {
    const { core } = this, p = core.state.player, r0 = Math.max(0.5, dist(p, t));
    const r = Math.max(t.radius + p.radius + 0.35, r0 - inward);
    const a = Math.atan2(p.x - t.x, p.z - t.z) - side / r0;
    core.move(p, t.x + Math.sin(a) * r - p.x, t.z + Math.cos(a) * r - p.z, this.area(), true);
  }
  private walk(dt: number, axes: MoveAxes, camYaw: number): void {
    const { core } = this, p = core.state.player, lock = this.locked(), m = Math.hypot(axes.x, axes.y);
    const busy = this.recover > 0;
    if (lock) p.yaw = turnTo(p.yaw, yawTo(p, lock), PLAYER.turn * dt);
    else if (this.facing) p.yaw = camYaw;
    if (m < 0.08) { if (!busy && p.action.name === 'move') core.act(p, 'idle', 1); return; }
    const speed = (axes.sprint ? PLAYER.sprint : PLAYER.walk) * Math.min(1, m) * (busy ? PLAYER.recoverMove : 1) * dt;
    const ax = axes.x / m, ay = axes.y / m;
    if (lock) this.orbit(lock, ax * speed, ay * speed);
    else {
      const sn = Math.sin(camYaw), cs = Math.cos(camYaw), dx = sn * ay + cs * ax, dz = cs * ay - sn * ax;
      if (!this.facing) p.yaw = turnTo(p.yaw, Math.atan2(dx, dz), PLAYER.turn * dt);
      core.move(p, dx * speed, dz * speed, this.area(), true);
    }
    if (!busy) core.loop(p, 'move');
  }

  // ---------- defence ----------
  incoming(foe: Entity, dmg: number, heavy: boolean, tg: Telegraph): void {
    const { core } = this, s = core.state, p = s.player, d = this.dodge;
    if (s.playerDown || s.finisher || s.art || s.zone === 'town') return;
    // The Leviathan's rings are waves along the floor: a jump clears them.
    if (tg.shape === 'ring' && foe.archetype === 'leviathan' && (p.air ?? 0) > 0.5) return;
    const inside = inTelegraph(tg, p.x, p.z);
    if (d.invuln > 0) {
      if (!d.perfect && (inside || inTelegraph(tg, d.from.x, d.from.z))) {
        d.perfect = true; this.charge(METER.perfectDodge); this.refresh(STAMINA.perfect);
        if (this.perks.slipstream) this.boost = Math.max(this.boost, 1 + this.perks.slipstream);
        if (this.perks.secondWind) p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * this.perks.secondWind));
        core.bus.emit('dodge', { perfect: true }); core.callouts.say('perfect'); this.arts.dodged();
      }
      return;
    }
    if (!inside) return;
    if (core.partner.tryGuard(foe)) return;
    if (this.invuln > 0) return;
    if (this.parryT > 0) { this.parried(foe); return; }

    const amount = Math.max(1, Math.round(dmg * (0.94 + core.rand() * 0.12)));
    p.hp = Math.max(0, p.hp - amount); s.parryStreak = 0;
    core.bus.emit('hit', { attacker: foe.id, target: p.id, amount, x: p.x, y: 1.1, z: p.z, heavy });
    core.bus.emit('playerHit', { amount, hp: p.hp, by: foe.id });
    if (p.hp <= 0) { this.fall(); return; }
    if (this.warpT > 0) {
      this.warpT = 0; core.act(p, 'hurt', PLAYER.hurtDur);
      core.bus.emit('toast', { text: 'The blow breaks your focus. The crystal is still whole.', tone: 'danger' });
    }
    if (p.hp < p.maxHp * 0.35) core.callouts.say('low');
    if (heavy && this.stagger <= 0) {
      this.skill = null; this.recover = 0; this.stagger = PLAYER.staggerDur; core.act(p, 'stagger', PLAYER.staggerDur);
    } else if (!this.skill && this.stagger <= 0 && this.recover <= 0) core.act(p, 'hurt', PLAYER.hurtDur);
  }

  private parried(foe: Entity): void {
    const { core } = this, s = core.state, p = s.player;
    s.parryStreak++;
    this.skill = null; this.recover = 0; this.parryFoe = foe;
    this.parryT = Math.max(this.parryT, PLAYER.parryExtend); this.parryPose = PLAYER.parryHold;
    core.act(p, 'parry', PLAYER.parryHold);
    this.charge(METER.parry); this.refresh(STAMINA.parry);
    core.bus.emit('parry', { x: (p.x + foe.x) / 2, y: 1.2, z: (p.z + foe.z) / 2, streak: s.parryStreak, by: 'player' });
    core.enemies.onParried(foe);
    if (this.arts.clash(foe, s.parryStreak)) { this.parryT = this.parryPose = 0; this.parryFoe = null; }
    if (s.parryStreak % 5 === 0) core.callouts.say('streak');
    if (s.parryStreak >= PLAYER.streakGoal && !core.mods.twinFang) {
      core.mods.twinFang = true; p.dual = p.archetype === 'hero';
      core.bus.emit('unlockTwinFang', {}); core.callouts.say('unlock');
    }
  }
  /** After the last parried hit the guard turns into a cut. */
  private counter(): void {
    const { core } = this, p = core.state.player, foe = this.parryFoe;
    this.parryFoe = null; this.parryT = 0;
    if (foe?.alive) p.yaw = yawTo(p, foe);
    core.act(p, 'skill', 0.3, 'circle');
    const k: LiveSkill = { id: 'circle', hits: 1, dur: 0.3, done: 1, t: 0.01, target: foe, dash: 0, dashDur: 0, dashYaw: p.yaw, boost: this.boost, npcHit: true };
    this.boost = 1;
    this.swing(k, true, 1);
    if (!core.state.playerDown) { this.recover = PLAYER.recoverParry; this.recoverAge = 0; }
  }

  // ---------- defeat ----------
  private fall(): void {
    const { core } = this, s = core.state;
    if (this.assist > 0) this.endAssist();
    this.clear();
    s.playerDown = true; s.lockId = null; this.downT = PLAYER.downTime;
    core.act(s.player, 'downed', PLAYER.downTime);
    core.bus.emit('playerDown', {});
  }
  /** A friend is near and still fighting: back on your feet where you fell. */
  private rise(): void { const { core } = this, s = core.state, p = s.player; this.resetAfterFall(); s.playerDown = false; p.hp = Math.round(p.maxHp * FRIENDS.rise); this.invuln = 1.5; core.act(p, 'idle', 1); core.bus.emit('respawn', {}); core.bus.emit('toast', { text: 'A friend helps you up.', tone: 'gold' }); }
  private clear(): void {
    this.arts.reset();
    this.skill = null; this.recover = this.stagger = this.parryT = this.parryPose = this.invuln = this.warpT = 0;
    this.buffer = null; this.boost = 1; this.dodge.t = 99; this.dodge.invuln = 0; this.parryFoe = null; this.sinceSkill = 99;
  }

  tick(dt: number, axes: MoveAxes, camYaw: number): void {
    const { core } = this, s = core.state, p = s.player;
    if (s.playerDown) {
      if (this.hop.on) this.tickJump(dt, axes, camYaw);
      this.downT -= dt;
      if (this.downT <= 0) { if (core.friends.helper(p)) this.rise(); else core.respawn(); }
      return;
    }
    for (const id in s.cooldowns) { const c = s.cooldowns[id as SkillId]!; c.left = Math.max(0, c.left - dt); }
    if ((this.breath -= dt) <= 0) this.refresh(STAMINA.regen * this.lead.stamina * (1 + (this.perks.stamina ?? 0)) * dt);
    if (s.finisher) { this.tickFinisher(dt); return; }
    this.arts.tick(dt); if (this.arts.run(dt, this.area())) { this.chainAge = 0; return; }
    this.chainAge += dt;
    this.sinceSkill += dt; this.dodge.t += dt; this.dodge.invuln -= dt; this.invuln -= dt;
    if (this.stagger > 0) this.stagger -= dt;
    if (this.recover > 0) {
      this.recover -= dt; this.recoverAge += dt;
      if (this.recover <= 0 && p.action.name === 'recover') core.act(p, 'idle', 1);
    }
    if (this.parryT > 0) this.parryT -= dt;
    if (this.parryPose > 0) {
      this.parryPose -= dt;
      if (this.parryPose <= 0) this.counter();
    } else if (this.flight.on) { this.tickGlide(dt, axes); if (this.flight.on) { this.zone(dt); return; } }
    else if (this.hop.on) this.tickJump(dt, axes, camYaw);
    else if (this.skill) this.tickSkill(dt);
    else if (this.warpT > 0) this.tickWarp(dt);
    else if (this.dodge.t < PLAYER.dodgeDur) this.tickDodge(dt);
    else if (this.stagger <= 0) {
      const a = p.action;
      if (a.name !== 'idle' && a.name !== 'move' && a.name !== 'recover' && a.t >= a.dur) core.act(p, 'idle', 1);
      this.walk(dt, axes, camYaw);
    }
    // Something may have walked into the player.
    core.settle(p, this.area(), true);

    const b = this.buffer;
    if (b) {
      // Whatever was pressed in the air comes out on landing.
      if (!this.hop.on) b.age += dt;
      if (b.age > PLAYER.bufferTime) this.buffer = null;
      else if (b.i.type === 'dodge' ? this.canDodge() : this.free()) {
        this.buffer = null;
        if (b.i.type === 'strike') this.strike(b.i.shape, b.i.angle);
        else if (b.i.type === 'heavy') this.heavy();
        else if (b.i.type === 'dodge') this.startDodge(b.i.dir, axes, camYaw);
        else if (b.i.type === 'jump') this.startJump(axes, camYaw);
        else if (b.i.type === 'command') this.command(b.i.command, b.i);
      }
    }
    this.collect();
    this.zone(dt);
    this.autoLock();
  }

  private zone(dt: number): void {
    const { core } = this, s = core.state, p = s.player, z = zoneAt(p.x, p.z);
    if (z !== s.zone) {
      s.zone = z; this.lockOff = false;
      if (z === 'arena' && core.boss.alive) s.lockId = core.boss.id;
      if (z === 'town') {
        s.lockId = null;
        if (s.potions < PLAYER.potions) { s.potions = PLAYER.potions; core.bus.emit('toast', { text: 'Potions refilled.', tone: 'info' }); }
      }
      core.bus.emit('zone', { zone: z });
    }
    if (z === 'town' && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * PLAYER.townRegen * dt);
  }
  private autoLock(): void {
    const { core } = this, s = core.state, p = s.player, cur = this.locked();
    if (cur) {
      if (cur.kind === 'mob' && (dist(cur, p) > PLAYER.lockBreak || s.zone !== 'field')) s.lockId = null;
      if (cur.kind === 'boss' && s.zone !== 'arena' && !s.bossActive) s.lockId = null;
      return;
    }
    s.lockId = null;
    if (this.lockOff || s.zone === 'town') return;
    const f = s.zone === 'arena' && core.boss.alive ? core.boss : core.nearestFoe(p, PLAYER.lockRange, true);
    if (f) s.lockId = f.id;
  }
  /** Set down somewhere else: no jump goes on there. */
  grounded(): void { this.arts.reset(); this.flight.stop(this.core.state.player); this.hop.stop(this.core.state.player); if (this.core.state.player.action.name === 'jump') this.core.act(this.core.state.player, 'idle', 1); }
  resetAfterFall(): void { this.clear(); this.flight.stop(this.core.state.player); this.hop.stop(this.core.state.player); this.lockOff = false; }
}
