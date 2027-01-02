import { Color3, Mesh, Scene, ShaderMaterial } from '@babylonjs/core';
import type { ActorView } from '../actors/types';
import type { Entity } from '../core/types';
import { ACCENT, paintOf } from './paint';
import { fxMesh, warm } from './sprites';

const RAW = 26, SUB = 5, SEG = RAW * SUB, MAX = 6, REACH = 0.22, LIFE = 0.44;
const VS = `precision highp float; attribute vec3 position; attribute vec4 color; attribute vec2 uv; uniform mat4 viewProjection; varying vec4 vC; varying vec2 vU;
void main(){ vC=color; vU=uv; gl_Position=viewProjection*vec4(position,1.0); }`;
// uv.x = age 0..1, uv.y = 0 at the hilt, 1 past the tip. A white-hot line just inside the edge, streaks of light flowing behind it, a soft halo outside.
const FS = `precision highp float; varying vec4 vC; varying vec2 vU; uniform float uTime;
${ACCENT}
float h2(vec2 p){ p=fract(p*vec2(127.1,311.7)); p+=dot(p,p.yx+34.5); return fract(p.x*p.y*95.43); }
float ns(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
void main(){ float age=clamp(vU.x,0.0,1.0), v=clamp(vU.y,0.0,1.0), E=0.87; float n=ns(vec2(age*7.0-uTime*3.0,v*17.0)), m=ns(vec2(age*15.0-uTime*5.0,v*38.0));
  float th=mix(0.80,0.10,pow(age,0.6)); float d=(E-v)/th; float in_=step(0.0,d)*step(d,1.0); float body=pow(max(0.0,1.0-d),1.6)*(0.25+0.85*n+0.35*m)*in_; float lip=smoothstep(0.16,0.02,d)*in_; float halo=step(d,0.0)*pow(max(0.0,1.0-(v-E)/0.13),2.4)*0.5;
  float wear=mix(1.0,smoothstep(age*1.2-0.45,age*1.2-0.1,0.6*n+0.4*m),smoothstep(0.1,0.4,age)); float a=(body*0.8+lip*0.9+halo)*pow(1.0-age,1.1)*vC.a*wear;
  float hand=floor(vC.a*0.5+0.001), str=vC.a-hand*2.0;
  if(hand>0.5){ bool ink=hand<1.5||abs(hand-4.0)<0.5||abs(hand-7.0)<0.5; float w=ink?ns(vec2(age*3.0,v*52.0)):ns(vec2(age*6.0-uTime*4.0,v*5.0)); float end=(0.25+0.75*w)*(1.0-age*0.8); float aa=fwidth(d)+0.01; float b=step(0.0,d)*smoothstep(end+aa,end-aa,d)*step(age*0.95,w+0.2); float li=step(0.0,d)*smoothstep(0.12+aa,0.12-aa,d); vec3 k=mix(vC.rgb,accent(hand-1.0),step(0.64,ns(vec2(age*9.0+3.0,v*6.0)))); k=mix(k,vec3(1.5),li); float al=max(b*0.85,li)*clamp(str*1.6,0.0,1.0)*(1.0-age*age); if(al<0.01) discard; gl_FragColor=vec4(k*al,al*0.85); return; }
  vec3 c=mix(vC.rgb,vec3(1.0),clamp(lip*(1.0-age*0.8),0.0,1.0)*0.8); gl_FragColor=vec4(c*a*1.4,clamp(a*0.42,0.0,0.75)); }`;

class Trail {
  id = -1; blade = 0; n = 0; head = 0; hand = 0; alive = false; on = false; seen = 0;
  raw = new Float32Array(RAW * 8); // base, tip, age, strength
  wait = 0;
  col = new Color3(1, 1, 1); hex = '';
}
const cr = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

/** All sword ribbons live in one dynamic mesh, so any number of blades is one draw call. */
export class Trails {
  private mesh: Mesh; private mat: ShaderMaterial; private t: Trail[] = [];
  private pos = new Float32Array(MAX * SEG * 2 * 3); private col = new Float32Array(MAX * SEG * 2 * 4); private uv = new Float32Array(MAX * SEG * 2 * 2);
  private frame = 0; private time = 0; private dt = 0;
  /** During Twin-Fang the off-hand blade has a colour of its own. */
  twin = false;
  second: readonly [number, number, number] = [0.8, 0.3, 1];
  constructor(scene: Scene) {
    this.mat = new ShaderMaterial('fxTrail', scene, { vertexSource: VS, fragmentSource: FS }, { attributes: ['position', 'color', 'uv'], uniforms: ['viewProjection', 'uTime'], needAlphaBlending: true });
    this.mat.alphaMode = 7; this.mat.backFaceCulling = false; this.mat.disableDepthWrite = true;
    const idx: number[] = [];
    for (let k = 0; k < MAX; k++) { this.t.push(new Trail()); for (let i = 0; i < SEG - 1; i++) { const v = (k * SEG + i) * 2; idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); } }
    this.mesh = fxMesh('fxTrail', scene, this.pos, idx, this.mat, 3);
    this.mesh.setVerticesData('color', this.col, true, 4); this.mesh.setVerticesData('uv', this.uv, true, 2);
    this.mesh.setEnabled(false);
  }
  begin(dt: number): void { this.frame++; this.dt = dt; this.time = (this.time + dt) % 60; }
  feed(e: Entity, view: ActorView): void {
    const a = e.action.name; if (a !== 'skill' && a !== 'attack' && a !== 'dash') return;
    const bl = view.blades(), pt = paintOf(e);
    for (let b = 0; b < bl.length; b++) {
      let tr: Trail | undefined;
      for (const x of this.t) if (x.alive && x.id === e.id && x.blade === b) { tr = x; break; }
      if (!tr) { for (const x of this.t) if (!x.alive) { tr = x; break; } if (!tr) return; tr.alive = true; tr.id = e.id; tr.blade = b; tr.n = 0; }
      const twin = b === 1 && this.twin && e.kind === 'player', key = pt ? pt.who : twin ? 'twin' : bl[b].color; tr.hand = pt ? pt.n + 1 : 0;
      if (tr.hex !== key) { tr.hex = key; tr.col.copyFrom(Color3.FromHexString(bl[b].color)); const m = Math.min(tr.col.r, tr.col.g, tr.col.b) * 0.55; tr.col.r -= m; tr.col.g -= m; tr.col.b -= m; if (pt) tr.col.set(...pt.trail); else if (twin) tr.col.set(...this.second); }
      tr.wait += this.dt; if (tr.seen < this.frame - 1) { tr.n = 0; tr.wait = 0; } // new swing: never bridge from the old one
      tr.seen = this.frame;
      const r = tr.raw, B = bl[b].base, T = bl[b].tip; let v = 0;
      if (tr.n > 0) { const h = tr.head * 8; const dx = T.x + (T.x - B.x) * REACH - r[h + 3], dy = T.y + (T.y - B.y) * REACH - r[h + 4], dz = T.z + (T.z - B.z) * REACH - r[h + 5]; const g = Math.sqrt(dx * dx + dy * dy + dz * dz); if (g < 0.04) continue; v = g / Math.max(0.004, tr.wait); }
      tr.wait = 0; // a blade that is only carried leaves nothing behind
      tr.head = (tr.head + 1) % RAW; const h = tr.head * 8; tr.n = Math.min(RAW, tr.n + 1);
      r[h] = B.x; r[h + 1] = B.y; r[h + 2] = B.z; r[h + 3] = T.x + (T.x - B.x) * REACH; r[h + 4] = T.y + (T.y - B.y) * REACH; r[h + 5] = T.z + (T.z - B.z) * REACH; r[h + 6] = 0; r[h + 7] = Math.max(0, Math.min(1, (v - 3) / 8));
    }
  }
  end(dt: number): void {
    let any = warm.on;
    for (let k = 0; k < MAX; k++) {
      const tr = this.t[k]; const base = k * SEG * 2; if (!tr.alive) continue;
      const r = tr.raw; for (let i = 0; i < tr.n; i++) r[((tr.head - i + RAW) % RAW) * 8 + 6] += dt / LIFE;
      while (tr.n > 0 && r[((tr.head - tr.n + 1 + RAW) % RAW) * 8 + 6] > 1.25) tr.n--;
      if (tr.n < 1 && tr.seen < this.frame - 1) tr.alive = false;
      const cnt = tr.n < 2 ? 0 : (tr.n - 1) * SUB; if (cnt) any = true;
      for (let i = 0; i < SEG; i++) {
        const v = base + i * 2; const j = cnt ? Math.min(i, cnt) : 0; let s = Math.floor(j / SUB); let f = (j % SUB) / SUB;
        if (cnt && s >= tr.n - 1) { s = tr.n - 2; f = 1; }
        const p1 = at(tr, s), p0 = at(tr, Math.max(0, s - 1)), p2 = at(tr, Math.min(tr.n - 1, s + 1)), p3 = at(tr, Math.min(tr.n - 1, s + 2));
        for (let c = 0; c < 3; c++) { this.pos[v * 3 + c] = cnt ? cr(r[p0 + c], r[p1 + c], r[p2 + c], r[p3 + c], f) : 0; this.pos[v * 3 + 3 + c] = cnt ? cr(r[p0 + 3 + c], r[p1 + 3 + c], r[p2 + 3 + c], r[p3 + 3 + c], f) : 0; }
        const age = cnt ? r[p1 + 6] + (r[p2 + 6] - r[p1 + 6]) * f : 1; const al = cnt && i <= cnt ? r[p1 + 7] + (r[p2 + 7] - r[p1 + 7]) * f : 0;
        for (let e = 0; e < 2; e++) { const q = (v + e) * 4; this.col[q] = tr.col.r; this.col[q + 1] = tr.col.g; this.col[q + 2] = tr.col.b; this.col[q + 3] = Math.min(1, al) * 0.99 + tr.hand * 2; this.uv[(v + e) * 2] = age; this.uv[(v + e) * 2 + 1] = e; }
      }
    }
    if (this.mesh.isEnabled(false) !== any) this.mesh.setEnabled(any);
    if (any) { this.mat.setFloat('uTime', this.time); this.mesh.updateVerticesData('position', this.pos, false, false); this.mesh.updateVerticesData('color', this.col); this.mesh.updateVerticesData('uv', this.uv); }
  }
  dispose(): void { this.mesh.dispose(); this.mat.dispose(); }
}
const at = (t: Trail, i: number) => ((t.head - i + RAW) % RAW) * 8;
