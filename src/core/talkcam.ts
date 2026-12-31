import { Vector3 } from '@babylonjs/core';
import type { DirectionalLight } from '@babylonjs/core';
import { groundAt } from './height';
import type { GameCamera } from './camera';
import type { Circle, Entity, SimState } from './types';

const clamp = (t: number) => Math.max(0, Math.min(1, t)), ease = (t: number) => { const q = clamp(t); return q * q * (3 - 2 * q); };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), turn = (a: number, b: number, k: number) => a + wrap(b - a) * k;
/** Camera angle, and the band of the body in view: from the belt to a little above the hair. */
const FOV = 0.5, TOP = 1.93, BOTTOM = 0.84, WIDE = 1.8, IN = 0.75, OUT = 0.5;
/** Children: the picture reaches further down, so both faces stay in it. */
const foot = (e: Entity) => BOTTOM - Math.max(0, 0.92 - (e.look?.size ?? 1)) * 2.4;
/** How far the bodies turn from each other towards the viewer, and how far the heads turn back. */
const OPEN = 0.62, GLANCE = 0.3, FILL = 0.14, DARK = 0.6;
/** Drawn instead of the entity itself; `gaze` turns only the head, `fill` is soft light for a close picture. */
export type Posed = Entity & { gaze?: number; fill?: number };
interface Shot { a: number; d: number; x: number; z: number; r: number; cam: number }

/** Distance from a circle's centre to the segment p-q. */
function gap(c: Circle, px: number, pz: number, qx: number, qz: number): number {
  const dx = qx - px, dz = qz - pz, t = clamp(((c.x - px) * dx + (c.z - pz) * dz) / (dx * dx + dz * dz || 1));
  return Math.hypot(px + dx * t - c.x, pz + dz * t - c.z);
}

/**
 * Conversations with people: a waist-up picture of both, the speaker on the right. The simulation is not touched:
 * the played character is only drawn at a better place next to the speaker, and walks back when the talk ends.
 */
export class TalkCamera {
  private who: Entity | null = null; private shot: Shot | null = null;
  private t = 0; private open = false; private voice = 0; private clock = 0; private dt = 0;
  private from = new Vector3(); private look = new Vector3();
  private last = new Map<number, { x: number; z: number; v: number }>();
  constructor(private g: GameCamera, private sun: DirectionalLight) {}

  /** Call when a townsperson starts to speak. Dialogues opened without it keep the normal camera. */
  begin(npc: Entity, s: SimState, colliders: Circle[]): void {
    if (this.who !== npc) { this.t = 0; this.last.clear(); }
    this.who = npc; this.open = true; this.shot = this.frame(npc, s, colliders);
  }

  /** A conversation is on, or the camera is still on its way back. */
  get on(): boolean { return !!this.who && (this.open || this.t > 0); }

  /** Before the characters are drawn. */
  step(s: SimState, open: boolean, typing: boolean, dt: number): void {
    if (!this.who) return;
    if (!open) this.open = false;
    if (!s.entities.includes(this.who) || !s.player.alive) { this.who = null; return; }
    this.t = clamp(this.t + (this.open ? dt / IN : -dt / OUT)); this.dt = dt; this.clock += dt;
    this.voice = typing ? 0.35 : Math.max(0, this.voice - dt);
    if (!this.open && this.t <= 0) { this.who = null; this.last.clear(); }
  }

  /** What to draw for an entity: itself, or a posed copy while a conversation is on. */
  pose(e: Entity, s: SimState): Entity {
    const n = this.who, q = this.shot; if (!n || !q || (e !== n && e !== s.player && e !== s.partner)) return e;
    const w = ease(this.t), out: Posed = { ...e, fill: e === s.partner ? 0 : (s.floor === 75 ? DARK : FILL) * w };
    if (e === n) {
      out.yaw = turn(e.yaw, turn(q.a, q.cam, OPEN), w); out.gaze = GLANCE * w * (this.voice > 0 ? 0.6 : 1);
      if (this.open) out.action = this.voice > 0 ? { ...e.action, name: 'talk', t: this.clock, dur: 1e3, seq: -2 } : { ...e.action, name: 'idle', t: this.clock, dur: 1e3, seq: -1 };
      return out;
    }
    if (e === s.player) {
      // Walk round the speaker, never through them.
      const a = Math.atan2(e.x - n.x, e.z - n.z), d = Math.hypot(e.x - n.x, e.z - n.z), b = turn(a, q.a, w), r = d + (q.d - d) * w;
      out.x = n.x + Math.sin(b) * r; out.z = n.z + Math.cos(b) * r;
      out.yaw = turn(e.yaw, turn(q.a + Math.PI, q.cam, OPEN), w); out.gaze = -GLANCE * w;
    } else {
      // The partner waits outside the picture, beyond the played character.
      const c = this.place(n, q), f = Math.sin(q.cam), h = Math.cos(q.cam), depth = (c.x - e.x) * f + (c.z - e.z) * h, side = Math.abs((e.x - c.x) * h - (e.z - c.z) * f);
      if (depth > q.r + 3 || depth < -1 || side > Math.max(0.6, depth * 0.55) + 0.8) return e;
      const tx = n.x + Math.sin(q.a) * (q.d + 1.7) + f * 0.5, tz = n.z + Math.cos(q.a) * (q.d + 1.7) + h * 0.5;
      out.x += (tx - e.x) * w; out.z += (tz - e.z) * w;
    }
    // Speed of the drawn body, so the legs walk instead of sliding.
    const l = this.last.get(e.id) ?? { x: out.x, z: out.z, v: 0 };
    if (this.dt > 0) l.v += (Math.min(4, Math.hypot(out.x - l.x, out.z - l.z) / this.dt) - l.v) * 0.35;
    l.x = out.x; l.z = out.z; this.last.set(e.id, l);
    if (this.open) { out.speed = l.v > 0.15 ? l.v : 0; out.strafe = 0; if (e === s.player) out.action = { ...e.action, name: 'idle', t: this.clock, dur: 1e3, seq: -1 }; }
    return out;
  }

  /** After the game camera. */
  apply(shake: Vector3): void {
    const n = this.who, q = this.shot; if (!n || !q || this.t <= 0) return;
    const w = ease(this.t), cam = this.g.cam, r = this.reach(q), c = this.place(n, q, r), mx = n.x + (Math.sin(q.a) * q.d) / 2, mz = n.z + (Math.cos(q.a) * q.d) / 2;
    const gy = (groundAt(n.x, n.z) + groundAt(n.x + Math.sin(q.a) * q.d, n.z + Math.cos(q.a) * q.d)) / 2, y = gy + (TOP + foot(n)) / 2;
    this.look.set(mx, y, mz); this.from.set(c.x, Math.max(y + 0.1, groundAt(c.x, c.z) + 0.4), c.z).addInPlace(shake);
    Vector3.LerpToRef(cam.position, this.from, w, cam.position);
    cam.setTarget(w >= 1 ? this.look : Vector3.Lerp(this.g.lookAt, this.look, w));
    cam.fov += (FOV - cam.fov) * w;
  }

  /** Narrow windows need more distance to hold both people. */
  private reach(q: Shot): number {
    const e = this.g.cam.getEngine(), k = 2 * Math.tan(FOV / 2), wide = WIDE / (k * (e.getRenderWidth() / Math.max(1, e.getRenderHeight())));
    return Math.max(q.r, Math.min(wide, 4));
  }
  private place(n: Entity, q: Shot, r = q.r) { return { x: n.x + (Math.sin(q.a) * q.d) / 2 + Math.sin(q.cam) * r, z: n.z + (Math.cos(q.a) * q.d) / 2 + Math.cos(q.cam) * r }; }

  /** Try places all round the speaker and keep the best: free ground, clear view, light on the faces, a short walk. */
  private frame(n: Entity, s: SimState, colliders: Circle[]): Shot {
    const p = s.player, a0 = Math.atan2(p.x - n.x, p.z - n.z), r = (TOP - foot(n)) / (2 * Math.tan(FOV / 2)), gn = groundAt(n.x, n.z);
    const near = colliders.filter((c) => Math.hypot(c.x - n.x, c.z - n.z) < c.r + 6), others = s.entities.filter((e) => e.kind === 'npc' && e !== n && Math.hypot(e.x - n.x, e.z - n.z) < 6);
    const sun = Math.atan2(-this.sun.direction.x, -this.sun.direction.z);
    let best: Shot | null = null, low = Infinity;
    for (let i = 0; i < 36; i++) for (const d of [0.92, 1.05]) for (const off of [0, -0.3, 0.3]) {
      const a = a0 + (i * Math.PI) / 18, x = n.x + Math.sin(a) * d, z = n.z + Math.cos(a) * d;
      // The player stands to the left of the speaker as the camera sees it.
      const q: Shot = { a, d, x, z, r, cam: a - Math.PI / 2 + off }, c = this.place(n, q);
      let cost = Math.abs(wrap(a - a0)) * 0.45 + Math.abs(off) * 1.5 + (1 - Math.cos(q.cam - sun)) * 0.8 + (d - 0.92);
      for (const k of near) {
        cost += Math.max(0, k.r + 0.3 - Math.hypot(k.x - x, k.z - z)) * 12 + Math.max(0, k.r + 0.35 - Math.hypot(k.x - c.x, k.z - c.z)) * 30;
        for (const [tx, tz] of [[x, z], [n.x, n.z]]) if (Math.hypot(k.x - n.x, k.z - n.z) > k.r) cost += Math.max(0, k.r + 0.15 - gap(k, c.x, c.z, tx, tz)) * 14;
      }
      for (const o of others) cost += Math.max(0, 0.75 - Math.hypot(o.x - x, o.z - z)) * 12 + Math.max(0, 1 - Math.min(gap({ x: o.x, z: o.z, r: 0 }, c.x, c.z, x, z), gap({ x: o.x, z: o.z, r: 0 }, c.x, c.z, n.x, n.z))) * 12;
      const g1 = groundAt(x, z), gc = groundAt(c.x, c.z), gm = groundAt((c.x + x) / 2, (c.z + z) / 2);
      cost += Math.max(0, Math.abs(g1 - gn) - 0.06) * 8 + Math.max(0, Math.max(gc, gm) - gn - 0.6) * 12;
      if (cost < low) { low = cost; best = q; }
    }
    return best!;
  }
}
