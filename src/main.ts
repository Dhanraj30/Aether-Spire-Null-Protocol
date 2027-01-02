import { type AbstractMesh, ArcRotateCamera, type Mesh, SceneInstrumentation, Vector3 } from '@babylonjs/core';
import { Bus } from './core/bus';
import { GameCamera } from './core/camera';
import { SKILLS, CAMP, CAMPS, DUNGEON, FLOORS, HALL, inHall, inShrine, SHRINE, LAYOUT, NAMES } from './core/data';
import { baseOf, setGround, groundAt } from './core/height';
import { windAt } from './core/sky';
import { createGlider, type Glider } from './actors/glider';
import { finishCamera } from './core/finishcam';
import { TalkCamera } from './core/talkcam';
import { underground } from './combat/geometry';
import type { DungeonWorld } from './world/dungeon';
import { gfx } from './render/gfx';
import { Pace } from './render/pace';
import { skyLight } from './render/skylight';
import { setWeather, weatherNow } from './render/weather';
import { VIEWS, VIEW_NAME, ViewCamera, type ViewMode } from './core/viewcam';
import { diorama } from './core/diorama';
import { LensPanel } from './ui/lenspanel';
import { TiltShift } from './fx/tiltshift';
import { ART } from './combat/arts';
import { ChaseCamera } from './core/chasecam';
import { FightCam } from './core/fightcam';
import { CutIn } from './ui/cutin';
import { buildFinds, type Finds } from './world/finds';
import type { Difficulty, Entity, Find, FloorId, Intent, MoveAxes } from './core/types';
import { createStage, setShadowQuality } from './render/stage';
import { walk } from './world/tread';
import type { BuildFloor, FloorWorld } from './world/types';
import type { HallWorld } from './world/hall';
import type { ShrineWorld } from './world/shrine';
import { buildRing, type CampWorld } from './world/camp';
import { MEALS, type MealId } from './growth/camp';
import { atLodge, lodgeColliders, LODGES } from './core/lodge';
import { buildLodge, type LodgeWorld } from './world/lodge';
import { Seal, SIGNS } from './growth/seal';
import type { ActorView } from './actors/types';
import { Tempo } from './core/tempo';
import type { UiCallbacks } from './ui/types';
import { Sim } from './combat/sim';
import type { Nav } from './combat/nav';
import { Growth } from './growth/growth';
import { Input } from './input/input';
import { Pad } from './input/pad';
import { Voice } from './input/voice';
import { GameAudio } from './audio/audio';
import { createActor, loadModels, modelShare } from './actors/model';
import { wield } from './actors/swords';
import { Fx } from './fx/fx';
import { createUi } from './ui/ui';
import { createTitle } from './ui/title';
import { Loading } from './ui/loading';
import { Cine } from './core/cine';
import { dress } from './actors/leadpaint';
import { Coop, type Place } from './net/coop';
import { FriendsPanel, Tags } from './ui/friends';
import { paintApart } from './actors/leadpaint';
import { swatches, WHO } from './core/look';
import { Opening, POST } from './story/opening';
import type { Mirror } from './story/mirror';
import type { Dialogue } from './ui/types';
import { buildCitadel } from './world/citadel';
import { createSky } from './world/sky';
import { skyImage } from './world/skyimage';

const SAVE = 'aether-spire.save.v1';
const FLOOR_FILES = import.meta.glob<Record<string, BuildFloor>>('./world/floor{1,22,41,75}.ts');
const loadFloor = async (f: FloorId) => (await FLOOR_FILES[`./world/floor${f}.ts`]())[`buildFloor${f}`];
const STILL: MoveAxes = { x: 0, y: 0, look: 0, sprint: false };

// A private window or full disk must not stop the game.
const load = () => { try { return localStorage.getItem(SAVE) ?? undefined; } catch { return undefined; } };
const LEVEL = 'aether-spire.level';
let level: Difficulty = 'medium';
try { const l = localStorage.getItem(LEVEL); if (l === 'easy' || l === 'hard') level = l; } catch { /* medium */ }
function setDifficulty(d: Difficulty) { level = d; sim?.setDifficulty(d); try { localStorage.setItem(LEVEL, d); } catch { /* this visit only */ } }
const store = (s: string) => { try { localStorage.setItem(SAVE, s); } catch { /* play on without saving */ } };

const canvas = document.getElementById('view') as HTMLCanvasElement;
const host = document.getElementById('ui')!;
const stage = createStage(canvas);
const { engine, scene } = stage;
const bus = new Bus();
const gcam = new GameCamera(scene), talk = new TalkCamera(gcam, stage.sun);
const growth = new Growth(bus, load()); let story: Opening | null = null;
const audio = new GameAudio(bus);
const actors = new Map<number, ActorView>();
// Optional character files; loading starts behind the title screen.
const loading = new Loading(); loading.to(0.35);
const models = loadModels(stage).catch((e) => console.warn('[models]', e));
const pace = new Pace(stage), chase = new ChaseCamera(), view = new ViewCamera(gcam, stage.shadows), tilt = new TiltShift(stage, gcam.cam); let rainIn = 70, raining = false;
const fx = new Fx(stage, gcam.cam, bus, { actor: (id) => actors.get(id) });

let sim: Sim | null = null;
let world: FloorWorld | null = null;
let nav: Nav | null = null;
let finds: Finds | null = null;
let dungeon: DungeonWorld | null = null, inside = false;
let hall: HallWorld | null = null, indoors = false;
let shrine: ShrineWorld | null = null, inChamber = false, seal: Seal | null = null;
let camp: CampWorld | null = null, fireRing: { dispose(): void } | null = null, lodge: LodgeWorld | null = null, atCamp: { x: number; z: number; yaw: number } | null = null, campNext: (() => void) | null = null;
let skyPic: { dispose(): void } | null = null;
let floor: FloorId = 1;
let playing = false, busy = false, voiceOn = false;
let intents: Intent[] = [];

const veil = document.createElement('div');
veil.style.cssText = 'position:fixed;inset:0;background:#120f1c;opacity:0;transition:opacity .5s;pointer-events:none;z-index:50';
document.body.append(veil);
const fade = (o: number) => { veil.style.opacity = String(o); return new Promise((r) => setTimeout(r, 520)); };

const nextView = () => { const m = view.next(); try { localStorage.setItem('aether-view', m); } catch { /* play on */ } };
try { const m = localStorage.getItem('aether-view') as ViewMode; if (VIEWS.includes(m)) view.set(m); } catch { /* storage may be blocked */ }
diorama.load(); const lens = new LensPanel(document.body);
const push = (i: Intent) => {
  if (i.type === 'lens') { if (playing) { if (!lens.open && view.mode !== 'diorama') { view.set('diorama'); } lens.toggle(); } return; }
  if (i.type === 'view') { if (playing && !busy && !ui.dialogueOpen) { nextView(); bus.emit('toast', { text: `View: ${VIEW_NAME[view.mode]}. G for the next`, tone: 'info' }); } return; }
  if (i.type === 'menu') { if (playing) ui.toggleMenu(); return; }
  if (!playing || busy || cine.on) return;
  if (i.type === 'interact') { interact(); return; }
  if (ui.dialogueOpen) return;
  intents.push(i);
};
const voice = new Voice({
  onCommand: (command) => push({ type: 'command', command, source: 'voice' }),
  onStatus: (s, heard) => ui.voiceStatus(s, heard),
});
const cb: UiCallbacks = {
  intent: push,
  equip: (id) => { growth.equip(id); save(); },
  improve: (id) => { const done = growth.improve(id); if (done) save(); return done; },
  learn: (id) => { if (id) growth.learn(id); else growth.unlearn(); save(); },
  friends: () => friends.toggle(true), company: () => (!coop.on ? 'Alone' : coop.guest ? 'Guest' : `${coop.friends.length + 1} players`),
  travel: (f) => {
    if (coop.guest) return bus.emit('toast', { text: 'Your friend chooses the floor.', tone: 'info' });
    if (sim?.state.sealed) return bus.emit('toast', { text: 'The way back is sealed while the guardian stands.', tone: 'danger' });
    if (growth.state.unlocked.includes(f)) void travel(f);
  },
  setVoice: (on) => { voiceOn = on; audio.setSpeech(on); on ? voice.start() : voice.stop(); },
  setVolume: (v) => audio.setVolume(v),
  setMusic: (on) => audio.setMusic(on),
  setQuality: (q) => { fx.setQuality(q); setShadowQuality(stage, q); pace.reset(q, q === 'low' ? 1.5 : q === 'ultra' ? 1 / Math.min(1.75, Math.max(1, devicePixelRatio)) : 1 / Math.min(1.5, Math.max(1, devicePixelRatio))); },
  setSharp: (on) => pace.keepSharp(on), setCool: (on) => pace.cool(on),
  setScenes: (on) => { fightCam.enabled = fx.bold = on; if (!on) fightCam.stop(); },
  setMotion: (on) => { for (const k of ['chasecam', 'motionblur'] as const) gfx.set(k, on ? undefined : false); },
  view: () => VIEW_NAME[view.mode], nextView, look: () => diorama.name ?? 'Custom', nextLook: () => { diorama.next(); },
  difficulty: () => level,
  setDifficulty,
  begin: () => void start(),
};
const ui = createUi(host, bus, cb, () => growth.goal(), growth.jobs);
// Replies to a dialogue choice arrive after the choice is picked.
growth.onDialogue = (d) => ui.say(d); growth.onForge = () => ui.openForge(); growth.onBoard = () => ui.openBoard();
growth.jobs.onHunt = (j) => { if (j.floor === floor) { sim?.wake(j.at.x, j.at.z, j.r + 2, j.boss); if (j.boss) world?.setCleared(false); } };
growth.guild.onParty = (ids) => { if (!coop.on) sim?.setParty(ids); save(); };
const cine = new Cine(gcam, host);
// ---------- friends ----------
const coop = new Coop(bus, () => ({ name: growth.state.names[growth.state.lead], names: [growth.state.names.hero, growth.state.names.vanguard], looks: [growth.state.look.hero, growth.state.look.vanguard] }), () => ({ floor, gate: growth.gateOpen(floor), cleared: !!sim?.state.floorCleared || growth.state.cleared.includes(floor) }));
const friends = new FriendsPanel(host, coop, { may: () => (!playing || busy || cine.busy ? 'One moment, the game is still opening.' : !growth.joined ? 'First find your partner on the road. Then friends can come.' : sim?.state.bossActive ? 'Not in the middle of a guardian fight.' : atCamp ? 'Put out the fire first.' : null), closed: () => canvas.focus() }), tags = new Tags(document.body);
let call: Place | null = null; // where the host is, to be followed as soon as nothing else is going on
coop.onPlace = (p) => { call = p; }; coop.onEnd = () => { call = { floor: growth.state.unlocked.includes(floor) ? floor : 1, gate: false, cleared: false }; };
coop.onChange = () => { growth.visiting = coop.guest; friends.refresh(); sim?.setParty(coop.on ? [] : growth.state.guild.party); };
function follow() {
  if (!call || busy || !playing || cine.busy || atCamp || sim?.state.finisher) return; const p = call, here = coop.guest && coopFloor === p.floor; call = null;
  if (!here) { void travel(p.floor); return; } coop.aside(); if (p.gate) { sim!.openGate(); sealGate(); } world?.setCleared(p.cleared);
}
let coopFloor: FloorId | null = null;
/** Same colours as somebody already here? Then their coat is dyed, so that nobody is mistaken for anybody else. */
function paint(e: Entity, a: ActorView) {
  const c = e.friend && coop.cardOf(e.friend), i = e.archetype === 'vanguard' ? 1 : 0, w = WHO[i]; if (!c) return; const look = { ...c.looks[i] }, taken = new Set([growth.state.look[w].cloth, ...coop.friends.slice(0, coop.friends.findIndex((f) => f.id === e.friend)).map((f) => f.card.looks[i].cloth)]);
  if (taken.has(look.cloth)) look.cloth = swatches(w, 'cloth').map((q) => q[1]).filter((q) => !taken.has(q))[1 + coop.friends.findIndex((f) => f.id === e.friend)] ?? look.cloth;
  void paintApart(w, look).then((t) => { if (actors.get(e.id) !== a) { for (const q of Object.values(t)) q.dispose(); return; } for (const m of a.meshes) { const mat = m.material as { name: string; diffuseTexture?: unknown } | null, q = mat && t[mat.name.replace('model-', '') as 'hair']; if (q) mat!.diffuseTexture = q; } painted.set(e.id, Object.values(t)); }).catch((err) => console.warn('[friend]', err));
}
const painted = new Map<number, { dispose(): void }[]>();
function unpaint(id: number) { painted.get(id)?.forEach((t) => t.dispose()); painted.delete(id); }
/** Conversations always stand the two face to face and take the camera. */
const speak = (n: Entity, d: Dialogue) => { const p = sim!.state.player; n.yaw = Math.atan2(p.x - n.x, p.z - n.z); talk.begin(n, sim!.state, world!.colliders); ui.say(d); };
const input = new Input(canvas, { onIntent: push, onWalk: (on) => bus.emit('toast', { text: on ? 'Walking' : 'Jogging', tone: 'info' }) });
input.setEnabled(false);
const pad = new Pad({ onIntent: push, onSkill: (s) => input.skill(s), near: () => !!sim && !busy && !sim.state.player.fly && !sim.state.player.armed && !sim.state.finish && !!(npcNear() ?? findNear() ?? wayNear() ?? (gateNear() || null)), inUi: () => !playing || cine.on || ui.dialogueOpen || ui.menuOpen });
bus.on('playerHit', () => pad.rumble(0.7, 160)); bus.on('parry', (e) => { if (e.by === 'player') pad.rumble(0.35, 90); });

function save() { store(growth.serialize()); }
function npcNear(): Entity | null {
  const s = sim!.state, p = s.player, b = LODGES[floor].board, board = missionsNear(); let best: Entity | null = null;
  // Of two people side by side, the one the player looks at. The mission board counts as one more, and a companion never stands in its way.
  const weigh = (q: { x: number; z: number }) => { const x = q.x - p.x, z = q.z - p.z, d = Math.hypot(x, z); return d - (1.2 * (x * Math.sin(p.yaw) + z * Math.cos(p.yaw))) / Math.max(0.01, d); }; let low = board ? weigh(b) : Infinity;
  for (const e of s.entities) if (e.kind === 'npc' || (e.kind === 'ally' && !e.friend && e.alive && !board && !p.armed && atLodge(floor, p.x, p.z, 2))) { const cost = weigh(e); if (Math.hypot(e.x - p.x, e.z - p.z) < 3 && cost < low) { low = cost; best = e; } }
  return best;
}
const LOOK = { chest: 'Open', shrine: 'Visit', vista: 'Look out from', relic: 'Look at', sigil: 'Take the', light: 'Catch', legend: 'Draw' } as const;
function hint(): string | null {
  const me = sim!.state.player; if (me.fly) return flights > 4 ? null : me.glide ? 'A D   Steer, W dive, S slow, B barrel roll, Space fold' : 'Space   Open the glider';
  if (sim!.state.finish) return 'F   Finishing move';
  const n = npcNear(); if (n) return `E   Talk to ${n.name}`;
  const f = findNear(); if (f) return `E   ${LOOK[f.kind]} ${f.kind === 'light' ? 'the small light' : f.name}`;
  const st = stoneNear(); if (st !== null) return `E   Touch the stone of ${SIGNS[st]}`; if (sealNear()) return seal!.open ? 'E   Step through the seal' : 'E   Look at the seal';
  if (boardNear()) return 'E   Read the notice board'; if (missionsNear()) return 'E   Read the mission board';
  if (!me.armed && windAt(floor, me.x, me.z)) return 'Space, then Space again   Ride the wind';
  if (campNear()) return 'E   Light the fire and make camp';
  const way = wayNear(); if (way === 'hall') return 'E   Enter the Climbers\' Hall'; if (way === 'street') return 'E   Back to the market'; if (way === 'vault') return 'E   Back to the vault'; if (way) return way === 'in' ? `E   Enter ${FLOORS[floor].cave.name}` : 'E   Climb back out';
  if (gateNear()) return 'E   Use the gate';
  const p = sim!.state.player;
  return !growth.gateOpen(floor) && !(coop.guest && coop.place?.gate) && Math.abs(p.x) < 6 && p.z > -24 && p.z < -19 ? `The gate is sealed. Its sigil lies in ${FLOORS[floor].cave.name}, west of here` : null;
}
function gateNear() {
  const g = world?.portal, p = sim!.state.player;
  return !!g && Math.hypot(g.x - p.x, g.z - p.z) < 4.5;
}
function findNear(): Find | null {
  const p = sim!.state.player; let best: Find | null = null, bd = 2.4; if (sealNear()) return null;
  for (const f of FLOORS[floor].finds) {
    if (growth.hasFound(f.id) && (f.kind === 'light' || f.kind === 'sigil' || f.kind === 'legend')) continue;
    const d = Math.hypot(f.x - p.x, f.z - p.z) - (f.kind === 'legend' ? SHRINE.steps - 0.4 : 0); if (d < bd) { bd = d; best = f; }
  }
  return best;
}
/** The way into or out of the dungeon, when the player stands at it. */
type Way = 'in' | 'out' | 'hall' | 'street' | 'shrine' | 'vault';
const sealNear = () => { const p = sim!.state.player; return !!dungeon && !!seal && Math.abs(p.x - DUNGEON.seal.x) < 2.6 && p.z > DUNGEON.seal.z - 2 && p.z < DUNGEON.seal.z + 1; };
const stoneNear = (): number | null => { if (!dungeon || !seal || seal.open) return null; const p = sim!.state.player, k = DUNGEON.stones.findIndex((q) => Math.hypot(q.x - p.x, q.z - p.z) < 2); return k < 0 || seal.lit.includes(k) ? null : k; };
const campNear = () => { const s = sim!.state, c = CAMPS[floor]; return growth.joined && !s.player.armed && !s.bossActive && s.partner.alive && Math.hypot(c.x - s.player.x, c.z - s.player.z) < 2.3; };
/** Down by the fire. The fight stands still meanwhile; talking, cooking and resting are all conversations. */
async function makeCamp() {
  if (busy || atCamp || !sim) return; if (coop.on) { bus.emit('toast', { text: 'The fire is for two. Camp when your friends have gone.', tone: 'info' }); return; }
  busy = true; input.setEnabled(false); await fade(1); const p = sim.state.player, q = sim.state.partner;
  try {
    camp ??= await (await import('./world/camp')).buildCamp(stage, floor); atCamp = { x: p.x, z: p.z, yaw: p.yaw + Math.PI }; setWeather('clear', 0, 0); audio.setRain(0); raining = false; rainIn = 60;
    [p, q].forEach((e, i) => { const s = CAMP.seats[i]; Object.assign(e, { x: CAMP.x + s.x, z: CAMP.z + s.z, yaw: s.yaw, speed: 0, armed: false, seated: true, air: 0 }); Object.assign(e.action, { name: 'idle', t: 0, dur: 1, variant: undefined, seq: e.action.seq + 1 }); });
    camp.setInside(true); skyLight.amount = 0; view.reset(); syncActors(0, 0); await scene.whenReadyAsync(); campMenu();
  } catch (e) { console.error(e); standUp(); bus.emit('toast', { text: 'The wood is too wet to burn.', tone: 'danger' }); }
  intents = []; busy = false; input.setEnabled(true); await fade(0);
}
function campMenu() {
  const c = growth.camp, who = growth.partnerName; campNext = leaveCamp;
  const choices = [
    { label: c.ready ? 'Talk' : 'Sit a while', pick: () => { ui.say(c.speak()); campNext = campMenu; save(); } },
    { label: 'Cook', pick: cookMenu },
    { label: 'Rest', pick: () => { const s = sim!.state; s.player.hp = s.player.maxHp; s.partner.hp = s.partner.maxHp; s.potions = Math.max(s.potions, s.maxPotions); ui.say({ who, lines: ['Sleep. I will take the first watch.', 'Morning already. You look better, and the bottles are full.'] }); campNext = leaveCamp; } },
    { label: 'Put out the fire', pick: () => { campNext = leaveCamp; } },
  ];
  ui.say({ who, lines: [c.meal ? `Still warm from the ${MEALS[c.meal.id].name}.` : 'The fire is good. Nobody is hunting us tonight.'], choices });
}
function cookMenu() {
  const c = growth.camp; campNext = campMenu;
  ui.say({ who: 'The pot', lines: [`One meal at a time. ${(Object.keys(MEALS) as MealId[]).map((k) => `${MEALS[k].name}: ${MEALS[k].note}`).join('. ')}.`], choices: [
    ...(Object.keys(MEALS) as MealId[]).map((k) => ({ label: c.recipe(k), pick: () => { ui.say(c.cook(k) ? { who: growth.partnerName, lines: [MEALS[k].line] } : { who: 'The pot', lines: ['There is not enough for that. What the creatures of each floor drop goes in here.'] }); campNext = campMenu; save(); } })),
    { label: 'Back', pick: () => { campNext = campMenu; } }] });
}
/** The weather a floor always has: snow on the frozen harbour, clear sky elsewhere. */
const homeWeather = () => { const snow = floor === 41 && !inside && !indoors && !inChamber; setWeather(snow ? 'snow' : 'clear', snow ? 0.45 : 0, 0); };
function standUp() { for (const e of [sim!.state.player, sim!.state.partner]) (e as { seated?: boolean }).seated = false; camp?.setInside(false); skyLight.amount = 1; homeWeather(); if (atCamp) sim!.place(atCamp.x, atCamp.z, atCamp.yaw); atCamp = null; campNext = null; }
async function leaveCamp() {
  if (busy || !atCamp) return; busy = true; input.setEnabled(false); await fade(1);
  standUp(); gcam.snap(sim!.state.player); chase.reset(); view.reset(); syncActors(0, 0); save(); intents = []; busy = false; input.setEnabled(true); await fade(0);
}
const missionsNear = () => { const p = sim!.state.player, b = LODGES[floor].board; return Math.hypot(b.x - p.x, b.z - p.z) < 1.9; };
const boardNear = () => { const p = sim!.state.player; return Math.hypot(HALL.board.x - p.x, HALL.board.z - p.z) < 2.6; };
function wayNear(): Way | null {
  const p = sim!.state.player, c = FLOORS[floor].cave;
  if (floor === 1 && Math.hypot(HALL.door.x - p.x, HALL.door.z - p.z) < 2.3) return 'hall';
  if (Math.hypot(HALL.exit.x - p.x, HALL.exit.z - p.z) < 1.9) return 'street'; if (shrine && Math.hypot(SHRINE.exit.x - p.x, SHRINE.exit.z - p.z) < 1.9) return 'vault';
  if (Math.hypot(c.x - p.x, c.z - p.z) < 3.2) return 'in';
  return Math.hypot(DUNGEON.exit.x - p.x, DUNGEON.exit.z - p.z) < 2.6 ? 'out' : null;
}
const setColliders = () => sim?.setColliders([...(world?.colliders ?? []), ...(dungeon?.colliders ?? []), ...(hall?.colliders ?? []), ...(shrine?.colliders ?? [])]);
/** Paths are rebuilt when the walkable world changes: a gate opens, a dungeon is loaded. */
function buildNav() {
  const mine = sim, land = world;
  if (!mine || !land) return;
  // Loads in the background; until then characters steer straight.
  import('./combat/nav').then((n) => n.createNav([...land.colliders, ...(dungeon?.colliders ?? []), ...(hall?.colliders ?? []), ...(shrine?.colliders ?? [])])).then(
    (n) => { if (sim === mine) { nav?.dispose(); nav = n; mine.setNav(n); } else n.dispose(); },
    (e) => console.warn('Navigation unavailable, using direct steering', e),
  );
}
const sealGate = () => { const s = sim?.state; if (s) world?.setSealed(s.bossActive || !(growth.gateOpen(floor) || (coop.guest && coop.place?.gate))); };
async function passage(way: Way) {
  if (busy || !sim || sim.state.bossActive) return;
  busy = true; input.setEnabled(false); await fade(1);
  try {
    if (way === 'in' && !dungeon) {
      dungeon = await (await import('./world/dungeon')).buildDungeon(stage, floor); if (growth.gateOpen(floor)) dungeon.calm(); seal = new Seal(floor, growth.flags.has(`seal-${floor}`)); dungeon.seal.set(seal.lit, seal.open, true);
      setColliders(); buildNav();
    }
    if (way === 'hall' && !hall) { hall = await (await import('./world/hall')).buildHall(stage); setColliders(); buildNav(); }
    if (way === 'shrine' && !shrine) { shrine = await (await import('./world/shrine')).buildShrine(stage, floor, growth.hasFound(`f${floor}-legend`)); setColliders(); buildNav(); }
    const c = FLOORS[floor].cave, d = HALL.door, to = way === 'shrine' ? SHRINE.start : way === 'vault' ? { x: DUNGEON.seal.x, z: DUNGEON.seal.z - 1.4, yaw: Math.PI } : way === 'hall' ? HALL.start : way === 'street' ? { x: d.x + Math.sin(d.yaw), z: d.z + Math.cos(d.yaw), yaw: d.yaw } : way === 'in' ? DUNGEON.start : { x: c.x + Math.sin(c.yaw) * 4, z: c.z + Math.cos(c.yaw) * 4, yaw: c.yaw };
    sim.place(to.x, to.z, to.yaw);
    if (way === 'in' && !growth.flags.has(`cave-${floor}`)) { growth.flags.add(`cave-${floor}`); growth.refreshQuests(); }
    goInside(); gcam.snap(sim.state.player); chase.reset(); view.reset(); syncActors(0, 0); save();
    await scene.whenReadyAsync();
  } catch (e) { console.error(e); bus.emit('toast', { text: 'The way down is blocked.', tone: 'danger' }); }
  intents = []; busy = false; input.setEnabled(true); await fade(0);
}
/** Falling, warping and walking out all end up here: the dungeon is lit exactly while the player is in it. */
function goInside() {
  const p = sim!.state.player, room = !!hall && inHall(p.x, p.z), chamber = !!shrine && inShrine(p.x, p.z), now = !!dungeon && !room && !chamber && underground(p.x);
  // One interior is left before the other is lit, because each puts the daylight back as it found it.
  if (room !== indoors && !room) { indoors = false; hall!.setInside(false); }
  if (chamber !== inChamber && !chamber) { inChamber = false; shrine!.setInside(false); }
  if (now !== inside) { inside = now; dungeon?.setInside(now); }
  if (room !== indoors) { indoors = room; hall!.setInside(true); }
  if (chamber !== inChamber) { inChamber = chamber; shrine!.setInside(true); }
  if (floor === 41 && !atCamp && (weatherNow.snow > 0) === (inside || indoors || inChamber)) homeWeather(); // no snow under a roof
  skyLight.amount = now || room || chamber ? 0 : 1;
}
/** One of the three stones before the sealed door. */
function touchStone(k: number): void {
  const r = seal!.touch(k); if (r === 'idle') return;
  if (r === 'wrong') { dungeon!.seal.wrong(); bus.emit('toast', { text: 'The stones go dark. Watch the seal: it shows the order.', tone: 'danger' }); return; }
  dungeon!.seal.set(seal!.lit, seal!.open); bus.emit('uiClick', {}); if (r === 'lit') { bus.emit('toast', { text: `The stone of ${SIGNS[k]} wakes`, tone: 'gold' }); return; }
  growth.flags.add(`seal-${floor}`); save(); const { x } = DUNGEON.seal;
  cine.play([{ from: [x - 3.4, 1.5, -24.5], to: [x - 1.4, 2, -22.5], look: [x, 2.7, -15.8], dur: 4.2, fov: 0.85, say: 'The seal turns, and the stone behind it sinks into the floor.' }]);
}
/** The sword leaves its stone: a short film, and then it is yours. */
function drawSword(f: Find): void {
  const { x, z } = SHRINE, p = sim!.state.player; let then = () => {}; p.x = x; p.z = z - SHRINE.steps - 0.5; p.yaw = 0; Object.assign(sim!.state.partner, { x: x - 2.6, z: z - 3.4, yaw: 0.6 }); shrine!.draw(() => { const d = growth.find(f); if (f.reward.weapon) growth.equip(f.reward.weapon); then = () => ui.say(d); save(); }); audio.setMood('victory', floor);
  cine.play([
    { from: [x + 1.1, 0.7, z - 6.2], to: [x + 0.7, 1.0, z - 5.3], look: [x, 2.3, z], lookTo: [x, 2.9, z], dur: 2.4, fov: 0.85 },
    { from: [x + 3.0, 1.5, z - 4.6], to: [x + 0.9, 1.9, z - 5.2], look: [x, 3.3, z], lookTo: [x, 4.2, z], dur: 2.5, fov: 0.85 },
    { from: [x + 1.0, 1.35, z - 1.2], to: [x + 0.75, 1.45, z - 1.5], look: [x, 1.3, z - SHRINE.steps - 0.5], dur: 2.4, fov: 0.6 },
  ], () => { shrine?.taken(); then(); mood(); });
}
function interact() {
  if (ui.dialogueOpen || sim?.state.player.fly) return;
  const n = npcNear();
  if (!n) {
    const f = findNear(), way = wayNear();
    if (f?.kind === 'legend') { drawSword(f); return; }
    const st = stoneNear(); if (st !== null) { touchStone(st); return; }
    if (f) { ui.say(growth.find(f)); finds?.take(f.id); if (f.kind === 'sigil') { sim!.openGate(); buildNav(); sealGate(); dungeon?.calm(); coop.changed(); } save(); }
    else if (sealNear()) { if (seal!.open) void passage('shrine'); else ui.say({ who: 'The seal', lines: ['Three signs wake on the door, one after another, and go dark again.', 'The same three signs are cut into the stones of this room.'] }); }
    else if (boardNear()) ui.openBoard(); else if (missionsNear()) { if (growth.joined) ui.openBoard(true); else ui.say({ who: 'Mission board', lines: ['Work for parties only. Nobody here walks alone.'] }); }
    else if (campNear()) void makeCamp();
    else if (way) void passage(way);
    else if (gateNear()) ui.toggleMenu(true, 'map');
    return;
  }
  speak(n, growth.dialogue(n.name));
}

const unseen = new Set<string>();
/** Distant characters are posed less often and lose their fine contour, which costs a second draw of every part. */
interface Ease { owed: number; tick: number; inked: AbstractMesh[]; ink: boolean }
const ease = new WeakMap<ActorView, Ease>(); let turn = 0;
const cut = new CutIn(host), fightCam = new FightCam(bus, gcam, {
  height: (id) => actors.get(id)?.height ?? 2, scene: (on) => host.querySelector('.as-ui')?.classList.toggle('scene', on), eyes: (ms) => { const s = sim!.state, me = s.player.archetype === 'vanguard' ? 'vanguard' : 'hero'; cut.eyes(s.partner.action.name === 'dash' ? [me, me === 'hero' ? 'vanguard' : 'hero'] : [me], SKILLS.burst.name, ms); },
  name: (f, phase, ms) => cut.name(phase < 2 ? f.name : f.phase > 2 ? 'Final form' : 'Second form', phase < 2 ? `Guardian of floor ${floor}` : f.name, ms), impact: (x, y, z) => { fx.impact(x, y, z); fx.shake(0.7); }, clash: (v) => cut.clash(v), quiet: () => view.inside, together: () => coop.on,
});
function syncActors(dt: number, time: number) {
  wield(growth.state.equipped, growth.levelOf(growth.state.equipped));
  const s = sim!.state, cam = gcam.cam.globalPosition, look = gcam.cam.getDirection(Vector3.LeftHandedForwardReadOnly); turn++;
  for (const [id, a] of actors) if (id >= 50000 && !s.entities.some((e) => e.id === id)) { a.dispose(); actors.delete(id); unpaint(id); } // a friend has gone
  for (const e of s.entities) {
    let a: ActorView | undefined = actors.get(e.id);
    if (!a) {
      if (!e.alive) continue;
      if (unseen.has(e.archetype)) continue;
      // One character that cannot be built must not stop the game.
      try { a = createActor(stage, e.archetype, e.id, e); } catch (err) { unseen.add(e.archetype); console.warn(`No view for ${e.archetype}`, err); continue; }
      actors.set(e.id, a); if (e.friend) paint(e, a);
    }
    // Far characters are neither posed nor drawn; the margin stops flicker at the border.
    const far = Math.hypot(e.x - s.player.x, e.z - s.player.z), on = e.kind === 'boss' ? far < 95 : far < (a.root.isEnabled(false) ? 58 : 54);
    // A friend right in front of the lens would fill the picture.
    if (on && e.kind === 'ally' && !ui.dialogueOpen && Math.hypot(e.x - cam.x, e.z - cam.z) < 1.5) { a.root.setEnabled(false); continue; }
    if (on !== a.root.isEnabled(false)) a.root.setEnabled(on);
    if (!on) continue;
    let q = ease.get(a); if (!q) ease.set(a, (q = { owed: 0, tick: e.id, inked: a.meshes.filter((m) => (m as Mesh).renderOutline) as AbstractMesh[], ink: true }));
    const lead = e === s.player || e === s.partner || e.kind === 'boss', ink = lead || far < 17; if (ink !== q.ink) { q.ink = ink; for (const m of q.inked) (m as Mesh).renderOutline = ink; }
    const behind = (e.x - cam.x) * look.x + (e.z - cam.z) * look.z < -3, every = lead || ui.dialogueOpen || dt === 0 ? 1 : behind && far > 6 ? 4 : far > 36 ? 3 : far > 20 ? 2 : 1; q.owed += dt;
    if ((turn + q.tick) % every) { a.root.position.x = e.x; a.root.position.z = e.z; continue; }
    a.sync(talk.pose(e, s), q.owed, time); q.owed = 0; if (e.kind === 'mob' && e.air) a.root.position.y += e.air;
    if (e === s.player && s.art?.kind === 'vanish' && s.art.t / s.art.dur > ART.vanish.go && s.art.t / s.art.dur < ART.vanish.back) a.root.setEnabled(false);
  }
}

/** Made the first time somebody opens one. Blue for the blade, red for the rapier. */
const gliders = new Map<string, Glider>(); let flights = 0;
function syncGliders(dt: number, time: number) {
  for (const e of [sim!.state.player, sim!.state.partner]) { let g = gliders.get(e.archetype); if (!g) { if (!e.fly) continue; gliders.set(e.archetype, (g = createGlider(stage, e.archetype === 'vanguard' ? '#b8434a' : '#3f6fae'))); } g.sync(e, actors.get(e.id), dt, time); }
}
bus.on('glide', (e) => { if (e.open && e.id === sim?.state.player.id) flights++; });
// Nowhere to land: the picture darkens while the wind brings them back.
bus.on('carried', (e) => { veil.style.opacity = e.on ? '1' : '0'; if (!e.on && sim) { gcam.snap(sim.state.player); chase.reset(); view.reset(); bus.emit('toast', { text: 'The wind carries you back.', tone: 'info' }); } });

async function travel(f: FloorId) {
  if (busy) return; busy = true;
  input.setEnabled(false); await loading.open(f, 'Opening the gate');
  save();
  gliders.forEach((g) => g.dispose()); gliders.clear(); actors.forEach((a) => a.dispose()); actors.clear(); for (const id of [...painted.keys()]) unpaint(id); skyPic?.dispose(); skyPic = null;
  camp?.dispose(); camp = null; fireRing?.dispose(); fireRing = null; lodge?.dispose(); lodge = null; atCamp = null;
  if (inChamber) shrine?.setInside(false); inChamber = false; shrine?.dispose(); shrine = null; seal = null; if (indoors) hall?.setInside(false); indoors = false; hall?.dispose(); hall = null; if (inside) dungeon?.setInside(false); inside = false; dungeon?.dispose(); dungeon = null; finds?.dispose(); finds = null; world?.dispose(); world = null; setGround();
  floor = growth.floor = f; intents = [];
  await loading.step(0.08, 'Building the floor'); world = await (await loadFloor(f))(stage); await loading.step(0.45, 'Calling the climbers'); setGround(world.height?.bind(world)); finds = buildFinds(stage, f, (id) => growth.hasFound(id)); fireRing = buildRing(stage, f); lodge = buildLodge(stage, f); world.colliders.push({ ...CAMPS[f], r: 0.75 }, ...lodgeColliders(f));
  const kept = sim?.state;
  nav?.dispose(); nav = null;
  sim = new Sim(bus, f, growth.modifiers(), { ...(kept && { potions: kept.potions, warps: kept.warps }), gate: growth.gateOpen(f) || (coop.guest && !!coop.place?.gate), lead: growth.state.lead, names: growth.state.names, party: growth.joined && !coop.on ? growth.state.guild.party : [], ...(!growth.joined && { post: POST }) }); cine.stop();
  story = new Opening(bus, growth, sim, { film: (shots, done) => cine.play(shots, done), talk: speak, busy: () => cine.busy || ui.dialogueOpen });
  audio.setSpots(world.sounds ?? []); sim.setColliders(world.colliders); sim.setDifficulty(level);
  coop.bind(sim, f); coopFloor = f; buildNav(); sealGate();
  if (coop.guest ? coop.place?.cleared : growth.state.cleared.includes(f)) world.setCleared(true);
  await loading.during(models, 0.45, 0.78, () => modelShare.done / modelShare.all); await Promise.all((['hero', 'vanguard'] as const).map((w) => dress(w, growth.state.look[w]))); skyPic = await skyImage(stage, f); await loading.step(0.86, 'Lighting the lamps');
  gcam.snap(sim.state.player); chase.reset(); view.reset(); scene.activeCamera = gcam.cam; skyLight.amount = 1; homeWeather(); rainIn = 70; raining = false; audio.setRain(0);
  syncActors(0, 0); loading.to(0.93);
  await scene.whenReadyAsync();
  busy = false; pace.rest(5); input.setEnabled(true); mood(); canvas.focus();
  bus.emit('zone', { zone: 'town' });
  // The story starts under the fading picture, so a film follows on without a glimpse of the square.
  if (!new URLSearchParams(location.search).has('go')) playing = true;
  await cut.prepare(stage); await loading.close(); coop.arrived(); if (coop.guest) gcam.snap(sim!.state.player);
}

function mood() {
  if (!sim) return;
  const s = sim.state;
  audio.setMood(s.bossActive ? (`boss${floor}` as 'boss1' | 'boss22' | 'boss41' | 'boss75') : s.zone === 'town' ? 'town' : 'field', floor);
}

let title: { hide(): void } | null = null;
let titleScene: { update(dt: number, t: number): void; dispose(): void } | null = null;
function showTitle() {
  const sky = createSky(stage, 'sunset'); const cit = buildCitadel(stage, 'hero');
  const cam = new ArcRotateCamera('title', -Math.PI / 2, 1.42, 230, new Vector3(0, 48, 0), scene);
  cam.maxZ = 3000; scene.activeCamera = cam; let near = 0;
  titleScene = {
    update(dt, t) { cam.alpha += dt * 0.025; near = Math.min(1, near + dt / 5);
      // The citadel stands to the right of the menu; on a narrow window it stays in the middle.
      const wide = engine.getRenderWidth() / Math.max(1, engine.getRenderHeight()); cam.radius = 262 - 40 * (1 - (1 - near) ** 3); cam.targetScreenOffset.x = wide > 1.3 ? wide * 24 : 0; sky.update(dt, t, cam.position); cit.update(dt, t); },
    dispose() { sky.dispose(); cit.dispose(); cam.dispose(); },
  };
  title = createTitle(host, { difficulty: level, onDifficulty: setDifficulty, onBegin: () => void start(), hasSave: load() !== undefined, who: `${growth.state.names[growth.state.lead]}, level ${growth.state.level}`, onReset: () => { try { localStorage.removeItem(SAVE); } catch { /* nothing saved */ } location.reload(); } });
}
/** Places the address can start at: floor, x, z, yaw. */
const SPOTS: Record<string, [FloorId, number, number, number]> = { bamboo: [22, -32, -104.5, 2.4], gorge: [22, -30, -145.2, -1.8], village: [1, -98, -52, -1.5], forest: [1, -66, -103, 2.8], farm: [1, -133, -44, -1.62], hills: [1, -205, -100, 0.9], meadow: [1, -157.4, -84, 2.8], crossroads: [1, -153.6, -125, 2.9], abbey: [1, -124, -152.6, 2.18] };
let mirror: Mirror | null = null;
/** A new climb starts at the character screen; with a saved one, or an address that names a place, the game opens at once. */
async function start() {
  if (playing || busy || mirror) return;
  const ask = new URLSearchParams(location.search); if (load() !== undefined || ask.has('go') || ask.has('floor')) return begin();
  await audio.unlock(); title?.hide();
  await loading.open(null, 'Waking the climbers'); await loading.during(models, 0, 0.7, () => modelShare.done / modelShare.all); await loading.step(0.75);
  const { Mirror: M } = await import('./story/mirror');
  mirror = new M(stage, host, (m) => { growth.begin(m.who, m.name, m.look); void begin(); }); scene.activeCamera = mirror.cam;
  await scene.whenReadyAsync(); await loading.close();
}
async function begin() {
  if (playing || busy) return;
  await audio.unlock();
  title?.hide();
  // For trying things out: ?go=bamboo starts at that place, ?floor=22 on that floor.
  const ask = new URLSearchParams(location.search), spot = SPOTS[ask.get('go') ?? ''], start = spot?.[0] ?? Number(ask.get('floor')), to: FloorId = start === 22 || start === 41 || start === 75 ? start : 1;
  await loading.open(to, 'Opening the gate');
  mirror?.dispose(); mirror = null;
  titleScene?.dispose(); titleScene = null;
  await travel(to);
  if (spot && sim) {
    await fade(1); sim.place(spot[1], spot[2], spot[3]); gcam.snap(sim.state.player); chase.reset(); view.reset();
    // Whatever streams in there should be standing before the picture opens.
    const from = performance.now(); do await new Promise((d) => setTimeout(d, 400)); while (['forest', 'meadow', 'crossroads', 'abbey'].includes(ask.get('go') ?? '') && world?.settled && !world.settled() && performance.now() - from < 20000);
    if (floor === 1) await new Promise((d) => setTimeout(d, 2000)); await fade(0);
  }
  playing = true;
}

bus.on('zone', () => mood());
// The doors of the last floor pull everybody inside, wherever they were.
bus.on('sealed', (e) => { if (e.on && coop.on && sim && !busy) { goInside(); gcam.snap(sim.state.player); chase.reset(); view.reset(); } });
bus.on('bossStart', () => { world?.setSealed(true); mood(); });
bus.on('floorCleared', () => { sealGate(); world?.setCleared(true); coop.changed(); audio.setMood('victory', floor); save(); setTimeout(mood, 9000); });
// Old jars and other things that break when a blade passes.
bus.on('strike', () => { const p = sim?.state.player; if (p) (world as FloorWorld & { strike?(x: number, z: number, yaw: number): number }).strike?.(p.x, p.z, p.yaw); });
bus.on('warp', (e) => { if (e.ok && sim) { goInside(); gcam.snap(sim.state.player); chase.reset(); view.reset(); } });
bus.on('respawn', () => { sealGate(); goInside(); if (sim) gcam.snap(sim.state.player); chase.reset(); view.reset(); mood(); });
// The two change places: their bodies are built again under the other's place in the fight.
bus.on('lead', () => { const s = sim?.state; if (!s) return; for (const e of [s.player, s.partner]) { actors.get(e.id)?.dispose(); actors.delete(e.id); } growth.state.lead = s.player.archetype === 'vanguard' ? 'vanguard' : 'hero'; growth.refreshQuests(); save(); });
bus.on('joined', () => { buildNav(); save(); }); bus.on('quest', save); bus.on('levelUp', save); bus.on('unlockTwinFang', save);
window.addEventListener('beforeunload', () => { if (playing) save(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && playing) save(); });

/** Showers come and go on the open floors; the seventy-fifth is roofed. */
function weatherTurn(dt: number) {
  if (floor === 75 || floor === 41 || (rainIn -= dt) > 0) return; const wet = Math.random() < (raining ? 0 : floor === 1 ? 0.35 : 0.55); raining = wet;
  const how = wet ? 0.45 + Math.random() * 0.45 : 0; setWeather(wet ? 'rain' : 'clear', how, 9); audio.setRain(how); rainIn = wet ? 50 + Math.random() * 50 : 80 + Math.random() * 90;
}
/** A hidden window draws nothing, but the friends' fight must go on: a clock of its own keeps it moving. */
const clock = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 50)'], { type: 'text/javascript' }))); let lastTick = performance.now();
clock.onmessage = () => { const now = performance.now(), dt = Math.min(0.25, (now - lastTick) / 1000); lastTick = now; if (!coop.on) return; if (document.hidden && sim && !busy) for (let t = dt; t > 0.001; t -= 0.05) sim.step(Math.min(0.05, t), STILL, [], gcam.yaw); coop.tick(dt); };
let time = 0, modT = 0, beat = false, lastStep = -1; const tempo = new Tempo();
engine.runRenderLoop(() => {
  const real = Math.min(engine.getDeltaTime() / 1000, 0.05); time += real; pad.poll(real);
  pace.limit(!busy && !mirror && (!!titleScene || ui.menuOpen || ui.dialogueOpen || !!atCamp), !!sim && (sim.state.bossActive || !!sim.state.player.armed));
  if (titleScene) titleScene.update(real, time); mirror?.update(real, time);
  if (sim && world && !busy) {
    if (!document.hidden) pace.update(engine.getDeltaTime()); weatherTurn(real);
    if ((modT -= real) <= 0) { modT = 0.25; const m = growth.modifiers(); if (playing && !atCamp) growth.jobs.tick(sim.state.player.x, sim.state.player.z); sim.setModifiers(m); input.setCrossEnabled(m.twinFang); }
    if (atCamp && !ui.dialogueOpen) { const next = campNext; campNext = null; next?.(); if (busy) return scene.render(); }
    follow(); if (busy) return scene.render(); if (playing && !atCamp && !coop.on) story?.update(real);
    const held = ui.dialogueOpen || cine.on || !!atCamp; if (playing && !held && !ui.menuOpen) growth.camp.tick(real);
    const axes = input.axes(!sim.state.player.armed, pad.out);
    // Hit-stop freezes the simulation for a few frames while effects and camera keep moving.
    input.quiet = sim.state.art?.kind === 'clash';
    const pace1 = tempo.step(sim.state, real, coop.on), slowed = real * pace1;
    fightCam.update(sim.state, world.colliders, real, pace1); const scene2 = fightCam.holding, stopped = (fx.hitStop > 0 || scene2) && !coop.on;
    if (atCamp) intents = []; else if (scene2) intents = []; else if (!stopped) { sim.facing = view.inside; (sim.state.player as { eyes?: boolean }).eyes = view.inside; sim.step(slowed, held ? STILL : axes, held ? [] : intents, gcam.yaw); intents = []; }
    const s = sim.state, dt = stopped ? 0 : slowed * s.timeScale;
    talk.step(s, held, ui.dialogueTyping, real); syncActors(scene2 ? real : dt, time); syncGliders(dt, time);
    // One sound for each foot that touches down, by what lies under it.
    const steps = actors.get(s.player.id)?.steps?.() ?? 0;
    if (steps !== lastStep) { const p = s.player; lastStep = steps; if (p.action.name === 'move' && !p.air && !p.fly) bus.emit('step', { surface: indoors ? 'wood' : inside || inChamber ? 'stone' : world.sole(p.x, p.z), foot: (steps & 1) as 0 | 1, run: Math.min(1, Math.max(0, (p.speed - 2.2) / 5)) }); }
    view.before(); view.follow(s, real);
    gcam.update(s, axes.look, real, world.colliders, fx.shakeOffset, fx.fovKick);
    chase.update(s, gcam, real, world.colliders);
    view.update(s, actors.get(s.player.id), held ? (input.tilt(pad.out), 0) : input.tilt(pad.out), real, talk.on || cine.busy || !!s.finisher || fightCam.on || !!atCamp, world.colliders); finishCamera(s, gcam, fx.shakeOffset); fightCam.apply(s, fx.shakeOffset, real); talk.apply(fx.shakeOffset); cine.apply(real); if (atCamp) camp!.frame(gcam.cam, time);
    view.after(s); tilt.update(view.model, view.focus);
    fx.update(s, dt, real);
    const feet = (e: Entity) => ({ id: e.id, x: e.x, y: (world!.height?.(e.x, e.z) ?? 0) + (e.air ?? 0), z: e.z, r: Math.min(1.1, 0.42 + e.radius * 0.35) }); walk(feet(s.player), [s.partner, ...s.entities].filter((e) => e.alive && e.id !== s.player.id).map(feet), dt);
    world.update(dt, time); if (!inside && !indoors && !inChamber && !atCamp) lodge?.update(time); if (inside) dungeon!.update(dt, time); if (indoors) hall!.update(dt, time); if (inChamber) shrine!.update(dt, time, sim!.state.player); if (atCamp) camp!.update(dt, time);
    tags.update(coop.on ? s.entities.filter((e) => e.friend && sim!.friends.groups.get(e.friend)?.bodies[0]?.e === e) : [], (e) => groundAt(e.x, e.z), gcam.cam, held || ui.menuOpen || !!s.finisher);
    finds?.update(s.player.x, s.player.z, time);
    ui.update(s, growth.state, real);
    ui.prompt(atCamp || held || friends.open || ui.menuOpen || s.finisher || (s.bossActive && !s.finish) ? null : hint());
    const low = s.player.alive && s.player.hp / s.player.maxHp < 0.28;
    if (low !== beat) audio.heartbeat((beat = low));
    const boss = s.entities.find((e) => e.kind === 'boss');
    audio.setTension(s.bossActive && boss ? 1 - boss.hp / boss.maxHp : 0);
    audio.update(s, real, gcam.yaw);
    // The sun's shadow volume travels with the player.
    stage.sun.position.set(s.player.x + 40, 50 + baseOf(s.player), s.player.z + 40);
  }
  if (scene.activeCamera) scene.render();
});

showTitle();
loading.to(0.7); scene.whenReadyAsync().then(() => { (window as any).__ready = true; void loading.close(); });

if (import.meta.env.DEV) {
  const si = new SceneInstrumentation(scene);
  Object.assign(window, {
    __draws: () => si.drawCallsCounter.current,
    // Automation hooks for screenshots and tests; stripped from production builds.
    game: { start, cine, cut, fightCam, get story() { return story; }, get mirror() { return mirror; }, view, diorama, tilt, gfx, pace, audio, setWeather, bus, growth, stage, gcam, fx, ui, push, travel, begin, makeCamp, get atCamp() { return atCamp; }, setQuality: cb.setQuality, LAYOUT, FLOORS, NAMES, get sim() { return sim; }, get world() { return world; }, get dungeon() { return dungeon; }, passage, interact, coop, friends, get voiceOn() { return voiceOn; } },
  });
}
