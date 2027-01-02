import { FLOORS } from '../core/data';
import type { Entity, SkillId, Telegraph } from '../core/types';
import type { Core } from './core';
import { clamp, dist, inTelegraph, turnTo, yawTo } from './geometry';
import {
  RARE_XP, FINISH, ADAPT, ATTACKS, BOSS, BOSSES, DAMAGE, KNOCKBACK, MOB_STAGGER, MOBS,
  type AttackDef, type BossPhaseDef, type StrikeDef,
} from './tuning';

interface LiveStrike { d: StrikeDef; tg: Telegraph | null; done: number; swept: number[]; shot: boolean; over: boolean }
interface LiveAttack {
  def: AttackDef; t: number; hold: number; impact: boolean; strikes: LiveStrike[];
  target: Entity; parried: boolean; guarded: boolean; x0: number; z0: number; dmg: number;
}
interface Mind {
  live: LiveAttack | null; gap: number; stun: number; open: number; aggro: boolean; homeX: number; homeZ: number;
  /** As a guest: what the host says about it. */ told: number; target: Entity | null; last: string; push: number; px: number; pz: number;
}

export class Enemies {
  private minds = new Map<number, Mind>();
  private riposteWait = 0;
  private leave = 0;
  private phaseT = 0;

  constructor(private core: Core) {
    for (const f of core.foes) {
      this.minds.set(f.id, {
        live: null, gap: 0.8, stun: 0, open: 0, aggro: false, homeX: f.x, homeZ: f.z, target: null, last: '', told: 0, push: 0, px: 0, pz: 0,
      });
    }
  }
  private mind(e: Entity): Mind { return this.minds.get(e.id)!; }

  engaged(e: Entity): boolean {
    return e.alive && (e.kind === 'boss' ? this.core.state.bossActive : this.mind(e).aggro);
  }
  /** Charging bodies pass through the player instead of shoving them along. */
  passing(e: Entity): boolean {
    const l = this.mind(e).live; if (this.mind(e).told & 32) return true;
    return !!l && l.impact && (l.def.leap === true || l.def.strikes[0].sweep === true);
  }
  winding(e: Entity): boolean { const m = this.mind(e), l = m.live; return (m.told & 64) > 0 || (!!l && !l.impact); }
  hits(t: Telegraph, e: Entity): boolean { return inTelegraph(t, e.x, e.z); }
  /** What a guest has to know about a monster's mind: alive, angry, open, guarding, changing, passing through, winding up. */
  flags(e: Entity): number { const m = this.mind(e); return (e.alive ? 1 : 0) | (m.aggro ? 2 : 0) | (m.open > 0 ? 4 : 0) | (m.live?.guarded ? 8 : 0) | (e.kind === 'boss' && this.phaseT > 0 ? 16 : 0) | (this.passing(e) ? 32 : 0) | (this.winding(e) ? 64 : 0); }
  setFlags(e: Entity, n: number): void { const m = this.mind(e); m.told = n; m.aggro = !!(n & 2); m.open = n & 4 ? 0.3 : 0; if (e.kind === 'boss') this.phaseT = n & 16 ? 0.3 : 0; }
  isOpen(e: Entity): boolean { return this.mind(e).open > 0; }

  damageTaken(foe: Entity, skill?: SkillId): number {
    const m = this.mind(foe);
    if (foe.kind === 'boss') {
      if (!this.core.state.bossActive) return 0;
      if (this.phaseT > 0) return BOSS.phaseArmor;
      if ((m.live?.guarded || m.told & 8) && skill && skill !== 'circle' && skill !== 'heavy') return DAMAGE.guarded;
    }
    return m.open > 0 ? DAMAGE.open : 1;
  }

  onDamaged(foe: Entity, heavy: boolean, skill?: SkillId, by: Entity = this.core.state.player): void {
    const { core } = this, m = this.mind(foe), s = core.state;
    if (foe.hp <= 0) { this.kill(foe); return; }
    if (foe.kind === 'mob') {
      m.aggro = true;
      if (heavy && skill) {
        this.cancel(foe); core.act(foe, 'hurt', 0.35); m.stun = Math.max(m.stun, 0.35); m.gap = Math.max(m.gap, 0.4);
        const a = yawTo(by, foe);
        m.push = KNOCKBACK.dur; m.px = Math.sin(a); m.pz = Math.cos(a);
      }
      return;
    }
    const phases = BOSSES[foe.archetype]!.phases, next = phases[foe.phase];
    if (next && foe.hp / foe.maxHp <= next.at) {
      foe.phase++;
      this.cancel(foe);
      this.phaseT = BOSS.phaseDur; m.open = 0; m.stun = 0; m.gap = 0.5;
      core.act(foe, 'phase', BOSS.phaseDur);
      core.bus.emit('bossPhase', { id: foe.id, phase: foe.phase });
      core.callouts.say('phase');
      s.switchWindow = false;
    }
  }

  /** Beaten but not gone. If nobody finishes it, it gets up again. */
  kneel(foe: Entity): void {
    const { core } = this, m = this.mind(foe);
    this.cancel(foe); this.phaseT = 0;
    m.stun = m.open = FINISH.stun; core.state.finish = true; core.state.telegraphs.length = 0; core.state.projectiles.length = 0;
    core.act(foe, 'stagger', FINISH.stun);
    core.bus.emit('finishReady', { id: foe.id });
  }
  /** A friend has dealt the finishing blow. */
  end(foe: Entity): void { if (foe.alive) { foe.hp = 0; this.kill(foe); } }
  private kill(foe: Entity): void {
    const { core } = this, s = core.state;
    this.cancel(foe);
    foe.alive = false; foe.speed = 0;
    core.act(foe, 'death', 1.2);
    core.bus.emit('death', { id: foe.id, archetype: foe.archetype, kind: foe.kind, x: foe.x, z: foe.z, worth: foe.kind === 'mob' && (foe.size || foe.archetype === FLOORS[core.state.floor].rare) ? RARE_XP : 1 });
    if (s.lockId === foe.id) s.lockId = null;
    if (foe.kind !== 'boss') return;
    s.bossActive = false; s.floorCleared = true;
    s.telegraphs.length = 0; s.projectiles.length = 0;
    core.adapt.reset();
    if (s.sealed) { s.sealed = false; core.bus.emit('sealed', { on: false }); }
    core.bus.emit('floorCleared', { floor: s.floor });
    core.callouts.say('won');
  }

  /** The player blocked one hit of this enemy's current attack. */
  onParried(foe: Entity): void {
    const m = this.mind(foe); if (this.core.friends.guest) { this.core.friends.parry(foe); return; }
    if (foe.kind === 'mob') {
      this.cancel(foe); m.stun = MOB_STAGGER; m.open = MOB_STAGGER; m.gap = 0.4;
      this.core.act(foe, 'stagger', MOB_STAGGER);
    } else if (m.live) m.live.parried = true;
  }
  /** Lyra's guard stops the whole attack and opens the enemy at once. */
  interrupt(foe: Entity): void {
    const m = this.mind(foe); if (this.core.friends.guest) { this.core.friends.stop(foe); return; }
    this.cancel(foe);
    m.stun = BOSS.openSwitch; m.open = BOSS.openSwitch; m.gap = 0.3;
    this.core.act(foe, 'stagger', BOSS.openSwitch);
  }

  /** Player committed to a skill: the Sentinel answers one it has memorised. */
  onPlayerSkill(id: SkillId): void {
    const { core } = this, b = core.boss, m = this.mind(b);
    if (core.friends.guest) return;
    if (id === 'circle' || id === 'burst' || !core.adapt.knows(id)) return;
    if (this.riposteWait > 0 || m.live || m.stun > 0 || this.phaseT > 0 || dist(b, core.state.player) > 9) return;
    this.riposteWait = ADAPT.riposteCooldown;
    this.begin(b, ATTACKS.riposte, core.state.player);
    m.live!.guarded = true;
  }

  /** Held in place for a move that is played out as a scene. A guardian fights on. */
  pin(e: Entity, t: number): void { if (e.kind !== 'mob' || this.core.friends.guest) return; this.cancel(e); const m = this.mind(e); m.aggro = true; m.stun = Math.max(m.stun, t); m.gap = Math.max(m.gap, 0.5); this.core.act(e, 'stagger', t); }
  /** Stops a guardian's attack without hurting it. */
  hold(e: Entity, gap = 0.3): void { this.cancel(e); const m = this.mind(e); m.stun = 0; m.gap = Math.max(m.gap, gap); }
  private cancel(e: Entity): void {
    const m = this.mind(e);
    if (!m.live) return;
    for (const s of m.live.strikes) if (s.tg) this.core.dropTelegraph(s.tg);
    m.live = null;
    if (e.kind === 'boss') this.core.state.projectiles.length = 0;
  }

  begin(e: Entity, def: AttackDef, target: Entity): void {
    const { core } = this, m = this.mind(e);
    const strikes = def.strikes.map((d): LiveStrike => ({ d, tg: null, done: 0, swept: [], shot: false, over: false }));
    let hold = 0;
    if (e.kind === 'boss') {
      const side = core.adapt.side();
      if (side && (def.id === 'pierce' || def.id === 'greatcut')) {
        const p = ATTACKS.pierce.strikes[0];
        strikes.push({ d: { ...p, delay: 0.2, sweep: false, track: 0, side, dmg: 20 }, tg: null, done: 0, swept: [], shot: false, over: false });
      }
      if (core.adapt.knows('circle') && def.id !== 'riposte' && core.rand() < 0.75) hold = ADAPT.holdExtra;
    }
    if (e.kind === 'boss') hold += core.level.hold;
    const dmg = (e.kind === 'boss' ? this.phase(e).dmg : 1) * core.level.hurt;
    m.live = { def, t: 0, hold, impact: false, strikes, target, parried: false, guarded: false, x0: e.x, z0: e.z, dmg };
    m.last = def.key;
    e.yaw = turnTo(e.yaw, yawTo(e, target), 1.2);
    core.act(e, 'windup', def.windup + hold, def.id);
    core.bus.emit('windup', { id: e.id, attack: def.id, dur: def.windup + hold });
    if (e.kind === 'boss' || core.rand() < 0.3) core.callouts.say(def.id);
    this.run(e, m, 0);
  }

  private place(e: Entity, d: StrikeDef, target: Entity, tg: Telegraph): void {
    if (d.at === 'self') {
      tg.x = e.x; tg.z = e.z;
      if (d.side) {
        const y = yawTo(target, e), side = d.side * 2.8;
        tg.yaw = Math.atan2(target.x + Math.cos(y) * side - e.x, target.z - Math.sin(y) * side - e.z);
      } else tg.yaw = e.yaw;
      return;
    }
    tg.x = target.x; tg.z = target.z; tg.yaw = 0;
    if (d.at === 'near') {
      const a = this.core.rand() * Math.PI * 2;
      tg.x += Math.sin(a) * 1.8; tg.z += Math.cos(a) * 1.8;
    }
  }

  private run(e: Entity, m: Mind, dt: number): void {
    const { core } = this, L = m.live!, { def } = L;
    L.t += dt;
    const main = L.strikes[0];
    if (!L.impact && L.t < (main.d.track ?? 0) && main.d.at === 'self') {
      e.yaw = turnTo(e.yaw, yawTo(e, L.target), 5 * dt);
    } else if (!L.impact && main.d.at === 'target' && main.tg) {
      e.yaw = turnTo(e.yaw, yawTo(e, main.tg), 5 * dt);
    }
    const land = def.windup + L.hold;
    if (!L.impact && L.t >= land) { L.impact = true; core.act(e, 'attack', def.dur, def.id); }
    if (def.leap && main.tg && L.t > land - 0.3 && L.t < land + 0.1) {
      const d = dist(e, main.tg), stop = e.radius * 0.6;
      if (d > stop) {
        const step = Math.min(d - stop, (d / Math.max(0.03, land + 0.02 - L.t)) * dt);
        core.move(e, ((main.tg.x - e.x) / d) * step, ((main.tg.z - e.z) / d) * step, this.area(e));
      }
    }

    let all = true;
    for (const s of L.strikes) {
      if (s.over) continue;
      const { d } = s, hits = d.hits ?? 1, gap = d.gap ?? 0, lead = d.lead + L.hold, age = L.t - d.delay;
      if (age < 0) { all = false; continue; }
      if (!s.tg) {
        s.tg = core.telegraph({
          shape: d.shape, x: e.x, z: e.z, yaw: e.yaw, radius: d.radius ?? 0, inner: d.inner ?? 0,
          angle: d.angle ?? 0, width: d.width ?? 0, length: d.length ?? 0, dur: lead,
        });
        this.place(e, d, L.target, s.tg);
      } else if (age < (d.track ?? 0)) this.place(e, d, L.target, s.tg);
      s.tg.t = Math.min(lead, age);
      if (d.projectile && !s.shot) this.fire(e, s, lead - age);

      if (d.sweep) {
        if (age >= lead) this.sweep(e, L, s, age - lead);
      } else {
        while (m.live === L && s.done < hits && age >= lead + s.done * gap) {
          s.done++;
          this.land(e, L, s);
        }
        if (m.live !== L) return;
        if (s.done >= hits) this.over(s);
      }
      if (m.live !== L) return;
      if (!s.over) all = false;
    }
    if (all && L.t >= land + def.dur) {
      m.live = null;
      if (L.parried) {
        m.stun = BOSS.open; m.open = BOSS.open; core.act(e, 'stagger', BOSS.open);
      } else {
        m.stun = def.recover; core.act(e, 'recover', def.recover);
      }
      const g = e.kind === 'boss' ? this.phase(e).gap : MOBS[e.archetype]!.gap;
      m.gap = (g[0] + core.rand() * (g[1] - g[0])) * core.level.gap;
    }
  }
  private over(s: LiveStrike): void { s.over = true; this.core.dropTelegraph(s.tg!); }

  private fire(e: Entity, s: LiveStrike, left: number): void {
    const { core } = this, tg = s.tg!;
    if (s.d.projectile === 'spit') {
      if (left > 0.7) return;
      s.shot = true;
      core.shoot('spit', e.x, e.z, tg.x, tg.z, Math.max(0.05, left), 3.2, 0.35);
    } else if (left <= 0.4) {
      s.shot = true;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a);
        core.shoot('nova', tg.x + x * tg.inner, tg.z + z * tg.inner, tg.x + x * tg.radius, tg.z + z * tg.radius, Math.max(0.05, left), 0, 0.3);
      }
    }
  }

  private land(e: Entity, L: LiveAttack, s: LiveStrike): void {
    const { partner } = this.core.state, tg = s.tg!, dmg = s.d.dmg * L.dmg, heavy = !!s.d.heavy;
    this.core.friends.land(e, dmg, heavy, tg); this.core.player.incoming(e, dmg, heavy, tg);
    if (this.mind(e).live !== L) return;
    if (partner.alive && inTelegraph(tg, partner.x, partner.z)) this.core.partner.incoming(e, dmg);
    for (const a of this.core.party.alive) if (inTelegraph(tg, a.x, a.z)) this.core.party.incoming(e, dmg, a);
  }

  private sweep(e: Entity, L: LiveAttack, s: LiveStrike, since: number): void {
    const { core } = this, tg = s.tg!, run = L.def.dur * 0.55, k = clamp(since / run, 0, 1);
    const sn = Math.sin(tg.yaw), cs = Math.cos(tg.yaw), front = tg.length * k;
    const at = (e.x - tg.x) * sn + (e.z - tg.z) * cs, want = Math.min(front, tg.length - e.radius) - at;
    if (want > 0) core.move(e, sn * want, cs * want, this.area(e));
    const { player, partner } = core.state;
    for (const p of [player, partner, ...core.party.alive]) {
      if (s.swept.includes(p.id)) continue;
      const along = (p.x - tg.x) * sn + (p.z - tg.z) * cs;
      if (along > front) continue;
      s.swept.push(p.id);
      if (p === player) core.player.incoming(e, s.d.dmg * L.dmg, !!s.d.heavy, tg);
      else if (p.alive && inTelegraph(tg, p.x, p.z)) { if (p === partner) core.partner.incoming(e, s.d.dmg * L.dmg); else core.party.incoming(e, s.d.dmg * L.dmg, p); }
      if (this.mind(e).live !== L) return;
    }
    core.friends.swept(e, s.d.dmg * L.dmg, !!s.d.heavy, tg, s.swept, (p) => (p.x - tg.x) * sn + (p.z - tg.z) * cs <= front);
    if (k >= 1) this.over(s);
  }

  private area(e: Entity): 'arena' | 'mobs' { return e.kind === 'boss' ? 'arena' : 'mobs'; }
  private phase(e: Entity): BossPhaseDef { return BOSSES[e.archetype]!.phases[e.phase - 1]; }

  tick(dt: number): void {
    if (this.core.friends.guest) { this.core.friends.tickFoes(dt); return; }
    this.riposteWait -= dt;
    let attacking = 0;
    for (const f of this.core.foes) if (f.kind === 'mob' && this.mind(f).live) attacking++;
    for (const f of this.core.foes) {
      if (!f.alive) continue;
      const m = this.mind(f);
      m.open = Math.max(0, m.open - dt);
      if (f.kind === 'boss') this.tickBoss(f, m, dt);
      else if (this.tickMob(f, m, dt, attacking < this.core.level.attackers + (this.core.party.list.length > 1 ? 1 : 0) + this.core.friends.groups.size)) attacking++;
    }
  }

  private tickMob(e: Entity, m: Mind, dt: number, mayAttack: boolean): boolean {
    const { core } = this, s = core.state, p = s.player, def = MOBS[e.archetype]!;
    if (m.push > 0) {
      const step = (KNOCKBACK.dist / KNOCKBACK.dur) * Math.min(dt, m.push);
      m.push -= dt;
      core.move(e, m.px * step, m.pz * step, 'mobs');
    }
    const reachable = !s.playerDown && s.zone === 'field';
    // Someone else may be holding the road: then the nearer of the two is the one to fight.
    const held = core.partner.fighting && s.partner.alive ? s.partner : null, pal = core.friends.prey(e), lure = pal && (!held || dist(e, pal) < dist(e, held)) ? pal : held, dl = lure ? dist(e, lure) : Infinity, dp = reachable ? dist(e, p) : Infinity;
    const d = Math.min(dp, dl), fromHome = Math.hypot(e.x - m.homeX, e.z - m.homeZ);
    if (m.aggro && (d === Infinity || d > def.leash)) { m.aggro = false; this.cancel(e); m.stun = 0; }
    else if (!m.aggro && d < def.aggro) { m.aggro = true; m.gap = 0.5 + core.rand() * 0.6; }
    if (m.live) { this.run(e, m, dt); return false; }
    if (m.stun > 0) { m.stun -= dt; return false; }
    if (!m.aggro) {
      if (fromHome > 0.4) this.walk(e, m.homeX, m.homeZ, def.speed, dt, 5);
      else { core.loop(e, 'idle'); if (e.hp < e.maxHp) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.3 * dt); }
      return false;
    }
    const target = s.partner.alive && core.partner.hasAggro ? s.partner : core.party.taunter ?? (lure && dl < dp ? lure : p), td = dist(e, target);
    m.gap -= dt;
    // With routes available, walk round an obstacle first instead of leaping into it.
    if (m.gap <= 0 && mayAttack && !(core.nav && core.blocked(e, target.x, target.z))) {
      const pick = this.choose(def.attacks, null, m, td - target.radius);
      if (pick) { this.begin(e, pick, target); return true; }
    }
    if (td > def.range + e.radius) this.walk(e, target.x, target.z, def.speed, dt, 7);
    else { e.yaw = turnTo(e.yaw, yawTo(e, target), 6 * dt); core.loop(e, 'idle'); }
    for (const o of core.foes) {
      if (o === e || !o.alive || o.kind !== 'mob') continue;
      const dx = e.x - o.x, dz = e.z - o.z, dd = Math.hypot(dx, dz), min = e.radius + o.radius + 0.5;
      if (dd < min && dd > 1e-4) core.move(e, (dx / dd) * (min - dd) * 0.3, (dz / dd) * (min - dd) * 0.3, 'mobs');
    }
    return false;
  }

  private tickBoss(e: Entity, m: Mind, dt: number): void {
    const { core } = this, s = core.state, pals = core.friends.inArena(), me = !s.playerDown && s.zone === 'arena', p = me || !pals.length ? s.player : pals[0], def = BOSSES[e.archetype]!;
    if (!s.bossActive) {
      core.loop(e, 'idle');
      if ((me || pals.length) && p.z >= -18 + BOSS.activateDepth) this.wake(e, m, p);
      return;
    }
    if (!s.sealed) {
      this.leave = p.z < BOSS.leaveZ && !pals.some((q) => q.z >= BOSS.leaveZ) ? this.leave + dt : 0;
      if (this.leave > BOSS.leaveGrace) {
        this.resetBoss(true);
        core.bus.emit('toast', { text: `${e.name} returns to its post, wounds closed.`, tone: 'danger' });
        return;
      }
    }
    if (this.phaseT > 0) { this.phaseT -= dt; return; }
    if (s.art?.kind === 'clash') return;
    if (m.live) { this.run(e, m, dt); return; }
    if (core.state.finisher || core.friends.busy) return;
    if (m.stun > 0) { m.stun -= dt; if (m.stun <= 0) core.state.finish = false; return; }
    const ph = this.phase(e), call = core.party.taunter, aggro = core.partner.hasAggro || !!call;
    if (aggro) m.target = core.partner.hasAggro ? s.partner : call;
    else if (!m.target || (m.target !== p && (!m.target.alive || (m.target.kind === 'ally' && !pals.includes(m.target))))) m.target = p;
    const target = m.target ?? p, d = dist(e, target) - target.radius;
    m.gap -= dt;
    if (m.gap <= 0) {
      const pick = this.choose(Object.keys(ph.weights), ph.weights, m, d);
      if (pick) {
        this.begin(e, pick, target);
        m.target = !aggro && s.partner.alive && core.rand() < BOSS.partnerTargetChance ? s.partner : pals.length ? [p, ...pals][Math.floor(core.rand() * (pals.length + 1))] : p;
        return;
      }
    }
    if (d > def.range + e.radius) this.walk(e, target.x, target.z, ph.speed, dt, def.turn);
    else { e.yaw = turnTo(e.yaw, yawTo(e, target), def.turn * dt); core.loop(e, 'idle'); }
  }

  private choose(keys: string[], weights: Record<string, number> | null, m: Mind, d: number): AttackDef | null {
    let sum = 0;
    const w = (k: string): number => {
      const a = ATTACKS[k];
      return d < a.min || d > a.max ? 0 : (weights ? weights[k] : a.weight) * (k === m.last ? 0.35 : 1);
    };
    for (const k of keys) sum += w(k);
    if (sum <= 0) return null;
    let r = this.core.rand() * sum;
    for (const k of keys) { r -= w(k); if (r < 0) return ATTACKS[k]; }
    return null;
  }

  private walk(e: Entity, x: number, z: number, speed: number, dt: number, turn: number): void {
    const { core } = this;
    if (core.nav && (e.kind !== 'boss' || core.blocked(e, x, z))) ({ x, z } = core.steer(e, x, z, this.area(e)));
    const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz) || 1, step = Math.min(d, speed * dt);
    e.yaw = turnTo(e.yaw, Math.atan2(dx, dz), turn * dt);
    core.move(e, (dx / d) * step, (dz / d) * step, this.area(e));
    core.loop(e, 'move');
  }

  private wake(e: Entity, m: Mind, by: Entity): void {
    const { core } = this, s = core.state;
    s.bossActive = true; m.gap = 1.4; m.target = by; this.leave = 0;
    if (!core.player.lockOff && s.zone === 'arena') s.lockId = e.id;
    core.bus.emit('bossStart', { id: e.id, name: e.name });
    if (s.floor === 75) { s.sealed = true; core.friends.pullIn(); core.bus.emit('sealed', { on: true }); core.callouts.say('sealed'); }
    else core.callouts.say('start');
  }

  /** While a friend still fights it, it does not go back to its post; `all`: everybody has left. */
  resetBoss(all = false): void {
    const { core } = this, s = core.state, b = core.boss, m = this.mind(b);
    if (!b.alive || core.friends.guest || (!all && core.friends.inArena().length)) return;
    this.cancel(b);
    s.finish = false; s.bossActive = false; b.hp = b.maxHp; b.phase = 1; b.x = m.homeX; b.z = m.homeZ; b.yaw = Math.PI;
    m.stun = m.open = this.phaseT = this.leave = 0; m.target = null;
    core.act(b, 'idle', 1); core.adapt.reset();
    if (s.lockId === b.id) s.lockId = null;
    if (s.sealed) { s.sealed = false; core.bus.emit('sealed', { on: false }); }
  }
  /** Fallen monsters around a place stand up again: somebody was sent to clear it. */
  revive(x: number, z: number, r: number, guardian = false): void {
    if (this.core.friends.guest) { this.core.friends.wake(x, z, r, guardian); return; }
    const s = this.core.state, b = this.core.boss; if (guardian && !b.alive) { b.alive = true; b.hp = b.maxHp; s.floorCleared = false; this.resetBoss(); }
    for (const f of this.core.foes) if (f.kind === 'mob' && !f.alive) {
      const m = this.mind(f); if (Math.hypot(m.homeX - x, m.homeZ - z) > r) continue;
      this.cancel(f); f.alive = true; f.hp = f.maxHp; f.x = m.homeX; f.z = m.homeZ; m.aggro = false; m.stun = 0; this.core.act(f, 'idle', 1);
    }
  }
  resetAll(): void {
    if (this.core.friends.guest || this.core.friends.players.length) { if (!this.core.friends.guest) this.resetBoss(); return; }
    this.resetBoss();
    for (const f of this.core.foes) if (f.kind === 'mob' && f.alive) { this.cancel(f); const m = this.mind(f); m.aggro = false; m.stun = 0; }
  }
}
