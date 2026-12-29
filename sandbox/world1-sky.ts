import { bench } from './kit';
import { createSky, type SkyPreset } from '../src/world/sky';
const q = new URLSearchParams(location.search);
const { stage, cam, ready } = bench({ alpha: Math.PI / 2 * -1 + +(q.get('a') ?? 0), beta: +(q.get('b') ?? 1.5), radius: 5, target: [0, +(q.get('y') ?? 3), 0] });
const sky = createSky(stage, (q.get('p') ?? 'sunset') as SkyPreset, q.get('p') && q.get('p') !== 'sunset' ? { seaY: -30 } : {});
let t = 0; stage.scene.onBeforeRenderObservable.add(() => { const dt = stage.engine.getDeltaTime() / 1000; t += dt; sky.update(dt, t, cam.globalPosition); });
ready();
