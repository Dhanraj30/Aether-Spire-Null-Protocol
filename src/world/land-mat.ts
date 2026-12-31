import { type BaseTexture, Constants, Material, MaterialDefines, MaterialPluginBase, RawTexture, RawTexture2DArray, type Scene, type StandardMaterial, Texture, type UniformBuffer } from '@babylonjs/core';
import { gfx } from '../render/gfx';
import { toon } from '../render/toon';
import { grab } from './forest-way';

/**
 * Surfaces of the open country: barks, masonry, golden and green ground (tiling, two texture arrays), one picture for the
 * photo-scanned props and one atlas of leaves and grasses. Three materials draw everything. Sources: public/tex/land/SOURCES.txt.
 */
const LAYERS: [folder: string, name: string][] = [['forest', 'bark1'], ['land', 'birch'], ['nature', 'slab'], ['nature', 'moss'], ['land', 'straw'], ['land', 'way'], ['nature', 'wood']];
/** Gains. sun, amb: light; leaf: light through leaves; glint: shine of leaves; dapple: broken sunlight. */
export const landLook = { sun: 1.75, amb: 0.95, leaf: 1, glint: 1.1, dapple: 0.22, moss: 1 };
export interface Shared { time: number; cam: { x: number; y: number; z: number }; /** 0..1: plants grow in. */ grow: number; /** Up to three small warm lights: x, y, z, reach. */ fires: [number, number, number, number][]; flare: number }

export class LandTex {
  readonly col: RawTexture2DArray; readonly nor: RawTexture2DArray; readonly prop: RawTexture; readonly propN: RawTexture; readonly leaf: RawTexture; readonly leafN: RawTexture;
  ready = false; private dead = false; private S: number; private A: number; private job: Promise<void> | null = null;
  constructor(private scene: Scene) {
    const low = gfx.quality === 'low', S = (this.S = low ? 512 : 1024), A = (this.A = low ? 1024 : 2048), an = low ? 2 : 8;
    const arr = (n: string) => { const t = new RawTexture2DArray(null, S, S, LAYERS.length, Constants.TEXTUREFORMAT_RGBA, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE); t.name = n; t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE; t.anisotropicFilteringLevel = an; return t; };
    const one = (n: string, w: number, h: number, q: number) => { const t = new RawTexture(null, w, h, Constants.TEXTUREFORMAT_RGBA, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE); t.name = n; t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE; t.anisotropicFilteringLevel = q; return t; };
    this.col = arr('landCol'); this.nor = arr('landNor'); this.prop = one('landProp', A, A / 2, 4); this.propN = one('landPropN', A, A / 2, 4); this.leaf = one('landLeaf', A, A, low ? 2 : 4); this.leaf.hasAlpha = true; this.leafN = one('landLeafN', A / 2, A / 2, 2);
  }
  load(): Promise<void> { return (this.job ??= this.run()); }
  /** Decodes off the main thread; uploads in pieces, each with a frame of its own. */
  private async run(): Promise<void> {
    const { S, A } = this, e = this.scene.getEngine() as any, gl = e._gl as WebGL2RenderingContext, frame = () => new Promise<void>((d) => e.onEndFrameObservable.addOnce(() => d())), rest = async () => { gl.flush(); await new Promise((d) => setTimeout(d, 16)); await frame(); };
    const get = async (f: string, w: number, h: number) => createImageBitmap(await grab(`${import.meta.env.BASE_URL}tex/${f}.webp`), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none', resizeWidth: w, resizeHeight: h, resizeQuality: 'medium' });
    const put = (t: BaseTexture, target: number, f: () => void) => { const it = t.getInternalTexture(); if (!it || this.dead) return; e._bindTextureDirectly(target, it, true); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); f(); e._bindTextureDirectly(target, null, true); e._unpackFlipYCached = null; };
    for (let k = 0; k < LAYERS.length; k++) for (const [t, s] of [[this.col, 'c'], [this.nor, 'n']] as const) { const b = await get(`${LAYERS[k][0]}/${LAYERS[k][1]}_${s}`, S, S); await rest(); if (this.dead) return; put(t, gl.TEXTURE_2D_ARRAY, () => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, k, S, S, 1, gl.RGBA, gl.UNSIGNED_BYTE, b)); b.close(); }
    for (const [t, f, w, h] of [[this.prop, 'prop_c', A, A / 2], [this.propN, 'prop_n', A, A / 2], [this.leaf, 'leaf_c', A, A], [this.leafN, 'leaf_n', A / 2, A / 2]] as const) {
      const b = await get('land/' + f, w, h); for (let y = 0; y < h; y += 256) { const H = Math.min(256, h - y), c = await createImageBitmap(b, 0, y, w, H, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); await rest(); if (this.dead) return; put(t, gl.TEXTURE_2D, () => gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, w, H, gl.RGBA, gl.UNSIGNED_BYTE, c)); c.close(); }
      b.close(); await frame(); put(t, gl.TEXTURE_2D, () => gl.generateMipmap(gl.TEXTURE_2D));
    }
    for (const t of [this.col, this.nor]) { await frame(); put(t, gl.TEXTURE_2D_ARRAY, () => gl.generateMipmap(gl.TEXTURE_2D_ARRAY)); }
    if (!this.dead) this.ready = true;
  }
  dispose() { this.dead = true; for (const t of [this.col, this.nor, this.prop, this.propN, this.leaf, this.leafN]) t.dispose(); }
}

/**
 * 'splat' per vertex.
 * solid: uv = (ambient occlusion, shade of this one stone); splat = metres around, metres along, layer (0 oak bark, 1 birch, 2 stone, 6 wood, 7 plain), moss.
 *        Layer 8, scanned props: uv = picture, splat = occlusion, shade, 8, moss.
 * leaf: occlusion, how loosely it is held, colour chance, shine.
 * ground: path 0..1, kind (0 golden, .5 green, 1 moss), edge fade, darkness. Instances carry 'color': rgb tint, a = moss (solid).
 */
type Mode = 'solid' | 'leaf' | 'ground';
const DEFS = { solid: 'LAS', leaf: 'LAL', ground: 'LAG' } as const;
const LIB = `
uniform highp sampler2DArray laCol; uniform highp sampler2DArray laNor; vec3 laX,laY;
vec3 laC(float L,vec2 u,vec2 a,vec2 b){ return textureGrad(laCol,vec3(u,L),a,b).rgb; }
vec3 laS(float L,vec2 u,vec2 a,vec2 b){ vec3 n=textureGrad(laNor,vec3(u,L),a,b).rgb; n.xy=n.xy*2.-1.; return n; }
void laTop(float L,vec3 p,float s,out vec3 c,out vec3 d,out float r){ vec2 a=laX.xz*s,b=laY.xz*s; c=laC(L,p.xz*s,a,b); vec3 n=laS(L,p.xz*s,a,b); d=vec3(n.x,0.,n.y); r=n.z; }
void laTri(float L,vec3 p,vec3 g,float s,out vec3 c,out vec3 d,out float r){ vec3 w=pow(abs(g),vec3(5.)); w=max(w/(w.x+w.y+w.z)-.08,0.); w/=w.x+w.y+w.z; c=d=vec3(0.); r=0.; vec3 n;
  if(w.y>0.){ c+=w.y*laC(L,p.xz*s,laX.xz*s,laY.xz*s); n=laS(L,p.xz*s,laX.xz*s,laY.xz*s); d+=w.y*vec3(n.x,0.,n.y); r+=w.y*n.z; }
  if(w.x>0.){ c+=w.x*laC(L,p.zy*s,laX.zy*s,laY.zy*s); n=laS(L,p.zy*s,laX.zy*s,laY.zy*s); d+=w.x*vec3(0.,n.y,n.x); r+=w.x*n.z; }
  if(w.z>0.){ c+=w.z*laC(L,p.xy*s,laX.xy*s,laY.xy*s); n=laS(L,p.xy*s,laX.xy*s,laY.xy*s); d+=w.z*vec3(n.x,n.y,0.); r+=w.z*n.z; } }`;
/** Directions of u and v in the world, from screen derivatives. */
const TB = `float s=sign(a.x*b.y-a.y*b.x); vec3 T=normalize((laX*b.y-laY*a.y)*s+1e-5),B=normalize((laY*a.x-laX*b.x)*s+1e-5);`;
const BODY: Record<Mode, string> = {
  solid: `
  { float lay=vSplat.z,low=max(vLaH,0.),h=.5,r=.9; vec3 tint=vColor.rgb,N0=normalize(vNormalW),c,d,n; float mossy=vColor.a+vSplat.w,shade=vDiffuseUV.y; laAo=vDiffuseUV.x;
    if(lay>7.5){ vec2 a=dFdx(vDiffuseUV),b=dFdy(vDiffuseUV); ${TB} c=texture2D(diffuseSampler,vDiffuseUV).rgb*tint*1.15; vec2 e=texture2D(laPropN,vDiffuseUV).xy*2.-1.; n=normalize(N0+(T*e.x+B*e.y)*1.2*laNear); laAo=vSplat.x; c*=vSplat.y*2.; h=laLum(c); }
    else if(lay>6.5){ c=tint*mix(.75,1.2,shade)*mix(.8,1.15,n3.g); n=N0; r=.42; }
    else if(lay<1.5||lay>5.5){ vec2 span=lay<.5?vec2(1.3333,.66667):lay<1.5?vec2(1.1111,.60):vec2(1.6,.5); vec2 uv=vSplat.xy*span,a=dFdx(uv),b=dFdy(uv); c=laC(lay,uv,a,b); vec3 k=laS(lay,uv,a,b); h=lay<5.5?k.z:laLum(c); ${TB} n=normalize(N0+(T*k.x+B*k.y)*1.25*laNear);
      if(lay<.5){ c*=vec3(.98,.88,.76)*mix(.7,1.3,n1.g)*mix(.55,1.15,smoothstep(.15,.65,h)); laAo*=mix(.65,1.,smoothstep(.1,.5,h)); float sh=.5-.5*dot(N0,normalize(vec3(toonSunDir.x,0.,toonSunDir.z))); c=mix(c,c*vec3(.72,.92,.45),smoothstep(.4,.85,sh*.6+n2.r*.5+.12-low*.06)*.4); mossy+=.55*exp(-low*1.5)-.25; }
      else if(lay<1.5){ c*=vec3(1.04,1.,.94)*mix(.82,1.12,n1.g)*mix(.35,1.,smoothstep(.0,.55,shade)); c=mix(c,c*vec3(.36,.31,.27),smoothstep(1.3,.0,low+(n2.g-.5)*1.4)*.75); mossy+=.35*exp(-low*2.)-.45; r=.75; }
      else { c*=vec3(1.05,.92,.76)*mix(.65,1.25,shade)*mix(.8,1.2,n1.g); c=mix(vec3(laLum(c)),c,.7); mossy-=.35; r=.88; }
      c*=tint; }
    else {   // squared stone: its own shade, weather stains that run down, lichen, worn edges (uv.y near 1)
      laTri(2.,vPositionW+shade*31.7,N0,.52,c,d,r); float l=laLum(c); vec3 base=mix(vec3(.47,.47,.43),vec3(.80,.775,.69),shade); base=mix(base,base*vec3(1.10,.96,.80),n1.r*.6); c=base*mix(.58,1.42,smoothstep(.05,.50,l))*tint; n=normalize(N0+d*.85*laNear); r=mix(.70,.95,r); h=l;
      float side=1.-abs(N0.y),run=texture2D(toonNzN,vec2(dot(vPositionW.xz,vec2(.83,.57))*.62,vPositionW.y*.045)).g; c*=mix(1.,.62,smoothstep(.50,.72,run)*side*.8); c*=mix(vec3(1.),vec3(.78,.86,.70),smoothstep(.42,.72,n2.g)*.55);
      c=mix(c,vec3(.60,.60,.50),smoothstep(.61,.70,n3.g*.5+n2.b*.25+n1.g*.3)*.45); c=mix(c,vec3(.62,.46,.20),smoothstep(.66,.74,n3.b*.55+n2.r*.45)*.35); }
    float up=n.y*.45+N0.y*.55,m=lay>5.5&&lay<7.5?0.:smoothstep(0.,.22,up*.95-.62+mossy*.85*laP.y+(n2.g-.5)*.85+(n3.r-.5)*.45-(h-.5)*.25+(1.-laAo)*.25-(lay>1.5&&lay<5.5?.10:0.));
    if(m>.01){ vec3 c2,d2; float r2; laTri(3.,vPositionW,N0,.62,c2,d2,r2); c2*=mix(vec3(.86,.92,.80),vec3(1.60,1.34,.80),n2.r)*mix(.75,1.3,n3.g); c=mix(c,c2,m); n=normalize(mix(n,N0+(d2*1.6+vec3(n3.b-.5,.1,n3.a-.5)*1.2)*laNear,m*.9)); r=mix(r,.96,m); }
    if(lay<6.5) laAo*=mix(.5,1.,smoothstep(-.05,.45,low+(n3.r-.5)*.2)); baseColor.rgb=c; normalW=n; laRo=r; }`,
  leaf: `
  { vec4 k=texture2D(laLeafN,vDiffuseUV); vec2 e=k.xy*2.-1.; vec2 a=dFdx(vDiffuseUV),b=dFdy(vDiffuseUV); laX=dFdx(vPositionW); laY=dFdy(vPositionW); ${TB}
    vec3 N0=normalize(vNormalW); normalW=normalize(N0+(T*e.x+B*e.y)*1.0*laNear); laAo=vSplat.x; float v=fract(vSplat.z*7.31+vLaR*3.7);
    vec3 c=baseColor.rgb*mix(.82,1.18,n1.g); c*=mix(vec3(.88,.98,1.02),vec3(1.14,1.03,.82),v*.65+n1.r*.35); baseColor.rgb=c; laRo=mix(.64,.38,vSplat.w); laThin=laP.z; }`,
  ground: `
  { float edge=vSplat.z; if(edge+(n3.g-.5)*.7+(n2.g-.5)*.6<.32) discard; vec3 c,d,c2,d2; float r,r2; vec3 N0=normalize(vNormalW); float P=smoothstep(.25,.75,vSplat.x+(n2.g-.5)*.6+(n3.r-.5)*.25),K=vSplat.y+(n2.r-.5)*.35+(n3.g-.5)*.15;
    laTop(4.,vPositionW,.36,c,d,r); float l=laLum(c); vec3 gold=c*mix(vec3(.98,.90,.56),vec3(.74,.84,.42),smoothstep(.42,.62,n2.g))*mix(.80,1.15,n1.g),green=vec3(.27,.315,.115)*l*3.0*mix(.75,1.3,n1.g)*mix(vec3(.9,1.,1.),vec3(1.25,1.04,.8),n2.b); c=mix(gold,green,smoothstep(.18,.46,K));
    float m=smoothstep(.62,.86,K); if(m>.01){ laTop(3.,vPositionW,.6,c2,d2,r2); c=mix(c,c2*mix(vec3(.9),vec3(1.5,1.28,.8),n2.g),m); d=mix(d,d2*1.4,m); r=mix(r,.95,m); }
    if(P>.01){ laTop(5.,vPositionW,.34,c2,d2,r2); c2*=vec3(1.0,.95,.86)*mix(.78,1.25,n2.r*.6+n1.r*.4); float keep=smoothstep(.60,.38,l*.7+n3.g*.6); P*=1.-keep*.55*(1.-smoothstep(.7,1.,vSplat.x)); c=mix(c,c2,P); d=mix(d,d2*1.3,P); r=mix(r,r2,P); }
    baseColor.rgb=c*mix(.40,1.,vSplat.w); normalW=normalize(N0+d*1.15*laNear); laRo=max(r,.6); laAo=vSplat.w; }`,
};

class LandSurface extends MaterialPluginBase {
  constructor(m: Material, private mode: Mode, private t: LandTex, private nz: BaseTexture, private sh: Shared, private o: { far: number; thin: number; sway: number }) { super(m, 'LandSurface', 190, { [DEFS[mode]]: false }, false); this._pluginManager._addPlugin(this); this._enable(true); }
  override prepareDefines(d: MaterialDefines) { (d as any)[DEFS[this.mode]] = true; }
  override getClassName() { return 'LandSurface'; }
  override getSamplers(s: string[]) { s.push('toonNzN'); if (this.mode === 'leaf') s.push('laLeafN'); else s.push('laCol', 'laNor'); if (this.mode === 'solid') s.push('laPropN'); }
  override getAttributes(a: string[]) { a.push('splat'); }
  override getUniforms() { const v = ['laP', 'laW', 'laLt', 'laLu', 'laF0', 'laF1', 'laF2']; return { ubo: v.map((name) => ({ name, size: 4, type: 'vec4' })), vertex: v.map((n) => `uniform vec4 ${n};`).join('\n'), fragment: v.map((n) => `uniform vec4 ${n};`).join('\n') }; }
  override bindForSubMesh(u: UniformBuffer) {
    const L = landLook, s = this.sh; u.updateFloat4('laP', this.o.far, L.moss, this.o.thin, s.grow); u.updateFloat4('laW', s.time, this.o.sway, s.cam.x, s.cam.z); u.updateFloat4('laLt', L.sun, L.amb, L.leaf, L.glint); u.updateFloat4('laLu', L.dapple, s.flare, 0, 0); for (let k = 0; k < 3; k++) { const f = s.fires[k]; u.updateFloat4('laF' + k, f?.[0] ?? 0, f?.[1] ?? -999, f?.[2] ?? 0, f?.[3] ?? 0.01); }
    u.setTexture('toonNzN', this.nz); if (this.mode === 'leaf') u.setTexture('laLeafN', this.t.leafN); else { u.setTexture('laCol', this.t.col); u.setTexture('laNor', this.t.nor); } if (this.mode === 'solid') u.setTexture('laPropN', this.t.propN);
  }
  override getCustomCode(type: string): Record<string, string> | null {
    const m = this.mode, leaf = m === 'leaf';
    if (type === 'vertex') return {
      CUSTOM_VERTEX_DEFINITIONS: 'attribute vec4 splat; varying vec4 vSplat; varying float vLaH; varying float vLaR;',
      CUSTOM_VERTEX_UPDATE_WORLDPOS: m === 'ground' ? 'vLaH=0.; vLaR=0.;' : `
  { vec3 o=finalWorld[3].xyz; vLaH=worldPos.y-o.y; vLaR=fract(dot(o.xz,vec2(.7317,.4193))); ${leaf ? `
    // Wind: long gusts cross the country, crowns and tufts lean with them, leaves shiver. splat.y says how loosely a vertex is held.
    float t=laW.x,g=.30+.70*smoothstep(-.5,1.,sin(dot(o.xz,vec2(.085,.05))-t*.75+1.3*sin(o.x*.045+t*.13))),ph=dot(o.xz,vec2(2.3,1.7))+dot(worldPos.xz,vec2(.7,.5)),f=splat.y*g;
    worldPos.xz+=vec2(.8,.45)*f*laW.y*(.55+.6*sin(t*1.6+ph)+.4*sin(t*2.7+ph*1.7)); worldPos.y+=f*laW.y*.4*sin(t*2.3+ph*1.3); worldPos.xyz+=vec3(.5,.9,.5)*f*.010*sin(t*7.+dot(worldPos.xyz,vec3(4.1,3.3,3.7)));` : ''}
    if(laP.x>0.){ float q=distance(o.xz,laW.zw); worldPos.xyz=mix(o,worldPos.xyz,smoothstep(laP.x,laP.x*.80,q*(.92+.16*vLaR))*laP.w); } }`,
      CUSTOM_VERTEX_MAIN_END: 'vSplat=splat;',
    };
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `uniform sampler2D toonNzN; varying vec4 vSplat; varying float vLaH; varying float vLaR; float laRo,laAo,laThin,laNear; float laLum(vec3 c){ return dot(c,vec3(.3,.59,.11)); }\n${m === 'solid' ? 'uniform sampler2D laPropN;' : ''}\n${leaf ? 'uniform sampler2D laLeafN; vec3 laX,laY;' : LIB}`,
      // Thin leaves would vanish in small mip levels: the smaller the level, the more generous the test.
      ...(leaf ? { '!if\\s*\\(baseColor\\.a<alphaCutOff\\)': '{ vec2 z=fwidth(vDiffuseUV)*2048.; baseColor.a*=1.+.20*clamp(log2(max(z.x,z.y)*.7),0.,4.)*step(.10,baseColor.a); } if (baseColor.a<alphaCutOff)' } : {}),
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
{ laRo=.8; laAo=1.; laThin=0.; float dist=length(vEyePosition.xyz-vPositionW); laNear=1.-.6*smoothstep(12.,60.,dist);
  vec4 n1=texture2D(toonNzN,vPositionW.xz*.043+vPositionW.y*.021)${leaf ? ';' : ',n2=texture2D(toonNzN,vPositionW.xz*.21+vPositionW.yy*vec2(.13,.17)),n3=texture2D(toonNzN,vPositionW.xz*.93+vPositionW.yy*vec2(.61,.71)); laX=dFdx(vPositionW); laY=dFdy(vPositionW);'}
  ${BODY[m]}
}`,
    };
  }
}
/** Warm low sun, coloured shade, light through leaves, and the small fires at the chapel. Runs after toon's own. */
class LandShade extends MaterialPluginBase {
  constructor(m: Material) { super(m, 'LandShade', 205, { LASH: false }); this._enable(true); }
  override prepareDefines(d: MaterialDefines) { (d as any).LASH = true; }
  override getClassName() { return 'LandShade'; }
  override getCustomCode(type: string): Record<string, string> | null {
    return type !== 'fragment' ? null : { CUSTOM_FRAGMENT_BEFORE_FOG: `
{ vec3 alb=baseColor.rgb,L=toonSunDir,V=viewDirectionW,N=normalW; float up=N.y*.5+.5,ndl=dot(N,L),ndv=max(dot(N,V),.001);
  vec2 sp=vPositionW.xz-L.xz/max(L.y,.2)*vPositionW.y; float dp=smoothstep(.40,.60,texture2D(toonNzN,sp*.022).g*.55+texture2D(toonNzN,sp*.09+.37).r*.45),dap=mix(1.,.25+.95*dp,laLu.x);
  float wrap=laThin>0.?max((ndl+.35)/1.35,.10):max(ndl,0.); vec3 sun=toonSunCol*toonLit*laLt.x*dap;
  vec3 amb=mix(toonGround*.60,toonShadow,smoothstep(0.,.9,up))*toonCube(N)*laLt.y*laAo;
  vec3 c=alb*(amb+sun*wrap*mix(1.,laAo,.55));
  if(laThin>0.){ float back=pow(max(dot(V,-L)*.5+.5,0.),4.); c+=pow(alb,vec3(.80))*vec3(1.12,1.04,.50)*sun*laLt.z*laThin*(.07+.62*back)*mix(.35,1.,laAo)*(ndl<0.?1.:.6); }
  float ro=clamp(laRo,.05,1.),a2=ro*ro; a2*=a2; vec3 H=normalize(V+L); float nh=max(dot(N,H),0.),q=nh*nh*(a2-1.)+1.,D=min(a2/(3.1416*q*q),16.),F=.04+.96*pow(1.-max(dot(V,H),0.),5.); float lf=step(.001,laThin); c+=sun*D*F*max(ndl,0.)*mix(.35,.45*laLt.w,lf)*laAo;
  float gl=(1.-ro)*(1.-ro); c+=mix(toonMist.rgb*.55,toonSky,smoothstep(0.,.7,reflect(-V,N).y))*(.04+.96*pow(1.-ndv,5.)*(1.-ro*.7))*gl*laAo;
  // Candles and the lamp.
  vec3 fl=vec3(0.); vec4 fs[3]; fs[0]=laF0; fs[1]=laF1; fs[2]=laF2; for(int i=0;i<3;i++){ vec3 e=fs[i].xyz-vPositionW; float q2=dot(e,e),w=max(0.,1.-q2/(fs[i].w*fs[i].w)); if(w>0.) fl+=vec3(1.,.50,.17)*w*w/(1.+q2*.55)*(max(dot(N,normalize(e)),0.)*.8+.2); } c+=alb*fl*laLu.y*mix(.4,1.,laAo);
  c+=emissiveColor; float mist=(1.-exp(-toonDist*toonMist.a))*exp(-max(vPositionW.y-8.,0.)*toonSurf.z); c=mix(c,toonMist.rgb*mix(vec3(1.),toonCube(-V),toonFx.w*.6),clamp(mist,0.,.85));
  color.rgb=c; }` };
  }
}
export function landMat(scene: Scene, name: string, mode: Mode, t: LandTex, nz: BaseTexture, sh: Shared, o: { /** Metres at which it has shrunk away; 0 = never. */ far?: number; /** Light that passes through, 0..1. */ thin?: number; /** Metres the loosest leaf swings. */ sway?: number } = {}): StandardMaterial {
  const leaf = mode === 'leaf', m = toon(scene, name, '#ffffff', { rim: 0, rough: 0.9, grain: 0, relief: 0, sss: 0, ...(leaf ? { map: t.leaf } : mode === 'solid' ? { map: t.prop } : {}) });
  if (leaf) { m.transparencyMode = Material.MATERIAL_ALPHATEST; m.alphaCutOff = 0.42; m.useAlphaFromDiffuseTexture = true; m.backFaceCulling = false; m.twoSidedLighting = false; } else m.transparencyMode = Material.MATERIAL_OPAQUE;
  if (mode === 'ground') m.zOffset = -2;
  new LandSurface(m, mode, t, nz, sh, { far: o.far ?? 0, thin: o.thin ?? 1, sway: o.sway ?? 0.05 }); new LandShade(m); return m;
}
