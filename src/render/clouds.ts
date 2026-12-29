import { Constants, Effect, EffectRenderer, EffectWrapper, RawTexture3D, RenderTargetTexture, Scene, Texture, Vector3 } from '@babylonjs/core';
import { gfx } from './gfx';

const S = Effect.ShadersStore;
/** Direction <-> place in the panorama: all round in u, horizon to zenith in v with more room low down. */
export const PANO_FN = `vec2 panoUV(vec3 d){ return vec2(atan(d.x,d.z)*.15915494+.5,sqrt(clamp(d.y,0.,1.))); }`;
// Clouds are marched through a small 3D noise. What is stored is not a colour but how lit, how deep and how thick:
// the sky shader paints them with its own two tones, so they stay in the palette of the floor.
S['cloudPanoFragmentShader'] = `precision highp float;
precision highp sampler3D;
varying vec2 vUV;
uniform sampler3D vol;
uniform vec4 uC;
uniform vec4 uQ;
uniform vec3 uSunD;
float dens(vec3 p,float h,float fine){
  vec4 w=textureLod(vol,vec3(p.xz*.045+uC.xy*.4,.37),0.); vec4 a=textureLod(vol,vec3(p.xz*.17+uC.xy,p.y*.42),0.);
  float grow=clamp((w.a-.30)*2.2,0.,1.); float top=mix(.30,1.,grow); float prof=smoothstep(0.,.10,h)*(1.-smoothstep(top*.45,top,h));
  float c=clamp(uC.z+(w.a-.5)*.55,0.,1.); float n=a.r*.72+a.g*.28; float v=(n-(1.-c*prof))/max(c,.05);
  if(v<=0.) return 0.; if(fine>.5){ vec4 b=textureLod(vol,p*vec3(.62,.9,.62)+vec3(uC.xy*1.6,0.).xzy,0.); v-=(1.-b.b)*.20*(1.-smoothstep(.25,.7,v)); }
  return clamp(v*3.2,0.,1.); }
void main(){
  float az=(vUV.x-.5)*6.2831853, y=vUV.y*vUV.y; if(y<.012){ gl_FragColor=vec4(0.); return; } float r=sqrt(max(1.-y*y,0.)); vec2 dir=vec2(sin(az),cos(az))*r/(y+.13);
  float n=uQ.x, j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), T=1., lit=0., deep=0., A=0.; float stepLen=min(1.9,.55/(y+.13))/n;
  for(int i=0;i<64;i++){ if(float(i)>=n||T<.02) break; float h=(float(i)+j)/n; vec3 p=vec3(dir.x*(1.+h*.55),h*.55,dir.y*(1.+h*.55)).xyz; float d=dens(p,h,1.); if(d<=0.) continue;
    float s=0.; for(int k=1;k<5;k++){ float l=float(k)*float(k)*.028; vec3 q=p+uSunD*l; float hh=q.y/.55; if(hh>1.) break; s+=dens(q,hh,0.)*.028*(2.*float(k)-1.); }
    float a=1.-exp(-d*stepLen*uQ.y); float beer=exp(-s*9.)*.78+exp(-s*2.2)*.22; lit+=T*a*beer; deep+=T*a*h; A+=T*a; T*=1.-a; }
  float al=smoothstep(.02,.85,A); gl_FragColor=vec4(lit/max(A,.001),deep/max(A,.001),A,al*smoothstep(.012,.07,y)); }`;

let shared: { scene: Scene; tex: RawTexture3D } | null = null;
/** 64^3 tileable noise: r billows broken by fbm, g and b finer billows, a slow fbm. About a tenth of a second, once. */
function volume(scene: Scene): RawTexture3D {
  if (shared?.scene === scene) return shared.tex;
  const N = 64, out = new Uint8Array(N * N * N * 4); let seed = 5; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const worley = (cells: number) => { const pts = Float32Array.from({ length: cells ** 3 * 3 }, R), f = new Float32Array(N * N * N), m = (a: number) => (a + cells) % cells;
    for (let z = 0, o = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o++) { const X = x / N * cells, Y = y / N * cells, Z = z / N * cells, xi = X | 0, yi = Y | 0, zi = Z | 0; let best = 9;
      for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const c = (m(xi + i) + m(yi + j) * cells + m(zi + k) * cells * cells) * 3, a = xi + i + pts[c] - X, b = yi + j + pts[c + 1] - Y, d = zi + k + pts[c + 2] - Z, q = a * a + b * b + d * d; if (q < best) best = q; }
      f[o] = Math.max(0, 1 - Math.sqrt(best)); } return f; };
  const value = (cells: number) => { const g = Float32Array.from({ length: cells ** 3 }, R), f = new Float32Array(N * N * N), s = (t: number) => t * t * (3 - 2 * t), at = (x: number, y: number, z: number) => g[(x % cells) + (y % cells) * cells + (z % cells) * cells * cells];
    for (let z = 0, o = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o++) { const X = x / N * cells, Y = y / N * cells, Z = z / N * cells, i = X | 0, j = Y | 0, k = Z | 0, u = s(X - i), v = s(Y - j), w = s(Z - k), l = (a: number, b: number, t: number) => a + (b - a) * t;
      f[o] = l(l(l(at(i, j, k), at(i + 1, j, k), u), l(at(i, j + 1, k), at(i + 1, j + 1, k), u), v), l(l(at(i, j, k + 1), at(i + 1, j, k + 1), u), l(at(i, j + 1, k + 1), at(i + 1, j + 1, k + 1), u), v), w); } return f; };
  const w1 = worley(4), w2 = worley(8), w3 = worley(14), v1 = value(4), v2 = value(8), v3 = value(16);
  for (let o = 0; o < N * N * N; o++) { const f = v1[o] * 0.55 + v2[o] * 0.3 + v3[o] * 0.15, b = w1[o] * 0.65 + w2[o] * 0.35, c = (x: number) => Math.max(0, Math.min(255, x * 255)); out[o * 4] = c((b * 0.62 + f * 0.38 - 0.18) * 1.45); out[o * 4 + 1] = c(w2[o] * 1.1); out[o * 4 + 2] = c(w3[o] * 1.15); out[o * 4 + 3] = c((f - 0.5) * 1.6 + 0.5); }
  const tex = new RawTexture3D(out, N, N, N, Constants.TEXTUREFORMAT_RGBA, scene, false, false, Texture.TRILINEAR_SAMPLINGMODE); tex.wrapU = tex.wrapV = tex.wrapR = Texture.WRAP_ADDRESSMODE; shared = { scene, tex }; scene.onDisposeObservable.addOnce(() => { shared = null; }); return tex;
}
/** Three panoramas in turn: two are shown, one fading into the other, while the third is painted a narrow strip per frame. */
export class CloudPano {
  a: RenderTargetTexture | null = null; b: RenderTargetTexture | null = null; mix = 0;
  private rt: RenderTargetTexture[] = []; private draw: EffectRenderer | null = null; private fx: EffectWrapper | null = null; private lvl = 0; private strip = 0; private work = 2; private filled = 0; private cover = 0; private time = 0; private bind: (() => void) | null = null;
  constructor(private scene: Scene, private sun: Vector3) {}
  private build(lvl: number): void {
    this.dispose(); this.lvl = lvl; if (!lvl) return; const { scene } = this, engine = scene.getEngine(), W = lvl > 1 ? 3072 : 2048, H = lvl > 1 ? 960 : 640;
    for (let i = 0; i < 3; i++) { const t = new RenderTargetTexture('cloudPano' + i, { width: W, height: H }, scene, { generateMipMaps: false, generateDepthBuffer: false, samplingMode: Texture.BILINEAR_SAMPLINGMODE }); t.wrapU = Texture.WRAP_ADDRESSMODE; t.wrapV = Texture.CLAMP_ADDRESSMODE; this.rt.push(t); }
    this.draw = new EffectRenderer(engine); this.fx = new EffectWrapper({ engine, name: 'cloudPano', fragmentShader: S['cloudPanoFragmentShader'], uniformNames: ['uC', 'uQ', 'uSunD'], samplerNames: ['vol'] }); this.fx.onApplyObservable.add(() => this.bind?.());
  }
  /** cover 0..1. True once there is something to show. */
  update(time: number, cover: number): boolean {
    const lvl = gfx.get('clouds'); if (lvl !== this.lvl) this.build(lvl); if (!lvl || !this.fx) return false; const vol = volume(this.scene); if (!this.fx.effect.isReady() || !vol.isReady()) return false;
    const engine = this.scene.getEngine(), N = 90, strips = this.filled < 2 ? N : 1; if (this.strip === 0) { this.time = time; this.cover = cover; }
    const t = this.rt[this.work], W = t.getRenderWidth(), H = t.getRenderHeight(), x0 = Math.floor(W * this.strip / N), x1 = Math.floor(W * Math.min(N, this.strip + strips) / N);
    this.bind = () => { const e = this.fx!.effect; e.setTexture('vol', vol); e.setFloat4('uC', this.time * 0.0016, this.time * 0.0005, this.cover, 0); e.setFloat4('uQ', lvl > 1 ? 56 : 34, 34, 0, 0); e.setVector3('uSunD', this.sun); };
    engine.enableScissor(x0, 0, x1 - x0, H); this.draw!.render(this.fx, t); engine.disableScissor(); engine.wipeCaches(true); this.strip += strips;
    if (this.strip >= N) { this.strip = 0; if (this.filled < 2) this.filled++; this.a = this.b ?? t; this.b = t; this.work = (this.work + 1) % 3; if (this.filled < 2) { this.a = t; } }
    this.mix = this.strip / N; return this.filled > 0;
  }
  dispose(): void { this.rt.forEach((t) => t.dispose()); this.rt = []; this.draw?.dispose(); this.fx?.dispose(); this.draw = null; this.fx = null; this.a = this.b = null; this.filled = 0; this.strip = 0; this.work = 2; this.lvl = 0; }
}
