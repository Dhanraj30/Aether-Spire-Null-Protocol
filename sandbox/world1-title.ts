import { bench } from './kit';
import { createSky } from '../src/world/sky';
import { buildCitadel } from '../src/world/citadel';
const q = new URLSearchParams(location.search), n = (k: string, d: number) => +(q.get(k) ?? d);
const { stage, cam, ready } = bench({ alpha: -Math.PI / 2 + n('a', 0), beta: n('b', 1.42), radius: n('r', 230), target: [0, n('y', 48), 0] }); cam.maxZ = 3000;
const t0 = performance.now(), sky = createSky(stage, 'sunset'), t1 = performance.now(), cit = buildCitadel(stage, 'hero'), t2 = performance.now();
(window as any).info = () => ({ sky: Math.round(t1 - t0), cit: Math.round(t2 - t1), tris: Math.round(stage.scene.getActiveIndices() / 3) });
let t = 0; stage.scene.onBeforeRenderObservable.add(() => { const dt = stage.engine.getDeltaTime() / 1000; t += dt; sky.update(dt, t, cam.globalPosition); cit.update(dt, t); });
ready();
