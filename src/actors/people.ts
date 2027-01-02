import { groundAt, turned } from '../core/height';
import { SHEATH } from './sheaths';
import { Arms } from './swords';
import { BoundingInfo, Color3, Matrix, Mesh, Scene, StandardMaterial, Texture, TransformNode, Vector3 } from '@babylonjs/core';
import type { Entity, GearId } from '../core/types';
import { GEAR } from './gear';
import type { Stage } from '../render/stage';
import { glow, ink, painted, toon } from '../render/toon';
import type { ActorView } from './types';
import { Rig } from './rig';
import { makeStyle, type WeaponKind } from './people-moves';
import { buildHero, buildPartner, type Look, type Parts } from './people-body';
import { buildTownsfolk, type Outfit } from './people-town';
import { faceTexture, setFace, type Mood } from './faces';
import { tallness } from './leadpaint';
import { bumpPaint, rng, tint, type Geo } from './people-geo';
import type { HairStyle } from './hair';

export type PersonKind = 'hero' | 'vanguard' | 'smith' | 'merchant' | 'townsfolk' | 'guard' | 'climber';
const TM = new Matrix(), tmpV = new Vector3();
const SKINS = ['#f6d3b6', '#efc3a0', '#e0a981', '#c58a62', '#a06a48', '#7c4f38'];
const HAIRS = ['#6b4630', '#8f5b34', '#c08a4a', '#4a3a3c', '#a34f32', '#d8b678', '#7d7078'];
const CLOTHS = [['#8a5a3c', '#e3d5b8'], ['#5f7a4a', '#e6d9bd'], ['#7d4a5c', '#dccbb4'], ['#45687a', '#e2d6c2'], ['#a5743a', '#d9c6a4'], ['#6a5a86', '#e2d3c0'], ['#9a4b3a', '#e7d8ba']];
const EYES = ['#5c8a4e', '#4c7fa8', '#8a5a34', '#6d6a9a', '#3f8f88'];

function describe(kind: PersonKind, seed: number): { look: Look; outfit?: Outfit; weapon: WeaponKind } {
  const r = rng(seed * 31 + kind.length * 7 + 5), pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)]; r(); r();
  const base = { atlas: 1024, k: 0.86, q: 0.81, faceSize: 2048, bulk: 1, belly: 0 };
  if (kind === 'hero') return { weapon: 'blade', look: { ...base, atlas: 1536, k: 1.05, frame: { sh: 0.16, hw: 0.086, scale: 1 }, fem: false, hair: { style: 'tousled', color: '#263563', seed: 4 }, face: { skin: '#f5d3ba', iris: '#86b4de', brow: '#20253a', fem: false, age: 0, stern: true, eye: 0.066 } } };
  if (kind === 'vanguard') return { weapon: 'rapier', look: { ...base, frame: { sh: 0.14, hw: 0.088, scale: 0.965 }, fem: true, hair: { style: 'bob', color: '#d9dee6', streak: '#b23a48', seed: 9 }, face: { skin: '#f8d8c2', iris: '#8a6fc0', brow: '#8b93a3', fem: true, age: 0 } } };
  const npc = { ...base, q: 0.45, k: 0.68, atlas: 1024, faceSize: 1024 };
  if (kind === 'smith') return { weapon: 'hammer', outfit: { main: '#7b4d33', second: '#d8c8ac', pants: '#5a504c', leather: '#5f4030', trim: '#b98a4a', seed: 3 },
    look: { ...npc, frame: { sh: 0.196, hw: 0.1, scale: 1.05 }, fem: false, bulk: 1.24, belly: 0.4, hair: { style: 'balding', color: '#9c5b41', beard: 'full', seed: 5 }, face: { skin: '#dca27c', iris: '#5b7f8c', brow: '#8a5442', fem: false, age: 0.8, beard: '#8a5442', width: 1.07, jaw: 0.05, eye: 0.046 } } };
  // Stands in only until, or unless, climber.glb is there; his build also sets how the skeleton moves inside that model.
  if (kind === 'climber') return { weapon: 'none', outfit: { main: '#b4561f', second: '#d9c8a8', pants: '#3c3a45', leather: '#5d3823', trim: '#c08a3c', seed: 6 },
    look: { ...npc, frame: { sh: 0.186, hw: 0.104, scale: 1.02 }, fem: false, bulk: 1.05, belly: 0, hair: { style: 'short', color: '#33211b', seed: 7 }, face: { skin: '#cf9a74', iris: '#b8752a', brow: '#231713', fem: false, age: 0.1, eye: 0.05 } } };
  const guard = kind === 'guard', fem = !guard && (kind === 'merchant' ? seed % 2 === 0 : seed % 2 === 1), old = !guard && r() > 0.68, skin = pick(SKINS), col = tint(pick(HAIRS), '#c9c4c4', old ? 0.6 : 0), [main, second] = pick(CLOTHS), bulk = fem ? 0.97 + r() * 0.1 : 0.98 + r() * 0.14 + (guard ? 0.06 : 0);
  const style: HairStyle = guard ? 'short' : fem ? pick<HairStyle>(['bun', 'braid', 'long']) : old ? pick<HairStyle>(['balding', 'short']) : 'short', beard = !fem && r() > (guard ? 0.6 : 0.45) ? (old ? ('full' as const) : ('short' as const)) : undefined;
  return { weapon: guard ? 'spear' : 'none', outfit: { main, second, pants: pick(['#6a5a50', '#5b5f68', '#786655']), leather: pick(['#6b4732', '#5d4234', '#7a5638']), trim: pick(['#c98f3e', '#b5563e', '#4f8f8a', '#d9c08a']), seed: seed + 9, skirt: fem, vest: !fem && r() > 0.4, hat: kind === 'merchant' && !fem },
    look: { ...npc, frame: { sh: (fem ? 0.146 : 0.166) * (0.97 + bulk * 0.03), hw: 0.088, scale: (fem ? 0.945 : 1) * (0.97 + r() * 0.07) }, fem, bulk, belly: kind === 'merchant' ? 0.25 + r() * 0.3 : old ? 0.25 : r() * 0.12, hair: { style, color: col, beard, seed: seed + 2 },
      face: { skin, iris: pick(EYES), brow: tint(col, '#2a1a1c', 0.3), fem, age: old ? 1 : r() * 0.35, beard: beard && col, freckles: r() > 0.75, eye: fem ? 0.064 : 0.05 } } };
}

/** Weave and leather-grain bumps are the same for everyone, so each scene keeps one of each. */
const bumps = new WeakMap<Scene, Record<'weave' | 'grain' | 'brush', Texture>>();
function bumpSet(scene: Scene) {
  let b = bumps.get(scene); if (b) return b;
  const T = Math.PI * 2, r = rng(77), cells = Array.from({ length: 40 }, () => [r(), r()]), rows = Array.from({ length: 64 }, () => r());
  const mk = (n: string, size: number, f: (x: number, y: number) => number, k: number, tile: number) => painted(scene, 'people-' + n, size, (c, s) => bumpPaint(f, k)(c, s, s), tile);
  b = {
    weave: mk('weave', 64, (x, y) => (Math.sin(x * T * 8) * Math.sin(y * T * 8) > 0 ? Math.abs(Math.sin(x * T * 8)) : Math.abs(Math.sin(y * T * 8))), 0.045, 60),
    grain: mk('grain', 128, (x, y) => { let a = 9, b2 = 9; for (const [cx, cy] of cells) { const dx = Math.abs(x - cx), dy = Math.abs(y - cy), d = Math.hypot(Math.min(dx, 1 - dx), Math.min(dy, 1 - dy)); if (d < a) { b2 = a; a = d; } else if (d < b2) b2 = d; } return Math.min(1, (b2 - a) * 14); }, 0.35, 20),
    brush: mk('brush', 64, (_x, y) => rows[Math.floor(y * 64) % 64], 0.04, 8),
  };
  bumps.set(scene, b); return b;
}

/** `inside`: only the skeleton and what is carried are wanted, a modelled townsperson goes on top. */
export function createPerson(stage: Stage, kind: PersonKind, seed = 0, inside?: { fem: boolean; size: number; gear?: GearId }): ActorView & { rig: Rig } {
  const { scene, shadows } = stage, d = describe(kind, seed), l = d.look, kit = inside?.gear; if (kit) d.weapon = GEAR[kit].style; if (inside) { Object.assign(l, { atlas: 1024, faceSize: 64, fem: inside.fem, bulk: 1, belly: 0 }); l.frame = { sh: inside.fem ? 0.15 : 0.166, hw: 0.092, scale: inside.size }; } l.frame.scale *= tallness(kind); const lead = l.q > 0.8, bare = !!inside && (!!kit || d.weapon === 'none');
  const parts: Parts = kind === 'hero' ? buildHero(l) : kind === 'vanguard' ? buildPartner(l) : buildTownsfolk(l, d.outfit!, kind);
  const rig = new Rig(scene, l.frame, makeStyle(d.weapon, { hw: l.frame.hw, sh: l.frame.sh, scale: l.frame.scale, fem: l.fem, variant: seed, strap: kind === 'climber', flag: kit === 'banner', heavy: kit === 'bulwark' }), parts.chains, seed * 1.7 + kind.length, kind === 'hero' ? [SHEATH.hero, SHEATH.heroOff] : kind === 'vanguard' || kit === 'bulwark' ? [SHEATH.vanguard] : kit === 'twins' ? [SHEATH.hero, SHEATH.heroOff] : []);
  const root = new TransformNode('person-' + kind, scene); root.scaling.setAll(l.frame.scale);
  const map = painted(scene, `${kind}${seed}-${root.uniqueId}`, bare ? 4 : l.atlas, bare ? () => {} : parts.atlas.draw), faceTex = faceTexture(scene, l.face, l.faceSize), bump = bumpSet(scene);
  const mats = {
    cloth: toon(scene, 'person-cloth', '#ffffff', { map, bump: bump.weave, rough: 0.9, rim: 0.3 }), leather: toon(scene, 'person-leather', '#ffffff', { map, bump: bump.grain, rough: 0.55, rim: 0.25 }), metal: toon(scene, 'person-metal', '#ffffff', { map, bump: bump.brush, rough: 0.35, metal: 0.8, rim: 0.3 }),
    hair: toon(scene, 'person-hair', '#ffffff', { map, rough: 0.5, rim: 0.4 }), face: toon(scene, 'person-face', '#ffffff', { map: faceTex, rough: 0.6, rim: 0.25 }), glow: glow(scene, 'person-glow', '#ffffff'),
  };
  // Opaque draws are ordered by material id, and ink() writes no depth: people must be drawn after ground and sky
  // or their contours are painted over, even when a floor is built later than its people.
  mats.glow.backFaceCulling = false;
  const all: StandardMaterial[] = Object.values(mats); for (const m of all) m.uniqueId += 1e7;
  const meshes: Mesh[] = [], box = new BoundingInfo(new Vector3(-1.5, -0.4, -1.5), new Vector3(1.5, 3, 1.5));
  for (const k of ['cloth', 'leather', 'metal', 'hair', 'face', 'glow'] as const) {
    const g: Geo = parts[k]; if (!g.idx.length || (inside && (bare || k === 'hair' || k === 'face'))) continue;
    const m = g.build(`${kind}-${k}`, scene, rig.skeleton); m.material = mats[k]; m.parent = root; m.isPickable = false; m.receiveShadows = k !== 'glow';
    if (k !== 'glow') { ink(m, k === 'hair' ? 0.003 : 0.008); shadows.addShadowCaster(m); }
    // Bounds do not follow the skeleton, so frustum culling would drop people who walk away from their spawn point.
    m.setBoundingInfo(new BoundingInfo(box.minimum, box.maximum)); m.doNotSyncBoundingInfo = true; m.alwaysSelectAsActiveMesh = true; meshes.push(m);
  }

  // Blade and scabbard are one mesh of their own, so another sword can be worn at any moment.
  const arms = kind === 'hero' || kind === 'vanguard' ? new Arms(stage, kind, l.frame, rig.skeleton, root) : null; if (arms) { meshes.push(arms.mesh); all.push(arms.mat); }
  const out = parts.blades.map((b) => ({ base: new Vector3(), tip: new Vector3(), color: b.color })), single = out.slice(0, 1), none: typeof out = [];
  let lit = 0, flashT = 0, flashD = 1, blink = 1 + (seed % 3), cell = ''; const flashC = new Color3(), tmp = new Color3();
  const express = (e: Entity, dt: number, time: number) => {
    const a = e.action.name; blink -= dt; if (blink < -0.16) blink = 1.8 + ((time * 7.13) % 1) * 3.4;
    const mood: Mood = a === 'skill' || a === 'attack' || a === 'parry' || a === 'dash' ? 'fierce' : a === 'hurt' || a === 'stagger' || a === 'downed' || a === 'death' ? 'hurt' : a === 'talk' || a === 'heal' ? 'smile' : 'neutral';
    let col = blink > 0 ? 0 : blink > -0.04 || blink < -0.12 ? 1 : 2;
    if (a === 'death') col = 2; else if (col === 0 && a === 'talk' && Math.sin(time * 15) + Math.sin(time * 9.7) > 0.1) col = 3;
    if (mood + col !== cell) { cell = mood + col; setFace(faceTex, mood, col); }
  };
  return {
    rig, root, meshes, height: 1.75 * l.frame.scale,
    sync(e, dt, time) {
      if (arms?.tick(e.dual)) out.forEach((o, i) => { o.color = arms.color; parts.blades[i].tip.z = arms.reach(i) - 0.01; });
      rig.update(e, dt, time);
      root.position.set(e.x, groundAt(e.x, e.z) + rig.lift * l.frame.scale, e.z); root.rotation.y = e.yaw + rig.spin;
      // Turned over about the middle of the body, not the feet.
      const o = turned(e); root.rotation.x = o.x; root.rotation.z = o.z; if (o.x || o.z) { const h = o.y * l.frame.scale; Matrix.RotationYawPitchRollToRef(root.rotation.y, o.x, o.z, TM); Vector3.TransformCoordinatesFromFloatsToRef(0, h, 0, TM, tmpV); root.position.subtractInPlace(tmpV); root.position.y += h; }
      const W = root.computeWorldMatrix(true); express(e, dt, time);
      const fill = (e as Entity & { fill?: number }).fill ?? 0;
      if (fill !== lit) { lit = fill; for (const m of all) if (m !== mats.glow && m !== mats.metal) m.diffuseColor.set(1 + fill, 1 + fill * 0.95, 1 + fill * 0.88); }
      if (flashT > 0) { flashT = Math.max(0, flashT - dt); flashC.scaleToRef((flashT / flashD) * 0.7, tmp); for (const m of all) if (m !== mats.glow) m.emissiveColor.copyFrom(tmp); }
      for (let i = 0; i < parts.blades.length; i++) { const b = parts.blades[i], o = out[i]; Vector3.TransformCoordinatesToRef(rig.carry(b.bone, b.base, o.base), W, o.base); Vector3.TransformCoordinatesToRef(rig.carry(b.bone, b.tip, o.tip), W, o.tip); }
    },
    steps: () => rig.steps,
    grip: (o) => Vector3.TransformCoordinatesToRef(rig.palms(o), root.getWorldMatrix(), o),
    // Nothing to leave a trail with until the blade is out of its scabbard.
    blades: () => (rig.drawn < 0.7 ? none : rig.dual ? out : single),
    flash(color, dur) { flashC.copyFrom(Color3.FromHexString(color)); flashT = flashD = Math.max(0.01, dur); },
    dispose() { for (const m of meshes) { shadows.removeShadowCaster(m); m.dispose(); } for (const m of all) m.dispose(); map.dispose(); faceTex.dispose(); rig.dispose(); root.dispose(); },
  };
}
