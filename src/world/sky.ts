import { Color3, Constants, Effect, Mesh, MeshBuilder, RawTexture, Scene, ShaderMaterial, Texture, Vector3, Vector4, VertexBuffer, VertexData } from '@babylonjs/core';
import type { Stage } from '../render/stage';
import { CloudPano, PANO_FN } from '../render/clouds';
import { weatherNow } from '../render/weather';
import { gfx } from '../render/gfx';
import { gatherSky, neutralSky } from '../render/skylight';
import { ENV_FN, openSky, skyEnv } from '../render/skyenv';
import { painted, toonLook } from '../render/toon';

export type SkyPreset = 'sunset' | 'lake' | 'night';
export interface Sky { update(dt: number, time: number, camPos: Vector3): void; dispose(): void }
export interface SkyOpts {
  /** Height of the cloud sea. null = no sea. */
  seaY?: number | null;
  /** Leave the sun, fill light, fog and toon shadow tint alone. */
  keepLights?: boolean;
}
interface Look {
  top: string; mid: string; warm: string; cool: string; sunCol: string; lit: string; shade: string; high: string;
  /** Where the sun is painted, and (separately) where light comes from: the disc sits lower than the light so shadows stay short. */
  sunAz: number; sunEl: number; lightAz: number; lightEl: number;
  disc: number; cover: number; cards: number;
  sun: string; sunI: number; fill: string; ground: string; fillI: number; fog: string; fogD: number; shadow: [number, number, number]; rim: [number, number, number];
  bounce: string; reflect: string; horizon: string; mist: string; mistD: number; mistF: number;
  seaY: number | null;
}
const LOOKS: Record<SkyPreset, Look> = {
  // Late golden afternoon: gold and peach low down, blue still showing overhead.
  sunset: {
    top: '#4a7fbe', mid: '#a9c0d2', warm: '#ffd68c', cool: '#f0c8a6', sunCol: '#ffd68a', lit: '#ffedcc', shade: '#94798f', high: '#ffe9c6',
    sunAz: 34, sunEl: 12, lightAz: 96, lightEl: 40, disc: 1, cover: 0.485, cards: 1,
    sun: '#ffeccb', sunI: 1.06, fill: '#eee6e4', ground: '#6d6684', fillI: 0.26, fog: '#ecd2b4', fogD: 0.00125, shadow: [0.45, 0.45, 0.56], rim: [1, 0.86, 0.64],
    bounce: '#6c5d58', reflect: '#b9d0f0', horizon: '#ffdcb4', mist: '#f0dcc4', mistD: 0.0024, mistF: 0.17,
    seaY: -30,
  },
  lake: {
    top: '#3f86c4', mid: '#8cc4e2', warm: '#fdf3d2', cool: '#cfe8ee', sunCol: '#fff2c4', lit: '#ffffff', shade: '#9fb6d0', high: '#ffffff',
    sunAz: 40, sunEl: 30, lightAz: 68, lightEl: 44, disc: 0.6, cover: 0.51, cards: 0.8,
    sun: '#fff3d2', sunI: 0.98, fill: '#dff2ff', ground: '#5d7a80', fillI: 0.32, fog: '#cfe6ea', fogD: 0.0032, shadow: [0.46, 0.56, 0.68], rim: [1, 0.96, 0.8],
    bounce: '#5a7264', reflect: '#cfe6f8', horizon: '#eef0da', mist: '#dcf0ec', mistD: 0.0045, mistF: 0.14,
    seaY: null,
  },
  night: {
    top: '#070a18', mid: '#111a36', warm: '#3c5f9a', cool: '#141d3a', sunCol: '#8fc0ff', lit: '#465d94', shade: '#0c1226', high: '#34487a',
    sunAz: 0, sunEl: 26, lightAz: 24, lightEl: 50, disc: 0.5, cover: 0.43, cards: 1,
    sun: '#a9c6ff', sunI: 0.72, fill: '#7f98d8', ground: '#2c2548', fillI: 0.34, fog: '#131b36', fogD: 0.010, shadow: [0.28, 0.32, 0.52], rim: [0.55, 0.75, 1],
    bounce: '#2a2744', reflect: '#5f82c8', horizon: '#38507e', mist: '#28406e', mistD: 0.010, mistF: 0.30,
    seaY: -34,
  },
};

const SKY_FN = `

uniform vec3 uTop;
uniform vec3 uMid;
uniform vec3 uWarm;
uniform vec3 uCool;
uniform vec3 uSunCol;
uniform vec3 uSun;

uniform float uFlash;
uniform sampler2D envMap;
uniform vec4 envP;
${ENV_FN}
vec3 skyPaint(vec3 d){
  float az=dot(normalize(d.xz+vec2(1e-5)),normalize(uSun.xz))*.5+.5;
  vec3 hor=mix(uCool,uWarm,smoothstep(.25,1.,az));
  float e=max(d.y,0.);
  vec3 c=mix(hor,uMid,smoothstep(0.,.30,e));
  c=mix(c,uTop,smoothstep(.12,.50,e+(1.-az)*.10));
  float s=max(dot(d,uSun),0.);
  c=mix(c,uSunCol,pow(s,5.)*.30); c+=(uSunCol*1.1-c*.35)*(pow(s,40.)*.22+pow(s,400.)*.45);
  return c+uFlash*vec3(.25,.34,.55);
}
// envP.z: 1 real sky .. 0 painted, which also takes over in bad weather. This is the clear, blurred sky that clouds and sea fade into.
vec3 skyBase(vec3 d){ if(envP.z<=0.) return skyPaint(d); return mix(skyPaint(d),envSky(normalize(vec3(d.x,max(d.y,.02),d.z)),5.5),envP.z)+uFlash*vec3(.25,.34,.55)*envP.z; }`;
Effect.ShadersStore['aeSkyVertexShader'] = `precision highp float; 
attribute vec3 position;

uniform mat4 viewProjection;

uniform vec3 uCam;

varying vec3 vD;
void main(){ vD=position; vec4 p=viewProjection*vec4(position*400.+uCam,1.); gl_Position=p.xyww; }`;
Effect.ShadersStore['aeSkyFragmentShader'] = `precision highp float; 
varying vec3 vD;

uniform sampler2D noise;

uniform sampler2D panoA;

uniform sampler2D panoB;

uniform vec4 uPano;

uniform float uT;

uniform float uDisc;

uniform float uCover;

uniform vec3 uHigh;

uniform vec3 uShade;
${SKY_FN} ${PANO_FN}
float dens(vec2 u){
  vec2 w=(texture2D(noise,u*.31).ra-.5)*.16;
  float n=texture2D(noise,u*.5+w).r*.62+texture2D(noise,u*1.7+w*2.).a*.28+texture2D(noise,u*5.6+w).r*.10;
  return n; }
void main(){
  vec3 d=normalize(vD); vec3 real=vec3(0.); float s=max(dot(d,uSun),0.);
  if(envP.z>0.){ real=envSky(d,0.); if(d.y<0.) real=mix(real,envSky(vec3(d.x,.01,d.z),4.),smoothstep(0.,-.02,d.y)); if(envP.w>.5){ float m=max(real.r,max(real.g,real.b)); if(m>.62) real*=(.62+.36*(1.-exp(-(m-.62)/.5)))/m; } real+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5)-.5)*.006; if(envP.z>=1.){ gl_FragColor=vec4(real,1.); return; } }
  vec3 c=skyPaint(d);
  c=max(c,vec3(1.,.985,.9)*uDisc*smoothstep(.99925,.99955,s));
  if(d.y>0.005){
    vec2 q=d.xz/(d.y+.16);
    // thin brushed streaks, high up
    vec2 r=vec2(q.x*.8+q.y*.6,q.y*.8-q.x*.6);
    float ci=texture2D(noise,vec2(r.x*.05,r.y*.33)+uT*.0006).r*.65+texture2D(noise,vec2(r.x*.16,r.y*.9)).a*.35;
    ci=smoothstep(.52,.80,ci)*smoothstep(.03,.25,d.y);
    c=mix(c,mix(c,uHigh,.75),ci*.55);
    if(uPano.x>.5){
      // Marched clouds. A little brush wobble on the lookup gives their edges a painted grain.
      vec2 w=vec2(atan(d.x,d.z)*1.9,d.y*3.2); vec2 b=(texture2D(noise,w*.9).ra-.5)*.0045+(texture2D(noise,w*3.1).ra-.5)*.0022; vec2 pu=panoUV(d)+b*vec2(.6,1.6);
      vec4 k=mix(textureLod(panoA,pu,0.),textureLod(panoB,pu,0.),uPano.y); float lit=smoothstep(.10,.80,k.r+(k.g-.35)*.35); lit=mix(lit,smoothstep(.30,.62,lit),.55);
      vec3 dark=mix(uShade,c,.32), hot=mix(uHigh,uSunCol*1.1,pow(s,3.)*.6); vec3 cc=mix(dark,hot,lit); cc+=uSunCol*pow(s,8.)*(1.-smoothstep(.2,.9,k.b))*.35;
      c=mix(c,cc,k.a*mix(.93,.98,uPano.z)*smoothstep(.015,.10,d.y));
    } else {
    // broken cloud field with a lit side and a shaded side
    vec2 u=q*.085+vec2(uT*.0011,0.);
    float a=dens(u); vec2 sd=normalize(uSun.xz)*.012;
    float cov=smoothstep(uCover,uCover+.20,a);
    float lit=clamp((a-dens(u+sd))*5.+.55,0.,1.); lit=mix(lit,smoothstep(.35,.65,lit),.6);
    float edge=1.-smoothstep(uCover+.02,uCover+.17,a);
    vec3 hot=mix(uHigh,uSunCol*1.1,pow(s,3.)*.6);
    vec3 cc=mix(mix(uShade,c,.30),hot,clamp(lit*.8+edge*.55,0.,1.));
    c=mix(c,cc,cov*.8*smoothstep(.05,.22,d.y));
    }
  }
  gl_FragColor=vec4(mix(c,real,envP.z),1.); }`;

const SEA_H = `

uniform sampler2D noise;

uniform float uT;
float seaH(vec2 p){ vec2 u=p*.0021+vec2(uT*.0007,uT*.0003); vec2 w=(texture2D(noise,u*.6).ra-.5)*.12;
  return texture2D(noise,u*1.3+w).g*.52+texture2D(noise,u*3.4+w).g*.34+texture2D(noise,u*.4).r*.16-.10; }
float seaD(vec2 p){ return seaH(p)+texture2D(noise,p*.0061+uT*.0006).g*.10+texture2D(noise,p*.013+uT*.0009+(texture2D(noise,p*.02).ra-.5)*.02).g*.13+texture2D(noise,p*.031+(texture2D(noise,p*.05).ra-.5)*.02).b*.045; }`;
Effect.ShadersStore['aeSeaVertexShader'] = `precision highp float; 
attribute vec3 position;

uniform mat4 viewProjection;

uniform float uY;
uniform float uAmp;

varying vec3 vP;
${SEA_H}
void main(){ vec3 p=position; float fl=1.-smoothstep(500.,1500.,length(p.xz)); p.y=uY+(seaH(p.xz)-.45)*uAmp*(.35+.65*fl); vP=p;
  vec4 g=viewProjection*vec4(p,1.); g.z=min(g.z,g.w*.99999); gl_Position=g; }`;
Effect.ShadersStore['aeSeaFragmentShader'] = `precision highp float; 
varying vec3 vP;

uniform vec3 uCam;
uniform vec3 uLit;
uniform vec3 uShade;
${SEA_H} ${SKY_FN}
void main(){
  vec3 v=vP-uCam; float dist=length(v); vec3 d=v/dist;
  float e=4.+dist*.012; float h=seaD(vP.xz);
  vec2 g=vec2(seaD(vP.xz+vec2(e,0.))-h,seaD(vP.xz+vec2(0.,e))-h)/e*42.;
  vec3 n=normalize(vec3(-g.x,1.,-g.y));
  vec3 L=normalize(vec3(uSun.x,.42,uSun.z));
  float l=dot(n,L)*.5+.5; l=smoothstep(.35,.98,l)*.42+smoothstep(.45,.95,h)*.62-.02;
  float towards=pow(max(dot(normalize(d.xz),normalize(uSun.xz)),0.),3.);
  vec3 c=mix(uShade,uLit,clamp(l,0.,1.));
  c=mix(c,c*uSunCol*1.06,towards*.42+.08);
  vec3 hz=skyBase(normalize(vec3(d.x,.012,d.z)));
  c=mix(c,hz,smoothstep(120.,1350.,dist)*.93);
  gl_FragColor=vec4(c+uFlash*.12,1.); }`;

Effect.ShadersStore['aeCardVertexShader'] = `precision highp float; 
attribute vec3 position;

attribute vec2 uv;

attribute vec4 color;

uniform mat4 viewProjection;

uniform vec3 uCam;

uniform float uT;

varying vec2 vU;

varying vec3 vP;

varying float vH;
void main(){
  float spin=uT*.00035*color.w; float cs=cos(spin),sn=sin(spin);
  vec3 o=vec3(position.x*cs-position.z*sn,position.y,position.x*sn+position.z*cs);
  vec2 to=normalize(o.xz-uCam.xz); vec3 right=vec3(to.y,0.,-to.x);
  vec3 p=o+right*color.x+vec3(0.,color.y,0.);
  vU=uv; vP=p; vH=color.z;
  vec4 g=viewProjection*vec4(p,1.); g.z=min(g.z,g.w*.9999); gl_Position=g; }`;
Effect.ShadersStore['aeCardFragmentShader'] = `precision highp float; 
varying vec2 vU;

varying vec3 vP;

varying float vH;

uniform sampler2D atlas;

uniform vec3 uCam;
uniform vec3 uLit;
uniform vec3 uShade;
${SKY_FN}
void main(){
  vec4 t=texture2D(atlas,vU); vec3 v=vP-uCam; float dist=length(v); vec3 d=v/dist;
  float nr=1.-smoothstep(150.,480.,dist); float a=t.a*mix(1.,t.a,nr)*smoothstep(25.,150.,dist); if(a<.004) discard;
  float s=max(dot(d,uSun),0.);
  float l=smoothstep(.12,.88,t.r); l=mix(l,.35+.5*l,nr*.6);
  vec3 c=mix(uShade,uLit,l);
  c=mix(c,c*uSunCol*1.06,.15+pow(s,2.)*.5);
  c=mix(c,uSunCol*1.1,pow(s,9.)*(1.-smoothstep(.3,1.,t.a))*.7);
  vec3 hz=skyBase(normalize(vec3(d.x,max(d.y,.015),d.z)));
  c=mix(c,hz,clamp(vH+smoothstep(200.,1500.,dist)*.35,0.,.9));
  gl_FragColor=vec4(c,a*.97); }`;

/** The painted sky's colour in a direction, as in SKY_FN, with the average cloud over it. Feeds the ambient light. */
function skyColour(L: Look, sun: Vector3): (d: Vector3) => Color3 {
  const c = (h: string) => Color3.FromHexString(h), top = c(L.top), mid = c(L.mid), warm = c(L.warm), cool = c(L.cool), glow = c(L.sunCol), lit = c(L.lit), shade = c(L.shade), ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, sl = Math.hypot(sun.x, sun.z) || 1;
  return (d) => {
    const l = Math.hypot(d.x, d.z) || 1, az = ((d.x * sun.x + d.z * sun.z) / (l * sl)) * 0.5 + 0.5, s = Math.max(0, Vector3.Dot(d, sun));
    let r = Color3.Lerp(cool, warm, ss(0.25, 1, az)); r = Color3.Lerp(r, mid, ss(0, 0.3, d.y)); r = Color3.Lerp(r, top, ss(0.12, 0.5, d.y + (1 - az) * 0.1)); r = Color3.Lerp(r, glow, Math.pow(s, 5) * 0.3 + Math.pow(s, 40) * 0.3);
    return Color3.Lerp(r, Color3.Lerp(shade, lit, 0.45 + 0.4 * az), 0.28);
  };
}

/** Tileable RGBA noise: r smooth fbm, g rounded billows, b fine billows, a other fbm. */
function noiseTex(scene: Scene): { tex: RawTexture; data: Uint8Array } {
  const S = 512, out = new Uint8Array(S * S * 4);
  const hash = (x: number, y: number, s: number) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
  const val = (x: number, y: number, p: number, s: number) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const w = (a: number) => ((a % p) + p) % p, x0 = w(xi), x1 = w(xi + 1), y0 = w(yi), y1 = w(yi + 1);
    return (hash(x0, y0, s) * (1 - u) + hash(x1, y0, s) * u) * (1 - v) + (hash(x0, y1, s) * (1 - u) + hash(x1, y1, s) * u) * v;
  };
  const fbm = (x: number, y: number, p: number, s: number) => { let r = 0, a = 0.5; for (let o = 0; o < 5; o++) { r += val(x * p, y * p, p, s + o) * a; p *= 2; a *= 0.5; } return r / 0.97; };
  const wor = (x: number, y: number, p: number, s: number) => {
    x *= p; y *= p; const xi = Math.floor(x), yi = Math.floor(y); let m = 9;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const cx = ((xi + i) % p + p) % p, cy = ((yi + j) % p + p) % p, dx = xi + i + hash(cx, cy, s) - x, dy = yi + j + hash(cx, cy, s + 7) - y;
      m = Math.min(m, dx * dx + dy * dy);
    }
    return Math.max(0, 1 - m);
  };
  for (let y = 0, k = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S;
    out[k++] = 255 * Math.min(1, Math.max(0, (fbm(u, v, 5, 1) - 0.5) * 1.5 + 0.5));
    out[k++] = 255 * (wor(u, v, 7, 20) * 0.55 + wor(u, v, 15, 30) * 0.28 + wor(u, v, 33, 40) * 0.17);
    out[k++] = 255 * (wor(u, v, 18, 50) * 0.55 + wor(u, v, 41, 60) * 0.45);
    out[k++] = 255 * Math.min(1, Math.max(0, (fbm(u, v, 9, 70) - 0.5) * 1.5 + 0.5));
  }
  const t = new RawTexture(out, S, S, Constants.TEXTUREFORMAT_RGBA, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE; return { tex: t, data: out };
}

/** Eight cumulus sprites, 2 x 4, rendered as lit heightfields. Red = how sunlit (light from upper right), alpha = coverage. */
function cloudAtlas(scene: Scene, noise: Uint8Array): Texture {
  return painted(scene, 'cloudAtlas', 1536, (c, S) => {
    const W = S / 2, H = S / 4; let seed = 11;
    const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const nz = (x: number, y: number, ch: number) => noise[(((y | 0) & 511) * 512 + ((x | 0) & 511)) * 4 + ch] / 255;
    const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const z = new Float32Array(W * H), img = c.createImageData(W, H);
    for (let k = 0; k < 8; k++) {
      z.fill(0); const wide = k % 4 === 3, base = H * 0.86;
      const peaks = Array.from({ length: wide ? 6 : 4 }, (_, i) => ({ x: W * (0.22 + (i + R() * 0.9) * (0.56 / (wide ? 6 : 4))), h: H * (wide ? 0.16 + R() * 0.22 : 0.24 + R() * 0.36), w: W * (0.10 + R() * 0.10) }));
      const env = (x: number) => { let m = 0; for (const p of peaks) m = Math.max(m, p.h * Math.exp(-(((x - p.x) / p.w) ** 2))); const e = ss(0.04, 0.30, Math.min(x, W - x) / W); return (m + H * 0.13) * e; };
      const splat = (px: number, py: number, r: number) => {
        const x0 = Math.max(0, px - r | 0), x1 = Math.min(W - 1, px + r | 0), y0 = Math.max(0, py - r | 0), y1 = Math.min(H - 1, py + r | 0), r2 = r * r;
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const d = r2 - (x - px) ** 2 - (y - py) ** 2; if (d <= 0) continue;
          const v = Math.sqrt(d), i = y * W + x, o = z[i], m = 9; const h = Math.max(0, m - Math.abs(v - o)) / m; z[i] = Math.max(v, o) + h * h * m * 0.12;
        }
      };
      for (let i = 0; i < 60; i++) { const x = W * (0.08 + R() * 0.84), t = env(x); if (t > 8) splat(x, base - t * (0.15 + R() * 0.55), Math.min(t * 0.4, H * (0.05 + R() * 0.08))); }
      for (let i = 0; i < 420; i++) { const x = W * (0.07 + R() * 0.86), t = env(x); if (t > 6) splat(x, base - t * (0.12 + Math.pow(R(), 0.6) * 0.9), Math.min(t * 0.34, H * (0.022 + R() * R() * 0.075))); }
      const at = (x: number, y: number) => {
        const wx = (nz(x * 0.8 + k * 91, y * 0.8, 0) - 0.5) * 15 + (nz(x * 2.1, y * 2.1 + k * 57, 3) - 0.5) * 9, wy = (nz(x * 0.8, y * 0.8 + k * 73, 3) - 0.5) * 13 + (nz(x * 2.1 + 99, y * 2.1, 0) - 0.5) * 10;
        const X = Math.min(W - 1, Math.max(0, x + wx | 0)), Y = Math.min(H - 1, Math.max(0, y + wy | 0));
        return z[Y * W + X];
      };
      const f = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const h = at(x, y); f[y * W + x] = h <= 0 ? 0 : Math.max(0, h + ss(0, 26, h) * ((nz(x * 1.1 + k * 17, y * 1.1, 1) - 0.62) * 22 + (nz(x * 2.2, y * 2.2 + k * 9, 2) - 0.6) * 9)); }
      // two box blurs melt the puffs together
      const g = new Float32Array(W * H), blur = (a: Float32Array, b: Float32Array, st: number, len: number, n: number, n2: number, rad: number) => { for (let j = 0; j < n2; j++) { let sum = 0; const o = j * len; for (let i = -rad; i <= rad; i++) sum += a[o + Math.min(n - 1, Math.max(0, i)) * st]; for (let i = 0; i < n; i++) { b[o + i * st] = sum / (rad * 2 + 1); sum += a[o + Math.min(n - 1, i + rad + 1) * st] - a[o + Math.max(0, i - rad) * st]; } } };
      blur(f, g, 1, W, W, H, 3); blur(g, f, W, 1, H, W, 3);
      const soft = new Float32Array(W * H); blur(f, g, 1, W, W, H, 12); blur(g, soft, W, 1, H, W, 12);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x, h = f[i], xa = Math.min(W - 1, x + 2), ya = Math.max(0, y - 2);
        const dx = (h - f[y * W + xa]) * 0.5, dy = (h - f[ya * W + x]) * 0.5, inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
        const sx = (soft[i] - soft[y * W + Math.min(W - 1, x + 8)]) / 8, sy = (soft[i] - soft[Math.max(0, y - 8) * W + x]) / 8;
        const up = (base - y) / (H * 0.7), l = (dx * 0.55 + dy * 0.65 + 0.5) * inv, big = (sx * 0.7 + sy * 0.7);
        const v = 0.08 + 0.17 * l + 0.52 * ss(-0.55, 0.95, big) + 0.30 * up + (nz(x * 1.3, y * 1.3, 0) - 0.5) * 0.10 + Math.max(-14, Math.min(8, h - soft[i])) * 0.011;
        const a = ss(4, 34, h + (nz(x * 1.7, y * 1.7 + k * 31, 3) - 0.5) * 18) * (1 - ss(base - H * 0.16, base + H * 0.02, y + (nz(x, k * 40, 0) - 0.5) * H * 0.12));
        const q = Math.max(0, Math.min(1, v)) * 255; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = q; img.data[i * 4 + 3] = a * 255;
      }
      c.putImageData(img, (k % 2) * W, Math.floor(k / 2) * H);
    }
  });
}

export function createSky(stage: Stage, preset: SkyPreset, opts: SkyOpts = {}): Sky {
  const { scene, sun, sky } = stage, L = LOOKS[preset], c3 = Color3.FromHexString;
  const polar = (az: number, el: number) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return new Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); };
  const sunDir = polar(L.sunAz, L.sunEl), seaY = opts.seaY === undefined ? L.seaY : opts.seaY;
  const saved = { dir: sun.direction.clone(), d: sun.diffuse.clone(), i: sun.intensity, sd: sky.diffuse.clone(), sg: sky.groundColor.clone(), si: sky.intensity, fm: scene.fogMode, fc: scene.fogColor.clone(), fd: scene.fogDensity, cc: scene.clearColor.clone(), sh: toonLook.shadow.clone(), rm: toonLook.rim.clone(), look: { ground: toonLook.ground.clone(), sky: toonLook.sky.clone(), horizon: toonLook.horizon.clone(), mist: toonLook.mist.clone(), mistDensity: toonLook.mistDensity, mistFalloff: toonLook.mistFalloff } };
  if (!opts.keepLights) {
    sun.direction = polar(L.lightAz, L.lightEl).scale(-1); sun.diffuse = c3(L.sun); sun.intensity = L.sunI;
    sky.diffuse = c3(L.fill); sky.groundColor = c3(L.ground); sky.intensity = L.fillI;
    scene.fogMode = Scene.FOGMODE_EXP2; scene.fogColor = c3(L.fog); scene.fogDensity = L.fogD; scene.clearColor = c3(L.fog).toColor4(1);
    toonLook.shadow.set(...L.shadow); toonLook.rim.set(...L.rim);
    toonLook.ground.copyFrom(c3(L.bounce)); toonLook.sky.copyFrom(c3(L.reflect)); toonLook.horizon.copyFrom(c3(L.horizon)); toonLook.mist.copyFrom(c3(L.mist)); toonLook.mistDensity = L.mistD; toonLook.mistFalloff = L.mistF;
  }
  gatherSky(skyColour(L, sunDir), c3(L.bounce));
  const open = openSky(scene, preset, L.sunAz, skyColour(L, sunDir), c3(L.fog)), env4 = new Vector4(skyEnv.turn, skyEnv.lod, 0, 0);
  const { tex: noise, data } = noiseTex(scene), atlas = cloudAtlas(scene, data), mats: ShaderMaterial[] = [], meshes: Mesh[] = [];
  const base = ['uTop', 'uMid', 'uWarm', 'uCool', 'uSunCol', 'uSun', 'uFlash', 'uT', 'uCam', 'viewProjection', 'envP'];
  const mk = (name: string, shader: string, attributes: string[], extra: string[], samplers: string[], blend = false) => {
    const m = new ShaderMaterial(name, scene, shader, { attributes, uniforms: [...base, ...extra], samplers: [...samplers, 'envMap'], needAlphaBlending: blend });
    m.setColor3('uTop', c3(L.top)); m.setColor3('uMid', c3(L.mid)); m.setColor3('uWarm', c3(L.warm)); m.setColor3('uCool', c3(L.cool)); m.setColor3('uSunCol', c3(L.sunCol));
    m.setVector3('uSun', sunDir); m.setFloat('uFlash', 0); m.setFloat('uT', 0); m.setVector3('uCam', Vector3.Zero()); m.setColor3('uLit', c3(L.lit)); m.setColor3('uShade', c3(L.shade));
    m.setTexture('envMap', skyEnv.tex!); m.setVector4('envP', env4); m.backFaceCulling = false; mats.push(m); return m;
  };
  const add = (m: Mesh, mat: ShaderMaterial) => { m.material = mat; m.isPickable = false; m.alwaysSelectAsActiveMesh = true; m.receiveShadows = false; m.freezeWorldMatrix(); meshes.push(m); return m; };

  const dm = mk('skyDome', 'aeSky', ['position'], ['uDisc', 'uCover', 'uHigh', 'uShade', 'uPano'], ['noise', 'panoA', 'panoB']);
  dm.setTexture('panoA', noise); dm.setTexture('panoB', noise); const pano = new CloudPano(scene, sunDir);
  dm.setTexture('noise', noise); dm.setFloat('uDisc', L.disc); dm.setFloat('uCover', L.cover); dm.setColor3('uHigh', c3(L.high)); dm.disableDepthWrite = true;
  add(MeshBuilder.CreateSphere('skyDome', { diameter: 2, segments: 20 }, scene), dm);

  if (seaY !== null) {
    const sm = mk('cloudSea', 'aeSea', ['position'], ['uY', 'uAmp', 'uLit', 'uShade'], ['noise']);
    sm.setTexture('noise', noise); sm.setFloat('uY', seaY); sm.setFloat('uAmp', 26);
    const rings = 84, segs = 112, p: number[] = [], ix: number[] = [];
    for (let i = 0; i <= rings; i++) { const r = 1700 * Math.pow(i / rings, 1.9); for (let j = 0; j <= segs; j++) { const a = (j / segs) * Math.PI * 2; p.push(Math.sin(a) * r, 0, Math.cos(a) * r); } }
    for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) { const a = i * (segs + 1) + j, b = a + segs + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); }
    const vd = new VertexData(); vd.positions = p; vd.indices = ix; const m = new Mesh('cloudSea', scene); vd.applyToMesh(m); add(m, sm);
  }

  // Cumulus sprites: tall banks far out, and rows of puffs breaking the surface of the sea.
  let seed = 77; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  interface Card { x: number; y: number; z: number; w: number; h: number; k: number; haze: number; spin: number; flip: boolean; d: number }
  const cards: Card[] = [];
  const put = (az: number, dist: number, y: number, w: number, haze: number, spin: number) => {
    const a = az * Math.PI / 180, x = Math.sin(a) * dist, z = Math.cos(a) * dist, right = Math.sin((L.sunAz - az) * Math.PI / 180) > 0;
    cards.push({ x, y, z, w, h: w * 0.5, k: Math.floor(R() * 8), haze, spin, flip: !right, d: 0 });
  };
  const n1 = Math.round(19 * L.cards);
  for (let i = 0; i < n1; i++) put((i / n1) * 360 + R() * 10, 1250 + R() * 200, -40 + R() * 40, 480 + R() * 420, 0.34, 1);
  for (let i = 0; i < 12 * L.cards; i++) put((i / 12) * 360 + R() * 22, 1150, 180 + R() * 300, 260 + R() * 240, 0.26, 1.5);
  if (seaY !== null) for (let r = 0; r < 5; r++) { const dist = [210, 330, 480, 680, 940][r], n = [12, 15, 18, 20, 20][r]; for (let i = 0; i < n; i++) put((i / n) * 360 + R() * 16 + r * 9, dist * (0.9 + R() * 0.22), seaY - dist * 0.035 - 4, dist * (0.34 + R() * 0.30), 0.02 + r * 0.075, 0.6); }
  const cm = mk('cloudCards', 'aeCard', ['position', 'uv', 'color'], ['uLit', 'uShade'], ['atlas'], true);
  cm.setTexture('atlas', atlas); cm.disableDepthWrite = true;
  const N = cards.length, pos = new Float32Array(N * 12), uv = new Float32Array(N * 8), col = new Float32Array(N * 16), idx = new Uint32Array(N * 6);
  cards.forEach((q, i) => {
    const u0 = (q.k % 2) * 0.5, v0 = 1 - (Math.floor(q.k / 2) + 1) * 0.25;
    for (let j = 0; j < 4; j++) {
      const sx = j === 0 || j === 3 ? -1 : 1, up = j < 2 ? 0 : 1; pos.set([q.x, q.y, q.z], (i * 4 + j) * 3);
      const uu = (sx < 0 ? 0.004 : 0.996); uv.set([u0 + (q.flip ? 1 - uu : uu) * 0.5, v0 + (up ? 0.996 : 0.004) * 0.25], (i * 4 + j) * 2);
      col.set([sx * q.w * 0.5, (up - 0.14) * q.h, q.haze, q.spin], (i * 4 + j) * 4);
    }
  });
  const order = cards.map((_, i) => i), far = (a: number, b: number) => cards[b].d - cards[a].d;
  const sortCards = (p: Vector3) => {
    for (const q of cards) q.d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2;
    order.sort(far); for (let i = 0; i < N; i++) { const b = order[i] * 4, o = i * 6; idx[o] = b; idx[o + 1] = b + 1; idx[o + 2] = b + 2; idx[o + 3] = b; idx[o + 4] = b + 2; idx[o + 5] = b + 3; }
  };
  sortCards(Vector3.Zero());
  const cv = new VertexData(); cv.positions = pos; cv.uvs = uv; cv.indices = idx; const cmesh = new Mesh('cloudCards', scene); cv.applyToMesh(cmesh, true); cmesh.setVerticesData(VertexBuffer.ColorKind, col); add(cmesh, cm); cmesh.alphaIndex = 0;

  // Bad weather: the sky greys, the disc goes, the clouds close and every cloud colour follows.
  const greyTop = c3('#8c9bb0'), greyLow = c3('#b9c0c8'), tones: [string, Color3, Color3, number][] = [['uTop', c3(L.top), greyTop, 0.8], ['uMid', c3(L.mid), greyLow, 0.75], ['uWarm', c3(L.warm), c3('#d0cdc8'), 0.72], ['uCool', c3(L.cool), c3('#bcc4cd'), 0.75], ['uSunCol', c3(L.sunCol), c3('#d9d6cf'), 0.7], ['uLit', c3(L.lit), c3('#ccd0d6'), 0.75], ['uHigh', c3(L.high), c3('#cfd3d9'), 0.8], ['uShade', c3(L.shade), c3('#7f8a9c'), 0.75]]; let grey = -1;
  const weather = (g: number) => { if (Math.abs(g - grey) < 0.004) return; grey = g; for (const [n, a, b, k] of tones) { const tone = Color3.Lerp(a, b, g * k); for (const m of mats) m.setColor3(n, tone); } dm.setFloat('uDisc', L.disc * (1 - g)); };
  const last = new Vector3(0, 0, 0); let flash = 0, nextFlash = 4;
  return {
    update(dt, time, camPos) {
      if (preset === 'night') { nextFlash -= dt; if (nextFlash < 0) { flash = 1; nextFlash = 5 + Math.random() * 9; } flash = Math.max(0, flash - dt * 2.6); }
      const g = Math.min(1, weatherNow.rain + weatherNow.snow * 0.8); weather(g);
      const real = open.photo(); env4.set(skyEnv.turn, skyEnv.lod, real ? Math.max(0, 1 - g * 1.6) : 0, gfx.on('aces') ? 0 : 1); /* w: no film curve follows, so the sky limits its own glare */ for (const m of mats) { m.setTexture('envMap', skyEnv.tex!); m.setVector4('envP', env4); }
      const vol = env4.z < 1 && pano.update(time, (preset === 'lake' ? 0.50 : 0.54) + g * 0.36); dm.setTexture('panoA', vol ? pano.a! : noise); dm.setTexture('panoB', vol ? pano.b! : noise); dm.setVector4('uPano', { x: vol ? 1 : 0, y: pano.mix, z: g, w: 0 } as Vector4);
      const f = flash * flash * (0.6 + 0.4 * Math.sin(time * 60));
      for (const m of mats) { m.setFloat('uT', time); m.setVector3('uCam', camPos); m.setFloat('uFlash', f); }
      if (Vector3.DistanceSquared(last, camPos) > 400) { last.copyFrom(camPos); sortCards(camPos); cmesh.updateIndices(idx); }
    },
    dispose() {
      meshes.forEach((m) => m.dispose()); mats.forEach((m) => m.dispose()); noise.dispose(); atlas.dispose(); pano.dispose(); open.dispose(); neutralSky();
      if (!opts.keepLights) {
        sun.direction = saved.dir; sun.diffuse = saved.d; sun.intensity = saved.i; sky.diffuse = saved.sd; sky.groundColor = saved.sg; sky.intensity = saved.si;
        scene.fogMode = saved.fm; scene.fogColor = saved.fc; scene.fogDensity = saved.fd; scene.clearColor = saved.cc; toonLook.shadow.copyFrom(saved.sh); toonLook.rim.copyFrom(saved.rm); Object.assign(toonLook, saved.look);
      }
    },
  };
}
