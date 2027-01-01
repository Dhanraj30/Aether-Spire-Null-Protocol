import type { Material, Mesh } from '@babylonjs/core';
import { FLOORS } from '../core/data';
import { groundAt } from '../core/height';
import type { Find, FloorId } from '../core/types';
import type { Stage } from '../render/stage';
import { glow, toon } from '../render/toon';
import { crystal } from './citadel';
import { Halos, hex, Kit, mix, mul, type RGB } from './floor1-geo';

const TAU = Math.PI * 2, NEAR = 60;
const STYLE: Record<FloorId, { light: RGB; stone: RGB; wood: RGB; metal: RGB }> = {
  1: { light: hex('#ffc766'), stone: hex('#e9d8bd'), wood: hex('#9a6a48'), metal: hex('#dcae62') },
  22: { light: hex('#6fe9d0'), stone: hex('#a9b8ae'), wood: hex('#7b5a44'), metal: hex('#8fc4b6') },
  41: { light: hex('#a8e6ff'), stone: hex('#b4c6d4'), wood: hex('#8a5a44'), metal: hex('#b8d2e2') },
  75: { light: hex('#8fb4ff'), stone: hex('#6d739a'), wood: hex('#55435c'), metal: hex('#aab4d8') },
};

function chest(k: Kit, s: (typeof STYLE)[1]) {
  k.box('paint', 0, 0, 0, 1.04, 0.5, 0.66, { color: s.wood, ao: 0.6 });
  k.surf('paint', 8, 1, (u, v) => { const a = (u - 0.5) * Math.PI; return [(v - 0.5) * 1.04, 0.5 + Math.cos(a) * 0.24, Math.sin(a) * 0.34]; }, { side: [0, 1, 0], tint: (u) => mul(s.wood, 0.85 + 0.25 * Math.cos((u - 0.5) * 3)) });
  for (const e of [-1, 1]) k.surf('paint', 8, 1, (u, v) => { const a = (u - 0.5) * Math.PI; return [e * 0.52, 0.5 + Math.cos(a) * 0.24 * v, Math.sin(a) * 0.34 * v]; }, { side: [e, 0, 0], color: mul(s.wood, 0.8), ink: 0 });
  for (const x of [-0.42, 0, 0.42]) {
    k.box('steel', x, -0.01, 0, 0.09, 0.53, 0.7, { color: s.metal });
    k.surf('steel', 10, 1, (u, v) => { const a = (u - 0.5) * Math.PI; return [x + (v - 0.5) * 0.09, 0.5 + Math.cos(a) * 0.265, Math.sin(a) * 0.365]; }, { side: [0, 1, 0], color: s.metal });
  }
  k.box('steel', 0, 0.36, 0.36, 0.2, 0.24, 0.05, { color: mul(s.metal, 1.1) }); k.ball('lit', 0, 0.48, 0.39, 0.045, 0.045, 0.03, 8, { color: s.light, ink: 0 });
}
function shrine(k: Kit, s: (typeof STYLE)[1]) {
  k.lathe('stone', 0, 0, 0, [[0.95, 0], [0.95, 0.16], [0.78, 0.18], [0.76, 0.32], [0, 0.33]], 8, { color: s.stone, ao: 0.6 });
  k.surf('stone', 12, 10, (u, v) => { const a = u * TAU, w = 0.4 * (1 - v * 0.28) * (v > 0.86 ? Math.sqrt(Math.max(0, 1 - ((v - 0.86) / 0.14) ** 2)) : 1), q = Math.max(Math.abs(Math.sin(a)), Math.abs(Math.cos(a))) ** 0.7; return [Math.sin(a) * w / q, 0.32 + v * 1.5, Math.cos(a) * w * 0.55 / q]; }, { wrap: true, tint: (_u, v) => mul(s.stone, 0.72 + v * 0.35) });
  k.lathe('lit', 0, 0.98, 0.27, [[0.02, 0]], 3, { color: s.light, ink: 0 });
  k.surf('lit', 28, 1, (u, v) => { const a = u * TAU, r = 0.15 + v * 0.022; return [Math.sin(a) * r, 1.25 + Math.cos(a) * r, 0.215]; }, { wrap: true, side: [0, 0, 1], color: s.light, ink: 0 });
  k.surf('lit', 1, 6, (u, v) => [(u - 0.5) * 0.03 * (1 - v * 0.6), 0.72 + v * 0.62, 0.225 - v * 0.012], { side: [0, 0, 1], color: s.light, ink: 0 });
  for (const [x, z, h] of [[-0.55, 0.42, 0.16], [0.5, 0.5, 0.1], [0.62, 0.2, 0.2]]) { k.cyl('paint', x, 0.32, z, 0.05, 0.045, h, 8, { color: hex('#fff1d6'), ink: 0 }); k.ball('lit', x, 0.36 + h, z, 0.018, 0.04, 0.018, 6, { color: hex('#ffe2a0'), ink: 0 }); }
}
/** A low waystone beside a view. */
function vista(k: Kit, s: (typeof STYLE)[1]) {
  k.box('stone', 0, 0, 0, 0.5, 0.86, 0.34, { color: s.stone, taper: 0.8, ao: 0.6 }); k.box('stone', 0, 0.86, 0, 0.6, 0.12, 0.46, { color: mul(s.stone, 1.05), rx: -0.25 });
  k.surf('steel', 20, 1, (u, v) => { const a = u * TAU, r = 0.05 + v * 0.13; return [Math.sin(a) * r, 0.99 + Math.cos(a) * r * 0.25, Math.cos(a) * r]; }, { wrap: true, side: [0, 1, 0], color: s.metal, ink: 0 });
  for (let i = 0; i < 4; i++) { const a = i * TAU / 4; k.rod('lit', [0, 1.02, 0], [Math.sin(a) * 0.15, 1.02 + Math.cos(a) * 0.04, Math.cos(a) * 0.15], 0.008, 4, { color: s.light, ink: 0 }); }
}
/** The sword itself, point down in a cracked stone. */
function relic(k: Kit, s: (typeof STYLE)[1], seed: number) {
  k.lathe('stone', 0, 0, 0, [[0.9, 0], [0.78, 0.2], [0.42, 0.42], [0, 0.46]], 9, { color: s.stone, ao: 0.6 });
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + seed; crystal(k, Math.sin(a) * (0.5 + (i % 2) * 0.2), 0.12, Math.cos(a) * (0.5 + (i % 2) * 0.2), 0.07 + (i % 3) * 0.025, 0.4 + (i % 3) * 0.2, seed * 7 + i, 0.35); }
  k.at(0, 0.36, 0, 0.4, () => {
    for (const e of [-1, 1]) k.surf('steel', 2, 8, (u, v) => { const w = 0.055 * (0.75 + 0.25 * v); return [(u - 0.5) * 2 * w, v * 0.92, e * 0.014 * (1 - Math.abs(u - 0.5) * 2)]; }, { side: [0, 0, e], tint: (u, v) => mix(hex('#dfe9f4'), s.light, 0.25 + 0.3 * (1 - v)) });
    k.box('steel', 0, 0.92, 0, 0.36, 0.05, 0.07, { color: s.metal }); k.cyl('paint', 0, 0.97, 0, 0.022, 0.026, 0.24, 8, { color: mul(s.wood, 0.7) }); k.ball('steel', 0, 1.24, 0, 0.042, 0.042, 0.042, 10, { color: s.metal }); k.ball('lit', 0, 0.945, 0.04, 0.026, 0.026, 0.02, 8, { color: s.light, ink: 0 });
  }, 1, 0.06, 0.05);
}
function sigil(k: Kit, s: (typeof STYLE)[1]) {
  k.lathe('stone', 0, 0, 0, [[0.7, 0], [0.7, 0.12], [0.42, 0.2], [0.34, 0.85], [0.52, 0.98], [0.52, 1.06], [0, 1.07]], 8, { color: s.stone, ao: 0.6 });
  k.at(0, 1.62, 0, 0, () => {
    for (const e of [-1, 1]) { k.surf('steel', 40, 2, (u, v) => { const a = u * TAU, r = v * 0.42; return [Math.sin(a) * r, Math.cos(a) * r, e * (0.05 - v * v * 0.02)]; }, { wrap: true, side: [0, 0, e], color: s.metal });
      for (const [r, w] of [[0.33, 0.025], [0.2, 0.018]]) k.surf('lit', 36, 1, (u, v) => { const a = u * TAU, q = r + v * w; return [Math.sin(a) * q, Math.cos(a) * q, e * 0.055]; }, { wrap: true, side: [0, 0, e], color: s.light, ink: 0 });
      k.surf('lit', 1, 1, (u, v) => [(u - 0.5) * 0.06 * (1 - v), -0.14 + v * 0.34, e * 0.058], { side: [0, 0, e], color: s.light, ink: 0 }); }
    k.surf('steel', 40, 1, (u, v) => { const a = u * TAU; return [Math.sin(a) * 0.42, Math.cos(a) * 0.42, (v - 0.5) * 0.06]; }, { wrap: true, side: 'out', color: mul(s.metal, 0.8), ink: 0 });
  });
}

export interface Finds { update(px: number, pz: number, time: number): void; take(id: string): void; dispose(): void }
/** Chests, shrines, view stones, swords in stone, the sigil and lost lights: everything in FloorDef.finds. */
export function buildFinds(stage: Stage, floor: FloorId, found: (id: string) => boolean): Finds {
  const { scene, shadows } = stage, s = STYLE[floor];
  const mats: Record<string, Material> = {
    paint: toon(scene, 'find-paint', '#ffffff', { rim: 0.35, rough: 0.75 }), stone: toon(scene, 'find-stone', '#ffffff', { rim: 0.25, rough: 0.85 }),
    steel: toon(scene, 'find-steel', '#ffffff', { rim: 0.4, rough: 0.32, metal: 0.8 }), lit: glow(scene, 'find-lit', '#ffffff'),
  };
  // Swords in stone use crystals, which ask for these names.
  mats.crystal = mats.lit; mats.glass = mats.lit;
  const all = FLOORS[floor].finds.filter((f) => f.kind !== 'legend').map((f: Find, i) => {
    const k = new Kit('find-' + f.id), halo = new Halos(), y = groundAt(f.x, f.z);
    k.at(f.x, y, f.z, f.yaw ?? 0, () => {
      if (f.kind === 'chest') chest(k, s); else if (f.kind === 'shrine') shrine(k, s); else if (f.kind === 'vista') vista(k, s); else if (f.kind === 'relic') relic(k, s, i + 1); else if (f.kind === 'sigil') sigil(k, s);
      else k.ball('lit', 0, 0.7, 0, 0.045, 0.045, 0.045, 10, { color: hex('#fff3c0'), ink: 0 });
    });
    const h = { chest: 0.55, shrine: 1.25, vista: 1, relic: 1.2, sigil: 1.62, light: 0.7, legend: 0 }[f.kind], small = f.kind === 'light';
    halo.add(f.x, y + h, f.z, small ? 0.55 : 1.5, small ? [0.75, 0.62, 0.3] : mul(s.light, 0.45), small ? 0.8 : 0.3, 0, 0.3);
    halo.build(scene, 'findHalo-' + f.id, 1);
    const meshes: Mesh[] = k.build(scene, mats, null).meshes;
    for (const m of meshes) if (!m.name.endsWith('-lit')) shadows.addShadowCaster(m, false);
    return { f, halo, meshes, open: found(f.id), on: true };
  });
  const gone = (f: Find) => f.kind === 'light' || f.kind === 'sigil';
  return {
    update(px, pz, time) {
      for (const a of all) {
        const near = Math.hypot(a.f.x - px, a.f.z - pz) < NEAR, on = near && !(a.open && gone(a.f));
        if (on !== a.on) { a.on = on; for (const m of a.meshes) m.setEnabled(on); }
        a.halo.mesh.setEnabled(near && !a.open); a.halo.update(time);
      }
    },
    take(id) { for (const a of all) if (a.f.id === id) a.open = true; },
    dispose() { for (const a of all) { for (const m of a.meshes) { shadows.removeShadowCaster(m, false); m.dispose(); } a.halo.dispose(); } new Set(Object.values(mats)).forEach((m) => m.dispose()); },
  };
}
