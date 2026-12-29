import { type BaseTexture, Constants, Material, MaterialDefines, MaterialPluginBase, RawTexture, RawTexture2DArray, type Scene, StandardMaterial, Texture, type UniformBuffer } from '@babylonjs/core';
import { gfx } from '../render/gfx';
import { toon, type ToonOpts } from '../render/toon';

/**
 * Photo-scanned surfaces for the bamboo way and the gorge (public/tex/nature, all CC0; see LICENSES.txt there).
 * All layers share two texture arrays, so one material can mix several of them and nothing is loaded twice.
 */
const LAYERS = ['moss', 'litter', 'slab', 'dark', 'wall', 'gravel', 'wood'] as const;
export const LAYER = { moss: 0, litter: 1, slab: 2, dark: 3, wall: 4, gravel: 5, wood: 6 };
/** Light for these surfaces: sun gain, ambient gain, light through leaves. The places tune it with the camera. */
export const natLook = { sun: 2.2, amb: 0.62, leaf: 1, wet: 0 };

export class NatureTex {
  readonly col: RawTexture2DArray; readonly nor: RawTexture2DArray; readonly leaves: RawTexture; private size: number; private started = false; private dead = false;
  /** 0 until everything is on the graphics card, then rises to 1: the ground fades from its painted look into the scanned one. */
  amount = 0; ready = false;
  constructor(private scene: Scene) {
    const S = (this.size = gfx.quality === 'low' ? 512 : 1024), arr = (n: string) => { const t = new RawTexture2DArray(null, S, S, LAYERS.length, Constants.TEXTUREFORMAT_RGBA, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE); t.name = n; t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE; t.anisotropicFilteringLevel = 8; return t; };
    this.col = arr('natCol'); this.nor = arr('natNor');
    this.leaves = new RawTexture(new Uint8Array(1024 * 1024 * 4), 1024, 1024, Constants.TEXTUREFORMAT_RGBA, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE); this.leaves.name = 'natLeaves'; this.leaves.hasAlpha = true; this.leaves.wrapU = this.leaves.wrapV = Texture.CLAMP_ADDRESSMODE; this.leaves.anisotropicFilteringLevel = 4;
  }
  /** Decodes off the main thread and uploads one picture per frame. */
  async load(): Promise<void> {
    if (this.started) return; this.started = true; const S = this.size, url = (f: string) => `${import.meta.env.BASE_URL}tex/nature/${f}.webp`;
    const get = async (f: string, s: number, alpha: PremultiplyAlpha) => { const r = await fetch(url(f)); if (!r.ok) throw new Error(f); return createImageBitmap(await r.blob(), { imageOrientation: 'flipY', premultiplyAlpha: alpha, colorSpaceConversion: 'none', ...(s < 1024 ? { resizeWidth: s, resizeHeight: s, resizeQuality: 'medium' as const } : {}) }); };
    const frame = () => new Promise<void>((d) => this.scene.getEngine().onEndFrameObservable.addOnce(() => d())), gl = (this.scene.getEngine() as unknown as { _gl: WebGL2RenderingContext })._gl;
    const put = (t: BaseTexture, target: number, f: (gl: WebGL2RenderingContext) => void) => { const e = this.scene.getEngine() as any, it = t.getInternalTexture(); if (!it) return; e._bindTextureDirectly(target, it, true); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); f(gl); e._bindTextureDirectly(target, null, true); e._unpackFlipYCached = null; };
    try {
      for (let k = 0; k < LAYERS.length; k++) for (const [t, s] of [[this.col, 'c'], [this.nor, 'n']] as const) { const b = await get(`${LAYERS[k]}_${s}`, S, 'none'); await frame(); if (this.dead) return; put(t, gl.TEXTURE_2D_ARRAY, (g) => g.texSubImage3D(g.TEXTURE_2D_ARRAY, 0, 0, 0, k, S, S, 1, g.RGBA, g.UNSIGNED_BYTE, b)); b.close(); }
      const l = await get('leaves', 1024, 'premultiply'); await frame(); if (this.dead) return; put(this.leaves, gl.TEXTURE_2D, (g) => { g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, 1024, 1024, g.RGBA, g.UNSIGNED_BYTE, l); g.generateMipmap(g.TEXTURE_2D); }); l.close();
      for (const t of [this.col, this.nor]) { await frame(); if (this.dead) return; put(t, gl.TEXTURE_2D_ARRAY, (g) => g.generateMipmap(g.TEXTURE_2D_ARRAY)); }
      this.ready = true;
    } catch (e) { console.warn('nature textures', e); }
  }
  dispose() { this.dead = true; this.col.dispose(); this.nor.dispose(); this.leaves.dispose(); }
}

/** ground: 'splat' = moss, gravel, wet, share of this look. rock: 'splat' = open air (AO), moss bias, wetness, brightness. leaf: photo atlas. culm: 'splat' = place between two nodes, angle, height 0..1. */
/* wood: 'splat' = metres across, metres along, moss bias, brightness. hang (moss curtains): metres along, 0 top .. 1 tip, seed, air. */
type Mode = 'ground' | 'rock' | 'leaf' | 'culm' | 'wood' | 'hang';
interface Surf { mode: Mode; layer: number; scale: number; moss: number; wet: number; tint: [number, number, number]; rough: number; bend: number }
const DEFS = { ground: 'NATG', rock: 'NATR', leaf: 'NATL', culm: 'NATC', wood: 'NATW', hang: 'NATH' } as const;

const LIB = `
uniform highp sampler2DArray natCol; uniform highp sampler2DArray natNor;
vec3 natN0,natX,natY; float natRo,natAo,natWet,natGl,natK,natThin;
vec3 natC(float L,vec2 u,vec2 a,vec2 b){ return textureGrad(natCol,vec3(u,L),a,b).rgb; }
vec3 natS(float L,vec2 u,vec2 a,vec2 b){ vec3 n=textureGrad(natNor,vec3(u,L),a,b).rgb; n.xy=n.xy*2.-1.; return n; }
// Colour and slope of a layer laid from above.
void natTop(float L,vec3 p,float s,out vec3 c,out vec3 d,out float r){ vec2 a=natX.xz*s,b=natY.xz*s; c=natC(L,p.xz*s,a,b); vec3 n=natS(L,p.xz*s,a,b); d=vec3(n.x,0.,n.y); r=n.z; }
// The same from three sides, leaving out the ones that do not count.
void natTri(float L,vec3 p,vec3 g,float s,out vec3 c,out vec3 d,out float r){ vec3 w=pow(abs(g),vec3(5.)); w=max(w/(w.x+w.y+w.z)-.06,0.); w/=w.x+w.y+w.z; c=d=vec3(0.); r=0.; vec3 n;
  if(w.y>0.){ c+=w.y*natC(L,p.xz*s,natX.xz*s,natY.xz*s); n=natS(L,p.xz*s,natX.xz*s,natY.xz*s); d+=w.y*vec3(n.x,0.,n.y); r+=w.y*n.z; }
  if(w.x>0.){ c+=w.x*natC(L,p.zy*s,natX.zy*s,natY.zy*s); n=natS(L,p.zy*s,natX.zy*s,natY.zy*s); d+=w.x*vec3(0.,n.y,n.x); r+=w.x*n.z; }
  if(w.z>0.){ c+=w.z*natC(L,p.xy*s,natX.xy*s,natY.xy*s); n=natS(L,p.xy*s,natX.xy*s,natY.xy*s); d+=w.z*vec3(n.x,n.y,0.); r+=w.z*n.z; } }
float natLum(vec3 c){ return dot(c,vec3(.3,.59,.11)); }
vec3 natMossTint(float a,float b){ return mix(vec3(.88,.86,1.15),vec3(1.45,1.18,1.0),a)*mix(.75,1.3,b); }`;

const BODY: Record<Mode, string> = {
  ground: `
  float k=vSplat.w*natA.x; natK=k; if(k>.003){
    vec3 c,d,c2,d2; float r,r2; float fine=vSplat.y>.5?1.:0.;
    vec2 q=vPositionW.xz; float steep=smoothstep(.80,.60,natN0.y+(n2.g-.5)*.25);
    if(vSplat.y<.98) natTop(1.,vPositionW,.42,c,d,r); else { c=d=vec3(0.); r=1.; } c*=1.75*mix(vec3(.85,.9,.95),vec3(1.2,1.05,.85),n1.g);
    float gv=smoothstep(.25,.75,vSplat.y+(n2.r-.5)*.5); if(gv>0.){ natTop(5.,vPositionW,.36,c2,d2,r2); c2*=natT.rgb*mix(.75,1.2,n1.r); if(fine>0.) c2=mix(vec3(natLum(c2)),c2,.25)*vec3(.50,.55,.55); c=mix(c,c2,gv); d=mix(d,d2,gv); r=mix(r,r2,gv); }
    float m=smoothstep(.0,.30,vSplat.x*1.5-.62+(n2.g-.5)*1.0+(n3.r-.5)*.5-natLum(c)*.5);
    if(m>0.){ natTop(0.,vPositionW,.55,c2,d2,r2); c2*=natMossTint(n2.r,n3.g)*1.25; c=mix(c,c2,m); d=mix(d,d2*1.6+vec3(n3.b-.5,0.,n3.a-.5)*1.1,m); r=mix(r,.95,m); }
    if(steep>0.){ natTri(natP.x,vPositionW,natN0,.22,c2,d2,r2); float mo=smoothstep(.35,.62,natN0.y+(n2.r-.5)*.8+natP.z); c2*=natT2.rgb*mix(.75,1.25,n1.g)*(fine>0.?.36:1.); c2=mix(c2,vec3(.13,.17,.045)*(.6+n3.g*.9),mo*.85); c=mix(c,c2,steep); d=mix(d,d2*1.5,steep); r=mix(r,mix(r2,.95,mo),steep); }
    natWet=clamp(vSplat.z*natP.w+(n2.r-.5)*.5*step(.01,vSplat.z),0.,1.); float pud=smoothstep(.56,.66,vSplat.z*natP.w*.44+(n1.r-.5)*.55+(.5-n2.g)*.75+.12-natLum(c)*.35)*step(.97,natN0.y);
    c*=mix(1.,.42,natWet); r=mix(r,.30,natWet*.8); c*=1.-.55*pud; r=mix(r,.05,pud); natGl=pud; d*=1.-pud*.96; d+=pud*vec3(n3.b-.5,0.,n3.a-.5)*.10;
    vec3 n=normalize(natN0+d*(1.-.5*smoothstep(12.,45.,dist)));
    baseColor.rgb=mix(baseColor.rgb,c,k); normalW=normalize(mix(normalW,n,k)); natRo=r; natAo=1.; }`,
  rock: `
  { vec3 c,d,c2,d2; float r,r2; float far1=1.-.5*smoothstep(15.,60.,dist); natTri(natP.x,vPositionW+vSplat.w*7.,natN0,natP.y,c,d,r);
    c*=natT.rgb*mix(.72,1.28,n1.r*.5+n2.g*.5); c=mix(c,c*vec3(1.12,1.0,.80),smoothstep(.5,.75,n2.r)*.6);
    vec3 n=normalize(natN0+d*1.25*far1); float up=n.y*.5+natN0.y*.5; float m=smoothstep(0.,.24,up-1.12+natP.z+vSplat.y+(n2.g-.5)*.75+(n3.r-.5)*.45);
    // Pale lichen on old stone.
    c=mix(c,vec3(.42,.44,.36)*natT.a,smoothstep(.66,.74,n3.g*.6+n2.b*.15+n1.g*.35)*.45*(1.-m));
    natWet=clamp(natP.w*(.55+.9*n2.r)+vSplat.z,0.,1.)*(1.-m*.7); c*=1.-.5*natWet; r=mix(r,.24,natWet*.85);
    if(m>0.){ natTri(0.,vPositionW,natN0,.7,c2,d2,r2); c2*=natMossTint(n2.r,n3.g)*1.2; c=mix(c,c2,m); n=normalize(mix(n,natN0+(d2*1.6+vec3(n3.b-.5,0.,n3.a-.5)*1.2)*far1,m)); r=mix(r,.95,m); }
    baseColor.rgb=c; normalW=n; natRo=r; natAo=vSplat.x; natK=1.; }`,
  wood: `
  { vec2 uv=vSplat.xy*natP.y,a=dFdx(uv),b=dFdy(uv); vec3 c=natC(6.,uv,a,b)*natT.rgb*vSplat.w*mix(.7,1.25,n1.g),d=natS(6.,uv,a,b); float r=d.z; float s=sign(a.x*b.y-a.y*b.x); vec3 T=normalize((natX*b.y-natY*a.y)*s+1e-5),B=normalize((natY*a.x-natX*b.x)*s+1e-5);
    vec3 n=normalize(natN0+(T*d.x+B*d.y)*1.3); float m=smoothstep(0.,.25,n.y-1.05+natP.z+vSplat.z+(n2.g-.5)*.8+(n3.r-.5)*.5); natWet=natP.w; c*=1.-.45*natWet; r=mix(r,.35,natWet*.7); vec3 c2,d2; float r2; if(m>0.){ natTop(0.,vPositionW,.7,c2,d2,r2); c=mix(c,c2*natMossTint(n2.r,n3.g)*1.1,m); r=mix(r,.95,m); n=normalize(mix(n,natN0+d2*1.4,m)); }
    baseColor.rgb=c; normalW=n; natRo=r; natAo=1.; natK=1.; }`,
  hang: `
  { float u=vSplat.x,v=vSplat.y; float L=texture2D(toonNzN,vec2(u*.31+vSplat.z*3.,.37)).g*.75+texture2D(toonNzN,vec2(u*1.9,vSplat.z)).r*.45,st=texture2D(toonNzN,vec2(u*2.7+vSplat.z,v*.22+vPositionW.y*.03)).g;
    if(v>L*1.05-.05||st<mix(.05,.62,v*v)) discard; vec3 c,d; float r; natTri(0.,vPositionW,natN0,.8,c,d,r); c*=natMossTint(n2.r*.6,n3.g)*mix(1.25,.6,v)*(.6+st*.8)*natT.rgb; baseColor.rgb=c; normalW=normalize(natN0+d*1.3+vec3(0.,.25,0.)); natRo=.92; natAo=vSplat.w*mix(1.,.7,v); natK=1.; }`,
  leaf: `
  { vec3 c=baseColor.rgb/max(baseColor.a,.25); c=mix(vec3(natLum(c)),c,natT.a)*natT.rgb*mix(.75,1.3,n1.g); natThin=1.; baseColor.rgb=c; natRo=natP.y; natAo=1.; natK=1.; normalW=normalize(normalW+vec3(0.,.25,0.)); }`,
  culm: `
  { float t=vSplat.x,h=vSplat.z; vec3 c=baseColor.rgb; float s=texture2D(toonNzN,vec2(vSplat.y*1.5+baseColor.r*9.,h*1.7)).g,s2=texture2D(toonNzN,vec2(vSplat.y*6.+baseColor.g*7.,h*5.)).r;
    c*=.62+.5*s+.35*s2; float ring=smoothstep(.045,.0,abs(t-.03)); c=mix(c,vec3(.30,.32,.24),smoothstep(.13,.05,t)*.75); c*=1.-ring*.75; c=mix(c,c*vec3(.55,.62,.5),smoothstep(.25,.0,h)*.8);
    float ms=smoothstep(.5,.75,s2+.5-h*3.2)*.8; c=mix(c,vec3(.10,.14,.035),ms); baseColor.rgb=c; natRo=mix(.42,.9,ms); natAo=.7+.6*smoothstep(0.,.12,h); natK=1.; normalW=normalize(normalW+vec3(0.,(smoothstep(.0,.06,t)-smoothstep(.06,.14,t))*.8,0.)); }`,
};

class NatSurface extends MaterialPluginBase {
  constructor(m: Material, private s: Surf, private t: NatureTex, private nz: BaseTexture) { super(m, 'NatSurface', 190, { [DEFS[s.mode]]: false }, false); this._pluginManager._addPlugin(this); this._enable(true); }
  override prepareDefines(d: MaterialDefines) { (d as any)[DEFS[this.s.mode]] = true; }
  override getClassName() { return 'NatSurface'; }
  override getSamplers(s: string[]) { s.push('toonNzN'); if (this.arrays) s.push('natCol', 'natNor'); }
  override getAttributes(a: string[]) { if (this.splat) a.push('splat'); }
  private get arrays() { return this.s.mode !== 'leaf' && this.s.mode !== 'culm'; }
  private get splat() { return this.s.mode !== 'leaf'; }
  override getUniforms() { const v = ['natA', 'natP', 'natT', 'natT2', 'natLt']; return { ubo: v.map((name) => ({ name, size: 4, type: 'vec4' })), fragment: v.map((n) => `uniform vec4 ${n};`).join('\n') }; }
  override bindForSubMesh(u: UniformBuffer) {
    const s = this.s; u.updateFloat4('natA', this.t.amount, 0, 0, 0); u.updateFloat4('natP', s.layer, s.mode === 'leaf' ? s.rough : s.scale, s.moss, s.wet); u.updateFloat4('natT', s.tint[0], s.tint[1], s.tint[2], s.bend); u.updateFloat4('natT2', 1.5, 1.45, 1.35, 0); u.updateFloat4('natLt', natLook.sun, natLook.amb, natLook.leaf, natLook.wet);
    u.setTexture('toonNzN', this.nz); if (this.arrays) { u.setTexture('natCol', this.t.col); u.setTexture('natNor', this.t.nor); }
  }
  override getCustomCode(type: string): Record<string, string> | null {
    const m = this.s.mode; if (type === 'vertex') return this.splat ? { CUSTOM_VERTEX_DEFINITIONS: 'attribute vec4 splat; varying vec4 vSplat;', CUSTOM_VERTEX_MAIN_END: 'vSplat=splat;' } : null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `uniform sampler2D toonNzN;\n${this.splat ? 'varying vec4 vSplat;' : ''}\n${this.arrays ? LIB : 'float natRo,natAo,natWet,natGl,natK,natThin; float natLum(vec3 c){ return dot(c,vec3(.3,.59,.11)); }'}`,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
{ natRo=.8; natAo=1.; natWet=natGl=natK=natThin=0.; float dist=length(vEyePosition.xyz-vPositionW);
  ${m === 'culm' ? '' : 'vec4 n1=texture2D(toonNzN,vPositionW.xz*.043+vPositionW.y*.021);'} ${!this.arrays ? '' : `vec4 n2=texture2D(toonNzN,vPositionW.xz*.21+vPositionW.yy*vec2(.13,.17)),n3=texture2D(toonNzN,vPositionW.xz*.93+vPositionW.yy*vec2(.61,.71));`}
  ${this.arrays ? 'natN0=normalize(vNormalW); natX=dFdx(vPositionW); natY=dFdy(vPositionW);' : ''}
  ${BODY[m]}
}`,
    };
  }
}
/** Replaces the soft steps of the painted look with plain light: hard sun, dim sky, wet glints, light through leaves. Runs after toon's own. */
class NatShade extends MaterialPluginBase {
  constructor(m: Material) { super(m, 'NatShade', 205, { NATSH: false }); this._enable(true); }
  override prepareDefines(d: MaterialDefines) { (d as any).NATSH = true; }
  override getClassName() { return 'NatShade'; }
  override getCustomCode(type: string): Record<string, string> | null {
    return type !== 'fragment' ? null : { CUSTOM_FRAGMENT_BEFORE_FOG: `
if(natK>.003){ vec3 alb=baseColor.rgb,L=toonSunDir,V=viewDirectionW,N=normalW; float up=N.y*.5+.5,ndl=dot(N,L),ndv=max(dot(N,V),.001);
  float wrap=natThin>0.?max(abs(ndl)*.55,(ndl+.5)/1.5*.45):max(ndl,0.); vec3 sun=toonSunCol*toonLit*natLt.x;
  vec3 amb=mix(toonGround*.55,toonShadow,smoothstep(0.,.9,up))*toonCube(N)*natLt.y*natAo;
  vec3 c=alb*(amb+sun*wrap);
  if(natThin>0.){ float back=pow(max(dot(V,-L)*.5+.5,0.),5.); c+=pow(alb,vec3(.85))*vec3(1.05,1.12,.50)*sun*natLt.z*(.05+.42*back)*(ndl<0.?1.:.45); }
  float ro=clamp(natRo+natThin*.0,.05,1.),a2=ro*ro; a2*=a2; vec3 H=normalize(V+L); float nh=max(dot(N,H),0.),q=nh*nh*(a2-1.)+1.,D=min(a2/(3.1416*q*q),30.),F=.04+.96*pow(1.-max(dot(V,H),0.),5.);
  c+=sun*D*F*max(ndl,0.)*.35*(1.-natThin*.6);
  float fr=pow(1.-ndv,5.),gl=(1.-ro)*(1.-ro); float ry=reflect(-V,N).y; vec3 env=mix(toonMist.rgb*.55,toonSky,smoothstep(.0,.7,ry)); c+=env*(.04+.96*fr*(1.-ro*.7))*gl*natAo*natLt.y*1.2;
  if(natGl>0.) c=mix(c,mix(toonMist.rgb*.5,toonSky*.9,smoothstep(.02,.5,ry))*natLt.y*1.35+sun*D*F*.4,natGl*(.10+.80*pow(1.-ndv,3.)));
  c+=emissiveColor; float mist=(1.-exp(-toonDist*toonMist.a))*exp(-max(vPositionW.y,0.)*toonSurf.z); c=mix(c,toonMist.rgb*mix(vec3(1.),toonCube(-V),toonFx.w*.6),clamp(mist,0.,.8));
  color.rgb=mix(color.rgb,c,natK); }` };
  }
}

export interface NatOpts { mode: Mode; layer?: number; /** Texture repeats per metre. */ scale?: number; /** 0 bare .. 1 thick on everything that faces up. */ moss?: number; wet?: number; tint?: [number, number, number]; rough?: number; /** Leaves: saturation. Stone: lichen. */ sat?: number; base?: ToonOpts }
export function natureMat(scene: Scene, name: string, t: NatureTex, nz: BaseTexture, o: NatOpts): StandardMaterial {
  const m = toon(scene, name, '#ffffff', { rim: 0, rough: 0.9, grain: 0, relief: 0, sss: 0, ...o.base, ...(o.mode === 'leaf' ? { map: t.leaves, twoSided: true } : {}) });
  if (o.mode === 'leaf') { m.transparencyMode = Material.MATERIAL_ALPHATEST; m.alphaCutOff = 0.32; m.useAlphaFromDiffuseTexture = true; m.backFaceCulling = false; m.twoSidedLighting = false; }
  if (o.mode === 'hang') m.backFaceCulling = false;
  new NatSurface(m, { mode: o.mode, layer: o.layer ?? LAYER.slab, scale: o.scale ?? 0.4, moss: o.moss ?? 0.3, wet: o.wet ?? 0, tint: o.tint ?? [1, 1, 1], rough: o.rough ?? 0.55, bend: o.sat ?? 1 }, t, nz); new NatShade(m); return m;
}
