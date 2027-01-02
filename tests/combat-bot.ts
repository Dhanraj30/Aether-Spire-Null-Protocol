import { Bus } from '../src/core/bus';
import type { FloorId, Intent, Modifiers, MoveAxes, ShapeId } from '../src/core/types';
import { Sim } from '../src/combat/sim';
import { inTelegraph } from '../src/combat/geometry';
import type { Nav } from '../src/combat/nav';

export const DT = 1 / 60;
export const still = (): MoveAxes => ({ x: 0, y: 0, look: 0, sprint: false });
export const strike = (shape: ShapeId): Intent => ({ type: 'strike', shape, angle: 0, confidence: 1 });
export const cmd = (command: 'switch' | 'heal' | 'burst'): Intent => ({ type: 'command', command, source: 'key' });

/**
 * A decent human stand-in: sees a red area, usually reacts in time, and fluffs `miss` of its defences.
 * It has no access to anything the screen does not show.
 */
export class Bot {
  private handled = new Set<number>();
  private n = 0;
  private r: () => number;
  private walkSide = 1;
  constructor(readonly sim: Sim, seed: number, private miss = 0.22, private spam: ShapeId | null = null) {
    let a = seed * 7919 + 13;
    this.r = () => ((a = (a * 1103515245 + 12345) % 2147483648) / 2147483648);
  }
  private next = 0;
  tick(): void {
    const s = this.sim.state, p = s.player, axes = still(), out: Intent[] = [];
    const foe = s.entities.find((e) => e.id === s.lockId) ?? null;
    this.next -= DT;
    // Blades locked: anybody hammers the key, about four times a second.
    if (s.art?.kind === 'clash') { if (this.next <= 0) { out.push(strike('basic')); this.next = 0.2 + this.r() * 0.1; } this.sim.step(DT, axes, out, 0); return; }
    let danger = Infinity;
    for (const t of s.telegraphs) {
      const left = t.dur - t.t;
      if (!inTelegraph(t, p.x, p.z)) continue;
      danger = Math.min(danger, left);
      if (left > 0.24 || this.handled.has(t.id)) continue;
      this.handled.add(t.id);
      if (this.r() < this.miss) continue;
      out.push(this.r() < 0.4 ? strike('circle') : { type: 'dodge', dir: this.r() < 0.5 ? -1 : 1 });
      this.next = 0.25;
    }
    if (!out.length && s.potions > 0 && p.hp < p.maxHp * 0.4) out.push(cmd('heal'));
    if (s.switchWindow && s.switchCooldown <= 0 && danger < 0.8 && this.r() < 0.03) out.push(cmd('switch'));
    if (foe && s.zone !== 'town') {
      const d = Math.hypot(foe.x - p.x, foe.z - p.z) - foe.radius;
      if (danger < 0.9) { axes.x = this.walkSide; }
      else {
        if (d > 2.6) axes.y = 1; else axes.x = 0.4 * this.walkSide;
        if (this.next <= 0 && p.action.name !== 'skill' && p.action.name !== 'recover') {
          if (s.burst >= 1) out.push(cmd('burst'));
          else {
            const rot: ShapeId[] = p.dual ? ['cross', 'slash', 'zed', 'basic'] : ['zed', 'slash', 'basic', 'slash', 'zed'];
            out.push(strike(this.spam ?? rot[this.n++ % rot.length]));
          }
          this.next = 0.35 + this.r() * 0.5;
          if (this.r() < 0.2) this.walkSide = -this.walkSide;
        }
      }
    } else {
      // Head for the arena up the middle, steering round Pell and the pair of guards.
      axes.y = 1; axes.x = Math.max(-1, Math.min(1, -p.x));
    }
    this.sim.step(DT, axes, out, 0);
  }
}

export interface Result { win: boolean; time: number; taken: number; streak: number }
/** Puts the player at the arena entrance and plays until someone falls. */
export function bossFight(floor: FloorId, mods: Modifiers, seed: number, make: (s: Sim) => { tick(): void }, limit = 600, nav: Nav | null = null): Result {
  const bus = new Bus(), sim = new Sim(bus, floor, mods, { seed });
  sim.setNav(nav);
  let win = false, down = false, taken = 0, streak = 0, start = -1, t = 0;
  bus.on('floorCleared', () => { win = true; });
  bus.on('playerDown', () => { down = true; });
  bus.on('playerHit', (e) => { taken += e.amount; });
  bus.on('parry', (e) => { streak = Math.max(streak, e.streak); });
  bus.on('bossStart', () => { start = t; });
  sim.state.player.x = 0; sim.state.player.z = -12; sim.state.partner.x = 1; sim.state.partner.z = -14;
  const bot = make(sim);
  while (!win && !down && t < limit) { bot.tick(); t += DT; }
  return { win, time: t - Math.max(0, start), taken, streak };
}
