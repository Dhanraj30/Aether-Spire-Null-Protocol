import { groundAt } from '../core/height';
import { Mesh, Scene, ShaderMaterial } from '@babylonjs/core';
import type { Telegraph } from '../core/types';
import { fxMesh, warm } from './sprites';
/** Ground decal kinds. 0-3 are telegraphs; the rest are decorative. */
export const G = { circle: 0, ring: 1, cone: 2, line: 3, shock: 4, rune: 5, lock: 6, scar: 7, crack: 8, pool: 9, splash: 10 } as const;
const VS = `precision highp float; attribute vec3 position; attribute vec4 world0; attribute vec4 world1; attribute vec4 world2; attribute vec4 world3; uniform mat4 viewProjection;
varying vec2 vP; varying vec4 a0; varying vec4 a1; varying vec4 a2;
void main(){ float k=world0.w; vec2 q=position.xz; vec2 l; if(k>2.5&&k<3.5) l=vec2(q.x*(world1.w*0.5+0.25),(q.y*0.5+0.5)*(world2.x+0.5)-0.25); else l=q*(world1.x+0.25);
  float s=sin(world0.z),c=cos(world0.z); vec2 w=world0.xy+vec2(l.x*c+l.y*s,-l.x*s+l.y*c); vP=l; a0=vec4(k,world1.xyz); a1=vec4(world1.w,world2.xyz); a2=world3;
  gl_Position=viewProjection*vec4(w.x,world2.w,w.y,1.0); gl_Position.z-=0.0006*gl_Position.w; }`;
// a0: kind, radius, inner, angle; a1: width, length, progress, flash; a2: rgb, alpha
const FS = `precision highp float; varying vec2 vP; varying vec4 a0; varying vec4 a1; varying vec4 a2; uniform float uTime;
float h1(float x){ return fract(sin(x*91.7)*4375.5); }
float rim(float d,float w){ return smoothstep(w,0.0,abs(d)); }
void main(){ float k=a0.x,R=a0.y,I=a0.z,A=a0.w,W=a1.x,L=a1.y,P=a1.z,F=a1.w; vec2 p=vP; float r=length(p); float d; float sweep; float u;
  if(k<3.5){
    if(k<0.5){ d=r-R; u=r; sweep=r-R*P; }
    else if(k<1.5){ d=max(r-R,I-r); u=r; sweep=r-mix(I,R,P); }
    else if(k<2.5){ float an=abs(atan(p.x,p.y)); float side=A>6.2?-1.0:(an<A*0.5+1.5708?r*sin(an-A*0.5):r); d=max(r-R,side); u=r; sweep=r-R*P; }
    else { d=max(abs(p.x)-W*0.5,max(-p.y,p.y-L)); u=p.y; sweep=p.y-L*P; }
    float aa=max(fwidth(d),0.004); float in_=smoothstep(aa,-aa,d); float edge=rim(d+0.05,0.06+aa)*step(d,aa); float glowIn=smoothstep(-0.9,0.0,d)*in_;
    float fill=in_*smoothstep(0.02,-0.02,sweep); float front=in_*rim(sweep,0.09+aa);
    float hatch=smoothstep(0.35,0.5,abs(fract((k>2.5?(u-abs(p.x)*0.7):u)*0.9-uTime*1.3)-0.5)); 
    float dark=in_*0.30; float a=in_*0.16+glowIn*0.30+fill*(0.26+0.18*hatch)+hatch*in_*0.09; float pulse=0.85+0.15*sin(uTime*14.0)*step(0.7,P);
    vec3 c=a2.rgb*(a*1.15)*pulse+vec3(1.0,0.52,0.42)*edge*1.5+vec3(1.0,0.72,0.55)*front*1.1; float al=max(dark,clamp(a+edge+front,0.0,0.92));
    c=mix(c,vec3(1.7,1.15,0.95)*in_,F); al=mix(al,in_*0.9,F); gl_FragColor=vec4(c,al)*a2.a; return; }
  float n=r/R; float a=0.0;
  if(k<4.5){ float w=mix(0.25,0.04,P); a=smoothstep(w,0.0,abs(n-(1.0-w)))+0.25*smoothstep(0.3,1.0,n)*step(n,1.0-w); a*=1.0-P; }
  else if(k<5.5){ float an=atan(p.y,p.x)+uTime*0.6; float a2_=atan(p.y,p.x)-uTime*0.35; a=rim(n-0.96,0.025)+rim(n-0.80,0.012)+rim(n-0.46,0.014); a+=step(0.55,fract(an*24.0/6.28318))*rim(n-0.88,0.045)*0.8;
    float tri=abs(cos(floor(0.5+a2_/1.0472)*1.0472-a2_)*n-0.69); a+=rim(tri,0.014)*step(n,0.8); a+=0.18*smoothstep(1.0,0.0,n); a*=step(n,1.0); }
  else if(k<6.5){ float an=atan(p.y,p.x)+uTime*0.9; float seg=smoothstep(0.16,0.2,abs(fract(an/2.0944)-0.5)); a=rim(n-0.93,0.035)*seg+rim(n-0.80,0.012)*0.7; a*=step(n,1.0); }
  else if(k>9.5){ // paint thrown on the ground, opaque, eaten away from the outside
    float an=atan(p.y,p.x), z=I*40.0; float q=0.36+0.07*sin(an*4.0+z)+0.05*sin(an*7.0-z)+0.50*pow(abs(sin(an*4.5+z)),16.0)*h1(floor(an*1.43+z))+0.30*pow(abs(sin(an*6.5-z*2.0)),24.0); q*=1.0-0.45*smoothstep(0.35,1.0,P); float w=fwidth(n)+0.01; float al=smoothstep(q+w,q-w,n); for(int i=0;i<6;i++){ float b=z+float(i)*1.9; al=max(al,smoothstep(0.045+w,0.045-w,length(p/R-vec2(cos(b),sin(b))*(0.62+0.3*h1(b))))); }
    al*=a2.a*smoothstep(1.0,0.7,P); if(al<0.01) discard; gl_FragColor=vec4(mix(a2.rgb*1.15,vec3(0.05,0.04,0.26),smoothstep(0.55,0.5,n/q)*0.85)*al,al*0.85); return; }
  else if(k>8.5){ a=pow(max(0.0,1.0-n),1.8)*0.62; } // coloured light lying on the ground
  else if(k>7.5){ // split paving: crooked rays that glow and cool, dark around them
    float an=atan(p.y,p.x), sec=an*9.0/6.28318+I, id=floor(sec), q=(fract(sec)-0.5); float len=0.55+0.45*h1(id+I*7.0); float jag=(h1(id+floor(n*9.0)*3.7)-0.5)*0.5*(1.0-fract(n*9.0))+(h1(id+(floor(n*9.0)+1.0)*3.7)-0.5)*0.5*fract(n*9.0);
    float w=(0.012+0.030*(1.0-n/len)*(0.5+h1(id*3.1)))*step(n,len); float dd=abs(q-jag*0.55)*6.28318/9.0*n; float cr=smoothstep(w,w*0.25,dd)*step(n,len); float hub=smoothstep(0.17,0.05,n); cr=max(cr,hub*0.6); float hot=pow(1.0-P,3.2); float fade=smoothstep(1.0,0.75,P)*a2.a;
    float gl=smoothstep(w*5.0,0.0,dd)*step(n,len)*0.35*hot; gl_FragColor=vec4((a2.rgb*(cr*1.5+gl)+vec3(1.0)*smoothstep(w*0.4,0.0,dd)*step(n,len)*0.5)*hot*fade,clamp(cr*0.85+gl*0.2,0.0,0.85)*fade); return; }
  else { float x=abs(p.x)/(R*0.05*(1.0-abs(p.y/R))+0.001); a=smoothstep(1.0,0.0,x)*step(abs(p.y),R); }
  a*=a2.a; if(a<0.004) discard; gl_FragColor=vec4(a2.rgb*a*1.5,a*0.55); }`;
interface Slot { id: number; k: number; buf: Float32Array; t: number; dur: number; gone: number; hit: boolean; seen: number }
const CAP = 64, SK = { circle: G.circle, ring: G.ring, cone: G.cone, line: G.line } as const;
/** Telegraph decals plus shock rings, rune circles and the lock-on mark: one shader, one draw call. */
export class Ground {
  private mesh: Mesh; private mat: ShaderMaterial; private out = new Float32Array(CAP * 16); private n = 0; private slots: Slot[] = []; private frame = 0; private time = 0;
  private fx: { on: boolean; k: number; x: number; z: number; yaw: number; r0: number; r1: number; t: number; life: number; r: number; g: number; b: number; a: number; q: number }[] = [];
  onImpact: (t: Telegraph) => void = () => {};
  private last: Telegraph[] = [];
  constructor(scene: Scene) {
    this.mat = new ShaderMaterial('fxGround', scene, { vertexSource: VS, fragmentSource: FS }, { attributes: ['position'], uniforms: ['viewProjection', 'uTime'], needAlphaBlending: true });
    this.mat.alphaMode = 7; this.mat.backFaceCulling = false; this.mat.disableDepthWrite = true;
    this.mesh = fxMesh('fxGround', scene, [-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], [0, 1, 2, 0, 2, 3], this.mat, 0);
    this.mesh.thinInstanceSetBuffer('matrix', this.out, 16, false); this.mesh.setEnabled(false);
    for (let i = 0; i < 16; i++) { this.slots.push({ id: -1, k: 0, buf: new Float32Array(8), t: 0, dur: 1, gone: 0, hit: false, seen: 0 }); this.last.push({ id: -1, shape: 'circle', x: 0, z: 0, yaw: 0, radius: 0, inner: 0, angle: 0, width: 0, length: 0, t: 0, dur: 1 }); }
    for (let i = 0; i < 32; i++) this.fx.push({ on: false, q: 0, k: 0, x: 0, z: 0, yaw: 0, r0: 0, r1: 0, t: 0, life: 1, r: 1, g: 1, b: 1, a: 1 });
  }
  add(k: number, x: number, z: number, r0: number, r1: number, life: number, r: number, g: number, b: number, a = 1, yaw = 0, delay = 0): void {
    for (const f of this.fx) if (!f.on) { f.on = true; f.q = Math.random(); f.k = k; f.x = x; f.z = z; f.r0 = r0; f.r1 = r1; f.life = life; f.t = -delay; f.r = r; f.g = g; f.b = b; f.a = a; f.yaw = yaw; return; }
  }
  put(k: number, x: number, z: number, yaw: number, radius: number, inner: number, angle: number, width: number, length: number, prog: number, flash: number, y: number, r: number, g: number, b: number, a: number): void {
    if (this.n >= CAP) return; const o = this.out, j = this.n++ * 16;
    o[j] = x; o[j + 1] = z; o[j + 2] = yaw; o[j + 3] = k; o[j + 4] = radius; o[j + 5] = inner; o[j + 6] = angle; o[j + 7] = width; o[j + 8] = length; o[j + 9] = prog; o[j + 10] = flash; o[j + 11] = y + groundAt(x, z); o[j + 12] = r; o[j + 13] = g; o[j + 14] = b; o[j + 15] = a;
  }
  begin(): void { this.n = 0; }
  end(tel: Telegraph[], dt: number): void {
    this.frame++; this.time = (this.time + dt) % 1000;
    // Effects first: the red warnings are drawn over them.
    for (const f of this.fx) { if (!f.on) continue; f.t += dt; if (f.t < 0) continue; const u = f.t / f.life; if (u >= 1) { f.on = false; continue; } const e = 1 - (1 - u) ** 3;
      this.put(f.k, f.x, f.z, f.yaw, f.r0 + (f.r1 - f.r0) * e, f.k === G.crack || f.k === G.splash ? f.q : 0, 0, 0, 0, u, 0, 0.08, f.r, f.g, f.b, f.k === G.shock || f.k === G.crack || f.k === G.splash ? f.a : f.a * Math.min(1, u * 8) * Math.min(1, (1 - u) * 2.5)); }
    for (const t of tel) {
      let i = -1; for (let q = 0; q < 16; q++) if (this.slots[q].id === t.id) { i = q; break; }
      if (i < 0) for (let q = 0; q < 16; q++) if (this.slots[q].id < 0) { i = q; break; }
      if (i < 0) continue; const s = this.slots[i], l = this.last[i]; s.id = t.id; s.seen = this.frame; s.gone = 0;
      l.id = t.id; l.shape = t.shape; l.x = t.x; l.z = t.z; l.yaw = t.yaw; l.radius = t.radius; l.inner = t.inner; l.angle = t.angle; l.width = t.width; l.length = t.length; l.t = t.t; l.dur = t.dur;
    }
    for (let i = 0; i < 16; i++) {
      const s = this.slots[i]; if (s.id < 0) continue; const l = this.last[i]; let flash = 0, a = Math.min(1, l.t / 0.12 + 0.35);
      if (s.seen !== this.frame) {
        if (s.gone === 0) { s.hit = l.t > l.dur - 0.12; if (s.hit) this.onImpact(l); }
        s.gone += dt; const u = s.gone / (s.hit ? 0.28 : 0.15); if (u >= 1) { s.id = -1; continue; } flash = s.hit ? 1 - u * 0.5 : 0; a = (1 - u) * (1 - u * 0.3);
      }
      this.put(SK[l.shape], l.x, l.z, l.yaw, l.radius, l.inner, l.angle, l.width, l.length, Math.min(1, l.t / l.dur), flash, 0.045 + i * 0.002, 1, 0.13, 0.17, a);
    }
    const on = this.n > 0 || warm.on; if (this.mesh.isEnabled(false) !== on) this.mesh.setEnabled(on);
    if (on) { this.mat.setFloat('uTime', this.time); this.mesh.thinInstanceCount = Math.max(1, this.n); this.mesh.thinInstanceBufferUpdated('matrix'); }
  }
  dispose(): void { this.mesh.dispose(); this.mat.dispose(); }
}
