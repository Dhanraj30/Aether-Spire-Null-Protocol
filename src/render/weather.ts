import { Camera, Constants, Effect, Mesh, Scene, ShaderMaterial, Vector3, Vector4, VertexData } from '@babylonjs/core';
import type { Stage } from './stage';
import { gfx } from './gfx';
import { skyLight } from './skylight';
import { noiseTexture, toonLook, toonWeather } from './toon';
import { worldMaps } from './worldmaps';

export type WeatherKind = 'clear' | 'rain' | 'snow';
/** What is falling right now, 0..1 each. For sound, cloud cover and the like. */
export const weatherNow = { rain: 0, snow: 0 };
const goal = { rain: 0, snow: 0, speed: 0.25 };
/**
 * Asks for weather; it arrives over `seconds` (0 = at once). Call it per floor and whenever the weather should change.
 * Ground soaks and dries, and snow builds up and melts, more slowly than the sky changes.
 */
export function setWeather(kind: WeatherKind, amount = 1, seconds = 5): void {
  const a = Math.min(1, Math.max(0, amount)); goal.rain = kind === 'rain' ? a : 0; goal.snow = kind === 'snow' ? a : 0; goal.speed = 1 / Math.max(0.01, seconds);
  if (seconds <= 0) { weatherNow.rain = toonWeather.wet = goal.rain; weatherNow.snow = toonWeather.snow = goal.snow; }
}

const S = Effect.ShadersStore, HEAD = `precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 viewProjection;
uniform vec3 uCam;
uniform vec4 uT;
uniform vec4 topA;
uniform vec4 topB;
uniform vec4 topP;
uniform highp sampler2D topMap;
varying vec2 vU;
varying vec4 vC;
// Height of the first thing below the sky at this spot; far below when unknown.
float topAt(vec3 p){ if(topP.z<.5) return -1e4; vec4 P=vec4(p,1.); vec2 s=vec2(dot(topA,P),dot(topB,P)); if(abs(s.x-.5)>.49||abs(s.y-.5)>.49) return -1e4; return topP.x-textureLod(topMap,s,0.).r*topP.y; }`;
// Each drop is a thin quad inside a box that travels with the camera. Its place is a pure function of time, so nothing is stored.
S['wxRainVertexShader'] = `${HEAD}
void main(){
  vec3 s=position; float farL=step(.62,fract(s.y*7.31+s.x*3.7)); vec3 B=mix(vec3(15.,11.,15.),vec3(44.,20.,44.),farL); float sp=mix(13.,11.,farL)*(.85+.3*fract(s.x*31.7)); vec3 vel=normalize(vec3(uT.y,-1.,uT.z))*sp;
  vec3 q=fract(s+(vel*uT.x-uCam)/B); vec3 p=(q-.5)*B+uCam; vec3 toC=uCam-p; float d=length(toC); vec3 ax=vel/sp; vec3 side=normalize(cross(ax,toC));
  float len=mix(.42,1.1,farL), w=max(.0042,d*.00062); float a=step(fract(s.z*17.3+s.x*5.1),uT.w)*step(topAt(p)-.05,p.y); a*=smoothstep(.7,2.2,d)*mix(.34,.17,farL)*(1.-smoothstep(.42,.5,max(abs(q.x-.5),abs(q.z-.5))));
  p+=ax*uv.y*len*.5+side*uv.x*w; vU=uv; vC=vec4(1.,1.,1.,a); gl_Position=a>0.?viewProjection*vec4(p,1.):vec4(2.,2.,2.,1.); }`;
S['wxRainFragmentShader'] = `precision highp float;
varying vec2 vU;
varying vec4 vC;
uniform vec3 uCol;
void main(){ float a=vC.a*(1.-vU.x*vU.x)*(.35+.65*smoothstep(-1.,1.,vU.y))*(1.-smoothstep(.75,1.,abs(vU.y))); gl_FragColor=vec4(uCol*a,a*.6); }`;
// Little crowns where drops land. The height comes from the picture taken from above, so they sit on roofs and walls too.
S['wxSplashVertexShader'] = `${HEAD}
uniform vec3 uRight;
void main(){
  vec3 s=position; float cyc=uT.x*(2.1+s.y)+s.x*31.; float k=floor(cyc), f=fract(cyc); vec2 r=fract(sin(vec2(dot(vec2(s.x+k*.137,s.z),vec2(127.1,311.7)),dot(vec2(s.z-k*.091,s.x),vec2(269.5,183.3))))*43758.5453);
  vec3 p=vec3(uCam.x+(r.x-.5)*24.,uCam.y,uCam.z+(r.y-.5)*24.); float y=topAt(p); float d=distance(p.xz,uCam.xz); float a=step(s.z,uT.w)*step(abs(y-uCam.y),9.)*(1.-smoothstep(8.,12.,d))*smoothstep(.6,1.6,d);
  float z=.035+.05*f; p.y=y+.012+(uv.y*.5+.5)*z*1.1; p+=uRight*uv.x*z; vU=uv; vC=vec4(f,0.,0.,a); gl_Position=a>0.?viewProjection*vec4(p,1.):vec4(2.,2.,2.,1.); }`;
S['wxSplashFragmentShader'] = `precision highp float;
varying vec2 vU;
varying vec4 vC;
uniform vec3 uCol;
void main(){ float f=vC.x; vec2 q=vec2(vU.x,(vU.y+1.)*.5); float ring=1.-smoothstep(0.,.16,abs(length(vec2(q.x,(q.y-.06)*3.2))-.25-.7*f)); float jet=0.; for(int i=-1;i<2;i++){ vec2 c=vec2(float(i)*(.25+.5*f),.15+1.9*f*(1.-f)*(1.-.25*abs(float(i)))); jet+=1.-smoothstep(.03,.13,length((q-c)*vec2(1.,.8))); }
  float a=vC.a*(ring*.55+jet*.8)*(1.-f)*(1.-f); if(a<.01) discard; gl_FragColor=vec4(uCol*a,a*.5); }`;
S['wxSnowVertexShader'] = `${HEAD}
uniform vec3 uRight;
uniform vec3 uUp;
void main(){
  vec3 s=position; vec3 B=vec3(22.,12.,22.); float sp=.75+.7*fract(s.x*31.7); float ph=s.x*61.+s.z*37.; vec3 off=vec3(uT.y*uT.x*1.4+sin(uT.x*.8+ph)*.5+sin(uT.x*.23+ph*.3)*1.2,-sp*uT.x,uT.z*uT.x*1.4+cos(uT.x*.65+ph*1.3)*.5);
  vec3 q=fract(s+(off-uCam)/B); vec3 p=(q-.5)*B+uCam; float d=distance(p,uCam); float z=max(.011+.016*fract(s.z*13.1),d*.0011);
  float a=step(fract(s.z*17.3+s.x*5.1),uT.w)*step(topAt(p),p.y)*smoothstep(.5,1.6,d)*(1.-smoothstep(.40,.5,max(abs(q.x-.5),abs(q.z-.5))));
  p+=uRight*uv.x*z+uUp*uv.y*z; vU=uv; vC=vec4(d,0.,0.,a*.9); gl_Position=a>0.?viewProjection*vec4(p,1.):vec4(2.,2.,2.,1.); }`;
S['wxSnowFragmentShader'] = `precision highp float;
varying vec2 vU;
varying vec4 vC;
uniform vec3 uCol;
void main(){ float a=vC.a*(1.-smoothstep(.25,1.,dot(vU,vU))); if(a<.01) discard; gl_FragColor=vec4(uCol*a,a); }`;

function quads(scene: Scene, name: string, n: number, seed: number): Mesh {
  const p = new Float32Array(n * 12), u = new Float32Array(n * 8), ix = new Uint32Array(n * 6); let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < n; k++) { const q = [r(), r(), r()]; for (let j = 0; j < 4; j++) { p.set(q, (k * 4 + j) * 3); u.set([j === 1 || j === 2 ? 1 : -1, j > 1 ? 1 : -1], (k * 4 + j) * 2); } ix.set([k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3], k * 6); }
  const m = new Mesh(name, scene), d = new VertexData(); d.positions = p; d.uvs = u; d.indices = ix; d.applyToMesh(m); m.isPickable = false; m.alwaysSelectAsActiveMesh = true; m.alphaIndex = 900; m.setEnabled(false); return m;
}
/** Draws what falls and moves the shared numbers that surfaces, sky and grade read. Two draw calls in rain, one in snow, none when clear. */
export class Weather {
  private parts: { mesh: Mesh; mat: ShaderMaterial; kind: 'rain' | 'snow' }[] = []; private right = new Vector3(); private up = new Vector3(); private col = new Vector3(); private time = 0;
  constructor(private stage: Stage, private camera: Camera) {}
  private build(): void {
    const { scene } = this.stage, mk = (name: string, n: number, kind: 'rain' | 'snow') => {
      const mat = new ShaderMaterial(name, scene, name, { attributes: ['position', 'uv'], uniforms: ['viewProjection', 'uCam', 'uT', 'topA', 'topB', 'topP', 'uRight', 'uUp', 'uCol'], samplers: ['topMap'], needAlphaBlending: true });
      mat.alphaMode = Constants.ALPHA_PREMULTIPLIED; mat.backFaceCulling = false; mat.disableDepthWrite = true; const mesh = quads(scene, name, n, 7 + this.parts.length * 13); mesh.material = mat; this.parts.push({ mesh, mat, kind });
    };
    mk('wxRain', 5200, 'rain'); mk('wxSplash', 520, 'rain'); mk('wxSnow', 4600, 'snow');
  }
  update(dt: number): void {
    const on = gfx.on('weather'), go = (v: number, t: number, k: number) => (v < t ? Math.min(t, v + dt * k) : Math.max(t, v - dt * k)), rain = on ? goal.rain : 0, snow = on ? goal.snow : 0, N = weatherNow, W = toonWeather;
    N.rain = go(N.rain, rain, goal.speed); N.snow = go(N.snow, snow, goal.speed); this.time = (this.time + dt) % 600;
    W.wet = go(W.wet, rain, rain > W.wet ? goal.speed * 0.8 : 0.035); W.snow = go(W.snow, snow, snow > W.snow ? goal.speed * 0.5 : 0.05); W.rain = N.rain; W.fall = N.snow; W.time = this.time;
    if (N.rain + N.snow > 0.004 && !this.parts.length) this.build();
    const cam = this.camera, t = worldMaps.top, ready = !!t.tex?.isReady(), L = toonLook.horizon, K = toonLook.sky;
    for (const p of this.parts) {
      // Under a roof nothing falls, so the whole mesh is switched off.
      const a = (p.kind === 'rain' ? N.rain : N.snow) * skyLight.amount, show = a > 0.004; if (p.mesh.isEnabled() !== show) p.mesh.setEnabled(show); if (!show) continue; const m = p.mat, b = p.kind === 'snow' ? 1.02 : 0.92;
      cam.getDirectionToRef(Vector3.RightReadOnly, this.right); cam.getDirectionToRef(Vector3.UpReadOnly, this.up); this.col.set((L.r * 0.3 + K.r * 0.7) * b, (L.g * 0.3 + K.g * 0.7) * b, (L.b * 0.2 + K.b * 0.8) * b);
      const v = (n: string, x: number, y: number, z: number, w: number) => m.setVector4(n, new Vector4(x, y, z, w));
      m.setVector3('uCam', cam.globalPosition); v('uT', this.time, 0.16, 0.09, a); v('topA', t.a[0], t.a[1], t.a[2], t.a[3]); v('topB', t.b[0], t.b[1], t.b[2], t.b[3]); v('topP', worldMaps.topY, worldMaps.topRange, ready ? 1 : 0, 0);
      m.setTexture('topMap', ready ? t.tex! : noiseTexture(this.stage.scene)); m.setVector3('uRight', this.right); m.setVector3('uUp', this.up); m.setVector3('uCol', this.col);
    }
  }
  dispose(): void { for (const p of this.parts) { p.mesh.dispose(); p.mat.dispose(); } this.parts = []; }
}
