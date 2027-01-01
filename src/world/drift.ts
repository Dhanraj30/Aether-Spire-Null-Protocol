import type { Mesh, Vector3 } from '@babylonjs/core';
import { Mesh as BMesh, VertexData } from '@babylonjs/core';
import { isleRim, isleTop, SKIES, type Isle } from '../core/sky';
import type { Stage } from '../render/stage';
import { crystal, fallStrip, n3 } from './citadel';
import { bindFx, fx, FX_FOG, FX_HEAD } from './flame';
import { Bag } from './floor22geo';
import { clamp, hex, mix, mul, smooth, type P3, type RGB } from './floor1-geo';
import { bush, C, column, rockPile, tree, type Dresser } from './floor1-props';
import type { Plot } from './meadow';

/** The Drift Isles north of the land, and the columns of wind that carry a glider up to them. */
const TAU = Math.PI * 2, sky = SKIES[1]!, LUSH = hex('#9dbb62'), DEEP = hex('#6f9c48'), ROCK = hex('#f0cfae'), ROCKD = hex('#8f7488'), SOIL = hex('#8d6b4c');
const DEPTH: Record<string, number> = { colonnade: 15, orchard: 20, bells: 16, spring: 17, nest: 13 };

/** Turf exactly where the feet are, and a torn root of rock below it. */
function body(d: Dresser, q: Isle, depth: number) {
  const k = d.k, lip = (a: number): P3 => { const r = isleRim(q, a); return [q.x + Math.sin(a) * r, 0, q.z + Math.cos(a) * r]; };
  k.surf('grass', 44, 7, (u, v) => { const a = (u % 1) * TAU, r = isleRim(q, a) * v, x = q.x + Math.sin(a) * r, z = q.z + Math.cos(a) * r; return [x, isleTop(q, x, z), z]; }, { wrap: true, side: [0, 1, 0], ink: 0, tint: (_u, v, p) => mix(mix(LUSH, DEEP, clamp(0.45 + n3(p[0] * 0.16, q.seed, p[2] * 0.16) * 0.9)), SOIL, smooth(0.93, 1, v) * 0.55), map: (_u, _v, p) => [p[0] / 5, p[2] / 5] });
  k.surf('rock', 44, 16, (u, v) => {
    const a = (u % 1) * TAU, t = Math.pow(v, 0.85), s = Math.sin(a), c = Math.cos(a), rim = lip(a), y0 = isleTop(q, rim[0], rim[2]);
    const fall = Math.pow(1 - t, 0.7) * (1 - 0.3 * smooth(0, 0.1, t)) * (1 + 0.06 * smooth(0.02, 0.06, t) * smooth(0.2, 0.06, t)), crag = 1 + (n3(s * 2.3 + q.seed, t * 2.4, c * 2.3) * 0.5 + Math.abs(n3(s * 6 + q.seed, t * 1.3, c * 6)) * 0.3) * smooth(0, 0.16, t), r = isleRim(q, a) * fall * crag;
    return [q.x + s * r + n3(q.seed, t * 1.5, 9) * q.r * 0.5 * t, y0 - t * depth * (1 + n3(s * 1.7, q.seed, c * 1.7) * 0.35 * t), q.z + c * r];
  }, { wrap: true, side: 'out', ink: 0, tint: (u, v) => { const g = mix(ROCK, ROCKD, clamp(v * 1.1 + n3(u * 14, v * 7, q.seed) * 0.4)); return v < 0.07 ? mix(SOIL, g, v * 10) : g; }, map: (u, v) => [u * Math.max(3, Math.round(q.r / 2)), (v * depth) / 5] });
  // Roots that have let go of the ground.
  for (let i = 0; i < 9; i++) { const a = d.R() * TAU, p = lip(a), y = isleTop(q, p[0], p[2]) - 0.15, l = 0.9 + d.R() * 1.7, o = 0.25 + d.R() * 0.3; k.rod('paint', [p[0] - Math.sin(a) * 0.5, y, p[2] - Math.cos(a) * 0.5], [p[0] + Math.sin(a) * o, y - l * 0.5, p[2] + Math.cos(a) * o], 0.05, 5, { color: SOIL, ink: 0 }); k.rod('paint', [p[0] + Math.sin(a) * o, y - l * 0.5, p[2] + Math.cos(a) * o], [p[0] + Math.sin(a) * o * 0.6, y - l, p[2] + Math.cos(a) * o * 0.6], 0.028, 4, { color: SOIL, ink: 0 }); }
}

const on = (d: Dresser, q: Isle, x: number, z: number, yaw: number, f: () => void, dy = 0) => d.k.at(x, isleTop(q, x, z) + dy, z, yaw, f);
const isle = (id: string) => sky.isles.find((q) => q.id === id)!;

/** Land and everything that stands on it. Obstacles go into the dresser's colliders. */
export function drawIsles(d: Dresser): void {
  const k = d.k; for (const q of sky.isles) body(d, q, DEPTH[q.id]);
  const stand = (q: Isle, x: number, z: number, r: number, f: () => void, yaw = 0) => { on(d, q, x, z, yaw, f); d.colliders.push({ x, z, r }); };
  { // Six pillars of something older than the town; two have given up.
    const q = isle('colonnade'); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.5, x = q.x - 0.6 + Math.sin(a) * 4.9, z = q.z - 0.4 + Math.cos(a) * 4.9; if (Math.hypot(x + 46.5, z + 8.5) < 2.6) continue; stand(q, x, z, 0.62, () => column(d, 0, -0.1, 0, 0.36, i === 2 || i === 4 ? 1.7 : 4.3, i === 2 || i === 4)); }
    for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU, x = q.x - 0.6 + Math.sin(a) * 2.2, z = q.z - 0.4 + Math.cos(a) * 2.2; on(d, q, x, z, a, () => k.box('stone', 0, -0.06, 0, 0.9, 0.12, 0.62, { color: mul(C.stoneD, 0.92 + (i % 3) * 0.05), ink: 0 })); }
    on(d, q, -55.4, -9.6, 0, () => rockPile(d, 0, 0, 0, 0.5, 3)); on(d, q, -49, -17.3, 0, () => bush(d, 0, 0, 0, 0.7, hex('#f3c6cf')));
  }
  { // Somebody planted this row before the ground left.
    const q = isle('orchard'); for (const [x, z, h] of [[-84.5, -0.6, 4.4], [-77.2, 7.8, 4.9], [-82.6, 11.4, 4.2], [-88.8, 3.2, 4.6]] as const) stand(q, x, z, 0.42, () => tree(d, 0, -0.05, 0, h, hex('#ff9fbe')));
    for (const [x, z] of [[-75.6, 2.2], [-79.5, -2.2], [-76.5, 11.3]]) on(d, q, x, z, 0, () => bush(d, 0, 0, 0, 0.6, hex('#fff0f0')));
    on(d, q, -74.6, 5.2, 0, () => rockPile(d, 0, 0, 0, 0.6, 3));
  }
  { // Three bells in a frame. The wind rings them.
    const q = isle('bells'), x = -118.4, z = 2.6; stand(q, x - 1.5, z, 0.3, () => k.cyl('wood', 0, -0.1, 0, 0.13, 0.11, 3.3, 8, { color: C.woodD })); stand(q, x + 1.5, z, 0.3, () => k.cyl('wood', 0, -0.1, 0, 0.13, 0.11, 3.3, 8, { color: C.woodD }));
    on(d, q, x, z, 0, () => { k.box('wood', 0, 3.05, 0, 4.1, 0.2, 0.26, { color: C.wood }); k.box('wood', 0, 3.3, 0, 3.4, 0.1, 0.7, { color: C.roof, taper: 0.9 });
      for (const [bx, s] of [[-0.85, 1], [0.05, 0.78], [0.8, 0.62]]) { k.rod('steel', [bx, 3.1, 0], [bx, 2.8, 0], 0.02, 5, { color: C.iron }); k.at(bx, 2.8 - 0.62 * s, 0, 0, () => k.lathe('steel', 0, 0, 0, [[0.34, 0], [0.3, 0.08], [0.2, 0.34], [0.13, 0.54], [0.04, 0.62], [0, 0.63]], 14, { color: C.brass }), s); k.ball('steel', bx, 2.8 - 0.66 * s, 0, 0.05, 0.05, 0.05, 6, { color: C.iron, ink: 0 }); } });
    on(d, q, -121.8, -3.2, 0, () => rockPile(d, 0, 0, 0, 0.8, 3)); for (const [cx, cz, s] of [[-121.4, 1.4, 1], [-122, 2, 0.6], [-110.2, -3, 0.8]]) on(d, q, cx, cz, 0, () => crystal(k, 0, -0.1, 0, 0.2 * s, 1.5 * s, 7 + cx, 0.2)); d.colliders.push({ x: -121.4, z: 1.4, r: 0.35 });
  }
  { // A spring that falls off the edge of its own island.
    const q = isle('spring'), a = -2.4, px = q.x - 2.2, pz = q.z - 1.6, r = isleRim(q, a + TAU), ex = q.x + Math.sin(a) * r, ez = q.z + Math.cos(a) * r, y = isleTop(q, px, pz);
    for (let i = 0; i < 15; i++) { const b = (i / 15) * TAU; if (Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) < 0.35) continue; k.ball('rock', px + Math.sin(b) * 1.65, y - 0.03, pz + Math.cos(b) * 1.65, 0.34, 0.2 + (i % 3) * 0.05, 0.3, 7, { color: ROCK, ink: 0 }); } d.colliders.push({ x: px, z: pz, r: 1.7 });
    k.surf('fall', 20, 2, (u, v) => { const b = u * TAU; return [px + Math.sin(b) * 1.6 * v, y + 0.06, pz + Math.cos(b) * 1.6 * v]; }, { wrap: true, side: [0, 1, 0], ink: 0, tint: () => [0.8, 0.12, 0], map: (_u, _v, p) => [p[0] * 0.3, p[2] * 0.3] });
    k.surf('fall', 3, 8, (u, v) => { const x = px + Math.sin(a) * 1.3 + (ex - px - Math.sin(a) * 1.3) * v, z = pz + Math.cos(a) * 1.3 + (ez - pz - Math.cos(a) * 1.3) * v, w = (u - 0.5) * 1.2; return [x + Math.cos(a) * w, isleTop(q, x, z) + 0.07, z - Math.sin(a) * w]; }, { side: [0, 1, 0], ink: 0, tint: () => [0.8, 0.5, 0], map: (u, v) => [u, v * 1.5] });
    fallStrip(k, ex, isleTop(q, ex, ez) + 0.07, ez, a, 1.5, 26, 0.45);
    stand(q, -146.4, 11.6, 0.5, () => tree(d, 0, -0.05, 0, 5.6, mix(C.leaf, LUSH, 0.5))); on(d, q, -155.4, 6.6, 0, () => bush(d, 0, 0, 0, 0.7)); on(d, q, -145, 3, 0, () => rockPile(d, 0, 0, 0, 0.5, 3));
  }
  { // Far too large for any bird the town has a name for.
    const q = isle('nest'), x = -103.4, z = 41.8, y = isleTop(q, x, z);
    for (let i = 0; i < 74; i++) { const a = d.R() * TAU, r = 2.15 + d.R() * 0.5, h = d.R() * 0.62, s = 0.45 + d.R() * 0.35, tilt = (d.R() - 0.5) * 0.5, open = Math.atan2(Math.sin(a - 2.4), Math.cos(a - 2.4)); if (Math.abs(open) < 0.45) continue; const b0 = a - s * 0.7, b1 = a + s * 0.7; k.rod('wood', [x + Math.sin(b0) * (r + 0.2), y + h, z + Math.cos(b0) * (r + 0.2)], [x + Math.sin(b1) * (r + 0.1), y + h + tilt, z + Math.cos(b1) * (r + 0.1)], 0.035 + d.R() * 0.035, 5, { color: mix(C.woodD, C.woodL, d.R()), ink: 0 }); }
    for (let i = 0; i < 13; i++) { const a = 2.4 + 0.62 + (i / 12) * (TAU - 1.24); d.colliders.push({ x: x + Math.sin(a) * 2.45, z: z + Math.cos(a) * 2.45, r: 0.42 }); }
    k.lathe('paint', x, y + 0.02, z, [[1.95, 0], [0, 0.03]], 20, { color: hex('#cfae72'), ink: 0 }); for (const [ex, ez, s] of [[-104.5, 41, 1], [-104.6, 41.9, 0.9]]) k.ball('gloss', ex, y + 0.32 * s, ez, 0.27 * s, 0.37 * s, 0.27 * s, 14, { color: hex('#bfe3e0') }); d.colliders.push({ x: -104.55, z: 41.45, r: 0.6 });
    on(d, q, -106.8, 37.2, 0, () => rockPile(d, 0, 0, 0, 0.7, 4));
  }
}
/** Grass and flowers on the isles, for the meadow. */
export function islePlot(x: number, z: number, chance: number): Plot | null {
  for (const q of sky.isles) {
    const dx = x - q.x, dz = z - q.z, r = Math.hypot(dx, dz); if (r > q.r + 1.6 || r > isleRim(q, Math.atan2(dx, dz) + TAU) - 0.45) continue;
    if (sky.winds.some((w) => Math.hypot(x - w.x, z - w.z) < w.r * (0.5 + chance * 0.4))) return null;
    if (q.id === 'colonnade' && Math.hypot(dx + 0.6, dz + 0.4) < 2.7) return null; if (q.id === 'spring' && Math.hypot(dx + 2.2, dz + 1.6) < 2) return null; if (q.id === 'nest' && Math.hypot(x + 103.4, z - 41.8) < 2.9) return null;
    return { y: isleTop(q, x, z), tall: 0.34 + 0.5 * smooth(0.3, 0.9, r / q.r), flowers: q.id === 'orchard' ? 1 : 0.6, tint: [1, 1, 1] as RGB };
  }
  return null;
}
export const ISLE_BOXES: [number, number, number, number][] = sky.isles.map((q) => [q.x - q.r - 2, q.z - q.r - 2, q.x + q.r + 2, q.z + q.r + 2]);

/** All columns of wind in one draw: thin streaks that climb and turn, and a ring where they leave the ground. */
export function buildWinds(stage: Stage, height: (x: number, z: number) => number) {
  const bag = new Bag(stage), p: number[] = [], u: number[] = [], f: number[] = [], ix: number[] = [], SEG = 20;
  sky.winds.forEach((w, n) => {
    const y0 = height(w.x, w.z), h = w.top + 1 - y0;
    for (const [s, k] of [[1, 0], [0.62, 1]]) { const o = p.length / 3; for (let j = 0; j <= 6; j++) for (let i = 0; i <= SEG; i++) { const a = (i / SEG) * TAU, v = j / 6, r = w.r * s * (0.82 + 0.28 * v); p.push(w.x + Math.sin(a) * r, y0 + 0.05 + v * h, w.z + Math.cos(a) * r); u.push(i / SEG, v); f.push(h, n + k * 0.37); }
      for (let j = 0; j < 6; j++) for (let i = 0; i < SEG; i++) { const a = o + j * (SEG + 1) + i; ix.push(a, a + 1, a + SEG + 1, a + 1, a + SEG + 2, a + SEG + 1); } }
    // The ring on the grass; v below zero tells the shader.
    const o = p.length / 3; for (let i = 0; i <= SEG; i++) for (const r of [0.55, 1.12]) { const a = (i / SEG) * TAU, x = w.x + Math.sin(a) * w.r * r, z = w.z + Math.cos(a) * w.r * r; p.push(x, height(x, z) + 0.1, z); u.push(i / SEG, r < 1 ? -2 : -1); f.push(h, n); }
    for (let i = 0; i < SEG; i++) { const a = o + i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  });
  const m: Mesh = new BMesh('f1-winds', stage.scene), d = new VertexData(); d.positions = p; d.uvs = u; d.indices = ix; d.applyToMesh(m); m.setVerticesData('fdata', new Float32Array(f), false, 2);
  m.material = fx(bag, 'f1-wind', `${FX_HEAD}
attribute vec2 uv; attribute vec2 fdata; varying vec2 vU; varying vec2 vD; varying vec3 vP;
void main(){ vU=uv; vD=fdata; vP=position; gl_Position=viewProjection*vec4(position,1.); }`, `precision highp float; varying vec2 vU; varying vec2 vD; varying vec3 vP; ${FX_FOG}
float h1(float n){ return fract(sin(n*127.1)*43758.5453); }
void main(){
  float a; vec3 c=vec3(1.,.985,.93);
  if(vU.y<-.5){ float r=vU.y+2.; float arc=smoothstep(.25,.95,sin(vU.x*18.85+uT*1.7+r*2.2)*.5+.5); a=sin(r*3.1416)*arc*.5; }
  else {
    float y=vU.y*vD.x, s=vU.x*13.+y*.16+vD.y*3.1, id=floor(s), x=fract(s)-.5, k=h1(mod(id,13.)+vD.y*17.);
    float run=fract(y*(.075+k*.05)-uT*(.34+k*.3)+k*7.); float tail=smoothstep(.45,.97,run)*smoothstep(1.,.97,run);
    a=tail*smoothstep(.16*run,.0,abs(x))*.62; a*=smoothstep(0.,.06,vU.y)*smoothstep(1.,.72,vU.y)*step(.25,k);
  }
  float dist=distance(vP,uCam); a*=smoothstep(1.2,4.,dist)*mix(1.,.55,smoothstep(30.,90.,dist))*fogK(vP);
  if(a<.004) discard; gl_FragColor=vec4(c,a); }`, { attributes: ['uv', 'fdata'], blend: 'mix' });
  m.isPickable = false; m.freezeWorldMatrix(); bag.add(m);
  return { update(time: number, cam: Vector3) { const on = cam.x < -5 && cam.x > -260 && cam.z > -110; if (on !== m.isEnabled(false)) m.setEnabled(on); if (on) bindFx(bag, time, cam); }, dispose() { bag.dispose(); } };
}
