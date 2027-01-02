import { Mesh, Scene, ShaderMaterial } from '@babylonjs/core';
import { groundAt } from '../core/height';
import type { Entity } from '../core/types';
import { ACCENT } from './paint';
import { fxMesh, warm } from './sprites';

/** slash: a crescent swept along a circle. swirl: comet strands running round a flat ring. band: a standing hoop of runes. ink, flame: the crescent as a brush stroke or as a ribbon of fire, flat and opaque. */
export const A = { slash: 0, swirl: 1, band: 2, ink: 3, flame: 4 } as const;
type RGB = readonly [number, number, number];
const VS = `precision highp float; attribute vec3 position; attribute vec4 world0; attribute vec4 world1; attribute vec4 world2; attribute vec4 world3; attribute vec4 fxC; attribute vec4 fxD; uniform mat4 viewProjection;
varying vec4 vU; varying vec4 vP; varying vec4 vC; varying vec4 vD;
void main(){ float u=position.x, v=position.y, k=floor(world3.w); float an=world1.w+u*world2.w; vec3 d=world1.xyz*cos(an)+world2.xyz*sin(an); vec3 p;
  if(k>1.5&&k<2.5) p=world0.xyz+d*world0.w+cross(world2.xyz,world1.xyz)*(v-0.5)*world3.z; else p=world0.xyz+d*world0.w*mix(1.0-world3.z,1.12,v);
  vU=vec4(u,v,u*abs(world2.w)*world0.w,k); vP=vec4(world3.x,world3.y,fract(world3.w)*61.0,world3.z); vC=fxC; vD=fxD; gl_Position=viewProjection*vec4(p,1.0); }`;
const FS = `precision highp float; varying vec4 vU; varying vec4 vP; varying vec4 vC; varying vec4 vD;
${ACCENT}
float h2(vec2 p){ p=fract(p*vec2(127.1,311.7)); p+=dot(p,p.yx+34.5); return fract(p.x*p.y*95.43); }
float ns(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float sg(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,e=b-a; return length(q-e*clamp(dot(q,e)/max(dot(e,e),0.0001),0.0,1.0)); }
vec2 pt(float n){ n=floor(n*9.0); return vec2(mod(n,3.0)-1.0,floor(n/3.0)-1.0)*vec2(0.24,0.34); }
void main(){ float u=clamp(vU.x,0.0,1.0), v=clamp(vU.y,0.0,1.0), t=vP.x, sd=vP.z, a=0.0, core=0.0; vec3 c;
  if(vU.w>2.5){ float g=1.0-min(t*3.0,1.0); float head=1.0-g*g*g, tail=smoothstep(0.30,1.0,t)*0.9; if(u>head||u<tail) discard; float s=(u-tail)/max(head-tail,0.001), E=0.90, L=vU.z;
    float th=pow(s,0.7)*(1.0-pow(s,9.0)); float d=(E-v)/max(th*0.88,0.001); float aa=max(fwidth(d),0.01), al; vec3 hot=accent(floor(vD.w+0.5));
    if(vU.w<3.5){ // dry brush: bristles torn out along the stroke, a hard bright line in front, paint thrown over it
      float br=ns(vec2(L*0.7+sd*9.0,v*46.0)), b2=ns(vec2(L*2.2-t*2.0,v*90.0+sd)); float end=0.30+0.72*br*(0.55+0.45*s); float in_=smoothstep(-aa,aa,d)*smoothstep(end+aa,end-aa,d); float wear=step(smoothstep(0.35,1.0,t)*1.05,0.55*br+0.45*b2+0.12);
      float line=smoothstep(-0.05,0.0,d)*smoothstep(0.13+aa,0.13-aa,d)*step(0.05,th); float sp=smoothstep(0.60,0.63,ns(vec2(L*1.5+sd*30.0,v*7.0-t))); c=mix(vD.rgb*(0.35+0.9*smoothstep(0.75,0.1,d)),vD.rgb*0.16+vec3(0.02,0.015,0.05),smoothstep(0.35,0.42,d+0.25*b2)*0.8); c=mix(c,hot*1.25,sp*step(0.12,d)); c=mix(c,vC.rgb*1.5,smoothstep(0.24,0.2,d)); c=mix(c,vec3(1.7,1.55,1.8),line*0.9);
      al=max(in_*wear,line*(1.0-smoothstep(0.55,0.95,t))); vec2 q=vec2(L*3.2,v*13.0), ip=floor(q); float r=length(fract(q)-0.5-0.22*vec2(h2(ip)-0.5,h2(ip+7.0)-0.5)); float dot_=step(0.80,h2(ip+sd*50.0))*smoothstep(0.34*h2(ip+3.0)+0.03,0.34*h2(ip+3.0),r)*step(0.15,s)*(1.0-t); c=mix(c,hot*1.3,dot_*(1.0-al)); al=max(al,dot_); }
    else { // a ribbon of fire: smooth in front, split into long tongues behind, pale lines running through it
      float w=ns(vec2(L*0.8-t*2.2+sd*9.0,2.0)); float q=L*0.95+d*0.9*(0.6+w)-t*2.6+sd*5.0, f=fract(q), ton=pow(1.0-abs(f*2.0-1.0),0.8); float end=0.24+0.34*w+0.52*ton*(0.4+0.6*h2(vec2(floor(q),sd))); float eat=smoothstep(0.32,1.0,t); end*=1.0-0.75*eat;
      float in_=smoothstep(-aa,aa,d)*smoothstep(end+aa,end-aa,d)*step(eat*0.9,ns(vec2(L*1.6-t*3.0,d*3.0+sd*7.0))+0.16); float k2=d/max(end,0.01);
      c=mix(vD.rgb*1.2,mix(vD.rgb,hot,0.32)*1.05,smoothstep(0.50,0.54,k2+0.25*w)); c=mix(c,vC.rgb*1.6,smoothstep(0.16,0.12,k2)); c=mix(c,mix(vC.rgb,vec3(1.0),0.35)*1.25,smoothstep(0.055,0.03,abs(k2-0.50-0.10*sin(L*2.3+sd*9.0)))+smoothstep(0.06,0.02,1.0-k2)*0.9); al=in_; }
    al*=clamp(vP.y,0.0,1.0); if(al<0.02) discard; gl_FragColor=vec4(c*al*vC.w*0.77,al*0.92); return; }
  else if(vU.w<0.5){ float g=1.0-min(t*2.6,1.0); float head=1.0-g*g*g, tail=smoothstep(0.22,1.0,t); if(u>head||u<tail) discard; float s=(u-tail)/max(head-tail,0.001);
    float th=pow(s,0.85)*(1.0-pow(s,7.0)); float n=ns(vec2(vU.z*1.5-t*5.0+sd,v*19.0+sd)), m=ns(vec2(vU.z*4.0-t*7.0,v*42.0+sd)); float E=0.885;
    float d=(E-v)/max(th*0.86,0.001); float in_=step(0.0,d)*step(d,1.0); float body=pow(max(0.0,1.0-d),1.1)*(0.34+0.95*n+0.35*m)*in_; core=smoothstep(0.17+0.10*n,0.02,d)*in_*smoothstep(0.0,0.3,th);
    float out_=step(d,0.0)*pow(max(0.0,1.0-(v-E)/0.115),2.6)*min(1.0,th*1.5)*0.6; float wear=smoothstep(t*1.35-0.42,t*1.35-0.10,0.62*n+0.38*m+0.12*s);
    float fade=1.0-smoothstep(0.55,1.0,t); a=(body*1.05+core+out_)*mix(1.0,wear,smoothstep(0.1,0.35,t))*fade; c=mix(vD.rgb,vC.rgb,clamp(1.15-d,0.0,1.0)); core*=1.0-0.75*smoothstep(0.25,0.8,t); }
  else if(vU.w<1.5){ float turn=t*vD.w; for(int i=0;i<3;i++){ float f=fract(u-turn*(1.0+0.22*float(i))+float(i)*0.37+sd); float w=0.05+0.10*f; float mid=0.22+0.30*float(i)+0.07*sin(u*6.2832*2.0+float(i)*2.0); float x=abs(v-mid)/w; float s=f*f*f*smoothstep(1.0,0.965,f);
      a+=pow(max(0.0,1.0-x),1.5)*s; core+=smoothstep(0.35,0.0,x)*s*f; } a*=0.65+0.6*ns(vec2(u*60.0-turn*30.0,v*9.0)); float env=smoothstep(0.0,0.14,t)*smoothstep(1.0,0.6,t); a*=env; core*=env*0.8; c=mix(vC.rgb,vD.rgb,smoothstep(0.35,0.75,v)); }
  else { float x=vU.z/0.34-t*1.6; float id=floor(x)+floor(sd*7.0); vec2 q=vec2(fract(x)-0.5,(v-0.5)*1.25); float r=99.0; vec2 p0=pt(h2(vec2(id,1.3))); for(int i=0;i<4;i++){ vec2 p1=pt(h2(vec2(id,2.7+float(i)*3.1))); r=min(r,sg(q,p0,p1)); p0=p1; }
    float ru=smoothstep(0.062,0.022,r); float e=min(v,1.0-v); float li=smoothstep(0.020,0.0,abs(e-0.030))+0.5*smoothstep(0.013,0.0,abs(e-0.085)); float show=smoothstep(0.0,0.10,t*3.0-u); float env=smoothstep(1.0,0.72,t)*show; float side=vD.w>0.5?smoothstep(0.0,0.10,u)*smoothstep(1.0,0.90,u):1.0;
    float gl=ns(vec2(vU.z*2.0-t*4.0,v*3.0+t*6.0)); a=(ru*0.95+li*0.9+0.13+0.16*gl*(1.0-e*1.4))*env*side; core=(ru*0.55+li*0.5)*env*side; c=mix(vD.rgb,vC.rgb,v); }
  a*=vP.y; if(a<0.004) discard; c=mix(c,vec3(1.0),clamp(core,0.0,1.0)*0.82); a=min(a,1.25); gl_FragColor=vec4(c*a*vC.w,clamp(a*0.36,0.0,0.7)); }`;
interface Arc { on: boolean; k: number; own: Entity | null; x: number; y: number; z: number; vy: number; r: number; r1: number; rx: number; ry: number; rz: number; fx: number; fy: number; fz: number; a0: number; span: number; t: number; life: number; wide: number; alpha: number; seed: number; c: RGB; d: RGB; gain: number; turn: number }
const CAP = 40, SEG = 44, WHITE: RGB = [1, 1, 1];
/** Every arc, swirl and hoop in one draw call. */
export class Arcs {
  private mesh: Mesh; private mat: ShaderMaterial; private out = new Float32Array(CAP * 16); private oc = new Float32Array(CAP * 4); private od = new Float32Array(CAP * 4); private list: Arc[] = [];
  constructor(scene: Scene) {
    this.mat = new ShaderMaterial('fxArcs', scene, { vertexSource: VS, fragmentSource: FS }, { attributes: ['position', 'fxC', 'fxD'], uniforms: ['viewProjection'], needAlphaBlending: true });
    this.mat.alphaMode = 7; this.mat.backFaceCulling = false; this.mat.disableDepthWrite = true;
    const pos: number[] = [], idx: number[] = []; for (let i = 0; i <= SEG; i++) { pos.push(i / SEG, 0, 0, i / SEG, 1, 0); if (i < SEG) { const v = i * 2; idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); } }
    this.mesh = fxMesh('fxArcs', scene, pos, idx, this.mat, 2);
    this.mesh.thinInstanceSetBuffer('matrix', this.out, 16, false); this.mesh.thinInstanceSetBuffer('fxC', this.oc, 4, false); this.mesh.thinInstanceSetBuffer('fxD', this.od, 4, false); this.mesh.setEnabled(false);
    for (let i = 0; i < CAP; i++) this.list.push({ on: false, k: 0, own: null, x: 0, y: 0, z: 0, vy: 0, r: 1, r1: 1, rx: 1, ry: 0, rz: 0, fx: 0, fy: 0, fz: 1, a0: 0, span: 6.2832, t: 0, life: 1, wide: 0.5, alpha: 1, seed: 0, c: WHITE, d: WHITE, gain: 1.3, turn: 2 });
  }
  /** Heights are above the ground. With an owner the position is an offset and the arc goes along. Set axes or timing on what is returned. */
  add(k: number, own: Entity | null, x: number, y: number, z: number, r: number, wide: number, life: number, c: RGB, d: RGB, alpha = 1, delay = 0): Arc {
    let a = this.list[0]; for (const q of this.list) { if (!q.on) { a = q; break; } if (q.t / q.life > a.t / a.life) a = q; }
    a.on = true; a.k = k; a.own = own; a.x = x; a.y = y; a.z = z; a.vy = 0; a.r = a.r1 = r; a.rx = 1; a.ry = a.rz = a.fx = a.fy = 0; a.fz = 1; a.a0 = 0; a.span = 6.2832; a.t = -delay; a.life = life; a.wide = wide; a.alpha = alpha; a.seed = Math.random() * 0.98; a.c = c; a.d = d; a.gain = 1.3; a.turn = 2; return a;
  }
  end(dt: number, dim: number): void {
    let n = 0; const o = this.out;
    for (const a of this.list) {
      if (!a.on) continue; a.t += dt; if (a.t >= a.life) { a.on = false; a.own = null; continue; } if (a.t < 0) continue;
      const u = a.t / a.life, e = 1 - (1 - u) ** 3, j = n * 16, q = n * 4, x = a.x + (a.own?.x ?? 0), z = a.z + (a.own?.z ?? 0);
      o[j] = x; o[j + 1] = a.y + a.vy * a.t + groundAt(x, z) + (a.own?.air ?? 0); o[j + 2] = z; o[j + 3] = a.r + (a.r1 - a.r) * e; o[j + 4] = a.rx; o[j + 5] = a.ry; o[j + 6] = a.rz; o[j + 7] = a.a0; o[j + 8] = a.fx; o[j + 9] = a.fy; o[j + 10] = a.fz; o[j + 11] = a.span;
      o[j + 12] = u; o[j + 13] = a.alpha * dim; o[j + 14] = a.wide; o[j + 15] = a.k + a.seed; this.oc[q] = a.c[0]; this.oc[q + 1] = a.c[1]; this.oc[q + 2] = a.c[2]; this.oc[q + 3] = a.gain; this.od[q] = a.d[0]; this.od[q + 1] = a.d[1]; this.od[q + 2] = a.d[2]; this.od[q + 3] = a.turn; n++;
    }
    const on = n > 0 || warm.on; if (this.mesh.isEnabled(false) !== on) this.mesh.setEnabled(on); if (!on) return;
    this.mesh.thinInstanceCount = Math.max(1, n); this.mesh.thinInstanceBufferUpdated('matrix'); this.mesh.thinInstanceBufferUpdated('fxC'); this.mesh.thinInstanceBufferUpdated('fxD');
  }
  dispose(): void { this.mesh.dispose(); this.mat.dispose(); }
}
