import { AssetContainer, BoundingInfo, Color3, LoadAssetContainerAsync, Mesh, MaterialPluginBase, Scene, StandardMaterial, TransformNode, Vector3, VertexBuffer, VertexData, type BaseTexture, type Geometry, type Material, type MaterialDefines, type PBRMaterial, type UniformBuffer } from '@babylonjs/core';
import type { Archetype, BuildId, GearId, TownLook } from '../core/types';
import { BUILDS, JOINTS, bend } from './build';
import type { Stage } from '../render/stage';
import { ink, toon, toonLook } from '../render/toon';
import type { Body } from './model';
import type { Mood } from './faces';

/**
 * Townspeople. Two files hold every garment, hairstyle, beard and hat as a mesh of its own (see docs/MODELS.md);
 * a person wears a selection. Shapes and pictures are shared by everybody, only a few colours belong to one person.
 */
type Sex = 'man' | 'woman';
type Kind = 'face' | 'skin' | 'hair' | 'cloth' | 'metal';
interface Piece { kind: Kind; group: string; pos: Float32Array; nor: Float32Array; uv: Float32Array; ids: Uint8Array; wts: Uint8Array; idx: Uint32Array }
interface Kit { box: AssetContainer; pieces: Piece[]; maps: Partial<Record<Kind | 'face_old', BaseTexture>>; shapes: Map<string, Geometry>; limb: Uint8Array; sex: Sex }
const kits = new Map<Sex, Kit>();
/** What every person is measured against; also what the pictures are painted with. */
const PAINTED = { skin: '#fbdcc4', cloth: 0.886, hair: 0.80 };

const WEAR: Record<Sex, Record<TownLook['outfit'], string[]>> = {
  man: {
    vest: ['shirt_long', 'vest', 'belt_vest', 'trousers', 'boots', 'hands'], coat: ['shirt_front', 'coat', 'belt_coat', 'trousers', 'boots', 'hands'],
    apron: ['shirt_roll', 'apron', 'belt_apron', 'trousers', 'boots', 'arms'], smith: ['shirt_smith', 'apron_smith', 'belt_smith', 'trousers', 'boots', 'arms_big'],
    robe: ['robe', 'sash_robe', 'boots', 'hands'], guard: ['guard', 'mail', 'vamb', 'belt_guard', 'trousers', 'boots', 'hands'], armour: ['armour', 'mail', 'vamb', 'belt_armour', 'trousers', 'boots', 'hands'], dress: [],
  },
  woman: {
    vest: ['shirt_long', 'vest', 'belt_vest', 'skirt_mid', 'boots', 'hands'], dress: ['shirt_long', 'vest', 'skirt_long', 'belt_vest', 'boots', 'hands'],
    apron: ['shirt_roll', 'vest', 'skirt_long', 'apron', 'boots', 'arms'], coat: ['shirt_front', 'coat', 'belt_coat', 'trousers', 'boots', 'hands'],
    robe: ['robe', 'sash_robe', 'boots', 'hands'], smith: ['shirt_roll', 'apron_smith', 'belt_smith', 'trousers', 'boots', 'arms'], guard: [], armour: [],
  },
};
WEAR.man.dress = WEAR.man.vest; WEAR.woman.guard = WEAR.woman.armour = WEAR.woman.coat;
const HAIR: Record<Sex, Record<TownLook['hair'], string>> = {
  man: { short: 'hair_short', swept: 'hair_swept', curly: 'hair_curly', balding: 'hair_balding', bob: 'hair_swept', bun: 'hair_swept', braid: 'hair_swept', long: 'hair_swept', ponytail: 'hair_swept' },
  woman: { bob: 'hair_bob', bun: 'hair_bun', braid: 'hair_braid', long: 'hair_long', ponytail: 'hair_ponytail', short: 'hair_bob', swept: 'hair_long', curly: 'hair_bob', balding: 'hair_bun' },
};
/** Hair above this line would poke through the hat: metres above the ground before the person's own size. */
const UNDER: Partial<Record<TownLook['hat'], [number, number]>> = { beret: [1.640, 1.640], straw: [1.650, 1.654], kettle: [1.636, 1.640] };

// ------------------------------------------------------------------ who looks how
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const SKINS = ['#fbdcc4', '#f4cdb0', '#e6b48e', '#cf9468', '#a9714c', '#83553a'];
const HAIRS = ['#6b4630', '#8f5b34', '#c58d48', '#3a2c2c', '#a84f2c', '#dcbb78', '#54372a'];
const EYES = ['#5f9a4e', '#4a86bc', '#94602f', '#7a74b0', '#3f9a90', '#7a5030'];
const CLOTHS = ['#8a4f32', '#567a48', '#87465c', '#3f6c86', '#b07a34', '#6a588c', '#a24836', '#3f7a6c'];
const SHIRTS = ['#efe4cc', '#e8dcc6', '#dfe2e2', '#e9d3b4'], LEGS = ['#6d5846', '#565d6c', '#7a6650', '#4d4a58'], TRIMS = ['#d59a40', '#b9523c', '#4d948c', '#dcc48a', '#e0d8c4'];
export function townLook(kind: Archetype, name: string, look: Partial<TownLook> = {}): TownLook {
  let h = hash(name + kind); const r = () => ((h = Math.imul(h ^ (h >>> 15), 2246822519) + 0x9e3779b9 >>> 0) >>> 8) / 16777216, pick = <T,>(a: readonly T[]): T => a[Math.floor(r() * a.length)];
  const fem = look.fem ?? (kind === 'merchant' || kind === 'townsfolk' ? r() < 0.5 : false), age = look.age ?? (kind === 'smith' ? 0.8 : r() < 0.25 ? 0.75 : r() * 0.4), old = age > 0.6;
  const base: TownLook = {
    fem, age, size: 0.97 + r() * 0.06, hair: fem ? pick(['bob', 'bun', 'braid', 'long'] as const) : old ? pick(['balding', 'swept', 'short'] as const) : pick(['short', 'swept', 'curly'] as const),
    beard: fem ? 'none' : r() < (old ? 0.75 : 0.35) ? (old && r() < 0.6 ? 'full' : 'short') : 'none', hat: r() < 0.22 ? pick(['beret', 'straw', 'hood'] as const) : 'none',
    outfit: fem ? pick(['dress', 'vest', 'apron', 'coat'] as const) : pick(['vest', 'coat', 'apron', 'vest'] as const),
    skin: pick(SKINS), hairColor: old ? pick(['#c9c6c4', '#a8a3a2', '#dedad4']) : pick(HAIRS), eye: pick(EYES), main: pick(CLOTHS), shirt: pick(SHIRTS), legs: pick(LEGS), trim: pick(TRIMS),
  };
  if (kind === 'smith') Object.assign(base, { fem: false, outfit: 'smith', hat: 'none', hair: 'balding', beard: 'full', hairColor: '#a35a38', skin: '#e8b48c', main: '#8a5a3a', shirt: '#e4d8c0', legs: '#5c5250', size: 1.06, age: 0.7 });
  if (kind === 'guard') Object.assign(base, { fem: false, outfit: 'guard', hat: 'kettle', hair: 'short', main: '#3f6cab', trim: '#e9dfc2', legs: '#4b4f5c' });
  if (look.outfit) base.hat = kind === 'guard' ? base.hat : 'none'; // a look written by hand says so when there is a hat
  // Not everybody is built alike. Children are left as they are.
  const size = look.size ?? base.size, b = hash(name + 'build') % 10; base.build = size < 0.9 ? 'plain' : kind === 'smith' || kind === 'guard' ? 'broad' : b < 3 ? 'plain' : b < 6 ? 'slim' : b < 8 ? 'broad' : 'stout';
  return { ...base, ...look, ...(look.age !== undefined && look.age > 0.6 && !look.hairColor && { hairColor: base.hairColor }) };
}

// ------------------------------------------------------------------ files
export async function loadTown(stage: Stage, fetchModel: (file: string) => Promise<ArrayBuffer | null>, report: string[]): Promise<void> {
  await Promise.all((['man', 'woman'] as const).map(async (sex) => {
    const file = `town-${sex}.glb`, data = await fetchModel(file); if (!data) return;
    try {
      await import('@babylonjs/loaders/glTF/2.0');
      const url = URL.createObjectURL(new Blob([data]));
      try { kits.set(sex, unpack(sex, await LoadAssetContainerAsync(url, stage.scene, { pluginExtension: '.glb', pluginOptions: { gltf: { useSRGBBuffers: false } } }))); } finally { URL.revokeObjectURL(url); }
    } catch (e) { report.push(`${file}: could not be read (${(e as Error).message}), built-in townspeople kept`); }
  }));
}
/** Take the shapes out of the container and keep the skeleton, one tiny mesh that carries it, and the pictures. */
function unpack(sex: Sex, box: AssetContainer): Kit {
  const pieces: Piece[] = [], maps: Kit['maps'] = {};
  for (const m of [...box.meshes] as Mesh[]) {
    const part = /(faceold|face|skin|hair|cloth|metal)__(\w+?)(?:_primitive\d+)?$/.exec(m.name); if (!part) continue; const [, kind, group] = part;
    const t = (m.material as PBRMaterial | null)?.albedoTexture; if (t) { t.anisotropicFilteringLevel = 8; maps[kind === 'faceold' ? 'face_old' : (kind as Kind)] = t; }
    if (kind === 'faceold') { m.name = 'carrier'; continue; }
    const get = (k: string) => { const d = m.getVerticesData(k); if (!d) throw new Error(`${m.name} has no ${k}`); return d; }, uv = Float32Array.from(get('uv'));
    if (kind === 'cloth') for (let i = 0; i < uv.length; i += 2) uv[i] *= 8; // whole part = which colour, rest = place in the picture
    pieces.push({ kind: kind as Kind, group, pos: Float32Array.from(get('position')), nor: Float32Array.from(get('normal')), uv, ids: Uint8Array.from(get('matricesIndices')), wts: Uint8Array.from(get('matricesWeights'), (w) => Math.round(w * 255)), idx: Uint32Array.from(m.getIndices()!) });
    box.meshes.splice(box.meshes.indexOf(m), 1); const g = m.geometry; if (g) { const i = box.geometries.indexOf(g); if (i >= 0) box.geometries.splice(i, 1); } m.dispose(false, false);
  }
  if (!pieces.length || !maps.face) throw new Error('no parts inside');
  const limb = Uint8Array.from(box.skeletons[0]?.bones ?? [], (b) => (/(Shoulder)$/.test(b.name) ? 0 : /(Arm|Hand)/.test(b.name) ? 1 : /(UpLeg|Leg|Foot|Toe)/.test(b.name) ? 2 : 0));
  return { box, pieces, maps, shapes: new Map(), limb, sex };
}

/** One shape for everything of a kind that is worn together. Kept, so two people in the same clothes share it. */
function shape(scene: Scene, kit: Kit, kind: Kind, groups: string[], cut?: (p: Float32Array, i: number) => boolean, tag = '', build: BuildId = 'plain'): Geometry | null {
  const list = kit.pieces.filter((p) => p.kind === kind && groups.includes(p.group)); if (!list.length) return null;
  const key = kind + ':' + list.map((p) => p.group).join('+') + tag + '/' + build, old = kit.shapes.get(key); if (old) return old;
  const n = list.reduce((a, p) => a + p.pos.length / 3, 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), ids = new Uint8Array(n * 4), wts = new Uint8Array(n * 4), idx: number[] = [];
  let o = 0;
  for (const p of list) {
    pos.set(p.pos, o * 3); const B = BUILDS[build]; if (B && kind !== 'face' && kind !== 'hair') { const q = [0, 0, 0], loose = /skirt|robe|coat|apron/.test(p.group); for (let i = 0; i < p.pos.length / 3; i++) { let a = 0, l = 0, all = 0; for (let j = 0; j < 4; j++) { const w = p.wts[i * 4 + j], k = kit.limb[p.ids[i * 4 + j]]; all += w; if (k === 1) a += w; else if (k === 2) l += w; } all ||= 1; bend(B, JOINTS[kit.sex], p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2], a / all, l / all, loose, q); pos.set(q, (o + i) * 3); } }
    nor.set(p.nor, o * 3); uv.set(p.uv, o * 2); ids.set(p.ids, o * 4); wts.set(p.wts, o * 4);
    const trim = cut && p.group.startsWith('hair');
    for (let i = 0; i < p.idx.length; i += 3) { const a = p.idx[i], b = p.idx[i + 1], c = p.idx[i + 2]; if (trim && cut!(p.pos, a) && cut!(p.pos, b) && cut!(p.pos, c)) continue; idx.push(a + o, b + o, c + o); }
    o += p.pos.length / 3;
  }
  const holder = new Mesh('town-shape', scene), d = new VertexData(); d.positions = pos; d.normals = nor; d.uvs = uv; d.indices = n > 65535 ? new Uint32Array(idx) : new Uint16Array(idx); d.applyToMesh(holder);
  const g = holder.geometry!, bones = (kindOf: string, a: Uint8Array, unit: boolean) => g.setVerticesBuffer(new VertexBuffer(scene.getEngine(), a, kindOf, { updatable: false, stride: 4, size: 4, type: VertexBuffer.UNSIGNED_BYTE, normalized: unit, useBytes: true }));
  bones('matricesIndices', ids, false); bones('matricesWeights', wts, true);
  holder.setEnabled(false); kit.shapes.set(key, g); return g;
}

// ------------------------------------------------------------------ colours
/** Colours one person's parts inside shared pictures. Cloth: one colour per part. Face: skin is what is warm, the iris what is blue, brows what is green. */
class TownTint extends MaterialPluginBase {
  readonly c = Array.from({ length: 5 }, () => [1, 1, 1, 0]);
  constructor(m: Material, private face: boolean) { super(m, 'TownTint', 190, { TOWNCLOTH: false, TOWNFACE: false }); this._enable(true); }
  override prepareDefines(d: MaterialDefines) { (d as any).TOWNCLOTH = !this.face; (d as any).TOWNFACE = this.face; }
  override getClassName() { return 'TownTint'; }
  override isCompatible() { return true; }
  override getUniforms() { return { ubo: [0, 1, 2, 3, 4].map((i) => ({ name: 'tw' + i, size: 4, type: 'vec4' })), fragment: '#if defined(TOWNCLOTH) || defined(TOWNFACE)\nuniform vec4 tw0,tw1,tw2,tw3,tw4;\n#endif' }; }
  override bindForSubMesh(u: UniformBuffer) { this.c.forEach((c, i) => u.updateFloat4('tw' + i, c[0], c[1], c[2], c[3])); }
  override getCustomCode(type: string): Record<string, string> | null {
    return type !== 'fragment' ? null : { CUSTOM_FRAGMENT_UPDATE_DIFFUSE: `
#ifdef TOWNCLOTH
  { float s=floor(vDiffuseUV.x); baseColor.rgb*= s<.5?vec3(1.):s<1.5?tw0.rgb:s<2.5?tw1.rgb:s<3.5?tw2.rgb:tw3.rgb; }
#endif
#ifdef TOWNFACE
  { vec3 f=texture2D(diffuseSampler,vDiffuseUV+tw3.xy).rgb;
    float br=clamp((f.g-max(f.r,f.b))/.62,0.,1.), ey=clamp((f.b-max(f.r,f.g))/.84,0.,1.), sk=smoothstep(.02,.13,f.r-f.b)*(1.-br);
    vec3 rest=max(f-br*vec3(0.,.627,0.),0.);
    float low=min(f.r,f.g);
    vec3 iris=vec3(low)+tw1.rgb*(f.b-low);
    f=mix(rest*mix(vec3(1.),tw0.rgb,sk),iris,step(.004,ey)); baseColor.rgb=f+br*tw2.rgb;
    if(tw4.y>.5){ vec2 q=vDiffuseUV*4.; float x=abs(q.x-.5), j=smoothstep(.66,.74,q.y+x*x*.5)*(1.-smoothstep(.95,1.,q.y))*smoothstep(1.,1.6,length((q-vec2(.5,.765))/vec2(.09,.028)));
      float n=fract(sin(dot(floor(q*190.),vec2(12.9898,78.233)))*43758.5453); baseColor.rgb=mix(baseColor.rgb,tw2.rgb*.9,sk*j*(.22+.38*step(.55,n))); }
    if(tw4.x>.5){ vec2 a=vec2(.235,.50),d=vec2(.075,.17),q=vDiffuseUV*4.-a; float t=clamp(dot(q,d)/dot(d,d),0.,1.),r=length(q-d*t)/(.0065*(.35+sin(3.14*t))); baseColor.rgb*=mix(vec3(1.),vec3(.80,.60,.55),1.-smoothstep(.5,1.3,r)); } }
#endif
` };
  }
}
const rgb = (h: string, k = 1) => { const c = Color3.FromHexString(h); return [c.r / k, c.g / k, c.b / k, 0]; };
const over = (h: string, base: string) => { const a = Color3.FromHexString(h), b = Color3.FromHexString(base); return new Color3(a.r / b.r, a.g / b.g, a.b / b.b); };

// ------------------------------------------------------------------ one person
export interface TownBody { frame: { fem: boolean; size: number; gear?: GearId }; trim: string; main: string; file: string; nodes: TransformNode[]; make(): Body }
/** Null when the file is missing: the built-in body is used instead. */
export function townBody(stage: Stage, kind: Archetype, who: { name: string; look?: Partial<TownLook> }): TownBody | null {
  const l = townLook(kind, who.name, who.look), sex: Sex = l.fem ? 'woman' : 'man', kit = kits.get(sex); if (!kit) return null;
  return { frame: { fem: l.fem, size: l.size * (l.fem ? 0.948 : 1), gear: l.gear }, trim: l.trim, main: l.main, file: `town-${sex}.glb`, nodes: kit.box.transformNodes, make: () => dress(stage, kit, sex, l) };
}
function dress(stage: Stage, kit: Kit, sex: Sex, l: TownLook): Body {
  const { scene, shadows } = stage, inst = kit.box.instantiateModelsToScene((n) => n, false, { doNotInstantiate: true }), root = new TransformNode('town-root', scene), holder = new TransformNode('town-holder', scene); holder.parent = root;
  for (const r of inst.rootNodes) r.parent = holder;
  const nodes = holder.getDescendants(false).filter((n): n is TransformNode => n instanceof TransformNode), carrier = nodes.find((n) => n instanceof Mesh && n.skeleton) as Mesh | undefined;
  if (!carrier) { inst.dispose(); root.dispose(); throw new Error('no skeleton'); }
  carrier.isVisible = false; carrier.setEnabled(false);
  // Children: the same body, smaller, with a larger head.
  if (l.size < 0.9) nodes.find((n) => /Head$/.test(n.name))?.scaling.setAll(1 + Math.min(0.3, (0.94 - l.size) * 1.25));
  const build = l.build ?? 'plain', B = BUILDS[build]; if (B && B.head !== 1) nodes.find((n) => /Head$/.test(n.name))?.scaling.setAll(B.head);
  const hat = sex === 'woman' && l.hat === 'kettle' ? 'none' : l.hat, line = UNDER[hat]?.[l.fem ? 1 : 0];
  const cut = hat === 'hood' ? (p: Float32Array, i: number) => p[i * 3 + 2] < 0.052 || p[i * 3 + 1] < 1.5 : line ? (p: Float32Array, i: number) => p[i * 3 + 1] > line + (p[i * 3 + 2] > 0.05 ? 0.012 : 0) : undefined;
  const stubble = l.outfit === 'armour' && l.beard === 'short'; // drawn on the skin instead
  const worn = [...WEAR[sex][l.outfit], 'head', 'neck', HAIR[sex][l.hair], ...(!l.fem && l.beard !== 'none' && !stubble ? ['beard_' + l.beard] : []), ...(hat !== 'none' ? ['hat_' + hat] : [])];
  if (l.outfit === 'vest' && hash(l.main + l.trim) % 2 && hat !== 'hood') worn.push('scarf');
  const skin = over(l.skin, PAINTED.skin), hair = rgb(l.hairColor, PAINTED.hair), old = l.age > 0.6, meshes: Mesh[] = [], mats: StandardMaterial[] = [];
  const add = (kind: Kind, mat: StandardMaterial, width: number, tag = '') => {
    const g = shape(scene, kit, kind, worn, kind === 'hair' ? cut : undefined, tag, build); if (!g) { mat.dispose(); return; }
    const m = new Mesh('town-' + kind, scene); g.applyToMesh(m); m.skeleton = carrier.skeleton; m.numBoneInfluencers = 4; m.parent = carrier.parent; m.position.copyFrom(carrier.position); m.rotationQuaternion = carrier.rotationQuaternion?.clone() ?? null; m.scaling.copyFrom(carrier.scaling);
    // The loader mirrors these files; a mesh made by hand has to be told.
    m.sideOrientation = carrier.sideOrientation; mat.sideOrientation = (carrier.material as Material | null)?.sideOrientation ?? mat.sideOrientation;
    m.material = mat; m.isPickable = false; m.receiveShadows = true; m.setBoundingInfo(new BoundingInfo(new Vector3(-1.1, -0.3, -1.1), new Vector3(1.1, 2.3, 1.1))); // roomy enough for every pose, so people out of view cost nothing
    mat.uniqueId += 1e7; if (width) ink(m, width); shadows.addShadowCaster(m, false); meshes.push(m); mats.push(mat);
  };
  const face = toon(scene, 'model-face', '#ffffff', { map: (old && kit.maps.face_old) || kit.maps.face, rough: 0.6, rim: 0.3 }), paint = new TownTint(face, true); paint.c[0] = [skin.r, skin.g, skin.b, 0]; paint.c[1] = rgb(l.eye, 0.66); paint.c[2] = rgb(l.hairColor, 1.35); paint.c[4][0] = l.outfit === 'armour' ? 2 : 0; paint.c[4][1] = stubble ? 1 : 0;
  add('face', face, 0.006);
  const flesh = toon(scene, 'model-skin', '#ffffff', { map: kit.maps.skin, rough: 0.65, rim: 0.3 }); add('skin', flesh, 0.006);
  const locks = toon(scene, 'model-hair', '#ffffff', { map: kit.maps.hair, rough: 0.8, rim: 0.12 }); locks.diffuseColor.set(hair[0], hair[1], hair[2]); add('hair', locks, 0.006, cut ? hat : '');
  const cloth = toon(scene, 'model-cloth', '#ffffff', { map: kit.maps.cloth, rough: 0.88, rim: 0.3, twoSided: true }), dye = new TownTint(cloth, false); [l.main, l.shirt, l.legs, l.trim].forEach((c, i) => { dye.c[i] = rgb(c, PAINTED.cloth); }); add('cloth', cloth, 0.006);
  if (kit.maps.metal) add('metal', toon(scene, 'model-metal', l.outfit === 'armour' ? '#9a9ea8' : '#c6cad2', { map: kit.maps.metal, rough: 0.34, metal: 0.62, rim: 0.3, twoSided: true }), 0.006);
  face.diffuseColor.set(1.14, 1.11, 1.08); flesh.diffuseColor.set(1.14 * skin.r, 1.11 * skin.g, 1.08 * skin.b);
  root.computeWorldMatrix(true); for (const n of nodes) n.computeWorldMatrix(true);
  const base = mats.map((m) => m.diffuseColor.clone()), soft = mats.map((m) => m === face || m === flesh), flash = new Color3(); let t = 0, d = 1, lit = 0;
  return {
    root, holder, nodes, meshes, mats, groups: inst.animationGroups, face: null,
    mood(m: Mood, col: number, row: number) { void m; paint.c[3][0] = col / 4; paint.c[3][1] = row / 4; },
    fill(k) { if (k === lit) return; lit = k; mats.forEach((q, i) => { const b = base[i], f = soft[i] ? lit * 0.3 : lit; q.diffuseColor.set(b.r * (1 + f), b.g * (1 + f * 0.95), b.b * (1 + f * 0.88)); }); },
    flash(color, dur) { flash.copyFrom(Color3.FromHexString(color)); t = d = Math.max(0.01, dur); },
    tick(dt) {
      if (t > 0) { t = Math.max(0, t - dt); for (const q of mats) flash.scaleToRef((t / d) * 0.7, q.emissiveColor); }
      const s = toonLook.shadow, f = 1 - t / d; mats.forEach((q, i) => { if (!soft[i]) return; if (t <= 0) q.emissiveColor.set(0, 0, 0); q.emissiveColor.r += s.r * 0.07 * f * skin.r; q.emissiveColor.g += s.g * 0.05 * f * skin.g; q.emissiveColor.b += s.b * 0.03 * f * skin.b; });
    },
    dispose() { for (const m of meshes) { shadows.removeShadowCaster(m); m.skeleton = null; m.dispose(false, false); } inst.dispose(); for (const q of mats) q.dispose(false, false); holder.dispose(); root.dispose(); },
  };
}
