import { Vector3 } from '@babylonjs/core';
import { bench } from './kit';
import { swordMesh, swordShape, drawSword } from '../src/actors/swords';
import { DESIGNS } from '../src/actors/sword-designs';
/** Every blade. ?slim for Lyra's, ?sheath for scabbards, ?ids=a,b ?lv=0,3 to pick. */
const Q = new URLSearchParams(location.search), slim = Q.has('slim'), ids = Q.get('ids')?.split(',') ?? Object.keys(DESIGNS), lvs = (Q.get('lv') ?? '0,3').split(',').map(Number), sheath = Q.has('sheath'), one = ids.length * lvs.length < 6;
const { stage, cam, ready } = bench({ radius: 6, beta: Math.PI / 2, target: [0, 0, 0] });
stage.sun.direction = new Vector3(0.35, -0.55, 0.75).normalize(); cam.fov = 0.4;
const gap = one ? 0.34 : 0.3, n = ids.length * lvs.length, tris: Record<string, number> = {};
ids.forEach((id, i) => lvs.forEach((lv, j) => {
  const m = swordMesh(stage.scene, id, lv, slim, sheath ? 'sheath' : 'sword'), k = i * lvs.length + j, two = !one && lvs.length > 1;
  m.position.set(two ? (i - (ids.length - 1) / 2) * gap : (k - (n - 1) / 2) * gap, two ? (0.5 - j) * 1.3 - 0.45 : -0.45, 0); m.rotation.x = -Math.PI / 2; m.rotation.y = 0;
  const s = swordShape(id, lv, slim); tris[id + lv] = s.sword.g.tris; tris[id + lv + 's'] = s.sheath.g.tris;
}));
cam.radius = +(Q.get('r') ?? (one ? 3.3 : 6.9));
Object.assign(window, { tris, drawSword, scene: stage.scene, cam }); ready();
