import { AbstractMesh, Color3, Mesh, Scene, ShaderMaterial, Vector3, Vector4, VertexData } from '@babylonjs/core';
import type { ActorView } from '../actors/types';
import { fxMesh, warm } from './sprites';

interface Geo { pos: ArrayLike<number>; nrm: ArrayLike<number> | null; idx: ArrayLike<number>; mi: ArrayLike<number> | null; mw: ArrayLike<number> | null; n: number; span: number }
const cache = new WeakMap<AbstractMesh, Geo | null>();
/** Geometry is read back once per mesh and kept; only transforms change afterwards. */
function geo(m: AbstractMesh): Geo | null {
  let g = cache.get(m); if (g !== undefined) return g;
  const pos = m.getVerticesData('position'); const idx = m.getIndices(); g = null;
  if (pos && idx && idx.length) { const e = m.getBoundingInfo().boundingBox.extendSizeWorld; g = { pos, nrm: m.getVerticesData('normal'), idx, mi: m.getVerticesData('matricesIndices'), mw: m.getVerticesData('matricesWeights'), n: pos.length / 3, span: Math.max(0.01, e.length()) }; }
  cache.set(m, g); return g;
}
const visible = (m: AbstractMesh) => !m.isDisposed() && m.isEnabled() && m.isVisible && m.visibility > 0.05;
const P = new Float32Array(6);
/** World position and normal of one vertex, with bone skinning when the mesh has it. */
function vertex(m: AbstractMesh, g: Geo, i: number, w: ArrayLike<number>, bones: Float32Array | null): void {
  let x = g.pos[i * 3], y = g.pos[i * 3 + 1], z = g.pos[i * 3 + 2]; let nx = g.nrm ? g.nrm[i * 3] : 0, ny = g.nrm ? g.nrm[i * 3 + 1] : 1, nz = g.nrm ? g.nrm[i * 3 + 2] : 0;
  if (bones && g.mi && g.mw) {
    let a = 0, b = 0, c = 0, d = 0, e = 0, f = 0;
    for (let k = 0; k < 4; k++) { const wt = g.mw[i * 4 + k]; if (!wt) continue; const o = g.mi[i * 4 + k] * 16;
      a += wt * (x * bones[o] + y * bones[o + 4] + z * bones[o + 8] + bones[o + 12]); b += wt * (x * bones[o + 1] + y * bones[o + 5] + z * bones[o + 9] + bones[o + 13]); c += wt * (x * bones[o + 2] + y * bones[o + 6] + z * bones[o + 10] + bones[o + 14]);
      d += wt * (nx * bones[o] + ny * bones[o + 4] + nz * bones[o + 8]); e += wt * (nx * bones[o + 1] + ny * bones[o + 5] + nz * bones[o + 9]); f += wt * (nx * bones[o + 2] + ny * bones[o + 6] + nz * bones[o + 10]); }
    x = a; y = b; z = c; nx = d; ny = e; nz = f;
  }
  P[0] = x * w[0] + y * w[4] + z * w[8] + w[12]; P[1] = x * w[1] + y * w[5] + z * w[9] + w[13]; P[2] = x * w[2] + y * w[6] + z * w[10] + w[14];
  P[3] = nx * w[0] + ny * w[4] + nz * w[8]; P[4] = nx * w[1] + ny * w[5] + nz * w[9]; P[5] = nx * w[2] + ny * w[6] + nz * w[10];
}
const bonesOf = (m: AbstractMesh) => { const s = m.skeleton; return s ? (s.getTransformMatrices(m) as Float32Array) : null; };
const grey = new Color3(0.6, 0.6, 0.65);
/** Scatter n surface points over the posed body, weighted by part size so thin blades do not hog them. Calls back with P. */
export function samplePoints(view: ActorView, n: number, put: (x: number, y: number, z: number, nx: number, ny: number, nz: number, c: Color3) => void): number {
  let total = 0; for (const m of view.meshes) { const g = visible(m) ? geo(m) : null; if (g) total += g.span ** 1.6; }
  if (!total) return 0; let done = 0;
  for (const m of view.meshes) {
    const g = visible(m) ? geo(m) : null; if (!g) continue; const w = m.computeWorldMatrix(true).asArray(); const b = bonesOf(m);
    const c = (m.material as any)?.diffuseColor ?? grey; const k = Math.max(1, Math.round(n * g.span ** 1.6 / total)); const tris = g.idx.length / 3;
    for (let i = 0; i < k && done < n; i++, done++) {
      const t = Math.floor(Math.random() * tris) * 3; let x = 0, y = 0, z = 0, u = Math.random(), v = Math.random(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
      vertex(m, g, g.idx[t], w, b); x += P[0] * (1 - u - v); y += P[1] * (1 - u - v); z += P[2] * (1 - u - v); const nx = P[3], ny = P[4], nz = P[5];
      vertex(m, g, g.idx[t + 1], w, b); x += P[0] * u; y += P[1] * u; z += P[2] * u; vertex(m, g, g.idx[t + 2], w, b); x += P[0] * v; y += P[1] * v; z += P[2] * v;
      put(x, y, z, nx, ny, nz, c);
    }
  }
  return done;
}

const GV = `precision highp float; attribute vec3 position; attribute vec3 normal; uniform mat4 viewProjection; uniform vec3 uCam; varying float vF; varying float vY; varying vec3 vW;
void main(){ vec3 n=normalize(normal+vec3(0.0001)); vF=1.0-abs(dot(n,normalize(uCam-position))); vY=position.y; vW=position; gl_Position=viewProjection*vec4(position,1.0); }`;
const GF = `precision highp float; varying float vF; varying float vY; varying vec3 vW; uniform vec4 uCol; uniform vec3 uCam; uniform float uGlass;
void main(){ if(uGlass>0.5){ // the body as cut glass: facets on a coarse lattice, lit edges
    vec3 fn=normalize(cross(dFdx(vW),dFdy(vW))+vec3(0.00001)); vec3 v=normalize(uCam-vW); vec3 g=vW*3.6+0.35*sin(vW.yzx*4.0); vec3 c0=floor(g), f=fract(g); float e=min(min(min(f.x,1.0-f.x),min(f.y,1.0-f.y)),min(f.z,1.0-f.z)); float h=fract(sin(dot(c0,vec3(12.99,78.23,37.72)))*43758.5);
    float nv=abs(dot(fn,v)); float rim=pow(1.0-min(vF,1.0),0.0)*vF*vF; float ed=smoothstep(0.09,0.0,e); vec3 c=uCol.rgb*(0.22+0.55*h+0.35*nv)+mix(uCol.rgb,vec3(1.0),0.6)*(rim*0.9+ed*0.55); float a=clamp(0.42+0.3*h+rim*0.5+ed*0.3,0.0,0.95)*uCol.a; gl_FragColor=vec4(c*a,a*0.9); return; }
  float a=(0.10+0.90*vF*vF)*uCol.a*(0.75+0.25*step(0.5,fract(vY*18.0))); gl_FragColor=vec4(uCol.rgb*a*1.3,a*0.45); }`;
const GMAX = 80000;
interface Ghost { mesh: Mesh; mat: ShaderMaterial; pos: Float32Array; nrm: Float32Array; owner: ActorView | null; t: number; life: number; r: number; g: number; b: number; glass: boolean }
/** Baked pose copies for the dodge afterimage and the partner's switch dash. */
export class Ghosts {
  private g: Ghost[] = []; private next = 0;
  constructor(private scene: Scene, count = 4) {
    for (let i = 0; i < count; i++) {
      const mat = new ShaderMaterial('fxGhost' + i, scene, { vertexSource: GV, fragmentSource: GF }, { attributes: ['position', 'normal'], uniforms: ['viewProjection', 'uCam', 'uCol', 'uGlass'], needAlphaBlending: true });
      mat.alphaMode = 7; mat.disableDepthWrite = true; const mesh = fxMesh('fxGhost' + i, scene, [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 1, 2], mat, 1); mesh.setEnabled(true); mat.setVector4('uCol', new Vector4(0, 0, 0, 0)); mat.setFloat('uGlass', 0);
      this.g.push({ mesh, mat, pos: new Float32Array(0), nrm: new Float32Array(0), owner: null, t: 1, life: 1, r: 1, g: 1, b: 1, glass: false });
    }
  }
  bake(view: ActorView, r: number, g: number, b: number, life = 0.32, glass = false): void {
    const q = this.g[this.next]; this.next = (this.next + 1) % this.g.length;
    if (q.owner !== view) this.build(q, view);
    if (!q.pos.length) return; let o = 0;
    for (const m of view.meshes) { const ge = geo(m); if (!ge || o + ge.n * 3 > q.pos.length) continue; const on = visible(m); const w = m.computeWorldMatrix().asArray(); const bn = on ? bonesOf(m) : null;
      for (let i = 0; i < ge.n; i++, o += 3) { if (on) { vertex(m, ge, i, w, bn); q.pos[o] = P[0]; q.pos[o + 1] = P[1]; q.pos[o + 2] = P[2]; q.nrm[o] = P[3]; q.nrm[o + 1] = P[4]; q.nrm[o + 2] = P[5]; } else { q.pos[o] = q.pos[o + 2] = 0; q.pos[o + 1] = -50; } } }
    q.mesh.updateVerticesData('position', q.pos, false, false); q.mesh.updateVerticesData('normal', q.nrm, false, false);
    q.t = 0; q.life = life; q.glass = glass; q.mat.setFloat('uGlass', glass ? 1 : 0); q.mat.disableDepthWrite = !glass; q.r = r; q.g = g; q.b = b; q.mesh.setEnabled(true);
  }
  private build(q: Ghost, view: ActorView): void {
    q.owner = view; const idx: number[] = []; let n = 0;
    for (const m of view.meshes) { const ge = geo(m); if (!ge || n + ge.n > GMAX) continue; for (let i = 0; i < ge.idx.length; i++) idx.push(ge.idx[i] + n); n += ge.n; }
    q.pos = new Float32Array(n * 3); q.nrm = new Float32Array(n * 3); const vd = new VertexData(); vd.positions = q.pos; vd.normals = q.nrm; vd.indices = idx; vd.applyToMesh(q.mesh, true);
  }
  update(dt: number, cam: Vector3, col: Vector4): void {
    for (const q of this.g) { if (!q.mesh.isEnabled(false)) continue; q.t += dt; const u = q.t / q.life; if (u >= 1) { if (warm.on) continue; q.mesh.setEnabled(false); continue; }
      col.set(q.r, q.g, q.b, q.glass ? Math.min(1, u * 9, (1 - u) * 5) : (1 - u) * 0.85); q.mat.setVector4('uCol', col); q.mat.setVector3('uCam', cam); }
  }
  dispose(): void { for (const q of this.g) { q.mesh.dispose(); q.mat.dispose(); } }
}
