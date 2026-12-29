// ?floor=22|75&view=<name>&sealed&cleared&nopost&empty&col&cam=x,y,z,tx,ty,tz
import { FreeCamera, Mesh, MeshBuilder, SceneInstrumentation, Vector3 } from '@babylonjs/core';
import { createStage } from '../src/render/stage';
import { ink, toon } from '../src/render/toon';
import { FLOORS } from '../src/core/data';
import { Post } from '../src/fx/post';
import { Ground } from '../src/fx/ground';
import type { FloorId, Telegraph } from '../src/core/types';
const q = new URLSearchParams(location.search), floor = +(q.get('floor') ?? 22) as FloorId, view = q.get('view') ?? 'spawn';
document.body.style.cssText = 'margin:0;overflow:hidden;background:#000';
const cv = document.createElement('canvas'); cv.style.cssText = 'width:100vw;height:100vh;display:block'; document.body.append(cv);
const stage = createStage(cv), { scene, engine } = stage;
// player x, z, yaw. The camera sits behind at the game's own distance and height.
const VIEWS: Record<string, [number, number, number]> = { spawn: [0, -90, 0], town: [1, -84, -0.55], townR: [-4, -72, 2.0], portal: [4, -74, 0.5], back: [0, -62, Math.PI], gate: [0, -60, 0], field: [0, -52, 0.12], field2: [-3, -36, 0.25], fieldL: [4, -44, -0.9], fieldB: [0, -28, Math.PI], bridge: [0, -25, 0], arena: [0, -11, 0], arenaE: [-11, 2, Math.PI / 2], arenaW: [11, 0, -Math.PI / 2], arenaS: [0, 11, Math.PI] };
const cam = new FreeCamera('game', Vector3.Zero(), scene); cam.minZ = 0.15; cam.maxZ = 2500; cam.fov = 0.95; cam.inputs.clear();
const [px, pz, yaw] = VIEWS[view] ?? VIEWS.spawn, sx = Math.sin(yaw), sz = Math.cos(yaw), big = view.startsWith('arena');
cam.position.set(px - sx * (big ? 6.4 : 5) + sz * 0.5, big ? 2.7 : 2.35, pz - sz * (big ? 6.4 : 5) - sx * 0.5); cam.setTarget(new Vector3(px + sx * 3, big ? 1.75 : 1.35, pz + sz * 3));
if (q.get('cam')) { const c = q.get('cam')!.split(',').map(Number); cam.position.set(c[0], c[1], c[2]); cam.setTarget(new Vector3(c[3], c[4], c[5])); }
const dummy = (x: number, z: number, h: number, c: string) => { const m = ink(MeshBuilder.CreateCapsule('d', { radius: h * 0.17, height: h }, scene)) as Mesh; m.position.set(x, h / 2, z); m.material = toon(scene, 'd', c, { rough: 0.6 }); stage.shadows.addShadowCaster(m); return m; };
if (!q.has('empty')) { dummy(px, pz, 1.75, '#30344e'); if (big) dummy(0, 4, 3.4, '#5a5f78'); FLOORS[floor].npcs.forEach((n) => dummy(n.x, n.z, 1.75, '#b08a5a')); FLOORS[floor].mobs.forEach((n) => dummy(n.x, n.z, 1.2, '#6a7a5a')); }
const post = q.has('nopost') ? null : new Post(stage, cam), ground = new Ground(scene), si = new SceneInstrumentation(scene);
const tel = [{ id: 1, shape: 'circle', x: 1, z: -4, yaw: 0, radius: 4, inner: 0, angle: 0, width: 0, length: 0, t: 0.8, dur: 1.4 }, { id: 2, shape: 'cone', x: -4, z: 5, yaw: 3.4, radius: 7, inner: 0, angle: 1.2, width: 0, length: 0, t: 0.6, dur: 1.4 }] as Telegraph[];
const t0 = performance.now(), W = await (floor === 22 ? (await import('../src/world/floor22')).buildFloor22 : (await import('../src/world/floor75')).buildFloor75)(stage);
const built = Math.round(performance.now() - t0);
if (q.has('sealed')) W.setSealed(true); if (q.has('cleared')) W.setCleared(true);
if (q.has('col')) W.colliders.forEach((c) => { const m = MeshBuilder.CreateCylinder('c', { diameter: c.r * 2, height: 1 }, scene); m.position.set(c.x, 0.5, c.z); m.material = toon(scene, 'c', '#ff3b52'); });
for (const n of [...FLOORS[floor].npcs, ...FLOORS[floor].mobs, { x: 0, z: -90 }]) for (const c of W.colliders) if (Math.hypot(n.x - c.x, n.z - c.z) < c.r + 0.6) console.warn('collider overlaps spawn', JSON.stringify(n), JSON.stringify(c));
for (const c of W.colliders) if (Math.hypot(c.x, c.z) < 18 + c.r) console.warn('collider in arena', JSON.stringify(c));
let last = performance.now(), T = 0, tris = 0, cpu = 0;
engine.runRenderLoop(() => { const n = performance.now(), dt = Math.min(0.05, (n - last) / 1000); last = n; T += dt; W.update(dt, T); if (big && !q.has('empty')) { ground.begin(); ground.end(tel, 0); } post?.update(floor, dt); scene.render(); tris = scene.getActiveIndices() / 3; cpu += (performance.now() - n - cpu) * 0.05; });
Object.assign(window, { stage, scene, W, cam, __draws: () => `${si.drawCallsCounter.current} tris ${Math.round(tris)} cpu ${cpu.toFixed(1)}ms build ${built}ms` });
scene.executeWhenReady(() => setTimeout(() => ((window as any).__ready = true), q.has('sealed') || q.has('cleared') ? 3200 : 300));
