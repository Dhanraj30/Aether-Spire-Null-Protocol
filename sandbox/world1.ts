import { FreeCamera, SceneInstrumentation, Vector3 } from '@babylonjs/core';
import { createStage } from '../src/render/stage';
import { buildFloor1 } from '../src/world/floor1';
import { FLOORS } from '../src/core/data';
// ?x=&y=&z= camera, &yaw=&pitch= degrees, &sealed=1 &cleared=1
const q = new URLSearchParams(location.search), n = (k: string, d: number) => +(q.get(k) ?? d);
document.body.style.cssText = 'margin:0;overflow:hidden;background:#000'; const cv = document.createElement('canvas'); cv.style.cssText = 'width:100vw;height:100vh;display:block'; document.body.append(cv);
const stage = createStage(cv), { scene, engine } = stage, cam = new FreeCamera('c', new Vector3(n('x', 0), n('y', 2.8), n('z', -96)), scene); cam.minZ = 0.1; cam.maxZ = 2000; cam.fov = n('fov', 0.9); cam.rotation.set(n('pitch', 3) * Math.PI / 180, n('yaw', 0) * Math.PI / 180, 0);
const si = new SceneInstrumentation(scene), t0 = performance.now();
const w = await buildFloor1(stage), ms = Math.round(performance.now() - t0); if (q.get('sealed')) w.setSealed(true); if (q.get('cleared')) w.setCleared(true);
stage.sun.position.set(cam.position.x + 40, 50, cam.position.z + 46);
const bad = FLOORS[1].npcs.flatMap((p) => w.colliders.filter((c) => Math.hypot(c.x - p.x, c.z - p.z) < c.r + 0.4).map((c) => `${p.name} ${c.x.toFixed(1)},${c.z.toFixed(1)}`)), lane = w.colliders.filter((c) => (c.z < -18 && Math.abs(c.x) - c.r < 3) || (Math.hypot(c.x, c.z) - c.r < 17.6 && c.z > -17)).map((c) => `${c.x.toFixed(1)},${c.z.toFixed(1)},${c.r.toFixed(1)}`);
Object.assign(window, { stage, w, cam, __draws: () => si.drawCallsCounter.current, info: () => ({ ms, tris: Math.round(scene.getActiveIndices() / 3), colliders: w.colliders.length, bad, lane }) });
let t = 0; engine.runRenderLoop(() => { const dt = engine.getDeltaTime() / 1000; t += dt; w.update(dt, t); scene.render(); }); scene.executeWhenReady(() => ((window as any).__ready = true));
