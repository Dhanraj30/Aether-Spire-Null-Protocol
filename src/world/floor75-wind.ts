import { Color3, Constants, Material, MaterialDefines, MaterialPluginBase, Matrix, Mesh, Quaternion, type Scene, type ShaderMaterial, UniformBuffer, Vector3, VertexData, type BaseTexture } from '@babylonjs/core';
import { fx, FX_FOG, FX_HEAD, type FlameSpot, type Mood } from './flame';
import { Geo, hex, noise, rng, type Bag, type Lamp, type P, type RGB } from './floor22geo';
import { toonLook } from '../render/toon';

/**
 * One wind for everything outdoors on floor 75. Gusts are fronts that cross the land from the south-west, so grass,
 * cloth, flames, smoke and embers answer the same gust one after another.
 */
export const WIND = { x: 0.83, z: 0.557 };
export const GUST = `
float gust75(vec2 p,float t){ float a=dot(p,vec2(.83,.557)), b=dot(p,vec2(-.557,.83));
  float w=sin(a*.145-t*1.05+sin(b*.08+t*.11)*1.5), v=sin(a*.41-t*2.3+sin(b*.23-t*.19)*1.3), l=.55+.45*sin(t*.13+a*.012);
  return clamp(pow(.5+.5*w,2.4)*(.72+.28*v)*(.45+.55*l)+.07+.05*v,0.,1.); }`;
/** The same gust for things moved from script. */
export function gustAt(x: number, z: number, t: number): number {
  const a = x * WIND.x + z * WIND.z, b = -x * WIND.z + z * WIND.x, w = Math.sin(a * 0.145 - t * 1.05 + Math.sin(b * 0.08 + t * 0.11) * 1.5), v = Math.sin(a * 0.41 - t * 2.3 + Math.sin(b * 0.23 - t * 0.19) * 1.3), l = 0.55 + 0.45 * Math.sin(t * 0.13 + a * 0.012);
  return Math.max(0, Math.min(1, Math.pow(0.5 + 0.5 * w, 2.4) * (0.72 + 0.28 * v) * (0.45 + 0.55 * l) + 0.07 + 0.05 * v));
}

/** Cloth and hanging things in merged meshes. The 'sway' attribute is the free length in metres below (or beyond) the fixing. */
export class ClothPlugin extends MaterialPluginBase {
  constructor(m: Material, private mood: Mood) { super(m, 'Cloth75', 206, { CLOTH75: false }); this._enable(true); }
  override prepareDefines(d: MaterialDefines) { (d as any).CLOTH75 = true; }
  override getClassName() { return 'ClothPlugin75'; }
  override getAttributes(a: string[]) { a.push('sway'); }
  override getUniforms() { return { ubo: [{ name: 'cloth75', size: 4, type: 'vec4' }], vertex: '#ifdef CLOTH75\nuniform vec4 cloth75;\n#endif' }; }
  override bindForSubMesh(u: UniformBuffer) { u.updateFloat4('cloth75', this.mood.time, 0, 0, 0); }
  override getCustomCode(type: string): Record<string, string> | null {
    return type !== 'vertex' ? null : {
      CUSTOM_VERTEX_DEFINITIONS: `#ifdef CLOTH75\nattribute float sway; ${GUST}\n#endif`,
      CUSTOM_VERTEX_UPDATE_WORLDPOS: `
#ifdef CLOTH75
  { float t=cloth75.x, g=gust75(worldPos.xz,t), s=sway; vec2 q=worldPos.xz; float r=sin(t*4.2-s*3.4+q.x*2.1+q.y*1.7), r2=sin(t*6.7-s*5.1+q.y*3.3);
  float b=s*(.06+.62*g)+s*(.02+.07*g)*r; worldPos.xz+=vec2(.83,.557)*b+vec2(-.557,.83)*s*(.01+.06*g)*r2; worldPos.y+=min(b*b/(s*2.2+.05),s*.6)+s*.02*g*r2; }
#endif` };
  }
}
/** A Geo whose vertices also carry the sway weight. */
export class Cloth {
  geo = new Geo(); private s: number[] = [];
  add(f: (g: Geo) => void, sway: (p: P) => number): this { f(this.geo); for (let k = this.s.length; k < this.geo.p.length / 3; k++) this.s.push(Math.max(0, sway([this.geo.p[k * 3], this.geo.p[k * 3 + 1], this.geo.p[k * 3 + 2]]))); return this; }
  build(name: string, mat: Material, scene: Scene): Mesh { const m = this.geo.build(name, mat, scene); m.setVerticesData('sway', new Float32Array(this.s), false, 1); return m; }
}

/** Shares toonLook's fog and mist with the shaders here. */
const AIR = `uniform vec4 uMist; uniform vec4 uAmb; uniform float uMoon;
vec3 air(vec3 c,vec3 p){ float d=distance(p,uCam); float m=(1.-exp(-d*uMist.w))*exp(-max(p.y,0.)*uAmb.w); c=mix(c,uMist.rgb,clamp(m,0.,.8)); return mix(uFog.rgb,c,fogK(p)); }`;

export interface Blade { x: number; y: number; z: number; s: number; ry: number; tone: number; cool: number; warm: number }
/** Grass and flowers. Each patch is one thin-instanced draw, dropped when it lies far from the camera. */
export class Meadow {
  private mat: ShaderMaterial; private patches: { m: Mesh; x: number; z: number }[] = [];
  constructor(private bag: Bag, private mood: Mood) {
    this.mat = fx(bag, 'grass75', `${FX_HEAD} attribute vec4 color; attribute vec4 fdata; varying vec3 vP; varying vec3 vC; varying vec3 vL; varying float vE;
${GUST}
#include<instancesDeclaration>
void main(){
#include<instancesVertex>
  vec4 w=finalWorld*vec4(position,1.); vec3 o=finalWorld[3].xyz; float h=w.y-o.y, sc=length(finalWorld[1].xyz), k=clamp(position.y,0.,1.4);
  float g=gust75(o.xz,uT), r=sin(uT*(3.1+fdata.x)+o.x*2.3+o.z*1.9+position.x*6.);
  float b=k*k*sc*(.10+.80*g)+k*k*sc*(.03+.07*g)*r; w.xz+=vec2(.83,.557)*b; w.y-=b*b/(sc*1.7)*.8;
  vP=w.xyz; float sheen=g*g*k; vC=color.rgb*(.55+.45*fdata.x)*(1.+sheen*2.1)+vec3(.06,.105,.145)*sheen*(1.-color.a); vE=color.a*(.65+.35*sin(uT*.9+o.x*1.3+o.z*.7)+g*.55); vL=vec3(fdata.y,fdata.z,.42+.58*k);
  gl_Position=viewProjection*w; }`,
    `precision highp float; varying vec3 vP; varying vec3 vC; varying vec3 vL; varying float vE; uniform vec3 uCool; uniform vec3 uWarm; ${FX_FOG} ${AIR}
void main(){ vec3 c=vC*(uAmb.rgb+vec3(.55,.62,.78)*uMoon)*vL.z; c+=vC*(uCool*vL.x+uWarm*vL.y)*vL.z*1.1; c+=vec3(.50,.76,1.)*vE*.44; gl_FragColor=vec4(air(c,vP),1.); }`,
    { attributes: ['color', 'fdata'], uniforms: ['uCool', 'uWarm', 'uMist', 'uAmb', 'uMoon'], blend: 'none' });
  }
  /** One clump about a unit tall. Vertex alpha is glow. */
  static tuft(scene: Scene, seed: number, blades = 12): Mesh {
    const r = rng(seed), p: number[] = [], c: number[] = [], ix: number[] = [], lo = hex('#0d1519'), hi = hex('#4a6470');
    for (let k = 0; k < blades; k++) {
      const g = r() * 6.283, d = Math.sqrt(r()) * 0.42, x = Math.cos(g) * d, z = Math.sin(g) * d, f = r() * 6.283, h = 0.55 + r() * 0.5, w = 0.011 + r() * 0.012, l = 0.12 + r() * 0.26, cx = Math.cos(f) * w, cz = Math.sin(f) * w, lx = Math.cos(g + r()) * l, lz = Math.sin(g + r()) * l, b = p.length / 3;
      for (const [t, q] of [[0, 1], [0.5, 0.85]] as const) for (const s of [-1, 1]) { p.push(x + cx * s * q + lx * t * t, h * t, z + cz * s * q + lz * t * t); c.push(...lo.map((v, i) => v + (hi[i] - v) * t * 0.8), 0); }
      p.push(x + lx, h, z + lz); c.push(...hi, 0); ix.push(b, b + 1, b + 3, b, b + 3, b + 2, b + 2, b + 3, b + 4);
    }
    return raw(scene, 'tuft75', p, c, ix);
  }
  /** Pale night flowers: nodding stars on thin stems. */
  static bloom(scene: Scene, seed: number): Mesh {
    const r = rng(seed), p: number[] = [], c: number[] = [], ix: number[] = [];
    for (let k = 0; k < 4; k++) {
      const g = r() * 6.283, d = Math.sqrt(r()) * 0.4, x = Math.cos(g) * d, z = Math.sin(g) * d, h = 0.55 + r() * 0.55, b = p.length / 3, R = 0.075 + r() * 0.05;
      p.push(x - 0.008, 0, z, x + 0.008, 0, z, x + 0.03, h, z + 0.02); c.push(0.05, 0.09, 0.1, 0, 0.05, 0.09, 0.1, 0, 0.2, 0.3, 0.34, 0); ix.push(b, b + 1, b + 2);
      const n = p.length / 3; p.push(x + 0.03, h - 0.02, z + 0.02); c.push(0.9, 0.95, 0.8, 1.2);
      for (let q = 0; q < 10; q++) { const a = q / 10 * 6.283 + g, e = q % 2 ? 0.34 : 1; p.push(x + 0.03 + Math.cos(a) * R * e, h + (q % 2 ? 0 : 0.03), z + 0.02 + Math.sin(a) * R * e); c.push(0.62, 0.76, 0.95, q % 2 ? 0.8 : 0.42); ix.push(n, n + 1 + q, n + 1 + (q + 1) % 10); }
    }
    return raw(scene, 'bloom75', p, c, ix);
  }
  /** Spreads one plant over the land in square patches. */
  plant(make: () => Mesh, at: Blade[], cell = 17) {
    const by = new Map<string, Blade[]>(); for (const b of at) { const k = `${Math.floor(b.x / cell)},${Math.floor(b.z / cell)}`; (by.get(k) ?? by.set(k, []).get(k)!).push(b); }
    const t = new Matrix(), q = new Quaternion(), s = new Vector3(), p = new Vector3(); let first: Mesh | null = null;
    for (const list of by.values()) {
      // Patches share the clump's vertex buffers; only the instance data differs.
      const src = make(), mx = new Float32Array(list.length * 16), d = new Float32Array(list.length * 4); let x = 0, z = 0; first ??= src;
      list.forEach((b, k) => { s.set(b.s, b.s, b.s); Quaternion.RotationYawPitchRollToRef(b.ry, 0, 0, q); p.set(b.x, b.y, b.z); Matrix.ComposeToRef(s, q, p, t); t.copyToArray(mx, k * 16); d.set([b.tone, b.cool, b.warm, 0], k * 4); x += b.x / list.length; z += b.z / list.length; });
      src.thinInstanceSetBuffer('matrix', mx, 16, true); src.thinInstanceSetBuffer('fdata', d, 4, true); src.material = this.mat; src.isPickable = false; src.freezeWorldMatrix(); src.thinInstanceRefreshBoundingInfo(true); src.doNotSyncBoundingInfo = true; this.bag.add(src); this.patches.push({ m: src, x, z });
    }
  }
  update(cam: Vector3, moon: number) {
    const L = toonLook, m = this.mat; m.setVector4('uMist', v4(L.mist, L.mistDensity)); m.setVector4('uAmb', v4(L.shadow, L.mistFalloff)); m.setFloat('uMoon', moon); m.setColor3('uCool', this.mood.torch); m.setColor3('uWarm', this.mood.warm);
    for (const p of this.patches) { const on = Math.hypot(p.x - cam.x, p.z - cam.z) < 52; if (p.m.isEnabled() !== on) p.m.setEnabled(on); }
  }
}
const v4 = (c: Color3, w: number) => ({ x: c.r, y: c.g, z: c.b, w }) as any;
function raw(scene: Scene, name: string, p: number[], c: number[], ix: number[]): Mesh { const m = new Mesh(name, scene), d = new VertexData(); d.positions = p; d.colors = c; d.indices = ix; d.applyToMesh(m); return m; }
/** Light that lamps throw on a plant standing here. */
export function lampAt(lamps: Lamp[], x: number, y: number, z: number): [number, number] { let a = 0, b = 0; for (const l of lamps) { const d = Math.hypot(l.x - x, l.y - y, l.z - z); if (d < l.r) { const k = l.k * (1 - d / l.r) ** 2 * 0.8; if (l.ch) b += k; else a += k; } } return [a, b]; }

/** Outdoor flames: the floor's painted flame, but its tip follows the gust. */
export class WindFlames {
  private mat: ShaderMaterial; mesh: Mesh;
  constructor(bag: Bag, private mood: Mood, data: BaseTexture, spots: FlameSpot[]) {
    this.mat = fx(bag, 'flame75w', `${FX_HEAD} attribute vec2 uv; attribute vec4 fdata; varying vec2 vU; varying vec4 vD; varying vec3 vP; varying float vG; ${GUST}
#include<instancesDeclaration>
void main(){
#include<instancesVertex>
  vec3 o=finalWorld[3].xyz; float w=length(finalWorld[0].xyz),h=length(finalWorld[1].xyz), g=gust75(o.xz,uT)*mix(1.,.62,fdata.y);
  g*=.85+.15*sin(uT*9.+fdata.x*30.); vG=g; vec3 r=normalize(vec3(view[0][0],0.,view[2][0])); float y=max(position.y-.12,0.);
  vec3 p=o+r*position.x*w*1.5*(1.+g*.15)+vec3(0.,(position.y-.12)*h*(1.-.30*g),0.)+vec3(.83,0.,.557)*y*y*h*g*1.15;
  vU=uv; vD=fdata; vP=p; gl_Position=viewProjection*vec4(p,1.); gl_Position.z-=.0004*gl_Position.w; }`,
    `precision highp float; varying vec2 vU; varying vec4 vD; varying vec3 vP; varying float vG; uniform sampler2D nz; uniform vec3 uIn,uOut; ${FX_FOG}
void main(){
  // A candle is too small for ragged tongues: one clean drop of light, blue at the wick.
  if(vD.z>.5){ float k=clamp((vU.y-.10)/.84,0.,1.), x=(vU.x-.5)*3.+sin(uT*7.+vD.x*40.+k*3.)*.10*k, w=.60*pow(k,.42)*pow(1.-k,.72)*1.55+.0001, e=abs(x)/w, b=smoothstep(1.,.62,e)*step(.001,k)*step(k,.999), c0=smoothstep(.95,.1,e+max(k-.45,0.)*1.1);
    vec3 cc=mix(vec3(1.,.46,.10),vec3(1.,.93,.66),c0); cc=mix(vec3(.30,.42,.95),cc,smoothstep(.0,.20,k+c0*.1)); float hz=exp(-(x*x*1.3+(k-.4)*(k-.4)*5.))*.30*smoothstep(1.,.6,abs(vU.x-.5)*2.)*smoothstep(0.,.15,vU.y)*smoothstep(1.,.8,vU.y);
    float al=max(b*.96,hz)*smoothstep(.3,1.,distance(vP,uCam)); if(al<.004) discard; gl_FragColor=vec4(mix(uFog.rgb,mix(vec3(1.,.50,.16),cc,b),max(fogK(vP),.6)),al); return; }
  float t=uT*(.9+vD.x*.35)+vD.x*17.; vec2 u=vec2((vU.x-.5)*2.,vU.y);
  float n1=texture2D(nz,vec2(u.x*.22+vD.x,u.y*.36-t*.55)).b, n2=texture2D(nz,vec2(u.x*.10-vD.x,u.y*.16-t*.30)).r;
  u.x+=(n2-.5)*1.5*u.y*u.y+(n1-.5)*(.75+vG*.6)*u.y;
  float y=clamp((u.y-.03)/.97,0.,1.), w=mix(.47,.62,vD.y)*pow(1.-y,.85)*smoothstep(-.02,.16,y+.05)*(1.+.35*(1.-y));
  float d=w-abs(u.x)-(n1-.42)*(.10+y*.55), side=smoothstep(.85,.5,abs(vU.x-.5)*2.);
  float outer=smoothstep(-.02,.13,d)*side, mid=smoothstep(.05,.24,d), core=smoothstep(mix(.19,.16,vD.y),.42,d-y*mix(.24,.10,vD.y));
  vec3 cI=mix(uIn,vec3(1.,.95,.72),vD.y), cO=mix(uOut,vec3(1.,.36,.08),vD.y), cM=mix(mix(uOut,uIn,.55),vec3(1.,.68,.2),vD.y);
  vec3 c=mix(cO,cM,mid); c=mix(c,cI*1.25,core);
  vec2 q=vec2(u.x*1.5,(vU.y-.32)*1.9); float haze=exp(-dot(q,q)*2.6)*.38*smoothstep(1.,.55,abs(vU.x-.5)*2.)*smoothstep(0.,.12,vU.y)*smoothstep(1.,.75,vU.y);
  float a=max(outer*.94,haze); c=mix(cO,c,outer); a*=smoothstep(.4,1.5,distance(vP,uCam)); c=mix(uFog.rgb,c,max(fogK(vP),.6)); if(a<.004) discard; gl_FragColor=vec4(c,a); }`,
    { attributes: ['uv', 'fdata'], uniforms: ['uIn', 'uOut'], samplers: ['nz'] }); this.mat.setTexture('nz', data);
    this.mesh = cards(bag, 'flames75w', this.mat, 0, spots.map((s, k) => ({ x: s.x, y: s.y, z: s.z, sx: s.w ?? s.h * 0.42, sy: s.h, d: [(k * 0.618) % 1, s.warm ? 1 : 0, s.warm && s.h < 0.5 ? 1 : 0, 0] }))); this.mesh.alphaIndex = 40;
  }
  update() { this.mat.setColor3('uIn', this.mood.blueIn); this.mat.setColor3('uOut', this.mood.blueOut); }
}
function cards(bag: Bag, name: string, mat: ShaderMaterial, y0: number, items: { x: number; y: number; z: number; sx: number; sy: number; d: number[] }[]): Mesh {
  const m = new Mesh(name, bag.stage.scene), v = new VertexData(); v.positions = [-1, y0, 0, 1, y0, 0, 1, 1, 0, -1, 1, 0]; v.uvs = [0, 0, 1, 0, 1, 1, 0, 1]; v.indices = [0, 1, 2, 0, 2, 3]; v.applyToMesh(m);
  const mx = new Float32Array(items.length * 16), d = new Float32Array(items.length * 4), t = new Matrix(); items.forEach((i, k) => { Matrix.ScalingToRef(i.sx, i.sy, i.sx, t); t.setTranslationFromFloats(i.x, i.y, i.z); t.copyToArray(mx, k * 16); d.set(i.d, k * 4); });
  m.thinInstanceSetBuffer('matrix', mx, 16, true); m.thinInstanceSetBuffer('fdata', d, 4, true); m.material = mat; m.alwaysSelectAsActiveMesh = true; m.isPickable = false; bag.add(m); return m;
}
/** Chimney smoke: each card is born at the pot, climbs, widens and is carried off by the wind. */
export class Smoke {
  private mat: ShaderMaterial; mesh: Mesh;
  constructor(bag: Bag, data: BaseTexture, pots: { x: number; y: number; z: number; s?: number }[]) {
    this.mat = fx(bag, 'smoke75', `${FX_HEAD} attribute vec2 uv; attribute vec4 fdata; varying vec2 vU; varying vec3 vP; varying vec2 vK; ${GUST}
#include<instancesDeclaration>
void main(){
#include<instancesVertex>
  vec3 o=finalWorld[3].xyz; float s=length(finalWorld[0].xyz), a=fract(uT*.055+fdata.x), g=gust75(o.xz,uT-a*3.); vec3 r=vec3(view[0][0],view[1][0],view[2][0]),up=vec3(view[0][1],view[1][1],view[2][1]);
  vec3 c=o+vec3(0.,a*8.5*(1.-.2*g),0.)+vec3(.83,0.,.557)*(a*a*6.+a*g*2.6)+vec3(sin(a*7.+fdata.x*20.),0.,cos(a*6.+fdata.x*31.))*a*.5; float q=s*(.28+a*2.0), e=fdata.x*20.+a*1.4;
  vec2 k=vec2(position.x*cos(e)-position.y*sin(e),position.x*sin(e)+position.y*cos(e)); vec3 p=c+(r*k.x+up*k.y)*q; vU=uv; vP=p; vK=vec2(a,fdata.x); gl_Position=viewProjection*vec4(p,1.); }`,
    `precision highp float; varying vec2 vU; varying vec3 vP; varying vec2 vK; uniform sampler2D nz; ${FX_FOG}
void main(){ vec2 q=vU*2.-1.; float m=max(1.-dot(q,q),0.), n=texture2D(nz,vU*.35+vK.y*3.).r*.65+texture2D(nz,vU*.8-vK.y).b*.35; float a=smoothstep(.2,.9,m*(.35+n*1.2))*smoothstep(0.,.08,vK.x)*pow(1.-vK.x,1.3)*.34; if(a<.004) discard;
  vec3 c=mix(vec3(.78,.50,.34),vec3(.20,.24,.36),smoothstep(0.,.35,vK.x)); gl_FragColor=vec4(mix(uFog.rgb,c,max(fogK(vP),.4)),a); }`,
    { attributes: ['uv', 'fdata'], samplers: ['nz'] }); this.mat.setTexture('nz', data);
    this.mesh = cards(bag, 'smoke75', this.mat, -1, pots.flatMap((p, k) => Array.from({ length: 9 }, (_q, i) => ({ x: p.x, y: p.y, z: p.z, sx: p.s ?? 1, sy: p.s ?? 1, d: [(i / 9 + k * 0.137) % 1, 0, 0, 0] })))); this.mesh.alphaIndex = 32;
  }
}
/** Embers and torn petals that ride the wind across a box round the camera. */
export class Embers {
  private mat: ShaderMaterial; readonly mesh: Mesh; color = new Color3(); amount = 1;
  constructor(bag: Bag, name: string, o: { n: number; box: Vector3; y0: number; size: number; rise: number; speed: number; color: Color3 }) {
    this.color.copyFrom(o.color); const p: number[] = [], u: number[] = [], ix: number[] = [], r = rng(o.n * 13); for (let k = 0; k < o.n; k++) { const a = r(), b = r(), c = r(); for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(a, b, c); u.push(x, y); } ix.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3); }
    this.mat = fx(bag, name, `${FX_HEAD} attribute vec2 uv; uniform vec3 uBox; uniform vec4 uK; varying vec2 vU; varying float vA; ${GUST}
void main(){ vec3 s=position; float ph=s.x*40.+s.z*90., tt=uT*uK.w*(.6+.8*s.y); vec3 q=s+vec3(.83*tt+sin(uT*.7+ph)*.6+sin(uT*.23+ph*2.)*1.2,uT*uK.y*(.5+s.x)+sin(uT*.6+ph)*.35,.557*tt+cos(uT*.6+ph)*.6)/uBox; q.xz-=uCam.xz/uBox.xz; q=fract(q);
  vec3 p=vec3((q.x-.5)*uBox.x+uCam.x,uK.x+q.y*uBox.y,(q.z-.5)*uBox.z+uCam.z); float g=gust75(p.xz,uT); p.y+=g*.7; float d=distance(p,uCam),sz=uK.z*(.5+fract(s.y*17.))*(.8+.5*g);
  vec3 r=vec3(view[0][0],view[1][0],view[2][0]),up=vec3(view[0][1],view[1][1],view[2][1]); p+=(r*uv.x+up*uv.y)*sz; vU=uv; vA=smoothstep(1.5,5.,d)*smoothstep(.5,.4,abs(q.x-.5))*smoothstep(.5,.4,abs(q.z-.5))*smoothstep(0.,.1,q.y)*smoothstep(1.,.8,q.y)*(.45+.55*sin(uT*(2.+s.z*3.)+ph*3.)*.8+g*.3); gl_Position=viewProjection*vec4(p,1.); }`,
    `precision highp float; varying vec2 vU; varying float vA; uniform vec3 uCol; uniform float uAmt; void main(){ float r=length(vU), a=(smoothstep(1.,0.,r)*.35+smoothstep(.42,.22,r))*max(vA,0.)*uAmt; if(a<.01) discard; gl_FragColor=vec4(uCol*a,a); }`,
    { attributes: ['uv'], uniforms: ['uBox', 'uK', 'uCol', 'uAmt'], blend: 'add' }); this.mat.alphaMode = Constants.ALPHA_ONEONE;
    this.mat.setVector3('uBox', o.box); this.mat.setVector4('uK', { x: o.y0, y: o.rise, z: o.size, w: o.speed } as any);
    const m = this.mesh = new Mesh(name, bag.stage.scene), d = new VertexData(); d.positions = p; d.uvs = u; d.indices = ix; d.applyToMesh(m); m.material = this.mat; m.alwaysSelectAsActiveMesh = true; m.isPickable = false; m.alphaIndex = 50; bag.add(m);
  }
  update() { this.mat.setColor3('uCol', this.color); this.mat.setFloat('uAmt', this.amount); }
}
export const patchy = (x: number, z: number) => noise(x * 0.23 + 17, z * 0.23);
export type { RGB };
