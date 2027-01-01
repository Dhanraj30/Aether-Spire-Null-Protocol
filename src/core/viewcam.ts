import { TransformNode, Vector3 } from '@babylonjs/core';
import type { AbstractMesh, Mesh, ShadowGenerator } from '@babylonjs/core';
import type { ActorView } from '../actors/types';
import { underground } from '../combat/geometry';
import { gfx } from '../render/gfx';
import { setHole, stepHole, toonHole } from '../render/toon';
import type { GameCamera } from './camera';
import { diorama, reach } from './diorama';
import { splitArms } from '../actors/split';
import { holdFocus } from './focus';
import { baseOf, groundAt } from './height';
import type { Circle, SimState } from './types';

export type ViewMode = 'third' | 'first' | 'diorama';
export const VIEWS: ViewMode[] = ['third', 'first', 'diorama'];
export const VIEW_NAME: Record<ViewMode, string> = { third: 'Behind', first: 'First person', diorama: 'Diorama' };

/** Seconds from one view to another; first person: angle of view and how far the head tips. */
const SWAP = 0.65, FIRST_FOV = 1.12, UP = 1.05, DOWN = -1.15;
/** Diorama (values in core/diorama.ts): radians added when something stands in the way, steepest angle, metres kept in front of the player, radius of the opening. */
const OVER = 0.17, STEEPEST = 0.97, CUT = 19, HOLE = 3.6;
/** The camera leaves this layer out; shadows still draw it. */
const UNSEEN = 0x10000000;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)), smooth = (t: number) => t * t * (3 - 2 * t);
const ease = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt)), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * The other two ways to look at the game, laid over the camera behind the player: through the character's eyes, and from high above
 * with a long lens. Order in a frame: before() · GameCamera · ChaseCamera · update() · finishing move and conversations · after().
 */
export class ViewCamera {
  mode: ViewMode = 'third';
  private one = 0; private two = 0; private fov = -1; private pitch = 0; private far = 22; private lens = 0.49; private steep = 0.785; private want = 0; private clearT = 0;
  private eye = new Vector3(); private rel = new Vector3(); private to = new Vector3(); private dir = new Vector3(); private at = new Vector3(); private mid = new Vector3(); private fresh = true; private midFresh = true;
  private who: ActorView | null = null; private head: TransformNode | null = null; private chain: TransformNode[] = []; private hair: AbstractMesh[] = []; private trunk: AbstractMesh[] = []; private cut = false; private hidden = 0; private guard = 0; private deep = false; private nudge = 1e-6;
  constructor(private g: GameCamera, private shadows: ShadowGenerator) {}

  /** 0 to 1: how much of the picture is the diorama, for the lens blur. */
  get model(): number { return smooth(this.two); }
  /** Smoothed point the diorama is focused on: the player, leaning towards a locked enemy. */
  get focus(): Vector3 { return this.mid; }
  /** The body turns with the eyes. */
  get inside(): boolean { return this.mode === 'first'; }
  next(): ViewMode { return this.set(VIEWS[(VIEWS.indexOf(this.mode) + 1) % VIEWS.length]); }
  set(m: ViewMode): ViewMode { if (m === 'first' && this.mode !== 'first') { this.pitch = 0; this.fresh = true; } if (m === 'diorama') this.midFresh = this.two <= 0; return (this.mode = m); }
  /** After a warp, respawn or floor change. */
  reset(): void { this.fresh = this.midFresh = true; this.pitch = 0; this.bury(false); }

  /** Give the game camera its own angle of view back, so it never eases from ours. */
  private flew = false;
  before(): void { if (this.fov > 0) { this.g.cam.fov = this.fov; this.fov = -1; } this.g.over = null; }

  /** tilt: look up (+) or down (-), in radians since the last frame. busy: a conversation or finishing move has the camera. */
  update(s: SimState, a: ActorView | undefined, tilt: number, dt: number, busy: boolean, solid: readonly Circle[]): void {
    const step = dt / SWAP, cam = this.g.cam, p = s.player, still = !gfx.on('chasecam');
    const w1 = this.mode === 'first' && !busy && p.alive && !s.playerDown ? 1 : 0, w2 = this.mode === 'diorama' && !busy ? 1 : 0;
    this.one = clamp(this.one + (w1 ? step : -step), 0, 1); this.two = clamp(this.two + (w2 ? step : -step), 0, 1);
    if (a) this.wear(a);
    const k1 = smooth(this.one), k2 = smooth(this.two); this.hide(k1 > 0.55 && k2 < 0.3 ? (p.armed || this.guard > 0.3 ? 2 : 1) : 0);
    if (!k1 && !k2) { this.fresh = this.midFresh = true; return; }
    this.fov = cam.fov; const roll = cam.rotation.z, yaw = this.g.yaw, sx = Math.sin(yaw), sz = Math.cos(yaw), gy = baseOf(p), air = p.fly ? 0 : p.air ?? 0; if (!!p.fly !== this.flew) { this.flew = !!p.fly; if (this.flew) this.rel.y -= p.air ?? 0; }
    cam.getDirectionToRef(Vector3.LeftHandedForwardReadOnly, this.dir); let fov = cam.fov;

    if (k1) {
      const foe = s.lockId === null ? null : s.entities.find((e) => e.id === s.lockId && e.alive) ?? null;
      if (foe) this.pitch = ease(this.pitch, clamp(Math.atan2(groundAt(foe.x, foe.z) + (foe.kind === 'boss' ? 2 : 1.1) - this.eye.y, Math.hypot(foe.x - p.x, foe.z - p.z)), -0.5, 0.6), 5, dt);
      else if (this.mode === 'first') this.pitch = clamp(this.pitch + tilt, DOWN, UP);
      // The eyes ride on the head of the drawn body, softened: every step is felt, no blow shakes the picture.
      const tall = a?.height ?? 1.75; this.to.set(0, air + tall * 0.925, 0);
      if (this.head && a) {
        for (const n of this.chain) n.computeWorldMatrix(true); const h = this.head.getAbsolutePosition(), k = still ? 0.35 : 0.8;
        this.to.x += (h.x - p.x) * k; this.to.z += (h.z - p.z) * k; this.to.y += (h.y + 0.085 - gy - this.to.y) * k;
      }
      if (this.fresh) { this.rel.copyFrom(this.to); this.fresh = false; }
      Vector3.LerpToRef(this.rel, this.to, 1 - Math.exp(-(still ? 7 : 16) * dt), this.rel);
      // With the sword out the eyes sit further back and look a little lower, so hands and blade are in the picture.
      this.guard = ease(this.guard, p.armed ? 1 : 0, 4, dt); const c = Math.cos(this.pitch - this.guard * 0.1), out = 0.1 - this.guard * 0.2; this.eye.set(p.x + this.rel.x + sx * out, gy + this.rel.y + this.guard * 0.05, p.z + this.rel.z + sz * out);
      Vector3.LerpToRef(cam.position, this.eye, k1, cam.position);
      this.to.set(sx * c, Math.sin(this.pitch - this.guard * 0.1), sz * c); Vector3.LerpToRef(this.dir, this.to, k1, this.dir); fov += (FIRST_FOV + this.guard * 0.1 + (cam.fov - this.g.baseFov) * 0.6 - fov) * k1;
    }
    if (k2) {
      if (this.mode === 'diorama' && tilt) diorama.zoom(Math.exp(-tilt * 1.1)); const L = diorama.look; this.far = ease(this.far, reach(L), 7, dt); this.lens = ease(this.lens, L.fov * Math.PI / 180, 7, dt);
      // A trunk or wall right in front of the player: look down more steeply, over it.
      if ((this.clearT -= dt) <= 0) {
        this.clearT = 0.2; let shut = false;
        for (const c of solid) { const ox = c.x - p.x, oz = c.z - p.z, t = -(ox * sx + oz * sz); if (t > 0.4 && t < 7 && Math.abs(ox * sz - oz * sx) < c.r + 0.4) { shut = true; break; } }
        this.want = shut ? OVER : 0;
      }
      this.steep = ease(this.steep, Math.min(STEEPEST, L.pitch * Math.PI / 180 + this.want), 1.6, dt);
      this.to.set(p.x + sx * 0.8, gy + 0.9 + air * 0.3, p.z + sz * 0.8); const foe = s.lockId === null ? null : s.entities.find((e) => e.id === s.lockId && e.alive);
      if (foe) { const dx = foe.x - p.x, dz = foe.z - p.z, k = Math.min(0.35, 3 / (Math.hypot(dx, dz) || 1)); this.to.x += dx * k; this.to.z += dz * k; } if (this.midFresh) { this.mid.copyFrom(this.to); this.midFresh = false; }
      Vector3.LerpToRef(this.mid, this.to, 1 - Math.exp(-6 * dt), this.mid);
      const c = Math.cos(this.steep) * this.far; this.at.set(this.mid.x - sx * c, this.mid.y + Math.sin(this.steep) * this.far, this.mid.z - sz * c);
      this.at.y = Math.max(this.at.y, groundAt(this.at.x, this.at.z) + 2.5);
      this.to.copyFrom(this.mid).subtractInPlace(this.at).normalize(); Vector3.LerpToRef(cam.position, this.at, k2, cam.position);
      Vector3.LerpToRef(this.dir, this.to, k2, this.dir); fov += (this.lens - fov) * k2;
    }
    this.at.copyFrom(this.dir).normalize().scaleInPlace(6).addInPlace(cam.position); cam.setTarget(this.at); cam.rotation.z = roll * (1 - k2) * (1 - k1 * 0.6); cam.fov = fov;
    this.g.over = this.at;
  }

  /** Once the camera has its final place: open what stands between a far lens and the player. */
  after(s: SimState): void {
    const cam = this.g.cam, d = Math.hypot(cam.position.x - s.player.x, cam.position.y - baseOf(s.player), cam.position.z - s.player.z);
    setHole(cam.getScene(), this.two > 0 || this.mode === 'diorama'); stepHole(); holdFocus(this.two > 0.4, s.player.x, baseOf(s.player) + 1.9, s.player.z); toonHole.x = s.player.x; toonHole.y = baseOf(s.player) + 1; toonHole.z = s.player.z; toonHole.r = HOLE * smooth(this.two);
    // The engine works out which way is up only when the roll changes; a hair of roll each frame keeps it from holding on to an old one.
    cam.rotation.z += this.nudge = -this.nudge;
    this.bury(this.two > 0.02 && underground(s.player.x));
    cam.minZ = this.two > 0 ? Math.max(0.15, (d - CUT) * smooth(this.two)) : this.one > 0.5 ? 0.08 : 0.15;
  }
  /** During a blow in first person the view swings along with the body, so the target stays in sight. */
  follow(s: SimState, dt: number): void {
    if (this.mode === 'first' && s.lockId === null && s.player.action.name === 'skill') this.g.yaw = wrap(this.g.yaw + wrap(s.player.yaw - this.g.yaw) * (1 - Math.exp(-9 * dt)));
  }

  /** Beyond the walls of a dungeon there is only dark: sky and clouds stay out of the picture. */
  private bury(on: boolean): void {
    if (on === this.deep) return; this.deep = on; for (const n of ['skyDome', 'skyImage', 'cloudSea', 'cloudCards']) { const m = this.g.cam.getScene().getMeshByName(n); if (m) m.layerMask = on ? UNSEEN : 0x0fffffff; }
  }
  private wear(a: ActorView): void {
    if (a === this.who) return; this.hide(0); this.trunk = []; this.cut = false; this.who = a;
    this.hair = a.meshes.filter((m) => /(face|hair|eye|lash)$/i.test(m.material?.name ?? '')); this.chain = [];
    this.head = (a.root.getDescendants(false).find((n) => n instanceof TransformNode && /(^|[:_.])head$/i.test(n.name)) as TransformNode) ?? null;
    for (let n: unknown = this.head; n instanceof TransformNode; n = n.parent) this.chain.unshift(n);
  }
  /** 0: nothing hidden. 1: head and hair. 2: all but arms and blade, for a fight. */
  private hide(on: number): void {
    if (on === this.hidden) return; this.hidden = on;
    if (on && !this.cut && this.head && this.who) {
      this.cut = true; const parts = this.who.meshes.filter((m) => !this.hair.includes(m) && /^model-/.test(m.material?.name ?? ''));
      for (const m of parts) {
        // Bare skin without arms is throat and ears: part of the head.
        const rest = splitArms(m as Mesh, this.shadows), skin = /skin$/.test(m.material!.name); if (rest && rest !== m) this.who.meshes.push(rest); if (rest) (skin ? this.hair : this.trunk).push(rest);
      }
    }
    const put = (l: AbstractMesh[], off: boolean) => { for (const m of l) if (!m.isDisposed()) m.layerMask = off ? UNSEEN : 0x0fffffff; }; put(this.hair, on > 0); put(this.trunk, on > 1);
  }
}
