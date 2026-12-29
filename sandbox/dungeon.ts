// ?floor=1|22|75&view=<name>&at=x,z,yaw&cam=x,y,z,tx,ty,tz&empty&nopost&col&q=low|high|ultra
import { FreeCamera, Mesh, MeshBuilder, SceneInstrumentation, Vector3 } from '@babylonjs/core';
import { createStage, setShadowQuality } from '../src/render/stage';
import { ink, toon, toonLook } from '../src/render/toon';
import { DUNGEON, FLOORS } from '../src/core/data';
import { clampToArea } from '../src/combat/geometry';
import { Post } from '../src/fx/post';
import { buildDungeon } from '../src/world/dungeon';
import { createActor, loadModels } from '../src/actors/model';
import type { Archetype, Entity, FloorId } from '../src/core/types';
const q = new URLSearchParams(location.search), floor = +(q.get('floor') ?? 1) as FloorId;
document.body.style.cssText = 'margin:0;overflow:hidden;background:#000';
const cv = document.createElement('canvas'); cv.style.cssText = 'width:100vw;height:100vh;display:block'; document.body.append(cv);
const stage = createStage(cv), { scene, engine } = stage, W = Math.PI / 2;
const VIEWS: Record<string, [number, number, number]> = { hall: [200, -104, 0], exit: [200, -99, Math.PI], way: [200, -89, 0], gallery: [200, -76.5, 0], gallery2: [193, -72, 0.7], galleryN: [200, -56, Math.PI], door: [206, -67.5, W], door2: [196, -72, 1.15], side: [217, -66, W], secret: [229.5, -66, W], secretB: [236, -67, -W], vault: [200, -39, 0], vault2: [192, -33, 0.75], vaultS: [200, -22, Math.PI], sigil: [200, -24.5, 0] };
const cam = new FreeCamera('game', Vector3.Zero(), scene); cam.minZ = 0.15; cam.maxZ = 2500; cam.fov = 0.95; cam.inputs.clear();
// The game's own framing: 5 m back, 2.35 m up, held inside the walkable plan.
const place = ([px, pz, yaw]: [number, number, number]) => { const sx = Math.sin(yaw), sz = Math.cos(yaw), p = { x: px, z: pz }; for (let d = 0; d < 5; d += 0.1) { const n = { x: px - sx * d + sz * 0.45, z: pz - sz * d - sx * 0.45 }, c = { ...n }; clampToArea(c, 'all', 0.3); if (Math.hypot(c.x - n.x, c.z - n.z) > 0.01) break; Object.assign(p, n); } cam.position.set(p.x, 2.35, p.z); cam.setTarget(new Vector3(px + sx * 3 + sz * 0.45, 1.35, pz + sz * 3 - sx * 0.45)); };
const at = q.get('at')?.split(',').map(Number) as [number, number, number] | undefined, view = at ?? VIEWS[q.get('view') ?? 'gallery']; place(view);
if (q.get('cam')) { const c = q.get('cam')!.split(',').map(Number); cam.position.set(c[0], c[1], c[2]); cam.setTarget(new Vector3(c[3], c[4], c[5])); }
const dummy = (x: number, z: number, h: number, c: string) => { const m = ink(MeshBuilder.CreateCapsule('d', { radius: h * 0.17, height: h }, scene)) as Mesh; m.position.set(x, h / 2, z); m.material = toon(scene, 'd', c, { rough: 0.6 }); stage.shadows.addShadowCaster(m); m.receiveShadows = true; return m; };
const live: { a: ReturnType<typeof createActor>; e: Entity }[] = [];
if (q.has('actors')) { await loadModels(stage).catch(() => {}); const add = (kind: Entity['kind'], archetype: Archetype, x: number, z: number, yaw: number, size = 1) => { const e: Entity = { id: live.length + 1, kind, archetype, name: '', x, z, yaw, speed: 0, strafe: 0, hp: 9, maxHp: 9, alive: true, radius: 0.5, phase: 1, dual: false, size, action: { name: 'idle', t: 0, dur: 1, seq: 0 } }; live.push({ a: createActor(stage, archetype, e.id), e }); }; add('player', 'hero', view[0], view[1], view[2]); add('partner', 'vanguard', view[0] + 1.6, view[1] + 0.3, view[2]); for (const m of DUNGEON.mobs) add('mob', FLOORS[floor].mob, m.x, m.z, Math.PI); add('mob', FLOORS[floor].mob, DUNGEON.elder.x, DUNGEON.elder.z, Math.PI, 1.7); }
else if (!q.has('empty')) { dummy(view[0], view[1], 1.75, '#30344e'); DUNGEON.mobs.forEach((n) => dummy(n.x, n.z, 1.2, '#8a7a5a')); dummy(DUNGEON.elder.x, DUNGEON.elder.z, 1.8, '#8a5a5a'); FLOORS[floor].finds.filter((f) => f.x > 150).forEach((f) => { const m = MeshBuilder.CreateBox('f', { width: 0.9, height: 0.6, depth: 0.6 }, scene); m.position.set(f.x, 0.3, f.z); m.rotation.y = f.yaw ?? 0; m.material = toon(scene, 'f', '#c9a050'); }); }
const post = q.has('nopost') ? null : new Post(stage, cam), si = new SceneInstrumentation(scene);
if (q.has('q')) { post?.setQuality(q.get('q') as 'ultra'); setShadowQuality(stage, q.get('q') as 'ultra'); }
const snap = () => JSON.stringify([stage.sun.direction, stage.sun.diffuse, stage.sun.intensity, stage.sky.diffuse, stage.sky.groundColor, stage.sky.intensity, scene.fogMode, scene.fogColor, scene.fogDensity, scene.clearColor, toonLook].map((v) => (v as any)?.asArray?.() ?? v));
const before = snap(), n0 = scene.meshes.length, t0 = performance.now(), D = await buildDungeon(stage, floor), built = Math.round(performance.now() - t0);
if (scene.meshes.slice(n0).some((m) => m.isEnabled())) console.warn('visible before setInside');
D.setInside(true); D.update(0, 0); D.setInside(false); if (snap() !== before) console.warn('mood not restored'); if (scene.meshes.slice(n0).some((m) => m.isEnabled())) console.warn('still visible');
D.setInside(true); const tris = scene.meshes.slice(n0).reduce((a, m) => a + m.getTotalIndices() / 3 * Math.max(1, (m as Mesh).thinInstanceCount ?? 1), 0);
if (q.has('col')) D.colliders.forEach((c) => { const m = MeshBuilder.CreateCylinder('c', { diameter: c.r * 2, height: 1 }, scene); m.position.set(c.x, 0.5, c.z); m.material = toon(scene, 'c', '#ff3b52'); });
for (const n of [...DUNGEON.mobs, DUNGEON.elder, DUNGEON.start, DUNGEON.exit, ...FLOORS[floor].finds.filter((f) => f.x > 150)]) for (const c of D.colliders) if (Math.hypot(n.x - c.x, n.z - c.z) < c.r + 0.7) console.warn('collider overlaps spot', JSON.stringify(n).slice(0, 80), JSON.stringify(c));
if (q.has('warn')) { const { Ground } = await import('../src/fx/ground'), g = new Ground(scene); let n = 0; scene.setRenderingAutoClearDepthStencil(1, false); const put = (id: number, shape: string, x: number, z: number, o: object) => ({ id, shape, x, z, yaw: 0, radius: 3, inner: 0, angle: 1.2, width: 2, length: 9, t: 0.5, dur: 1, ...o }) as any; const set = [put(1, 'circle', 205.5, -72.5, {}), put(2, 'line', 192, -71, { width: 2.4, yaw: 0.3 }), put(3, 'cone', 197, -76, { radius: 5, yaw: -0.6 }), put(4, 'circle', 191, -32, {}), put(5, 'line', 211, -36, { width: 2.4, yaw: -0.4 }), put(6, 'circle', 200, -21, { radius: 2.4 })]; scene.onBeforeRenderObservable.add(() => { n++; g.begin(); g.end(set, 0.016); }); }
if (q.has('calm')) D.calm();
let last = performance.now(), Tm = 0, cpu = 0;
engine.runRenderLoop(() => { const n = performance.now(), dt = Math.min(0.05, (n - last) / 1000); last = n; Tm += dt; stage.sun.position.set(view[0] + 40, 50, view[1] + 40); live.forEach(({ a, e }) => a.sync(e, dt, Tm)); D.update(dt, Tm); post?.update(floor, dt); scene.render(); cpu += (performance.now() - n - cpu) * 0.05; });
Object.assign(window, { stage, scene, D, cam, VIEWS, go: (v: string) => { const w = VIEWS[v]; place(w); if (live[0]) { Object.assign(live[0].e, { x: w[0], z: w[1], yaw: w[2] }); Object.assign(live[1].e, { x: w[0] + 1.5 * Math.cos(w[2]), z: w[1] - 1.5 * Math.sin(w[2]), yaw: w[2] }); } }, __draws: () => `${si.drawCallsCounter.current} dungeon tris ${Math.round(tris)} cpu ${cpu.toFixed(1)}ms build ${built}ms` });
scene.executeWhenReady(() => setTimeout(() => ((window as any).__ready = true), 400));
