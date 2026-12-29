import { BaseTexture, Material, MaterialDefines, MaterialPluginBase, Mesh, MirrorTexture, Scene, UniformBuffer, VertexData } from '@babylonjs/core';
import type { Mood } from './flame';
import { fx, FX_FOG, FX_HEAD } from './flame';
import { Bag, Geo, type Lamp } from './floor22geo';

/**
 * Lamp light baked per vertex as a direction plus two strengths, then shaded per pixel against the normal map.
 * Dozens of flames for the price of two attributes. Also carries the moving water light and the polished-floor mirror.
 */
export class LampPlugin extends MaterialPluginBase {
  /** Share of the mirror picture on flat, upward faces. */ mirror = 0;
  /** Strength of the lamp glint: 0 for chalky stone, 1 for wet or polished. */ gloss = 0;
  constructor(m: Material, private mood: Mood, private env: { caustic: number }) { super(m, 'DgLamp', 212, { DGLAMP: false }); this._enable(true); }
  override prepareDefines(d: MaterialDefines) { (d as any).DGLAMP = true; }
  override getClassName() { return 'DgLampPlugin'; }
  override getAttributes(a: string[]) { a.push('lampD', 'lampI'); }
  override getUniforms() { return { ubo: [{ name: 'dgCool', size: 4, type: 'vec4' }, { name: 'dgWarm', size: 4, type: 'vec4' }, { name: 'dgK', size: 4, type: 'vec4' }], fragment: '#ifdef DGLAMP\nuniform vec4 dgCool; uniform vec4 dgWarm; uniform vec4 dgK;\n#endif' }; }
  override bindForSubMesh(u: UniformBuffer) { const c = this.mood.torch, w = this.mood.warm; u.updateFloat4('dgCool', c.r, c.g, c.b, this.mood.time); u.updateFloat4('dgWarm', w.r, w.g, w.b, this.mirror); u.updateFloat4('dgK', this.gloss, this.env.caustic, 0, 0); }
  override getCustomCode(type: string): Record<string, string> | null {
    if (type === 'vertex') return { CUSTOM_VERTEX_DEFINITIONS: '#ifdef DGLAMP\nattribute vec3 lampD; attribute vec2 lampI; varying vec3 vLampD; varying vec2 vLampI;\n#endif', CUSTOM_VERTEX_MAIN_END: '#ifdef DGLAMP\nvLampD=lampD; vLampI=lampI;\n#endif' };
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `#ifdef DGLAMP
varying vec3 vLampD; varying vec2 vLampI;
float dgWeb(vec2 p,float t){ vec2 q=p; float s=0.; for(int k=0;k<3;k++){ float e=t*(.7+.22*float(k)); q=p+vec2(cos(e-q.x)+sin(e+q.y*1.1),sin(e-q.y)+cos(e+q.x*.9)); s+=abs(sin(q.x+q.y*.5)*cos(q.y-q.x*.4)); } s/=3.; return pow(smoothstep(.75,.12,s),3.); }
#endif`,
      CUSTOM_FRAGMENT_BEFORE_FOG: `
#ifdef DGLAMP
  { float t=dgCool.w, dl=length(vLampD); vec3 L=vLampD/max(dl,.001); float nl=dot(normalW,L);
  float f1=.94+.06*sin(t*2.1+vPositionW.x*.4)*sin(t*1.3+vPositionW.z*.5), f2=.91+.09*sin(t*9.+vPositionW.x*.7)*sin(t*6.1+vPositionW.z*.6);
  float w=mix(.55,.16+1.0*smoothstep(-.25,1.,nl),clamp(dl,0.,1.));
  vec3 I=dgCool.rgb*vLampI.x*f1+dgWarm.rgb*vLampI.y*f2; vec3 alb=baseColor.rgb*diffuseColor;
  color.rgb+=alb*I*w;
  float sp=pow(max(dot(normalW,normalize(L+viewDirectionW)),0.),28.); color.rgb+=I*sp*dgK.x*dl*.5;
  if(dgK.y>0.){ vec3 a=abs(normalW); vec2 q=a.y>.6?vPositionW.xz:(a.x>a.z?vPositionW.zy:vPositionW.xy); float web=dgWeb(q*.95,t*.8); color.rgb+=alb*dgCool.rgb*web*dgK.y*(.12+vLampI.x*1.2)*smoothstep(26.,6.,length(vEyePosition.xyz-vPositionW)); }
#ifdef REFLECTION
  float fr=1.-max(dot(normalW,viewDirectionW),0.); color.rgb+=reflectionColor.rgb*dgWarm.w*(.22+.78*fr*fr)*smoothstep(.02,.12,baseColor.b);
#endif
  }
#endif` };
  }
}
/** Cloth, vines and weed stir: vertex alpha below 1 is how far a vertex may move. */
export class SwayPlugin extends MaterialPluginBase {
  constructor(m: Material, private mood: Mood, private amp = 0.16) { super(m, 'DgSway', 206, { DGSWAY: false }); this._enable(true); }
  override prepareDefines(d: MaterialDefines) { (d as any).DGSWAY = true; }
  override getClassName() { return 'DgSwayPlugin'; }
  override getUniforms() { return { ubo: [{ name: 'dgSway', size: 2, type: 'vec2' }], vertex: '#ifdef DGSWAY\nuniform vec2 dgSway;\n#endif' }; }
  override bindForSubMesh(u: UniformBuffer) { u.updateFloat2('dgSway', this.mood.time, this.amp); }
  override getCustomCode(type: string): Record<string, string> | null {
    return type !== 'vertex' ? null : { CUSTOM_VERTEX_UPDATE_WORLDPOS: `
#if defined(DGSWAY) && defined(VERTEXCOLOR)
  { float k=(1.-color.a)*dgSway.y, t=dgSway.x, ph=worldPos.x*.8+worldPos.z*.6; worldPos.x+=k*(sin(t*.8+ph)+.4*sin(t*2.1+ph*2.3+worldPos.y)); worldPos.z+=k*(cos(t*.65+ph*1.2)+.35*sin(t*1.9+ph*1.7+worldPos.y*1.3)); }
#endif` };
  }
}
/** Turns a finished Geo into a mesh with baked lamps. sway(p) in 0..1 frees a vertex to move. */
export function bake(g: Geo, name: string, mat: Material, scene: Scene, lamps: Lamp[], sway?: (x: number, y: number, z: number, v: number) => number): Mesh {
  const N = g.p.length / 3, D = new Float32Array(N * 3), I = new Float32Array(N * 2), p = g.p, n = g.n;
  const cells = new Map<number, Lamp[]>(), C = 4, key = (x: number, z: number) => Math.floor(x / C) * 4096 + Math.floor(z / C);
  for (const l of lamps) for (let x = Math.floor((l.x - l.r) / C); x <= Math.floor((l.x + l.r) / C); x++) for (let z = Math.floor((l.z - l.r) / C); z <= Math.floor((l.z + l.r) / C); z++) { const k = x * 4096 + z; let a = cells.get(k); if (!a) cells.set(k, (a = [])); a.push(l); }
  for (let k = 0; k < N; k++) {
    const X = p[k * 3], Y = p[k * 3 + 1], Z = p[k * 3 + 2], near = cells.get(key(X, Z)); if (!near) continue; let sx = 0, sy = 0, sz = 0, s = 0;
    for (const l of near) { const dx = l.x - X, dy = l.y - Y, dz = l.z - Z, q = dx * dx + dy * dy + dz * dz; if (q >= l.r * l.r) continue; const d = Math.sqrt(q) || 1, a = 1 - d / l.r, e = l.k * a * a * (0.35 + 0.65 * Math.max(0, (dx * n[k * 3] + dy * n[k * 3 + 1] + dz * n[k * 3 + 2]) / d)); I[k * 2 + l.ch] += e; s += e; sx += dx / d * e; sy += dy / d * e; sz += dz / d * e; }
    if (s > 0) { D[k * 3] = sx / s; D[k * 3 + 1] = sy / s; D[k * 3 + 2] = sz / s; }
  }
  const m = new Mesh(name, scene), d = new VertexData(), c = new Float32Array(g.c); if (sway) for (let k = 0; k < N; k++) c[k * 4 + 3] = 1 - sway(p[k * 3], p[k * 3 + 1], p[k * 3 + 2], g.u[k * 2 + 1]);
  d.positions = new Float32Array(p); d.normals = new Float32Array(n); d.uvs = new Float32Array(g.u); d.colors = c; d.indices = new Uint32Array(g.i); d.applyToMesh(m);
  m.setVerticesData('lampD', D, false, 3); m.setVerticesData('lampI', I, false, 2); m.material = mat; m.isPickable = false; m.hasVertexAlpha = false; return m;
}
/** Shallow water lying over the paving. uv.x of each vertex is the depth in metres; it fades out where that reaches zero. */
export class Shallows {
  constructor(bag: Bag, data: BaseTexture, mirror: MirrorTexture, g: Geo) {
    const mat = fx(bag, 'dgWater', `${FX_HEAD} attribute vec2 uv; varying vec3 vP; varying vec4 vC; varying float vD; void main(){ vP=position; vD=uv.x; vC=viewProjection*vec4(position,1.); gl_Position=vC; }`,
      `precision highp float; varying vec3 vP; varying vec4 vC; varying float vD; uniform sampler2D nz,mir; ${FX_FOG}
vec2 h2(vec2 p){ return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453); }
void main(){ vec2 p=vP.xz; float dist=distance(vP,uCam); vec3 V=(uCam-vP)/dist;
  vec2 a=texture2D(nz,p*.06+vec2(uT*.010,uT*.007)).rb-.5, b=texture2D(nz,p*.17+vec2(-uT*.016,uT*.013)).rb-.5; vec2 w=a*.5+b*.35;
  float rg=0.; for(int i=0;i<2;i++){ vec2 q=p*(i==0?.42:.31)+float(i)*7.3, c=floor(q); vec2 r=h2(c); float t=fract(uT*(.16+r.x*.12)+r.y); vec2 d=fract(q)-(.3+.4*r); float l=length(d); float k=smoothstep(.05,0.,abs(l-t*.42))*(1.-t)*(1.-t); rg+=k; w+=normalize(d+.0001)*k*.9; }
  float d=vD+(a.x+b.y*.5)*.10; float al=smoothstep(.0,.075,d); if(al<.01) discard;
  vec3 n=normalize(vec3(w.x*.5,1.,w.y*.5)); float fr=pow(1.-max(dot(V,n),0.),3.);
  vec2 s=vC.xy/vC.w*.5+.5+w*.045; vec3 ref=texture2D(mir,clamp(s,.002,.998)).rgb;
  vec3 col=mix(vec3(.26,.62,.58),vec3(.05,.33,.36),smoothstep(.0,.45,d));
  float edge=smoothstep(.055,.022,d)*smoothstep(.0,.014,d); col+=vec3(.45,.75,.68)*edge*.55+vec3(.6,.95,.9)*rg*.45;
  col=mix(col,ref*1.12,clamp(.24+fr*.7,0.,.85)); float o=al*mix(.30,.80,smoothstep(.0,.40,d))+fr*.35*al; col=mix(uFog.rgb,col,max(fogK(vP),.2)); gl_FragColor=vec4(col,clamp(o,0.,.96)); }`,
      { attributes: ['uv'], samplers: ['nz', 'mir'] });
    mat.setTexture('nz', data); mat.setTexture('mir', mirror); const m = g.build('dgWater', mat, bag.stage.scene); m.alphaIndex = 1; bag.still(m, { receive: false });
  }
}
