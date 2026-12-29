import { MeshBuilder, Vector3 } from '@babylonjs/core';
import { bench } from './kit';
import { painted, toon } from '../src/render/toon';
import { createPerson, type PersonKind } from '../src/actors/people';
import { SKILLS } from '../src/core/data';
import type { ActionName, Entity, SkillId } from '../src/core/types';
/** ?view=line|leads|face|sheet|run|play &who= &skill= &yaw=deg &dual &seed= &alpha= &radius= &ty= &act= &speed= */
const q = new URLSearchParams(location.search), view = q.get('view') ?? 'line', yaw = (+(q.get('yaw') ?? 180) * Math.PI) / 180, dual = q.has('dual'), who = (q.get('who') ?? 'hero') as PersonKind, seed = +(q.get('seed') ?? 0);
const { stage, cam, ready } = bench({ radius: 6, beta: 1.42, target: [0, 0.95, 0] }), { scene } = stage;
const tex = painted(scene, 'tiles', 512, (c, s) => { c.fillStyle = '#b39a7c'; c.fillRect(0, 0, s, s); for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { c.fillStyle = (i * 7 + j * 3) % 4 ? '#a98f72' : '#bda587'; c.fillRect(i * 86 + 3, j * 86 + 3, 80, 80); } }, 9);
const g = MeshBuilder.CreateGround('g', { width: 60, height: 60 }, scene); g.material = toon(scene, 'g', '#ffffff', { map: tex, rim: 0 }); g.receiveShadows = true;
const ent = (archetype: PersonKind, x: number, z: number, y: number, a: Partial<Entity['action']> = {}, o: Partial<Entity> = {}): Entity => ({ id: 1, kind: 'npc', archetype, name: '', x, z, yaw: y, speed: 0, strafe: 0, hp: 1, maxHp: 1, alive: true, radius: 0.4, phase: 1, dual, action: { name: 'idle', t: 0, dur: 1, seq: 1, ...a }, ...o });
const live: [ReturnType<typeof createPerson>, Entity][] = [];
/** Play an action up to `upto` so springs and blends are in their real state, then hold. */
const freeze = (e: Entity, upto: number) => { const p = createPerson(stage, who, seed), dt = 1 / 120, n = e.action.name; e.action.name = 'idle'; for (let i = 0; i < 40; i++) p.sync(e, dt, i * dt); e.action.name = n; e.action.seq++; for (let t = 0; t <= upto; t += dt) { e.action.t = Math.min(t, e.action.dur); p.sync(e, dt, 1 + t); } };
if (view === 'line' || view === 'leads') {
  const L: [PersonKind, number][] = view === 'leads' ? [['hero', 0], ['vanguard', 0]] : [['guard', 1], ['townsfolk', 1], ['smith', 0], ['hero', 0], ['vanguard', 0], ['merchant', 0], ['townsfolk', 2], ['merchant', 1], ['guard', 4]];
  L.forEach(([w, s], i) => live.push([createPerson(stage, w, s), ent(w, (i - (L.length - 1) / 2) * (view === 'leads' ? 1.1 : 0.98), 0, yaw)])); cam.radius = view === 'leads' ? 2.9 : 6.4;
} else if (view === 'face') { live.push([createPerson(stage, who, seed), ent(who, 0, 0, yaw, { name: (q.get('act') ?? 'idle') as ActionName, dur: 4 })]); cam.setTarget(new Vector3(0, who === 'vanguard' ? 1.52 : 1.57, 0)); cam.radius = 0.95; cam.beta = 1.5; }
else if (view === 'run') { for (let i = 0; i < 8; i++) { const sp = i < 4 ? 1.6 : 5.6, e = ent(who, -4.2 + i * 1.2, 0, yaw, { name: 'move' }, { speed: sp, strafe: +(q.get('strafe') ?? 0) * sp }), p = createPerson(stage, who, seed), n = 240 + Math.round((((i % 4) / 4) * (0.86 + 0.36 * sp)) / sp * 120); for (let k = 0; k < n; k++) p.sync(e, 1 / 120, k / 120); } cam.radius = 6.8; cam.beta = 1.4; }
else if (view === 'sheet') {
  const sk = q.get('skill') as SkillId | null, N = 8;
  const S: [ActionName, number, number, string?][] = sk ? Array.from({ length: N }, (_, i) => { const { hits, dur } = SKILLS[sk]; return ['skill', hits >= 7 ? (Math.round((i * (hits - 1)) / (N - 1)) + 1) / (hits + 1) : (i + 1) / (N + 0.5), dur, sk]; }) : [['idle', 0.5, 1], ['dodge', 0.45, 0.35], ['parry', 0.45, 0.5], ['hurt', 0.3, 0.4], ['stagger', 0.5, 1.2], ['downed', 1, 1], ['death', 1, 1.4], ['heal', 0.6, 0.9]];
  S.forEach(([name, u, dur, variant], i) => freeze(ent(who, ((i % 4) - 1.5) * 2.15, i < 4 ? 1.3 : -1.3, yaw, { name, dur, variant }), u * dur)); cam.radius = 8.6; cam.beta = 1.12; cam.setTarget(new Vector3(0, 0.7, 0));
} else { cam.fov = 0.9; cam.setTarget(new Vector3(0, 1.25, 1)); cam.radius = 5; cam.beta = 1.36; const sp = +(q.get('speed') ?? 0); live.push([createPerson(stage, 'hero'), ent('hero', 0, 0, 0, { name: sp ? 'move' : 'idle' }, { speed: sp })], [createPerson(stage, 'vanguard'), ent('vanguard', 1.6, 1.2, -0.4)]); }
if (!q.has('backlit')) stage.sun.direction = new Vector3(-0.5, -0.6, 0.62).normalize();
if (q.has('alpha')) cam.alpha = +q.get('alpha')!; if (q.has('radius')) cam.radius = +q.get('radius')!; if (q.has('ty')) cam.target.y = +q.get('ty')!;
let time = 0; scene.onBeforeRenderObservable.add(() => { const dt = Math.min(0.05, stage.engine.getDeltaTime() / 1000); time += dt; for (const [p, e] of live) { e.action.t += dt; p.sync(e, dt, time); } });
Object.assign(window, { live, tris: () => { const o: Record<string, number> = {}; for (const m of scene.meshes) if (m.skeleton) { const k = m.name.split('-')[0]; o[k] = (o[k] ?? 0) + m.getTotalIndices() / 3; } return o; } }); ready();
