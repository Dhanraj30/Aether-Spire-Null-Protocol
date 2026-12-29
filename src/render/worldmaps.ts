import { BaseTexture, Camera, Constants, DepthRenderer, FreeCamera, Matrix, Scene, ShaderMaterial, StandardMaterial, Texture, Vector3, type AbstractMesh, type RenderTargetTexture } from '@babylonjs/core';
import type { Stage } from './stage';

/** What the toon shader needs to look things up in a map: world position to (u, v, depth) as three rows. */
export interface MapView { tex: BaseTexture | null; a: Float32Array; b: Float32Array; c: Float32Array; size: number }
const view = (): MapView => ({ tex: null, a: new Float32Array(4), b: new Float32Array(4), c: new Float32Array(4), size: 1 });
/** far: seen from the sun, for shadows beyond the cascades. top: seen from above, for what rain and snow can reach. */
export const worldMaps = { far: view(), top: view(), /** World height of the camera above the top map and its range. */ topY: 0, topRange: 1 };

const DEPTH = 1000;
/**
 * A picture of the depth of everything that stands still, drawn once by a straight-on camera and kept.
 * It is drawn again only when the player has walked on, the sun has turned or the floor has changed.
 */
class StillMap {
  readonly cam: FreeCamera; private depth: DepthRenderer; private map: RenderTargetTexture; private at = new Vector3(1e9, 0, 0); private dir = new Vector3(); private m = new Matrix();
  constructor(private scene: Scene, name: string, size: number, private half: number, private out: MapView, private skip: (m: AbstractMesh) => boolean) {
    const c = (this.cam = new FreeCamera(name, Vector3.Zero(), scene, false)); c.mode = Camera.ORTHOGRAPHIC_CAMERA; c.minZ = 0; c.maxZ = DEPTH; c.inputs.clear();
    c.orthoLeft = c.orthoBottom = -half; c.orthoRight = c.orthoTop = half;
    this.depth = new DepthRenderer(scene, Constants.TEXTURETYPE_FLOAT, c, true, Texture.NEAREST_SAMPLINGMODE); this.map = this.depth.getDepthMap(); this.map.resize(size); this.map.refreshRate = 0; out.size = size;
    this.map.renderListPredicate = (m) => m.isEnabled() && !m.skeleton && !m.infiniteDistance && !!m.material && !(m.material instanceof ShaderMaterial) && m.material.alpha === 1 && m.name !== 'zone' && !this.skip(m);
  }
  /** True when a new picture was asked for. */
  update(p: Vector3, dir: Vector3, force: boolean): boolean {
    if (!force && Math.hypot(p.x - this.at.x, p.z - this.at.z) < this.half * 0.2 && Vector3.Dot(dir, this.dir) > 0.9995) return false;
    this.at.copyFrom(p); this.dir.copyFrom(dir); const c = this.cam; c.position.copyFrom(dir).scaleInPlace(-DEPTH / 2).addInPlace(p);
    c.upVector.set(0, Math.abs(dir.y) > 0.99 ? 0 : 1, Math.abs(dir.y) > 0.99 ? 1 : 0); c.setTarget(p);
    // Whole-texel steps keep far shadows from crawling when the map moves.
    c.computeWorldMatrix(); c.getViewMatrix().multiplyToRef(c.getProjectionMatrix(true), this.m); const e = this.m.m, o = this.out, half = this.scene.getEngine().isNDCHalfZRange;
    for (const [row, k] of [[o.a, 0], [o.b, 1], [o.c, 2]] as const) for (let i = 0; i < 4; i++) row[i] = k === 2 && half ? e[i * 4 + k] : e[i * 4 + k] * 0.5 + (i === 3 ? 0.5 : 0);
    if (!this.scene.customRenderTargets.includes(this.map)) this.scene.customRenderTargets.push(this.map);
    this.map.resetRefreshCounter(); o.tex = this.map; return true;
  }
  dispose(): void { const l = this.scene.customRenderTargets, i = l.indexOf(this.map); if (i >= 0) l.splice(i, 1); this.out.tex = null; this.depth.dispose(); this.cam.dispose(); }
}

/** Owns both maps. Call update once per frame with the player's place; it does nothing on almost every frame. */
export class WorldMaps {
  private far: StillMap | null = null; private top: StillMap | null = null; private meshes = -1; private calm = 0; private stale = 0; private down = new Vector3(0, -1, 0); private sun = new Vector3();
  constructor(private stage: Stage) {}
  update(p: Vector3, dt: number, wantFar: boolean, wantTop: boolean): void {
    const { scene } = this.stage, n = scene.meshes.length;
    // A floor is being built: wait until its meshes stop arriving, then draw twice (textures may still be loading).
    if (Math.abs(n - this.meshes) > 6) { this.meshes = n; this.calm = 0; this.stale = 2; }
    this.calm += dt; const force = this.stale > 0 && this.calm > (this.stale === 2 ? 0.25 : 2.5); if (force) this.stale--;
    if (wantFar && !this.far) this.far = new StillMap(scene, 'farShade', 2048, 230, worldMaps.far, (m) => /^cit-|grass|flower|reed|halo/i.test(m.material!.name));
    if (!wantFar && this.far) { this.far.dispose(); this.far = null; }
    if (wantTop && !this.top) this.top = new StillMap(scene, 'topCover', 1024, 48, worldMaps.top, (m) => /^cit-|grass|flower|reed|shadowHull/i.test(m.material!.name) || (m.material as StandardMaterial).disableLighting);
    if (!wantTop && this.top) { this.top.dispose(); this.top = null; }
    this.sun.copyFrom(this.stage.sun.direction).normalize();
    const drew = this.far?.update(p, this.sun, force);
    if (this.top && (!drew || force) && this.top.update(p, this.down, force)) { worldMaps.topY = this.top.cam.position.y; worldMaps.topRange = DEPTH; }
  }
  dispose(): void { this.far?.dispose(); this.top?.dispose(); this.far = this.top = null; }
}
