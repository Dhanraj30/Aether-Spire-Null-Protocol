import { groundAt } from '../core/height';
import { AnimationGroup, AssetContainer, Color3, LoadAssetContainerAsync, Matrix, Mesh, Quaternion, StandardMaterial, Texture, TransformNode, Vector3, type AbstractMesh, type BaseTexture, type Material, type PBRMaterial } from '@babylonjs/core';
import type { ActionName, Archetype, Entity } from '../core/types';
import type { Stage } from '../render/stage';
import { ink, toon, toonLook } from '../render/toon';
import { createMonster, type MonsterKind } from './monsters';
import { createPerson, type PersonKind } from './people';
import { boneSlot, type Part } from './bonenames';
import { ANKLE, B, HIP_Y, armDir, palmDir } from './rig';
import { Drape, type Limb, type Post } from './drape';
import { faceCell, faceRow, setFace } from './faces';
import { wearGear } from './gear';
import { wearSuit } from './worn';
import { loadTown, townBody, type TownBody } from './town-model';
import { keepSheets, tallness } from './leadpaint';
import type { ActorView } from './types';

/**
 * Optional character files. Anything found in public/models replaces the built-in character of the same role;
 * anything missing, broken or unusable falls back to the built-in one, so the game never depends on them.
 */
const FILES: Partial<Record<Archetype, string[]>> = {
  hero: ['hero.glb', 'hero.vrm'], vanguard: ['vanguard.glb', 'partner.glb', 'partner.vrm'], climber: ['climber.glb'],
  ignis: ['boss_ignis.glb'], leviathan: ['boss_leviathan.glb'], colossus: ['boss_colossus.glb'], sentinel: ['boss_sentinel.glb'],
  shardling: ['mob_shardling.glb'], bogcrawler: ['mob_bogcrawler.glb'], rimewolf: ['mob_rimewolf.glb'], gravewisp: ['mob_gravewisp.glb'],
  cragstag: ['mob_cragstag.glb'], lanternmoth: ['mob_lanternmoth.glb'], hoarbear: ['mob_hoarbear.glb'], oathhusk: ['mob_oathhusk.glb'],
};
const HEIGHT: Partial<Record<Archetype, number>> = { hero: 1.75, vanguard: 1.69, climber: 2.0, ignis: 4.2, leviathan: 3.6, colossus: 4.9, rimewolf: 1.5, hoarbear: 2.4, sentinel: 4.6, shardling: 1.1, bogcrawler: 1.2, gravewisp: 1.8, cragstag: 3.5, lanternmoth: 2.2, oathhusk: 2.5 };
const TOWN = new Set<Archetype>(['smith', 'merchant', 'townsfolk', 'guard']);
const PEOPLE = new Set<Archetype>(['hero', 'vanguard', 'smith', 'merchant', 'townsfolk', 'guard', 'climber']);
interface Tune { height?: number; yaw?: number; weapon?: boolean; ink?: boolean }
interface Loaded { box: AssetContainer; tune: Tune; file: string }
const loaded = new Map<Archetype, Loaded>();
export const modelReport: string[] = [];

/** Dev servers answer a missing file with the index page, so the content is checked and not only the status. */
async function fetchModel(file: string): Promise<ArrayBuffer | null> {
  const r = await fetch(`${import.meta.env.BASE_URL}models/${file}`).catch(() => null);
  if (!r?.ok || (r.headers.get('content-type') ?? '').includes('text/html')) { void r?.body?.cancel(); return null; }
  const b = await r.arrayBuffer();
  if (b.byteLength < 20 || new TextDecoder().decode(b.slice(0, 4)) !== 'glTF') { modelReport.push(`${file}: not a binary glTF file, built-in character kept`); return null; }
  return b;
}
/** How many of the character files are through, for the loading screen. */
export const modelShare = { done: 0, all: 1 };
export async function loadModels(stage: Stage): Promise<void> {
  const cfg = await fetch(`${import.meta.env.BASE_URL}models/models.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({})) as Record<string, Tune>;
  const list = Object.keys(FILES) as Archetype[]; modelShare.all = list.length;
  await Promise.all(list.map(async (who) => {
    try {
    for (const file of FILES[who]!) {
      const data = await fetchModel(file); if (!data) continue;
      try {
        await import('@babylonjs/loaders/glTF/2.0');
        const url = URL.createObjectURL(new Blob([data]));
        try { loaded.set(who, { box: await LoadAssetContainerAsync(url, stage.scene, { pluginExtension: '.glb', pluginOptions: { gltf: { useSRGBBuffers: false } } }), tune: cfg[file.replace(/\.\w+$/, '')] ?? {}, file }); } finally { URL.revokeObjectURL(url); }
        if (who === 'hero' || who === 'vanguard') keepSheets(who, data, loaded.get(who)!.box);
        return;
      } catch (e) { modelReport.push(`${file}: could not be read (${(e as Error).message}), built-in character kept`); }
    }
    } finally { modelShare.done++; }
  }));
  await loadTown(stage, fetchModel, modelReport);
  for (const r of modelReport) console.warn('[models]', r);
}

/** `e` tells one townsperson from another: name and look. */
export function createActor(stage: Stage, who: Archetype, id: number, e?: Pick<Entity, 'name' | 'look'>): ActorView {
  const person = PEOPLE.has(who), m = loaded.get(who);
  if (e && TOWN.has(who)) try { const t = townBody(stage, who, e), v = t && wearModel(stage, who as PersonKind, id, { box: { transformNodes: t.nodes } as AssetContainer, tune: {}, file: t.file }, t); if (v) return v; } catch (err) { console.warn('[models]', `${e.name}: ${(err as Error).message}, built-in character used`); }
  if (m) try {
    const v = person ? wearModel(stage, who as PersonKind, id, m) ?? clipModel(stage, who, m) : clipModel(stage, who, m);
    if (v) { console.info(`[models] ${m.file} in use`); return v; }
    throw new Error(person ? 'no humanoid skeleton and no animation clips' : 'no animation clips');
  } catch (e) { loaded.delete(who); modelReport.push(`${m.file}: ${(e as Error).message}, built-in character kept`); console.warn('[models]', modelReport.at(-1)); }
  return person ? createPerson(stage, who as PersonKind, id) : createMonster(stage, who as MonsterKind);
}

// ------------------------------------------------------------------ shared body handling
export interface Body { root: TransformNode; holder: TransformNode; nodes: TransformNode[]; meshes: Mesh[]; mats: StandardMaterial[]; groups: AnimationGroup[]; face: Texture | null; /** Shows one of the 16 faces, for bodies that share the picture. */ mood?(mood: string, col: number, row: number): void; flash(color: string, dur: number): void; fill(k: number): void; tick(dt: number): void; dispose(): void }
function body(stage: Stage, m: Loaded, height: number): Body {
  const { scene, shadows } = stage, inst = m.box.instantiateModelsToScene((n) => n, false, { doNotInstantiate: true });
  const root = new TransformNode('model-root', scene), holder = new TransformNode('model-holder', scene); holder.parent = root;
  for (const r of inst.rootNodes) r.parent = holder;
  const nodes = holder.getDescendants(false).filter((n): n is TransformNode => n instanceof TransformNode);
  const made = new Map<Material | null, StandardMaterial>(), meshes: Mesh[] = [], glows = new Map<StandardMaterial, Color3>(); let face: Texture | null = null, lit = 0;
  const convert = (src: Material | null) => {
    let t = made.get(src); if (t) return t;
    const p = src as PBRMaterial | null, map = (p?.albedoTexture ?? (p as any)?.diffuseTexture ?? null) as BaseTexture | null, tint = p?.albedoColor ?? Color3.White();
    if (map) map.anisotropicFilteringLevel = 8;
    const metal = Math.min(1, p?.metallicTexture ? 0.25 : p?.metallic ?? 0);
    t = toon(scene, 'model-' + (src?.name ?? 'plain'), tint.toGammaSpace().toHexString(), { map: map as never, bump: (p?.bumpTexture ?? undefined) as never, rough: Math.max(src?.name === 'eye' ? 0.12 : src?.name === 'glass' ? 0.22 : 0.35, p?.roughness ?? 0.8), metal: metal * 0.8, rim: src?.name === 'hair' ? 0.12 : src?.name === 'eye' ? 0 : 0.3, ...(src?.name === 'glass' && { sss: 1, sssTint: '#ffb050' }) });
    // Molten glass, lamps: light of their own, which must survive a flash.
    if (p?.emissiveColor && p.emissiveColor.r + p.emissiveColor.g + p.emissiveColor.b > 0) glows.set(t, p.emissiveColor.scale(p.emissiveIntensity ?? 1));
    if (src) {
      t.sideOrientation = src.sideOrientation; t.backFaceCulling = src.backFaceCulling; t.twoSidedLighting = !src.backFaceCulling;
      t.invertNormalMapX = p!.invertNormalMapX; t.invertNormalMapY = p!.invertNormalMapY;
      // Hair cards and lashes: cut out rather than blend, so they sort correctly and cast shadows.
      if (map && src.transparencyMode) { map.hasAlpha = true; t.useAlphaFromDiffuseTexture = false; t.transparencyMode = 1; t.alphaCutOff = p!.alphaCutOff ?? 0.4; }
    }
    // A material called `face` holds 4 x 4 faces: moods downwards, eyes open / half / shut / speaking across.
    if (src?.name === 'face' && map instanceof Texture) { face = map; map.wrapU = map.wrapV = Texture.WRAP_ADDRESSMODE; }
    t.uniqueId += 1e7; made.set(src, t); return t;
  };
  for (const n of nodes) if (n instanceof Mesh && n.getTotalVertices() > 0) {
    n.material = convert(n.material); n.isPickable = false; n.receiveShadows = true; n.alwaysSelectAsActiveMesh = true;
    shadows.addShadowCaster(n, false); meshes.push(n);
  }
  if (!meshes.length) throw new Error('the file holds no mesh');
  const yaw = facing(nodes) + (m.tune.yaw ?? 0) * Math.PI / 180;
  holder.rotation.y = yaw; root.computeWorldMatrix(true); for (const n of nodes) n.computeWorldMatrix(true);
  let lo = Infinity, hi = -Infinity;
  for (const x of meshes) {
    x.skeleton?.prepare(true); x.refreshBoundingInfo({ applySkeleton: true, applyMorph: false }); x.computeWorldMatrix(true);
    const b = x.getBoundingInfo().boundingBox; lo = Math.min(lo, b.minimumWorld.y); hi = Math.max(hi, b.maximumWorld.y);
  }
  if (!(hi - lo > 1e-6)) throw new Error('the model has no height');
  const k = (m.tune.height ?? height) / (hi - lo); holder.scaling.setAll(k); holder.position.y = -lo * k;
  if (m.tune.ink !== false) for (const x of meshes) if (!/ember|eye|trim/.test(x.material!.name)) ink(x, 0.006 / Math.max(1e-6, k * size(x)));
  root.computeWorldMatrix(true); for (const n of nodes) n.computeWorldMatrix(true);
  // Soft fill for faces. It follows the scene's own shade colour, so it lifts a face in shadow by day and stays dark at night.
  const mats = [...made.values()], soft = mats.map((q) => (/^model-(face|skin)$/.test(q.name) ? (q.diffuseColor.set(1.14, 1.11, 1.08), 1) : 0)), base = mats.map((q) => q.diffuseColor.clone()), own = mats.map((q) => glows.get(q)), c = new Color3(); let t = 0, d = 1; mats.forEach((q, i) => own[i] && q.emissiveColor.copyFrom(own[i]!));
  return {
    root, holder, nodes, meshes, mats, groups: inst.animationGroups, face,
    fill(k) { if (k === lit) return; lit = k; mats.forEach((q, i) => { const b = base[i], k = soft[i] ? lit * 0.3 : lit; /* faces are pale already: full fill washes them out */ q.diffuseColor.set(b.r * (1 + k), b.g * (1 + k * 0.95), b.b * (1 + k * 0.88)); }); },
    flash(color, dur) { c.copyFrom(Color3.FromHexString(color)); t = d = Math.max(0.01, dur); },
    tick(dt) {
      if (t > 0) { t = Math.max(0, t - dt); mats.forEach((q, i) => { c.scaleToRef((t / d) * 0.7, q.emissiveColor); if (own[i]) q.emissiveColor.addInPlace(own[i]!); }); }
      const s = toonLook.shadow, f = 1 - t / d; mats.forEach((q, i) => { if (!soft[i]) return; if (t <= 0) q.emissiveColor.set(0, 0, 0); q.emissiveColor.r += s.r * 0.07 * f; q.emissiveColor.g += s.g * 0.05 * f; q.emissiveColor.b += s.b * 0.03 * f; });
    },
    dispose() { for (const x of meshes) shadows.removeShadowCaster(x); inst.dispose(); for (const q of mats) q.dispose(); holder.dispose(); root.dispose(); },
  };
}

/** How much one unit of raw geometry grows on its way to the screen; skinned files often store centimetres. */
function size(m: Mesh): number {
  const w = m.getWorldMatrix(), b = m.skeleton?.getTransformMatrices(m); return Math.cbrt(Math.abs((b ? Matrix.FromArray(b, 0).multiply(w) : w).determinant()));
}

// ------------------------------------------------------------------ skeleton naming
type Found = Map<string, TransformNode>;
function humanoid(nodes: TransformNode[]): { found: Found; spine: TransformNode[] } {
  const found: Found = new Map(), spine: TransformNode[] = [];
  for (const n of nodes) {
    if (n instanceof Mesh && n.getTotalVertices() > 0) continue;
    const s = boneSlot(n.name); if (!s) continue;
    if (s.part === 'spine') spine.push(n); else { const k = s.part + s.side; if (!found.has(k)) found.set(k, n); }
  }
  return { found, spine };
}
/** Yaw that turns the model to face +Z, read from which way its shoulders run. */
function facing(nodes: TransformNode[]): number {
  const { found } = humanoid(nodes), r = found.get('arm1') ?? found.get('thigh1'), l = found.get('arm-1') ?? found.get('thigh-1'); if (!r || !l) return 0;
  const d = r.computeWorldMatrix(true).getTranslation().subtract(l.computeWorldMatrix(true).getTranslation());
  return Math.atan2(d.z, d.x);
}

// ------------------------------------------------------------------ people: the game's own sword choreography on an imported body
interface Joint { node: TransformNode; parent: number; link: Matrix; lin: Matrix; pos: Vector3; scl: Vector3; align: Quaternion; a: number; b: number; mix: number; now: Matrix; post: Post }
const NEED = ['hips0', 'head0', 'arm1', 'arm-1', 'fore1', 'fore-1', 'hand1', 'hand-1', 'thigh1', 'thigh-1', 'shin1', 'shin-1', 'foot1', 'foot-1'];
function wearModel(stage: Stage, kind: PersonKind, id: number, m: Loaded, town?: TownBody): ActorView | null {
  { const { found } = humanoid(m.box.transformNodes); if (NEED.some((k) => !found.has(k))) return null; }
  const own = createPerson(stage, kind, id, town?.frame), rig = own.rig, scale = own.root.scaling.x; let bd: Body;
  try { bd = town ? town.make() : body(stage, m, HEIGHT[kind]! * tallness(kind) / scale); } catch (e) { own.dispose(); throw e; }
  const { found, spine } = humanoid(bd.nodes), at = (n: TransformNode) => n.getWorldMatrix().getTranslation();
  const use = new Map<TransformNode, { a: number; b: number; mix: number; align: Quaternion }>();
  const put = (n: TransformNode | undefined, a: number, align = Quaternion.Identity(), b = a, mix = 0) => { if (n && !use.has(n)) use.set(n, { a, b, mix, align }); };
  const arc = (from: TransformNode, to: TransformNode | undefined, dir: Vector3) => { const q = Quaternion.Identity(); if (to) { const d = at(to).subtract(at(from)); if (d.lengthSquared() > 1e-10) Quaternion.FromUnitVectorsToRef(d.normalize(), dir, q); } return q; };
  put(found.get('hips0'), B.hips); spine.forEach((n, i) => put(n, B.spine, undefined, B.chest, spine.length === 1 ? 1 : i / (spine.length - 1)));
  put(found.get('neck0'), B.neck); put(found.get('head0'), B.head);
  const DOWN = new Vector3(0, -1, 0), grip: { hand: TransformNode; reach: number; bone: number; weapon: number }[] = [];
  for (const s of [1, -1]) {
    const o = s > 0 ? 0 : B.clavL - B.clavR, l = s > 0 ? 0 : B.thighL - B.thighR, g = (p: Part) => found.get(p + s)!, hand = g('hand'), dir = armDir(s);
    put(found.get('clav' + s), B.clavR + o); put(g('arm'), B.armR + o, arc(g('arm'), g('fore'), dir)); put(g('fore'), B.foreR + o, arc(g('fore'), hand, dir));
    const digits = hand.getChildren((n) => n instanceof TransformNode && !/thumb/i.test(n.name) && n.getChildren().length > 0, true) as TransformNode[];
    const mid = digits.find((n) => /mid/i.test(n.name)) ?? digits[Math.floor(digits.length / 2)], turn = mid ? arc(hand, mid, dir) : arc(g('fore'), hand, dir);
    put(hand, B.handR + o, turn);
    for (const d of digits) { put(d, B.finAR + o, turn); for (const n of d.getDescendants(false)) if (n instanceof TransformNode && !(n instanceof Mesh)) put(n, B.finBR + o, turn); }
    put(g('thigh'), B.thighR + l, arc(g('thigh'), g('shin'), DOWN)); put(g('shin'), B.shinR + l, arc(g('shin'), g('foot'), DOWN)); put(g('foot'), B.footR + l); put(found.get('toe' + s), B.toeR + l);
    grip.push({ hand, reach: mid ? Math.min(1.4, Math.max(0.6, Vector3.Distance(at(hand), at(mid)) / 0.088)) : 1, bone: B.handR + o, weapon: s > 0 ? B.wpnR : B.wpnL });
  }
  // Nodes come parents first, so one pass down the list resolves the whole chain. Unmapped nodes between two joints are folded into `link`.
  const order = bd.nodes.filter((n) => use.has(n)).sort((a, b) => depth(a) - depth(b)), index = new Map(order.map((n, i) => [n, i]));
  const make = (node: TransformNode, how: { a: number; b: number; mix: number; align: Quaternion }): Joint => {
    let p = node.parent as TransformNode | null; while (p && !index.has(p)) p = p.parent as TransformNode | null;
    const up = (node.parent as TransformNode).getWorldMatrix(), link = p ? up.multiply(Matrix.Invert(p.getWorldMatrix())) : up.clone(), lin = node.getWorldMatrix().clone(); lin.setTranslationFromFloats(0, 0, 0);
    node.rotationQuaternion ??= Quaternion.FromEulerVector(node.rotation);
    return { node, parent: p ? index.get(p)! : -1, link, lin, pos: node.position.clone(), scl: node.scaling.clone(), now: new Matrix(), post: { bind: at(node), pos: at(node), rot: Quaternion.Identity() }, ...how };
  };
  const joints = order.map((n) => make(n, use.get(n)!));
  const hips = index.get(found.get('hips0')!)!, hipBind = at(found.get('hips0')!), legs = (at(found.get('thigh1')!).y - at(found.get('foot1')!).y) / (HIP_Y - ANKLE), hands = grip.map((g) => index.get(g.hand)!), floorY = bd.holder.position.y;
  const feet = [1, -1].map((s) => { const n = found.get('foot' + s)!; return { i: index.get(n)!, bone: s > 0 ? B.footR : B.footL, y: at(n).y }; });
  const q = new Quaternion(), M = new Matrix(), up = new Matrix(), inv = new Matrix(), s0 = new Vector3(), v = new Vector3(), w = new Vector3(), shift = new Vector3(), nape = found.has('neck0') ? 'neck0' : 'head0';
  let settle = 0; const S = new Matrix(), face = faceCell();
  /** Give joint j this turn away from its bind pose. Expects `up` = its parent's matrix and `inv` = the inverse of that. */
  const turn = (j: Joint, r: Quaternion) => {
    Matrix.FromQuaternionToRef(r, M); j.lin.multiplyToRef(M, M); inv.setTranslationFromFloats(0, 0, 0); M.multiplyToRef(inv, M); M.decompose(s0, j.node.rotationQuaternion!);
    Matrix.ComposeToRef(j.node.scaling, j.node.rotationQuaternion!, j.node.position, M); M.multiplyToRef(up, j.now); j.post.rot.copyFrom(r); j.now.getTranslationToRef(j.post.pos);
  };
  // Cloth and hair chains, if the file has them.
  const J = (k: string) => joints[index.get(found.get(k)!)!].post, limb = (a: string, b: string, r: number, kind: Limb['kind']): Limb => ({ a: J(a), b: J(b), r, kind });
  const wide = kind === 'climber' ? 1.25 : 1, legR = (s: number) => [limb('thigh' + s, 'shin' + s, 0.098 * wide, 'leg'), limb('shin' + s, 'foot' + s, 0.084 * wide, 'leg')]; // knee plates and wide trousers
  const drape = new Drape([...legR(1), ...legR(-1), limb('arm1', 'fore1', 0.06, 'arm'), limb('arm-1', 'fore-1', 0.06, 'arm'), { a: J('hips0'), b: J('head0'), r: 0.135, kind: 'body' }]), loose: { j: Joint; r: Quaternion }[] = [];
  const cols = new Map<string, TransformNode[]>(); for (const n of bd.nodes) { const m = /^spring_([a-z]+[LR]?)_(\d+)_(\d+|end)$/.exec(n.name); if (m) { const k = `${m[1]}_${m[2]}`, l = cols.get(k) ?? []; l[m[3] === 'end' ? 99 : +m[3]] = n; cols.set(k, l); } }
  for (const [k, sparse] of [...cols].sort(([a], [b]) => +b.startsWith('skirt') - +a.startsWith('skirt'))) {
    const l = sparse.filter(Boolean), host = index.get(l[0].parent as TransformNode); if (host === undefined || l.length < 2) continue;
    const turns = drape.add(k.split('_')[0], joints[host].post, l.map(at)); let parent = host;
    l.slice(0, -1).forEach((n, i) => { index.set(n, joints.length + loose.length); const j = make(n, { a: 0, b: 0, mix: 0, align: Quaternion.Identity() }); j.parent = parent; loose.push({ j, r: turns[i] }); parent = joints.length + loose.length - 1; });
  }
  const body0 = joints.length, all = [...joints, ...loose.map((l) => l.j)];
  const sway = (dt: number, time: number) => {
    if (!loose.length) return; Matrix.TranslationToRef(0, settle, 0, S); S.multiplyToRef(own.root.getWorldMatrix(), S); drape.step(S, own.root.scaling.x, dt, time);
    for (let i = body0; i < all.length; i++) { const j = all[i]; j.link.multiplyToRef(all[j.parent].now, up); up.invertToRef(inv); turn(j, loose[i - body0].r); }
  };
  rig.post = () => {
    for (let i = 0; i < joints.length; i++) {
      const j = joints[i];
      if (j.parent < 0) up.copyFrom(j.link); else j.link.multiplyToRef(joints[j.parent].now, up);
      up.invertToRef(inv);
      if (i === hips) { rig.P[B.hips].subtractToRef(rig.J[B.hips], v); v.scaleInPlace(legs).addInPlace(hipBind); Vector3.TransformCoordinatesToRef(v, inv, j.node.position); }
      if (j.mix > 0) Quaternion.SlerpToRef(rig.Q[j.a], rig.Q[j.b], j.mix, q); else q.copyFrom(rig.Q[j.a]);
      q.multiplyInPlace(j.align); turn(j, q);
    }
    // Leg proportions differ, so settle the whole body until its lower foot stands as high as the game's own.
    const f = rig.P[feet[0].bone].y <= rig.P[feet[1].bone].y ? feet[0] : feet[1], rise = f.y + (rig.P[f.bone].y - ANKLE) * legs - joints[f.i].now.m[13];
    settle += (rise - settle) * 0.35; bd.holder.position.y = floorY + settle;
    // The game's own weapon goes wherever this body's fist ended up.
    // In its scabbard it follows this body's neck or hips instead, and on the way it moves from one to the other.
    const back = own.rig.style.weapon === 'blade', seat = back ? (nape === 'neck0' ? B.neck : B.head) : B.hips; J(back ? nape : 'hips0').pos.subtractToRef(rig.P[seat], shift); shift.y += settle;
    J(nape).pos.subtractToRef(rig.P[nape === 'neck0' ? B.neck : B.head], rig.nape); rig.nape.y += settle;
    grip.forEach((g, i) => {
      joints[hands[i]].now.getTranslationToRef(w); w.y += settle; const p = rig.P[g.weapon];
      if (rig.hold < 1) { p.copyFrom(rig.inHand[i]).subtractInPlace(rig.P[g.bone]).scaleInPlace(g.reach).addInPlace(w); v.copyFrom(rig.inSeat[i]).addInPlace(shift); Vector3.LerpToRef(v, p, rig.hold, p); }
      else p.subtractInPlace(rig.P[g.bone]).scaleInPlace(g.reach).addInPlace(w);
      rig.P[i ? B.scabL : B.scabR].addInPlace(shift);
    });
    // A shield is strapped to the forearm, so it moves by as much as the two forearms differ.
    J('fore-1').pos.addToRef(J('hand-1').pos, w).scaleInPlace(0.5); w.y += settle; rig.P[B.foreL].addToRef(rig.P[B.handL], v).scaleInPlace(0.5); rig.P[B.twL].addInPlace(w).subtractInPlace(v); palmDir(-1).scaleToRef(-0.014, v); v.applyRotationQuaternionInPlace(rig.Q[B.twL]); rig.P[B.twL].addInPlace(v);
  };
  const worn = town?.frame.gear ? wearSuit(stage, town.frame.gear, bd, own.root) : null; bd.root.parent = own.root; const gear = town?.frame.gear ? wearGear(stage, town.frame.gear, rig, own.root, town.trim, town.main) : null; const mime = features(bd.nodes);
  const arms = own.meshes.filter((x) => { const keep = m.tune.weapon !== false && keepWeapon(x as Mesh); if (!keep) { stage.shadows.removeShadowCaster(x); x.setEnabled(false); } return keep; });
  return {
    root: own.root, meshes: [...bd.meshes, ...arms, ...(gear?.meshes ?? []), ...(worn?.meshes ?? [])], height: own.height,
    sync(e, dt, time) {
      own.sync(e, dt, time); gear?.sync(e, dt, time); worn?.sync(e, dt, time); sway(dt, time); bd.fill((e as Entity & { fill?: number }).fill ?? 0); bd.tick(dt); mime?.(e.action.name, dt, time);
      if ((bd.face || bd.mood) && face.next(e.action.name, dt, time)) { if (bd.mood) bd.mood(face.mood, face.col, faceRow(face.mood)); else setFace(bd.face!, face.mood, face.col, 1); }
    },
    // This body's own fists, a palm's length past the wrists.
    steps: () => own.steps?.() ?? 0,
    grip(o) {
      const n = Math.min(2, hands.length); o.setAll(0); if (!n) return own.grip!(o);
      for (let i = 0; i < n; i++) { joints[hands[i]].now.getTranslationToRef(w); const b = i ? B.handL : B.handR; v.copyFrom(rig.J[i ? B.wpnL : B.wpnR]).subtractInPlace(rig.J[b]).applyRotationQuaternionInPlace(rig.Q[b]); o.addInPlace(w).addInPlace(v); o.y += settle; }
      return Vector3.TransformCoordinatesToRef(o.scaleInPlace(1 / n), own.root.getWorldMatrix(), o);
    },
    blades: gear ? gear.blades : own.blades, flash(c, d) { own.flash(c, d); bd.flash(c, d); },
    dispose() { rig.post = null; gear?.dispose(); worn?.dispose(); bd.dispose(); own.dispose(); },
  };
}
/** A modelled face has bones for its lids and jaw (face_LidL, face_LidR, face_Jaw): it blinks, narrows its eyes in a fight and speaks. */
function features(nodes: TransformNode[]): ((what: ActionName, dt: number, time: number) => void) | null {
  const get = (n: string) => nodes.find((q) => q.name === n), lids = [get('face_LidL'), get('face_LidR')].filter((n) => !!n), jaw = get('face_Jaw'); if (!lids.length && !jaw) return null;
  for (const n of [...lids, jaw]) if (n) n.rotationQuaternion ??= Quaternion.Identity();
  let wait = 1.5, blink = 1, lid = 0, open = 0;
  return (what, dt, time) => {
    if ((wait -= dt) < 0) { blink = 0; wait = Math.random() < 0.18 ? 0.28 : 1.8 + Math.random() * 3.6; }
    blink = Math.min(1, blink + dt / 0.19); const shut = what === 'downed' || what === 'death' ? 1 : 0, b = Math.sin(Math.PI * Math.sqrt(blink)), rest = what === 'windup' || what === 'attack' || what === 'skill' ? 0.22 : 0.04 + 0.03 * Math.sin(time * 0.7);
    lid += (rest - lid) * Math.min(1, dt * 8); for (const n of lids) Quaternion.RotationAxisToRef(X, LID * Math.max(shut, lid, b), n.rotationQuaternion!);
    const say = what === 'talk' ? Math.max(0, 0.42 + 0.4 * Math.sin(time * 13.1) + 0.3 * Math.sin(time * 7.7 + 1)) * (Math.sin(time * 1.9) > -0.75 ? 1 : 0) : 0;
    open += (say - open) * Math.min(1, dt * 18); if (jaw) Quaternion.RotationAxisToRef(X, 0.1 * open, jaw.rotationQuaternion!);
  };
}
const X = new Vector3(1, 0, 0), LID = 0.62;
const depth = (n: TransformNode) => { let d = 0, p = n.parent; while (p) { d++; p = p.parent; } return d; };
/** Strip a built-in body part down to what is carried: pieces that hang on a weapon bone, or on the shield arm alone, as a whole. */
function keepWeapon(m: Mesh): boolean {
  const ix = m.getIndices(), bi = m.getVerticesData('matricesIndices'), bw = m.getVerticesData('matricesWeights'); if (!ix || !bi || !bw) return false;
  const n = m.getTotalVertices(), up = Array.from({ length: n }, (_, i) => i), top = (i: number) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < ix.length; i += 3) { up[top(ix[i + 1])] = top(ix[i]); up[top(ix[i + 2])] = top(ix[i]); }
  const bad = new Set<number>(); for (let i = 0; i < n; i++) { const b = bi[i * 4]; if (bw[i * 4] < 0.999 || (b !== B.wpnR && b !== B.wpnL && b !== B.scabR && b !== B.scabL && b !== B.twL)) bad.add(top(i)); }
  const out: number[] = []; for (let i = 0; i < ix.length; i += 3) if (!bad.has(top(ix[i]))) out.push(ix[i], ix[i + 1], ix[i + 2]);
  if (!out.length) return false; m.setIndices(out, n); return true;
}

// ------------------------------------------------------------------ monsters: the file's own animation clips
const CLIPS: Record<string, RegExp> = {
  idle: /idle|stand|breath|stance/i, walk: /walk/i, run: /run|sprint|charge/i, attack: /attack|slash|swing|strike|smash|punch|bite|combo|cast/i, hurt: /hurt|react|impact|damage|flinch/i,
  stagger: /stagger|stun|dizzy|knock/i, death: /death|die|dying|dead/i, dodge: /dodge|roll|evade|dash/i, parry: /block|parry|guard/i, phase: /roar|shout|scream|taunt|rage|power/i,
};
const WANT: Record<ActionName, string[]> = {
  idle: ['idle'], move: ['walk', 'run', 'idle'], dodge: ['dodge', 'run'], hurt: ['hurt', 'stagger'], stagger: ['stagger', 'hurt'], death: ['death', 'stagger'], recover: ['idle'], skill: ['attack'], parry: ['parry', 'attack'],
  dash: ['run', 'walk', 'dodge'], windup: ['attack'], attack: ['attack'], phase: ['phase', 'attack'],
} as Partial<Record<ActionName, string[]>> as Record<ActionName, string[]>;
function clipModel(stage: Stage, who: Archetype, m: Loaded): ActorView | null {
  if (!m.box.animationGroups.length) return null;
  const height = m.tune.height ?? HEIGHT[who] ?? 1.75, bd = body(stage, m, height), pick = (k: string) => bd.groups.filter((g) => CLIPS[k].test(g.name)), idle = pick('idle')[0] ?? bd.groups[0];
  interface Play { g: AnimationGroup; w: number; rate: number }
  let now: Play | null = null, old: Play | null = null, key = '';
  const play = (g: AnimationGroup, loop: boolean, rate: number, from: number, to: number) => {
    old?.g.stop(); old = now && now.g !== g ? now : null; if (now && !old) now.g.stop();
    g.start(loop, rate, from, to); now = { g, w: old ? 0 : 1, rate };
  };
  const set = (p: Play | null, w: number, speed: number) => { if (p) { p.g.setWeightForAllAnimatables(w); p.g.speedRatio = p.rate * speed; } };
  const choose = (e: Entity) => {
    const a = e.action, moving = (a.name === 'idle' || a.name === 'move') && e.speed > 0.3, want = moving ? (e.speed > 3 ? ['run', 'walk', 'idle'] : ['walk', 'run', 'idle']) : a.name === 'move' ? ['idle'] : WANT[a.name] ?? ['idle'];
    let set: AnimationGroup[] = []; for (const w of want) { set = pick(w); if (set.length) break; }
    let g = idle; if (set.length) { let h = 0; for (const c of a.variant ?? '') h = (h * 31 + c.charCodeAt(0)) >>> 0; g = set[(a.name === 'windup' || a.name === 'attack' || a.name === 'skill' ? h : 0) % set.length]; }
    const loop = g === idle || moving || a.name === 'dash', id = loop ? g.name : `${a.name}${a.seq}`; if (id === key) return; key = id;
    // One attack clip covers both halves: the raise during the warning, the swing on the hit.
    const cut = g.from + (g.to - g.from) * 0.42, from = a.name === 'attack' ? cut : g.from, to = a.name === 'windup' ? cut : g.to, fps = g.targetedAnimations[0]?.animation.framePerSecond ?? 60;
    play(g, loop, loop ? 1 : Math.max(0.1, (to - from) / fps / Math.max(0.1, a.dur)), from, to);
  };
  let last = performance.now();
  return {
    root: bd.root, meshes: bd.meshes as AbstractMesh[], height, blades: () => [], flash: bd.flash,
    sync(e, dt) {
      const t = performance.now(), real = Math.min(0.05, Math.max(0.001, (t - last) / 1000)); last = t; choose(e);
      if (now) now.w = Math.min(1, now.w + dt / 0.16);
      const speed = Math.min(1, dt / real); set(old, 1 - (now?.w ?? 0), speed); set(now, now?.w ?? 1, speed);
      if (old && now && now.w >= 1) { old.g.stop(); old = null; }
      bd.root.position.set(e.x, groundAt(e.x, e.z), e.z); bd.root.rotation.y = e.yaw; bd.tick(dt);
    },
    dispose() { for (const g of bd.groups) g.stop(); bd.dispose(); },
  };
}
