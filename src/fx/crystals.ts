import { groundAt } from '../core/height';
import { Mesh, Scene, ShaderMaterial, Vector3 } from '@babylonjs/core';
import type { Pickup } from '../core/types';
import { fxMesh, K, Sprites, warm } from './sprites';
const VS = `precision highp float; attribute vec3 position; attribute vec3 normal; attribute vec2 uv; attribute vec4 world0; attribute vec4 world1; attribute vec4 world2; attribute vec4 world3;
uniform mat4 viewProjection; varying vec3 vN; varying vec3 vW; varying float vB; varying float vY; void main(){ mat4 w=mat4(world0,world1,world2,world3); vec4 p=w*vec4(position,1.0); vN=mat3(w)*normal; vW=p.xyz; vB=uv.x; vY=position.y; gl_Position=viewProjection*p; }`;
const FS = `precision highp float; varying vec3 vN; varying vec3 vW; varying float vB; varying float vY; uniform vec3 uCam; uniform vec3 uCol; uniform float uTime;
void main(){ vec3 n=normalize(vN), v=normalize(uCam-vW); float nv=abs(dot(n,v)); float up=n.y*0.5+0.5; vec3 h=normalize(v+normalize(vec3(0.55,0.62,0.56))); float sp=pow(max(dot(n,h),0.0),40.0);
  if(vB>0.5){ vec3 c=mix(vec3(0.24,0.16,0.10),vec3(0.86,0.66,0.38),up)+sp*0.8; gl_FragColor=vec4(c,1.0); return; }
  float f=pow(1.0-nv,2.0); float band=0.5+0.5*sin(vY*7.0-uTime*2.0); vec3 c=uCol*(0.35+0.55*up+0.22*band)+mix(uCol,vec3(1.0),0.6)*f*0.8+sp; float a=0.72+0.28*max(f,sp); gl_FragColor=vec4(c*a,a); }`;
type Part = { p: number[]; n: number[]; u: number[]; i: number[] };
/** Flat-shaded spindle: a pointed crystal along `dir` with its waist at `w`. */
function spindle(o: Part, at: number[], dir: number[], len: number, r: number, w: number, sides = 6): void {
  const d = new Vector3(dir[0], dir[1], dir[2]).normalize(), s = Vector3.Cross(d, Math.abs(d.y) > 0.9 ? Vector3.Right() : Vector3.Up()).normalize(), t = Vector3.Cross(d, s); const O = new Vector3(at[0], at[1], at[2]);
  const ring = (i: number) => { const a = i / sides * Math.PI * 2; return O.add(d.scale(len * w)).add(s.scale(Math.cos(a) * r)).add(t.scale(Math.sin(a) * r)); }; const tip = O.add(d.scale(len));
  for (let i = 0; i < sides; i++) for (const e of [tip, O]) { const a = ring(i), b = ring(i + 1); let n = Vector3.Cross(b.subtract(a), e.subtract(a)).normalize(); if (Vector3.Dot(n, a.add(b).scale(0.5).subtract(O.add(d.scale(len * w)))) < 0) n = n.scale(-1); const k = o.p.length / 3; for (const q of [a, b, e]) { o.p.push(q.x, q.y, q.z); o.n.push(n.x, n.y, n.z); o.u.push(0, 0); } o.i.push(k, k + 1, k + 2); }
}
function band(o: Part, R: number, r: number, y: number, tilt: number): void { const A = 36, B = 8, k = o.p.length / 3; for (let i = 0; i <= A; i++) for (let j = 0; j <= B; j++) { const a = i / A * 6.28319, b = j / B * 6.28319, x = Math.cos(b), h = Math.sin(b); const px = (R + r * x) * Math.cos(a), pz = (R + r * x) * Math.sin(a), py = r * h, c = Math.cos(tilt), s = Math.sin(tilt), nx = x * Math.cos(a), nz = x * Math.sin(a); o.p.push(px * c - py * s, px * s + py * c + y, pz); o.n.push(nx * c - h * s, nx * s + h * c, nz); o.u.push(1, 0); if (i < A && j < B) { const q = k + i * (B + 1) + j; o.i.push(q, q + 1, q + B + 1, q + 1, q + B + 2, q + B + 1); } } }
/** Collectible crystals: a green sprouting bud heals, a blue double spike in a tilted brass ring carries you back to the gate. */
export class Crystals {
  private kinds: Record<'heal' | 'warp', { mesh: Mesh; mat: ShaderMaterial; m: Float32Array }>;
  constructor(scene: Scene) {
    const make = (name: string, col: Vector3, build: (o: Part) => void) => {
      const o: Part = { p: [], n: [], u: [], i: [] }; build(o); const mat = new ShaderMaterial(name, scene, { vertexSource: VS, fragmentSource: FS }, { attributes: ['position', 'normal', 'uv'], uniforms: ['viewProjection', 'uCam', 'uCol', 'uTime'], needAlphaBlending: true });
      mat.alphaMode = 7; mat.backFaceCulling = false; mat.forceDepthWrite = true; mat.setVector3('uCol', col); const mesh = fxMesh(name, scene, o.p, o.i, mat, 1); mesh.setVerticesData('normal', o.n); mesh.setVerticesData('uv', o.u);
      const m = new Float32Array(16 * 16); mesh.thinInstanceSetBuffer('matrix', m, 16, false); mesh.setEnabled(false); return { mesh, mat, m };
    };
    this.kinds = {
      heal: make('fxHeal', new Vector3(0.25, 0.95, 0.5), (o) => { spindle(o, [0, 0, 0], [0, 1, 0], 0.62, 0.12, 0.42); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4; spindle(o, [Math.cos(a) * 0.05, 0.02, Math.sin(a) * 0.05], [Math.cos(a) * 0.75, 1, Math.sin(a) * 0.75], 0.36, 0.07, 0.5, 5); } }),
      warp: make('fxWarp', new Vector3(0.25, 0.62, 1), (o) => { spindle(o, [0, 0.42, 0], [0, 1, 0], 0.4, 0.13, 0.3); spindle(o, [0, 0.38, 0], [0, -1, 0], 0.28, 0.1, 0.3); band(o, 0.27, 0.018, 0.4, 0.42); band(o, 0.15, 0.03, 0.04, 0); }),
    };
  }
  update(list: Pickup[] | undefined, time: number, cam: Vector3, sp: Sprites): void {
    for (const kind of ['heal', 'warp'] as const) {
      const q = this.kinds[kind]; let n = 0;
      if (list) for (const p of list) { if (p.taken || p.kind !== kind || n >= 16) continue; const o = n++ * 16, a = time * 0.9 + p.id, c = Math.cos(a), s = Math.sin(a), y = 0.42 + 0.09 * Math.sin(time * 2 + p.id * 1.7), k = 1.15; const m = q.m; m.fill(0, o, o + 16); m[o] = c * k; m[o + 2] = -s * k; m[o + 5] = k; m[o + 8] = s * k; m[o + 10] = c * k; m[o + 12] = p.x; m[o + 13] = y; m[o + 14] = p.z; m[o + 15] = 1;
        const heal = kind === 'heal'; sp.draw(K.soft, p.x, y + 0.4, p.z, 0.85, heal ? 0.25 : 0.25, heal ? 0.95 : 0.6, heal ? 0.5 : 1, 0.32 + 0.08 * Math.sin(time * 3 + p.id), 1.1); const u = (time * 0.4 + p.id * 0.37) % 1; sp.draw(K.star, p.x + Math.cos(a * 1.7) * 0.3, y + u * 1.1, p.z + Math.sin(a * 1.7) * 0.3, 0.09, 0.9, 1, 1, Math.sin(u * 3.14), 1.6); }
      const on = n > 0 || warm.on; if (q.mesh.isEnabled(false) !== on) q.mesh.setEnabled(on); if (on) { q.mat.setVector3('uCam', cam); q.mat.setFloat('uTime', time); q.mesh.thinInstanceCount = Math.max(1, n); q.mesh.thinInstanceBufferUpdated('matrix'); }
    }
  }
  dispose(): void { for (const q of Object.values(this.kinds)) { q.mesh.dispose(); q.mat.dispose(); } }
}
