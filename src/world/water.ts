import { BaseTexture, Color3, Constants, MirrorTexture, Mesh, Plane, RawTexture, ShaderMaterial, Texture, Vector3, Vector4, VertexData, type AbstractMesh } from '@babylonjs/core';
import { gfx } from '../render/gfx';
import { toonWeather } from '../render/toon';
import { fx, FX_FOG, FX_HEAD } from './flame';
import { clamp, type Bag, type P } from './floor22geo';

export interface WaterOpts {
  y: number; x0: number; z0: number; x1: number; z1: number;
  /** Signed metres from the nearest shore or obstacle; positive = open water. Baked once into a texture. */
  shore: (x: number, z: number) => number;
  data: BaseTexture; reflect: AbstractMesh[];
}
/** Stylised lake: depth colour, a caustic web, cel foam at every shore, a planar reflection and hard sun glints. */
export class Water {
  readonly mesh: Mesh; private mat: ShaderMaterial; private mirror: MirrorTexture; private still: AbstractMesh[]; private tick = 0; private level = 1;
  glow = 1; sun = new Vector3(0, 1, 0); sunCol = new Color3(1, 0.95, 0.8);
  constructor(bag: Bag, o: WaterOpts) {
    const { scene } = bag.stage, N = 512, d = new Uint8Array(N * N * 4), W = o.x1 - o.x0, H = o.z1 - o.z0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const v = clamp((o.shore(o.x0 + (i + 0.5) / N * W, o.z0 + (j + 0.5) / N * H) + 2) / 16) * 65535, k = (j * N + i) * 4; d[k] = v / 256; d[k + 1] = d[k + 2] = d[k]; d[k + 3] = 255; }
    const shore = bag.add(new RawTexture(d, N, N, Constants.TEXTUREFORMAT_RGBA, scene, false, false, Texture.BILINEAR_SAMPLINGMODE)); shore.wrapU = shore.wrapV = Texture.CLAMP_ADDRESSMODE;
    this.mirror = bag.add(new MirrorTexture('lakeMirror', { width: 672, height: 378 }, scene, false)); this.mirror.mirrorPlane = new Plane(0, -1, 0, o.y); this.still = o.reflect; this.mirror.renderList = o.reflect.slice(); this.mirror.ignoreCameraViewport = true;
    this.mat = fx(bag, 'lake2', `${FX_HEAD} 
varying vec3 vP;

varying vec4 vC;
void main(){ vP=position; vC=viewProjection*vec4(position,1.); gl_Position=vC; }`,
      `precision highp float; 
varying vec3 vP;

varying vec4 vC;

uniform sampler2D nz;

uniform sampler2D shoreT;

uniform sampler2D mir;

uniform vec4 uRect;

uniform vec4 uMir;
 
uniform vec3 uSun;
uniform vec3 uSunCol;

uniform float uGlow;
${FX_FOG}
void main(){
  vec2 p=vP.xz; float dist=distance(vP,uCam); vec3 V=(uCam-vP)/dist;
  float d=texture2D(shoreT,(p-uRect.xy)/uRect.zw).r*16.-2.;
  vec2 a=texture2D(nz,p*.028+vec2(uT*.013,uT*.008)).rb, b=texture2D(nz,p*.071+vec2(-uT*.017,uT*.021)).rb, c=texture2D(nz,p*.19+vec2(uT*.03,-uT*.026)).rb;
  float lod=smoothstep(110.,10.,dist);
  vec2 w=(a-.5)*.9+(b-.5)*.8+(c-.5)*.55*lod; vec3 n=normalize(vec3(w.x*.42,1.,w.y*.42));
  // Drops ring the surface near the camera.
  if(uMir.y>.01&&dist<30.){ for(int k=0;k<2;k++){ vec2 g=p*1.7+float(k)*vec2(.37,.71); vec2 id=floor(g); vec2 h=fract(sin(vec2(dot(id,vec2(127.1,311.7)),dot(id,vec2(269.5,183.3))))*43758.5); float t=fract(uT*(.9+h.x*.5)+h.y); vec2 v=fract(g)-.5-(h-.5)*.4; float l=length(v); n.xz+=v/max(l,.01)*sin((l-t*.42)*46.)*smoothstep(.09,0.,abs(l-t*.42))*(1.-t)*.3*uMir.y*(1.-dist/30.); } n=normalize(n); }
  float fr=pow(1.-max(dot(V,n),0.),3.2);
  vec3 shal=vec3(.50,.96,.86),midc=vec3(.12,.76,.77),deep=vec3(.07,.60,.69);
  float dd=d+(a.x-.5)*3.; vec3 col=mix(shal,midc,smoothstep(.1,4.2,dd)); col=mix(col,deep,smoothstep(5.,14.,dd)); col*=.9+.22*a.x+.10*uGlow;
  vec2 q=p*.085+(a-.5)*.10; float c1=texture2D(nz,q+vec2(uT*.011,0.)).g, c2=texture2D(nz,q*1.13+.37-vec2(0.,uT*.013)).g; float web=smoothstep(.17,.02,min(c1,c2)+abs(c1-c2)*.12);
  col+=vec3(.34,.55,.46)*web*smoothstep(12.,1.,dd)*smoothstep(70.,8.,dist)*(.55+.45*uGlow);
  vec2 suv=vC.xy/vC.w*.5+.5+n.xz*vec2(.055,.085)*smoothstep(0.,1.5,d); // Upright smear: reflections stretch towards the viewer and soften with distance.
  float sm=mix(.004,.016,smoothstep(8.,90.,dist)); vec3 ref=texture2D(mir,clamp(suv,.002,.998)).rgb*.4+texture2D(mir,clamp(suv+vec2(.001,sm),.002,.998)).rgb*.3+texture2D(mir,clamp(suv-vec2(.001,sm),.002,.998)).rgb*.3;
  col=mix(col,ref*vec3(.86,1.,.99),clamp(.10+fr*1.05,0.,.74)*uMir.x*smoothstep(-.1,1.2,d));
  float band=sin(d*3.4-uT*1.3+a.x*7.); float fo=smoothstep(.55,.72,b.y*.55+c.x*.35+(1.-smoothstep(0.,.95,d))*.62); fo=max(fo,smoothstep(.72,.9,band*.5+.5)*smoothstep(2.6,.7,d)*smoothstep(.42,.56,c.x)*.8); fo*=smoothstep(3.,.4,d);
  col=mix(col,vec3(.95,1.,.98),clamp(fo,0.,1.)*.88);
  vec3 h=normalize(uSun+V); vec3 n2=normalize(vec3((b.x-.5)*.5+(c.x-.5)*.75,1.,(b.y-.5)*.5+(c.y-.5)*.75)); float sp=pow(max(dot(n2,h),0.),190.);
  col+=uSunCol*(smoothstep(.45,.6,sp)*1.1+pow(max(dot(n,h),0.),24.)*.16);
  col=mix(uFog.rgb,col,mix(fogK(vP),1.,.12)); gl_FragColor=vec4(col,smoothstep(-.25,.12,d)); }`,
      { uniforms: ['uRect', 'uMir', 'uSun', 'uSunCol', 'uGlow'], samplers: ['nz', 'shoreT', 'mir'] });
    this.mat.setTexture('nz', o.data); this.mat.setTexture('shoreT', shore); this.mat.setTexture('mir', this.mirror); this.mat.setVector4('uRect', { x: o.x0, y: o.z0, z: W, w: H } as any);
    const m = (this.mesh = new Mesh('lake2', scene)), vd = new VertexData(); vd.positions = [o.x0, o.y, o.z0, o.x1, o.y, o.z0, o.x1, o.y, o.z1, o.x0, o.y, o.z1]; vd.indices = [0, 1, 2, 0, 2, 3]; vd.applyToMesh(m);
    this.mirror.onDisposeObservable.addOnce(() => { const l = scene.customRenderTargets, i = l.indexOf(this.mirror); if (i >= 0) l.splice(i, 1); });
    m.material = this.mat; m.isPickable = false; m.alphaIndex = 1; m.alwaysSelectAsActiveMesh = true; bag.add(m);
  }
  update() {
    const lvl = gfx.get('reflections'), m = this.mirror, scene = m.getScene()!, eye = scene.activeCamera?.globalPosition;
    if (lvl !== this.level) { this.level = lvl; m.refreshRate = lvl > 1 ? 1 : lvl ? 2 : 0; if (lvl) m.resize(lvl > 1 ? { width: 1344, height: 756 } : { width: 672, height: 378 }); }
    // A ShaderMaterial does not tell the scene about its mirror, so the lake asks for it itself, and only while it is shown.
    const list = scene.customRenderTargets, at = list.indexOf(m), want = lvl > 0 && this.mesh.isEnabled(); if (want && at < 0) list.push(m); else if (!want && at >= 0) list.splice(at, 1);
    // Whoever stands near the camera is mirrored too; looked up twice a second.
    if (lvl && eye && this.tick++ % 30 === 0) m.renderList = this.still.concat(scene.meshes.filter((q) => q.skeleton && q.isEnabled() && Vector3.DistanceSquared(q.getAbsolutePosition(), eye) < 900));
    this.mat.setVector4('uMir', new Vector4(lvl ? 1 : 0, toonWeather.rain, 0, 0)); this.mat.setVector3('uSun', this.sun); this.mat.setColor3('uSunCol', this.sunCol); this.mat.setFloat('uGlow', this.glow);
  }
}

export interface Fall { top: P; foot: P; w0: number; w1: number }
/** Waterfalls: curved sheets with streaks that stretch as they accelerate, broken edges and a churned foot. */
export class Waterfalls {
  readonly mesh: Mesh;
  constructor(bag: Bag, data: BaseTexture, falls: Fall[]) {
    const p: number[] = [], u: number[] = [], ix: number[] = [];
    falls.forEach((f, k) => {
      const dx = f.foot[0] - f.top[0], dz = f.foot[2] - f.top[2], l = Math.hypot(dx, dz) || 1, sx = -dz / l, sz = dx / l, nv = 14, nu = 6, b0 = p.length / 3;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const t = j / nv, e = i / nu * 2 - 1, w = (f.w0 + (f.w1 - f.w0) * t) / 2, out = Math.sqrt(t), bulge = (1 - e * e) * 0.9;
        p.push(f.top[0] + dx * out + sx * e * w + dx / l * bulge, f.top[1] + (f.foot[1] - f.top[1]) * Math.pow(t, 1.25), f.top[2] + dz * out + sz * e * w + dz / l * bulge); u.push(i / nu + k * 4, t);
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = b0 + j * (nu + 1) + i; ix.push(a, a + 1, a + nu + 2, a, a + nu + 2, a + nu + 1); }
    });
    const mat = fx(bag, 'falls2', `${FX_HEAD} 
attribute vec2 uv;

varying vec2 vU;

varying vec3 vP;
void main(){ vU=uv; vP=position; gl_Position=viewProjection*vec4(position,1.); }`,
      `precision highp float; 
varying vec2 vU;

varying vec3 vP;

uniform sampler2D nz;
${FX_FOG}
void main(){ float k=floor(vU.x/4.); float x=vU.x-k*4., y=vU.y; float s=sqrt(y);
  float a=texture2D(nz,vec2(x*.55+k*.31,s*.55-uT*.30)).b, b=texture2D(nz,vec2(x*1.5+k*.17,s*.9-uT*.52)).b, c=texture2D(nz,vec2(x*.3+k*.7,s*.30-uT*.16)).r;
  float st=a*.5+b*.3+c*.2; float e=abs(x*2.-1.); float al=smoothstep(1.,.78,e+(a-.5)*.55)*(.72+.28*smoothstep(.3,.55,st));
  vec3 col=mix(vec3(.36,.70,.82),vec3(.70,.92,.97),smoothstep(.40,.47,st)); col=mix(col,vec3(1.),smoothstep(.54,.60,st)); col=mix(col,vec3(1.),smoothstep(.66,1.,y+(b-.5)*.4)*.75+smoothstep(.06,.0,y)*.5);
  col=mix(uFog.rgb,col,mix(fogK(vP),1.,.25)); gl_FragColor=vec4(col,al*smoothstep(1.02,.93,y+(a-.5)*.1)); }`, { attributes: ['uv'], samplers: ['nz'] });
    mat.setTexture('nz', data); const m = (this.mesh = new Mesh('falls2', bag.stage.scene)), d = new VertexData(); d.positions = p; d.uvs = u; d.indices = ix; d.applyToMesh(m); m.material = mat; m.isPickable = false; m.alphaIndex = 2; m.alwaysSelectAsActiveMesh = true; bag.add(m);
  }
}
