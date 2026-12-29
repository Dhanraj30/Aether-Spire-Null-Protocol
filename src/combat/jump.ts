import { groundAt } from '../core/height';
import type { Entity } from '../core/types';

export const JUMP = { apex: 1.2, time: 0.62, crouch: 0.06, steer: 11, hopAfter: 0.14 };
const G = (8 * JUMP.apex) / JUMP.time ** 2, V0 = (4 * JUMP.apex) / JUMP.time;

/** Height of one jump. It flies through the world, not above the slope: jumping downhill takes longer to land. */
export class Hop {
  private y = 0; private vy = 0; private wait = 0;
  on = false;
  get rising(): boolean { return this.wait > 0; }
  start(): void { this.on = true; this.wait = JUMP.crouch; this.vy = V0; }
  stop(e: Entity): void { this.on = false; e.air = 0; }
  /** 'up' in the step the feet leave the ground, 'land' in the step they are back. */
  tick(e: Entity, dt: number): 'up' | 'land' | null {
    if (!this.on) return null;
    const g = groundAt(e.x, e.z); let up = false;
    if (this.wait > 0) { this.wait -= dt; if (this.wait > 0) return null; dt = -this.wait; this.wait = 0; this.y = g; up = true; }
    this.y += this.vy * dt - (G * dt * dt) / 2; this.vy -= G * dt;
    if (this.vy < 0 && this.y <= g) { this.stop(e); return 'land'; }
    // Running up a steep bank while rising: the ground lifts the jumper along.
    this.y = Math.max(this.y, g); e.air = this.y - g;
    return up ? 'up' : null;
  }
}
