import { Vector3 } from '@babylonjs/core';
import { ART } from '../combat/arts';
import { underground } from '../combat/geometry';
import { groundAt } from './height';
import type { Bus } from './bus';
import type { GameCamera } from './camera';
import type { Circle, Entity, SimState } from './types';

const ease = (t: number) => { const q = Math.max(0, Math.min(1, t)); return q * q * (3 - 2 * q); }, mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** How fast the clock of a scene runs while the fight stands still: names and eyes stay long enough to be read. */
const CLOCK: Partial<Record<Kind, number>> = { entrance: 0.8, phase: 0.7, burst: 0.66 };
type Kind = 'entrance' | 'phase' | 'burst' | 'vanish' | 'sky' | 'clash';
interface Scene { kind: Kind; t: number; dur: number; /** The fight stands still until this moment. */ hold: number; a: number; side: number; x: number; z: number; foe: Entity | null }
export interface FightCamHooks { height(id: number): number; scene(on: boolean): void; eyes(ms: number): void; name(foe: Entity, phase: number, ms: number): void; impact(x: number, y: number, z: number): void; clash(push: number | null): void; quiet(): boolean; together(): boolean }

/** Cameras for the loud moments of a fight. Runs after the game camera; with friends the fight never stands still. */
export class FightCam {
  enabled = true;
  private s: Scene | null = null; private w = 0; private pos = new Vector3(); private look = new Vector3(); private fov = 0.8; private tmp = new Vector3(); private state: SimState | null = null; private walls: Circle[] = []; private beat = 0; private clock = 0;
  constructor(bus: Bus, private g: GameCamera, private o: FightCamHooks) {
    bus.on('bossStart', (e) => this.begin('entrance', 2.9, 2.9, e.id)); bus.on('bossPhase', (e) => this.begin('phase', 1.7, 1.7, e.id)); bus.on('burst', () => this.begin('burst', 0.85 + 1.6, 0.85));
    bus.on('art', (e) => { if (e.step === 'start') this.begin(e.kind, ART[e.kind].dur, 0, e.id); else if (e.kind === 'clash' && e.step !== 'push') this.end(); });
    bus.on('respawn', () => this.stop()); bus.on('playerDown', () => this.stop()); bus.on('finisher', () => this.stop()); bus.on('warp', () => this.stop());
    addEventListener('keydown', (e) => { const s = this.s; if (!s || e.repeat || s.t < 0.5 || (s.kind !== 'entrance' && s.kind !== 'phase')) return; e.stopImmediatePropagation(); this.end(); }, true);
  }
  get on(): boolean { return !!this.s || this.w > 0.01; }
  get holding(): boolean { return !!this.s && this.s.t < this.s.hold; }
  private begin(kind: Kind, dur: number, hold: number, foe?: number): void {
    const st = this.state; if (!st || !this.enabled) return; const p = st.player, f = st.entities.find((e) => e.id === (foe ?? st.lockId)) ?? null; if (this.o.together() && (kind === 'entrance' || kind === 'phase')) return; if (this.o.together()) hold = 0;
    if (kind === 'burst') { this.o.eyes(hold ? (hold * 1000) / CLOCK.burst! : 900); if (!hold) return; }
    const s: Scene = { kind, t: 0, dur, hold, a: f ? Math.atan2(p.x - f.x, p.z - f.z) : p.yaw + Math.PI, side: 1, x: p.x, z: p.z, foe: f };
    if (underground(p.x) || this.o.quiet()) { if (!hold) return; } // no room for a camera of its own
    // The guardian's weapon arm is on the other side of this camera.
    s.side = kind === 'clash' ? -1 : this.room(s); if (!s.side && !hold) return; this.s = s; this.beat = 0;
    if (kind === 'entrance' || kind === 'phase') { this.o.scene(true); if (f) { f.action.name = 'phase'; f.action.t = 0; f.action.dur = kind === 'phase' ? f.action.dur : 2.4; f.action.variant = undefined; f.action.seq++; f.yaw = Math.atan2(p.x - f.x, p.z - f.z); } }
  }
  /** The side on which nothing stands between camera and fight; 0 when both are taken. */
  private room(s: Scene): number { const f = s.foe ?? s, r = 5; for (const k of [1, -1]) { const mx = (s.x + f.x) / 2, mz = (s.z + f.z) / 2, cx = Math.sin(s.a + k * 1.45), cz = Math.cos(s.a + k * 1.45); if (!this.walls.some((c) => { const d = (c.x - mx) * cx + (c.z - mz) * cz; return d > 0 && d < r + c.r && Math.hypot(mx + cx * d - c.x, mz + cz * d - c.z) < c.r + 0.3; })) return k; } return 0; }
  private end(): void { const s = this.s; if (!s) return; this.s = null; this.o.clash(null); if (s.kind === 'entrance' || s.kind === 'phase') this.o.scene(false); }
  stop(): void { this.end(); this.w = 0; }

  /** Before the fight moves on. While it stands still the guardian's own movement is carried here. */
  update(state: SimState, walls: Circle[], real: number, pace = 1): void {
    const held = !!this.s && this.s.t < this.s.hold, dt = held ? real * (CLOCK[this.s!.kind] ?? 1) : real * pace; this.state = state; this.walls = walls; this.clock += dt; const s = this.s; if (!s) return; s.t += dt * (held ? 1 : state.timeScale);
    const f = s.foe; if (s.t < s.hold && f && (s.kind === 'entrance' || s.kind === 'phase')) { f.action.t += dt * (s.kind === 'phase' ? 0.6 : 1); const at = s.kind === 'phase' ? 0.55 : 1.25; if (!this.beat && s.t > at) { this.beat = 1; this.o.name(f, s.kind === 'phase' ? f.phase : 1, ((s.dur - at) * 1000) / CLOCK[s.kind]!); this.o.impact(f.x, groundAt(f.x, f.z) + this.o.height(f.id) * 0.72, f.z); } }
    if (s.kind === 'clash') this.o.clash(state.art?.kind === 'clash' ? state.art.push : null);
    if (s.t >= s.dur || ((s.kind === 'vanish' || s.kind === 'sky' || s.kind === 'clash') && !state.art)) this.end();
  }
  apply(state: SimState, shake: Vector3, dt: number): void {
    const s = this.s, { pos, look } = this, p = state.player;
    if (s && !(s.kind === 'burst' && !s.side && s.t > s.hold)) {
      const f = s.foe, k = s.t / s.dur, H = f ? this.o.height(f.id) : 1.8, gy = groundAt(p.x, p.z);
      if (s.kind === 'entrance' && f) {
        const fy = groundAt(f.x, f.z), cut = s.t > 1.25, u = cut ? ease((s.t - 1.25) / 1.65) : ease(s.t / 1.25), a = s.a + (cut ? 0.42 : -0.5 + 0.3 * u), r = cut ? mix(H * 1.55, H * 1.75, u) + f.radius : H * 0.75 + f.radius + 0.6;
        pos.set(f.x + Math.sin(a) * r, fy + (cut ? 0.55 : mix(0.35, H * 0.55, u)), f.z + Math.cos(a) * r); look.set(f.x, fy + (cut ? H * 0.62 : mix(H * 0.12, H * 0.78, u)), f.z); this.fov = cut ? 0.86 : 0.7;
      } else if (s.kind === 'phase' && f) {
        const fy = groundAt(f.x, f.z), u = ease(s.t / 0.55), v = ease((s.t - 0.55) / 1.1), r = mix(H * 1.6, H * 1.0, u) + v * H * 0.9 + f.radius, a = s.a - 0.35 + v * 0.3; pos.set(f.x + Math.sin(a) * r, fy + mix(1.2, 0.7, u), f.z + Math.cos(a) * r); look.set(f.x, fy + H * mix(0.5, 0.72, u) - v * H * 0.08, f.z); this.fov = mix(0.8, 0.62, u) + v * 0.24;
      } else if (s.kind === 'burst') {
        const u = Math.max(0, (s.t - s.hold) / (s.dur - s.hold)), a = s.a + (s.side || 1) * mix(2.6, 0.9, ease(u)), r = mix(3.1, 6.4, ease(u * 1.1)); pos.set(p.x + Math.sin(a) * r, gy + mix(0.7, 1.5, u), p.z + Math.cos(a) * r); look.set(f ? mix(p.x, f.x, 0.3) : p.x, gy + 1.25 + 0.5 * Math.sin(Math.PI * Math.min(1, u)), f ? mix(p.z, f.z, 0.3) : p.z); this.fov = 0.85;
      } else if (f) {
        const a = s.a + s.side * (s.kind === 'sky' ? 1.25 : 1.45), mx = mix(p.x, f.x, 0.5), mz = mix(p.z, f.z, 0.5), fy = groundAt(mx, mz);
        if (s.kind === 'vanish') { const r = 4.4 + f.radius * 1.3; pos.set(f.x + Math.sin(a) * r, fy + 0.95, f.z + Math.cos(a) * r); look.set(mix(f.x, p.x, 0.35), fy + 1.05 + f.radius * 0.4, mix(f.z, p.z, 0.35)); this.fov = 0.78 - 0.14 * ease((k - 0.3) / 0.3) + 0.16 * ease((k - 0.74) / 0.1); }
        else if (s.kind === 'sky') { const h = p.air ?? 0, r = 4.6 + f.radius * 1.4; pos.set(mx + Math.sin(a) * r, fy + 0.7 + h * 0.5, mz + Math.cos(a) * r); look.set(mx, fy + 1.15 + h * 0.85, mz); this.fov = 0.8 + 0.1 * ease((k - 0.8) / 0.06); }
        else { const q = Math.sin(this.clock * 43) * 0.012, c = s.a - 0.95 + 0.25 * k, r = 2.9 - 0.45 * ease(k); pos.set(p.x + Math.sin(c) * r + q, fy + 0.75, p.z + Math.cos(c) * r - q); look.set(mix(p.x, f.x, 0.34), fy + 1.5 + H * 0.1 + q, mix(p.z, f.z, 0.34)); this.fov = 0.92; }
      }
      const d = Math.hypot(pos.x, pos.z); if (state.zone === 'arena' && d > 16.8) { pos.x *= 16.8 / d; pos.z *= 16.8 / d; } pos.y = Math.max(pos.y, groundAt(pos.x, pos.z) + 0.3);
      const cut = s.kind === 'entrance' || s.kind === 'phase' || s.kind === 'burst'; this.w = Math.min(1, cut ? 1 : this.w + dt / 0.14);
    } else if (this.w > 0) this.w = Math.max(0, this.w - dt / 0.4);
    if (this.w <= 0) return; const w = ease(this.w), cam = this.g.cam; Vector3.LerpToRef(cam.position, pos, w, cam.position); cam.position.addInPlace(this.tmp.copyFrom(shake).scaleInPlace(w)); Vector3.LerpToRef(this.g.lookAt, look, w, this.tmp); cam.setTarget(this.tmp); cam.fov += (this.fov - cam.fov) * w;
  }
}
