import { groundAt } from '../core/height';
import { Color3, Mesh, Scene, ShaderMaterial, Vector3 } from '@babylonjs/core';
import type { ActorView } from '../actors/types';
import { samplePoints } from './body';
import type { DebrisWorld } from './jolt';
import { fxMesh, warm } from './sprites';

const SV = `precision highp float; attribute vec3 position; attribute vec3 normal; attribute vec2 uv; attribute vec4 world0; attribute vec4 world1; attribute vec4 world2; attribute vec4 world3; attribute vec4 shard;
uniform mat4 viewProjection; varying vec3 vN; varying vec3 vW; varying vec2 vU; varying vec4 vC;
void main(){ mat4 w=mat4(world0,world1,world2,world3); vec4 p=w*vec4(position,1.0); vN=mat3(w)*normal; vW=p.xyz; vU=uv; vC=shard; gl_Position=viewProjection*p; }`;
const SF = `precision highp float; varying vec3 vN; varying vec3 vW; varying vec2 vU; varying vec4 vC; uniform vec3 uCam;
void main(){ vec3 n=normalize(vN+vec3(0.0001)), v=normalize(uCam-vW); float nv=abs(dot(n,v)); float f=pow(1.0-nv,2.5); float edge=smoothstep(0.80,0.97,vU.x);
  vec3 h=normalize(v+normalize(vec3(0.55,0.62,0.56))); float sp=pow(abs(dot(n,h)),24.0); float facet=0.5+0.5*sin(vU.y*6.28+n.x*5.0+n.y*4.0);
  vec3 body=vC.rgb*(0.22+0.50*facet)+vec3(0.10,0.10,0.22); vec3 c=body+vC.rgb*f*0.9+mix(vC.rgb,vec3(1.0),0.45)*edge*0.7+vec3(1.0)*sp*0.7;
  float a=clamp(0.42+0.25*facet+f*0.3+edge*0.5+sp,0.0,0.95)*vC.a; gl_FragColor=vec4(c*a,a*0.88); }`;
const F = 20; // pos3 vel3 axis3 angle spin scale3 t life delay body(index + 1) state(0 held, 1 in Jolt, 2 released) ground
/**
 * Death shards: hang, burst, bounce and settle, then dissolve upwards. Up to 300 are Jolt rigid bodies
 * that collide with the floor and each other; the rest, or all of them until Jolt has loaded, use a
 * simple integrator. Three plate shapes, three draws at most.
 */
export class Shards {
  private mat: ShaderMaterial; private sets: { mesh: Mesh; m: Float32Array; c: Float32Array; rgb: Float32Array; d: Float32Array; n: number }[] = [];
  scale = 1; // low quality halves the count
  private jolt: DebrisWorld | null = null; private dead = false; stepMs = 0;
  constructor(scene: Scene, private cap = 420) {
    this.mat = new ShaderMaterial('fxShard', scene, { vertexSource: SV, fragmentSource: SF }, { attributes: ['position', 'normal', 'uv', 'shard'], uniforms: ['viewProjection', 'uCam'], needAlphaBlending: true });
    this.mat.alphaMode = 7; this.mat.backFaceCulling = false; this.mat.disableDepthWrite = true;
    for (const [sides, seed, tall] of [[3, 0.3, 1.5], [4, 1.1, 1.25], [6, 2.4, 1]] as const) {
      const pos: number[] = [], nrm: number[] = [], uv: number[] = [], idx: number[] = [];
      const ring = Array.from({ length: sides }, (_, i) => { const a = (i + 0.35 * Math.sin(seed * 7 + i * 5)) / sides * Math.PI * 2; const r = 0.75 + 0.25 * Math.sin(seed * 11 + i * 3.7); return [Math.cos(a) * r, Math.sin(a) * r * tall]; });
      // Shallow double pyramid per side: flat-shaded facets catch the light as the shard tumbles.
      for (const z of [0.16, -0.16]) for (let i = 0; i < sides; i++) { const a = ring[i], b = ring[(i + 1) % sides]; const k = pos.length / 3;
        pos.push(0, 0, z, a[0], a[1], 0, b[0], b[1], 0); const ux = a[0], uy = a[1], vx = b[0], vy = b[1]; let nx = uy * -z - -z * vy, ny = -z * vx - ux * -z, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) * Math.sign(nz * z) || 1; nx /= l; ny /= l; nz /= l;
        for (let q = 0; q < 3; q++) nrm.push(nx, ny, nz); uv.push(0, i / sides, 1, i / sides, 1, i / sides); idx.push(k, k + 1, k + 2); }
      const mesh = fxMesh('fxShard' + sides, scene, pos, idx, this.mat, 2); mesh.setVerticesData('normal', nrm); mesh.setVerticesData('uv', uv);
      const m = new Float32Array(cap * 16), c = new Float32Array(cap * 4); mesh.thinInstanceSetBuffer('matrix', m, 16, false); mesh.thinInstanceSetBuffer('shard', c, 4, false); mesh.setEnabled(false);
      this.sets.push({ mesh, m, c, rgb: new Float32Array(cap * 3), d: new Float32Array(cap * F), n: 0 });
    }
  }
  /** Fetches the physics module in the background. Failure is fine: the simple integrator stays in charge. */
  async loadPhysics(): Promise<boolean> {
    try { const { DebrisWorld } = await import('./jolt'); const w = await DebrisWorld.load(); if (this.dead) { w.dispose(); return false; } this.jolt = w; return true; } catch (e) { console.info('Crystal physics unavailable, using the simple integrator.', e); return false; }
  }
  get physicsReady(): boolean { return !!this.jolt; }
  burst(view: ActorView, count: number, col: Color3, alt: Color3, size: number, cx: number, cz: number, power: number, kx: number, kz: number): void {
    let i = 0; const gy = groundAt(cx, cz), h = view.height * 0.5 + gy; const n = Math.round(count * this.scale);
    samplePoints(view, n, (x, y, z, nx, ny, nz, c) => {
      const s = this.sets[i++ % 3]; if (s.n >= this.cap) return; const o = s.n * F, d = s.d, j = s.n * 3; s.n++; const R = Math.random;
      const dx = x - cx, dy = y - h, dz = z - cz, l = Math.hypot(dx, dy, dz) + 0.2; const v = power * (0.5 + R() * R() * 1.6); const L = Math.hypot(nx, ny, nz) + 0.001;
      d[o] = x; d[o + 1] = Math.max(gy + 0.05, y); d[o + 19] = gy; d[o + 2] = z; d[o + 3] = (dx / l + nx / L * 0.5) * v + kx * power * (0.35 + R() * 0.5); d[o + 4] = (dy / l * 0.6 + 0.55 + R() * 0.6) * v; d[o + 5] = (dz / l + nz / L * 0.5) * v + kz * power * (0.35 + R() * 0.5);
      const ax = R() - 0.5, ay = R() - 0.5, az = R() - 0.5, al = Math.hypot(ax, ay, az) + 0.001; d[o + 6] = ax / al; d[o + 7] = ay / al; d[o + 8] = az / al; d[o + 9] = R() * 6; d[o + 10] = (R() - 0.5) * 16;
      const q = size * (0.45 + R() ** 3 * 1.9); d[o + 11] = q * (0.6 + R() * 0.7); d[o + 12] = q * (0.8 + R() * 0.7); d[o + 13] = q;
      const b = this.jolt && (i % 2 || q > size) ? this.jolt.claim(q * 0.75) : -1; if (b >= 0) { const k = this.jolt!.sizeOf(b) / 0.75 / q; d[o + 11] *= k; d[o + 12] *= k; d[o + 13] *= k; } d[o + 17] = b + 1; d[o + 18] = 0;
      d[o + 14] = 0; d[o + 15] = (b >= 0 ? 2.6 : 1.9) + R() * 1.4; d[o + 16] = 0.20 + 0.14 * ((y - gy) / (view.height + 0.01)) + R() * 0.05;
      const m = R() * 0.8, t = 0.25; s.rgb[j] = (col.r + (alt.r - col.r) * m) * (1 - t) + c.r * t; s.rgb[j + 1] = (col.g + (alt.g - col.g) * m) * (1 - t) + c.g * t; s.rgb[j + 2] = (col.b + (alt.b - col.b) * m) * (1 - t) + c.b * t;
    });
  }
  update(dt: number, cam: Vector3): void {
    let any = false; const J = this.jolt; if (J) { const t0 = performance.now(); J.step(dt); this.stepMs = performance.now() - t0; }
    for (const s of this.sets) {
      const d = s.d, m = s.m;
      for (let i = 0; i < s.n;) {
        const o = i * F; const t = (d[o + 14] += dt); const life = d[o + 15], hang = d[o + 16];
        if (t >= life) { if (J && d[o + 17]) J.release(d[o + 17] - 1, d[o + 18] === 1); s.n--; if (i !== s.n) { d.copyWithin(o, s.n * F, s.n * F + F); s.rgb.copyWithin(i * 3, s.n * 3, s.n * 3 + 3); } continue; }
        const lift = t > life * 0.66;
        if (t < hang) { const e = dt * 0.12; d[o] += d[o + 3] * e; d[o + 1] += d[o + 4] * e; d[o + 2] += d[o + 5] * e; d[o + 9] += d[o + 10] * dt * 0.05; }
        else if (J && d[o + 17] && !lift) {
          const b = d[o + 17] - 1; if (d[o + 18] === 0) { const h = Math.sin(d[o + 9] / 2), w = d[o + 10] * 0.6; d[o + 18] = 1; J.launch(b, d[o], Math.max(d[o + 1] - d[o + 19], 0.08), d[o + 2], d[o + 6] * h, d[o + 7] * h, d[o + 8] * h, Math.cos(d[o + 9] / 2), d[o + 3], d[o + 4], d[o + 5], d[o + 6] * w, d[o + 7] * w, d[o + 8] * w); }
          J.read(b); const r = J.out; d[o] = r[0]; d[o + 1] = r[1] + d[o + 19]; d[o + 2] = r[2]; const c = Math.min(1, Math.max(-1, r[6])), sn = Math.sqrt(1 - c * c);
          d[o + 9] = 2 * Math.acos(c); if (sn > 1e-4) { d[o + 6] = r[3] / sn; d[o + 7] = r[4] / sn; d[o + 8] = r[5] / sn; }
        } else {
          if (d[o + 18] === 1) { J?.release(d[o + 17] - 1, true); d[o + 17] = 0; d[o + 18] = 2; d[o + 3] = d[o + 4] = d[o + 5] = 0; d[o + 10] = 1.5; }
          const dr = 1 - Math.min(0.9, (lift ? 2.6 : 0.9) * dt); d[o + 3] *= dr; d[o + 4] = d[o + 4] * (lift ? dr : 1) + (lift ? 2.4 + (i % 7) * 0.5 : -11) * dt; d[o + 5] *= dr;
          d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt; d[o + 9] += d[o + 10] * dt * (lift ? 0.35 : 1);
          if (d[o + 1] < d[o + 19] + 0.06) { d[o + 1] = d[o + 19] + 0.06; if (d[o + 4] < 0) { d[o + 4] *= -0.42; d[o + 3] *= 0.7; d[o + 5] *= 0.7; d[o + 10] *= 0.6; } }
        }
        const u = t / life, k = u > 0.6 ? 1 - ((u - 0.6) / 0.4) ** 2 : Math.min(1, 0.4 + t * 14 + 0.3); const a = d[o + 9], c = Math.cos(a), sn = Math.sin(a), v = 1 - c, x = d[o + 6], y = d[o + 7], z = d[o + 8], sx = d[o + 11] * k, sy = d[o + 12] * k, sz = d[o + 13] * k, q = i * 16;
        m[q] = (x * x * v + c) * sx; m[q + 1] = (x * y * v + z * sn) * sx; m[q + 2] = (x * z * v - y * sn) * sx; m[q + 3] = 0;
        m[q + 4] = (x * y * v - z * sn) * sy; m[q + 5] = (y * y * v + c) * sy; m[q + 6] = (y * z * v + x * sn) * sy; m[q + 7] = 0;
        m[q + 8] = (x * z * v + y * sn) * sz; m[q + 9] = (y * z * v - x * sn) * sz; m[q + 10] = (z * z * v + c) * sz; m[q + 11] = 0;
        m[q + 12] = d[o]; m[q + 13] = d[o + 1]; m[q + 14] = d[o + 2]; m[q + 15] = 1;
        const g = 1 + Math.max(0, u - 0.55) * 2.2; s.c[i * 4] = s.rgb[i * 3] * g; s.c[i * 4 + 1] = s.rgb[i * 3 + 1] * g; s.c[i * 4 + 2] = s.rgb[i * 3 + 2] * g; s.c[i * 4 + 3] = u > 0.7 ? (1 - u) / 0.3 : 1; i++;
      }
      const on = s.n > 0 || warm.on; any ||= on; if (s.mesh.isEnabled(false) !== on) s.mesh.setEnabled(on);
      if (on) { s.mesh.thinInstanceCount = Math.max(1, s.n); s.mesh.thinInstanceBufferUpdated('matrix'); s.mesh.thinInstanceBufferUpdated('shard'); }
    }
    if (any) this.mat.setVector3('uCam', cam);
  }
  dispose(): void { this.dead = true; this.jolt?.dispose(); this.jolt = null; for (const s of this.sets) s.mesh.dispose(); this.mat.dispose(); }
}
