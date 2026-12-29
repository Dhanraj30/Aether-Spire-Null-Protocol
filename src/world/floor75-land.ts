import { type BaseTexture, Material, MaterialDefines, MaterialPluginBase, Mesh, type Scene, type SubMesh, type AbstractEngine, UniformBuffer, VertexData } from '@babylonjs/core';
import { FLOORS, LAYOUT } from '../core/data';
import { clamp, hex, lerp, mix3, noise, smooth, type Lamp, type RGB } from './floor22geo';

/**
 * The Unlit Cloister, floor 75: shape of the ground. One grid is the only truth: the mesh is drawn from it and
 * heightAt() reads the same triangles, so feet and stone always agree.
 */
const F = FLOORS[75];
export const WILDS = F.wilds, CAMPS = F.camps, TOWN75 = F.village, CAVE = F.cave;
/** Outer face of the nave's west wall. East of this line the ground is exactly 0. */
export const WEST = -20.4;
/** Unit vector out of the cave mouth, and its right hand. */
export const OUT = { x: Math.sin(CAVE.yaw), z: Math.cos(CAVE.yaw) }, SIDE = { x: Math.cos(CAVE.yaw), z: -Math.sin(CAVE.yaw) };
/** The masonry face stands this far behind the point where the player goes down. */
export const FACE = 2.5;

type Pt = readonly [number, number];
const MAIN: Pt[] = [[-10, -42.4], [-20, -41.9], [-26, -44], [-32, -46], [-39, -48], [-46, -55.5], [-52, -64], [-60, -65.5], [-66, -65], [-73, -62.6], [-77, -62.4]];
const PATHS: { p: Pt[]; w: number }[] = [
  { p: MAIN, w: 1.7 }, { p: [[-52, -64], [-51, -75], [-49.6, -86], [-51, -98]], w: 1.4 },
  { p: [[-80, -64], [-80.8, -76], [-80.5, -86], [CAVE.x + OUT.x * 3, CAVE.z + OUT.z * 3], [CAVE.x - OUT.x * 2, CAVE.z - OUT.z * 2]], w: 1.9 },
  { p: [[-25, -44], [-24.2, -48], [-24, -53]], w: 0.8 }, { p: [[-39, -48], [-43, -43.5], [-46, -39.8]], w: 0.9 }, { p: [[-60, -65], [-62.6, -61.6], [-63.2, -60]], w: 0.9 },
];
const segD = (x: number, z: number, a: Pt, b: Pt) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
/** Distance to the edge of the nearest walk; below 0 on it. */
export function pathD(x: number, z: number): number { let m = 99; for (const q of PATHS) for (let k = 1; k < q.p.length; k++) m = Math.min(m, segD(x, z, q.p[k - 1], q.p[k]) - q.w); return m; }
/** Signed distance to the edge of the walkable circles; below 0 inside. */
export function edgeD(x: number, z: number): number { let m = 99; for (const c of WILDS) m = Math.min(m, Math.hypot(x - c.x, z - c.z) - c.r); return m; }
/** Rock that carries more than the walkable circles: gardens, house backs, the cave's crag. */
const BLOBS = [{ x: -80, z: -60, r: 27.5 }, { x: -60, z: -47, r: 9 }, { x: -64.5, z: -79, r: 6 }, { x: -87, z: -108, r: 13 }, { x: -46, z: -34, r: 5 }, { x: -28, z: -31, r: 6 }, { x: -22, z: -44, r: 13 }, { x: -52, z: -99, r: 6 }, { x: -67, z: -92, r: 4 }];
export const landD = (x: number, z: number) => { let m = edgeD(x, z) - 1.5; for (const c of BLOBS) m = Math.min(m, Math.hypot(x - c.x, z - c.z) - c.r); return m; };

/** Level terraces; between them the ground ramps. */
const LEVEL = [
  { ...CAMPS[0], r: CAMPS[0].r + 0.4, h: 1.0 }, { ...CAMPS[1], r: CAMPS[1].r + 0.4, h: 1.9 }, { ...CAMPS[2], r: CAMPS[2].r + 0.4, h: 0.9 },
  { x: TOWN75.x, z: TOWN75.z, r: 14, h: 1.6 }, { x: CAVE.x + OUT.x, z: CAVE.z + OUT.z, r: 4.2, h: 0 }, { x: -51, z: -97, r: 1.6, h: 0.9 },
];
const S = 0.6, X0 = WEST - S * 186, Z0 = -134, NX = 187, NZ = 191, X1 = WEST, Z1 = Z0 + S * (NZ - 1);
/** Depth behind the cave face and distance from its axis. */
const mouth = (x: number, z: number) => { const dx = x - CAVE.x, dz = z - CAVE.z; return { back: -(dx * OUT.x + dz * OUT.z), side: dx * SIDE.x + dz * SIDE.z }; };
const inPit = (x: number, z: number) => { const m = mouth(x, z); return m.back > FACE + 2.0 && m.back < 16 && Math.abs(m.side) < 3.7; };
function shape(x: number, z: number): number {
  let sum = 0, w = 0, near = 99;
  for (const l of LEVEL) { const d = Math.max(0, Math.hypot(x - l.x, z - l.z) - l.r); near = Math.min(near, d); const q = 1 / Math.max(1e-6, d * d); sum += l.h * q; w += q; }
  { const d = Math.max(0, WEST - x), q = 1.3 / Math.max(1e-6, d * d); near = Math.min(near, d); w += q; }
  let h = sum / w + (noise(x * 0.3 + 40, z * 0.3) - 0.5) * 0.16 * smooth(0.2, 4, near);
  const e = edgeD(x, z), c = landD(x, z);
  if (e > 0.9) {
    h += (noise(x * 0.17, z * 0.17 + 9) - 0.3) * 1.5 * smooth(1.4, 7, e) * (Math.hypot(x - TOWN75.x, z - TOWN75.z) < 28 ? 0.25 : 1);
    const m = mouth(x, z), hill = smooth(12.5, 5, Math.hypot(x + 87.5, z + 108)); if (m.back > FACE) h += 9.5 * hill * (0.75 + 0.5 * noise(x * 0.3, z * 0.3)) * smooth(0, 3, m.back - FACE);
    if (c > 0) h -= 46 * Math.pow(smooth(-0.4, 9.5, c + (noise(x * 0.4, z * 0.4) - 0.5) * 2.4), 1.15);
  }
  return h;
}
let grid: Float32Array | null = null;
function heights(): Float32Array { if (grid) return grid; grid = new Float32Array(NX * NZ); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) grid[j * NX + i] = i === NX - 1 ? 0 : shape(X0 + i * S, Z0 + j * S); return grid; }
/** Drawn ground, triangle for triangle. 0 in the refuge, on the road, in the nave and underground. */
export function heightAt(x: number, z: number): number {
  if (x >= X1 || Math.hypot(x - LAYOUT.town.x, z - LAYOUT.town.z) <= LAYOUT.town.r + 0.5) return 0;
  const g = heights(), u = clamp((x - X0) / S, 0, NX - 1.001), v = clamp((z - Z0) / S, 0, NZ - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, o = j * NX + i;
  const h00 = g[o], h10 = g[o + 1], h01 = g[o + NX], h11 = g[o + NX + 1];
  return a >= b ? h00 + a * (h10 - h00) + b * (h11 - h10) : h00 + b * (h01 - h00) + a * (h11 - h01);
}

/** What lies on the ground: paving, gravel, and how freely grass grows. 0..1 each. */
export function cover(x: number, z: number): { pave: number; gravel: number; grass: number } {
  const n = noise(x * 0.55, z * 0.55) - 0.5, n2 = noise(x * 1.7 + 8, z * 1.7) - 0.5, p = pathD(x, z) + n * 0.9 + n2 * 0.5, town = Math.hypot(x - TOWN75.x, z - TOWN75.z), e = edgeD(x, z);
  let pave = smooth(0.25, -0.55, p), camp = 0;
  for (const c of CAMPS) { const d = Math.hypot(x - c.x, z - c.z); camp = Math.max(camp, smooth(c.r + 0.6, c.r - 2, d)); pave = Math.max(pave, smooth(c.r * 0.62, c.r * 0.5, d + n * 5) * 0.92, smooth(0.5, 0.2, Math.abs(d - c.r * 0.86)) * smooth(-0.18, 0.1, n) * 0.9); }
  pave = Math.max(pave, smooth(18.6, 16.4, town + n * 2.5), smooth(5.5, 3.5, Math.hypot(x - CAVE.x - OUT.x * 1.5, z - CAVE.z - OUT.z * 1.5) + n * 2));
  pave = Math.max(pave, smooth(WEST - 2.4, WEST - 0.8, x + n) * smooth(-37, -39, z) * smooth(-47, -45, z));
  const gravel = smooth(1.5, 0.35, p) * (1 - pave), rim = smooth(4, 2.2, e);
  return { pave, gravel, grass: clamp((1 - pave * 1.25) * (1 - gravel * 0.85) * (0.35 + 0.65 * smooth(-0.32, 0.12, n)) * (1 - camp * 0.35)) * rim * (landD(x, z) < 0.2 && !(mouth(x, z).back > FACE - 1.2 && Math.abs(mouth(x, z).side) < 7) ? 1 : 0) };
}

/** Paving and gravel over the painted earth, chosen per vertex and broken up by the paint itself. */
class GroundPlugin extends MaterialPluginBase {
  constructor(m: Material, private pave: BaseTexture) { super(m, 'Ground75', 207, { GROUND75: false }); this._enable(true); }
  override prepareDefines(d: MaterialDefines) { (d as any).GROUND75 = true; }
  override getClassName() { return 'GroundPlugin75'; }
  override getAttributes(a: string[]) { a.push('cover75'); }
  override getSamplers(s: string[]) { s.push('pave75'); }
  override isReadyForSubMesh() { return this.pave.isReady(); }
  override bindForSubMesh(u: UniformBuffer, _s: Scene, _e: AbstractEngine, _m: SubMesh) { u.setTexture('pave75', this.pave); }
  override getCustomCode(type: string): Record<string, string> | null {
    if (type === 'vertex') return { CUSTOM_VERTEX_DEFINITIONS: '#ifdef GROUND75\nattribute vec3 cover75; varying vec3 vCover;\n#endif', CUSTOM_VERTEX_MAIN_END: '#ifdef GROUND75\nvCover=cover75;\n#endif' };
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: '#ifdef GROUND75\nvarying vec3 vCover; uniform sampler2D pave75;\n#endif',
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE: `
#ifdef GROUND75
  { vec2 q=vPositionW.xz; vec3 pv=texture2D(pave75,q*.205).rgb; float lum=dot(pv,vec3(.33));
  vec3 gv=texture2D(diffuseSampler,q*.83).rgb*texture2D(diffuseSampler,q.yx*.31).rgb;
  float gm=smoothstep(.25,.75,vCover.y+(gv.g-.55)*.8), pm=smoothstep(.34,.66,vCover.x+(lum-.55)*.55);
  float seam=smoothstep(.30,.52,lum);
  baseColor.rgb=mix(baseColor.rgb,gv*vec3(.36,.40,.50)*vCover.z,gm);
  vec3 stone=pv*mix(vec3(.27,.31,.40),vec3(.42,.37,.34),clamp(vCover.z-1.,0.,1.))*(.45+.95*texture2D(diffuseSampler,q*.043).r*texture2D(diffuseSampler,q.yx*.11).g);
  baseColor.rgb=mix(baseColor.rgb,mix(vec3(.10,.13,.13),stone,seam),pm); }
#endif` };
  }
}
export const groundPlugin = (m: Material, pave: BaseTexture) => new GroundPlugin(m, pave);

/** The ground as one indexed mesh, lit by every lamp that stands on it. */
export function groundMesh(scene: Scene, mat: Material, lamps: Lamp[]): Mesh {
  const g = heights(), N = NX * NZ, p = new Float32Array(N * 3), nor = new Float32Array(N * 3), uv = new Float32Array(N * 2), col = new Float32Array(N * 4), tor = new Float32Array(N * 2), cov = new Float32Array(N * 3), keep = new Uint8Array(N), ix: number[] = [];
  const earth = hex('#2b3540'), moss = hex('#26403f'), rock = hex('#4d566c');
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const o = j * NX + i, x = X0 + i * S, z = Z0 + j * S, y = g[o]; keep[o] = landD(x, z) < 11 && !inPit(x, z) ? 1 : 0; if (!keep[o]) { p.set([x, y, z], o * 3); nor[o * 3 + 1] = 1; continue; }
    const dx = (g[i ? o - 1 : o] - g[i < NX - 1 ? o + 1 : o]) / (2 * S), dz = (g[j ? o - NX : o] - g[j < NZ - 1 ? o + NX : o]) / (2 * S), l = 1 / Math.hypot(dx, 1, dz); p.set([x, y, z], o * 3); nor.set([dx * l, l, dz * l], o * 3); uv.set([(x + y * 0.8) * 0.21, (z + y * 0.8) * 0.21], o * 2);
    const c = cover(x, z), s = 0.75 + noise(x * 0.4, z * 0.4) * 0.5, k: RGB = mix3(mix3(earth, moss, noise(x * 0.2 + 5, z * 0.2)), rock, smooth(0.86, 0.6, l)), deep = lerp(1, 0.4, smooth(-3, -30, y)); col.set([k[0] * s * deep, k[1] * s * deep, k[2] * s * deep, 1], o * 4);
    const town = smooth(21, 15, Math.hypot(x - TOWN75.x, z - TOWN75.z)); cov.set([y < -2 ? 0 : c.pave, y < -2 ? 0 : c.gravel, 1 + town], o * 3);
    for (const q of lamps) { const ax = q.x - x, az = q.z - z; if (Math.abs(ax) > q.r || Math.abs(az) > q.r) continue; const ay = q.y - y, d = Math.hypot(ax, ay, az); if (d >= q.r) continue; const nl = (ax * dx * l + ay * l + az * dz * l) / (d || 1), a = 1 - d / q.r; tor[o * 2 + q.ch] += q.k * a * a * (0.25 + 0.75 * Math.max(0, nl)); }
  }
  for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) { const o = j * NX + i; if (!keep[o] || !keep[o + 1] || !keep[o + NX] || !keep[o + NX + 1]) continue; ix.push(o, o + 1, o + NX + 1, o, o + NX + 1, o + NX); }
  const m = new Mesh('land75', scene), d = new VertexData(); d.positions = p; d.normals = nor; d.uvs = uv; d.colors = col; d.indices = new Uint32Array(ix); d.applyToMesh(m); m.setVerticesData('torch', tor, false, 2); m.setVerticesData('cover75', cov, false, 3); m.material = mat; m.isPickable = false; return m;
}

/** Walk the outside of circle k from a0 to a1 (degrees, 0 = +x, 90 = +z). nx, nz point outward. */
export interface EdgePt { x: number; z: number; nx: number; nz: number; y: number; ry: number; a: number }
export function rim(k: number, deg: number, off = 0.4): EdgePt {
  const c = WILDS[k], a = deg * Math.PI / 180, nx = Math.cos(a), nz = Math.sin(a), x = c.x + nx * (c.r + off), z = c.z + nz * (c.r + off);
  return { x, z, nx, nz, y: heightAt(c.x + nx * (c.r - 0.2), c.z + nz * (c.r - 0.2)), ry: Math.atan2(-nx, -nz), a };
}
