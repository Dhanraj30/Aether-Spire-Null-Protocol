import { MeshBuilder, Vector3 } from '@babylonjs/core';
import { bench } from './kit';
import { toon } from '../src/render/toon';
import { createActor, loadModels } from '../src/actors/model';
import { wield } from '../src/actors/swords';
import type { Entity } from '../src/core/types';
/** Swords in the hand and in the scabbard. ?who=vanguard ?own (built-in body) ?list=id:level:drawn:yaw:dual,... */
const Q = new URLSearchParams(location.search), who = (Q.get('who') ?? 'hero') as 'hero' | 'vanguard';
const { stage, cam, ready } = bench({ radius: +(Q.get('r') ?? 6.2), beta: 1.45, target: [0, 0.92, 0] }), { scene } = stage; cam.fov = 0.55;
const g = MeshBuilder.CreateGround('g', { width: 60, height: 60 }, scene); g.material = toon(scene, 'g', '#5d6573', { rim: 0 }); g.receiveShadows = true; scene.clearColor.set(0.33, 0.4, 0.5, 1);
stage.sun.direction = new Vector3(-0.45, -0.6, 0.65).normalize(); stage.sun.diffuse.set(1, 0.95, 0.88);
if (!Q.has('own')) await loadModels(stage);
const L = (Q.get('list') ?? 'wayfarer:0:1:180').split(',').map((s) => s.split(':')), gap = +(Q.get('gap') ?? 1.15);
const all = L.map(([id, lv, armed, yaw, dual], i) => { wield(id, +lv); const p = createActor(stage, who, 0), e = { id: i, kind: 'npc', archetype: who, name: '', x: (i - (L.length - 1) / 2) * gap, z: 0, yaw: (+yaw * Math.PI) / 180, speed: 0, strafe: 0, hp: 1, maxHp: 1, alive: true, radius: 0.4, phase: 1, dual: !!+(dual ?? 0), armed: armed === '1', action: { name: 'idle', t: 0, dur: 1, seq: 1 } } as unknown as Entity; const step = (dt: number, t: number) => { wield(id, +lv); p.sync(e, dt, t); }; for (let k = 0; k < 300; k++) step(1 / 120, k / 120); return { p, step }; });
Object.assign(window, { all, scene }); ready();
