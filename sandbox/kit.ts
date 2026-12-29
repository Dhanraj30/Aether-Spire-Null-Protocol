import { ArcRotateCamera, SceneInstrumentation, Vector3 } from '@babylonjs/core';
import { createStage } from '../src/render/stage';
/** Test bench: const { stage, cam } = bench(); build things; then ready(). */
export function bench(o: { alpha?: number; beta?: number; radius?: number; target?: [number, number, number] } = {}) {
  document.body.style.cssText = 'margin:0;overflow:hidden;background:#000';
  const cv = document.createElement('canvas'); cv.style.cssText = 'width:100vw;height:100vh;display:block'; document.body.append(cv);
  const stage = createStage(cv);
  const cam = new ArcRotateCamera('cam', o.alpha ?? -Math.PI / 2, o.beta ?? 1.3, o.radius ?? 8, new Vector3(...(o.target ?? [0, 1, 0])), stage.scene);
  cam.attachControl(cv, true); cam.minZ = 0.1; cam.maxZ = 2000; cam.wheelDeltaPercentage = 0.01;
  const si = new SceneInstrumentation(stage.scene);
  Object.assign(window, { stage, cam, __draws: () => si.drawCallsCounter.current });
  return { stage, cam, ready: () => { stage.engine.runRenderLoop(() => stage.scene.render()); stage.scene.executeWhenReady(() => ((window as any).__ready = true)); } };
}
