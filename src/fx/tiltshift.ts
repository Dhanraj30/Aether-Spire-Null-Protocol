import { Constants, Effect, Matrix, Mesh, PostProcess, RenderTargetTexture, ShaderMaterial, Texture, Vector3, Viewport } from '@babylonjs/core';
import type { AbstractMesh, Camera, InternalTexture } from '@babylonjs/core';
import { diorama } from '../core/diorama';
import type { Stage } from '../render/stage';

/**
 * The look of a photographed miniature. Three passes at the very end of the picture chain, on the camera only while the view is on:
 * how blurred each pixel is (height in the picture mixed with real distance, minus what must stay sharp), then blur across and down.
 */
// band: middle, half width, share of true distance, amount. keep: effects, water, focus distance. look: saturation, contrast, vignette, warmth.
const S = Effect.ShadersStore;
S['tiltAmountFragmentShader'] = `precision highp float;
varying vec2 vUV; uniform sampler2D textureSampler; uniform vec4 band; uniform vec4 keep;
#ifdef DEPTH
uniform highp sampler2D depthTex; uniform vec2 lens;
#endif
uniform sampler2D fxTex; uniform highp sampler2D waterTex;
void main(){
  float a=smoothstep(0.,.42,abs(vUV.y-band.x)-band.y), z=1e6;
#ifdef DEPTH
  z=lens.x*lens.y/(lens.y-texture2D(depthTex,vUV).r*(lens.y-lens.x)); float off=abs(z-keep.z)/keep.z; a=mix(a,smoothstep(.09,.55,off),band.z);
#endif
  // Effects and numbers are soft at the rim. Water counts only where nothing stands in front of it.
  if(keep.x>0.){ vec4 f=texture2D(fxTex,vUV); a*=1.-smoothstep(.05,.3,max(f.a,max(f.r,max(f.g,f.b)))); }
  if(keep.y>0.){ float w=texture2D(waterTex,vUV).r; if(w>0.&&w<z*1.01+.1) a=0.; }
  gl_FragColor=vec4(texture2D(textureSampler,vUV).rgb,a*band.w); }`;
S['tiltBlurFragmentShader'] = `precision highp float;
varying vec2 vUV; uniform sampler2D textureSampler; uniform vec2 dir; uniform vec4 look; uniform float last;
void main(){
  vec4 c=texture2D(textureSampler,vUV); vec3 sum=c.rgb; float w=1., r=c.a; vec2 st=dir*r;
  // Bright spots weigh more, so lamps open into soft discs. Sharp pixels give nothing to blurred ones: no halo round the player.
  if(r>.01) for(int i=1;i<=7;i++){ float t=float(i)/7., k=1.-.55*t*t; vec4 a=texture2D(textureSampler,vUV+st*t), b=texture2D(textureSampler,vUV-st*t);
    float wa=k*(1.+1.6*pow(max(a.r,max(a.g,a.b)),4.))*smoothstep(0.,.3,a.a/r), wb=k*(1.+1.6*pow(max(b.r,max(b.g,b.b)),4.))*smoothstep(0.,.3,b.a/r); sum+=a.rgb*wa+b.rgb*wb; w+=wa+wb; }
  c.rgb=sum/w;
  if(last>.5){ float g=dot(c.rgb,vec3(.299,.587,.114)); c.rgb=mix(vec3(g),c.rgb,1.+look.x); c.rgb=clamp(c.rgb,0.,1.); c.rgb=mix(c.rgb,c.rgb*c.rgb*(3.-2.*c.rgb),look.y); c.rgb*=mix(vec3(1.),vec3(1.10,1.02,.84),look.w); vec2 q=vUV-.5; c.rgb*=1.-dot(q,q)*look.z; c.a=1.; }
  gl_FragColor=c; }`;
S['tiltWaterVertexShader'] = `precision highp float; attribute vec3 position; uniform mat4 worldViewProjection; varying float vZ; void main(){ gl_Position=worldViewProjection*vec4(position,1.); vZ=gl_Position.w; }`;
S['tiltWaterFragmentShader'] = `precision highp float; varying float vZ; void main(){ gl_FragColor=vec4(vZ,0.,0.,1.); }`;

/** Drawn as effects: everything of fx/, dust and leaves, rain and snow. */
const FX = /^(fx|airParticles|wx)/i, WATER = /^(lake|brook|f1-brook|falls?\d*$)/i;
const seen = (m: AbstractMesh) => m.isEnabled() && m.isVisible && !!(m.layerMask & 0x0fffffff);

export class TiltShift {
  private pass: PostProcess[] = []; private key = ''; private amount = 0; private mid = 0.5; private focus = 20; private p = new Vector3(); private id = Matrix.Identity(); private vp = new Viewport(0, 0, 1, 1);
  private fx: RenderTargetTexture | null = null; private water: RenderTargetTexture | null = null; private flat: ShaderMaterial | null = null; private lists: [AbstractMesh[], AbstractMesh[]] = [[], []]; private look = 0;
  constructor(private stage: Stage, private camera: Camera) {}
  private get chain(): (PostProcess | null)[] { return (this.camera as unknown as { _postProcesses: (PostProcess | null)[] })._postProcesses; }
  /** Depth of the scene, where the quality level keeps it. */
  private depth(): InternalTexture | null { const f = this.chain.find((q) => q && !this.pass.includes(q)); return (f?.name !== 'fxFinal' && f?.inputTexture?.depthStencilTexture) || null; }

  /** Every frame, after the camera is in place. amount 0 to 1; at: the smoothed point of focus. */
  update(amount: number, at: Vector3): void {
    const L = diorama.look; this.amount = amount; if (amount < 0.02 || !(L.blur || L.saturation || L.contrast || L.vignette || L.warmth)) { if (this.pass.length) this.stop(); return; }
    const cam = this.camera; cam.getViewMatrix(true); cam.getProjectionMatrix(true); this.focus = Math.max(1, Vector3.TransformCoordinatesToRef(at, cam.getViewMatrix(), this.p).z);
    Vector3.ProjectToRef(at, this.id, cam.getTransformationMatrix(), this.vp, this.p); this.mid = Math.max(0.2, Math.min(0.8, 1 - this.p.y));
    const key = this.depth() ? 'depth' : 'flat'; if (this.key !== key) { this.stop(); this.start(key); }
    this.sort(); this.fx!.renderList = L.keepFx ? this.lists[0] : []; this.water!.renderList = L.keepWater && L.blur > 0 ? this.lists[1] : [];
    // The picture chain is rebuilt when the quality changes; these always come last.
    const last = this.chain.filter(Boolean).slice(-3); if (this.pass.some((q, i) => last[i] !== q)) { for (const q of this.pass) cam.detachPostProcess(q); for (const q of this.pass) cam.attachPostProcess(q); }
  }
  /** Places come and go as the player walks, so look again now and then. */
  private sort(): void {
    if (this.look++ % 20) return; const [a, b] = this.lists; a.length = b.length = 0;
    for (const m of this.stage.scene.meshes) if (m instanceof Mesh && m.material) { if (FX.test(m.name)) { if (seen(m)) a.push(m); } else if ((WATER.test(m.name) || WATER.test(m.material.name)) && seen(m)) { b.push(m); this.water!.setMaterialForRendering(m, this.flat!); } }
  }
  private start(key: string): void {
    const { engine, scene } = this.stage, U8 = Constants.TEXTURETYPE_UNSIGNED_BYTE, cam = this.camera; this.key = key; this.look = 0;
    const map = (n: string, ratio: number, type: number) => { const t = new RenderTargetTexture(n, { ratio } as never, scene, { generateMipMaps: false, type, samplingMode: type === U8 ? Texture.BILINEAR_SAMPLINGMODE : Texture.NEAREST_SAMPLINGMODE, generateDepthBuffer: true }); t.clearColor = { r: 0, g: 0, b: 0, a: 0 } as never; t.activeCamera = cam; t.renderList = []; scene.customRenderTargets.push(t); return t; };
    this.fx = map('tiltFx', 0.5, U8); this.water = map('tiltWater', 0.5, Constants.TEXTURETYPE_HALF_FLOAT); this.flat = new ShaderMaterial('tiltWater', scene, 'tiltWater', { attributes: ['position'], uniforms: ['worldViewProjection'] }); this.flat.backFaceCulling = false;
    const mk = (n: string, f: string, u: string[], s: string[], def = '') => new PostProcess(n, f, u, s, 1, cam, Texture.BILINEAR_SAMPLINGMODE, engine, false, def, U8);
    const a = mk('tiltAmount', 'tiltAmount', ['band', 'keep', 'lens'], ['depthTex', 'fxTex', 'waterTex'], key === 'depth' ? '#define DEPTH\n' : '');
    a.onApply = (e) => {
      const L = diorama.look; e.setFloat4('band', this.mid, L.band, L.depth, this.amount); e.setFloat4('keep', this.fx!.renderList!.length ? 1 : 0, this.water!.renderList!.length ? 1 : 0, this.focus, 0);
      e.setTexture('fxTex', this.fx); e.setTexture('waterTex', this.water); if (key === 'depth') { const d = this.depth(); if (d) e._bindTexture('depthTex', d); e.setFloat2('lens', cam.minZ, cam.maxZ); }
    };
    const blur = (down: boolean) => { const p = mk(down ? 'tiltDown' : 'tiltAcross', 'tiltBlur', ['dir', 'look', 'last'], []); p.onApply = (e) => { const L = diorama.look, s = 0.017 * L.blur, k = this.amount; e.setFloat2('dir', down ? 0 : s * p.height / p.width, down ? s : 0); e.setFloat4('look', L.saturation * k, L.contrast * k, L.vignette * k, L.warmth * k); e.setFloat('last', down ? 1 : 0); }; return p; };
    this.pass = [a, blur(false), blur(true)];
  }
  private stop(): void {
    for (const p of this.pass) p.dispose(this.camera); this.pass = []; this.key = ''; this.lists = [[], []];
    const l = this.stage.scene.customRenderTargets; for (const t of [this.fx, this.water]) if (t) { const i = l.indexOf(t); if (i >= 0) l.splice(i, 1); t.dispose(); } this.fx = this.water = null; this.flat?.dispose(); this.flat = null;
  }
}
