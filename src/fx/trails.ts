import { Color3, Mesh, Scene, ShaderMaterial } from '@babylonjs/core';
import type { ActorView } from '../actors/types';
import type { Entity } from '../core/types';
import { fxMesh, warm } from './sprites';

const RAW = 26, SUB = 5, SEG = RAW * SUB, MAX = 6, REACH = 0.22, LIFE = 0.36;
const VS = `precision highp float; attribute vec3 position; attribute vec4 color; attribute vec2 uv; uniform mat4 viewProjection; varying vec4 vC; varying vec2 vU;
void main(){ vC=color; vU=uv; gl_Position=viewProjection*vec4(position,1.0); }`;
// uv.x = age 0..1, uv.y = 0 at the hilt, 1 at the tip. Bright lip at the tip edge, fine filaments behind it.
const FS = `precision highp float; varying vec4 vC; varying vec2 vU;
void main(){ float age=clamp(vU.x,0.0,1.0), v=vU.y; float cut=mix(0.10,0.86,pow(age,0.7)); float body=smoothstep(cut,1.0,v);
  float lip=smoothstep(0.80,0.95,v)*smoothstep(1.0,0.975,v); float fil=pow(0.5+0.5*sin(v*46.0+age*3.0),8.0)*body*0.55;
  float fade=pow(1.0-age,1.35)*vC.a; float a=(body*body*0.55+lip+fil)*fade; float hot=clamp(lip*(1.0-age*0.55)+body*body*body*(1.0-age)*0.5,0.0,1.0);
  float g1=smoothstep(0.020,0.0,abs(v-(0.55+0.16*sin(age*4.0))))+smoothstep(0.014,0.0,abs(v-(0.36+0.22*age))); g1*=smoothstep(0.0,0.15,age)*pow(1.0-age,0.8)*vC.a;
  vec3 c=mix(vC.rgb,vec3(1.0),hot*0.62); gl_FragColor=vec4(c*a*1.45+vec3(1.0,0.72,0.32)*g1*0.95,clamp(a*0.70+g1*0.6,0.0,0.92)); }`;

class Trail {
  id = -1; blade = 0; n = 0; head = 0; alive = false; on = false; seen = 0;
  raw = new Float32Array(RAW * 7); // base, tip, age
  col = new Color3(1, 1, 1); hex = '';
}
const cr = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

/** All sword ribbons live in one dynamic mesh, so any number of blades is one draw call. */
export class Trails {
  private mesh: Mesh; private mat: ShaderMaterial; private t: Trail[] = [];
  private pos = new Float32Array(MAX * SEG * 2 * 3); private col = new Float32Array(MAX * SEG * 2 * 4); private uv = new Float32Array(MAX * SEG * 2 * 2);
  private frame = 0;
  constructor(scene: Scene) {
    this.mat = new ShaderMaterial('fxTrail', scene, { vertexSource: VS, fragmentSource: FS }, { attributes: ['position', 'color', 'uv'], uniforms: ['viewProjection'], needAlphaBlending: true });
    this.mat.alphaMode = 7; this.mat.backFaceCulling = false; this.mat.disableDepthWrite = true;
    const idx: number[] = [];
    for (let k = 0; k < MAX; k++) { this.t.push(new Trail()); for (let i = 0; i < SEG - 1; i++) { const v = (k * SEG + i) * 2; idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); } }
    this.mesh = fxMesh('fxTrail', scene, this.pos, idx, this.mat, 3);
    this.mesh.setVerticesData('color', this.col, true, 4); this.mesh.setVerticesData('uv', this.uv, true, 2);
    this.mesh.setEnabled(false);
  }
  begin(): void { this.frame++; }
  feed(e: Entity, view: ActorView): void {
    const a = e.action.name; if (a !== 'skill' && a !== 'attack' && a !== 'dash') return;
    const bl = view.blades();
    for (let b = 0; b < bl.length; b++) {
      let tr: Trail | undefined;
      for (const x of this.t) if (x.alive && x.id === e.id && x.blade === b) { tr = x; break; }
      if (!tr) { for (const x of this.t) if (!x.alive) { tr = x; break; } if (!tr) return; tr.alive = true; tr.id = e.id; tr.blade = b; tr.n = 0; }
      if (tr.hex !== bl[b].color) { tr.hex = bl[b].color; tr.col.copyFrom(Color3.FromHexString(tr.hex)); const m = Math.min(tr.col.r, tr.col.g, tr.col.b) * 0.55; tr.col.r -= m; tr.col.g -= m; tr.col.b -= m; }
      if (tr.seen < this.frame - 1) tr.n = 0; // new swing: never bridge from the old one
      tr.seen = this.frame;
      const r = tr.raw, B = bl[b].base, T = bl[b].tip;
      if (tr.n > 0) { const h = tr.head * 7; const dx = T.x + (T.x - B.x) * REACH - r[h + 3], dy = T.y + (T.y - B.y) * REACH - r[h + 4], dz = T.z + (T.z - B.z) * REACH - r[h + 5]; if (dx * dx + dy * dy + dz * dz < 0.0016) continue; }
      tr.head = (tr.head + 1) % RAW; const h = tr.head * 7; tr.n = Math.min(RAW, tr.n + 1);
      r[h] = B.x; r[h + 1] = B.y; r[h + 2] = B.z; r[h + 3] = T.x + (T.x - B.x) * REACH; r[h + 4] = T.y + (T.y - B.y) * REACH; r[h + 5] = T.z + (T.z - B.z) * REACH; r[h + 6] = 0;
    }
  }
  end(dt: number): void {
    let any = warm.on;
    for (let k = 0; k < MAX; k++) {
      const tr = this.t[k]; const base = k * SEG * 2; if (!tr.alive) continue;
      const r = tr.raw; for (let i = 0; i < tr.n; i++) r[((tr.head - i + RAW) % RAW) * 7 + 6] += dt / LIFE;
      while (tr.n > 0 && r[((tr.head - tr.n + 1 + RAW) % RAW) * 7 + 6] > 1.25) tr.n--;
      if (tr.n < 1 && tr.seen < this.frame - 1) tr.alive = false;
      const cnt = tr.n < 2 ? 0 : (tr.n - 1) * SUB; if (cnt) any = true;
      for (let i = 0; i < SEG; i++) {
        const v = base + i * 2; const j = cnt ? Math.min(i, cnt) : 0; let s = Math.floor(j / SUB); let f = (j % SUB) / SUB;
        if (cnt && s >= tr.n - 1) { s = tr.n - 2; f = 1; }
        const p1 = at(tr, s), p0 = at(tr, Math.max(0, s - 1)), p2 = at(tr, Math.min(tr.n - 1, s + 1)), p3 = at(tr, Math.min(tr.n - 1, s + 2));
        for (let c = 0; c < 3; c++) { this.pos[v * 3 + c] = cnt ? cr(r[p0 + c], r[p1 + c], r[p2 + c], r[p3 + c], f) : 0; this.pos[v * 3 + 3 + c] = cnt ? cr(r[p0 + 3 + c], r[p1 + 3 + c], r[p2 + 3 + c], r[p3 + 3 + c], f) : 0; }
        const age = cnt ? r[p1 + 6] + (r[p2 + 6] - r[p1 + 6]) * f : 1; const al = cnt && i <= cnt ? 1 : 0;
        for (let e = 0; e < 2; e++) { const q = (v + e) * 4; this.col[q] = tr.col.r; this.col[q + 1] = tr.col.g; this.col[q + 2] = tr.col.b; this.col[q + 3] = al; this.uv[(v + e) * 2] = age; this.uv[(v + e) * 2 + 1] = e; }
      }
    }
    if (this.mesh.isEnabled(false) !== any) this.mesh.setEnabled(any);
    if (any) { this.mesh.updateVerticesData('position', this.pos, false, false); this.mesh.updateVerticesData('color', this.col); this.mesh.updateVerticesData('uv', this.uv); }
  }
  dispose(): void { this.mesh.dispose(); this.mat.dispose(); }
}
const at = (t: Trail, i: number) => ((t.head - i + RAW) % RAW) * 7;
