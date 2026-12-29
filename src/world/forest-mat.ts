import { type BaseTexture, Constants, Material, MaterialDefines, MaterialPluginBase, RawTexture, RawTexture2DArray, type Scene, type StandardMaterial, Texture, type UniformBuffer } from '@babylonjs/core';
import { gfx } from '../render/gfx';
import { toon } from '../render/toon';
import { grab } from './forest-way';

/**
 * Surfaces of the old-growth forest: scanned bark, rock, moss, dead leaves and earth (tiling, in two texture arrays), the baked
 * shape of trunks and boulders ('solid'), and one atlas of leaves. Three materials draw everything. Same light as the bamboo way.
 */
const LAYERS: [folder: string, name: string][] = [['forest', 'bark1'], ['forest', 'bark2'], ['nature', 'slab'], ['nature', 'moss'], ['nature', 'litter'], ['forest', 'dirt']];
/** Light on these surfaces. sun, amb: gains; leaf: light through leaves; glint: shine of leaves; dapple: 0 none .. 1 strong spots of sun. */
export const forestLook = { sun: 2.7, amb: 0.92, leaf: 1, glint: 2, dapple: 0.65, moss: 1 };

export class ForestTex {
  readonly col: RawTexture2DArray; readonly nor: RawTexture2DArray; readonly solid: RawTexture; readonly tint: RawTexture; readonly leaf: RawTexture; readonly leafN: RawTexture;
  /** 0 until everything is on the graphics card, then 1. */ ready = false; private dead = false; private S: number; private A: number; private job: Promise<void> | null = null;
  constructor(private scene: Scene) {
    const low = gfx.quality === 'low', S = (this.S = low ? 512 : 1024), A = (this.A = low ? 1024 : 2048), aniso = low ? 2 : 8;
    const arr = (n: string) => { const t = new RawTexture2DArray(null, S, S, LAYERS.length, Constants.TEXTUREFORMAT_RGBA, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE); t.name = n; t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE; t.anisotropicFilteringLevel = aniso; return t; };
    const one = (n: string, w: number, h: number, an: number) => { const t = new RawTexture(null, w, h, Constants.TEXTUREFORMAT_RGBA, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE); t.name = n; t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE; t.anisotropicFilteringLevel = an; return t; };
    this.col = arr('forestCol'); this.nor = arr('forestNor'); this.solid = one('forestSolid', A, A, 4); this.tint = one('forestTint', A / 2, A * 3 / 16, 2); this.leaf = one('forestLeaf', A, A, low ? 2 : 4); this.leaf.hasAlpha = true; this.leafN = one('forestLeafN', A / 2, A / 2, 2);
  }
  load(): Promise<void> { return (this.job ??= this.run()); }
  /** Decodes off the main thread and uploads at most a quarter of a big picture per frame. */
  private async run(): Promise<void> {
    const { S, A } = this, e = this.scene.getEngine() as any, gl = e._gl as WebGL2RenderingContext, frame = () => new Promise<void>((d) => e.onEndFrameObservable.addOnce(() => d()));
    // The driver stops everything when it is handed more than it has sent on: let each piece leave first.
    const rest = async () => { gl.flush(); await new Promise((d) => setTimeout(d, 24)); await frame(); };
    const get = async (f: string, w: number, h: number) => { return createImageBitmap(await grab(`${import.meta.env.BASE_URL}tex/${f}.webp`), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none', resizeWidth: w, resizeHeight: h, resizeQuality: 'medium' }); };
    const put = (t: BaseTexture, target: number, f: () => void) => { const it = t.getInternalTexture(); if (!it || this.dead) return; e._bindTextureDirectly(target, it, true); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); f(); e._bindTextureDirectly(target, null, true); e._unpackFlipYCached = null; };
    for (let k = 0; k < LAYERS.length; k++) for (const [t, s] of [[this.col, 'c'], [this.nor, 'n']] as const) { const b = await get(`${LAYERS[k][0]}/${LAYERS[k][1]}_${s}`, S, S); await rest(); if (this.dead) return; put(t, gl.TEXTURE_2D_ARRAY, () => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, k, S, S, 1, gl.RGBA, gl.UNSIGNED_BYTE, b)); b.close(); }
    for (const [t, f, w, h] of [[this.solid, 'solid_n', A, A], [this.tint, 'solid_c', A / 2, A * 3 / 16], [this.leaf, 'leaf_c', A, A], [this.leafN, 'leaf_n', A / 2, A / 2]] as const) {
      const b = await get('forest/' + f, w, h), n = Math.ceil(h / 256);
      for (let k = 0; k < n; k++) { const y = k * 256, H = Math.min(256, h - y), c = await createImageBitmap(b, 0, y, w, H, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); await rest(); if (this.dead) return; put(t, gl.TEXTURE_2D, () => gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, w, H, gl.RGBA, gl.UNSIGNED_BYTE, c)); c.close(); }
      b.close(); await frame(); put(t, gl.TEXTURE_2D, () => gl.generateMipmap(gl.TEXTURE_2D));
    }
    for (const t of [this.col, this.nor]) { await frame(); put(t, gl.TEXTURE_2D_ARRAY, () => gl.generateMipmap(gl.TEXTURE_2D_ARRAY)); }
    if (!this.dead) this.ready = true;
  }
  dispose() { this.dead = true; for (const t of [this.col, this.nor, this.solid, this.tint, this.leaf, this.leafN]) t.dispose(); }
}

/**
 * 'splat' per vertex.
 * solid: metres around, metres along, layer (0,1 bark, 2 rock; +10 = not baked, uv.x is its ambient occlusion; +20 = broken wood), moss.
 * leaf: ambient occlusion, how far the wind moves it, colour chance, shine.
 * ground: path 0..1, moss, edge fade, darkness. Instances carry 'color': rgb tint, a = moss (solid).
 */
type Mode = 'solid' | 'leaf' | 'ground';
export interface Shared { time: number; cam: { x: number; y: number; z: number }; /** 0..1: the forest grows in. */ grow: number }
const DEFS = { solid: 'FRS', leaf: 'FRL', ground: 'FRG' } as const;
const LIB = `
uniform highp sampler2DArray frCol; uniform highp sampler2DArray frNor;
vec3 frX,frY;
vec3 frC(float L,vec2 u,vec2 a,vec2 b){ return textureGrad(frCol,vec3(u,L),a,b).rgb; }
vec3 frS(float L,vec2 u,vec2 a,vec2 b){ vec3 n=textureGrad(frNor,vec3(u,L),a,b).rgb; n.xy=n.xy*2.-1.; return n; }
void frTop(float L,vec3 p,float s,out vec3 c,out vec3 d,out float r){ vec2 a=frX.xz*s,b=frY.xz*s; c=frC(L,p.xz*s,a,b); vec3 n=frS(L,p.xz*s,a,b); d=vec3(n.x,0.,n.y); r=n.z; }
void frTri(float L,vec3 p,vec3 g,float s,out vec3 c,out vec3 d,out float r){ vec3 w=pow(abs(g),vec3(5.)); w=max(w/(w.x+w.y+w.z)-.08,0.); w/=w.x+w.y+w.z; c=d=vec3(0.); r=0.; vec3 n;
  if(w.y>0.){ c+=w.y*frC(L,p.xz*s,frX.xz*s,frY.xz*s); n=frS(L,p.xz*s,frX.xz*s,frY.xz*s); d+=w.y*vec3(n.x,0.,n.y); r+=w.y*n.z; }
  if(w.x>0.){ c+=w.x*frC(L,p.zy*s,frX.zy*s,frY.zy*s); n=frS(L,p.zy*s,frX.zy*s,frY.zy*s); d+=w.x*vec3(0.,n.y,n.x); r+=w.x*n.z; }
  if(w.z>0.){ c+=w.z*frC(L,p.xy*s,frX.xy*s,frY.xy*s); n=frS(L,p.xy*s,frX.xy*s,frY.xy*s); d+=w.z*vec3(n.x,n.y,0.); r+=w.z*n.z; } }
vec3 frMoss(float a,float b){ return mix(vec3(.80,.90,.95),vec3(1.55,1.30,.85),a)*mix(.7,1.35,b); }`;
/** Slope of a picture laid along a surface: directions of u and v in the world, from screen derivatives. */
const TB = `float s=sign(a.x*b.y-a.y*b.x); vec3 T=normalize((frX*b.y-frY*a.y)*s+1e-5),B=normalize((frY*a.x-frX*b.x)*s+1e-5);`;

const BODY: Record<Mode, string> = {
  solid: `
  { float lay=vSplat.z; vec3 tint=vColor.rgb,N0=normalize(vNormalW); frAo=1.; float mossy=vColor.a+vSplat.w; bool baked=lay<9.5,torn=lay>19.5; if(torn){ N0=normalize(cross(frX,frY)); N0*=dot(N0,viewDirectionW)<0.?-1.:1.; } float low=max(vFrH,0.);
    if(baked){ vec4 k=texture2D(diffuseSampler,vDiffuseUV); vec3 o=k.xyz*2.-1.; N0=normalize(o.x*vFrA+o.y*vFrB+o.z*cross(vFrA,vFrB)*vFrS); frAo=k.a; } else frAo=vDiffuseUV.x;
    vec3 c,d; float r,h=.5; vec3 n;
    if(lay>1.5&&lay<9.5){
      frTri(2.,vPositionW+tint*3.,N0,.55,c,d,r); float l=frLum(c); vec3 base=texture2D(frTint,vec2(vDiffuseUV.x,vDiffuseUV.y*2.6667)).rgb; c=base*mix(.55,1.5,smoothstep(.05,.50,l))*tint; n=normalize(N0+d*.9*frNear); r=mix(.62,.95,r); h=l;
      c*=mix(vec3(1.),vec3(.80,.88,.74),smoothstep(.45,.75,n2.g)*.6);
      c=mix(c,vec3(.44,.46,.38),smoothstep(.60,.70,n3.g*.55+n2.b*.2+n1.g*.35)*.35);
    } else if(torn){ vec2 q=vSplat.xy; vec4 g=texture2D(toonNzN,q*vec2(9.,.9)),g2=texture2D(toonNzN,q*1.7+.3);
      // Sawn and rotting: year rings run round the heart (uv.x is .9 at the rim, .6 in the middle), cracks cross them, the heart crumbles.
      float R=clamp((.9-vDiffuseUV.x)/.3,0.,1.),w=R*9.+g2.g*2.2,ring=smoothstep(.25,.8,abs(fract(w)-.5)*2.),crack=smoothstep(.60,.70,g.g*.6+g2.r*.45),rot=smoothstep(.55,.95,R+(g2.b-.5)*.7);
      c=mix(vec3(.66,.50,.33),vec3(.42,.29,.18),ring); c=mix(c,vec3(.36,.25,.16)*mix(.7,1.4,g.g),rot*.75); c=mix(c,vec3(.17,.11,.07),crack*.6); c=mix(c,vec3(.34,.40,.20),smoothstep(.55,.75,g2.a+(1.-R)*.18)*.5)*tint; n=normalize(N0+vec3(0.,g.b-.5,g.a-.5)*1.1); r=.9; frAo=.95; }
    else { float L=mod(lay,10.); vec2 span=L<.5?vec2(1.3333,.66667):vec2(.66667); vec2 uv=vSplat.xy*span,a=dFdx(uv),b=dFdy(uv); c=frC(L,uv,a,b)*(L<.5?vec3(.80,.74,.66):vec3(1.12,1.05,.95))*tint*mix(.72,1.25,n1.g); vec3 k=frS(L,uv,a,b); h=k.z; r=.92; ${TB}
      n=normalize(N0+(T*k.x+B*k.y)*(baked?1.05:1.3)*frNear); c*=mix(.55,1.12,smoothstep(.15,.65,h)); frAo*=mix(.6,1.,smoothstep(.1,.5,h));
      // Green film on the side the sun never reaches, and up from the foot.
      float shade=.5-.5*dot(N0,normalize(vec3(toonSunDir.x,0.,toonSunDir.z))); c=mix(c,c*vec3(.62,.86,.36),smoothstep(.35,.8,shade*.6+n2.r*.5+.18-low*.05)*.42);
      if(baked) mossy+=.72*exp(-low*1.15)+.20*shade*exp(-low*.28)-.24; }
    float up=n.y*.45+N0.y*.55, m=torn?0.:smoothstep(0.,.20,up*.95-.60+mossy*.85*frP.y+(n2.g-.5)*.80+(n3.r-.5)*.45-(h-.5)*.25);
    if(m>.01){ vec3 c2,d2; float r2; frTri(3.,vPositionW,N0,.62,c2,d2,r2); float thick=(n3.g*.6+n2.r*.4); c2*=frMoss(n2.r,n3.g)*1.02; c=mix(c,c2,m); n=normalize(mix(n,N0+(d2*1.7+vec3(n3.b-.5,(thick-.5)*.6,n3.a-.5)*1.3)*frNear,m*.92)); r=mix(r,.96,m); frAo=mix(frAo,min(1.,frAo*1.15),m); }
    if(lay<19.5) frAo*=mix(.42,1.,smoothstep(-.05,.55,low+(n3.r-.5)*.2));
    baseColor.rgb=c; normalW=n; frRo=r; }`,
  leaf: `
  { vec4 k=texture2D(frLeafN,vDiffuseUV); vec2 e=k.xy*2.-1.; vec2 a=dFdx(vDiffuseUV),b=dFdy(vDiffuseUV); frX=dFdx(vPositionW); frY=dFdy(vPositionW); ${TB}
    vec3 N0=normalize(vNormalW); normalW=normalize(N0+(T*e.x+B*e.y)*1.15*frNear); frAo=vSplat.x; float v=fract(vSplat.z*7.31+vFrR*3.7);
    vec3 c=baseColor.rgb*mix(.78,1.2,n1.g); c*=mix(vec3(.86,.98,1.05),vec3(1.14,1.02,.84),v*.7+n1.r*.3); c=mix(vec3(frLum(c)),c,.80); baseColor.rgb=c; frRo=mix(.60,.34,vSplat.w); frThin=step(.5,frP.z)*smoothstep(.0,.05,c.g-c.r*.90); }`,
  ground: `
  { float edge=vSplat.z; if(edge+(n3.g-.5)*.7+(n2.g-.5)*.6<.32) discard; vec3 c,d,c2,d2; float r,r2; vec3 N0=normalize(vNormalW); float P=smoothstep(.25,.75,vSplat.x+(n2.g-.5)*.55+(n3.r-.5)*.2);
    frTop(4.,vPositionW,.46,c,d,r); c*=1.55*mix(vec3(.80,.80,.80),vec3(1.25,1.02,.78),n1.g);
    if(P>.01){ frTop(5.,vPositionW,.40,c2,d2,r2); float worn=smoothstep(.55,.95,vSplat.x+(n2.r-.5)*.4); c2*=vec3(1.68,1.80,1.70)*mix(.75,1.3,n2.r*.6+n1.r*.4)*mix(.85,1.15,worn); c2=mix(vec3(frLum(c2)),c2,.52); float keep=smoothstep(.62,.40,frLum(c)*.6+n3.g*.55+worn*.22); c=mix(c,c2,P*(1.-keep*.75*(1.-worn*.6))); d=mix(d,d2*1.35,P); r=mix(r,r2,P); }
    float m=smoothstep(0.,.28,vSplat.y-.55+(n2.r-.5)*1.1+(n3.g-.5)*.5-frLum(c)*.4)*(1.-P*.92); if(m>.01){ frTop(3.,vPositionW,.6,c2,d2,r2); c=mix(c,c2*frMoss(n2.g,n3.r)*1.1,m); d=mix(d,d2*1.6+vec3(n3.b-.5,0.,n3.a-.5)*1.1,m); r=mix(r,.95,m); }
    baseColor.rgb=c*mix(.42,1.,vSplat.w); normalW=normalize(N0+d*1.25*frNear); frRo=r; frAo=vSplat.w; }`,
};

class ForestSurface extends MaterialPluginBase {
  constructor(m: Material, private mode: Mode, private t: ForestTex, private nz: BaseTexture, private sh: Shared, private o: { far: number; thin: number; sway: number }) { super(m, 'ForestSurface', 190, { [DEFS[mode]]: false }, false); this._pluginManager._addPlugin(this); this._enable(true); }
  override prepareDefines(d: MaterialDefines) { (d as any)[DEFS[this.mode]] = true; }
  override getClassName() { return 'ForestSurface'; }
  override getSamplers(s: string[]) { s.push('toonNzN'); if (this.mode === 'leaf') s.push('frLeafN'); else s.push('frCol', 'frNor'); if (this.mode === 'solid') s.push('frTint'); }
  override getAttributes(a: string[]) { a.push('splat'); }
  override getUniforms() { const v = ['frP', 'frW', 'frLt', 'frLu']; return { ubo: v.map((name) => ({ name, size: 4, type: 'vec4' })), vertex: v.map((n) => `uniform vec4 ${n};`).join('\n'), fragment: v.map((n) => `uniform vec4 ${n};`).join('\n') }; }
  override bindForSubMesh(u: UniformBuffer) {
    const L = forestLook, s = this.sh; u.updateFloat4('frP', this.o.far, L.moss, this.o.thin, s.grow); u.updateFloat4('frW', s.time, this.o.sway, s.cam.x, s.cam.z); u.updateFloat4('frLt', L.sun, L.amb, L.leaf, L.glint); u.updateFloat4('frLu', L.dapple, 0, 0, 0);
    u.setTexture('toonNzN', this.nz); if (this.mode === 'leaf') u.setTexture('frLeafN', this.t.leafN); else { u.setTexture('frCol', this.t.col); u.setTexture('frNor', this.t.nor); } if (this.mode === 'solid') u.setTexture('frTint', this.t.tint);
  }
  override getCustomCode(type: string): Record<string, string> | null {
    const m = this.mode, solid = m === 'solid', leaf = m === 'leaf';
    if (type === 'vertex') return {
      CUSTOM_VERTEX_DEFINITIONS: `attribute vec4 splat; varying vec4 vSplat; ${solid ? 'varying vec3 vFrA; varying vec3 vFrB; varying float vFrS;' : ''} varying float vFrH; varying float vFrR;`,
      CUSTOM_VERTEX_UPDATE_WORLDPOS: m === 'ground' ? 'vFrH=0.; vFrR=0.;' : `
  { vec3 o=finalWorld[3].xyz; vFrH=worldPos.y-o.y; vFrR=fract(dot(o.xz,vec2(.7317,.4193))); ${solid ? 'vFrA=normalize(finalWorld[0].xyz); vFrB=normalize(finalWorld[1].xyz); vFrS=1.;' : `
    // Wind: gusts cross the wood; leaves shiver, whole plants lean a little. splat.y says how loosely a vertex is held.
    float t=frW.x, g=.35+.65*smoothstep(-.4,1.,sin(dot(o.xz,vec2(.09,.055))-t*.7+1.3*sin(o.x*.05+t*.13))), ph=dot(o.xz,vec2(2.3,1.7))+dot(worldPos.xz,vec2(.8,.6)), f=splat.y*g;
    worldPos.xz+=vec2(.8,.45)*f*frW.y*(.6*sin(t*1.7+ph)+.4*sin(t*2.9+ph*1.7)); worldPos.y+=f*frW.y*.6*sin(t*2.3+ph*1.3); worldPos.xyz+=vec3(.5,.9,.5)*f*.010*sin(t*7.+dot(worldPos.xyz,vec3(4.1,3.3,3.7)));`}
    // Small things shrink into the ground before they are switched off, so nothing pops.
    if(frP.x>0.){ float q=distance(o.xz,frW.zw); worldPos.xyz=mix(o,worldPos.xyz,smoothstep(frP.x,frP.x*.78,q*(.92+.16*vFrR))*frP.w); }
    else if(frP.w<1.) worldPos.xyz=mix(o,worldPos.xyz,frP.w); }`,
      CUSTOM_VERTEX_MAIN_END: 'vSplat=splat;',
    };
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `uniform sampler2D toonNzN; varying vec4 vSplat; varying float vFrH; varying float vFrR; float frRo,frAo,frThin,frNear; float frLum(vec3 c){ return dot(c,vec3(.3,.59,.11)); }\n${solid ? 'varying vec3 vFrA; varying vec3 vFrB; varying float vFrS; uniform sampler2D frTint;' : ''}\n${leaf ? 'uniform sampler2D frLeafN; vec3 frX,frY;' : LIB}`,
      // Thin leaves would vanish in small mip levels: the smaller the level, the more generous the test.
      ...(leaf ? { '!if\\s*\\(baseColor\\.a<alphaCutOff\\)': '{ vec2 z=fwidth(vDiffuseUV)*2048.; baseColor.a*=1.+.16*clamp(log2(max(z.x,z.y)*.7),0.,4.)*step(.12,baseColor.a); } if (baseColor.a<alphaCutOff)' } : {}),
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
{ frRo=.8; frAo=1.; frThin=0.; float dist=length(vEyePosition.xyz-vPositionW); frNear=1.-.6*smoothstep(12.,50.,dist);
  vec4 n1=texture2D(toonNzN,vPositionW.xz*.043+vPositionW.y*.021)${leaf ? ';' : ',n2=texture2D(toonNzN,vPositionW.xz*.21+vPositionW.yy*vec2(.13,.17)),n3=texture2D(toonNzN,vPositionW.xz*.93+vPositionW.yy*vec2(.61,.71)); frX=dFdx(vPositionW); frY=dFdy(vPositionW);'}
  ${BODY[m]}
}`,
    };
  }
}
/** Hard warm sun broken into spots by the crowns, dim green shade, light through leaves, sharp glints. Runs after toon's own. */
class ForestShade extends MaterialPluginBase {
  constructor(m: Material) { super(m, 'ForestShade', 205, { FRSH: false }); this._enable(true); }
  override prepareDefines(d: MaterialDefines) { (d as any).FRSH = true; }
  override getClassName() { return 'ForestShade'; }
  override getCustomCode(type: string): Record<string, string> | null {
    return type !== 'fragment' ? null : { CUSTOM_FRAGMENT_BEFORE_FOG: `
{ vec3 alb=baseColor.rgb,L=toonSunDir,V=viewDirectionW,N=normalW; float up=N.y*.5+.5,ndl=dot(N,L),ndv=max(dot(N,V),.001);
  // Sunlight that finds its way through leaves far overhead, the same spot on everything along one ray.
  vec2 sp=vPositionW.xz-L.xz/max(L.y,.2)*vPositionW.y; float dp=texture2D(toonNzN,sp*.050).g*.55+texture2D(toonNzN,sp*.17+.37).r*.45; dp=smoothstep(.42,.60,dp); float dap=mix(1.,.10+1.25*dp,frLu.x);
  float wrap=frThin>0.?max(abs(ndl)*.55,(ndl+.5)/1.5*.45):max(ndl,0.); vec3 sun=toonSunCol*toonLit*frLt.x*dap;
  vec3 amb=mix(toonGround*.55,toonShadow,smoothstep(0.,.9,up))*toonCube(N)*frLt.y*frAo*(.75+.35*dp*frLu.x);
  vec3 c=alb*(amb+sun*wrap*mix(1.,frAo,.45));
  if(frThin>0.){ float back=pow(max(dot(V,-L)*.5+.5,0.),4.); c+=pow(alb,vec3(.85))*vec3(1.08,1.06,.52)*sun*frLt.z*frThin*(.06+.50*back)*(ndl<0.?1.:.5)*frAo; }
  float ro=clamp(frRo,.05,1.),a2=ro*ro; a2*=a2; vec3 H=normalize(V+L); float nh=max(dot(N,H),0.),q=nh*nh*(a2-1.)+1.,D=min(a2/(3.1416*q*q),24.),F=.04+.96*pow(1.-max(dot(V,H),0.),5.);
  float lf=step(.001,frThin); c+=sun*D*F*mix(max(ndl,0.)*.35,(.15+.85*max(ndl,0.))*.55*frLt.w,lf);
  float fr=pow(1.-ndv,5.),gl=(1.-ro)*(1.-ro); float ry=reflect(-V,N).y; vec3 env=mix(toonMist.rgb*.55,toonSky,smoothstep(.0,.7,ry)); c+=env*(.04+.96*fr*(1.-ro*.7))*gl*frAo*frLt.y*mix(1.2,.9,lf);
  c+=emissiveColor; float mist=(1.-exp(-toonDist*toonMist.a))*exp(-max(vPositionW.y,0.)*toonSurf.z); c=mix(c,toonMist.rgb*mix(vec3(1.),toonCube(-V),toonFx.w*.6),clamp(mist,0.,.8));
  color.rgb=c; }` };
  }
}

export function forestMat(scene: Scene, name: string, mode: Mode, t: ForestTex, nz: BaseTexture, sh: Shared, o: { /** Metres at which it has shrunk away; 0 = never. */ far?: number; /** 1: light passes through. */ thin?: number; /** Metres the loosest leaf swings. */ sway?: number } = {}): StandardMaterial {
  const leaf = mode === 'leaf', m = toon(scene, name, '#ffffff', { rim: 0, rough: 0.9, grain: 0, relief: 0, sss: 0, ...(leaf ? { map: t.leaf } : mode === 'solid' ? { map: t.solid } : {}) });
  if (leaf) { m.transparencyMode = Material.MATERIAL_ALPHATEST; m.alphaCutOff = 0.42; m.useAlphaFromDiffuseTexture = true; m.backFaceCulling = false; m.twoSidedLighting = false; } else m.transparencyMode = Material.MATERIAL_OPAQUE;
  if (mode === 'ground') m.zOffset = -2;
  new ForestSurface(m, mode, t, nz, sh, { far: o.far ?? 0, thin: o.thin ?? 1, sway: o.sway ?? 0.05 }); new ForestShade(m); return m;
}
