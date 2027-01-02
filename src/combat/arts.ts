import type { Art, Entity } from '../core/types';
import type { Core } from './core';
import { dist, yawTo } from './geometry';

/**
 * Three moves played out as one short scene each. Times are shares of `dur`; the poses in actors/people-arts.ts use the same.
 * vanish: a strike right after a perfect dodge. Gone, through the foe, and the cuts open a moment later.
 * sky: the third blow of Gatebreaker throws the foe up, the fight goes on in the air and ends on the ground.
 * clash: every third guard in a row against a guardian locks the blades; whoever pushes harder wins.
 */
export const ART = {
  vanish: { window: 1.2, reach: 9, dur: 1.05, go: 0.14, back: 0.24, hits: [0.62, 0.69, 0.76], dmg: [3, 3, 7], wait: 6 },
  sky: { reach: 3.4, dur: 1.5, up: 0.1, top: 0.3, drop: 0.72, down: 0.84, hits: [0.1, 0.34, 0.46, 0.58, 0.84], dmg: [2, 2, 2, 2, 9], high: 2.5, wait: 7 },
  clash: { streak: 3, dur: 3, push: 0.1, back: 0.27, dmg: 10, cost: 0.08, wait: 22 },
} as const;
const ease = (t: number) => { const q = Math.max(0, Math.min(1, t)); return q * q * (3 - 2 * q); };
/** Height over the ground during the sky chain: quickly up, hanging, hard down. */
export const skyHigh = (k: number): number => { const A = ART.sky; return k <= A.up || k >= A.down ? 0 : k < A.drop ? A.high * (1 - (1 - Math.min(1, (k - A.up) / (A.top - A.up))) ** 2) : A.high * (1 - ((k - A.drop) / (A.down - A.drop)) ** 2); };

export class Arts {
  private foe: Entity | null = null; private done = 0; private boost = 1; private from = { x: 0, z: 0 }; private to = { x: 0, z: 0 };
  private ready = 0; private rest = { vanish: 0, sky: 0, clash: 0 }; private attack: string | undefined;
  constructor(private core: Core, private o: { open(): void; charge(v: number): void }) {}
  private get now(): Art | null { return this.core.state.art ?? null; }

  tick(dt: number): void { this.ready -= dt; for (const k of ['vanish', 'sky', 'clash'] as const) this.rest[k] -= dt; }
  /** A perfect dodge: the next strike may be the vanishing one. */
  dodged(): void { if (this.rest.vanish <= 0) this.ready = ART.vanish.window; }
  get primed(): boolean { return this.ready > 0; }

  private begin(kind: Art['kind'], foe: Entity, dur: number): void {
    const { core } = this, s = core.state, p = s.player;
    this.foe = foe; this.done = 0; this.rest[kind] = ART[kind].wait; this.from = { x: p.x, z: p.z }; p.yaw = yawTo(p, foe);
    s.art = { kind, t: 0, dur, foe: foe.id, push: 0.5 }; core.act(p, 'skill', dur, kind); core.bus.emit('art', { kind, step: 'start', id: foe.id, x: p.x, z: p.z });
  }
  vanish(foe: Entity | null, boost: number): boolean {
    const { core } = this, p = core.state.player; if (this.ready <= 0 || !foe?.alive || dist(p, foe) - foe.radius > ART.vanish.reach) return false;
    // Straight through and out on the other side; not through a wall, though.
    const a = yawTo(p, foe), r = foe.radius + p.radius + 1.5, x = foe.x + Math.sin(a) * r, z = foe.z + Math.cos(a) * r; if (core.blocked(p, x, z)) return false;
    this.ready = 0; this.boost = boost; this.begin('vanish', foe, ART.vanish.dur); this.to = { x, z }; core.enemies.pin(foe, ART.vanish.dur); return true;
  }
  sky(foe: Entity | null, boost: number): boolean {
    if (this.rest.sky > 0 || !foe?.alive || dist(this.core.state.player, foe) - foe.radius > ART.sky.reach) return false;
    this.boost = boost; this.begin('sky', foe, ART.sky.dur); this.core.enemies.pin(foe, ART.sky.dur); return true;
  }
  clash(foe: Entity, streak: number): boolean {
    const { core } = this, s = core.state; if (foe.kind !== 'boss' || core.friends.on || s.alone || this.rest.clash > 0 || streak % ART.clash.streak || s.finish || !s.bossActive) return false;
    this.attack = foe.action.variant; this.begin('clash', foe, ART.clash.dur); core.enemies.hold(foe); core.act(foe, 'windup', ART.clash.dur * 1.6, this.attack); foe.yaw = yawTo(foe, s.player); return true;
  }
  /** One more push while the blades are locked. */
  push(): void { const a = this.now; if (a?.kind === 'clash' && a.t > 0.25) { a.push = Math.min(1, a.push + ART.clash.push); this.core.bus.emit('art', { kind: 'clash', step: 'push', id: a.foe, x: this.core.state.player.x, z: this.core.state.player.z }); } }

  /** Moves the scene on; true while it lasts. */
  run(dt: number, area: 'all' | 'arena'): boolean {
    const a = this.now; if (!a) return false; const { core } = this, p = core.state.player, f = this.foe!, before = a.t / a.dur; a.t += dt; const k = a.t / a.dur;
    if (a.kind === 'clash') return this.press(a, f, dt);
    const A = ART[a.kind];
    if (a.kind === 'vanish') {
      const q = ease((k - ART.vanish.go) / (ART.vanish.back - ART.vanish.go));
      if (before < ART.vanish.back) { p.x = this.from.x + (this.to.x - this.from.x) * q; p.z = this.from.z + (this.to.z - this.from.z) * q; }
      if (before < ART.vanish.back && k >= ART.vanish.back) { core.settle(p, area, true); core.bus.emit('art', { kind: 'vanish', step: 'pass', id: f.id, x: this.from.x, z: this.from.z }); }
    } else {
      p.air = skyHigh(k); if (f.kind === 'mob') f.air = f.alive ? skyHigh(k) * 0.9 : 0;
      const d = dist(p, f) - f.radius - p.radius - 0.5; if (f.alive && k < 0.7 && d > 0) { const m = Math.min(d, 9 * dt), y = yawTo(p, f); p.x += Math.sin(y) * m; p.z += Math.cos(y) * m; }
      if (before < ART.sky.down && k >= ART.sky.down) core.bus.emit('art', { kind: 'sky', step: 'slam', id: f.id, x: p.x, z: p.z });
    }
    while (this.done < A.hits.length && k >= A.hits[this.done]) { const i = this.done++, last = this.done === A.hits.length; if (f.alive && (f.kind !== 'boss' || core.state.bossActive)) core.damageFoe(f, p, A.dmg[i] * core.mods.damage.heavy * this.boost, last, last ? 'heavy' : 'basic'); this.o.charge(0.015); }
    if (k < 1) return true;
    this.stop(); if (a.kind === 'vanish' && f.alive) p.yaw = yawTo(p, f); core.settle(p, area, true); core.act(p, 'idle', 1); return false;
  }
  private press(a: Art, f: Entity, dt: number): boolean {
    const { core } = this, s = core.state, p = s.player; a.push -= ART.clash.back * dt * core.level.hurt;
    // Something else happened to the guardian: a friend's blow brought it to its next phase.
    if (!f.alive || s.finish || f.action.name !== 'windup') { this.end(a, f, 'free'); return false; }
    if (a.t < a.dur && a.push > 0 && a.push < 0.97) return true;
    const won = a.push >= 0.5; this.end(a, f, won ? 'win' : 'lose');
    if (won) { core.enemies.interrupt(f); this.o.charge(0.2); core.damageFoe(f, p, ART.clash.dmg * core.mods.damage.heavy, true, 'circle'); }
    else { core.enemies.hold(f, 0.5); core.act(f, 'idle', 1); const y = yawTo(f, p), loss = Math.min(p.hp - 1, Math.round(p.maxHp * ART.clash.cost)); p.hp -= loss; s.parryStreak = 0; core.move(p, Math.sin(y) * 1.8, Math.cos(y) * 1.8, 'arena', true); core.act(p, 'stagger', 0.45); this.o.open(); if (loss > 0) core.bus.emit('playerHit', { amount: loss, hp: p.hp, by: f.id }); }
    return false;
  }
  private end(a: Art, f: Entity, step: 'win' | 'lose' | 'free'): void { const { core } = this, p = core.state.player; this.stop(); core.act(p, 'idle', 1); core.bus.emit('art', { kind: a.kind, step, id: f.id, x: (p.x + f.x) / 2, z: (p.z + f.z) / 2 }); }
  /** Ends whatever is going on, and everybody is back on the ground. */
  stop(): void { const s = this.core.state; if (!s.art) return; if (s.art.kind === 'sky') { s.player.air = 0; if (this.foe?.kind === 'mob') this.foe.air = 0; } s.art = null; this.foe = null; }
  reset(): void { this.stop(); this.ready = 0; }
}
