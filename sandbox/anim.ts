import { Matrix, MeshBuilder, Vector3 } from '@babylonjs/core';
import { bench } from './kit';
import { painted, toon } from '../src/render/toon';
import { createActor, loadModels } from '../src/actors/model';
import { createPerson } from '../src/actors/people';
import { Hop } from '../src/combat/jump';
import { setGround } from '../src/core/height';
import type { ActionName, Archetype, Entity } from '../src/core/types';
/**
 * Frame strips of one character in motion. window.strip(o) plays the steps with the real blends and springs and
 * returns a picture: one column per moment, one row per camera (degrees from the character's front: 90 side, 180 behind).
 */
interface Step { name: ActionName; variant?: string; dur: number; act?: number; seq?: number; fwd?: number; side?: number; turn?: number; dash?: number; armed?: boolean }
interface Opt { who: Archetype; steps: Step[]; from: number; to: number; n: number; views?: number[]; dual?: boolean; w?: number; h?: number; hills?: boolean; title?: string; radius?: number; plain?: boolean; armed?: boolean; y?: number }
const { stage, cam, ready } = bench({ radius: 4.6, beta: 1.42, target: [0, 0.95, 0] }), { scene } = stage;
const tex = painted(scene, 'tiles', 512, (c, s) => { c.fillStyle = '#b39a7c'; c.fillRect(0, 0, s, s); for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { c.fillStyle = (i * 7 + j * 3) % 4 ? '#a98f72' : '#bda587'; c.fillRect(i * 86 + 3, j * 86 + 3, 80, 80); } }, 20);
const g = MeshBuilder.CreateGround('g', { width: 60, height: 60, subdivisions: 120, updatable: true }, scene); g.material = toon(scene, 'g', '#ffffff', { map: tex, rim: 0 }); g.receiveShadows = true;
const hill = (x: number, z: number) => 0.16 * Math.sin(x * 1.3) + 0.2 * Math.sin(z * 1.1 + x * 0.4);
function ground(on: boolean) { const p = g.getVerticesData('position')!; for (let i = 0; i < p.length; i += 3) p[i + 1] = on ? hill(p[i], p[i + 2]) : 0; g.updateVerticesData('position', p); g.refreshBoundingInfo(); setGround(on ? hill : undefined); }
stage.sun.direction = new Vector3(-0.5, -0.6, 0.62).normalize();
const DT = 1 / 60;
async function strip(o: Opt): Promise<string> {
  ground(!!o.hills);
  const a = o.plain ? createPerson(stage, o.who as 'hero' | 'vanguard', 1) : createActor(stage, o.who, 1), W = o.w ?? 200, H = o.h ?? 300, views = o.views ?? [90, 180], cv = stage.engine.getRenderingCanvas()!;
  const out = document.createElement('canvas'); out.width = W * o.n; out.height = H * views.length; const c = out.getContext('2d')!;
  const e: Entity = { id: 1, kind: 'player', archetype: o.who, name: '', x: 0, z: 0, yaw: 0, speed: 0, strafe: 0, hp: 1, maxHp: 1, alive: true, radius: 0.4, phase: 1, dual: !!o.dual, action: { name: 'idle', t: 0, dur: 1, seq: 0 } };
  const hop = new Hop(); if (o.armed !== undefined) e.armed = o.armed;
  let time = 0, k = 0; const hist: Vector3[][] = [[], []];
  const tick = (s: Step | null, t: number) => {
    const x = e.x, z = e.z; if (s?.turn) e.yaw += s.turn * DT;
    const f = (s?.fwd ?? 0) * DT + (s?.dash && t < 0.09 ? (s.dash * Math.min(DT, 0.09 - t)) / 0.09 : 0), r = (s?.side ?? 0) * DT, sn = Math.sin(e.yaw), cs = Math.cos(e.yaw);
    e.x += sn * f + cs * r; e.z += cs * f - sn * r; e.speed = Math.hypot(e.x - x, e.z - z) / DT; e.strafe = ((e.x - x) * cs - (e.z - z) * sn) / DT;
    time += DT; e.action.t += DT; hop.tick(e, DT); if (s?.armed !== undefined) e.armed = s.armed; a.sync(e, DT, time);
    if (!a.blades().length) hist.forEach((h) => { h.length = 0; });
    a.blades().forEach((b, i) => { hist[i].push(b.tip.clone()); if (hist[i].length > 9) hist[i].shift(); });
  };
  const shoot = (label: string) => views.forEach((v, row) => {
    cam.target.set(e.x, a.root.position.y - (e.air ?? 0) * 0.75 + (o.y ?? 0.95), e.z); cam.radius = o.radius ?? 3.7; cam.beta = 1.4; cam.alpha = Math.PI / 2 - e.yaw - (v * Math.PI) / 180;
    scene.render(); if (!k && !row) { scene.render(); scene.render(); }
    const s = cv.height / H, sw = W * s; c.drawImage(cv, (cv.width - sw) / 2, 0, sw, cv.height, k * W, row * H, W, H);
    const vp = scene.getTransformMatrix(), port = cam.viewport.toGlobal(cv.width, cv.height);
    hist.forEach((h, i) => { c.strokeStyle = i ? '#c08cff' : '#00e5ff'; c.lineWidth = 1.6; c.beginPath(); h.forEach((p, j) => { const q = Vector3.Project(p, Matrix.IdentityReadOnly, vp, port), px = k * W + (q.x - (cv.width - sw) / 2) / s, py = row * H + q.y / s; if (j) c.lineTo(px, py); else c.moveTo(px, py); }); c.save(); c.globalAlpha = 0.9; c.stroke(); c.restore(); });
    c.fillStyle = '#000a'; c.fillRect(k * W, row * H, W, 15); c.fillStyle = '#fff'; c.font = '11px sans-serif'; c.fillText(row ? '' : label, k * W + 4, 11); c.fillStyle = '#0006'; c.fillRect(k * W, row * H, 1, H);
  });
  for (let i = 0; i < 50; i++) tick(null, 0);
  scene.render(); await scene.whenReadyAsync(); for (let i = 0; i < 4; i++) { scene.render(); await new Promise((r) => setTimeout(r, 30)); }
  let T = 0; const at = (i: number) => o.from + ((o.to - o.from) * i) / Math.max(1, o.n - 1);
  for (const s of o.steps) {
    if (s.name !== e.action.name || (s.name !== 'move' && s.name !== 'idle')) e.action = { name: s.name, variant: s.variant, t: -DT, dur: s.act ?? s.dur, seq: s.seq ?? e.action.seq + 1 }; if (s.name === 'jump') hop.start();
    for (let t = 0; t < s.dur - 1e-6; t += DT) { tick(s, t); T += DT; while (k < o.n && T >= at(k) - 1e-6) { shoot(`${s.variant ?? s.name} ${(e.action.t / e.action.dur).toFixed(2)}`); k++; } }
  }
  if (o.title) { c.font = 'bold 14px sans-serif'; c.fillStyle = '#ffd45e'; c.fillText(o.title, 4, 30); }
  a.dispose(); return out.toDataURL('image/png');
}
void loadModels(stage).then(() => { Object.assign(window, { strip }); ready(); });
