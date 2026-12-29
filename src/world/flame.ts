import {
  BaseTexture, Color3, Constants, Material, MaterialDefines, MaterialPluginBase, Matrix, Mesh, Quaternion, Scene, ShaderMaterial, UniformBuffer, Vector3, VertexData,
} from '@babylonjs/core';
import type { Bag, RGB } from './floor22geo';

/** Shared, mutable state behind every effect on the floor. Floors lerp these; bind() pushes them once per frame. */
export interface Mood {
  time: number; flare: number;       // flare: flame height multiplier
  blueIn: Color3; blueOut: Color3;   // magic flame core and edge
  torch: Color3; warm: Color3;       // colours applied to baked lamp light
}
export const newMood = (): Mood => ({ time: 0, flare: 1, blueIn: new Color3(0.86, 0.98, 1), blueOut: new Color3(0.16, 0.5, 1), torch: new Color3(0.45, 0.8, 1.25), warm: new Color3(1.5, 0.85, 0.4) });

/** Adds baked lamp light (the 'torch' attribute written by Geo) and, for polished floors, a masked mirror reflection. */
export class TorchPlugin extends MaterialPluginBase {
  mirror = 0;
  constructor(m: Material, private mood: Mood) { super(m, 'Torch2', 210, { TORCH2: false }); this._enable(true); }
  override prepareDefines(d: MaterialDefines) { (d as any).TORCH2 = true; }
  override getClassName() { return 'TorchPlugin2'; }
  override getAttributes(a: string[]) { a.push('torch'); }
  override getUniforms() {
    return { ubo: [{ name: 't2Cool', size: 4, type: 'vec4' }, { name: 't2Warm', size: 4, type: 'vec4' }], fragment: '#ifdef TORCH2\nuniform vec4 t2Cool; uniform vec4 t2Warm;\n#endif' };
  }
  override bindForSubMesh(u: UniformBuffer) {
    const c = this.mood.torch, w = this.mood.warm;
    u.updateFloat4('t2Cool', c.r, c.g, c.b, this.mood.time); u.updateFloat4('t2Warm', w.r, w.g, w.b, this.mirror);
  }
  override getCustomCode(type: string): Record<string, string> | null {
    if (type === 'vertex') return {
      CUSTOM_VERTEX_DEFINITIONS: '#ifdef TORCH2\nattribute vec2 torch; varying vec2 vTorch;\n#endif',
      CUSTOM_VERTEX_MAIN_END: '#ifdef TORCH2\nvTorch=torch;\n#endif',
    };
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: '#ifdef TORCH2\nvarying vec2 vTorch;\n#endif',
      CUSTOM_FRAGMENT_BEFORE_FOG: `
#ifdef TORCH2
  { float fl=t2Cool.w; vec3 tw=vPositionW*.31; float f1=.92+.08*sin(fl*9.+tw.x*3.+tw.z*2.)*sin(fl*5.3+tw.z*4.), f2=.9+.1*sin(fl*11.+tw.x*2.)*sin(fl*6.1);
  vec2 q=vTorch; q=q*q*(1.6-.6*q)*.45+q*.6;
  color.rgb+=baseColor.rgb*diffuseColor*(t2Cool.rgb*q.x*f1+t2Warm.rgb*q.y*f2);
#ifdef REFLECTION
  float fr=1.-max(dot(normalW,viewDirectionW),0.); color.rgb+=reflectionColor.rgb*t2Warm.w*(.30+.70*fr*fr)*smoothstep(.05,.17,baseColor.b);
#endif
  }
#endif` };
  }
}
/** Wind for thin-instanced plants: bends with height above the instance origin. */
export class WindPlugin extends MaterialPluginBase {
  constructor(m: Material, private mood: Mood, private bend: number, private flutter: number) { super(m, 'Wind2', 205, { WIND2: false }); this._enable(true); }
  override prepareDefines(d: MaterialDefines) { (d as any).WIND2 = true; }
  override getClassName() { return 'WindPlugin2'; }
  override getUniforms() { return { ubo: [{ name: 'wind2', size: 4, type: 'vec4' }], vertex: '#ifdef WIND2\nuniform vec4 wind2;\n#endif' }; }
  override bindForSubMesh(u: UniformBuffer) { u.updateFloat4('wind2', this.mood.time, this.bend, this.flutter, 0); }
  override getCustomCode(type: string): Record<string, string> | null {
    return type !== 'vertex' ? null : {
      CUSTOM_VERTEX_UPDATE_WORLDPOS: `
#ifdef WIND2
  { vec3 o=finalWorld[3].xyz; float h=abs(worldPos.y-o.y), t=wind2.x, ph=dot(o.xz,vec2(.11,.07));
  float gust=.55+.45*sin(t*.45+ph*.8); float b=wind2.y*h*h*gust;
  worldPos.x+=b*sin(t*1.25+ph); worldPos.z+=b*.5*cos(t*.95+ph*1.3);
  float r=length(worldPos.xz-o.xz); worldPos.y+=wind2.z*r*sin(t*2.6+worldPos.x*1.7+worldPos.z*1.3+h*.8); }
#endif` };
  }
}

const HEAD = 'precision highp float; attribute vec3 position; uniform mat4 view; uniform mat4 viewProjection; uniform vec3 uCam; uniform float uT;';
const FOG = 'uniform vec4 uFog; uniform vec3 uCam; uniform float uT; float fogK(vec3 p){ float d=distance(p,uCam)*uFog.w; return exp(-d*d); }';
export const FX_FOG = FOG, FX_HEAD = HEAD;
/** ShaderMaterial with the uniforms every effect here shares. Tracked by the bag, fed by bindFx. */
export function fx(bag: Bag, name: string, vs: string, fs: string, o: { attributes?: string[]; uniforms?: string[]; samplers?: string[]; blend?: 'add' | 'mix' | 'none' } = {}): ShaderMaterial {
  const blend = o.blend ?? 'mix';
  const m = new ShaderMaterial(name, bag.stage.scene, { vertexSource: vs, fragmentSource: fs }, {
    attributes: ['position', ...(o.attributes ?? [])], uniforms: ['world', 'view', 'viewProjection', 'uCam', 'uT', 'uFog', ...(o.uniforms ?? [])], samplers: o.samplers ?? [], needAlphaBlending: blend !== 'none',
  });
  m.alphaMode = blend === 'add' ? Constants.ALPHA_ADD : Constants.ALPHA_COMBINE; m.backFaceCulling = false; if (blend !== 'none') m.disableDepthWrite = true;
  bag.fx.push(bag.add(m)); return m;
}
export function bindFx(bag: Bag, time: number, cam: Vector3) {
  const s = bag.stage.scene, f = s.fogColor;
  for (const m of bag.fx) { m.setFloat('uT', time); m.setVector3('uCam', cam); fogV.set(f.r, f.g, f.b, s.fogDensity); m.setVector4('uFog', fogV as any); }
}
const fogV = { x: 0, y: 0, z: 0, w: 0, set(a: number, b: number, c: number, d: number) { this.x = a; this.y = b; this.z = c; this.w = d; } };

function quad(name: string, scene: Scene, y0: number, y1: number, floor = false): Mesh {
  const m = new Mesh(name, scene), d = new VertexData();
  d.positions = floor ? [-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1] : [-1, y0, 0, 1, y0, 0, 1, y1, 0, -1, y1, 0]; d.uvs = [0, 0, 1, 0, 1, 1, 0, 1]; d.indices = [0, 1, 2, 0, 2, 3]; d.applyToMesh(m); m.isPickable = false; return m;
}
/** Thin-instanced quads with one vec4 of data each. */
function swarm(bag: Bag, m: Mesh, mat: ShaderMaterial, items: { x: number; y: number; z: number; sx: number; sy: number; ry?: number; d: [number, number, number, number] }[]): Mesh {
  const n = items.length, mx = new Float32Array(n * 16), dt = new Float32Array(n * 4), t = new Matrix(), q = new Quaternion(), s = new Vector3(), p = new Vector3();
  items.forEach((i, k) => { s.set(i.sx, i.sy, i.sx); Quaternion.RotationYawPitchRollToRef(i.ry ?? 0, 0, 0, q); p.set(i.x, i.y, i.z); Matrix.ComposeToRef(s, q, p, t); t.copyToArray(mx, k * 16); dt.set(i.d, k * 4); });
  m.thinInstanceSetBuffer('matrix', mx, 16, true); m.thinInstanceSetBuffer('fdata', dt, 4, true); m.material = mat; m.alwaysSelectAsActiveMesh = true; m.receiveShadows = false; bag.add(m); return m;
}

export interface FlameSpot { x: number; y: number; z: number; h: number; w?: number; warm?: boolean }
/** Every flame on the floor in one draw. Layered cel flame: hot core, mid body, ragged licking edge. */
export class Flames {
  private mat: ShaderMaterial; mesh: Mesh;
  constructor(bag: Bag, private mood: Mood, data: BaseTexture, spots: FlameSpot[]) {
    this.mat = fx(bag, 'flame2', `${HEAD}
attribute vec2 uv; attribute vec4 fdata; varying vec2 vU; varying vec4 vD; varying vec3 vP; uniform float uFlare;
#include<instancesDeclaration>
void main(){
#include<instancesVertex>
  vec3 o=finalWorld[3].xyz; float w=length(finalWorld[0].xyz),h=length(finalWorld[1].xyz)*mix(uFlare,1.,fdata.y);
  vec3 r=normalize(vec3(view[0][0],0.,view[2][0])); vec3 p=o+r*position.x*w*1.5+vec3(0.,(position.y-.12)*h,0.);
  vU=uv; vD=fdata; vP=p; gl_Position=viewProjection*vec4(p,1.); gl_Position.z-=.0004*gl_Position.w; }`,
    `precision highp float; varying vec2 vU; varying vec4 vD; varying vec3 vP; uniform sampler2D nz; uniform vec3 uIn,uOut; ${FOG}
void main(){
  float t=uT*(.9+vD.x*.35)+vD.x*17.; vec2 u=vec2((vU.x-.5)*2.,vU.y);
  float n1=texture2D(nz,vec2(u.x*.22+vD.x,u.y*.36-t*.55)).b, n2=texture2D(nz,vec2(u.x*.10-vD.x,u.y*.16-t*.30)).r;
  u.x+=(n2-.5)*1.5*u.y*u.y+(n1-.5)*.75*u.y;
  float y=clamp((u.y-.03)/.97,0.,1.); float w=mix(.47,.62,vD.y)*pow(1.-y,.85)*smoothstep(-.02,.16,y+.05)*(1.+.35*(1.-y));
  float d=w-abs(u.x)-(n1-.42)*(.10+y*.55);
  float side=smoothstep(.85,.5,abs(vU.x-.5)*2.);
  float outer=smoothstep(-.02,.13,d)*side, mid=smoothstep(.05,.24,d), core=smoothstep(mix(.19,.16,vD.y),.42,d-y*mix(.24,.10,vD.y));
  vec3 cI=mix(uIn,vec3(1.,.95,.72),vD.y), cO=mix(uOut,vec3(1.,.36,.08),vD.y), cM=mix(mix(uOut,uIn,.55),vec3(1.,.68,.2),vD.y);
  vec3 c=mix(cO,cM,mid); c=mix(c,cI*1.25,core);
  float haze=exp(-dot(vec2(u.x*1.5,(vU.y-.32)*1.9),vec2(u.x*1.5,(vU.y-.32)*1.9))*2.6)*.38*smoothstep(1.,.55,abs(vU.x-.5)*2.)*smoothstep(0.,.12,vU.y)*smoothstep(1.,.75,vU.y);
  float a=max(outer*.94,haze); c=mix(cO,c,outer);
  a*=smoothstep(.5,1.8,distance(vP,uCam)); c=mix(uFog.rgb,c,max(fogK(vP),.55)); if(a<.004) discard; gl_FragColor=vec4(c,a); }`,
    { attributes: ['uv', 'fdata'], uniforms: ['uFlare', 'uIn', 'uOut'], samplers: ['nz'] });
    this.mat.setTexture('nz', data);
    this.mesh = swarm(bag, quad('flames2', bag.stage.scene, 0, 1), this.mat, spots.map((s, k) => ({ x: s.x, y: s.y, z: s.z, sx: s.w ?? s.h * 0.42, sy: s.h, d: [(k * 0.618) % 1, s.warm ? 1 : 0, 0, 0] })));
    this.mesh.alphaIndex = 40;
  }
  update() { this.mat.setFloat('uFlare', this.mood.flare); this.mat.setColor3('uIn', this.mood.blueIn); this.mat.setColor3('uOut', this.mood.blueOut); }
}

export interface Puff { x: number; y: number; z: number; s: number; sy?: number; c: RGB; a: number; kind?: 'glow' | 'magic' }
/** Soft additive light: halos round lamps ('up') or pools on the floor ('floor'). kind 'magic' follows the mood colour. */
export class Glows {
  private mat: ShaderMaterial; mesh: Mesh;
  constructor(bag: Bag, private mood: Mood, name: string, mode: 'up' | 'floor', items: Puff[]) {
    const vs = mode === 'up'
      ? 'vec3 r=vec3(view[0][0],view[1][0],view[2][0]),up=vec3(view[0][1],view[1][1],view[2][1]); vec3 p=o+(r*position.x*w+up*position.y*h);'
      : 'vec3 p=(finalWorld*vec4(position,1.)).xyz;';
    this.mat = fx(bag, name, `${HEAD}
attribute vec2 uv; attribute vec4 fdata; varying vec2 vU; varying vec4 vD; varying vec3 vP; varying float vA;
#include<instancesDeclaration>
void main(){
#include<instancesVertex>
  vec3 o=finalWorld[3].xyz; float w=length(finalWorld[0].xyz),h=length(finalWorld[1].xyz); ${vs}
  vA=.93+.07*sin(uT*8.+o.x*3.1+o.z*1.7)*sin(uT*5.1+o.z); vU=uv*2.-1.; vD=fdata; vP=p; gl_Position=viewProjection*vec4(p,1.); }`,
    `precision highp float; varying vec2 vU; varying vec4 vD; varying vec3 vP; varying float vA; uniform vec3 uMagic; ${FOG}
void main(){ float r=length(vU); float g=pow(max(1.-r,0.),2.2); vec3 c=vD.r<0.?uMagic*vD.g:vD.rgb; float a=abs(vD.a)*g*vA*max(fogK(vP),.35)*smoothstep(.6,3.,distance(vP,uCam)); gl_FragColor=vec4(c*a,a); }`,
    { attributes: ['uv', 'fdata'], uniforms: ['uMagic'], blend: 'add' }); this.mat.alphaMode = Constants.ALPHA_ONEONE;
    this.mesh = swarm(bag, quad(name, bag.stage.scene, -1, 1, mode === 'floor'), this.mat, items.map((i) => ({ x: i.x, y: i.y, z: i.z, sx: i.s, sy: i.sy ?? i.s, d: i.kind === 'magic' ? [-1, 1, 0, i.a] : [...i.c, i.a] })));
    this.mesh.alphaIndex = mode === 'floor' ? 5 : 45;
  }
  update() { this.mat.setColor3('uMagic', this.mood.blueOut); }
}

/** Drifting mist cards: alpha blended, noise eroded, fading out near the camera so they never blind the player. */
export class Mist {
  private mat: ShaderMaterial; mesh: Mesh; private col = new Color3(1, 1, 1); amount = 1;
  constructor(bag: Bag, name: string, data: BaseTexture, items: { x: number; y: number; z: number; w: number; h: number; a: number; rise?: number }[], color: Color3, ground = true) {
    this.col.copyFrom(color);
    this.mat = fx(bag, name, `${HEAD}
attribute vec2 uv; attribute vec4 fdata; varying vec2 vU; varying vec4 vD; varying vec3 vP;
#include<instancesDeclaration>
void main(){
#include<instancesVertex>
  vec3 o=finalWorld[3].xyz; float w=length(finalWorld[0].xyz),h=length(finalWorld[1].xyz); vec3 r=normalize(vec3(view[0][0],0.,view[2][0]));
  vec3 p=o+r*(position.x*w+sin(uT*.07+fdata.x*20.)*w*.12)+vec3(0.,position.y*h,0.); vU=uv; vD=fdata; vP=p; gl_Position=viewProjection*vec4(p,1.); }`,
    `precision highp float; varying vec2 vU; varying vec4 vD; varying vec3 vP; uniform sampler2D nz; uniform vec3 uCol; uniform float uAmt; ${FOG}
void main(){ vec2 q=vU*2.-1.; float m=max(1.-dot(q,q),0.); vec2 u=vU*vec2(.5,.28)+vD.x*3.; float n=texture2D(nz,u+vec2(uT*.011,-uT*.05*vD.z)).r*.6+texture2D(nz,u*2.3-vec2(uT*.017,uT*.09*vD.z)).b*.4;
  float a=smoothstep(.18,.85,m*(.45+n*1.1))*vD.y*uAmt*smoothstep(3.,14.,distance(vP,uCam))${ground ? '*smoothstep(-.2,1.7,vP.y)' : ''}; if(a<.003) discard; gl_FragColor=vec4(mix(uCol,uFog.rgb,(1.-fogK(vP))*.6),a); }`,
    { attributes: ['uv', 'fdata'], uniforms: ['uCol', 'uAmt'], samplers: ['nz'] });
    this.mat.setTexture('nz', data);
    this.mesh = swarm(bag, quad(name, bag.stage.scene, -1, 1), this.mat, items.map((i, k) => ({ x: i.x, y: i.y, z: i.z, sx: i.w, sy: i.h, d: [(k * 0.618) % 1, i.a, i.rise ?? 0, 0] }))); this.mesh.alphaIndex = 30;
  }
  get color() { return this.col; }
  update() { this.mat.setColor3('uCol', this.col); this.mat.setFloat('uAmt', this.amount); }
}

/** Motes that fill a box around the camera and wrap, so a few hundred cover the whole floor. fall < 0 sinks (ash). */
export class Motes {
  private mat: ShaderMaterial; color = new Color3(); amount = 1;
  constructor(bag: Bag, name: string, o: { n: number; box: Vector3; y0: number; size: number; fall: number; color: Color3; add: boolean; twinkle: number }) {
    this.color.copyFrom(o.color); const p: number[] = [], u: number[] = [], ix: number[] = []; let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < o.n; k++) { const a = r(), b = r(), c = r(); for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(a, b, c); u.push(x, y); } ix.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3); }
    this.mat = fx(bag, name, `${HEAD}
attribute vec2 uv; uniform vec3 uBox; uniform vec4 uK; varying vec2 vU; varying float vA;
void main(){ vec3 s=position; float ph=s.x*40.+s.z*90.;
  vec3 q=s+vec3(uT*.12+sin(uT*.5+ph)*.5,uT*uK.y,cos(uT*.4+ph)*.5)/uBox; q.xz-=uCam.xz/uBox.xz; q=fract(q);
  vec3 p=vec3((q.x-.5)*uBox.x+uCam.x,uK.x+q.y*uBox.y,(q.z-.5)*uBox.z+uCam.z);
  float d=distance(p,uCam); float sz=uK.z*(.5+fract(s.y*17.)); vec3 r=vec3(view[0][0],view[1][0],view[2][0]),up=vec3(view[0][1],view[1][1],view[2][1]);
  float a=uK.w<0.?uT*(1.+s.x*2.)+ph:0.; vec2 v=vec2(uv.x*cos(a)-uv.y*sin(a),(uv.x*sin(a)+uv.y*cos(a))*(uK.w<0.?.55:1.));
  p+=(r*v.x+up*v.y)*sz; vU=uv; vA=smoothstep(2.,6.,d)*smoothstep(.5,.4,abs(q.x-.5))*smoothstep(.5,.4,abs(q.z-.5))*smoothstep(0.,.1,q.y)*smoothstep(1.,.85,q.y)*mix(1.,.5+.5*sin(uT*2.+ph*3.),abs(uK.w)); gl_Position=viewProjection*vec4(p,1.); }`,
    `precision highp float; varying vec2 vU; varying float vA; uniform vec3 uCol; uniform float uAmt; void main(){ float r=length(vU); float a=${o.add ? '(smoothstep(1.,0.,r)*.35+smoothstep(.42,.25,r))' : 'smoothstep(1.,.7,r)'}*vA*uAmt; if(a<.01) discard; gl_FragColor=vec4(uCol${o.add ? '*a' : ''},a); }`,
    { attributes: ['uv'], uniforms: ['uBox', 'uK', 'uCol', 'uAmt'], blend: o.add ? 'add' : 'mix' });
    if (o.add) this.mat.alphaMode = Constants.ALPHA_ONEONE;
    this.mat.setVector3('uBox', o.box); this.mat.setVector4('uK', { x: o.y0, y: o.fall / o.box.y, z: o.size, w: o.twinkle } as any);
    const m = new Mesh(name, bag.stage.scene), d = new VertexData(); d.positions = p; d.uvs = u; d.indices = ix; d.applyToMesh(m); m.material = this.mat; m.alwaysSelectAsActiveMesh = true; m.isPickable = false; m.alphaIndex = 50; bag.add(m);
  }
  update() { this.mat.setColor3('uCol', this.color); this.mat.setFloat('uAmt', this.amount); }
}

/** Slanted light shafts, merged into one additive mesh. Each is a camera-facing ribbon from a to b. */
export class Shafts {
  private mat: ShaderMaterial; color = new Color3(); amount = 1;
  constructor(bag: Bag, name: string, items: { a: [number, number, number]; b: [number, number, number]; w0: number; w1: number; k: number }[], color: Color3) {
    this.color.copyFrom(color); const p: number[] = [], ax: number[] = [], u: number[] = [], ix: number[] = [];
    items.forEach((s, k) => { const d = [s.b[0] - s.a[0], s.b[1] - s.a[1], s.b[2] - s.a[2]]; for (const [e, t] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { const o = t ? s.b : s.a; p.push(...o); ax.push(d[0], d[1], d[2], e * (t ? s.w1 : s.w0)); u.push(e * 0.5 + 0.5 + Math.floor(s.k * 100) * 2, t); } ix.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3); });
    this.mat = fx(bag, name, `${HEAD}
attribute vec2 uv; attribute vec4 axis; varying vec2 vU; varying float vK; varying vec3 vP;
void main(){ vec3 side=normalize(cross(axis.xyz,position-uCam)); vec3 p=position+side*axis.w; float k=floor(uv.x/2.); vU=vec2(uv.x-k*2.,uv.y); vK=k/100.; vP=p; gl_Position=viewProjection*vec4(p,1.); }`,
    `precision highp float; varying vec2 vU; varying float vK; varying vec3 vP; uniform vec3 uCol; uniform float uAmt; ${FOG}
void main(){ float x=clamp(vU.x,0.,1.)*2.-1.,y=clamp(vU.y,0.,1.); float e=1.-smoothstep(.0,1.,abs(x)); float st=.8+.2*sin(x*4.+vK*60.+uT*.17)*sin(x*9.-uT*.11+vK*30.); float a=e*st*smoothstep(0.,.35,y)*pow(max(1.-y,0.),.8)*vK*uAmt*smoothstep(1.5,9.,distance(vP,uCam)); gl_FragColor=vec4(uCol*a,a); }`,
    { attributes: ['uv', 'axis'], uniforms: ['uCol', 'uAmt'], blend: 'add' }); this.mat.alphaMode = Constants.ALPHA_ONEONE;
    const m = new Mesh(name, bag.stage.scene), d = new VertexData(); d.positions = p; d.uvs = u; d.indices = ix; d.applyToMesh(m); m.setVerticesData('axis', ax, false, 4); m.material = this.mat; m.alwaysSelectAsActiveMesh = true; m.isPickable = false; m.alphaIndex = 35; bag.add(m);
  }
  update() { this.mat.setColor3('uCol', this.color); this.mat.setFloat('uAmt', this.amount); }
}

/** Arena barrier: a curtain of falling light with a rune lattice. Fades where the camera is close. */
export class Veil {
  private mat: ShaderMaterial; private mesh: Mesh; private k = 0; target = 0; color: Color3;
  constructor(bag: Bag, data: BaseTexture, z: number, halfW: number, h: number, color: Color3, private speed = 2.2) {
    this.color = color.clone();
    this.mat = fx(bag, 'veil2', `${HEAD} attribute vec2 uv; uniform mat4 world; varying vec2 vU; varying vec3 vP; void main(){ vec4 p=world*vec4(position,1.); vP=p.xyz; vU=uv; gl_Position=viewProjection*p; }`,
      `precision highp float; varying vec2 vU; varying vec3 vP; uniform sampler2D nz; uniform vec3 uCol; uniform float uK; ${FOG}
void main(){ float y=vU.y; vec2 q=vP.xy; float s=texture2D(nz,vec2(q.x*.09,q.y*.018+uT*.16)).b*.6+texture2D(nz,vec2(q.x*.21,q.y*.03+uT*.27)).b*.4;
  float streak=smoothstep(.48,.72,s); vec2 g=abs(fract(vec2(q.x+q.y,q.x-q.y)*.42+vec2(uT*.03,-uT*.03))-.5); float lat=smoothstep(.035,.0,min(g.x,g.y));
  float top=smoothstep(uK,uK-.22,y+(s-.5)*.25); float base=smoothstep(.22,0.,y); float edge=smoothstep(.05,0.,abs(y-uK+.1+(s-.5)*.25))*step(.02,uK);
  float a=(.10+streak*.34+lat*.22+base*.5+edge*.4)*top*smoothstep(1.,9.,distance(vP,uCam)); if(a<.004) discard; gl_FragColor=vec4(uCol*(.7+streak*.5+base*.6+edge*.5),clamp(a,0.,.85)); }`,
      { attributes: ['uv'], uniforms: ['uCol', 'uK'], samplers: ['nz'] }); this.mat.setTexture('nz', data);
    this.mesh = quad('veil2', bag.stage.scene, 0, 1); this.mesh.scaling.set(halfW, h, 1); this.mesh.position.set(0, 0, z); this.mesh.material = this.mat; this.mesh.alphaIndex = 42; this.mesh.freezeWorldMatrix(); this.mesh.setEnabled(false); bag.add(this.mesh);
  }
  update(dt: number) { this.k += Math.sign(this.target - this.k) * Math.min(Math.abs(this.target - this.k), dt * this.speed); const on = this.k > 0.01; if (this.mesh.isEnabled() !== on) this.mesh.setEnabled(on); if (on) { this.mat.setFloat('uK', this.k * 1.15); this.mat.setColor3('uCol', this.color); } }
}

/** Teleport gate pane: a slow vortex of light. power 0 = dead, dark glass split by cracks. */
export class PortalPane {
  private mat: ShaderMaterial; power = 1; color: Color3;
  constructor(bag: Bag, data: BaseTexture, x: number, y: number, z: number, ry: number, w: number, h: number, color: Color3, private pointed: boolean) {
    this.color = color.clone();
    this.mat = fx(bag, 'pane2', `${HEAD} attribute vec2 uv; uniform mat4 world; varying vec2 vU; varying vec3 vP; void main(){ vec4 p=world*vec4(position,1.); vP=p.xyz; vU=uv*2.-1.; gl_Position=viewProjection*p; }`,
      `precision highp float; varying vec2 vU; varying vec3 vP; uniform sampler2D nz; uniform vec3 uCol; uniform float uK; ${FOG}
void main(){ vec2 q=vU; float e=${this.pointed ? 'max(abs(q.x),q.y>.1?abs(q.x)+pow((q.y-.1)/.9,1.7)*1.0:abs(q.x)); e=max(e,-q.y)' : 'length(q)'}; float in_=smoothstep(1.,.96,e); if(in_<.01) discard;
  float r=length(q*vec2(1.,.8)), an=atan(q.y,q.x); float sw=an+3.2*r-uT*.45; vec2 u=vec2(cos(sw),sin(sw))*r*.32; float n=texture2D(nz,u+.5).r*.6+texture2D(nz,u*2.3+uT*.02).b*.4;
  float rings=smoothstep(.80,1.,sin((1.-r)*16.-uT*1.5+n*5.)); float rim=smoothstep(.62,1.,e); float core=exp(-r*r*5.);
  vec3 live=uCol*(.28+n*.75+rim*.9)+vec3(.8,.95,1.)*(core*.34+rings*.25+smoothstep(.62,.8,n)*.4);
  float cr=smoothstep(.06,.015,texture2D(nz,q*vec2(.16,.26)+.21).g+.0), cr2=smoothstep(.05,.02,texture2D(nz,q*vec2(.31,.5)+.6).g);
  vec3 dead=vec3(.035,.035,.07)+uCol*.05*n+vec3(.42,.30,.72)*(cr*.55+cr2*.12);
  gl_FragColor=vec4(mix(dead,live,uK),in_*mix(.96,.62+.3*max(rim,n),uK)); }`, { attributes: ['uv'], uniforms: ['uCol', 'uK'], samplers: ['nz'] }); this.mat.setTexture('nz', data);
    const m = quad('pane2', bag.stage.scene, -1, 1); m.scaling.set(w / 2, h / 2, 1); m.position.set(x, y + h / 2, z); m.rotation.y = ry; m.material = this.mat; m.alphaIndex = 20; bag.still(m, { receive: false });
  }
  update() { this.mat.setFloat('uK', this.power); this.mat.setColor3('uCol', this.color); }
}

/** Additive floor inlay (rings, runes) that can spin. */
export class Sigil {
  private mat: ShaderMaterial; color = new Color3(); angle = 0; spin = 0;
  constructor(bag: Bag, name: string, map: BaseTexture, at: { x: number; z: number; r: number }[], y: number, color: Color3) {
    this.color.copyFrom(color);
    this.mat = fx(bag, name, `${HEAD} attribute vec2 uv; uniform vec2 uRot; varying vec2 vU; varying vec3 vP; void main(){ vec2 q=uv-.5; vU=vec2(q.x*uRot.x-q.y*uRot.y,q.x*uRot.y+q.y*uRot.x)+.5; vP=position; gl_Position=viewProjection*vec4(position,1.); gl_Position.z-=.0003*gl_Position.w; }`,
      `precision highp float; varying vec2 vU; varying vec3 vP; uniform sampler2D map; uniform vec3 uCol; ${FOG}
void main(){ float r=length(vU-.5)*2.; if(r>1.) discard; float m=texture2D(map,vU).r; float a=(smoothstep(.15,.9,m)+m*.35)*(.82+.18*sin(uT*1.4-r*7.))+.05*(1.-r); gl_FragColor=vec4(uCol*a*max(fogK(vP),.3),a); }`, { attributes: ['uv'], uniforms: ['uRot', 'uCol'], samplers: ['map'], blend: 'add' });
    this.mat.alphaMode = Constants.ALPHA_ONEONE; this.mat.setTexture('map', map);
    const m = new Mesh(name, bag.stage.scene), d = new VertexData(), p: number[] = [], u: number[] = [], ix: number[] = [];
    at.forEach((c, k) => { for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(c.x + a * c.r, y, c.z + b * c.r); u.push(a * 0.5 + 0.5, b * 0.5 + 0.5); } ix.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3); });
    d.positions = p; d.uvs = u; d.indices = ix; d.applyToMesh(m); m.material = this.mat; m.alphaIndex = 3; bag.still(m, { receive: false });
  }
  update(dt: number) { this.angle += this.spin * dt; rotV.x = Math.cos(this.angle); rotV.y = Math.sin(this.angle); this.mat.setVector2('uRot', rotV); this.mat.setColor3('uCol', this.color); }
}
const rotV = { x: 1, y: 0 } as any;

/** Leaded glass: void-lit, violet under the seal, gold at dawn. The mesh carries uv 0..1 per window. */
export class Glass {
  private mat: ShaderMaterial; dawn = 0; seal = 0; level = 1;
  constructor(bag: Bag, name: string, map: BaseTexture, readonly mesh: Mesh) {
    this.mat = fx(bag, name, `${HEAD} attribute vec2 uv; varying vec2 vU; varying vec3 vP; void main(){ vU=uv; vP=position; gl_Position=viewProjection*vec4(position,1.); }`,
      `precision highp float; varying vec2 vU; varying vec3 vP; uniform sampler2D map; uniform vec3 uK; ${FOG}
void main(){ vec4 t=texture2D(map,vU); if(t.a<.5) discard; float l=dot(t.rgb,vec3(.25,.45,.3)); vec3 c=t.rgb*(.62+.55*l);
  c=mix(c,vec3(l*.95,l*.42,l*1.35)+t.rgb*.12,uK.y*.75); c=mix(c,mix(vec3(.62,.20,.10),vec3(1.5,1.12,.62),smoothstep(.12,.75,l))*(.35+1.25*l)+t.rgb*.16,uK.x);
  c*=uK.z*(.94+.06*sin(uT*.7+vP.x*.2)); c=mix(uFog.rgb,c,max(fogK(vP),.6)); gl_FragColor=vec4(c,1.); }`, { attributes: ['uv'], uniforms: ['uK'], samplers: ['map'], blend: 'none' });
    this.mat.setTexture('map', map); mesh.material = this.mat;
  }
  update() { kV.x = this.dawn; kV.y = this.seal; kV.z = this.level; this.mat.setVector3('uK', kV); }
}
const kV = new Vector3();
/** Teleport shards: lit facets with an inner glow. power 0 = cracked and dark. */
export class Crystals {
  private mat: ShaderMaterial; power = 1; color: Color3;
  constructor(bag: Bag, data: BaseTexture, readonly mesh: Mesh, color: Color3) {
    this.color = color.clone();
    this.mat = fx(bag, 'shards2', `${HEAD} attribute vec3 normal; uniform float uK; varying vec3 vP,vN,vQ; void main(){ vQ=position; vec3 p=position; p.y+=sin(uT*.8+floor(p.x*.1)*2.+floor(p.z*.1))*.18*uK-(1.-uK)*.25; vP=p; vN=normal; gl_Position=viewProjection*vec4(p,1.); }`,
      `precision highp float; varying vec3 vP,vN,vQ; uniform sampler2D nz; uniform vec3 uCol; uniform float uK; ${FOG}
void main(){ vec3 V=normalize(uCam-vP),N=normalize(vN); float f=pow(1.-abs(dot(N,V)),2.); float d=dot(N,normalize(vec3(.4,.8,-.5)))*.5+.5; float n=texture2D(nz,vQ.xy*.09+vQ.z*.07).r;
  vec3 live=uCol*(.10+d*d*.85+(n-.4)*.5)+vec3(.75,.92,1.)*(f*.45+smoothstep(.80,.95,d)*.35)+uCol*.18*(.5+.5*sin(uT*1.6-vQ.y*2.5));
  float cr=smoothstep(.10,.02,texture2D(nz,vec2(vQ.x+vQ.z,vQ.y)*.13).g); vec3 dead=vec3(.10,.10,.16)*(.5+d)+vec3(.2,.2,.3)*f+vec3(.55,.30,.85)*cr*.7;
  vec3 c=mix(dead,live,uK); gl_FragColor=vec4(mix(uFog.rgb,c,max(fogK(vP),.5)),1.); }`, { attributes: ['normal'], uniforms: ['uCol', 'uK'], samplers: ['nz'], blend: 'none' });
    this.mat.setTexture('nz', data); mesh.material = this.mat;
  }
  update() { this.mat.setFloat('uK', this.power); this.mat.setColor3('uCol', this.color); }
}
