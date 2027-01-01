import { groundAt } from '../core/height';
import { isleAt, SKIES, windAt, type Wind } from '../core/sky';
import type { Entity, FloorId, MoveAxes, V2 } from '../core/types';
import type { Core } from './core';
import { clamp, clampToArea, isWalkable, pushOut, wrap } from './geometry';

/** Metres and seconds. `least` is the height over open ground below which the edge of the land still holds you. */
export const GLIDE = { speed: 9, dive: 13, slow: 6, sink: 1.1, diveSink: 3, slowSink: 0.85, lift: 2.8, rise: 5.2, turn: 1.5, fall: 15, least: 0.5, lost: -9, fade: 0.55, solid: 3 };

/** The void lies north of the land: past the edge there is a way down within a few steps. */
export function openSky(floor: FloorId, x: number, z: number): boolean {
  const s = SKIES[floor]; if (!s || x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1) return false;
  return !!isleAt(floor, x, z) || [0, 9, 14, 19].some((d) => groundAt(x, z + d) < -8);
}
/** Seconds of a barrel roll, and of the somersault into the wing. */
export const ROLL = 0.75, FLIP = 0.55;
const near: V2 = { x: 0, z: 0 };

/** Flying with the glider, or falling with it folded. It keeps its own height, because the ground below drops away. */
export class Flight {
  on = false; open = false;
  private y = 0; private vy = 0; private v = 0; private turn = 0; private lost = 0; private rode: Wind | null = null;
  readonly home = { x: 0, z: 0, yaw: 0 };
  constructor(private core: Core) {}
  get height(): number { return this.y; }
  get falling(): number { return -this.vy; }
  private spin = 0; private side = 0;
  /** A barrel roll: a quick step to one side, and some speed. */
  roll(e: Entity, dir: number): void {
    if (!this.open || this.spin > 0 || this.lost > 0) return; const s = dir || (this.turn < 0 ? -1 : 1);
    this.spin = ROLL; this.side = s; this.v = Math.min(GLIDE.dive, this.v + 2.5); e.tumble = { kind: s < 0 ? 'left' : 'right', t: 0, dur: ROLL };
  }

  start(e: Entity, v: number): void {
    this.on = this.open = true; this.y = groundAt(e.x, e.z) + (e.air ?? 0); this.vy = GLIDE.lift; this.v = Math.max(4, v); this.turn = this.lost = 0; this.rode = null; this.spin = 0; e.dive = 0; e.tumble = { kind: 'open', t: 0, dur: FLIP };
    this.home.x = e.x; this.home.z = e.z; this.home.yaw = e.yaw; e.fly = e.glide = true; e.bank = 0;
  }
  toggle(e: Entity): void { if (this.lost > 0) return; this.open = !this.open; this.spin = 0; e.tumble = this.open ? { kind: 'open', t: 0, dur: FLIP } : undefined; if (this.open) this.vy = Math.max(this.vy, -3); e.glide = this.open; }
  stop(e: Entity): void { if (!this.on) return; this.on = this.open = false; e.air = 0; e.bank = e.dive = 0; e.tumble = undefined; e.fly = e.glide = false; }

  /** 'lost' when nothing is left to land on, 'home' once the wind has had time to carry the flier off. */
  tick(e: Entity, dt: number, axes: MoveAxes): 'land' | 'lost' | 'home' | null {
    const { core } = this, floor = core.state.floor, G = GLIDE, w = windAt(floor, e.x, e.z);
    if (this.lost > 0) { this.lost -= dt; this.y -= 2.5 * dt; e.air = this.y - groundAt(e.x, e.z); return this.lost <= 0 ? 'home' : null; }
    const up = clamp(axes.y, -1, 1), ease = (k: number) => 1 - Math.exp(-k * dt), mix = (a: number, hi: number, lo: number) => a + (up > 0 ? (hi - a) * up : (a - lo) * up);
    this.turn += (clamp(axes.x, -1, 1) - this.turn) * ease(4); e.yaw = wrap(e.yaw + this.turn * G.turn * (this.open ? Math.sqrt(G.speed / Math.max(4, this.v)) : 0.5) * dt); e.bank = this.open ? this.turn : 0;
    e.dive = (e.dive ?? 0) + ((this.open ? up : 0) - (e.dive ?? 0)) * ease(4);
    if (this.open) {
      // The wind holds the glider over itself and carries it to the top, once; W leaves it sooner.
      if (!w) this.rode = null; else if (this.y > w.top - 1 || up > 0.3) this.rode = w;
      const held = !!w && this.rode !== w, lifted = w && this.y < w.top - 1;
      this.v += ((held ? 1 : mix(G.speed, G.dive, G.slow)) - this.v) * ease(held ? 5 : 1.6);
      if (held) { e.x += (w.x - e.x) * ease(1.5); e.z += (w.z - e.z) * ease(1.5); }
      const want = lifted ? G.rise : -mix(G.sink, G.diveSink, G.slowSink);
      this.vy += (want - this.vy) * ease(lifted ? 4 : 1.8);
    } else { this.v += (3.5 - this.v) * ease(1.2); this.vy = Math.max(-22, this.vy - G.fall * dt); }
    this.y += this.vy * dt;

    const x = e.x, z = e.z; e.x += Math.sin(e.yaw) * this.v * dt; e.z += Math.cos(e.yaw) * this.v * dt;
    if (this.spin > 0) { const k = this.side * 9 * Math.sin((Math.PI * this.spin) / ROLL) * dt; e.x += Math.cos(e.yaw) * k; e.z -= Math.sin(e.yaw) * k; this.spin -= dt; }
    // Near the ground, and everywhere in town, walls and trees are as solid as on foot.
    if (this.y - groundAt(e.x, e.z) < G.solid || core.state.zone === 'town') for (const c of core.colliders) pushOut(e, e.radius, c);
    let g = groundAt(e.x, e.z), walk = isWalkable(e.x, e.z, e.radius);
    const edge = () => { near.x = e.x; near.z = e.z; clampToArea(near, 'all', e.radius); return Math.hypot(near.x - e.x, near.z - e.z); };
    // The side of an isle or a cliff, or a place nobody may fly over.
    if (walk ? g > this.y + 1 : !openSky(floor, e.x, e.z)) {
      e.x = x; e.z = z; if (isWalkable(x, z, e.radius)) { e.x += Math.sin(e.yaw) * this.v * dt; e.z += Math.cos(e.yaw) * this.v * dt; clampToArea(e, 'all', e.radius); if (groundAt(e.x, e.z) > this.y + 1) { e.x = x; e.z = z; } } else this.v *= 1 - ease(5);
      g = groundAt(e.x, e.z); walk = isWalkable(e.x, e.z, e.radius);
    }
    if (!walk && this.y <= g + G.least) {
      // On a ledge beside the land: the last steps are walked, or there are none.
      const d = edge(), to = groundAt(near.x, near.z); if (d > 11 || to > this.y + 1.6) return this.lose(e);
      const k = Math.min(1, (7 * dt) / d); e.x += (near.x - e.x) * k; e.z += (near.z - e.z) * k; g = groundAt(e.x, e.z); this.y = Math.max(this.y, g + 0.05); this.vy = Math.max(this.vy, -1);
    }
    e.air = this.y - g;
    if (walk && this.y <= g && this.vy <= 0) { this.stop(e); return 'land'; }
    return this.y < G.lost ? this.lose(e) : null;
  }
  private lose(e: Entity): 'lost' { this.lost = GLIDE.fade; e.air = this.y - groundAt(e.x, e.z); return 'lost'; }
}
