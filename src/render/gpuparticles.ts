import { Camera, Constants, Effect, EffectRenderer, EffectWrapper, Mesh, RenderTargetTexture, ShaderMaterial, Texture, Vector3, Vector4, VertexData } from '@babylonjs/core';
import type { Stage } from './stage';
import { gfx } from './gfx';
import { skyLight } from './skylight';
import { toonLook } from './toon';

/** How much of each hangs in the air, 0..1 each. They share one pool, so together they should stay near 1. */
export interface Air { dust: number; embers: number; leaves: number }
const S = Effect.ShadersStore;
// One texel per particle in the lower half (place, life) and one in the upper half (speed, kind). Every frame a full-screen pass
// reads both and writes the next state into the twin picture: wind, eddies, weight, and the wake of whoever runs through.
S['airStepFragmentShader'] = `precision highp float;
varying vec2 vUV;
uniform highp sampler2D was;
uniform vec4 uSize;
uniform vec4 uT;
uniform vec3 uCam;
uniform vec4 uMix;
uniform vec4 uWake;
uniform vec4 uPush;
float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 eddy(vec3 p,float t){ p*=.55; return vec3(sin(p.y*1.7+t*.7)+cos(p.z*1.3-t*.5),sin(p.z*1.9+t*.6)*.6+cos(p.x*1.5+t*.4)*.6,sin(p.x*1.6-t*.65)+cos(p.y*1.4+t*.55))*.5; }
void main(){
  ivec2 me=ivec2(gl_FragCoord.xy); int rows=int(uSize.y); bool speed=me.y>=rows; ivec2 id=ivec2(me.x,speed?me.y-rows:me.y); vec4 P=texelFetch(was,id,0), V=texelFetch(was,id+ivec2(0,rows),0); vec2 s=vec2(id)+.5; float dt=uT.y;
  vec3 away=P.xyz-uCam; bool gone=uT.z<.5||P.w<=0.||abs(away.x)>17.||abs(away.z)>17.||abs(away.y)>10.;
  if(gone){
    float a=h1(s+uT.x*7.13),b=h1(s*1.7+uT.x*3.7+11.),c=h1(s*2.3+uT.x*5.1+23.),k=h1(s*3.1+uT.x*1.9+5.); float kind=k<uMix.x?0.:k<uMix.y?1.:k<uMix.z?2.:3.;
    vec3 p=uCam+vec3((a-.5)*30.,0.,(b-.5)*30.); p.y=kind==1.?uT.w+c*1.2:kind==2.?uT.w+2.5+c*6.:uT.w+.1+c*c*6.;
    gl_FragColor=speed?vec4(0.,kind==1.?.5:0.,0.,kind+.5):vec4(p,uT.z<.5?h1(s+3.):1.); return; }
  float kind=floor(V.w); vec3 v=V.xyz; vec3 air=vec3(uPush.x,0.,uPush.y)*(.55+.45*sin(uT.x*.5+P.x*.12+P.z*.09))+eddy(P.xyz,uT.x)*(kind==2.?.75:.42);
  vec3 d=P.xyz-uWake.xyz; d.y*=.6; float near=(1.-smoothstep(.2,1.7,length(d)))*uWake.w; air+=normalize(d+vec3(0.,.35,.01))*near*1.1+vec3(uPush.z,.25,uPush.w)*near*.55+cross(vec3(0.,1.,0.),d)*near*.7;
  float weight=kind==0.?-.03:kind==1.?.95:-.85; float grip=kind==2.?2.2:3.; vec3 want=air+vec3(0.,weight,0.);
  if(kind==2.&&P.y<uT.w+.05){ want=air*vec3(.35,0.,.35)+vec3(0.,near*2.5,0.); grip=5.; }
  v+=(want-v)*(1.-exp(-grip*dt)); float life=P.w-dt*(kind==1.?.30:kind==2.?.085:.11)*(.7+.6*h1(s));
  gl_FragColor=speed?vec4(v,V.w):vec4(P.x+v.x*dt,max(P.y+v.y*dt,uT.w+.02),P.z+v.z*dt,life); }`;
S['airDrawVertexShader'] = `precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 viewProjection;
uniform highp sampler2D now;
uniform vec4 uSize;
uniform vec3 uCam;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec4 uSun;
uniform float uTime;
varying vec2 vU;
varying vec4 vC;
varying float vKind;
float hh(float n){ return fract(sin(n)*43758.5453); }
void main(){
  ivec2 id=ivec2(position.xy+.5); vec4 P=texelFetch(now,id,0), V=texelFetch(now,id+ivec2(0,int(uSize.y)),0); vKind=floor(V.w); vU=uv; float r=hh(position.x*7.1+position.y*3.3), fade=smoothstep(0.,.12,P.w)*(1.-smoothstep(.88,1.,P.w)); vec3 to=P.xyz-uCam; float dist=length(to); fade*=smoothstep(.6,1.6,dist)*(1.-smoothstep(12.,16.,dist));
  vec3 X=uRight,Y=uUp; float z=0.; float look=max(dot(to/max(dist,.01),uSun.xyz),0.); vC=vec4(0.);
  if(vKind<.5){ z=.008+.010*r; float glint=.35+.65*pow(.5+.5*sin(uTime*(1.+r*2.)+r*40.),4.); vC=vec4(1.,1.,1.,(.30+.75*look*look)*glint*uSun.w); }
  else if(vKind<1.5){ z=.008+.010*r; vec3 ax=normalize(V.xyz+vec3(0.,.001,0.)); Y=ax*1.7; X=normalize(cross(ax,to)); vC=vec4(2.1,.75+.35*r,.18,.9*(.6+.4*sin(uTime*(7.+r*9.)+r*50.))); }
  else if(vKind<2.5){ z=.045+.035*r; float a=uTime*(1.2+r*2.4)+r*40., b=a*.7+r*9.; if(abs(V.y)<.06){ a=r*40.; b=1.57; } X=vec3(cos(a),sin(a)*sin(b)*.7,sin(a)); Y=normalize(cross(X,vec3(sin(b),cos(b),.4))); vC=vec4(mix(vec3(.80,.50,.14),vec3(.50,.62,.18),step(.55,r))*(.62+.5*abs(dot(normalize(cross(X,Y)),uSun.xyz))+look*.4),.95); }
  if(vKind>1.5&&vKind<2.5) fade*=smoothstep(1.4,2.8,dist);
  z=max(z,dist*(vKind<1.5?.0014:0.)); vC.a*=fade; vec3 p=P.xyz+(X*uv.x+Y*uv.y)*z; gl_Position=vC.a>.004?viewProjection*vec4(p,1.):vec4(2.,2.,2.,1.); }`;
S['airDrawFragmentShader'] = `precision highp float;
varying vec2 vU;
varying vec4 vC;
varying float vKind;
uniform vec3 uCol;
void main(){ float a; vec3 c=vC.rgb; if(vKind>1.5){ float w=.62*(1.-vU.y*vU.y)*(1.+.25*vU.y); float e=abs(vU.x); if(e>w) discard; c*=1.-.3*(1.-smoothstep(0.,.08,e))+.12*vU.x; a=vC.a; gl_FragColor=vec4(c*a,a); return; }
  float r=dot(vU,vU); a=vC.a*(1.-smoothstep(0.,1.,r)); if(a<.004) discard; if(vKind<.5){ gl_FragColor=vec4(uCol*a,a*.25); return; } gl_FragColor=vec4(c*a*(2.-smoothstep(0.,.4,r)),a*.35); }`;

/** Dust, embers and falling leaves around the camera, simulated on the graphics chip: one small pass and one draw call. */
export class AirParticles {
  readonly amount: Air = { dust: 0, embers: 0, leaves: 0 }; wind = { x: 0.7, z: 0.35 };
  private rt: RenderTargetTexture[] = []; private now = 0; private renderer: EffectRenderer | null = null; private step: EffectWrapper | null = null; private mesh: Mesh | null = null; private mat: ShaderMaterial | null = null; private rows = 0; private born = 0; private time = 0;
  private right = new Vector3(); private up = new Vector3(); private col = new Vector3(); private hero = new Vector3(); private go = new Vector3(); private bind: (() => void) | null = null;
  constructor(private stage: Stage, private camera: Camera) {}
  private build(rows: number): void {
    this.dispose(); const { scene, engine } = this.stage, W = 64; this.rows = rows; this.born = 0;
    for (let i = 0; i < 2; i++) this.rt.push(new RenderTargetTexture('air' + i, { width: W, height: rows * 2 }, scene, { generateMipMaps: false, generateDepthBuffer: false, type: Constants.TEXTURETYPE_FLOAT, samplingMode: Texture.NEAREST_SAMPLINGMODE }));
    this.renderer = new EffectRenderer(engine); const e = (this.step = new EffectWrapper({ engine, name: 'airStep', fragmentShader: S['airStepFragmentShader'], uniformNames: ['uSize', 'uT', 'uCam', 'uMix', 'uWake', 'uPush'], samplerNames: ['was'] })); e.onApplyObservable.add(() => this.bind?.());
    const n = W * rows, p = new Float32Array(n * 12), u = new Float32Array(n * 8), ix = new Uint32Array(n * 6);
    for (let k = 0; k < n; k++) { for (let j = 0; j < 4; j++) { p.set([k % W, (k / W) | 0, 0], (k * 4 + j) * 3); u.set([j === 1 || j === 2 ? 1 : -1, j > 1 ? 1 : -1], (k * 4 + j) * 2); } ix.set([k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3], k * 6); }
    const m = (this.mesh = new Mesh('airParticles', scene)), d = new VertexData(); d.positions = p; d.uvs = u; d.indices = ix; d.applyToMesh(m); m.isPickable = false; m.alwaysSelectAsActiveMesh = true; m.alphaIndex = 850;
    const mat = (this.mat = new ShaderMaterial('airDraw', scene, 'airDraw', { attributes: ['position', 'uv'], uniforms: ['viewProjection', 'uSize', 'uCam', 'uRight', 'uUp', 'uSun', 'uTime', 'uCol'], samplers: ['now'], needAlphaBlending: true })); mat.alphaMode = Constants.ALPHA_PREMULTIPLIED; mat.backFaceCulling = false; mat.disableDepthWrite = true; m.material = mat;
  }
  /** hero: who stirs the air; ground: height under them. */
  update(dt: number, hero: Vector3 | null, ground: number): void {
    const lvl = gfx.get('particles'), A = this.amount, total = A.dust + A.embers + A.leaves, rows = lvl > 1 ? 40 : 20, { engine } = this.stage;
    if (!lvl || total < 0.01 || !engine.getCaps().textureFloatRender) { this.mesh?.setEnabled(false); return; }
    if (this.rows !== rows) this.build(rows); const e = this.step!, m = this.mat!; if (!e.effect.isReady()) { this.mesh!.setEnabled(false); return; } this.mesh!.setEnabled(true); this.time = (this.time + dt) % 500;
    const from = this.rt[this.now], to = this.rt[1 - this.now], cam = this.camera, c = cam.globalPosition; if (hero) { const k = 1 / Math.max(dt, 0.004); this.go.set((hero.x - this.hero.x) * k, 0, (hero.z - this.hero.z) * k); if (this.go.length() > 30) this.go.setAll(0); this.hero.copyFrom(hero); }
    const f = Math.max(1, total), a = A.dust / f, b = a + A.embers / f, l = b + A.leaves * skyLight.amount / f, run = Math.min(1.6, this.go.length() / 5), sm = Math.min(dt, 0.05);
    this.bind = () => { const x = e.effect; x.setTexture('was', from); x.setFloat4('uSize', 64, rows, 0, 0); x.setFloat4('uT', this.time, sm, this.born, ground); x.setVector3('uCam', c); x.setFloat4('uMix', a, b, l, 0); x.setFloat4('uWake', this.hero.x, ground + 0.8, this.hero.z, run); x.setFloat4('uPush', this.wind.x, this.wind.z, this.go.x, this.go.z); };
    this.renderer!.render(e, to); engine.wipeCaches(true); this.now = 1 - this.now; this.born = 1;
    const L = this.stage.sun, s = L.direction, sl = s.length() || 1; cam.getDirectionToRef(Vector3.RightReadOnly, this.right); cam.getDirectionToRef(Vector3.UpReadOnly, this.up); this.col.set(L.diffuse.r * 0.8 + toonLook.sky.r * 0.2, L.diffuse.g * 0.8 + toonLook.sky.g * 0.2, L.diffuse.b * 0.8 + toonLook.sky.b * 0.2);
    m.setTexture('now', to); m.setVector4('uSize', new Vector4(64, rows, 0, 0)); m.setVector3('uCam', c); m.setVector3('uRight', this.right); m.setVector3('uUp', this.up); m.setVector4('uSun', new Vector4(-s.x / sl, -s.y / sl, -s.z / sl, Math.min(1, L.intensity) * (0.4 + 0.6 * skyLight.amount))); m.setFloat('uTime', this.time); m.setVector3('uCol', this.col);
  }
  dispose(): void { this.rt.forEach((t) => t.dispose()); this.rt = []; this.renderer?.dispose(); this.step?.dispose(); this.mesh?.dispose(); this.mat?.dispose(); this.renderer = null; this.step = null; this.mesh = null; this.mat = null; this.rows = 0; }
}
