import { Color3, Material, Mesh, MirrorTexture, Plane, Scene, Vector3 } from '@babylonjs/core';
import { DUNGEON } from '../core/data';
import type { Circle, FloorId } from '../core/types';
import type { Stage } from '../render/stage';
import { glow, toon, toonLook, type ToonOpts } from '../render/toon';
import { bindFx, Crystals, Flames, Glows, Mist, Motes, newMood, Shafts } from './flame';
import { Bag, clamp, Geo, hex, lerp, noise, rng, smooth, type P, type RGB } from './floor22geo';
import { pointed } from './floor75arch';
import { dataTex } from './textures2';
import { Waterfalls } from './water';
import { bake, LampPlugin, Shallows, SwayPlugin } from './dungeon-fx';
import { barkTex, cutTex, floorTex, hangTex, wallTex, type Surf } from './dungeon-tex';
import { basket, bell, block, column, corner, dome, frame, passage, pave, polyR, round, shadeC, side, TAU, use, wallBay, world, type DKit, type Op, type Room } from './dungeon-kit';
import { bells, ember, medallion, sunken, type Ctx } from './dungeon-themes';
import { SealDoor } from './seal';
import { beamDust, panels, SpireLines, type LineLook } from './dungeon-lines';

export interface DungeonWorld {
  colliders: Circle[]; setInside(on: boolean): void; update(dt: number, time: number): void;
  /** Call when the sigil is taken: over three seconds the lines of light stop flowing and sink to a faint glow. calm(false) wakes them. */
  calm(on?: boolean): void;
  /** The door behind the sigil. */ seal: SealDoor;
  dispose(): void;
}

/** Walls stand 0.4 m outside the walkable circles. */
const room = (c: { x: number; z: number; r: number }, n: number): Room => ({ x: c.x, z: c.z, a: c.r + 0.4, n });
const c3 = Color3.FromHexString, C = (r: number, g: number, b: number) => new Color3(r, g, b);
/** Height of the piers and wall columns in the gallery, and the rise of the arches they carry. */
const SPRING = 5.6, RISE = 2.6, DRUM = 11.4;

interface Theme {
  style: DKit['style']; arch: (t: number) => number; wall: string; trim: string; ceil: string; pave: string; dark: string; moss: RGB; mossK: number;
  sun: string; sunI: number; dir: [number, number, number]; fill: string; ground: string; fillI: number; fog: string; fogD: number;
  shadow: Color3; bounce: Color3; rim: Color3; sky: Color3; horizon: Color3; mist: Color3; mistD: number;
  cool: Color3; warm: Color3; shaft: Color3; shaftK: number; sky0: RGB; sky1: RGB; caustic: number; low: number;
}
const THEMES: Record<FloorId, Theme> = {
  1: { style: 'ember', arch: round, wall: '#a38a70', trim: '#cbb494', ceil: '#84705c', pave: '#a8957a', dark: '#4a352b', moss: [0.44, 0.47, 0.22], mossK: 0.5,
    sun: '#ffdcae', sunI: 0.8, dir: [0.26, -0.9, 0.3], fill: '#ffcf9f', ground: '#5a3a34', fillI: 0.22, fog: '#3b2119', fogD: 0.0105, shadow: C(0.56, 0.48, 0.52), bounce: C(0.40, 0.30, 0.29), rim: C(1, 0.74, 0.46), sky: C(0.52, 0.40, 0.34), horizon: C(0.8, 0.45, 0.22), mist: C(0.42, 0.24, 0.16), mistD: 0.010,
    cool: C(1.25, 1.12, 0.84), warm: C(1.30, 0.72, 0.36), shaft: C(1, 0.87, 0.62), shaftK: 1.0, sky0: [1.5, 1.28, 0.9], sky1: [1.05, 0.95, 0.8], caustic: 0, low: 0.42 },
  22: { style: 'sunken', arch: basket, wall: '#66837f', trim: '#a3b8aa', ceil: '#4b6a6b', pave: '#7a8f86', dark: '#24403f', moss: [0.34, 0.38, 0.26], mossK: 0.55,
    sun: '#c4f4e8', sunI: 0.72, dir: [0.16, -0.94, 0.26], fill: '#a8e6dc', ground: '#1f4a4a', fillI: 0.24, fog: '#0c3036', fogD: 0.0125, shadow: C(0.46, 0.56, 0.60), bounce: C(0.26, 0.38, 0.41), rim: C(0.62, 1, 0.92), sky: C(0.30, 0.55, 0.55), horizon: C(0.12, 0.36, 0.38), mist: C(0.07, 0.24, 0.26), mistD: 0.012,
    cool: C(0.52, 0.98, 0.94), warm: C(1.35, 0.80, 0.38), shaft: C(0.55, 0.95, 0.88), shaftK: 0.7, sky0: [0.72, 1.4, 1.28], sky1: [0.4, 0.98, 0.95], caustic: 0.6, low: 0.42 },
  41: { style: 'sunken', arch: basket, wall: '#7f9fb6', trim: '#cfe2ee', ceil: '#6c8ca6', pave: '#9ab4c6', dark: '#1f3a54', moss: [0.84, 0.9, 0.96], mossK: 0.5,
    sun: '#cfeaff', sunI: 0.76, dir: [0.16, -0.94, 0.26], fill: '#b4d8f4', ground: '#28486a', fillI: 0.26, fog: '#123048', fogD: 0.0115, shadow: C(0.50, 0.60, 0.74), bounce: C(0.32, 0.44, 0.58), rim: C(0.74, 0.94, 1.1), sky: C(0.40, 0.58, 0.76), horizon: C(0.20, 0.40, 0.58), mist: C(0.12, 0.27, 0.42), mistD: 0.011,
    cool: C(0.60, 0.92, 1.18), warm: C(1.35, 0.80, 0.38), shaft: C(0.66, 0.90, 1.1), shaftK: 0.9, sky0: [0.95, 1.3, 1.6], sky1: [0.55, 0.95, 1.35], caustic: 0.25, low: 0.42 },
  75: { style: 'bells', arch: pointed, wall: '#33353f', trim: '#cdc5b6', ceil: '#262833', pave: '#2a2c36', dark: '#141726', moss: [0.3, 0.3, 0.36], mossK: 0,
    sun: '#c2ccff', sunI: 0.52, dir: [0.2, -0.9, 0.34], fill: '#8fa6dc', ground: '#1a2140', fillI: 0.2, fog: '#0a0f1a', fogD: 0.0105, shadow: C(0.46, 0.49, 0.60), bounce: C(0.26, 0.28, 0.38), rim: C(0.6, 0.74, 1), sky: C(0.16, 0.20, 0.36), horizon: C(0.10, 0.15, 0.32), mist: C(0.07, 0.09, 0.16), mistD: 0.010,
    cool: C(0.44, 0.64, 0.94), warm: C(1.1, 0.6, 0.32), shaft: C(0.56, 0.74, 1), shaftK: 0.62, sky0: [0.9, 1.05, 1.5], sky1: [0.45, 0.58, 1.0], caustic: 0, low: 0.40 },
};

/** The old script in the stone. Never red, and dimmer underfoot, so attack warnings keep the floor to themselves. */
const LINES: Record<FloorId, LineLook> = {
  1: { color: C(1.0, 0.66, 0.22), hot: C(1.5, 1.2, 0.7), idle: 0.62, pulse: 1.7, floor: 0.55 },
  22: { color: C(0.22, 1.0, 0.86), hot: C(0.8, 1.5, 1.4), idle: 0.55, pulse: 1.5, floor: 0.55 },
  41: { color: C(0.42, 0.86, 1.2), hot: C(1.0, 1.35, 1.6), idle: 0.55, pulse: 1.4, floor: 0.55 },
  75: { color: C(0.42, 0.56, 1.25), hot: C(0.95, 1.1, 1.6), idle: 0.66, pulse: 1.7, floor: 0.6 },
};

/** Walls, piers, vaults, floors and the way out: the same plan on every floor, in that floor's arches and stone. */
function shell(D: DKit, T: Theme): Ctx {
  const h = D.cut, hall = room(DUNGEON.hall, 8), gal = room(DUNGEON.gallery, 8), sec = room(DUNGEON.secret, 8), vault = room(DUNGEON.vault, 12), g = D.stone, open = T.style !== 'bells', dk = shadeC(D.wall, 0.7);
  const way = (w: number, spring: number, rise: number, depth: number): Op => ({ c: 0, w, spring, rise, depth, door: true });
  const cols = (R: Room, h: number, r: number) => { for (let k = 0; k < R.n; k++) { const [x, z] = corner(R, k, R.a - r * 0.2); column(D, D.cut, x, z, h, r, (k + 0.5) / R.n * TAU); } };
  // Hall.
  for (let k = 0; k < 8; k++) wallBay(D, g, frame(hall, k), side(hall), () => 0, () => 4.7, [k === 0 ? way(5.2, 2.9, 2.0 * 0.85, 0.6) : k === 4 ? way(4.4, 2.6, 1.8, 0.6) : { c: 0, w: 3.0, y: 0.5, spring: 2.5, rise: 1.35, depth: 0.8, trim: 0.11 }], D.wall);
  cols(hall, 4.5, 0.42); pave(D, hall); dome(D, hall, hall.a + 0.05, 4.6, 3.4, 0, 0.2);
  // Gallery: outer walls, eight piers, high arches, an upper storey and a dome.
  const GL = side(gal), lun = (s: number) => SPRING + RISE * D.arch(s / (GL / 2)) + 0.02;
  for (let k = 0; k < 8; k++) { const lo = (c: number): Op => ({ c, w: 1.9, y: 0.9, spring: 2.7, rise: 0.95, depth: open || k === 2 || k === 6 ? 0.7 : 1.35, trim: 0.1 }); wallBay(D, g, frame(gal, k), GL, () => 0, lun, [lo(-4.35), k === 2 ? way(3.6, 2.8, 1.75, 0.9) : k % 4 === 0 ? way(5.2, 2.9, 1.7, 0.9) : { c: 0, w: 4.6, spring: 3.1, rise: 1.9, depth: 1.5 }, lo(4.35)], D.wall); }
  cols(gal, SPRING, 0.52); pave(D, gal);
  const Pd = 10.5, a0 = Pd * Math.cos(Math.PI / 8), ai = a0 - 0.5, ao = a0 + 0.55, piers: [number, number][] = []; for (let k = 0; k < 8; k++) { const p = corner(gal, k, a0); piers.push(p); column(D, D.cast, p[0], p[1], SPRING, 0.78, (k + 0.5) / 8 * TAU); D.colliders.push({ x: p[0], z: p[1], r: 1.12 }); }
  for (let k = 0; k < 8; k++) {
    const f = frame(gal, k, ai), L = side(gal, ai), L2 = side(gal, ao), tri = (c: number): Op => ({ c, w: 1.25, y: 8.95, spring: 9.95, rise: 0.7, depth: 0.7, trim: 0.09, back: shadeC(D.wall, 0.5) });
    wallBay(D, g, f, L, (s) => SPRING + RISE * D.arch(s / (L / 2)), () => DRUM, [tri(-1.9), tri(0), tri(1.9)], D.wall);
    use(h, f).sheet(24, 2, (u, v) => { const t = u * 2 - 1; return [t * lerp(L, L2, v) / 2, SPRING + RISE * D.arch(t), -v * (ao - ai)]; }, [0, -1, 0], { uv: (u, v) => [v * 0.3, u * L * 0.3], col: () => D.trim });
    { const p: P[] = []; for (const [q, r, z] of [[0, 0.17, 0.03], [0.3, 0.1, 0.05]] as const) { p.length = 0; for (let e = 0; e <= 24; e++) { const t = -Math.cos(e / 24 * Math.PI); p.push([t * (L / 2 + q * 0.4), SPRING + RISE * D.arch(t) + q, z]); } use(h, f).tint(D.trim).tube(p, r, 6); } }
    use(h, f).tint(D.trim); const n = 6; for (let e = 0; e < n; e++) { const x = ((e + 0.5) / n - 0.5) * L; block(h, D.r, x, 8.45, 0.05, L / n * 0.985, 0.24, 0.42, 0.05, { rear: true }); block(h, D.r, x, DRUM - 0.12, 0.08, L / n * 0.985, 0.34, 0.6, 0.07, { rear: true }); }
    // Vault over the walk round the outside.
    g.at(gal.x, 0, gal.z, k / 8 * TAU).sheet(24, 12, (u, v) => { const t = u * 2 - 1, a = lerp(ao, gal.a, v); return [t * a * Math.tan(Math.PI / 8), SPRING + RISE * Math.max(D.arch(t), D.arch(v * 2 - 1)), a]; }, [0, -1, 0], { uv: (_u, _v, p) => [p[0] * 0.25, p[2] * 0.25], col: () => D.ceil });
    for (const s of [-1, 1]) { const p: P[] = []; for (let e = 0; e <= 14; e++) { const v = e / 14, t = (v * 2 - 1) * s, a = lerp(ao, gal.a, v); p.push([t * a * Math.tan(Math.PI / 8), SPRING + RISE * D.arch(t) - 0.07, a]); } h.at(gal.x, 0, gal.z, k / 8 * TAU).tint(D.trim).tube(p, 0.14, 6); }
    { const p: P[] = []; for (let e = 0; e <= 14; e++) { const v = e / 14, a = lerp(ao, gal.a, v), t = Math.tan(Math.PI / 8); p.push([t * a, SPRING + RISE * D.arch(v * 2 - 1) - 0.06, a]); } h.tint(D.trim).tube(p, 0.2, 6); }
    const [px, pz] = corner(gal, k, ai + 0.02); h.at(px, 0, pz).tint(D.trim).lathe(0, SPRING, 0, [[0.34, 0], [0.24, 0.3], [0.22, DRUM - SPRING - 0.9], [0.32, DRUM - SPRING - 0.55], [0.46, DRUM - SPRING - 0.1], [0.46, DRUM - SPRING + 0.1]], 12);
  }
  const galH = 5.2, galOc = open ? 2.4 : 0.9, top = dome(D, gal, ai + 0.05, DRUM + 0.1, galH, galOc, 0.22);
  // Vault: twelve sides, one of them opened into a deep niche behind the sigil.
  for (let k = 0; k < 12; k++) wallBay(D, g, frame(vault, k), side(vault), () => 0, () => 7.6, [k === 0 ? { c: 0, w: 5.7, spring: 4.2, rise: 2.7, depth: 3.4, trim: 0.17, back: shadeC(D.wall, 0.8) } : k === 6 ? way(5.2, 2.9, 1.7, 0.9) : { c: 0, w: 4.0, spring: 3.3, rise: 1.9, depth: k === 1 || k === 11 ? 1.4 : 1.1 }], D.wall);
  cols(vault, 7.4, 0.46); pave(D, vault); const vH = 5.8, vOc = open ? 1.8 : 0, vTop = dome(D, vault, vault.a + 0.05, 7.5, vH, vOc, 0.24);
  for (let k = 0; k < 12; k++) { use(h, frame(vault, k)).tint(D.trim); const L = side(vault); for (let e = 0; e < 5; e++) block(h, D.r, ((e + 0.5) / 5 - 0.5) * L, 7.32, 0.06, L / 5 * 0.985, 0.34, 0.5, 0.07, { rear: true }); }
  { const f = frame(vault, 0); D.cast.at(f.x, 0, f.z, f.ry).tint(D.trim); for (const [y, z, w] of [[0, 0.12, 5.6], [0.2, -0.42, 5.5]] as const) for (let e = 0; e < 5; e++) block(D.cast, D.r, ((e + 0.5) / 5 - 0.5) * w, y, (z - 3.35) / 2, w / 5 * 0.985, 0.2, z + 3.35, 0.04); }
  // Secret room.
  for (let k = 0; k < 8; k++) wallBay(D, g, frame(sec, k), side(sec), () => 0, () => 3.5, [k === 6 ? way(3.6, 2.2, 1.1, 0.5) : { c: 0, w: 2.6, y: k === 3 ? 0 : 0.62, spring: 1.9, rise: 0.95, depth: 0.5, trim: 0.09 }], dk);
  cols(sec, 3.35, 0.32); pave(D, sec); dome(D, sec, sec.a + 0.05, 3.4, 2.1, 0, 0.14);
  // Passages.
  passage(D, frame(gal, 4, gal.a + 0.9), DUNGEON.gallery.z - gal.a - 0.9 - (hall.z + hall.a + 0.6), 2.6, 2.9, 1.7); passage(D, frame(gal, 0, gal.a + 0.9), vault.z - vault.a - 0.9 - (gal.z + gal.a + 0.9), 2.6, 2.9, 1.7); passage(D, frame(gal, 2, gal.a + 0.9), sec.x - sec.a - 0.5 - (gal.x + gal.a + 0.9), 1.8, 2.8, 1.75);
  // The stair up and out, ending in daylight.
  const sf = frame(hall, 4, hall.a + 0.6), rake = (z: number) => Math.max(0, -z - 0.5) * 0.56; passage(D, sf, 8.4, 2.2, 2.6, 1.8, { rake, floor: false, ribs: 3 });
  D.cast.at(sf.x, 0, sf.z, sf.ry).tint(D.trim); for (let k = 0; k < 16; k++) for (let e = 0; e < 3; e++) block(D.cast, D.r, (e - 1) * 1.47, k * 0.28 - 0.3, -0.75 - k * 0.5, 1.45, 0.58, 0.56, 0.035);
  { const z = -8.35, y = rake(z), n = 16; for (let k = 0; k < n; k++) { const x0 = lerp(-2.2, 2.2, k / n), x1 = lerp(-2.2, 2.2, (k + 1) / n), hh = (x: number) => y + 2.6 + 1.8 * D.arch(x / 2.2); D.ember.at(sf.x, 0, sf.z, sf.ry).face([[x0, y - 0.6, z], [x1, y - 0.6, z], [x1, hh(x1), z], [x0, hh(x0), z]], [0, 0, 1], [[0, 0], [0, 0], [0, 0], [0, 0]], [T.sky1, T.sky1, T.sky0, T.sky0]); } }
  const lp = world(sf, 0, 0, -6), lq = world(sf, 0, 0, -1.5); D.lamps.push({ x: lp[0], y: 6, z: lp[2], r: 10, k: 2.4, ch: 0 }, { x: lq[0], y: 3.2, z: lq[2], r: 7.5, k: 1.3, ch: 0 }); D.halos.push({ x: lp[0], y: 6, z: lp[2] - 1, s: 4.6, c: [T.shaft.r, T.shaft.g, T.shaft.b], a: 0.5 }); D.pools.push({ x: 200, y: 0.035, z: hall.z - hall.a + 1.4, s: 3.8, c: [T.shaft.r, T.shaft.g, T.shaft.b], a: 0.36 });
  // Light wells above the two domes.
  if (open) for (const [z, y, r] of [[gal.z, top, galOc], [vault.z, vTop, vOc]] as const) { g.at().tint(D.trim).sheet(24, 2, (u, v) => [200 + Math.cos(u * TAU) * r, y + v * 1.3, z + Math.sin(u * TAU) * r], (p) => [200 - p[0], 0, z - p[2]], { loop: true }); D.ember.at().sheet(24, 3, (u, v) => [200 + Math.cos(u * TAU) * r * v, y + 1.25, z + Math.sin(u * TAU) * r * v], [0, -1, 0], { loop: true, col: (_p, _n, _u, v) => (v < 0.6 ? T.sky0 : T.sky1) }); }
  return { hall, gal, sec, vault, piers, pierR: 0.78, galTop: (q) => DRUM + galH * D.arch(Math.min(1, q / ai)), vaultTop: (q) => 7.5 + vH * D.arch(Math.min(1, q / vault.a)), beams: [{ a: world(sf, -0.6, 7.2, -7) as P, b: [199.2, 0, hall.z - 5.6] as P, w0: 1.0, w1: 1.7, k: 0.55 }, { a: world(sf, 0.7, 7, -7) as P, b: [201, 0, hall.z - 6.6] as P, w0: 0.8, w1: 1.4, k: 0.5 }], falls: [], bells: [] };
}

/** The Blue Throat: ice has run down every wall and grown back up from the floor. It keeps to the walls, where nobody walks. */
function frozen(D: DKit, X: ReturnType<typeof shell>) {
  const q = rng(4177), g = D.shard; for (const R of [X.gal, X.vault, X.hall]) { const n = R.a > 9 ? 30 : 16; for (let i = 0; i < n; i++) { const f = (i + q() * 0.7) / n * TAU; if (Math.abs(Math.sin(f)) < 0.34 || Math.abs(Math.cos(f)) < 0.34) continue; const d = R.a - 0.35, x = R.x + Math.sin(f) * d, z = R.z + Math.cos(f) * d;
    for (let k = 0; k < 4; k++) { const h = (k ? 0.4 : 0.9) + q() * 0.9, w = h * 0.13; g.at(x + (q() - 0.5) * 0.9, -0.1, z + (q() - 0.5) * 0.9, f + Math.PI, 0.15 + q() * 0.4, (q() - 0.5) * 0.5).tint([0.5, 0.8, 1]).lathe(0, 0, 0, [[w * 0.7, 0], [w, h * 0.55], [w * 0.7, h * 0.78], [0, h]], 6, { flat: true }); }
    for (let k = 0; k < 5; k++) { const h = 0.5 + q() * 1.5, a = f + (q() - 0.5) * 0.2, e = R.a - 0.1 - q() * 0.5, w = 0.03 + h * 0.045; g.at(R.x + Math.sin(a) * e, 0, R.z + Math.cos(a) * e).tint([0.6, 0.86, 1]).lathe(0, 4.1 - h, 0, [[0, 0], [w * 0.6, h * 0.5], [w, h]], 6); } } }
}
export async function buildDungeon(stage: Stage, floor: FloorId): Promise<DungeonWorld> {
  const { scene, sun, sky: fill } = stage, T = THEMES[floor], bag = new Bag(stage), mood = newMood(), r = rng(9100 + floor), env = { caustic: T.caustic }, colliders: Circle[] = [];
  mood.torch.copyFrom(T.cool); mood.warm.copyFrom(T.warm); if (floor === 75) { mood.blueIn = c3('#d6ecff'); mood.blueOut = c3('#3a7af0'); }
  const geo = (uv: number) => { const g = new Geo(); g.uv = uv; return g; };
  const D: DKit = { stone: geo(0.25), cut: geo(0.4), cast: geo(0.4), floor: geo(0.25), org: geo(0.5), iron: new Geo(), warm: new Geo(), wood: new Geo(), glass: new Geo(), ember: new Geo(), leaf: new Geo(), shard: new Geo(), flames: [], halos: [], pools: [], lamps: [], colliders, r, arch: T.arch, style: T.style, wall: hex(T.wall), trim: hex(T.trim), ceil: hex(T.ceil), pave: hex(T.pave), dark: hex(T.dark) };
  const X = shell(D, T); medallion(D, X.gal.x, X.gal.z, 7.4, shadeC(floor === 75 ? D.trim : D.pave, floor === 75 ? 0.85 : 1.22), 16); medallion(D, X.vault.x, X.vault.z, 9.2, shadeC(floor === 75 ? D.trim : D.pave, floor === 75 ? 0.85 : 1.22), 16); medallion(D, X.hall.x, X.hall.z, 4.4, shadeC(floor === 75 ? D.trim : D.pave, floor === 75 ? 0.7 : 1.18), 12);
  (floor === 1 ? ember : floor === 75 ? bells : sunken)(D, X); if (floor === 41) frozen(D, X); SealDoor.stonework(D);

  // ---------- baked shading ----------
  const { hall, gal, sec, vault } = X, rooms = [hall, gal, sec, vault], ways = DUNGEON.ways;
  /** Metres from the nearest wall or pier foot, inside the plan. */
  const edge = (x: number, z: number) => { let e = -9; for (const q of rooms) { const dx = x - q.x, dz = z - q.z, d = Math.hypot(dx, dz); if (d < q.a * 1.12) e = Math.max(e, polyR(q, Math.atan2(dx, dz)) - d); } for (let k = 0; k < 3; k++) { const w = ways[k], g = k === 1 ? 0.2 : 0.2; e = Math.max(e, k === 1 ? (x > w.x0 && x < w.x1 ? Math.min(z - w.z0 + g, w.z1 + g - z) : -9) : z > w.z0 && z < w.z1 ? Math.min(x - w.x0 + g, w.x1 + g - x) : -9); } for (const [px, pz] of X.piers) e = Math.min(e, Math.hypot(x - px, z - pz) - 1.05); return e; };
  const lit = (x: number, y: number, z: number) => { let s = 0; for (const l of D.lamps) { const dx = l.x - x, dz = l.z - z; if (dx > l.r || dx < -l.r || dz > l.r || dz < -l.r) continue; const q = Math.hypot(dx, l.y - y, dz) / l.r; if (q < 1) s += l.k * (1 - q) * (1 - q); } return clamp(s * 1.1); };
  const tone = (up: number) => (p: P, n: P, c: RGB): RGB => {
    const [x, y, z] = p, a = noise(x * 0.35, y * 0.4, z * 0.35), b = noise(x * 1.7 + 9, y * 1.5, z * 1.7), e = y < 0.05 && n[1] > 0.7 ? edge(x, z) : 0; let s = 0.78 + a * 0.3 + (b - 0.5) * 0.22;
    s *= lerp(T.low, 1.08, lit(x, y, z)); if (n[1] < 0.7) s *= 0.62 + 0.38 * smooth(0, 1.5, y); if (n[1] < -0.4) s *= 0.88; if (y < 0.05 && n[1] > 0.7) s *= 0.46 + 0.54 * smooth(-0.1, 2.2, e); s *= up;
    const w = 1 + (a - 0.5) * 0.14; let q: RGB = [c[0] * s * w, c[1] * s, c[2] * s / w];
    if (T.mossK) { const m = T.mossK * clamp(smooth(0.35, 0.9, n[1] + (b - 0.5) * 0.6) * smooth(0.45, 0.7, a + (y < 0.05 ? smooth(2.4, 0, e) * 0.35 : 0.12)) + (n[1] < 0.5 ? smooth(1.5, 0.1, y + (b - 0.5) * 1.6) * 0.6 : 0)); const M = 0.7 + b * 0.6; q = [lerp(q[0], T.moss[0] * M * s, m), lerp(q[1], T.moss[1] * M * s, m), lerp(q[2], T.moss[2] * M * s, m)]; }
    return q;
  };
  for (const g of [D.stone, D.cut, D.cast, D.floor]) g.shade(tone(1)); D.org.shade(tone(1.05)); if (floor === 41) D.leaf.shade((_p, _n, c) => { const k = 0.5 + (c[0] + c[1] + c[2]) * 0.45; return [0.66 * k, 0.84 * k, k]; }); /* what hung here froze */ D.leaf.shade((p, _n, c) => shadeC(c, lerp(0.55, 1.1, lit(p[0], p[1], p[2])))); D.iron.shade((p, _n, c) => shadeC(c, lerp(0.6, 1.1, lit(p[0], p[1], p[2])))); D.warm.shade((p, _n, c) => shadeC(c, lerp(0.7, 1.1, lit(p[0], p[1], p[2])) * (p[1] < 0.3 ? 0.85 : 1)));

  // ---------- materials ----------
  const own = (s: Surf) => { bag.add(s.map); bag.add(s.bump); return s; }, tWall = own(wallTex(scene, T.style)), tFloor = own(floorTex(scene, T.style)), tCut = own(cutTex(scene, T.style)), tBark = own(barkTex(scene)), tHang = bag.add(hangTex(scene)), data = bag.add(dataTex(scene));
  const mat = (name: string, o: ToonOpts, s: Surf | null, gloss: number) => { const m = bag.add(toon(scene, 'dg' + name, '#ffffff', { ...o, map: s?.map ?? o.map, bump: s?.bump })), l = new LampPlugin(m, mood, env); l.gloss = gloss; return { m, l }; };
  const wet = floor === 22 || floor === 41 ? 0.7 : floor === 75 ? 0.5 : 0.12, mStone = mat('Stone', { rough: floor === 1 ? 0.88 : 0.6, rim: 0.12 }, tWall, wet), mCut = mat('Cut', { rough: floor === 1 ? 0.85 : 0.6, rim: 0.2 }, tCut, wet), mFloor = mat('Floor', { rough: floor === 75 ? 0.2 : floor === 22 ? 0.5 : floor === 41 ? 0.3 : 0.85, rim: 0 }, tFloor, floor === 1 ? 0.15 : 0.9), mOrg = mat('Bark', { rough: 0.85, rim: 0.25 }, tBark, floor === 22 ? 0.4 : 0.1), mIron = mat('Metal', { rough: 0.42, metal: 0.55, rim: 0.4 }, null, 1.3), mWarm = mat('Cloth', { rough: 0.9, rim: 0.2 }, null, 0), mLeaf = mat('Hang', { rough: 0.9, rim: 0.15, map: tHang, twoSided: true }, null, 0), mLit = bag.add(glow(scene, 'dgLit', '#ffffff'));
  mLeaf.m.transparencyMode = Material.MATERIAL_ALPHATEST; mLeaf.m.alphaCutOff = 0.42; mLeaf.m.useAlphaFromDiffuseTexture = true; new SwayPlugin(mLeaf.m, mood);

  // ---------- meshes ----------
  const L = D.lamps, all: Mesh[] = [], solid: Mesh[] = [], put = (g: Geo, name: string, m: Material, o: { cast?: boolean; receive?: boolean; mirror?: boolean } = {}, sway?: Parameters<typeof bake>[5]) => { if (!g.i.length) return null; const q = bag.still(bake(g, 'dg' + name, m, scene, L, sway), o); all.push(q); if (o.mirror) solid.push(q); return q; };
  // Walls and ceilings stay out of the shadow map: the sun here only stands for the light in the room, and shadows come from piers, props and people.
  put(D.stone, 'Stone', mStone.m, { mirror: true }); put(D.cut, 'Cut', mCut.m, { mirror: true }); put(D.cast, 'Piers', mCut.m, { cast: true, mirror: true }); put(D.floor, 'Floor', mFloor.m); put(D.org, 'Org', mOrg.m, { cast: true, mirror: true }); put(D.iron, 'Metal', mIron.m, { mirror: true }); put(D.warm, 'Cloth', mWarm.m); put(D.ember, 'Lit', mLit, { receive: false, mirror: true });
  const cloth = floor === 75; put(D.leaf, 'Hang', mLeaf.m, {}, (_x, y, _z, v) => (cloth ? clamp((4.5 - y) / 4) * 0.8 : 1 - clamp((v % 0.5) * 2)) * (y < 0.9 && !cloth ? 0.35 : 1));
  const swing: Mesh[] = []; for (const b of X.bells) { const g = new Geo(); bell(g, b.x, b.y, b.z, b.s, [0.58, 0.57, 0.56], { seg: 40 }); const m = bake(g, 'dgBell', mIron.m, scene, L), top = b.y + b.s; m.setPivotPoint(new Vector3(b.x, top, b.z)); m.receiveShadows = true; bag.add(m); bag.cast(m); all.push(m); solid.push(m); swing.push(m); const c = new Geo(); c.at(b.x, 0, b.z).tint([0.3, 0.3, 0.36]); c.beam([0, top - 0.1, 0], [0, X.galTop(0) + 0.3, 0], 0.11, 8); const q = bag.still(bake(c, 'dgYoke', mIron.m, scene, L)); all.push(q); solid.push(q); }

  // ---------- effects ----------
  const N0 = scene.meshes.length, flames = D.flames.length ? new Flames(bag, mood, data, D.flames) : null, halos = new Glows(bag, mood, 'dgHalo', 'up', D.halos), pools = new Glows(bag, mood, 'dgPool', 'floor', D.pools), shafts = new Shafts(bag, 'dgShaft', X.beams, T.shaft); shafts.amount = T.shaftK;
  const dust = new Motes(bag, 'dgDust', { n: 150, box: new Vector3(24, 8, 24), y0: 0, size: floor === 75 ? 0.028 : 0.022, fall: floor === 1 ? 0.12 : -0.12, color: floor === 1 ? C(1, 0.74, 0.42) : floor === 22 ? C(0.55, 0.95, 0.85) : floor === 41 ? C(0.75, 0.95, 1.1) : C(0.62, 0.70, 0.95), add: true, twinkle: 0.7 }); dust.amount = 0.6;
  const lines = new SpireLines(bag, data, D, X, LINES[floor], floor === 1 ? [1, 3, 5, 6] : [0, 3, 4, 7], { spring: SPRING, rise: RISE }); solid.push(lines.upper);
  if (floor === 75) { panels(bag, [{ x: 207.3, y: 1.75, z: -58.4, ry: 0.55, w: 1.7, h: 1.0, tilt: 0.12 }, { x: 194.9, y: 1.7, z: -95.4, ry: -0.6, w: 1.5, h: 0.9, tilt: 0.12 }], C(0.55, 0.78, 1.35)); beamDust(bag, X.beams, 26, C(0.8, 0.95, 1.3)); }
  const extra: Motes[] = [dust]; if (floor === 1) extra.push(new Motes(bag, 'dgSpark', { n: 46, box: new Vector3(26, 7, 26), y0: 0, size: 0.034, fall: 0.7, color: C(1.5, 0.55, 0.14), add: true, twinkle: 0.9 })); if (floor === 22) extra.push(new Motes(bag, 'dgDrip', { n: 60, box: new Vector3(22, 9, 22), y0: 0, size: 0.022, fall: -6.5, color: C(0.6, 1, 0.95), add: true, twinkle: 0 }));
  const haze: { x: number; y: number; z: number; w: number; h: number; a: number }[] = []; for (const q of [gal, vault]) for (let k = 0; k < 8; k++) { const f = (k + 0.3) / 8 * TAU; haze.push({ x: q.x + Math.sin(f) * (q.a - 2.2), y: 0.8, z: q.z + Math.cos(f) * (q.a - 2.2), w: 4.5, h: 1.3, a: 0.22 }); } haze.push({ x: 200, y: 0.8, z: -86, w: 3, h: 1.2, a: 0.25 }, { x: 200, y: 0.8, z: -47, w: 3, h: 1.2, a: 0.25 });
  const mist = new Mist(bag, 'dgMist', data, haze, floor === 1 ? C(0.62, 0.42, 0.30) : floor === 22 ? C(0.42, 0.66, 0.64) : floor === 41 ? C(0.50, 0.68, 0.86) : C(0.30, 0.36, 0.58));
  let shards: Crystals | null = null; if (D.shard.i.length) { const m = bag.still(D.shard.build('dgShard', mLit, scene), { receive: false }); shards = new Crystals(bag, data, m, floor === 41 ? C(0.28, 0.66, 1.05) : C(0.20, 0.80, 0.74)); solid.push(m); } if (X.falls.length) new Waterfalls(bag, data, X.falls);
  if (floor !== 1) {
    const mirror = bag.add(new MirrorTexture('dgMirror', { width: 640, height: 360 }, scene, false)); mirror.mirrorPlane = new Plane(0, -1, 0, floor === 22 ? 0.03 : 0); mirror.renderList = [...solid, ...(flames ? [flames.mesh] : []), halos.mesh]; mirror.clearColor = c3(T.fog).toColor4(1);
    if (floor === 75) { mirror.adaptiveBlurKernel = 12; mFloor.m.reflectionTexture = mirror; mFloor.l.mirror = 0.55; }
    else { const g = new Geo(), dep = (x: number, z: number) => 0.34 - Math.max(0, edge(x, z)) * 0.115 + (noise(x * 0.33, z * 0.33) - 0.5) * 0.42; const film = (nu: number, nv: number, f: (u: number, v: number) => P) => g.at().sheet(nu, nv, f, [0, 1, 0], { uv: (_u, _v, p) => [dep(p[0], p[2]), 0] });
      for (const q of [hall, gal, vault]) film(q.n * 6, Math.round(q.a / 0.6), (u, v) => { const f = u * TAU, d = polyR(q, f, q.a + (q === hall ? 0.1 : 1.0)) * v; return [q.x + Math.sin(f) * d, 0.03, q.z + Math.cos(f) * d]; }); film(6, 14, (u, v) => [lerp(197.4, 202.6, u), 0.03, lerp(-90.5, -81.4, v)]); film(6, 12, (u, v) => [lerp(197.4, 202.6, u), 0.03, lerp(-50.6, -43.4, v)]); new Shallows(bag, data, mirror, g); }
  }
  const seal = new SealDoor(bag, floor, data, mCut.m, D);
  const mine = [...new Set([...all, ...scene.meshes.slice(N0)])], fxs = [halos, pools, shafts, mist, ...extra];
  await bag.ready([tWall.map, tFloor.map, tCut.map, tBark.map, tHang]);

  // ---------- the mood of the place ----------
  const dir = new Vector3(...T.dir).normalize(), LK = toonLook as Record<string, any>, mineSun = c3(T.sun), mineFill = c3(T.fill), mineGround = c3(T.ground), fog = c3(T.fog);
  const indoors = () => {
    sun.direction.copyFrom(dir); sun.diffuse.copyFrom(mineSun); sun.intensity = T.sunI; fill.diffuse.copyFrom(mineFill); fill.groundColor.copyFrom(mineGround); fill.intensity = T.fillI;
    scene.fogMode = Scene.FOGMODE_EXP2; scene.fogColor.copyFrom(fog); scene.fogDensity = T.fogD; scene.clearColor.set(fog.r, fog.g, fog.b, 1);
    toonLook.shadow.copyFrom(T.shadow); toonLook.ground.copyFrom(T.bounce); toonLook.rim.copyFrom(T.rim); toonLook.sky.copyFrom(T.sky); toonLook.horizon.copyFrom(T.horizon); toonLook.mist.copyFrom(T.mist); toonLook.mistDensity = T.mistD; toonLook.mistFalloff = 0.45;
  };
  let back: (() => void) | null = null;
  const remember = () => {
    const d = sun.direction.clone(), s = sun.diffuse.clone(), i = sun.intensity, a = fill.diffuse.clone(), b = fill.groundColor.clone(), f = fill.intensity, m = scene.fogMode, g = scene.fogColor.clone(), e = scene.fogDensity, c = scene.clearColor.clone(), look = Object.entries(LK).map(([k, v]) => [k, v instanceof Color3 ? v.clone() : v] as const);
    back = () => { sun.direction.copyFrom(d); sun.diffuse.copyFrom(s); sun.intensity = i; fill.diffuse.copyFrom(a); fill.groundColor.copyFrom(b); fill.intensity = f; scene.fogMode = m; scene.fogColor.copyFrom(g); scene.fogDensity = e; scene.clearColor.copyFrom(c); for (const [k, v] of look) { if (v instanceof Color3) LK[k].copyFrom(v); else LK[k] = v; } };
  };
  const show = (on: boolean) => { for (const m of mine) m.setEnabled(on); };
  show(false);
  return {
    colliders, seal,
    setInside(on) { if (on === !!back) return; show(on); if (on) { remember(); indoors(); } else { back!(); back = null; } },
    calm(on = true) { lines.calm(on, !back); },
    update(dt, time) {
      if (!back) return; indoors(); lines.update(dt); seal.update(dt, time); mood.time = time; const cam = scene.activeCamera; if (!cam) return;
      bindFx(bag, time, cam.globalPosition); flames?.update(); shards?.update(); for (const f of fxs) f.update();
      mLit.emissiveColor.setAll(floor === 1 ? 0.9 + 0.1 * Math.sin(time * 1.3) * Math.sin(time * 0.7 + 1) : 0.95 + 0.05 * Math.sin(time * 0.9));
      swing.forEach((m) => { m.rotation.x = Math.sin(time * 0.62) * 0.045; m.rotation.z = Math.sin(time * 0.47 + 1) * 0.02; });
    },
    dispose() { if (back) { back(); back = null; } bag.dispose(); },
  };
}
