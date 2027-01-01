// ?who=ignis&mode=turn|sheet|view|close|live &phase=1 &attacks=cleave,slam &yaw=0.5 &name=idle&variant=&t=0
import { Color4, MeshBuilder, Vector3, CreateLineSystem, Color3, StandardMaterial } from '@babylonjs/core';
import { bench } from './kit';
import { painted, toon } from '../src/render/toon';
import { createMonster, MonsterKind } from '../src/actors/monsters';
import type { ActionName, Entity } from '../src/core/types';
import { Post } from '../src/fx/post';
import type { ActorView } from '../src/actors/types';
const Q = new URLSearchParams(location.search), who = (Q.get('who') ?? 'ignis') as MonsterKind, mode = Q.get('mode') ?? 'turn', phase = +(Q.get('phase') ?? 1);
const { stage, cam, ready } = bench(); const { scene } = stage;
scene.clearColor = Color4.FromHexString(Q.get('bg') ?? '#c9a88cff');
if (Q.get('dark')) { stage.sun.intensity = 0.6; stage.sun.diffuse = Color3.FromHexString('#9fb8ff'); stage.sky.diffuse = Color3.FromHexString('#7f8fd0'); scene.clearColor = Color4.FromHexString('#232a40ff'); }
if (Q.get('front')) stage.sun.direction = new Vector3(-0.45, -0.7, 0.6).normalize();
const tex = painted(scene, 'tiles', 512, (c, s) => { c.fillStyle = '#b39a7c'; c.fillRect(0, 0, s, s); for (let i = 0; i < 400; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '90,60,50' : '255,230,190'},.08)`; c.fillRect(Math.random() * s, Math.random() * s, 60, 24); } c.strokeStyle = '#7d6856'; c.lineWidth = 4; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) c.strokeRect(i * 128 + (j & 1) * 64, j * 128, 128, 128); }, 14);
const g = MeshBuilder.CreateGround('g', { width: 90, height: 90 }, scene); g.material = toon(scene, 'g', Q.get('dark') ? '#50506a' : '#ffffff', { map: tex, rim: 0 }); g.receiveShadows = true;
const boss = ['ignis', 'leviathan', 'sentinel', 'colossus'].includes(who);
const ent = (x: number, z: number, yaw: number, ph = phase): Entity => ({ id: 1, kind: 'boss', archetype: who, name: who, x, z, yaw, speed: 0, strafe: 0, hp: 1, maxHp: 1, alive: true, radius: 1, phase: ph, dual: false, action: { name: 'idle', t: 0, dur: 1, seq: 0 } });
let clock = 0;
const DT = 1 / 60;
interface Rec { v: ActorView; e: Entity }
const run = (r: Rec, name: ActionName, dur: number, until: number, variant?: string) => { const a = r.e.action; a.name = name; a.dur = dur; a.variant = variant; a.t = 0; a.seq++; for (let t = 0; t <= until + 1e-6; t += DT) { a.t = Math.min(t, dur); clock += DT; r.v.sync(r.e, DT, clock); } a.t = Math.min(until, dur); r.v.sync(r.e, 0.0001, clock); };
const make = (x: number, z: number, yaw = 0, ph = phase): Rec => { const r = { v: createMonster(stage, who), e: ent(x, z, yaw, ph) }; run(r, 'idle', 1, 1); return r; };
const DUR: Record<string, [number, number]> = { cleave: [1.15, 0.4], slam: [1.3, 0.5], charge: [1.2, 0.6], flurry: [0.95, 1.2], spin: [1, 1.05], tail: [1.1, 0.7], spit: [1.05, 0.9], lunge: [1.15, 0.55], wave: [1.1, 1.4], greatcut: [1.1, 0.75], pierce: [1, 0.5], nova: [1.15, 1.1], riposte: [0.92, 0.35], cage: [1.2, 1.2], crush: [1.25, 0.6], spires: [1.15, 0.9], hail: [1.1, 1.3], quake: [1.25, 1.2], ram: [1.2, 0.65], swipe: [0.95, 0.35], swipeB: [1.08, 0.35] };
const ATT: Record<string, string> = { ignis: phase > 1 ? 'flurry,spin,charge' : 'cleave,slam,charge', leviathan: 'tail,spit,lunge,wave', sentinel: 'greatcut,pierce,nova,riposte,cage', colossus: 'crush,spires,hail,quake,ram', shardling: 'swipe,swipeB', bogcrawler: 'swipe,swipeB', gravewisp: 'swipe,swipeB' };
const S = boss ? 1 : 0.36, FY = +(Q.get('yaw') ?? 0);
const trails = (r: Rec) => { for (const b of r.v.blades()) { const l = CreateLineSystem('l', { lines: [[b.base.clone(), b.tip.clone()]] }, scene); l.color = Color3.FromHexString('#00ff66'); } };
let live: Rec[] = [];
if (mode === 'turn') {
  const w = +(Q.get('gap') ?? (who === 'leviathan' ? 8 : 4.6)) * S; [Math.PI, Math.PI - 0.7, Math.PI / 2, 0].forEach((y, i) => live.push(make((i - 1.5) * w, 0, y)));
  cam.setTarget(new Vector3(0, 1.95 * S, 0)); cam.radius = +(Q.get('r') ?? 14.5) * S; cam.beta = 1.42; cam.fov = 0.6;
} else if (mode === 'one') {
  const r = make(0, 0, Math.PI + FY), n = Q.get('name') as ActionName | null; if (n) run(r, n, +(Q.get('dur') ?? 1), +(Q.get('t') ?? 0), Q.get('variant') ?? undefined);
  live.push(r); cam.setTarget(new Vector3(+(Q.get('x') ?? 0), +(Q.get('y') ?? 2.1) * (Q.get('y') ? 1 : S), 0)); cam.radius = +(Q.get('r') ?? 9) * (Q.get('r') ? 1 : S); cam.beta = +(Q.get('b') ?? 1.42); cam.fov = 0.6;
} else if (mode === 'sheet') {
  const list = (Q.get('attacks') ?? ATT[who]).split(','), w = +(Q.get('gap') ?? 7) * S, y = Math.PI + (Q.has('yaw') ? FY : 0.45);
  list.forEach((a, i) => [0, 1, 2].forEach((k) => {
    const r = make((k - 1) * w, i * w * 1.35, y), [W, A] = DUR[a], v = a.replace('B', '');
    if (k < 2) run(r, 'windup', W, k ? W : W * 0.5, v); else { run(r, 'windup', W, W, v); run(r, 'attack', A, A * +(Q.get('hit') ?? 0.3), v); }
    live.push(r); if (Q.get('trails')) trails(r);
  }));
  const n = list.length; cam.fov = 0.32; cam.setTarget(new Vector3(0, 1.4 * S, (n - 1) * w * 0.6)); cam.radius = +(Q.get('r') ?? 36 + n * 4) * S; cam.beta = +(Q.get('b') ?? 0.98);
} else if (mode === 'poses') { // name:dur:t:variant,...
  const list = Q.get('list')!.split(','), w = +(Q.get('gap') ?? 5) * S;
  list.forEach((q, i) => { const [n, d, t, v] = q.split(':'), r = make((i - (list.length - 1) / 2) * w, 0, Math.PI + (Q.has('yaw') ? FY : 0.45)); run(r, n as ActionName, +d, +t, v); live.push(r); });
  cam.fov = 0.4; cam.setTarget(new Vector3(0, 1.8 * S, 0)); cam.radius = +(Q.get('r') ?? 24) * S; cam.beta = 1.35;
} else { // gameplay view: 1.75 m figure 6 m away, camera 5 m behind
  const r = make(0, 6, Math.PI + FY); live.push(r); const n = Q.get('name') as ActionName | null; if (n) run(r, n, +(Q.get('dur') ?? 1), +(Q.get('t') ?? 0), Q.get('variant') ?? undefined);
  const p = MeshBuilder.CreateCapsule('p', { height: 1.75, radius: 0.28 }, scene); p.position.y = 0.875; p.material = toon(scene, 'p', '#35508a'); stage.shadows.addShadowCaster(p);
  cam.fov = 0.9; cam.setTarget(new Vector3(0, 1.6, 2)); cam.setPosition(new Vector3(0.9, 2.5, -5));
}
void StandardMaterial;
if (!Q.get('raw')) { const post = new Post(stage, cam); scene.onBeforeRenderObservable.add(() => post.update(who === 'sentinel' || who === 'gravewisp' ? 75 : who === 'leviathan' || who === 'bogcrawler' ? 22 : 1, 0.016)); }
if (Q.get('play')) { // live loop through actions for timing and fps
  const list = (Q.get('attacks') ?? ATT[who]).split(','); let i = 0, st = 0; const r = live[0], ar = Q.get('walk') ? 3 : 0; let last = performance.now();
  scene.onBeforeRenderObservable.add(() => {
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now; clock += dt; const a = r.e.action; a.t += dt;
    if (ar) { const w = 2.8 / ar, p = clock * w; r.e.x = Math.cos(p) * ar; r.e.z = Math.sin(p) * ar; r.e.yaw = -p; r.e.speed = 2.8; a.name = 'move'; }
    else if (a.t >= a.dur) { a.t = 0; a.seq++; const k = list[i % list.length], [W, A] = DUR[k]; a.variant = k.replace('B', ''); if (st === 0) { a.name = 'windup'; a.dur = W; } else if (st === 1) { a.name = 'attack'; a.dur = A; } else { a.name = 'recover'; a.dur = 0.9; i++; } st = (st + 1) % 3; }
    live.forEach((q) => q.v.sync(q === r ? r.e : q.e, dt, clock));
  });
}
// deterministic stepping for motion strips: __walk(speed, seconds)
// what one creature really costs per frame: index counts summed over every pass, against an empty ground
const passes = () => { const E = stage.engine as any, o = E.drawElementsType; const t: Record<string, number> = {}; let calls = 0; const by = () => (E._currentRenderTarget ? `rt${E._currentRenderTarget.width}` : 'screen'); E.drawElementsType = function (f: number, st: number, n: number, k?: number) { const b = by(); t[b] = (t[b] ?? 0) + n / 3 * Math.max(1, k || 1); calls++; return o.call(this, f, st, n, k); }; scene.render(); E.drawElementsType = o; return { t, calls, sum: Object.values(t).reduce((a, b) => a + b, 0), active: scene.getActiveIndices() / 3 }; };
Object.assign(window, { live, stage, passes, __walk: (sp: number, sec: number, turn = 0) => { const r = live[0]; r.e.action.name = 'move'; for (let t = 0; t < sec; t += DT) { r.e.x += Math.sin(r.e.yaw) * sp * DT; r.e.z += Math.cos(r.e.yaw) * sp * DT; r.e.yaw += turn * DT; r.e.speed = sp; clock += DT; r.v.sync(r.e, DT, clock); } cam.target.set(r.e.x, cam.target.y, r.e.z); return [r.e.x, r.e.z]; }, info: () => live[0].v.meshes.map((m) => [m.name, m.getTotalIndices() / 3]) });
ready();
