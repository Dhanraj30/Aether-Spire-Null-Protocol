import { Camera, Color4, Constants, Effect, Matrix, Node, RawTexture, RenderTargetTexture, ShaderMaterial, Texture, Vector3, VertexBuffer, type AbstractMesh, type Skeleton } from '@babylonjs/core';
import type { Stage } from './stage';
import { gfx } from './gfx';

const S = Effect.ShadersStore;
// Where each vertex is and where it was one frame ago, both seen by today's camera: only the thing's own movement counts,
// never the turning of the view. Sliding past with the camera is taken out as well, whichever of the two is smaller.
S['velVertexShader'] = `precision highp float;
attribute vec3 position;
#include<bonesDeclaration>
uniform mat4 world;
uniform mat4 viewProjection;
uniform mat4 wasWorld;
uniform vec3 camStep;
uniform float hasBones;
uniform highp sampler2D wasBones;
varying vec4 vNow;
varying vec4 vWas;
varying vec4 vRide;
varying float vFree;
uniform vec4 core;
#if NUM_BONE_INFLUENCERS>0
mat4 was(float i){ int o=int(i)*4; return mat4(texelFetch(wasBones,ivec2(o,0),0),texelFetch(wasBones,ivec2(o+1,0),0),texelFetch(wasBones,ivec2(o+2,0),0),texelFetch(wasBones,ivec2(o+3,0),0)); }
#endif
void main(){
  mat4 finalWorld=world; mat4 old=wasWorld;
#if NUM_BONE_INFLUENCERS>0
  if(hasBones>.5){ mat4 b=was(matricesIndices[0])*matricesWeights[0]+was(matricesIndices[1])*matricesWeights[1]+was(matricesIndices[2])*matricesWeights[2]+was(matricesIndices[3])*matricesWeights[3]; old=wasWorld*b; }
#endif
#include<bonesVertex>
  vec4 a=finalWorld*vec4(position,1.); vec4 b0=old*vec4(position,1.);
  if(hasBones<.5) b0=a;
  vNow=viewProjection*a; vWas=viewProjection*b0; vRide=viewProjection*(b0+vec4(camStep,0.)); 
  // core.w > 0: the played character. Head and torso stay sharp; only what reaches out from the body may streak.
  vFree=core.w>0.?smoothstep(core.w,core.w*1.5,distance(a.xz,core.xz)):1.; gl_Position=vNow; }`;
S['velFragmentShader'] = `precision highp float;
varying vec4 vNow;
varying vec4 vWas;
varying vec4 vRide;
varying float vFree;
uniform vec2 shutter;
void main(){ vec2 n=vNow.xy/vNow.w; vec2 a=(n-vWas.xy/vWas.w)*.5, b=(n-vRide.xy/vRide.w)*.5; vec2 v=(dot(a,a)<dot(b,b)?a:b)*shutter.x*vFree;
  // Measured in screen heights: under about 4 of 756 pixels nothing happens, and no smear is longer than 1.5% of the height.
  float l=length(v*vec2(shutter.y,1.)); v*=smoothstep(.0053,.0095,l)*min(1.,.015/max(l,1e-5)); gl_FragColor=vec4(v,vNow.w,1.); }`;

interface Was { bones: RawTexture; world: Matrix; seen: number }
/** Draws the velocity of everything with a skeleton near the camera into a small picture that the final pass smears along. */
export class MotionVectors {
  readonly map: RenderTargetTexture; private mat: ShaderMaterial; private bones = new Map<Skeleton, { tex: RawTexture; n: number }>(); private was = new Map<AbstractMesh, Was>(); private frame = 0;
  private eye = new Vector3(); private step = new Vector3(); private none: RawTexture; private off: () => void; private list: AbstractMesh[] = []; private shutter = 0; private inked: AbstractMesh[] = [];
  /** False when nothing near the camera can move, so the smear can be skipped. */
  active = false;
  /** The played character's root; without it the name is used. */
  hero: Node | null = null;
  constructor(private stage: Stage, private camera: Camera) {
    const { scene, engine } = stage;
    this.map = new RenderTargetTexture('velocity', { ratio: 0.5 } as never, scene, { generateMipMaps: false, type: Constants.TEXTURETYPE_HALF_FLOAT, samplingMode: Texture.NEAREST_SAMPLINGMODE, generateDepthBuffer: true });
    this.map.clearColor = new Color4(0, 0, 0, 0); this.map.renderList = this.list; this.map.activeCamera = camera; this.map.ignoreCameraViewport = true;
    this.none = RawTexture.CreateRGBATexture(new Float32Array(16), 4, 1, scene, false, false, Texture.NEAREST_SAMPLINGMODE, Constants.TEXTURETYPE_FLOAT);
    this.mat = new ShaderMaterial('velocity', scene, 'vel', { attributes: [VertexBuffer.PositionKind], uniforms: ['world', 'viewProjection', 'wasWorld', 'camStep', 'hasBones', 'shutter', 'core'], samplers: ['wasBones'] });
    this.mat.backFaceCulling = false;
    this.mat.onBindObservable.add((m) => { const e = this.mat.getEffect(), w = m && this.was.get(m as AbstractMesh); if (!e || !m) return; const ok = this.fresh(m as AbstractMesh, w), hero = this.heroOf(m as AbstractMesh); e.setFloat('hasBones', ok ? 1 : 0); e.setTexture('wasBones', ok ? w!.bones : this.none); e.setMatrix('wasWorld', ok ? w!.world : m.getWorldMatrix()); e.setVector3('camStep', this.step); e.setFloat2('shutter', this.shutter, this.stage.engine.getRenderWidth() / this.stage.engine.getRenderHeight()); e.setFloat4('core', hero?.x ?? 0, 0, hero?.z ?? 0, hero ? 0.42 : 0); });
    // Ink outlines would be drawn into this picture too, as colour.
    this.map.onBeforeRenderObservable.add(() => { this.inked.length = 0; for (const m of this.list) if (m.renderOutline) { this.inked.push(m); m.renderOutline = false; } });
    this.map.onAfterRenderObservable.add(() => { for (const m of this.inked) m.renderOutline = true; });
    const after = scene.onAfterRenderObservable.add(() => this.remember()); this.off = () => scene.onAfterRenderObservable.remove(after); void engine;
  }
  /** No history for an actor that was just made, shown again or moved by a jump: it must not streak across the screen. */
  private fresh(m: AbstractMesh, w: Was | undefined): boolean {
    if (!w || w.seen !== this.frame - 1) return false; const a = m.getWorldMatrix().m, b = w.world.m; return Math.hypot(a[12] - b[12], a[13] - b[13], a[14] - b[14]) < 0.25 + 30 * this.dt;
  }
  private heroOf(m: AbstractMesh): Vector3 | null { let n: Node = m; while (n.parent) n = n.parent; return n === this.hero || (!this.hero && /hero/i.test(n.name)) ? m.getAbsolutePosition() : null; }
  private dt = 0;
  /** Before the frame is drawn: choose who takes part. */
  update(dt: number): void {
    this.dt = dt;
    const { scene } = this.stage, c = this.camera.globalPosition, far = gfx.get('motionblur') > 1 ? 30 : 20; this.list.length = 0; this.step.copyFrom(c).subtractInPlace(this.eye); this.eye.copyFrom(c); if (this.step.lengthSquared() > 4) this.step.setAll(0);
    // Half of a 1/60 s exposure, whatever the frame rate.
    this.shutter = dt > 1e-4 ? Math.min(1.2, 0.0095 / dt) : 0;
    for (const m of scene.meshes) { if (!m.skeleton || !m.isEnabled() || !m.isVisible || !m.material || /outline|shade|hair|face|eye|head/i.test(m.name)) continue; const p = m.getAbsolutePosition(), dx = p.x - c.x, dz = p.z - c.z; if (dx * dx + dz * dz < far * far) this.list.push(m); }
    this.active = this.list.length > 0 && this.shutter > 0; for (const m of this.list) if (this.map.renderList && !(m as { _gfxVel?: boolean })._gfxVel) { (m as { _gfxVel?: boolean })._gfxVel = true; this.map.setMaterialForRendering(m, this.mat); }
    const l = scene.customRenderTargets, i = l.indexOf(this.map); if (this.active && i < 0) l.push(this.map); else if (!this.active && i >= 0) l.splice(i, 1);
  }
  private remember(): void {
    const scene = this.stage.scene;
    for (const m of this.list) {
      const s = m.skeleton; if (!s || m.isDisposed()) continue; const d = s.getTransformMatrices(m); if (!d) continue; const data = d as Float32Array, n = data.length / 4; let b = this.bones.get(s);
      if (!b || b.n !== n) { b?.tex.dispose(); b = { tex: RawTexture.CreateRGBATexture(data, n, 1, scene, false, false, Texture.NEAREST_SAMPLINGMODE, Constants.TEXTURETYPE_FLOAT), n }; this.bones.set(s, b); } else if (this.last.get(s) !== this.frame) b.tex.update(data);
      this.last.set(s, this.frame); const w = this.was.get(m) ?? { bones: b.tex, world: new Matrix(), seen: 0 }; w.bones = b.tex; w.world.copyFrom(m.getWorldMatrix()); w.seen = this.frame; this.was.set(m, w);
    }
    if (this.frame % 600 === 0) { for (const m of this.was.keys()) if (m.isDisposed()) this.was.delete(m); for (const [s, b] of this.bones) if (!scene.skeletons.includes(s)) { b.tex.dispose(); this.bones.delete(s); } }
    this.frame++;
  }
  private last = new WeakMap<Skeleton, number>();
  dispose(): void { this.off(); const l = this.stage.scene.customRenderTargets, i = l.indexOf(this.map); if (i >= 0) l.splice(i, 1); for (const m of this.stage.scene.meshes) if ((m as { _gfxVel?: boolean })._gfxVel) { (m as { _gfxVel?: boolean })._gfxVel = false; this.map.setMaterialForRendering(m, undefined); } this.map.dispose(); this.mat.dispose(); this.none.dispose(); for (const b of this.bones.values()) b.tex.dispose(); this.bones.clear(); this.was.clear(); }
}
