import { FreeCamera, Mesh, MeshBuilder, Vector3 } from '@babylonjs/core';
import type { ActorView } from '../actors/types';
import { createActor } from '../actors/model';
import { dress } from '../actors/leadpaint';
import { wield } from '../actors/swords';
import { setGround } from '../core/height';
import { NAMES } from '../core/data';
import type { Entity } from '../core/types';
import type { Who } from '../core/look';
import type { Stage } from '../render/stage';
import { toon } from '../render/toon';
import { createCreator, type Made } from '../ui/creator';
import { bumpOf, texFlag, texStone } from '../world/textures';

/** A round terrace high over the clouds, in front of the citadel. */
const AT = { x: 0, y: 40, z: -165 }, FACE = Math.PI;
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const other = (w: Who): Who => (w === 'hero' ? 'vanguard' : 'hero');

/** These pictures are painted in code and cannot be cloned, so the mesh repeats them instead. */
function tile(m: Mesh, u: number, v: number): void { const t = m.getVerticesData('uv')!; for (let i = 0; i < t.length; i += 2) { t[i] *= u; t[i + 1] *= v; } m.setVerticesData('uv', t); }

/** The character screen's picture: the one being made in front, the companion waiting behind. */
export class Mirror {
  readonly cam: FreeCamera;
  private meshes: Mesh[] = []; private bodies = {} as Record<Who, ActorView>; private who: Who = 'hero'; private k = 0; private spin = 0; private turn = 0; private near = 0; private hold = 0; private clock = 0; private bow = 0;
  private panel: { hide(): void };
  constructor(private stage: Stage, host: HTMLElement, onDone: (m: Made) => void) {
    const { scene } = stage; setGround(() => AT.y);
    this.cam = new FreeCamera('mirror', new Vector3(AT.x, AT.y + 1.4, AT.z - 4), scene); this.cam.inputs.clear(); this.cam.minZ = 0.1; this.cam.maxZ = 3000; this.cam.fov = 0.62;
    const top = MeshBuilder.CreateCylinder('terrace', { diameter: 9.4, height: 0.5, tessellation: 64 }, scene), step = MeshBuilder.CreateCylinder('terrace-step', { diameter: 11.4, height: 1.6, tessellation: 64 }, scene); this.meshes.push(top, step);
    const flag = texFlag(scene), stone = texStone(scene); tile(top, 1.3, 1.3); tile(step, 9, 0.6);
    top.position.set(AT.x, AT.y - 0.25, AT.z); step.position.set(AT.x, AT.y - 1.05, AT.z); top.material = toon(scene, 'terrace-flag', '#a89c92', { map: flag, rough: 0.85 }); step.material = toon(scene, 'terrace-stone', '#b5a99c', { map: stone, bump: bumpOf(scene, texStone(scene)), rough: 0.9 });
    // A low rail behind them, broken where one would step off.
    const post = toon(scene, 'terrace-post', '#b8ab9c', { map: stone, rough: 0.9 });
    for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.5, m = MeshBuilder.CreateCylinder('terrace-post', { diameterTop: 0.2, diameterBottom: 0.3, height: 0.86, tessellation: 10 }, scene); m.position.set(AT.x + Math.sin(a) * 4.35, AT.y + 0.43, AT.z + Math.cos(a) * 4.35); m.material = post; this.meshes.push(m); }
    for (const s of [-1, 1]) { const m = MeshBuilder.CreateTube('terrace-rail', { path: Array.from({ length: 13 }, (_, i) => { const a = s * (0.32 + (i / 12) * 0.93); return new Vector3(AT.x + Math.sin(a) * 4.35, AT.y + 0.9, AT.z + Math.cos(a) * 4.35); }), radius: 0.1, tessellation: 8, cap: Mesh.CAP_ALL }, scene); m.material = post; this.meshes.push(m); }
    for (const m of this.meshes) { m.receiveShadows = true; stage.shadows.addShadowCaster(m); }
    wield('wayfarer', 0); this.build('hero'); this.build('vanguard');
    const show = (m: Made) => dress(m.who, m.look);
    this.panel = createCreator(host, {
      names: { hero: NAMES.hero, vanguard: NAMES.partner },
      onTurn: (r) => { this.turn -= r; },
      onChange: (m, part) => {
        if (part === 'who') { this.who = m.who; this.turn = 0; this.bow = 0.9; }
        this.hold = part === 'hair' || part === 'eye' || part === 'skin' ? 6 : 0;
        if (part === 'tall' || part === 'all') void show(m).then(() => this.build(m.who)); else if (part !== 'name') void show(m);
      },
      onDone,
    });
  }
  private build(w: Who): void { if (this.gone) return; this.bodies[w]?.dispose(); this.bodies[w] = createActor(this.stage, w, w === 'hero' ? 1 : 2); }
  private gone = false;
  private pose(w: Who, dt: number, t: number): void {
    // 0 = in front, 1 = waiting behind.
    const b = w === 'hero' ? this.k : 1 - this.k, q = b * b * (3 - 2 * b), side = w === 'hero' ? -1 : 1, mine = w === this.who, moving = b > 0.02 && b < 0.98;
    const e: Entity = { id: 1, kind: 'npc', archetype: w, name: '', x: AT.x + q * 1.25 * -side + Math.sin(q * Math.PI) * 0.5 * side, z: AT.z + q * 1.7, yaw: FACE + (mine ? this.spin : -0.35 * -side * q), speed: moving ? 1.3 : 0, strafe: 0, hp: 1, maxHp: 1, alive: true, radius: 0.4, phase: 1, dual: false, armed: false, action: { name: moving ? 'move' : 'idle', t: this.clock, dur: 1e3, seq: moving ? 2 : 1 } };
    this.bodies[w].sync(e, dt, t);
  }
  update(dt: number, t: number): void {
    this.clock += dt; this.hold -= dt; this.spin = damp(this.spin, this.turn, 9, dt);
    this.k = Math.max(0, Math.min(1, this.k + (this.who === 'hero' ? -dt : dt) / 1.1)); this.near = damp(this.near, this.hold > 0 ? 1 : 0, 4, dt);
    this.pose('hero', dt, t); this.pose('vanguard', dt, t);
    // The panel covers the right side, so the figure stands left of the middle of the picture.
    const g = this.cam.getEngine(), wide = g.getRenderWidth() / Math.max(1, g.getRenderHeight()), n = this.near, d = (3.75 + (1.3 - 3.75) * n) * Math.max(1, 1.45 / wide), off = d * 0.32 * wide * 0.36, y = AT.y + 0.95 + 0.57 * n;
    this.cam.position.set(AT.x + off, y + 0.12 - 0.06 * n, AT.z - d); this.cam.setTarget(new Vector3(AT.x + off, y, AT.z)); this.stage.sun.position.set(AT.x + 40, AT.y + 50, AT.z + 40);
  }
  dispose(): void {
    this.gone = true; this.panel.hide(); for (const w of ['hero', 'vanguard'] as Who[]) this.bodies[w].dispose();
    for (const m of this.meshes) { this.stage.shadows.removeShadowCaster(m); const mat = m.material; m.dispose(); mat?.dispose(); } this.cam.dispose(); setGround();
  }
}
/** The one who is not played. */
export { other };
