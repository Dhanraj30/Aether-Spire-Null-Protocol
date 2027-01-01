import { type BaseTexture, Color3, Mesh, type StandardMaterial, VertexData } from '@babylonjs/core';
import { gfx } from '../render/gfx';
import type { Stage } from '../render/stage';
import { noiseTexture, toonLook } from '../render/toon';
import { Flames, bindFx, Glows, newMood } from './flame';
import { BIG, BOULDERS, CAMP_A, CAMP_B, CHAPEL, CHEST, CRAGS, CROSS, FENCES, inVale, nave, NAVE, naveAt, PIECES, RUBBLE, SIGN, SIGN_FARM, STATUE, URN_R, URNS, valeD, valeIn, VALE, WAYS, wayD, valeColliders } from './floor1-vale-plan';
import { GroundMist } from './floor22-wind';
import { Bag, clamp, lerp, noise, norm, rng, smooth } from './floor22geo';
import { Urns } from './floor1-urns';
import { Kit, type Spot } from './forest-kit';
import { yardD } from '../core/lodge';
import { Grove, type Kind } from './land-grove';
import { landMat, LandTex, type Shared } from './land-mat';

/**
 * Amberfell, the Woven Cross and Hollin Abbey, and the trees of the older country round them. Models: public/models/land.glb
 * (model-lab/land/kit.py). Everything streams in once the player leaves the town; until then the painted trees stand.
 */
export interface Painted { kind: string; x: number; y: number; z: number; ry: number; s: number; sy: number; c: [number, number, number] }
export interface ValeOpts { stage: Stage; height(x: number, z: number): number; /** Painted trees that give way to grown ones. */ painted(): Painted[]; /** Called when those stand. */ swap(): void }
const TAU = Math.PI * 2, tick = () => new Promise<void>((d) => setTimeout(d, 0));
/** Candle tips in a cluster: x, z, height (model-lab/land/out/candles.json). */
const WICKS = [[0, 0, 0.34], [0.13, 0.05, 0.22], [-0.12, 0.07, 0.27], [0.05, -0.13, 0.15], [-0.1, -0.11, 0.1], [0.21, -0.07, 0.11], [-0.22, -0.02, 0.16]];
type RGB = [number, number, number];

export function buildVale(o: ValeOpts) {
  const { stage } = o, { scene } = stage, gy = o.height, bag = new Bag(stage), nz = noiseTexture(scene) as BaseTexture, r = rng(90210), spots = new Map<string, Spot[]>(), low = gfx.quality === 'low';
  const put = (n: string, s: Spot) => { const l = spots.get(n); if (l) l.push(s); else spots.set(n, [s]); }, shade = (v: number, w = 0.1): RGB => { const a = v * (0.9 + r() * 0.2); return [a * (1 + r() * w), a, a * (1 - r() * w)]; };
  const chap = (x: number, z: number, y: number): [number, number, number] => { const c = Math.cos(CHAPEL.yaw), s = Math.sin(CHAPEL.yaw); return [CHAPEL.x + c * x + s * z, CHAPEL.y - 0.03 + y, CHAPEL.z - s * x + c * z]; };
  const tree = (n: string, x: number, z: number, s: number, ry: number, c: RGB, sink = 0.06, y = gy(x, z)) => { put(n, { x, y: y - sink * s, z, s, ry, c: /^birch/.test(n) ? [1, 1, 1] : shade(0.95, 0.1), moss: 0.12 }); put(n + 'crown', { x, y: y - sink * s, z, s, ry, c }); };
  const leafC = (n: string): RGB => { const v = 0.9 + r() * 0.25, g = r(); return /^birch/.test(n) ? [v * (0.68 + g * 0.24), v * 0.90, v * 0.86] : /^pine/.test(n) ? [v * (0.86 + g * 0.14), v * 0.94, v * 0.9] : [v * (0.92 + g * 0.42), v, v * 0.82]; };

  // ---------- big things ----------
  for (const [n, x, z, s, ry] of BIG) tree(n, x, z, s, ry, leafC(n));
  for (const [k, x, z, s, ry] of CRAGS) put('crag' + k, { x, y: gy(x, z) + 0.2 * s, z, s, ry, c: shade(0.92, 0.05), moss: 0.12 });
  for (const [k, x, z, s, ry] of BOULDERS) put('rock' + k, { x, y: gy(x, z) - 0.06, z, s, ry, c: shade(0.98, 0.06), moss: 0.05 });
  for (const [a, b, c, d] of FENCES) { const L = Math.hypot(c - a, d - b), n = Math.max(1, Math.round(L / 2.45)), ux = (c - a) / L, uz = (d - b) / L, ry = Math.atan2(-uz, ux); for (let i = 0; i < n; i++) { const t = ((i + 0.5) / n) * L, x = a + ux * t, z = b + uz * t; put('fence', { x, y: Math.min(gy(x, z), gy(x + ux, z + uz) + 0.1, gy(x - ux, z - uz) + 0.1) - 0.02, z, s: L / n / 2.45, ry, tz: Math.atan2(gy(x + ux * 1.2, z + uz * 1.2) - gy(x - ux * 1.2, z - uz * 1.2), 2.4), c: shade(1, 0.1), moss: -0.1 }); } }
  for (const [p, ry] of [[SIGN, 0.4], [SIGN_FARM, 1.3]] as const) put('signpost', { x: p.x, y: gy(p.x, p.z), z: p.z, s: 1, ry, c: [1, 1, 1], moss: 0 });
  // Split logs hold the edge of the way at the fork.
  for (const [w, s0, s1, e] of [[0, 68.6, 82.6, 1], [0, 64.6, 76.6, -1], [1, 6, 14, 1], [2, 5, 14, -1]] as const) for (let s = s0; s < s1; s += 2.5) { const [x, z, yaw] = WAYS[w].along(s, e * 1.75); put('log', { x, y: gy(x, z) + 0.02, z, s: 0.95 + r() * 0.12, ry: yaw + Math.PI / 2 + (r() - 0.5) * 0.16, tz: 0, c: shade(0.95), moss: 0.12 }); }
  // The abbey.
  const NY = NAVE.y - 0.04;
  for (const p of PIECES) { const [x, z] = nave(p.s, p.d), S = { x, y: NY + (p.dy ?? 0), z, s: p.scale ?? 1, ry: NAVE.yaw + p.turn, c: shade(1, 0.05), moss: 0.02 }; put(p.kind, S); if (p.ivy) put(p.kind.startsWith('wall') ? 'wallivy' : p.kind + 'ivy', { ...S, c: shade(0.95, 0.12) }); }
  for (let i = 0; i < 6; i++) for (const e of [-1, 1]) { const [x, z] = nave(2.2 + i * 4.4, e * 2.2); put('pave', { x, y: NY + 0.045, z, s: 1, ry: NAVE.yaw + (Math.floor(r() * 4) * Math.PI) / 2, c: shade(1, 0.04), moss: 0.14 }); }
  for (const [s, d] of [[4, -7], [12.5, 7], [30.2, 0.1], [21, 7.1], [-3.4, 0]] as const) { const [x, z] = nave(s, d); put('pave', { x, y: gy(x, z) + 0.0, z, s: 0.98, ry: NAVE.yaw, c: shade(0.95, 0.04), moss: 0.3 }); }
  for (const [n, s, d, t] of RUBBLE) { const [x, z] = nave(s, d); put(n, { x, y: gy(x, z) - 0.03, z, s: 1, ry: NAVE.yaw + t, c: shade(1, 0.05), moss: 0.1 }); }
  { const [x, z] = STATUE, y = gy(x, z) - 0.03, f = NAVE.yaw + Math.PI / 2; put('plinth', { x, y, z, s: 1, ry: f, moss: 0.1 }); put('statue', { x, y: y + 1.12, z, s: 1, ry: f, c: [0.95, 0.95, 0.9], moss: 0.05 }); }
  // The chapel under its roots, with the great tree on the bank above.
  { const [x, y, z] = chap(0, 0, 0), ry = CHAPEL.yaw; for (const n of ['chapel', 'bigroots']) put(n, { x, y, z, s: 1, ry, c: n === 'chapel' ? [0.96, 0.95, 0.92] : [0.95, 0.9, 0.82], moss: n === 'chapel' ? 0.05 : 0.18 }); put('lamp', { x, y, z, s: 1, ry, c: [0.12, 0.11, 0.1], moss: -1 });
    const t = chap(0.3, 4.4, 6.0); for (const n of ['giant', 'giantcrown']) put(n, { x: t[0], y: t[1], z: t[2], s: 1, ry: ry + 0.5, c: n === 'giant' ? [0.95, 0.9, 0.82] : [0.92, 1, 0.8], moss: 0.15 });
    for (const [k, a, b, h, s, g] of [[0, -4.6, 2.3, 1.6, 1.15, 0.3], [1, 4.9, 2.4, 1.4, 1.3, 1.6], [0, 0.2, 3.1, 4.7, 1.2, 2.2], [1, -7.6, 1.4, 0.8, 0.9, 4], [0, 8, 1.2, 0.9, 0.85, 5]] as const) { const q = chap(a, b, h); put('crag' + k, { x: q[0], y: q[1], z: q[2], s, ry: g, c: [0.8, 0.82, 0.74], moss: 0.38 }); } }
  const fires: Shared['fires'] = [], wax: Spot[] = []; for (const [x, z, y, s, g] of [[-2.05, -0.72, 0.7, 1.25, 0.2], [2.05, -0.72, 0.7, 1.2, 2.4], [-2.62, -0.62, 0.57, 0.95, 4], [2.62, -0.6, 0.57, 1, 1.1], [-1.35, -1.45, 0.15, 1.2, 3], [1.42, -1.42, 0.15, 1.1, 5.2], [-1.75, -2.1, 0.0, 0.95, 0.7], [1.95, -2.15, 0.0, 1, 1.9], [-1.0, -1.05, 0.32, 0.9, 2], [1.02, -1.0, 0.32, 0.85, 0.4]] as const) { const p = chap(x, z, y); wax.push({ x: p[0], y: p[1], z: p[2], s, ry: g, c: [0.92, 0.84, 0.66], moss: -1 }); }
  spots.set('candles', wax); fires.push([...chap(-1.9, -1.6, 0.85), 7.5], [...chap(1.9, -1.6, 0.85), 7.5], [...chap(0, -1.35, 3.35), 8]);
  const jars: { x: number; y: number; z: number; ry: number; s: number }[] = URNS.map(([s, d]) => { const [x, z] = nave(s, d); return { x, y: gy(x, z) - 0.01, z, ry: r() * TAU, s: 0.85 + r() * 0.3 }; }); spots.set('urn', jars.map((j) => ({ ...j, c: shade(0.95, 0.1), moss: -0.1 })));
  const solids = valeColliders(), free = (x: number, z: number, q: number) => solids.every((c) => Math.hypot(c.x - x, c.z - z) > c.r + q);

  // ---------- plants ----------
  /** 0 golden, .5 green, 1 moss. */
  const kindAt = (x: number, z: number): number => { const n = naveAt(x, z), a = smooth(9, 1, Math.max(-n.s - 2, Math.abs(n.d) - 8, n.s - 46)); return Math.max(smooth(-111, -124, z + (noise(x * 0.09, z * 0.09) - 0.5) * 9) * lerp(0.5, 0.34, smooth(-160, -172, x)), a * 0.92); };
  const sow = async () => {
    const wind = (v: number): RGB => { const a = v * (0.84 + r() * 0.3), w = r(); return [a * (0.94 + w * 0.2), a, a * (0.84 + r() * 0.2)]; }, lay = (n: string, x: number, z: number, s: number, c: RGB, dy = 0) => put(n, { x, y: gy(x, z) + dy, z, s, ry: r() * TAU, c });
    let k = 0; const st = low ? 1.05 : 0.8; for (let z = -178; z < -76; z += st) for (let x = -188; x < -90; x += st) {
      if (++k % 500 === 0) await tick(); const X = x + (r() - 0.5) * st * 1.1, Z = z + (r() - 0.5) * st * 1.1, d = valeD(X, Z); if (d > 13 || Z > -78 + noise(X * 0.2, 1) * 3) continue; const y = gy(X, Z); if (y < 1.5) continue; const w = wayD(X, Z), K = kindAt(X, Z), n = naveAt(X, Z), p = noise(X * 0.13 + 7, Z * 0.13), q = noise(X * 0.31 - 3, Z * 0.31), u = r(), slope = Math.abs(gy(X + 0.6, Z) - y) + Math.abs(gy(X, Z + 0.6) - y); if (slope > 1.1) continue;
      const camp = Math.hypot(X - CAMP_A.x, Z - CAMP_A.z) < CAMP_A.r - 1 || Math.hypot(X - CAMP_B.x, Z - CAMP_B.z) < CAMP_B.r - 1, cross = Math.hypot(X - CROSS.x, Z - CROSS.z), inN = n.s > -1 && n.s < 27 && Math.abs(n.d) < 4.7, yard = n.s > 26 && n.s < 35 && Math.abs(n.d) < 3.2; if (w < 1.0 + r() * 0.8 || cross < 3.3 || !free(X, Z, -0.1) || jars.some((j) => Math.hypot(j.x - X, j.z - Z) < 1.1)) continue;
      if (inN || yard) { if (u < 0.10 && Math.abs(n.d) > 1.2) lay('ivyground', X, Z, 0.4 + r() * 0.3, wind(0.9), 0.02); else if (u < 0.17 && Math.abs(n.d) > 1.6) lay('green', X, Z, 0.45 + r() * 0.3, wind(0.95)); continue; }
      if (K < 0.27) { const tall = 0.72 + p * 0.55, edge = smooth(1, 3.5, w); if (camp) { if (u < 0.75) lay('goldlow', X, Z, 0.6 + r() * 0.3, wind(0.85)); } else if (u < 0.80) { const c = wind(0.7), g = smooth(0.45, 0.62, noise(X * 0.09 + 31, Z * 0.09)); c[0] *= 1 - 0.2 * g; c[2] *= 1 - 0.1 * g; if (r() < 0.16 + 0.34 * g) lay('green', X, Z, 1.25 * tall * lerp(0.6, 1, edge), wind(1.25)); else lay(w < 2.4 ? 'goldlow' : 'gold', X, Z, 1.12 * tall * lerp(0.7, 1, edge), c); } else if (u < 0.80 + 0.17 * smooth(0.5, 0.7, q)) lay('rust', X, Z, 0.8 + r() * 0.45, wind(0.62)); else if (u > 0.965) lay(r() < 0.6 ? 'white' : 'blue', X, Z, 1 + r() * 0.3, [1, 1, 1]); }
      else if (K < 0.7) { const fl = smooth(0.42, 0.62, p) * smooth(7, 1.5, w); if (u < 0.30 * fl + 0.02) lay(q > 0.5 ? 'blue' : 'white', X, Z, 0.95 + r() * 0.4, [1, 1, 1]); else if (u < 0.74) lay('green', X, Z, 0.8 + r() * 0.6, wind(1.35)); else if (u < 0.86 && w > 2.4) lay('gold', X, Z, 0.6 + r() * 0.3, wind(1)); else if (u < 0.90 && w > 1.8) lay('thistle', X, Z, 0.9 + r() * 0.5, wind(1)); }
      else if (u < 0.42) lay('ivyground', X, Z, 0.6 + r() * 0.5, wind(0.95), 0.02); else if (u < 0.66) lay('green', X, Z, 0.55 + r() * 0.5, wind(0.9)); else if (u < 0.71) lay('thistle', X, Z, 0.9 + r() * 0.6, wind(1)); else if (u < 0.75) lay('white', X, Z, 0.9 + r() * 0.3, [1, 1, 1]);
    }
    // The edge of the walkable land: bushes, stones and tall weeds, so that nobody meets an invisible wall.
    for (const c of VALE) for (let a = r() * 0.1, s = 1.55 / c.r; a < TAU; a += s) { const e = 0.7 + r() * 0.8, x = c.x + Math.sin(a) * (c.r + e), z = c.z + Math.cos(a) * (c.r + e); if (valeD(x, z) < 0.45 || z > -79 || !free(x, z, 0.5)) continue; const y = gy(x, z), n = naveAt(x, z), u = r(); if (n.s > 33 && Math.abs(n.d) < 7) continue; const side = valeD(x - 3, z - 5) > 3 && gy(x - 3, z - 5) < y - 3; if (u < (side ? 0.22 : 0.5)) { const k = r() < 0.4 ? 1 : r() < 0.6 ? 0 : 2; put('bush' + k, { x, y: y - 0.05, z, s: 0.85 + r() * 0.45, ry: r() * TAU, c: kindAt(x, z) < 0.25 ? [1.12, 0.98, 0.66] : [0.95 + r() * 0.2, 1, 0.8] }); } else if (u < 0.68) put('rock' + Math.floor(r() * 3), { x, y: y - 0.1, z, s: 0.5 + r() * 0.5, ry: r() * TAU, c: shade(0.95, 0.06), moss: 0.12 }); else if (u < 0.8) put('rust', { x, y, z, s: 1.1 + r() * 0.3, ry: r() * TAU, c: [0.62, 0.68, 0.7] }); }
    // Woods on the slopes behind: birches near the cross, oaks lower down, pines uphill.
    for (let i = 0, n = 0; i < 9000 && n < 190; i++) { const x = -206 + r() * 118, z = -192 + r() * 112, d = valeD(x, z), y = gy(x, z); if (d < 2.6 || d > 46 || y < 3 || z > -80 || (x > -100 && z > -160)) continue; const sl = Math.abs(gy(x + 1.2, z) - y) + Math.abs(gy(x, z + 1.2) - y), m = naveAt(x, z); if (sl > 2.4 || (d < 14 && noise(x * 0.06, z * 0.06) < 0.46) || (m.s > 30 && m.s < 48 && Math.abs(m.d) < 9) || (Math.hypot(x + 160, z + 100) < 24 && d > 6 && r() < 0.6) || (spots.get('oak0')!.concat(spots.get('birch0')!, spots.get('pine0') ?? []).some((t) => Math.hypot(t.x - x, t.z - z) < 2.6))) continue; n++; const near = Math.hypot(x - CROSS.x, z - CROSS.z) < 32, u = r(), kd = near && u < 0.5 ? 'birch' + (r() < 0.6 ? 0 : 1) : y > 11.5 || d > 12 || u < 0.35 ? 'pine' + (r() < 0.62 ? 0 : 1) : 'oak' + (r() < 0.5 ? 0 : 1); const s = 0.82 + r() * 0.42, ry = r() * TAU, c = leafC(kd); /* The guildhouse keeps its clearing; the dice are thrown all the same, so the rest of the wood stays put. */ if (yardD(1, x, z) > 6.5) tree(kd, x, z, s, ry, c, 0.2); }
  };

  // ---------- ground ----------
  const CELL = 20, patches: Mesh[] = [], lay = (cx: number, cz: number, mat: StandardMaterial) => {
    const n = low ? 20 : 27, st = CELL / n, p: number[] = [], nn: number[] = [], sp: number[] = [], ix: number[] = [], ok: boolean[] = []; let any = false;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
      const x = cx + i * st, z = cz + j * st, y = gy(x, z), d = valeD(x, z), w = wayD(x, z), a = naveAt(x, z), inN = smooth(1.5, -0.5, Math.max(-a.s - 0.5, a.s - 27, Math.abs(a.d) - 5)), edge = Math.max(smooth(15, 6, d) * smooth(-76, -81, z + noise(x * 0.3, 3) * 3), z > -84 ? smooth(2.1, 1.1, w) * smooth(-50.6, -52.4, z) : 0), wide = 1.0 + 0.55 * noise(x * 0.35, z * 0.35) + smooth(6, 2, Math.hypot(x - CROSS.x, z - CROSS.z)) * 1.5, N = norm([gy(x - 0.35, z) - gy(x + 0.35, z), 0.7, gy(x, z - 0.35) - gy(x, z + 0.35)]), rough = (noise(x * 1.7, z * 1.7) - 0.5) * 0.06; let dark = 1; for (const c of solids) { const q = Math.hypot(c.x - x, c.z - z); if (q < c.r + 0.9) dark = Math.min(dark, lerp(0.42, 1, smooth(c.r * 0.7, c.r + 0.9, q))); }
      p.push(x, y + (0.045 + rough * smooth(0.8, 2.5, w)) * (1 - inN) * edge + 0.004, z); nn.push(...N); sp.push(smooth(wide + 0.8, wide - 0.5, w) * (1 - inN * 0.6), clamp(kindAt(x, z)), edge, dark); ok.push(edge > 0.01 && y > 0.5); any ||= ok[ok.length - 1];
    }
    if (!any) return; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j, b = a + n + 1; if (ok[a] || ok[b] || ok[a + 1] || ok[b + 1]) ix.push(a, b, b + 1, a, b + 1, a + 1); }
    const m = new Mesh('land-ground', scene), v = new VertexData(); v.positions = p; v.normals = nn; v.indices = ix; v.applyToMesh(m); m.setVerticesData('splat', sp, false, 4); m.material = mat; bag.still(m); m.setEnabled(false); patches.push(m);
  };

  // ---------- loading ----------
  const sh: Shared = { time: 0, cam: { x: 0, y: 0, z: 0 }, grow: 0, fires, flare: 1 }, tex = bag.add(new LandTex(scene)), kit = bag.add(new Kit(scene)), grove = bag.add(new Grove(stage, kit)), mood = newMood(); let dead = false, started = false, ready = false, failed = false, on = false, flames: Flames | null = null, glows: Glows | null = null, mist: GroundMist | null = null, urns: Urns | null = null;
  const frame = () => new Promise<void>((d) => scene.getEngine().onEndFrameObservable.addOnce(() => d()));
  const load = async () => {
    const S = bag.add(landMat(scene, 'landSolid', 'solid', tex, nz, sh)), T = bag.add(landMat(scene, 'landCrown', 'leaf', tex, nz, sh, { sway: 0.07 })), I = bag.add(landMat(scene, 'landIvy', 'leaf', tex, nz, sh, { sway: 0.05, thin: 0.6 })), G = bag.add(landMat(scene, 'landGrass', 'leaf', tex, nz, sh, { far: 58, sway: 0.13, thin: 0.42 })), g = bag.add(landMat(scene, 'landGround', 'ground', tex, nz, sh));
    await Promise.all([tex.load(), kit.load(`${import.meta.env.BASE_URL}models/land.glb`, frame), sow()]); if (dead) return;
    // Grown trees for the painted ones of the downs and the farms.
    for (const p of o.painted()) { const c = leafC(p.kind); if (/^bush/.test(p.kind)) put(p.kind, { x: p.x, y: p.y, z: p.z, s: p.s, ry: p.ry, c }); else tree(p.kind, p.x, p.z, p.s, p.ry, [c[0] * p.c[0], c[1] * p.c[1], c[2] * p.c[2]], 0.15, Math.min(p.y, 0.12 + Math.min(...[0, 1.6, 3.1, 4.7].map((q) => gy(p.x + Math.sin(q) * 0.8 * p.s, p.z + Math.cos(q) * 0.8 * p.s))))); }
    const big: Partial<Kind> = { cast: 1 }, K = (n: string): Kind => {
      if (/^(oak|birch|pine|lean|poplar|apple|giant)/.test(n)) return { mat: n.endsWith('crown') ? T : S, at: n.startsWith('giant') ? [30, 70, 170] : low ? [8, 26, 120] : /^(oak|poplar|apple)\d?crown/.test(n) ? [13, 34, 62, 190] : [13, 36, 190], cast: low ? 0 : 1 };
      if (/^bush/.test(n)) return { mat: T, at: [8, 22, 85], cast: 0, cell: 0 };
      if (/^(gold|goldlow|green|rust|blue|white|thistle|ivyground)$/.test(n)) return { mat: G, at: low ? [6, 40] : [10, 24, 58], cell: 6 };
      if (/ivy$/.test(n)) return { mat: I, at: [12, 34, 110], cast: 0 };
      if (/^(candles|lamp|urn|signpost)$/.test(n)) return { mat: S, at: [9, 45], cast: 0 };
      if (/^(pave)$/.test(n)) return { mat: S, at: [16, 60] }; if (/^(log|fence)$/.test(n)) return { mat: S, at: n === 'log' ? [12, 60] : [9, 24, 70], cast: 0, cell: 5 };
      return { mat: S, at: /^(rock|rubble|drums|stump|plinth|statue)/.test(n) ? [9, 26, 80] : [18, 46, 170], ...big };
    };
    for (let x = -200; x < -80; x += CELL) for (let z = -200; z < -50; z += CELL) { lay(x, z, g); await tick(); if (dead) return; }
    let t = performance.now(); for (const [n, l] of spots) { grove.add(n, l, K(n)); if (performance.now() - t > 3) { await frame(); if (dead) return; t = performance.now(); } }
    urns = bag.add(new Urns(kit, grove, jars, solids.filter((c) => c.r === URN_R), S));
    const tips = wax.flatMap((c) => WICKS.map(([x, z, h]) => { const a = Math.cos(c.ry), b = Math.sin(c.ry); return { x: c.x + (a * x + b * z) * c.s, y: c.y + h * c.s, z: c.z + (-b * x + a * z) * c.s, h: 0.11 + r() * 0.05, w: 0.045, warm: true }; })), L = fires[2]; flames = new Flames(bag, mood, nz, [...tips, { x: L[0], y: L[1] - 0.10, z: L[2], h: 0.24, w: 0.09, warm: true }]);
    glows = new Glows(bag, mood, 'valeGlow', 'up', [...wax.map((c) => ({ x: c.x, y: c.y + 0.35, z: c.z, s: 0.75, c: [0.9, 0.42, 0.13] as RGB, a: 0.20 })), { x: L[0], y: L[1], z: L[2], s: 1.5, c: [1, 0.55, 0.2] as RGB, a: 0.42 }]);
    const fog: ConstructorParameters<typeof GroundMist>[2] = []; for (let i = 0; i < 46; i++) { const x = -190 + r() * 100, z = -180 + r() * 96, d = valeD(x, z); if (d > 4 && d < 26 && gy(x, z) > 2) fog.push({ x, y: gy(x, z) - 0.5, z, w: 8 + r() * 8, h: 2.5 + r() * 3, a: 0.30 }); } mist = new GroundMist(bag, nz, fog, new Color3(0.86, 0.80, 0.62));
    const wait = (p: Promise<unknown>) => Promise.race([p.catch(() => {}), new Promise((d) => setTimeout(d, 6000))]), seen = new Set<unknown>(); for (const m of [...grove.meshes, ...patches]) { if (seen.has(m.material)) continue; seen.add(m.material); await wait((m.material as StandardMaterial).forceCompilationAsync(m, { useInstances: m.hasThinInstances })); await frame(); if (dead) return; }
    ready = true; o.swap();
  };
  const C = { sun: Color3.FromHexString('#ffdca0'), fog: new Color3(0.87, 0.82, 0.68), shade: new Color3(0.60, 0.62, 0.66), ground: new Color3(0.55, 0.47, 0.32) }; let inK = 0;
  return {
    colliders: solids, get ready() { return ready; }, get failed() { return failed; }, inside: valeIn, jars, grove,
    update(dt: number, time: number, cam: { x: number; y: number; z: number }) {
      sh.time = mood.time = time; sh.cam = cam; const out = cam.x > 100, want = !out && cam.x < -14;
      if (!started && want) { started = true; load().catch((e) => { if (dead) return; console.warn('Amberfell', e); failed = true; grove.hide(); }); }
      if (!ready) return; const show = !out && cam.x < 14; if (show !== on) { on = show; if (!on) { grove.hide(); for (const p of patches) p.setEnabled(false); flames!.mesh.setEnabled(false); glows!.mesh.setEnabled(false); urns!.hide(); } } if (!on) return;
      sh.grow = Math.min(1, sh.grow + dt * 0.9); sh.flare = 0.93 + 0.05 * Math.sin(time * 7.3) + 0.04 * Math.sin(time * 11.9 + 1.3); inK = valeIn(cam.x, cam.z); const f = scene.activeCamera?.getForwardRay(1).direction; grove.update(dt, cam, f ? Math.atan2(f.x, f.z) : 0);
      const close = Math.hypot(cam.x + 145, cam.z + 115) < 125; for (const p of patches) if (p.isEnabled(false) !== close) p.setEnabled(close); const by = Math.hypot(cam.x - CHAPEL.x, cam.z - CHAPEL.z) < 70; flames!.mesh.setEnabled(by); glows!.mesh.setEnabled(by);
      bindFx(bag, time, cam as any); flames!.update(); glows!.update(); urns!.update(dt); mist!.amount = inK * 0.5; mist!.update();
    },
    /** Every frame, after the floor's own light. */
    light() { if (inK <= 0 || !ready) return; const q = inK, { sun } = stage, L = toonLook; Color3.LerpToRef(sun.diffuse, C.sun, q * 0.7, sun.diffuse); Color3.LerpToRef(scene.fogColor, C.fog, q * 0.6, scene.fogColor); scene.fogDensity = lerp(scene.fogDensity, 0.0052, q); Color3.LerpToRef(L.mist, C.fog, q * 0.6, L.mist); L.mistDensity = lerp(L.mistDensity, 0.0075, q); Color3.LerpToRef(L.shadow, C.shade, q * 0.6, L.shadow); Color3.LerpToRef(L.ground, C.ground, q * 0.6, L.ground); },
    /** A blade struck here, towards yaw: old jars break. */
    strike: (x: number, z: number, yaw: number) => (ready ? urns!.strike(x, z, yaw) : 0),
    stats: () => grove.stats(),
    dispose() { dead = true; ready = false; bag.dispose(); },
  };
}
export type Vale = ReturnType<typeof buildVale>;
export { CHEST, inVale };
