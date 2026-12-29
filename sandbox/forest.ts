// The old-growth forest path with the real stage, post effects and Kael.
// ?view=path|under|kit|walk &q=low|high|ultra &cam=x,y,z,tx,ty,tz &kael=x,z,yaw &nopost &col &s=metres along the path
import { Color3, Color4, FreeCamera, MeshBuilder, SceneInstrumentation, Vector3 } from '@babylonjs/core';
import { createActor, loadModels } from '../src/actors/model';
import { setGround } from '../src/core/height';
import type { Entity } from '../src/core/types';
import { Post } from '../src/fx/post';
import { gfx, type Quality } from '../src/render/gfx';
import { createStage, setShadowQuality } from '../src/render/stage';
import { noiseTexture, toon, toonLook } from '../src/render/toon';
import { createSky } from '../src/world/sky';
import { Kit } from '../src/world/forest-kit';
import { forestMat, ForestTex } from '../src/world/forest-mat';
import { buildForestPath } from '../src/world/forest-path';
import { noise, smooth } from '../src/world/floor22geo';
const q = new URLSearchParams(location.search), view = q.get('view') ?? 'path', Q = (q.get('q') ?? 'high') as Quality; gfx.setQuality(Q);
document.body.style.cssText = 'margin:0;overflow:hidden;background:#000';
const cv = document.createElement('canvas'); cv.style.cssText = 'width:100vw;height:100vh;display:block'; document.body.append(cv);
const stage = createStage(cv), { scene, engine } = stage; setShadowQuality(stage, Q); if (Q !== 'low') engine.setHardwareScalingLevel(1 / Math.min(Q === 'ultra' ? 1.5 : 1.25, devicePixelRatio));
const cam = new FreeCamera('game', Vector3.Zero(), scene); cam.minZ = 0.15; cam.maxZ = 2500; cam.fov = 0.95; cam.inputs.clear();
const PATH: [number, number][] = [[0, -8], [1.5, 4], [-1.5, 15], [2.5, 27], [5, 39], [0, 52], [-4, 66]];
const off = (x: number, z: number) => { let m = 1e9; for (let k = 1; k < PATH.length; k++) { const [a, b] = PATH[k - 1], [c, d] = PATH[k], u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v))); m = Math.min(m, Math.hypot(x - a - u * t, z - b - v * t)); } return m; };
const ground = (x: number, z: number) => { const a = off(x, z); return smooth(1.2, 7, a) * 0.9 + smooth(5, 16, a) * 1.6 * noise(x * 0.08 + 3, z * 0.08) + (noise(x * 0.12, z * 0.12) - 0.5) * 0.7 + z * 0.012; };
const base = () => { stage.sun.diffuse = Color3.FromHexString('#ffedc4'); stage.sun.intensity = 0.92; scene.fogMode = 2; scene.fogColor = Color3.FromHexString('#c4dde0'); scene.fogDensity = 0.0042; toonLook.shadow.set(0.47, 0.57, 0.68); toonLook.ground.set(0.42, 0.47, 0.40); toonLook.sky.set(0.72, 0.86, 0.98); toonLook.horizon.set(1, 0.95, 0.80); toonLook.mist.set(0.90, 0.96, 0.92); toonLook.mistFalloff = 0.2; toonLook.mistDensity = 0.008; };
base(); scene.clearColor = new Color4(0.6, 0.7, 0.6, 1); const si = new SceneInstrumentation(scene), sky = createSky(stage, 'lake');
let last = performance.now(), T = 0, tris = 0; const step: ((dt: number) => void)[] = [];
if (view === 'kit') {
  const tex = new ForestTex(scene), kit = new Kit(scene), nz = noiseTexture(scene), sh = { time: 0, cam: { x: 0, y: 0, z: 0 }, grow: 1 }; const pump = setInterval(() => scene.getEngine().onEndFrameObservable.notifyObservers(engine), 5); await Promise.all([tex.load(), kit.load('/models/forest.glb', async () => {})]); clearInterval(pump);
  const S = forestMat(scene, 'forestSolid', 'solid', tex, nz, sh), L = forestMat(scene, 'forestCrown', 'leaf', tex, nz, sh), D = forestMat(scene, 'forestLitter', 'leaf', tex, nz, sh, { thin: 0 }), g = MeshBuilder.CreateGround('g', { width: 120, height: 120 }, scene); g.material = toon(scene, 'g', '#7d7a70', { rim: 0 }); g.receiveShadows = true;
  const lod = +(q.get('lod') ?? 0), at: [string, number, number, number?, number?][] = [['tree0', -9, 9], ['crown0', -9, 9], ['tree1', 0, 11], ['crown1', 0, 11], ['tree2', 9, 9], ['crown2', 9, 9], ['young0', -4.6, 5], ['youngcrown0', -4.6, 5], ['young1', 4.8, 5], ['youngcrown1', 4.8, 5], ['log', 0, 4.4, 0.5], ['logivy', 0, 4.4, 0.5], ['rock0', -7.2, 1.4, 0, 0.6], ['rock1', -4.4, 1.2, 0, 0.6], ['rock2', -2.0, 1.2, 0, 0.55], ['tanrock', 1.0, 1.2, 0, 0.7], ['roots', 4.6, 1.2], ['shrub', -5.2, -1.6], ['fern', -3.6, -1.6], ['broadleaf', -2.0, -1.6], ['cover', -0.2, -1.6], ['grass', 1.4, -1.6], ['litter', 2.9, -1.6], ['twigs', 4.5, -1.6]];
  for (const [n, x, z, y = 0, moss = 0.35] of at) { const b = kit.plant(n, [{ x, y, z, s: 1, c: n === 'tanrock' ? [1.15, 1.1, 1.0] : undefined, ry: +(q.get('ry') ?? 0.3), moss: /young|roots|twig/.test(n) ? -0.2 : n === 'tanrock' ? -0.1 : moss }], /^(tree|young\d|rock|tan|log$|roots|twigs)/.test(n) ? S : n === 'litter' ? D : L, true); b.mesh.subMeshes = [b.subs[Math.min(lod, b.subs.length - 1)]]; b.mesh.setEnabled(true); stage.shadows.addShadowCaster(b.mesh); }
  const c = q.get('cam')?.split(',').map(Number) ?? [0, 3.4, -9.5, 0, 2.6, 4]; cam.position.set(c[0], c[1], c[2]); cam.setTarget(new Vector3(c[3], c[4], c[5])); step.push((dt) => { sh.time += dt; });
  Object.assign(window, { ok: () => true });
} else {
  const F = buildForestPath({ stage, path: PATH, height: ground, depth: 20, logs: [{ s: 31, over: true }, { s: 17, over: false }], seed: +(q.get('seed') ?? 4711), avoid: [] });
  setGround(ground);
  const far = MeshBuilder.CreateGround('far', { width: 260, height: 260, subdivisions: 130, updatable: true }, scene); { const p = far.getVerticesData('position')!; for (let k = 0; k < p.length; k += 3) p[k + 1] = ground(p[k], p[k + 2]) - (off(p[k], p[k + 2]) < 18 ? 0.3 : 0.02); far.updateVerticesData('position', p); far.createNormals(true); } far.material = toon(scene, 'grass', '#6f7d42', { rim: 0 }); far.receiveShadows = true;
  await loadModels(stage); const K = (q.get('kael') ?? (view === 'under' ? '0.4,18.6,0.2' : '0.6,1.5,-0.1')).split(',').map(Number);
  const kael = createActor(stage, 'hero', 1), e: Entity = { id: 1, kind: 'player', archetype: 'hero', name: '', x: K[0], z: K[1], yaw: K[2], speed: 0, strafe: 0, hp: 1, maxHp: 1, alive: true, radius: 0.4, phase: 1, dual: false, action: { name: 'idle', t: 0, dur: 1, seq: 1 } } as Entity;
  const V: Record<string, number[]> = { path: [0.3, 2.6, -5.2, -0.2, 1.5, 6], under: [-1, 1.5, 13, 0.6, 1.7, 23] }, c = q.get('cam')?.split(',').map(Number) ?? V[view] ?? V.path; const y0 = ground(c[0], c[2]); cam.position.set(c[0], y0 + c[1], c[2]); cam.setTarget(new Vector3(c[3], y0 + c[4], c[5]));
  if (q.has('col')) F.colliders.forEach((k) => { const m = MeshBuilder.CreateCylinder('c', { diameter: k.r * 2, height: 0.6 }, scene); m.position.set(k.x, ground(k.x, k.z) + 0.3, k.z); m.material = toon(scene, 'c', '#ff3b52'); });
  let run = 0; step.push((dt) => {
    e.action.t += dt; if (view === 'walk') { run += dt * 5.6; const s = run % 62, a = s / 62 * (PATH.length - 1), i = Math.min(PATH.length - 2, Math.floor(a)), t = a - i, x = PATH[i][0] * (1 - t) + PATH[i + 1][0] * t, z = PATH[i][1] * (1 - t) + PATH[i + 1][1] * t; e.yaw = Math.atan2(PATH[i + 1][0] - PATH[i][0], PATH[i + 1][1] - PATH[i][1]); e.x = x; e.z = z; e.speed = 5.6; e.action.name = 'move'; const b = ground(x, z); cam.position.set(x - Math.sin(e.yaw) * 5, b + 2.4, z - Math.cos(e.yaw) * 5); cam.setTarget(new Vector3(x + Math.sin(e.yaw) * 3, b + 1.4, z + Math.cos(e.yaw) * 3)); }
    kael.sync(e, dt, T); (kael as any).root?.position && ((kael as any).root.position.y = ground(e.x, e.z)); base(); F.update(dt, T, cam.position); F.light();
  }); Object.assign(window, { F, ok: () => F.ready, kael });
}
const post = q.has('nopost') ? null : new Post(stage, cam);
engine.runRenderLoop(() => { const n = performance.now(), dt = Math.min(0.05, (n - last) / 1000); last = n; T += dt; for (const f of step) f(dt); sky.update(dt, T, cam.position); post?.update(22, dt); scene.render(); tris = scene.getActiveIndices() / 3; });
Object.assign(window, { stage, scene, cam, engine, __info: () => ({ draws: si.drawCallsCounter.current, sceneTris: Math.round(tris), meshes: scene.meshes.length, ...((window as any).F?.stats() ?? {}) }) });
