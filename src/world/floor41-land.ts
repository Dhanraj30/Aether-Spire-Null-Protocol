import { Material, MaterialDefines, MaterialPluginBase, Mesh, VertexData, type BaseTexture, type Scene, type SubMesh, type UniformBuffer } from '@babylonjs/core';
import { FLOORS, LAYOUT } from '../core/data';
import { LODGES, yardD } from '../core/lodge';
import { painted } from '../render/toon';
import { clamp, fbm, hex, lerp, mix3, noise, rng, smooth, type Lamp, type P, type RGB } from './floor22geo';

/** The lie of the land on floor 41: snow over a shore, a sea that froze in one breath, and the town that stayed under it. */
export const DEF = FLOORS[41], WILDS = DEF.wilds, VILLAGE = DEF.village, CAVE = DEF.cave, LODGE = LODGES[41];
/** Level of the sea bed in the harbour, and how deep the drowned square lies. */
export const BED = -7.5;
const COAST: [number, number][] = [[-160, -20], [-112, -36], [-92, -40], [-74, -43], [-62, -51], [-48, -58], [-30, -58], [-24, -55.5], [24, -55.5], [30, -62], [52, -72], [80, -96], [110, -130]];
/** The shore as z at a given x: land lies to the south. */
export function coastZ(x: number): number {
  if (x <= COAST[0][0]) return COAST[0][1];
  for (let k = 1; k < COAST.length; k++) if (x <= COAST[k][0]) { const [a, za] = COAST[k - 1], [b, zb] = COAST[k]; return lerp(za, zb, smooth(0, 1, (x - a) / (b - a))); }
  return COAST[COAST.length - 1][1];
}
export const townD = (x: number, z: number) => Math.hypot(x - LAYOUT.town.x, z - LAYOUT.town.z) - LAYOUT.town.r;
const boxD = (x: number, z: number, x0: number, x1: number, z0: number, z1: number) => { const dx = Math.max(x0 - x, x - x1), dz = Math.max(z0 - z, z - z1); return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0); };
/** Metres outside the quay, the ice road and the square. */
export const walkD = (x: number, z: number) => Math.min(townD(x, z), boxD(x, z, -11, 11, -58, -20), Math.hypot(x, z) - 19);
export const wildD = (x: number, z: number) => { let m = 1e9; for (const c of WILDS) m = Math.min(m, Math.hypot(x - c.x, z - c.z) - c.r); return m; };
/** Metres inland; negative out on the ice. */
export const landD = (x: number, z: number) => coastZ(x) - z + (Math.abs(x) < 25 ? 0 : (noise(x * 0.16, z * 0.16) - 0.5) * 5);

type Line = [number, number][];
/** Trodden ways in the snow. */
export const TRAILS: Line[] = [
  [[-50, -52], [-57, -56], [-66, -58], [-74, -60], [-80, -61]], [[-80, -61], [-80, -72], [-78, -82], [-76, -87], [-80, -94], [-86, -98.5]], [[-57, -57], [-56, -66], [-54, -74], [-52, -81], [-51.6, -90]], [[-76, -87], [-68, -88]], [[-66, -58], [-66, -51.5]], [[-80, -61], [-88, -64]],
];
const segD = (x: number, z: number, a: readonly number[], b: readonly number[]) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
export const trailD = (x: number, z: number) => { let m = 1e9; for (const l of TRAILS) for (let k = 1; k < l.length; k++) m = Math.min(m, segD(x, z, l[k - 1], l[k])); return m; };

const cs = Math.sin(CAVE.yaw), cc = Math.cos(CAVE.yaw);
/** s: metres behind the cave point, into the glacier; a: metres to the side. */
export const caveLocal = (x: number, z: number) => { const dx = x - CAVE.x, dz = z - CAVE.z; return { s: -(dx * cs + dz * cc), a: dx * cc - dz * cs }; };
export const caveWorld = (s: number, a: number): [number, number] => [CAVE.x - s * cs + a * cc, CAVE.z - s * cc - a * cs];
const LEVEL: { x: number; z: number; r: number; soft: number; y: number }[] = [
  { x: VILLAGE.x, z: VILLAGE.z, r: 15, soft: 7, y: 1.1 }, { x: DEF.camps[1].x, z: DEF.camps[1].z, r: 8.3, soft: 5, y: 0.08 }, { x: DEF.camps[2].x, z: DEF.camps[2].z, r: 9.3, soft: 5, y: 1.5 }, { x: LODGE.x, z: LODGE.z, r: LODGE.r + 1, soft: 4.5, y: 1.4 }, { x: -67.5, z: -88.5, r: 2.4, soft: 3.5, y: 1.35 }, { x: CAVE.x, z: CAVE.z, r: 4, soft: 5, y: 1.5 },
];
/** Ground as designed, under ice and snow. The drawn ground is this function on a grid, so anything that must touch it asks heightAt. */
export function groundY(x: number, z: number): number {
  const d = landD(x, z), w = walkD(x, z), t = townD(x, z), wd = wildD(x, z);
  if (t < 1.5 && z < coastZ(x) + 1) return 0;
  const under = Math.max(BED - 2.5, d * 0.42 + (noise(x * 0.2, z * 0.2) - 0.5) * 0.9 - 0.05), out = Math.max(0, Math.min(w, wd) - 1.5);
  let y = d < 0 ? under : 1.9 * smooth(0, 11, d) + (fbm(x * 0.07, z * 0.07) - 0.45) * 1.9 * smooth(2, 12, d);
  if (d > 0) y += (out * 0.16 + Math.pow(out, 1.4) * 0.05) * (0.55 + fbm(x * 0.045 + 7, z * 0.045) * 1.1) * smooth(0, 12, d) * (1 - 0.6 * smooth(0, 30, x) * smooth(60, 20, out));
  y *= smooth(0, 7, t - 0.5);
  for (const l of LEVEL) { const q = Math.hypot(x - l.x, z - l.z); if (q < l.r + l.soft) y = lerp(y, l.y, smooth(l.r + l.soft, l.r, q)); }
  // A drift where the walkable snow ends, so the edge reads as an edge; the glacier rises behind the cave.
  if (wd > 0 && wd < w && d > 2) y += (0.9 + 0.8 * noise(x * 0.3, z * 0.3)) * smooth(0.1, 2.6, wd);
  const c = caveLocal(x, z); if (c.s > 1 && Math.abs(c.a) < 26) y += smooth(1.5, 10, c.s + Math.max(0, Math.abs(c.a) - 3) * 0.1) * 9 * smooth(26, 12, Math.abs(c.a)) * smooth(2.6, 4.6, Math.abs(c.a) + (c.s > 14 ? 9 : 0)); if (c.s > 3.6 && c.s < 14 && Math.abs(c.a) < 3.6) y = lerp(y, -2.2, smooth(3.6, 5.2, c.s) * smooth(3.6, 2.9, Math.abs(c.a)));
  return y;
}

const X0 = -150, Z0 = -168, S = 1, NX = 226, NZ = 152;
let H: Float32Array | null = null;
const heights = () => { if (!H) { H = new Float32Array(NX * NZ); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) H[j * NX + i] = groundY(X0 + i * S, Z0 + j * S); } return H; };
/** Height of the drawn ground, triangle by triangle. */
export function drawnY(x: number, z: number): number {
  const g = heights(), u = (x - X0) / S, v = (z - Z0) / S; if (u < 0 || v < 0 || u >= NX - 1 || v >= NZ - 1) return BED - 2; const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, o = j * NX + i;
  return a >= b ? g[o] + a * (g[o + 1] - g[o]) + b * (g[o + NX + 1] - g[o + 1]) : g[o] + b * (g[o + NX] - g[o]) + a * (g[o + NX + 1] - g[o + NX]);
}
/** What people stand on: the snow, or the ice wherever the snow dips below it. */
export const heightAt = (x: number, z: number): number => (x > 70 || walkD(x, z) <= 0 ? 0 : Math.max(0, drawnY(x, z)));

const SNOW = hex('#e9f1fa'), BLUE = hex('#b9d2ea'), PACK = hex('#c3c6cf'), MUD = hex('#8f8478'), ROCK = hex('#6f7c8e'), SILT = hex('#1d4a5e'), STONE = hex('#9aa4ae');
export function groundMesh(scene: Scene, mat: Material, lamps: Lamp[]): Mesh {
  const g = heights(), N = NX * NZ, p = new Float32Array(N * 3), nor = new Float32Array(N * 3), uv = new Float32Array(N * 2), col = new Float32Array(N * 4), tor = new Float32Array(N * 2), ix: number[] = [];
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const o = j * NX + i, x = X0 + i * S, z = Z0 + j * S, y = g[o], dx = (g[i ? o - 1 : o] - g[i < NX - 1 ? o + 1 : o]) / (2 * S), dz = (g[j ? o - NX : o] - g[j < NZ - 1 ? o + NX : o]) / (2 * S), l = 1 / Math.hypot(dx, 1, dz);
    p.set([x, y - (townD(x, z) < 1 ? 0.06 : 0), z], o * 3); nor.set([dx * l, l, dz * l], o * 3); uv.set([x * 0.23, z * 0.23], o * 2);
    const n = noise(x * 0.4, z * 0.4), td = x < -40 ? trailD(x, z) + (n - 0.5) * 0.9 : 99; let c: RGB = mix3(SNOW, BLUE, smooth(0.45, 0.72, fbm(x * 0.11, z * 0.11)) * 0.55 + smooth(0.96, 0.8, l) * 0.35);
    c = mix3(c, PACK, smooth(1.7, 0.5, td) * 0.75); c = mix3(c, MUD, smooth(0.8, 0.1, td) * 0.4 * smooth(0.4, 0.7, n)); const vd = Math.hypot(x - VILLAGE.x, z - VILLAGE.z), yard = yardD(41, x, z);
    c = mix3(c, PACK, smooth(10, 6, vd + n * 3) * 0.6 + smooth(0.5, -2, yard) * 0.5); for (const q of DEF.camps) c = mix3(c, PACK, smooth(q.r, q.r - 3, Math.hypot(x - q.x, z - q.z) + n * 2) * 0.35);
    c = mix3(c, mix3(ROCK, STONE, n), smooth(0.72, 0.5, l)); if (y < 0) c = mix3(c, SILT, smooth(-0.1, -1.4, y)); if (y < -3) c = mix3(c, [0.03, 0.12, 0.2], smooth(-3, BED - 1, y)); const s = 0.94 + n * 0.1; col.set([c[0] * s, c[1] * s, c[2] * s, 1], o * 4);
    for (const q of lamps) { const ax = q.x - x, az = q.z - z; if (Math.abs(ax) > q.r || Math.abs(az) > q.r) continue; const ay = q.y - y, d = Math.hypot(ax, ay, az); if (d >= q.r) continue; const nl = (ax * dx * l + ay * l + az * dz * l) / (d || 1), a = 1 - d / q.r; tor[o * 2 + q.ch] += q.k * a * a * (0.25 + 0.75 * Math.max(0, nl)); }
  }
  for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) { const o = j * NX + i; if (Math.max(g[o], g[o + 1], g[o + NX], g[o + NX + 1]) <= BED - 2.2) continue; ix.push(o, o + 1, o + NX + 1, o, o + NX + 1, o + NX); }
  const m = new Mesh('snow41', scene), d = new VertexData(); d.positions = p; d.normals = nor; d.uvs = uv; d.colors = col; d.indices = new Uint32Array(ix); d.applyToMesh(m); m.setVerticesData('torch', tor, false, 2); m.material = mat; return m;
}

// ---------- the ice ----------
/** Cracks (red), drifted snow (green) and trapped air (blue), painted once and laid in the ice at three depths. */
export const iceTex = (scene: Scene) => painted(scene, 'ice41', 1024, (c, s) => {
  const r = rng(4141); c.fillStyle = '#000'; c.fillRect(0, 0, s, s); c.globalCompositeOperation = 'lighter';
  const wrap = (f: () => void) => { for (const x of [-s, 0, s]) for (const y of [-s, 0, s]) { c.save(); c.translate(x, y); f(); c.restore(); } };
  const crack = (x: number, y: number, a: number, len: number, w: number, k: number) => { const q: [number, number][] = [[x, y]]; for (let l = 0; l < len; l += 15) { a += (r() - 0.5) * 0.62; x += Math.cos(a) * 15; y += Math.sin(a) * 15; q.push([x, y]); if (w > 0.9 && r() < 0.13) crack(x, y, a + (r() < 0.5 ? 1 : -1) * (0.5 + r() * 0.7), len * 0.42, w * 0.55, k * 0.75); }
    wrap(() => { for (const [lw, al] of [[w * 9, 0.05], [w * 2.6, 0.14], [w, 0.8]]) { c.strokeStyle = `rgba(255,0,0,${al * k})`; c.lineWidth = lw; c.beginPath(); q.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b))); c.stroke(); } }); };
  for (let i = 0; i < 7; i++) crack(r() * s, r() * s, r() * 6.28, 300 + r() * 420, 0.9 + r() * 1.2, 0.55 + r() * 0.3);
  for (let i = 0; i < 46; i++) { const x = r() * s, y = r() * s, w = 60 + r() * 170, h = w * (0.18 + r() * 0.3), a = 0.5 + (r() - 0.5) * 0.5; wrap(() => { c.save(); c.translate(x, y); c.rotate(a); c.scale(1, h / w); const g = c.createRadialGradient(0, 0, 0, 0, 0, w); g.addColorStop(0, 'rgba(0,150,0,.75)'); g.addColorStop(0.5, 'rgba(0,110,0,.4)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, w, 0, 7); c.fill(); c.restore(); }); }
  for (let i = 0; i < 260; i++) { const k = i % 26, x = ((k * 197) % s) + (r() - 0.5) * 90, y = ((k * 331) % s) + (r() - 0.5) * 90, q = 1.5 + r() * r() * 9; wrap(() => { c.strokeStyle = 'rgba(0,0,255,.8)'; c.fillStyle = 'rgba(0,0,120,.5)'; c.lineWidth = 1.6; c.beginPath(); c.ellipse(x, y, q, q * 0.8, 0.4, 0, 7); c.fill(); c.stroke(); }); }
});
/**
 * Ice one can look through. The water below is real geometry; this only decides how much of it shows: less where snow has
 * drifted, along the cracks, and at a flat angle, where the sky lies on it instead.
 */
class IcePlugin extends MaterialPluginBase {
  glow = 0; time = 0;
  constructor(m: Material, private tex: BaseTexture) { super(m, 'Ice41', 207, { ICE41: false }); this._enable(true); }
  override prepareDefines(d: MaterialDefines) { (d as unknown as Record<string, boolean>).ICE41 = true; }
  override getClassName() { return 'IcePlugin41'; }
  override getAttributes(a: string[]) { a.push('clear41'); }
  override getSamplers(s: string[]) { s.push('ice41'); }
  override getUniforms() { return { ubo: [{ name: 'ice41P', size: 4, type: 'vec4' }], fragment: 'uniform vec4 ice41P;' }; }
  override isReadyForSubMesh() { return this.tex.isReady(); }
  override bindForSubMesh(u: UniformBuffer, _s: Scene, _e: unknown, _m: SubMesh) { u.setTexture('ice41', this.tex); u.updateFloat4('ice41P', this.glow, this.time, 0, 0); }
  override getCustomCode(type: string): Record<string, string> | null {
    if (type === 'vertex') return { CUSTOM_VERTEX_DEFINITIONS: '#ifdef ICE41\nattribute float clear41; varying float vClear;\n#endif', CUSTOM_VERTEX_MAIN_END: '#ifdef ICE41\nvClear=clear41;\n#endif' };
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: '#ifdef ICE41\nvarying float vClear; uniform sampler2D ice41;\n#endif',
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE: `
#ifdef ICE41
  { vec2 q=vPositionW.xz; vec3 V=normalize(vEyePosition.xyz-vPositionW); vec2 par=-V.xz/max(V.y,.16);
  vec3 a=texture2D(ice41,q*.052).rgb, b=texture2D(ice41,(q+par*.35)*.031+.37).rgb, d=texture2D(ice41,(q+par*1.1)*.083+vec2(.61,.13)).rgb, f=texture2D(ice41,q*.0123+.2).rgb;
  float drift=smoothstep(.34,.80,a.g*.75+f.g*1.25+(1.-vClear)*.80-vClear*.10), fres=pow(1.-max(V.y,0.),3.);
  float crack=clamp(a.r*.75+b.r*.38+d.r*.10,0.,1.), air=b.b*.5+d.b*.42;
  vec3 ice=mix(vec3(.045,.155,.235),vec3(.20,.42,.54),f.g*.9+fres*.55);
  ice+=vec3(.50,.62,.68)*crack*.62+vec3(.34,.50,.58)*air*.45; ice+=vec3(.16,.42,.60)*ice41P.x*(crack*1.3+.05);
  vec2 w=vec2(q.x*.82+q.y*.57,q.y*.82-q.x*.57); float rid=texture2D(ice41,w*vec2(.045,.23)).g*.6+texture2D(ice41,w*vec2(.11,.52)+.3).g*.4;
  vec3 snow=mix(vec3(.60,.74,.92),vec3(.93,.96,1.),smoothstep(.10,.62,rid+a.g*.25)); drift*=smoothstep(.0,.22,rid+drift*.55-.28);
  baseColor.rgb=mix(ice,snow,drift);
  alpha=mix(clamp(.30+fres*.56+crack*.50+air*.30,0.,.97),1.,drift); }
#endif` };
  }
}
export const icePlugin = (m: Material, tex: BaseTexture) => new IcePlugin(m, tex);
/** Places where the wind keeps the ice bare: along the road, in the square, and over the street in the fleet. */
const clearAt = (x: number, z: number) => Math.max(smooth(27, 17, Math.hypot(x, z)), smooth(8, 1, boxD(x, z, -14, 14, -55, -14)), smooth(17, 8, Math.hypot(x + 21, z + 44)) * 0.85, smooth(15, 6, Math.hypot(x + 42, z + 38)) * 0.95, smooth(60, 24, Math.hypot(x, z + 10)) * 0.5);
export function iceMesh(scene: Scene, mat: Material, lamps: Lamp[]): Mesh {
  const xs: number[] = [], zs: number[] = []; for (let x = -260; x <= 260;) { xs.push(x); x += Math.abs(x) < 62 ? 1.25 : 12; } for (let z = -140; z <= 300;) { zs.push(z); z += z > -64 && z < 30 ? 1.25 : 12; }
  const N = xs.length * zs.length, p = new Float32Array(N * 3), nor = new Float32Array(N * 3), uv = new Float32Array(N * 2), col = new Float32Array(N * 4).fill(1), tor = new Float32Array(N * 2), cl = new Float32Array(N), ix: number[] = [], W = xs.length;
  zs.forEach((z, j) => xs.forEach((x, i) => { const o = j * W + i; p.set([x, -0.02, z], o * 3); nor[o * 3 + 1] = 1; uv.set([x * 0.2, z * 0.2], o * 2); cl[o] = clearAt(x, z);
    for (const q of lamps) { const d = Math.hypot(q.x - x, q.y, q.z - z); if (d < q.r) { const a = 1 - d / q.r; tor[o * 2 + q.ch] += q.k * a * a * (0.25 + 0.75 * q.y / (d || 1)); } } }));
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < W - 1; i++) { const o = j * W + i; if (Math.max(landD(xs[i], zs[j]), landD(xs[i + 1], zs[j])) > 26) continue; const t = townD(xs[i], zs[j]); if (t < -3 && zs[j] < -60) continue; ix.push(o, o + 1, o + W + 1, o, o + W + 1, o + W); }
  const m = new Mesh('ice41', scene), d = new VertexData(); d.positions = p; d.normals = nor; d.uvs = uv; d.colors = col; d.indices = new Uint32Array(ix); d.applyToMesh(m); m.setVerticesData('torch', tor, false, 2); m.setVerticesData('clear41', cl, false, 1); m.material = mat; return m;
}
export type { P };
