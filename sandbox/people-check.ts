import { Vector3 } from '@babylonjs/core';
import { bench } from './kit';
import { createPerson, type PersonKind } from '../src/actors/people';
import { B, type Rig } from '../src/actors/rig';
import { SKILLS } from '../src/core/data';
import type { ActionName, Entity, SkillId } from '../src/core/types';
/** Numeric checks: NaNs, frame-to-frame hand jumps at action changes, stance-foot slide, leaks, cost per sync. */
const { stage, ready } = bench(), { scene } = stage, out: Record<string, unknown> = {};
const count = () => [scene.meshes.length, scene.materials.length, scene.textures.length, scene.skeletons.length, scene.transformNodes.length];
createPerson(stage, 'hero').dispose(); const before = count().join();
const e = (k: PersonKind): Entity => ({ id: 1, kind: 'player', archetype: k, name: '', x: 0, z: 0, yaw: 0, speed: 0, strafe: 0, hp: 1, maxHp: 1, alive: true, radius: 0.4, phase: 1, dual: true, action: { name: 'idle', t: 0, dur: 1, seq: 0 } });
const dt = 1 / 60; let bad = 0, worst = 0, where = '';
for (const k of ['hero', 'vanguard'] as const) {
  const p = createPerson(stage, k), n = e(k), rig = (p as unknown as { rig: Rig }).rig; let time = 0;
  const step = () => { time += dt; n.action.t += dt; p.sync(n, dt, time); for (const v of rig.P) if (!Number.isFinite(v.x + v.y + v.z)) bad++; };
  const run = (name: ActionName, dur: number, variant?: string) => {
    n.action = { name, t: 0, dur, variant, seq: n.action.seq + 1 }; const a = rig.P[B.handR].clone(), c = rig.P[B.handL].clone(), f = rig.P[B.footR].clone();
    n.action.t = -dt; step(); const j = Math.max(Vector3.Distance(a, rig.P[B.handR]), Vector3.Distance(c, rig.P[B.handL]), Vector3.Distance(f, rig.P[B.footR])); if (j > worst) { worst = j; where = `${k}:${name}:${variant ?? ''}`; }
    for (let t = 0; t < dur; t += dt) step();
  };
  for (let i = 0; i < 30; i++) step();
  for (const s of Object.keys(SKILLS) as SkillId[]) { run('skill', SKILLS[s].dur, s); run('idle', 0.3); }
  for (const a of ['dodge', 'parry', 'hurt', 'stagger', 'heal', 'talk', 'work', 'dash', 'windup', 'attack', 'downed', 'recover', 'death'] as const) { run(a, 0.5); run('idle', 0.4); }
  for (const speed of [1.6, 5.6]) {
    n.speed = speed; n.action = { name: 'move', t: 0, dur: 1, seq: n.action.seq + 1 }; let slide = 0, m = 0; const last = new Vector3(), now = new Vector3(), ball = rig.J[B.toeR];
    for (let i = 0; i < 300; i++) { n.z += speed * dt; step(); rig.carry(B.toeR, ball, now); now.z += n.z; if (i > 90 && rig.pose[30] < 1e-4) { if (m++) slide = Math.max(slide, now.z - last.z > 0.2 ? 0 : Math.abs(now.z - last.z) / dt); last.copyFrom(now); } else m = 0; }
    out[`${k} foot slide m/s at ${speed}`] = +slide.toFixed(3);
  }
  const t0 = performance.now(); for (let i = 0; i < 2000; i++) step(); out[`${k} ms per sync`] = +((performance.now() - t0) / 2000).toFixed(3); p.dispose();
}
out.nan = bad; out.worstTransitionJump = `${worst.toFixed(3)} m (${where})`; out.leak = before === count().join() ? 'none' : `${before} -> ${count().join()}`;
Object.assign(window, { result: out }); ready();
