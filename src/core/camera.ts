import { FreeCamera, Scene, Vector3 } from '@babylonjs/core';
import { LAYOUT } from './data';
import { baseOf, groundAt } from './height';
import { toonHole } from '../render/toon';
import { isWalkable, underground } from '../combat/geometry';
import type { Circle, Entity, SimState } from './types';

const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

const FIGHT = { dist: 5, height: 2.35 };
/** Third-person follow camera; swings behind the player to frame the locked target. */
export class GameCamera {
  readonly cam: FreeCamera;
  yaw = 0;
  baseFov = 0.95;
  private pos = new Vector3(0, 3, -96);
  private look = new Vector3(0, 1.4, -88);
  /** How far behind and how high the camera sits while exploring; near enemies it falls back to FIGHT. */
  roam = { dist: 4, height: 2.02 };
  private dist = 4; private height = 2.02; private busy = false; private floor = 0; private rise = 0;
  private want = new Vector3(); private aim = new Vector3();
  constructor(scene: Scene) {
    this.cam = new FreeCamera('game', this.pos.clone(), scene);
    this.cam.minZ = 0.15; this.cam.maxZ = 2500; this.cam.fov = this.baseFov; this.cam.inputs.clear();
  }
  /** Distance it would keep with nothing in the way. */
  get reach(): number { return this.dist; }
  /** Where the camera is looking. */
  get lookAt(): Vector3 { return this.over ?? this.look; }
  /** Set while another view (core/viewcam.ts) has turned the camera elsewhere. */
  over: Vector3 | null = null;
  snap(p: Entity) { this.yaw = p.yaw; this.place(p, null, 0, []); this.pos.copyFrom(this.want); this.look.copyFrom(this.aim); }

  update(s: SimState, look: number, dt: number, colliders: Circle[], shake: Vector3, fovKick: number) {
    const p = s.player;
    const target = s.lockId === null ? null : s.entities.find((e) => e.id === s.lockId && e.alive) ?? null;
    this.yaw = wrap(this.yaw + look);
    // Gliding is steered by the keys: the view swings round behind the wing.
    if (p.fly) this.yaw = wrap(this.yaw + wrap(p.yaw - this.yaw) * (1 - Math.exp(-2.6 * dt)));
    if (target) {
      const to = Math.atan2(target.x - p.x, target.z - p.z);
      this.yaw += wrap(to - this.yaw) * (1 - Math.exp(-5 * dt));
    }
    // Leave a little later than it came, so the camera does not swing in and out at the edge.
    const reach = this.busy ? 16 : 12; this.busy = s.entities.some((e) => e.alive && (e.kind === 'mob' || e.kind === 'boss') && Math.abs(e.x - p.x) < reach && Math.abs(e.z - p.z) < reach);
    toonHole.x = p.x; toonHole.y = this.floor; toonHole.z = p.z;
    this.place(p, target, dt, colliders);
    const k = 1 - Math.exp(-9 * dt);
    Vector3.LerpToRef(this.pos, this.want, k, this.pos);
    Vector3.LerpToRef(this.look, this.aim, 1 - Math.exp(-11 * dt), this.look);
    this.cam.position.copyFrom(this.pos).addInPlace(shake);
    this.cam.setTarget(this.look);
    this.cam.fov = damp(this.cam.fov, this.baseFov + fovKick, 10, dt);
  }

  private place(p: Entity, target: Entity | null, dt: number, colliders: Circle[]) {
    const big = target ? target.kind === 'boss' : false;
    this.dist = damp(this.dist, p.fly ? 7 : big ? 6.4 : target ? 5.4 : this.busy ? FIGHT.dist : this.roam.dist, 2.2, dt || 1);
    this.height = damp(this.height, p.fly ? 2.9 : big ? 2.7 : target || this.busy ? FIGHT.height : this.roam.height, 2.2, dt || 1);
    const sx = Math.sin(this.yaw), sz = Math.cos(this.yaw);
    // Shoulder offset keeps the player off-centre so the guardian stays readable.
    const side = big ? 1.1 : 0.45;
    const px = p.x + sz * side, pz = p.z - sx * side;
    let d = this.dist;
    if (!p.fly || p.air! < 4) for (const c of colliders) {
      // Nearest entry of the ray (player -> camera) into the collider.
      const ox = p.x - c.x, oz = p.z - c.z, b = -(ox * sx + oz * sz), r = c.r + 0.35, q = ox * ox + oz * oz - r * r;
      const disc = b * b - q;
      if (q > 0 && disc > 0) { const t = -b - Math.sqrt(disc); if (t > 0 && t < d) d = Math.max(1.6, t); }
    }
    if (Math.hypot(p.x, p.z) < LAYOUT.arena.r) {
      const b = p.x * -sx + p.z * -sz, q = p.x * p.x + p.z * p.z - (LAYOUT.arena.r - 0.4) ** 2;
      const out = -b + Math.sqrt(Math.max(0, b * b - q));
      if (out < d) d = Math.max(1.8, out);
    }
    // Underground there are walls all round: come closer rather than look through them.
    if (underground(p.x)) { let q = 0.6; while (q < d && isWalkable(px - sx * q, pz - sz * q, 0.25)) q += 0.25; d = Math.max(1.5, Math.min(d, q)); }
    // Held close by a tree or a wall: stay level instead of rising, or the player would slide out at the bottom of the picture.
    const lift = 0;
    this.floor = dt ? damp(this.floor, baseOf(p), 9, dt) : baseOf(p);
    // A jump is followed part of the way, so the leap is seen instead of the ground dropping.
    this.rise = damp(this.rise, (p.fly ? 0 : p.air ?? 0) * 0.45, 10, dt || 1);
    const gy = this.floor + this.rise;
    let y = gy + this.height + lift;
    // Stay above the hill behind the player, and above any crest between the two.
    for (let q = 1; q <= 4; q++) { const t = q / 4, h = groundAt(px - sx * d * t, pz - sz * d * t) + 0.55; y = Math.max(y, gy + 1.3 + (h - gy - 1.3) / t); }
    const over = Math.max(0, Math.min(1, (2.9 - d) / 1.3)) * -0.95; // up close, over the other shoulder: the partner walks on this one
    this.want.set(px - sx * d + sz * over, Math.min(y, gy + 6), pz - sz * d - sx * over);
    if (target) {
      const m = big ? 0.38 : 0.45, h = big ? 1.75 : 1.15;
      this.aim.set(px + (target.x - px) * m, h + gy + (groundAt(target.x, target.z) - gy) * m, pz + (target.z - pz) * m);
    } else this.aim.set(px + sx * 3, gy + 1.35 + (p.fly ? -0.35 : Math.max(-1.6, groundAt(px + sx * 3, pz + sz * 3) - gy) * 0.6), pz + sz * 3);
  }
}
