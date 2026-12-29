import { BaseTexture, Color3, Constants, DirectionalLight, DynamicTexture, Material, MaterialDefines, MaterialPluginBase, Mesh, RawTexture, Scene, StandardMaterial, Texture, UniformBuffer, Vector3 } from '@babylonjs/core';
import { gfx } from './gfx';
import { skyLight } from './skylight';
import { worldMaps } from './worldmaps';

/**
 * Soft toon-PBR hybrid on top of StandardMaterial, so shadows, fog, instancing and textures keep working.
 * Diffuse light rolls through wide, soft steps; shadows take a sky/ground ambient tint (never black);
 * a GGX highlight and a gradient "sky" reflection give stone, leather and steel different surfaces.
 */
export const toonLook = {
  shadow: new Color3(0.56, 0.49, 0.64),   // ambient from above, in shadow
  ground: new Color3(0.50, 0.41, 0.42),   // ambient bounced from below
  rim: new Color3(1, 0.84, 0.64),
  sky: new Color3(0.80, 0.84, 0.95),      // what polished surfaces reflect upwards
  horizon: new Color3(1, 0.80, 0.58),
  /** Height fog: hugs y = 0 and thickens with distance. density 0 turns it off. */
  mist: new Color3(1, 0.84, 0.66), mistDensity: 0.0035, mistFalloff: 0.16,
};
/** Where the cascades hand over to the valley shadow, metres from the camera. Set by setShadowQuality. */
export const shadowReach = { start: 56, end: 70 };
const sunDir = new Vector3(0.55, 0.62, 0.56), sunCol = new Color3(1, 0.9, 0.7);
/** Rain and snow as the surfaces see them, 0..1. Written by render/weather.ts. */
export const toonWeather = { wet: 0, snow: 0, rain: 0, fall: 0, time: 0 };

/** How a surface takes the shared effects; guessed from the material's name, or given in ToonOpts. */
interface Kind { grain: number; relief: number; sss: number; tint: [number, number, number]; open: number }
function kindOf(name: string): Kind {
  const k = (grain: number, relief: number, sss = 0, tint: [number, number, number] = [1, 1, 1], open = 1): Kind => ({ grain, relief, sss, tint, open });
  if (/face|skin/i.test(name)) return k(0, 0, 0.7, [1, 0.50, 0.36], 0.25);
  if (/person-hair/i.test(name)) return k(0, 0, 0.35, [1, 0.72, 0.5], 0.5);
  if (/person-cloth/i.test(name)) return k(0, 0.3, 0.2, [1, 0.8, 0.66], 0.6);
  if (/^person|^model/i.test(name)) return k(0, 0.4, 0, [1, 1, 1], 0.6);
  if (/wax|candle/i.test(name)) return k(0, 0, 0.9, [1, 0.72, 0.42]);
  if (/leaf|frond|grass|fern|reed|flower|moss|pine|crown|shrub/i.test(name)) return k(0, 0, 1, [1.12, 1.16, 0.5]);
  if (/cloth|silk|ban\d|fl\d|cl\d|net\d|flap|hang|sail/i.test(name)) return k(0, 0, 0.6, [1.08, 0.94, 0.8]);
  if (/soft$/i.test(name)) return k(0, 0.5, 0.15, [1, 0.7, 0.5], 0.6);
  if (/body$/i.test(name)) return k(0, 0.9, 0, [1, 1, 1], 0.6);
  if (/W$/.test(name)) return k(0, 0, 0.6, [1, 0.8, 0.7], 0.3);
  if (/steel|brass|ir\d|bz\d|gloss|metal/i.test(name)) return k(0.25, 0.3);
  if (/wood|plank|bark|^w\d|wd\d|deck|roof|rf\d/i.test(name)) return k(0.45, 0.45);
  if (/paint|c22/i.test(name)) return k(0.3, 0);
  return k(1, 0.6);
}

/** Shared by every toon material: r broad noise, g finer noise, ba slope of fine grit. Tiles. */
const noises = new WeakMap<Scene, { nz: RawTexture; none: RawTexture }>();
function shared(scene: Scene) {
  let t = noises.get(scene); if (t) return t;
  const S = 256, d = new Uint8Array(S * S * 4), h = new Float32Array(S * S);
  const hash = (x: number, y: number, s: number) => { let q = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177)) | 0; q = Math.imul(q ^ (q >>> 13), 1274126177); return ((q ^ (q >>> 16)) >>> 0) / 4294967295; };
  const val = (x: number, y: number, p: number, s: number) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), x1 = (xi + 1) % p, y1 = (yi + 1) % p; return (hash(xi, yi, s) * (1 - u) + hash(x1, yi, s) * u) * (1 - v) + (hash(xi, y1, s) * (1 - u) + hash(x1, y1, s) * u) * v; };
  const fbm = (x: number, y: number, p: number, s: number, n: number) => { let r = 0, a = 0.5, t = 0; for (let o = 0; o < n; o++) { r += val(x * p, y * p, p, s + o) * a; t += a; p *= 2; a *= 0.55; } return r / t; };
  const spread = (v: number) => Math.min(1, Math.max(0, (v - 0.5) * 1.7 + 0.5)) * 255;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) h[y * S + x] = fbm(x / S, y / S, 32, 40, 3);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const o = (y * S + x) * 4; d[o] = spread(fbm(x / S, y / S, 4, 1, 5)); d[o + 1] = spread(fbm(x / S, y / S, 9, 20, 5));
    d[o + 2] = Math.min(255, Math.max(0, 127.5 + (h[y * S + ((x + 1) % S)] - h[y * S + ((x + S - 1) % S)]) * 420)); d[o + 3] = Math.min(255, Math.max(0, 127.5 + (h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x]) * 420));
  }
  const nz = new RawTexture(d, S, S, Constants.TEXTUREFORMAT_RGBA, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE); nz.wrapU = nz.wrapV = Texture.WRAP_ADDRESSMODE; nz.anisotropicFilteringLevel = 4; nz.name = 'toonNoise';
  const none = new RawTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, Constants.TEXTUREFORMAT_RGBA, scene, false, false, Texture.NEAREST_SAMPLINGMODE); none.name = 'toonNone';
  t = { nz, none }; noises.set(scene, t); scene.onDisposeObservable.addOnce(() => { nz.dispose(); none.dispose(); }); return t;
}

export const noiseTexture = (scene: Scene): RawTexture => shared(scene).nz;

const GREY_SKY = Color3.FromHexString('#8f9db0'), GREY_LOW = Color3.FromHexString('#a9b1bb'), tmpA = new Color3(), tmpB = new Color3();
const V3S = ['toonShadow', 'toonGround', 'toonSky', 'toonHorizon', 'toonSunDir', 'toonSunCol'];
const V4S = ['toonRim', 'toonMist', 'toonSurf', 'toonMat', 'toonFx', 'toonTint', 'toonWx', 'toonFarA', 'toonFarB', 'toonFarC', 'toonFarP', 'toonTopA', 'toonTopB', 'toonTopP', 'toonAmb0', 'toonAmb1', 'toonAmb2', 'toonAmb3', 'toonAmb4', 'toonAmb5'];
class ToonPlugin extends MaterialPluginBase {
  rim = 0.35; rough = 0.75; metal = 0; kind: Kind; private tex: { nz: RawTexture; none: RawTexture };
  constructor(m: Material) { super(m, 'Toon', 200, { TOON: false }); this.kind = kindOf(m.name); this.tex = shared(m.getScene()); this._enable(true); }
  override prepareDefines(d: MaterialDefines) { (d as any).TOON = true; }
  override getClassName() { return 'ToonPlugin'; }
  override getSamplers(s: string[]) { s.push('toonNz', 'toonFar', 'toonTop'); }
  override getUniforms() {
    return {
      ubo: [...V3S.map((name) => ({ name, size: 3, type: 'vec3' })), ...V4S.map((name) => ({ name, size: 4, type: 'vec4' }))],
      fragment: `#ifdef TOON
${V3S.map((n) => `uniform vec3 ${n};`).join('\n')}
${V4S.map((n) => `uniform vec4 ${n};`).join('\n')}
#endif`,
    };
  }
  override bindForSubMesh(u: UniformBuffer, scene: Scene) {
    const L = toonLook, sun = scene.lights.find((l) => l instanceof DirectionalLight) as DirectionalLight | undefined, k = this.kind, W = toonWeather;
    if (sun) { sunDir.copyFrom(sun.direction).normalize().scaleInPlace(-1); sun.diffuse.scaleToRef(sun.isEnabled() ? sun.intensity : 0, sunCol); }
    u.updateColor3('toonShadow', L.shadow); u.updateColor3('toonGround', L.ground);
    u.updateVector3('toonSunDir', sunDir); u.updateColor3('toonSunCol', sunCol);
    u.updateFloat4('toonRim', L.rim.r, L.rim.g, L.rim.b, this.rim);
    // Weather dims the sun and thickens the haze.
    const grey = (W.rain * 0.9 + W.fall * 0.6) * skyLight.amount;
    Color3.LerpToRef(L.sky, GREY_SKY, grey * 0.75, tmpA); Color3.LerpToRef(L.horizon, GREY_LOW, grey * 0.75, tmpB); u.updateColor3('toonSky', tmpA); u.updateColor3('toonHorizon', tmpB);
    u.updateFloat4('toonMist', L.mist.r * (1 - grey * 0.16), L.mist.g * (1 - grey * 0.10), L.mist.b, L.mistDensity * (1 + grey * 1.6));
    u.updateFloat4('toonSurf', this.rough, this.metal, L.mistFalloff, 1 - grey * 0.42);
    u.updateFloat4('toonMat', k.grain, k.relief, k.sss, k.open);
    const sky = gfx.get('skylight') * skyLight.amount, open = skyLight.amount;
    u.updateFloat4('toonFx', gfx.get('grain'), gfx.get('relief'), gfx.get('sss'), sky);
    u.updateFloat4('toonTint', k.tint[0], k.tint[1], k.tint[2], 0);
    u.updateFloat4('toonWx', W.wet * open, W.snow * open, W.time, W.rain * open);
    const f = worldMaps.far, t = worldMaps.top, farOn = !!f.tex && f.tex.isReady() && gfx.on('valley'), topOn = !!t.tex && t.tex.isReady(), R = (n: string, r: Float32Array) => u.updateFloat4(n, r[0], r[1], r[2], r[3]);
    R('toonFarA', f.a); R('toonFarB', f.b); R('toonFarC', f.c); u.updateFloat4('toonFarP', shadowReach.start, shadowReach.end, f.size, farOn ? open : 0);
    R('toonTopA', t.a); R('toonTopB', t.b); u.updateFloat4('toonTopP', worldMaps.topY, worldMaps.topRange, topOn ? 1 : 0, 0);
    for (let i = 0; i < 6; i++) { const c = skyLight.cube[i]; u.updateFloat4('toonAmb' + i, c.r, c.g, c.b, 0); }
    u.setTexture('toonNz', this.tex.nz); u.setTexture('toonFar', farOn ? f.tex : this.tex.none); u.setTexture('toonTop', topOn ? t.tex : this.tex.none);
  }
  override getCustomCode(type: string): Record<string, string> | null {
    if (type !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
#ifdef TOON
uniform sampler2D toonNz;
uniform highp sampler2D toonFar;
uniform highp sampler2D toonTop;
// Ambient colour by direction: three of six sky colours, weighted by the squared normal.
vec3 toonCube(vec3 n){ vec3 q=n*n; return q.x*(n.x>0.?toonAmb0.rgb:toonAmb1.rgb)+q.y*(n.y>0.?toonAmb2.rgb:toonAmb3.rgb)+q.z*(n.z>0.?toonAmb4.rgb:toonAmb5.rgb); }
// Sun shadow for land beyond the cascades, from the kept picture of the whole valley.
float toonValley(vec3 p,vec3 n,float dist){
  float k=smoothstep(toonFarP.x,toonFarP.y,dist)*toonFarP.w; if(k<=0.) return 1.;
  vec4 P=vec4(p+n*.55,1.); vec3 s=vec3(dot(toonFarA,P),dot(toonFarB,P),dot(toonFarC,P)); vec2 e=abs(s.xy-.5); float rim=smoothstep(.49,.44,max(e.x,e.y)); if(rim<=0.) return 1.;
  vec2 q=s.xy*toonFarP.z-.5; ivec2 i=ivec2(floor(q)); vec2 f=fract(q); float z=s.z-.0007;
  vec4 d=vec4(texelFetch(toonFar,i,0).r,texelFetch(toonFar,i+ivec2(1,0),0).r,texelFetch(toonFar,i+ivec2(0,1),0).r,texelFetch(toonFar,i+ivec2(1,1),0).r); vec4 c=step(vec4(z),d);
  return mix(1.,mix(.1,1.,mix(mix(c.x,c.y,f.x),mix(c.z,c.w,f.x),f.y)),k*rim); }
// 1 where the sky is overhead, 0 under a roof.
float toonOpen(vec3 p){
  if(toonTopP.z<.5) return 1.; vec4 P=vec4(p,1.); vec2 s=vec2(dot(toonTopA,P),dot(toonTopB,P)); vec2 e=abs(s-.5); if(max(e.x,e.y)>.49) return 1.;
  float o=0.; for(int k=0;k<4;k++){ vec2 j=vec2(k<2?-.5:.5,(k==0||k==2)?-.5:.5)*.004; float top=toonTopP.x-texture2D(toonTop,s+j).r*toonTopP.y; o+=1.-smoothstep(.25,.8,top-p.y); } return o*.25; }
#endif`,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
#ifdef TOON
float toonLit=1.; float toonFirst=1.; float toonRough=toonSurf.x; float toonGlaze=0.; float toonDist=length(vEyePosition.xyz-vPositionW);
#ifdef NORMAL
vec3 toonGeo=normalize(vNormalW); if(dot(toonGeo,normalW)<0.) toonGeo=-toonGeo;
#else
vec3 toonGeo=normalW;
#endif
{
  // Carving reads deeper: pushes the mapped normal further from the flat one. Fades out before it can shimmer.
  float rl=toonMat.y*toonFx.y*(1.-smoothstep(18.,60.,toonDist)); normalW=normalize(toonGeo+(normalW-toonGeo)*(1.+rl));
  float g=toonMat.x*toonFx.x; float falling=toonWx.x+toonWx.y;
  if(g>0.||falling>0.){
    vec3 an=abs(toonGeo); vec3 px=dFdx(vPositionW),py=dFdy(vPositionW); vec2 gp,dx,dy; float side=step(max(an.x,an.z),an.y);
    if(side>.5){ gp=vPositionW.xz; dx=px.xz; dy=py.xz; } else if(an.x>an.z){ gp=vPositionW.zy; dx=px.zy; dy=py.zy; } else { gp=vPositionW.xy; dx=px.xy; dy=py.xy; }
    vec2 s1=vec2(.045,mix(.017,.045,side)); vec4 n1=textureGrad(toonNz,gp*s1,dx*s1,dy*s1); vec2 u2=gp*.19+(n1.rg-.5)*.22; vec4 n2=textureGrad(toonNz,u2,dx*.19,dy*.19);
    if(g>0.){
      float near=1.-smoothstep(5.,20.,toonDist); vec4 n3=textureGrad(toonNz,gp*.83,dx*.83,dy*.83);
      // Broad washes of light and dark, a drift between warm and cool, and grit close up: brushwork that never repeats.
      float m=(n1.r-.5)*.62+(n2.g-.5)*.40+(n3.g-.5)*.34*near; baseColor.rgb*=1.+g*m*.62; baseColor.rgb*=mix(vec3(1.),mix(vec3(.93,.975,1.05),vec3(1.06,1.005,.93),n1.g),g*.85);
      vec2 t=(n3.ba-.5)*near*g*.75; normalW=normalize(normalW+(side>.5?vec3(-t.x,0.,-t.y):an.x>an.z?vec3(0.,-t.y,-t.x):vec3(-t.x,-t.y,0.)));
    }
    if(falling>0.){
      float open=toonOpen(vPositionW+toonGeo*.12), flat1=smoothstep(.86,.98,toonGeo.y);
      float wet=toonWx.x*toonMat.w*mix(.35,1.,open); float puddle=wet*open*flat1*smoothstep(.60,.68,n2.r*.55+n1.g*.45+toonWx.x*.10)*step(.95,toonMat.w)*(1.-toonFx.z*step(.95,toonMat.z));
      // Soaked stone and earth darken and shine; hollows fill up and mirror the sky, broken by drops.
      float porous=smoothstep(.3,.8,toonSurf.x); vec3 soaked=baseColor.rgb*mix(vec3(1.),vec3(.60,.63,.70),porous); baseColor.rgb=mix(baseColor.rgb,soaked,wet*(.75+.25*puddle)); baseColor.rgb*=1.-puddle*.42; toonRough=mix(toonRough,min(toonRough,.34),wet*max(toonGeo.y*.8+.2,.2)); toonRough=mix(toonRough,.08,puddle); toonGlaze=max(wet*.35*max(toonGeo.y,0.),puddle);
      if(puddle>0.){ vec2 r=vec2(0.); if(toonWx.w>0.&&toonDist<26.){ for(int k=0;k<2;k++){ vec2 c=vPositionW.xz*2.1+float(k)*vec2(.37,.71); vec2 id=floor(c); vec2 h=fract(sin(vec2(dot(id,vec2(127.1,311.7)),dot(id,vec2(269.5,183.3))))*43758.5); float a=fract(toonWx.z*(.9+h.x*.5)+h.y+float(k)*.5); vec2 v=fract(c)-.5-(h-.5)*.4; float l=length(v); float w=sin((l-a*.42)*46.)*smoothstep(.09,0.,abs(l-a*.42))*(1.-a); r+=v/max(l,.01)*w; } }
        normalW=normalize(mix(normalW,vec3(r.x*.35*toonWx.w,1.,r.y*.35*toonWx.w),puddle)); }
      // Snow gathers where the surface faces up, thicker with time, ragged at the edge.
      float lean=toonGeo.y*.75+normalW.y*.25; float sn=toonWx.y*open*toonMat.w; float cover=smoothstep(.0,.16,lean-(1.02-sn*.72)+(n2.r-.5)*.34)*smoothstep(0.,.25,sn);
      // Joints and hollows in the stone keep less of it, drifts are a touch bluer in their dips.
      float joint=smoothstep(.10,.42,dot(baseColor.rgb,vec3(.33))); float drift=n1.r*.55+n2.g*.45; cover*=mix(.45+.4*toonWx.y*step(.6,drift),1.,joint);
      baseColor.rgb=mix(baseColor.rgb,mix(vec3(.66,.75,.93),vec3(.90,.94,1.),smoothstep(.30,.62,drift)),cover*.92); diffuseColor=mix(diffuseColor,vec3(1.),cover); toonRough=mix(toonRough,.72,cover); normalW=normalize(mix(normalW,toonGeo+vec3((n1.r-.5)*.9+(n2.b-.5)*.35,0.,(n1.g-.5)*.9+(n2.a-.5)*.35),cover*.8)); toonGlaze*=1.-cover;
    }
  }
}
#endif`,
      // The sun is the first light. Its shadow is kept for the light that shines through leaves and skin.
      '!diffuseBase\\+=info\\.diffuse\\*shadow;': `
#ifdef TOON
if(toonFirst>.5){ shadow*=toonValley(vPositionW,toonGeo,toonDist)*toonSurf.w; toonLit=shadow; toonFirst=0.; }
#endif
diffuseBase+=info.diffuse*shadow;`,
      CUSTOM_FRAGMENT_BEFORE_FOG: `
#ifdef TOON
{
  vec3 alb = baseColor.rgb * diffuseColor;
  float tl = max(diffuseBase.r, max(diffuseBase.g, diffuseBase.b));
  float through = toonMat.z * toonFx.z, facing = dot(normalW, toonSunDir);
  // Light spreads inside soft things, so their dark side starts later.
  if (through > 0.0) { float w = clamp((facing + 0.55) / 1.55, 0.0, 1.0); tl = max(tl, w * w * toonLit * max(toonSunCol.r, toonSunCol.b) * 0.92 * min(through, 1.0)); }
  // Wide soft steps over a smooth ramp: anime grouping of light, no hard cel edge.
  float tb = 0.45 * smoothstep(0.16, 0.95, tl) + 0.35 * smoothstep(0.28, 0.50, tl) + 0.20 * smoothstep(0.66, 0.92, tl);
  vec3 tHue = diffuseBase / max(max(diffuseBase.r, max(diffuseBase.g, diffuseBase.b)), 0.001);
  float up = normalW.y * 0.5 + 0.5;
  vec3 amb = mix(toonGround, toonShadow, smoothstep(0.1, 0.8, up));
  amb *= mix(vec3(1.0), toonCube(normalW), toonFx.w);
  vec3 lit = mix(amb, tHue * 1.06, tb);
  // Warm bleed along the light/shadow boundary, as in skin and cloth.
  float edge = tb * (1.0 - tb) * 4.0;
  lit += vec3(0.075, 0.016, -0.012) * edge * (1.0 - toonSurf.y);
  if (through > 0.0) {
    lit += toonTint.rgb * vec3(0.16, 0.05, 0.02) * edge * through * step(toonTint.g, 0.9);
    // Sun behind a thin thing: it glows in its own colour, most when looking towards the light.
    float back = pow(clamp(dot(viewDirectionW, -normalize(toonSunDir + normalW * 0.35)), 0.0, 1.0), 3.0), thin = clamp(-facing, 0.0, 1.0);
    lit += toonTint.rgb * toonSunCol * toonLit * through * (back * 0.85 + thin * 0.34);
  }

  float ndv = max(dot(normalW, viewDirectionW), 0.0001);
  vec3 H = normalize(viewDirectionW + toonSunDir);
  float ndh = max(dot(normalW, H), 0.0), ndl = max(facing, 0.0);
  float a = max(toonRough * toonRough, 0.02), a2 = a * a;
  float d = ndh * ndh * (a2 - 1.0) + 1.0;
  float D = min(a2 / (3.14159 * d * d), 14.0);
  vec3 F0 = mix(vec3(0.04), alb, toonSurf.y);
  float fr = pow(1.0 - ndv, 5.0);
  vec3 F = F0 + (1.0 - F0) * fr * (1.0 - toonRough * 0.8);
  vec3 spec = toonSunCol * F * D * ndl * 0.55 * smoothstep(0.15, 0.6, tb);
  float ry = reflect(-viewDirectionW, normalW).y;
  vec3 env = mix(mix(toonGround * 0.7, toonHorizon, smoothstep(-0.5, 0.08, ry)), toonSky, smoothstep(0.05, 0.7, ry));
  float gloss = 1.0 - toonRough;
  spec += env * F * (toonSurf.y * 0.85 + gloss * gloss) * (0.45 + 0.55 * tb);
  // A film of water mirrors the sky even in shade.
  if (toonGlaze > 0.0) { float far1 = smoothstep(0.02, 0.35, ry); spec += mix(toonHorizon * 0.62, toonSky, far1) * toonGlaze * (0.05 + 0.52 * pow(1.0 - ndv, 3.0)) * (0.6 + 0.4 * tb); }

  float rim = smoothstep(0.45, 1.0, 1.0 - ndv) * (0.25 + 0.75 * tb) * (0.4 + 0.6 * up);
  color.rgb = alb * lit * (1.0 - 0.75 * toonSurf.y) + spec + finalSpecular + emissiveColor + alb * toonRim.rgb * toonRim.a * rim * 1.6;

  float mist = (1.0 - exp(-toonDist * toonMist.a)) * exp(-max(vPositionW.y, 0.0) * toonSurf.z);
  color.rgb = mix(color.rgb, toonMist.rgb * mix(vec3(1.0), toonCube(-viewDirectionW), toonFx.w * 0.6), clamp(mist, 0.0, 0.8));
}
#endif`,
    };
  }
}

export interface ToonOpts { map?: BaseTexture; bump?: BaseTexture; emissive?: string; rim?: number; spec?: number;
  /** 0 mirror-smooth .. 1 chalk. Stone 0.85, cloth 0.9, leather 0.55, skin 0.6, steel 0.35, wet stone or obsidian 0.15. */ rough?: number;
  /** 0 or 1; brushed steel about 0.8. */ metal?: number; alpha?: number; twoSided?: boolean;
  /** Overrides what the name suggests. grain: noise 0..1; relief: extra depth of the normal map 0..1; sss: light passing through 0..1; sssTint: its colour. */ grain?: number; relief?: number; sss?: number; sssTint?: string }
/** Opaque soft toon-PBR material. Reuse materials between meshes: every material is a draw-call boundary. */
export function toon(scene: Scene, name: string, color: string, o: ToonOpts = {}): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = Color3.FromHexString(color);
  m.specularColor = Color3.White().scale(o.spec ?? 0);
  m.specularPower = 48;
  if (o.map) m.diffuseTexture = o.map;
  if (o.bump) m.bumpTexture = o.bump;
  if (o.emissive) m.emissiveColor = Color3.FromHexString(o.emissive);
  if (o.alpha !== undefined) m.alpha = o.alpha;
  if (o.twoSided) { m.backFaceCulling = false; m.twoSidedLighting = true; }
  const p = new ToonPlugin(m); p.rim = o.rim ?? 0.35; p.rough = o.rough ?? 0.78; p.metal = o.metal ?? 0;
  if (o.grain !== undefined) p.kind.grain = o.grain; if (o.relief !== undefined) p.kind.relief = o.relief; if (o.sss !== undefined) p.kind.sss = o.sss;
  if (o.sssTint) { const c = Color3.FromHexString(o.sssTint); p.kind.tint = [c.r, c.g, c.b]; }
  return m;
}
/** Unlit glowing material: blades, crystals, runes, windows. Picked up by the glow/bloom pass. */
export function glow(scene: Scene, name: string, color: string, alpha = 1): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  m.disableLighting = true; m.emissiveColor = Color3.FromHexString(color); m.alpha = alpha;
  return m;
}
/** A hairline, softly tinted contour that separates a character from the background. Never a black comic outline. */
export function ink(mesh: Mesh, width = 0.02, color = '#6b5058'): Mesh {
  mesh.renderOutline = true; mesh.outlineWidth = width * 0.25;
  mesh.outlineColor = Color3.Lerp(Color3.FromHexString(color), Color3.FromHexString('#7d626a'), 0.6);
  return mesh;
}
/** Texture from a 2D canvas painter; the usual way to make painterly surfaces with no image files. */
export function painted(scene: Scene, name: string, size: number, draw: (c: CanvasRenderingContext2D, s: number) => void, tile = 1): Texture {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  draw(cv.getContext('2d')!, size);
  // Straight from the canvas to the graphics chip: going through a PNG took five seconds of every floor's loading.
  const t = new DynamicTexture('data:' + name, cv, scene, true, Texture.TRILINEAR_SAMPLINGMODE); t.update(true, false); t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
  cv.width = cv.height = 1; // the pixels are on the chip now
  t.uScale = t.vScale = tile; t.anisotropicFilteringLevel = 8;
  return t;
}
export const v3 = (x: number, y: number, z: number) => new Vector3(x, y, z);
