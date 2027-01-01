// Preview of the wild beasts, and of size and slope for every monster.
// ?who=cragstag&list=idle:1:1,windup:0.98:0.5:swipe,...  one figure per entry (name:dur:t:variant); an attack first plays the windup it follows (w=0.98)
// &cols=4 &gap=3 &yaw=0.5 &r=9 &b=1.35 &y=1.3 &size=1.6 &hill=0.2 &bg= ; __walk(speed, seconds, turn), slide() = worst movement of a planted foot
import { Color3, Color4, MeshBuilder, Vector3, VertexBuffer } from '@babylonjs/core';
import { bench } from './kit';
import { painted, toon } from '../src/render/toon';
import { createMonster, type MonsterKind } from '../src/actors/monsters';
import { groundAt, setGround } from '../src/core/height';
import type { ActionName, Entity } from '../src/core/types';
import { Post } from '../src/fx/post';
import type { ActorView } from '../src/actors/types';
const Q = new URLSearchParams(location.search), num = (k: string, d: number) => +(Q.get(k) ?? d), who = (Q.get('who') ?? 'cragstag') as MonsterKind, size = num('size', 1), hill = num('hill', 0), DT = 1 / 60;
const FLOOR: Record<string, 1 | 22 | 41 | 75> = { rimewolf: 41, hoarbear: 41, cragstag: 1, shardling: 1, lanternmoth: 22, bogcrawler: 22, oathhusk: 75, gravewisp: 75 }, floor = FLOOR[who] ?? 1;
const { stage, cam, ready } = bench(), { scene } = stage; scene.clearColor = Color4.FromHexString((Q.get('bg') ?? { 1: '#a8cfe8', 22: '#8fb0a8', 41: '#a9bcd6', 75: '#262c4c' }[floor]) + 'ff');
if (floor === 75) { stage.sun.intensity = 0.8; stage.sun.diffuse = Color3.FromHexString('#a8bcff'); stage.sky.diffuse = Color3.FromHexString('#8090d8'); } else if (floor === 22) { stage.sun.diffuse = Color3.FromHexString('#e4f0dc'); }
stage.sun.direction = new Vector3(-0.45, -0.75, 0.55).normalize();
if (hill) setGround((x, z) => hill * z + 0.5 * hill * Math.sin(x * 0.8));
const col = { 1: ['#8fb45c', '#7aa04c'], 22: ['#5f7f5c', '#4f6e54'], 41: ['#c9d6e6', '#b9c9de'], 75: ['#4a5078', '#3c4268'] }[floor];
const tex = painted(scene, 'g', 256, (c, s) => { for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) { c.fillStyle = col[(i + k) & 1]; c.fillRect(i * s / 4, k * s / 4, s / 4, s / 4); } }, 20);
const g = MeshBuilder.CreateGround('g', { width: 80, height: 80, subdivisions: hill ? 160 : 1, updatable: true }, scene); g.material = toon(scene, 'g', '#ffffff', { map: tex, rim: 0 }); g.receiveShadows = true;
if (hill) { const p = g.getVerticesData(VertexBuffer.PositionKind)!; for (let i = 0; i < p.length; i += 3) p[i + 1] = groundAt(p[i], p[i + 2]); g.updateVerticesData(VertexBuffer.PositionKind, p); g.createNormals(true); }
interface Rec { v: ActorView; e: Entity; s: number }
let clock = 0; const live: Rec[] = [];
const run = (r: Rec, name: ActionName, dur: number, until: number, variant?: string) => {
  const a = r.e.action; a.name = name; a.dur = dur; a.variant = variant; a.t = 0; a.seq++; if (name === 'move') { r.e.speed = dur; a.dur = 1; }
  for (let t = 0; t < until - 1e-6; t += DT) {
    a.t = name === 'move' ? t % 1 : Math.min(t, dur); clock += DT; let v = name === 'move' ? dur : 0; if (who === 'cragstag' && name === 'attack' && variant === 'swipe' && r.s >= 1.02 && t < 0.33) v = 33; r.e.x += Math.sin(r.e.yaw) * v * DT; r.e.z += Math.cos(r.e.yaw) * v * DT; r.v.sync(r.e, DT, clock);
  }
};
const list = (Q.get('list') ?? 'idle:1:1').split(','), cols = num('cols', Math.min(4, list.length)), gap = num('gap', 3.4) * size, rows = Math.ceil(list.length / cols), yaw = Math.PI + num('yaw', 0.5), spin = Q.get('turn');
list.forEach((q, i) => {
  const [n, d, t, vr] = q.split(':'), x = ((i % cols) - (cols - 1) / 2) * gap, z = -(rows - 1 - Math.floor(i / cols)) * num('depth', 4.2) * -1, y = spin ? yaw + (i / list.length) * Math.PI * 2 : yaw;
  const e: Entity = { id: i, kind: 'mob', archetype: who, name: who, x, z, yaw: y, speed: 0, strafe: 0, hp: 1, maxHp: 1, alive: true, radius: 1, phase: 1, dual: false, size, action: { name: 'idle', t: 0, dur: 1, seq: 0 } };
  const r: Rec = { v: createMonster(stage, who), e, s: 0 }; live.push(r); run(r, 'idle', 1, 1);
  if (n === 'attack') { r.s = num('w', 0.98); run(r, 'windup', r.s, r.s, vr); } if (n === 'move' || (n === 'attack' && r.s >= 1.02 && who === 'cragstag')) { const far = n === 'move' ? +d * +t : 33 * Math.min(+t, 0.33); e.x -= Math.sin(y) * far; e.z -= Math.cos(y) * far; r.v.sync(e, DT, clock); if (n === 'attack') { run(r, 'idle', 1, 0.3); run(r, 'windup', r.s, r.s, vr); } }
  run(r, n as ActionName, +d, +t, vr); if (Q.get('dead')) r.e.alive = false; const b = r.v.blades()[0]; void b;
});
cam.fov = num('fov', 0.5); cam.setTarget(new Vector3(num('x', 0), num('y', 1.35) * size + (hill ? groundAt(0, 0) : 0), 0)); cam.radius = num('r', 9) * size; cam.beta = num('b', 1.36); cam.alpha = num('a', -Math.PI / 2);
if (Q.get('man')) { const p = MeshBuilder.CreateCapsule('p', { height: 1.75, radius: 0.28 }, scene); p.position.set(num('man', 1.6), 0.875, -0.6); p.material = toon(scene, 'p', '#35508a'); stage.shadows.addShadowCaster(p); }
if (!Q.get('raw')) { const post = new Post(stage, cam); scene.onBeforeRenderObservable.add(() => post.update(floor, 0.016)); }
// how far any foot joint drifts over the ground between two frames in which it stays down
const FEET: Record<string, string> = { cragstag: 'leg', oathhusk: 'an', shardling: 'foot', bogcrawler: 'foot' };
const feet = (r: Rec) => { const v = r.v as any, rig = v.rig, out: Vector3[] = []; rig.names.forEach((n: string, i: number) => { if (n !== FEET[who]) return; if (who === 'cragstag' && rig.names[i + 1] === 'leg' && rig.parent[i + 1] === i) return; out.push(v.world(rig.p[i], new Vector3())); }); return out; };
Object.assign(window, {
  live, stage, feet,
  __walk: (sp: number, sec: number, turn = 0) => {
    const r = live[0], a = r.e.action; if (a.name !== 'move') { a.name = 'move'; a.seq++; } let slid = 0, n = 0, over = 0, high = 0, prev: Vector3[] | null = null; r.e.speed = sp;
    for (let t = 0; t < sec; t += DT) {
      r.e.x += Math.sin(r.e.yaw) * sp * DT; r.e.z += Math.cos(r.e.yaw) * sp * DT; r.e.yaw += turn * DT; clock += DT; r.v.sync(r.e, DT, clock); const f = feet(r);
      const rest = who === 'oathhusk' ? 0.12 : who === 'cragstag' ? 0 : 0.05; f.forEach((p, i) => { const h = p.y - groundAt(p.x, p.z) - rest * size; high = Math.max(high, h); over = Math.min(over, h); if (prev && Math.abs(h) < 0.012 && Math.abs(prev[i].y - groundAt(prev[i].x, prev[i].z) - rest * size) < 0.012) { slid = Math.max(slid, Math.hypot(p.x - prev[i].x, p.z - prev[i].z)); n++; } }); prev = f.map((p) => p.clone());
    }
    cam.target.x = r.e.x; cam.target.z = r.e.z; cam.target.y = num('y', 1.35) * size + groundAt(r.e.x, r.e.z); return { worstSlidePerFrame: +slid.toFixed(4), plantedSamples: n, lowest: +over.toFixed(3), highest: +high.toFixed(3) };
  },
  info: () => ({ tris: live[0].v.meshes.map((m) => [m.name, m.getTotalIndices() / 3, (m.material as any)?.separateCullingPass ? 2 : 1]), sum: live[0].v.meshes.reduce((s, m) => s + m.getTotalIndices() / 3, 0), height: live[0].v.height, y: live[0].v.root.position.y }),
});
ready();
