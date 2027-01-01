import { Vector3 } from '@babylonjs/core';
import { FINISH } from '../combat/tuning';
import { groundAt } from './height';
import type { GameCamera } from './camera';
import type { SimState } from './types';

const ease = (t: number) => { const q = Math.max(0, Math.min(1, t)); return q * q * (3 - 2 * q); };
const from = new Vector3(), look = new Vector3();
let a0 = 0, scene = -1;

/** Camera for the finishing move: low and close on the wind-up, a slow turn, then wide for the blow. Runs after the game camera. */
export function finishCamera(s: SimState, g: GameCamera, shake: Vector3): void {
  const f = s.finisher; if (!f) { scene = -1; return; }
  const p = s.player, b = s.entities.find((e) => e.id === f.boss)!, k = f.t / f.dur;
  if (scene !== f.boss) { scene = f.boss; a0 = Math.atan2(p.x - b.x, p.z - b.z); }
  const blow = ease((k - FINISH.blow + 0.03) / 0.1), side = a0 + 0.95 + ease(k / FINISH.blow) * 0.55 + blow * 0.35;
  const mx = p.x + (b.x - p.x) * (0.25 + 0.3 * blow), mz = p.z + (b.z - p.z) * (0.25 + 0.3 * blow), gy = groundAt(mx, mz);
  const tall = b.archetype === 'sentinel' || b.archetype === 'colossus' ? 1.6 : b.archetype === 'ignis' ? 1.3 : 1.05, r = (3.1 + ease(k / 0.5) * 0.7 + blow * 3.4) * tall;
  from.set(mx + Math.sin(side) * r, gy + 0.95 + blow * 1.1, mz + Math.cos(side) * r);
  // Stay inside the ring wall.
  const d = Math.hypot(from.x, from.z); if (d > 16.8) { from.x *= 16.8 / d; from.z *= 16.8 / d; from.y += (d - 16.8) * 0.4; }
  look.set(mx, gy + 1.35 * (0.6 + tall * 0.4) + blow * 0.35, mz);
  const w = ease(k / 0.07) * (1 - ease((k - 0.93) / 0.07));
  Vector3.LerpToRef(g.cam.position, from.addInPlace(shake), w, g.cam.position);
  g.cam.setTarget(w >= 1 ? look : Vector3.Lerp(g.lookAt, look, w));
  g.cam.fov += (0.72 + blow * 0.2 - g.cam.fov) * w;
}
