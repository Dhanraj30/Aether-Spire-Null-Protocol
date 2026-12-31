import { Vector3 } from '@babylonjs/core';
import { gfx } from '../render/gfx';
import { underground } from '../combat/geometry';
import type { GameCamera } from './camera';
import { LAYOUT } from './data';
import { groundAt } from './height';
import type { Circle, SimState } from './types';

const WALK = 5.2, SPRINT = 7.5;
const ease = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const cap = (v: number, m: number) => Math.max(-m, Math.min(m, v));
/**
 * A layer over the game camera: falls back and widens at speed, leans into turns, rides softly over hills, and leans towards a fight.
 * Call it after GameCamera.update and before finishCamera. gfx.set('chasecam', false) switches all of it off for people who get motion sick.
 */
export class ChaseCamera {
  private fast = 0; private roll = 0; private rise = 0; private fight = 0; private fov = 0; private yaw = 0; private y = 0; private open = 1; private fresh = true;
  private aim = new Vector3(); private pull = new Vector3(); private fwd = new Vector3();
  /** After a warp, respawn or floor change. */
  reset(): void { this.fast = this.roll = this.rise = this.fight = this.fov = 0; this.pull.setAll(0); this.fresh = true; }
  update(s: SimState, g: GameCamera, dt: number, solid: readonly Circle[] = []): void {
    const cam = g.cam, p = s.player;
    // The game camera eases its angle of view from last frame's value, so take out what is left of ours first.
    if (this.fov) { cam.fov -= this.fov * Math.exp(-10 * dt); this.fov = 0; }
    if (!gfx.on('chasecam') || s.finisher || dt <= 0) { if (!gfx.on('chasecam') || s.finisher) this.reset(); return; }
    const gy = groundAt(p.x, p.z); if (this.fresh) { this.yaw = g.yaw; this.y = gy; this.fresh = false; }
    const turn = Math.atan2(Math.sin(g.yaw - this.yaw), Math.cos(g.yaw - this.yaw)) / dt, climb = (gy - this.y) / dt; this.yaw = g.yaw; this.y = gy;
    this.fast = ease(this.fast, Math.max(0, Math.min(1, (p.speed - WALK) / (SPRINT - WALK))), 2.6, dt);
    this.roll = ease(this.roll, cap(turn * 0.010 + p.strafe * 0.0016, 0.028) * (0.35 + 0.65 * this.fast), 5, dt);
    this.rise = ease(this.rise, cap(climb * 0.09, 0.28), 4, dt);
    // Frame the fight: drift towards the middle of the enemies close by. With a locked target the game camera already does this.
    let n = 0, x = 0, z = 0; for (const e of s.entities) { if (!e.alive || (e.kind as string) === 'player' || (e.kind as string) === 'partner' || (e.kind as string) === 'npc') continue; const d = Math.hypot(e.x - p.x, e.z - p.z); if (d > 9) continue; const w = 1 - d / 9; x += (e.x - p.x) * w; z += (e.z - p.z) * w; n += w; }
    const busy = n > 0 && s.lockId === null; this.fight = ease(this.fight, n > 0 ? 1 : 0, 2, dt);
    this.aim.set(busy ? cap(x / n * 0.16, 0.9) : 0, 0, busy ? cap(z / n * 0.16, 0.9) : 0); Vector3.LerpToRef(this.pull, this.aim, 1 - Math.exp(-2.5 * dt), this.pull);
    // Only step back where there is room behind: never while a wall already holds the camera close.
    this.fwd.copyFrom(g.lookAt).subtractInPlace(cam.position); this.fwd.y = 0; const flat = this.fwd.length() || 1; this.fwd.scaleInPlace(1 / flat);
    const gap = Math.hypot(cam.position.x - p.x, cam.position.z - p.z), room = underground(p.x) ? 0 : Math.max(0, Math.min(1, (gap / g.reach - 0.8) / 0.16)), want = (this.fast * 0.75 + this.fight * 0.35) * room;
    // Trees and walls right behind: stay in front of them. Easing keeps the view from jumping when they pass by.
    let clear = 1; const bx = cam.position.x - this.fwd.x * want, bz = cam.position.z - this.fwd.z * want; if (want > 0.02) for (const c of solid) if (Math.hypot(bx - c.x, bz - c.z) < c.r + 0.9) { clear = 0; break; }
    this.open = ease(this.open, clear, clear ? 2 : 14, dt); const back = want * this.open;
    let cx = cam.position.x - this.fwd.x * back, cz = cam.position.z - this.fwd.z * back; const R = LAYOUT.arena.r - 0.5, r = Math.hypot(cx, cz);
    if (Math.hypot(p.x, p.z) < LAYOUT.arena.r && r > R) { cx *= R / r; cz *= R / r; }
    cam.position.set(cx, Math.max(cam.position.y - this.rise - this.fast * 0.12, groundAt(cx, cz) + 0.5), cz);
    this.aim.copyFrom(g.lookAt).addInPlace(this.pull); this.aim.y -= this.rise * 0.4; cam.setTarget(this.aim); cam.rotation.z = -this.roll;
    this.fov = this.fast * 0.085 + this.fight * 0.02; cam.fov += this.fov;
  }
}
