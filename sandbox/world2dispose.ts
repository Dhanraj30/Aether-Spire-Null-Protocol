// Builds and disposes both floors three times and reports what is left behind.
import { FreeCamera, Vector3 } from '@babylonjs/core';
import { createStage } from '../src/render/stage';
import { toonLook } from '../src/render/toon';
import { buildFloor22 } from '../src/world/floor22';
import { buildFloor75 } from '../src/world/floor75';
const cv = document.createElement('canvas'); cv.style.cssText = 'width:100vw;height:100vh'; document.body.append(cv);
const stage = createStage(cv), { scene, sun, sky } = stage; const cam = new FreeCamera('c', new Vector3(0, 2.5, -20), scene); cam.setTarget(new Vector3(0, 1, 0));
const counts = () => ({ meshes: scene.meshes.length, mats: scene.materials.length, tex: scene.textures.length, geo: scene.geometries.length, lights: scene.lights.length, rtt: scene.customRenderTargets.length, nodes: scene.transformNodes.length, casters: stage.shadows.getShadowMap()?.renderList?.length ?? -1, before: scene.onBeforeRenderObservable.observers.length, after: scene.onAfterRenderObservable.observers.length });
const state = () => JSON.stringify({ look: toonLook, sun: [sun.direction.asArray(), sun.diffuse.asArray(), sun.specular.asArray(), sun.intensity], sky: [sky.direction.asArray(), sky.diffuse.asArray(), sky.groundColor.asArray(), sky.intensity], fog: [scene.fogMode, scene.fogColor.asArray(), scene.fogDensity, scene.fogStart, scene.fogEnd], clear: scene.clearColor.asArray(), amb: scene.ambientColor.asArray(), env: scene.environmentIntensity });
const frames = async (W: any) => { for (let i = 0; i < 20; i++) { await new Promise((d) => requestAnimationFrame(d)); W?.update(0.016, i * 0.016); scene.render(); } };
await frames(null); const s0 = state(), log: any[] = [{ at: 'start', ...counts() }];
for (let c = 0; c < 3; c++) for (const [n, f] of [['22', buildFloor22], ['75', buildFloor75]] as const) { const W = await f(stage); W.setSealed(true); await frames(W); W.setCleared(true); await frames(W); W.dispose(); await frames(null); log.push({ at: `${n}#${c}`, ...counts(), restored: state() === s0 || state() }); }
Object.assign(window, { __log: { s0, log }, __draws: () => 'dispose', __ready: true });
