import { type BaseTexture, Color3, Constants, Mesh, type ShaderMaterial, StandardMaterial, Vector3, VertexData } from '@babylonjs/core';
import type { Circle } from '../core/types';
import { glow, painted, toon, type ToonOpts } from '../render/toon';
import { Glass, Glows, Mist, Shafts, TorchPlugin, fx, FX_FOG, FX_HEAD, type Mood } from './flame';
import { clamp, Geo, lerp, noise, rng, smooth, type Bag, type Lamp, type P } from './floor22geo';
import { buildGarth, buildOssuary, buildTerrace } from './floor75-cloister';
import { cover, edgeD, groundMesh, groundPlugin, heightAt, landD, OUT, pathD, SIDE, WILDS } from './floor75-land';
import { bellShape, newKit, turn, type Kit } from './floor75-parts';
import { buildShell } from './floor75-shell';
import { Night } from './floor75-sky';
import { buildVillage } from './floor75-village';
import { type Blade, ClothPlugin, Embers, gustAt, lampAt, NightMeadow, Smoke, WindFlames } from './floor75-wind';
import { flagTex, groundTex, shingleTex, type Surf } from './textures2';

/** What the floor lends to the land outside it. */
export interface Lend { bag: Bag; mood: Mood; data: BaseTexture; ash: Surf; rock: Surf; wood: Surf; lancet: BaseTexture; rose: BaseTexture }
export interface Wilds { colliders: Circle[]; update(dt: number, time: number, cam: Vector3): void; /** 0 in the nave .. 1 under the open sky. */ outside(cam: Vector3): number; dawn: number; ready: BaseTexture[] }

/** Leaded panes with candles behind them. */
const paneTex = (bag: Bag) => bag.add(painted(bag.stage.scene, 'pane75', 256, (c, s) => {
  const r = rng(5), g = c.createLinearGradient(0, 0, 0, s); g.addColorStop(0, '#8a3f1c'); g.addColorStop(0.45, '#e08a35'); g.addColorStop(0.85, '#ffd27a'); g.addColorStop(1, '#f0a040'); c.fillStyle = g; c.fillRect(0, 0, s, s);
  for (let k = 0; k < 90; k++) { c.fillStyle = `rgba(${r() < 0.5 ? '255,214,130' : '120,44,16'},${0.05 + r() * 0.12})`; c.beginPath(); c.ellipse(r() * s, r() * s, 10 + r() * 40, 8 + r() * 26, r() * 3, 0, 7); c.fill(); }
  for (const [x, h] of [[0.22, 0.3], [0.36, 0.22], [0.66, 0.34], [0.8, 0.2]]) { const q = c.createRadialGradient(x * s, s * (1 - h), 0, x * s, s * (1 - h), s * 0.2); q.addColorStop(0, 'rgba(255,250,215,.95)'); q.addColorStop(0.25, 'rgba(255,226,140,.6)'); q.addColorStop(1, 'rgba(255,190,80,0)'); c.fillStyle = q; c.fillRect(0, 0, s, s); c.fillStyle = 'rgba(90,40,20,.5)'; c.fillRect(x * s - 4, s * (1 - h) + 10, 8, s * h); }
  c.strokeStyle = 'rgba(46,24,20,.9)'; c.lineWidth = 3.2; c.beginPath(); for (let k = -8; k < 16; k++) { c.moveTo(k * s / 8, 0); c.lineTo(k * s / 8 + s * 0.62, s); c.moveTo(k * s / 8, 0); c.lineTo(k * s / 8 - s * 0.62, s); } c.stroke(); c.lineWidth = 9; c.strokeRect(0, 0, s, s);
}));

export function buildWilds(L: Lend): Wilds {
  const { bag, mood, data } = L, { scene } = bag.stage, own = (s: Surf): Surf => { bag.add(s.map); bag.add(s.bump); return s; }, colliders: Circle[] = [];
  const tPave = own(flagTex(scene, 't75pave', { cells: 7, gap: 0.5, polish: false, seed: 31 })), tGround = own(groundTex(scene)), tSlate = own(shingleTex(scene)), tPane = paneTex(bag);
  const mat = (name: string, o: ToonOpts, s?: Surf) => { const m = bag.add(toon(scene, name, '#ffffff', { ...o, map: s?.map ?? o.map, bump: s?.bump })); new TorchPlugin(m, mood); return m; };
  const M = { stone: mat('st75o', { rough: 0.82, rim: 0.42 }, L.ash), crag: mat('cr75o', { rough: 0.7, rim: 0.4 }, L.rock), iron: mat('ir75o', { rough: 0.45, metal: 0.7, rim: 0.5 }), wood: mat('wd75o', { rough: 0.8, rim: 0.25 }, L.wood), warm: mat('wm75o', { rough: 0.85, rim: 0.2 }), roof: mat('rf75o', { rough: 0.62, rim: 0.35 }, tSlate), plaster: mat('pl75o', { rough: 0.92, rim: 0.15, map: L.rock.map }), bronze: mat('bz75o', { rough: 0.42, metal: 0.55, rim: 0.5 }), cloth: mat('cl75o', { rough: 0.95, rim: 0.2 }), land: mat('ld75', { rough: 0.85, rim: 0.1 }, tGround) };
  new ClothPlugin(M.cloth, mood); groundPlugin(M.land, tPave.map); const mGlow = bag.add(glow(scene, 'gl75o', '#ffffff')), mWin: StandardMaterial = bag.add(glow(scene, 'wn75o', '#ffffff')); mWin.diffuseTexture = tPane;

  const cast = { rose: { x: 0, z: 0, ry: 0 } }, shell = newKit([]); buildShell(shell); colliders.push(...shell.colliders);
  const garth = buildGarth(colliders, cast), terrace = buildTerrace(colliders), village = buildVillage(colliders), cave = buildOssuary(colliders);
  // Walls of the nave aisle that now stand inside the walkable land.
  for (let z = -56; z <= -46.6; z += 1.15) colliders.push({ x: -20.25, z, r: 0.8 }); for (let z = -37.1; z < -29; z += 1.15) colliders.push({ x: -20.25, z, r: 0.8 });
  colliders.push({ x: -20.2, z: -45.95, r: 0.85 }, { x: -20.2, z: -37.65, r: 0.85 });

  interface Region { kit: Kit; x: number; z: number; r: number; far: number; meshes: Mesh[] }
  const R: Region[] = [{ kit: shell, x: -18, z: -62, r: 40, far: 200, meshes: [] }, { kit: garth, x: -36, z: -46, r: 20, far: 62, meshes: [] }, { kit: terrace, x: -51, z: -78, r: 26, far: 62, meshes: [] }, { kit: village.kit, x: -80, z: -61, r: 26, far: 80, meshes: [] }, { kit: cave.kit, x: -82, z: -94, r: 22, far: 85, meshes: [] }];
  const lamps: Lamp[] = R.flatMap((q) => q.kit.lamps), near = (x: number, z: number, r: number) => lamps.filter((l) => Math.hypot(l.x - x, l.z - z) < r + l.r);
  // Stone darkens where it meets the ground, and far down the cliffs.
  const contact = (p: P, _n: P, c: [number, number, number]): [number, number, number] => { const h = p[1] - (p[0] > -20.4 ? 0 : heightAt(p[0], p[2])), s = p[1] < -2 ? lerp(1, 0.4, smooth(-3, -26, p[1])) : h < 1.4 ? 0.58 + 0.42 * smooth(-0.1, 1.4, h) : 1; return [c[0] * s, c[1] * s, c[2] * s]; };
  const glassGeo = new Geo(), warmGlass = new Geo();
  for (const q of R) {
    const k = q.kit, ls = near(q.x, q.z, q.r + 6), add = (g: Geo, name: string, m: StandardMaterial, o: { cast?: boolean; receive?: boolean } = {}) => { if (g.p.length) q.meshes.push(bag.still(g.build(name + '75o', m, scene), { cast: o.cast, receive: o.receive })); };
    for (const g of [k.stone, k.crag, k.wood, k.plaster]) if (g.p.length) g.shade(contact); for (const g of [k.stone, k.crag, k.wood, k.iron, k.warm, k.roof, k.plaster, k.bronze, k.cloth.geo]) if (g.p.length) g.light(ls);
    const solid = q.kit !== shell; add(k.stone, 'stone', M.stone, { cast: solid }); add(k.crag, 'crag', M.crag, { cast: solid }); add(k.wood, 'wood', M.wood, { cast: solid }); add(k.roof, 'roof', M.roof, { cast: solid }); add(k.plaster, 'plaster', M.plaster, { cast: solid }); add(k.iron, 'iron', M.iron); add(k.warm, 'warm', M.warm); add(k.bronze, 'bronze', M.bronze, { cast: solid }); add(k.win, 'win', mWin, { receive: false }); add(k.ember, 'ember', mGlow, { receive: false });
    if (k.cloth.geo.p.length) { M.cloth.backFaceCulling = true; q.meshes.push(bag.still(k.cloth.build('cloth75o', M.cloth, scene))); }
  }
  // Windows of the nave and refuge: blue glass for one, candlelight for the other.
  { const g = shell.glass; for (let v = 0; v < g.p.length / 3; v += 4) { const warm = g.p[v * 3] > -17 && g.p[v * 3 + 2] < -57.61 && g.p[v * 3 + 1] < 12, t = warm ? warmGlass : glassGeo; t.face([0, 1, 2, 3].map((i): P => [g.p[(v + i) * 3], g.p[(v + i) * 3 + 1], g.p[(v + i) * 3 + 2]]), [g.n[v * 3], g.n[v * 3 + 1], g.n[v * 3 + 2]], [0, 1, 2, 3].map((i): [number, number] => [g.u[(v + i) * 2], g.u[(v + i) * 2 + 1]]), [1, 1, 1]); } }
  const glassO = new Glass(bag, 'lancets75o', L.lancet, bag.still(glassGeo.build('glass75o', mGlow, scene), { receive: false })), glassW = new Glass(bag, 'warmlan75o', L.lancet, bag.still(warmGlass.build('glassw75o', mGlow, scene), { receive: false })); 
  // Each pane set keeps its own (dawn, seal, level); Glass.update() shares one vector between all of them.
  const paneO = new Vector3(0, 0, 0.85), paneW = new Vector3(0.85, 0, 0.95); (glassO.mesh.material as ShaderMaterial).setVector3('uK', paneO); (glassW.mesh.material as ShaderMaterial).setVector3('uK', paneW); R[0].meshes.push(glassO.mesh, glassW.mesh);

  const land = bag.still(groundMesh(scene, M.land, lamps));
  // Swinging bells.
  const swing = [{ ...cave.bell, amp: 0.05, sp: 0.9 }, { ...village.bell, amp: 0.13, sp: 2.1 }].map((b, q) => { const g = new Geo(); g.at(); bellShape(g, b.r); g.tint('#4c4f60').beam([0, -b.r * 1.2, 0], [0, -b.r * 1.95, 0], b.r * 0.05, 6).rock(0, -b.r * 1.95, 0, b.r * 0.16, { detail: 0 }); if (!q) for (const s of [-1, 1]) g.beam([s * 0.3, 0.1, 0], [s * 0.5, 1.6, 0], 0.05, 6); g.light(lamps.map((l) => { const dx = l.x - b.x, dz = l.z - b.z, [x, z] = turn(-b.ry, dx, dz); return { ...l, x, y: l.y - b.y, z }; }).filter((l) => Math.hypot(l.x, l.z) < l.r + 3)); const m = g.build('bell75' + q, M.bronze, scene); m.position.set(b.x, b.y, b.z); m.rotation.y = b.ry; m.receiveShadows = true; bag.add(m); R[q ? 3 : 4].meshes.push(m); return { m, ...b }; });

  // Grass and flowers.
  const blades: Blade[] = [], blooms: Blade[] = [], r = rng(75075), dry = colliders.filter((c) => c.r < 3);
  for (let x = -110; x < -20.9; x += 0.36) for (let z = -112; z < -26; z += 0.36) {
    const X = x + r() * 0.36, Z = z + r() * 0.36, a = r(), b = r(), c = r(), e = edgeD(X, Z); if (e > 4 || X > -20.9) continue; const v = cover(X, Z).grass; if (v < 0.05) continue;
    if (e < 0 && dry.some((q) => Math.abs(q.x - X) < q.r && Math.hypot(q.x - X, q.z - Z) < q.r * 0.98)) continue; const h = heightAt(X, Z); if (h < -1.2) continue;
    const tall = 0.30 + 0.62 * smooth(0.1, 1, v) * (0.6 + 0.7 * noise(X * 0.6, Z * 0.6));
    if (a < v * 0.5) { const [cool, warm] = lampAt(near4(lamps, X, Z), X, h + 0.4, Z); blades.push({ x: X, y: h - 0.03, z: Z, s: tall * (0.75 + b * 0.5), ry: c * 6.28, tone: b, cool, warm }); }
    else if (a > 1 - 0.13 * smooth(0.5, 0.74, noise(X * 0.21 + 50, Z * 0.21)) * v || (a > 0.985 && pathD(X, Z) < 2.4)) blooms.push({ x: X, y: h - 0.02, z: Z, s: 0.46 + b * 0.34, ry: c * 6.28, tone: b, cool: 0.2, warm: 0 });
  }
  const meadow = new NightMeadow(bag, mood, blades, blooms);

  // Light and air.
  const all = <T,>(f: (k: Kit) => T[]) => R.flatMap((q) => f(q.kit)), flames = new WindFlames(bag, mood, data, all((k) => k.flames)), halos = new Glows(bag, mood, 'halo75o', 'up', all((k) => k.halos)), pools = new Glows(bag, mood, 'pool75o', 'floor', all((k) => k.pools)), smoke = new Smoke(bag, data, all((k) => k.smoke));
  const lowMist: ConstructorParameters<typeof Mist>[3] = [], warmMist: typeof lowMist = []; for (let q = 0; q < 46; q++) { const c = WILDS[[0, 1, 2, 3, 5][q % 5]], g = r() * 6.283, d = c.r + 1 + r() * 6, x = c.x + Math.cos(g) * d, z = c.z + Math.sin(g) * d; if (x > -23 || edgeD(x, z) < 0.5) continue; const cliff = landD(x, z) > 0; lowMist.push({ x, y: cliff ? -4 - r() * 6 : heightAt(x, z) + 0.9, z, w: 6 + r() * 5, h: cliff ? 4 : 1.7, a: cliff ? 0.5 : 0.3 }); }
  for (let q = 0; q < 12; q++) { const g = q / 12 * 6.283; warmMist.push({ x: -80 + Math.cos(g) * (8 + (q % 3) * 4), y: 3.4 + (q % 4) * 1.6, z: -60 + Math.sin(g) * (8 + (q % 3) * 4), w: 8, h: 3.2, a: 0.16, rise: 0.2 }); }
  const mist = new Mist(bag, 'mist75o', data, lowMist, new Color3(0.13, 0.22, 0.34), false), haze = new Mist(bag, 'haze75o', data, warmMist, new Color3(0.62, 0.34, 0.17), false);
  const embers = new Embers(bag, 'emb75o', { n: 130, box: new Vector3(36, 9, 36), y0: 0.2, size: 0.04, rise: 0.25, speed: 1.5, color: new Color3(0.35, 0.7, 1) });
  const night = new Night(bag, data);

  // The Broken Rose: its colours still lie on the ground, though nothing shines through it.
  const rose = roseCast(bag, L.rose, data, cast.rose), rays: ConstructorParameters<typeof Shafts>[2] = []; { const { x, z, ry } = cast.rose, g = heightAt(x + Math.sin(ry) * 3, z + Math.cos(ry) * 3); for (let q = 0; q < 7; q++) { const s = (q - 3) / 3, [ax, az] = turn(ry, s * 2.6, 0.3), [bx, bz] = turn(ry, s * 3.3, 7.4 + (q % 3) * 1.2); rays.push({ a: [x + ax, g + 6 + Math.cos(s * 1.8) * 2.2 + (q % 2) * 0.7, z + az], b: [x + bx, g, z + bz], w0: 0.55, w1: 0.95, k: 0.6 }); } } const shafts = new Shafts(bag, 'shaft75o', rays, new Color3(0.55, 0.48, 1)); shafts.amount = 0.34;
  // Light that rises out of the Ossuary's stair.
  const [sx, sy, sz] = cave.stair, up: typeof rays = []; for (let q = 0; q < 6; q++) { const s = (q - 2.5) * 0.75; up.push({ a: [sx + SIDE.x * s * 0.7, sy - 2.5, sz + SIDE.z * s * 0.7], b: [sx + SIDE.x * s * 1.5 + OUT.x * (6.5 + (q % 3)), sy + 7.5 + (q % 2) * 1.6, sz + SIDE.z * s * 1.5 + OUT.z * (6.5 + (q % 3))], w0: 0.5, w1: 1.5, k: 0.9 }); } const rise = new Shafts(bag, 'rise75o', up, new Color3(0.20, 0.50, 1)); rise.amount = 0.5;
  const fxMeshes = [flames.mesh, halos.mesh, pools.mesh, smoke.mesh, mist.mesh, haze.mesh, embers.mesh, rose, land];

  let shown = true; const api: Wilds = {
    colliders, dawn: 0, ready: [tPave.map, tGround.map, tSlate.map, tPane],
    outside: (c) => clamp((-19.5 - c.x) / 5) * (c.x > 60 ? 0 : 1),
    update(dt, time, cam) {
      const under = cam.x > 100; if (under === shown) { shown = !under; night.show(shown); for (const m of fxMeshes) m.setEnabled(shown); }
      if (under) { meadow.hide(); for (const q of R) for (const m of q.meshes) if (m.isEnabled()) m.setEnabled(false); return; }
      for (const q of R) { const on = Math.hypot(cam.x - q.x, cam.z - q.z) - q.r < q.far && !(cam.x > -13.2 && q.kit !== garth && q.kit !== shell); if (q.meshes.length && q.meshes[0].isEnabled() !== on) for (const m of q.meshes) m.setEnabled(on); }
      for (const b of swing) { const g = gustAt(b.x, b.z, time); b.m.rotation.x = Math.sin(time * b.sp) * b.amp * (0.35 + g * 1.5); b.m.rotation.z = Math.cos(time * b.sp * 0.83) * b.amp * 0.4 * g; }
      { const c = scene.activeCamera!, f = c.getForwardRay(1).direction; meadow.update(dt, time, cam, Math.atan2(f.x, f.z), c.globalPosition, lerp(0.42, 0.75, api.dawn), cam.x > -13.2 ? 0.6 : 1); } flames.update(); halos.update(); pools.update(); mist.update(); haze.update(); embers.amount = api.outside(cam); embers.update(); shafts.update(); rise.update(); paneO.x = api.dawn * 0.6; night.veil(cam.z < -57.5 && Math.abs(cam.x) < 16.2); night.dawn = api.dawn; night.update();
    },
  };
  return api;
}
const near4 = (() => { let kx = NaN, kz = NaN, got: Lamp[] = []; return (all: Lamp[], x: number, z: number) => { const a = Math.floor(x / 4), b = Math.floor(z / 4); if (a !== kx || b !== kz) { kx = a; kz = b; got = all.filter((l) => Math.hypot(l.x - a * 4 - 2, l.z - b * 4 - 2) < l.r + 3); } return got; }; })();

function roseCast(bag: Bag, map: BaseTexture, nz: BaseTexture, at: { x: number; z: number; ry: number }): Mesh {
  const m: ShaderMaterial = fx(bag, 'rosecast75', `${FX_HEAD} attribute vec2 uv; varying vec2 vU; varying vec3 vP; void main(){ vU=uv; vP=position; gl_Position=viewProjection*vec4(position,1.); gl_Position.z-=.0006*gl_Position.w; }`,
    `precision highp float; varying vec2 vU; varying vec3 vP; uniform sampler2D map; uniform sampler2D nz; ${FX_FOG}
void main(){ vec2 q=vU*2.-1.; float r=length(q); if(r>1.) discard; vec2 u=vU+vec2(sin(uT*.31+q.y*3.),cos(uT*.27+q.x*3.))*.003; vec4 t=texture2D(map,u); vec4 b=texture2D(map,u+.012)+texture2D(map,u-.012); vec3 c=(t.rgb*t.a+b.rgb*.25); float l=dot(c,vec3(.33)); c=mix(vec3(l),c,1.7);
  float cl=.78+.22*sin(uT*.23+vP.x*.4+sin(uT*.17+vP.z*.3)); gl_FragColor=vec4(max(c,0.)*smoothstep(1.,.86,r)*cl*(.16+.36*smoothstep(.30,.52,texture2D(nz,vP.xz*.035+.3).r))*max(fogK(vP),.3),1.); }`, { attributes: ['uv'], samplers: ['map', 'nz'], blend: 'add' }); m.alphaMode = Constants.ALPHA_ONEONE; m.setTexture('map', map); m.setTexture('nz', nz);
  const N = 22, p: number[] = [], u: number[] = [], ix: number[] = []; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const s = i / N * 2 - 1, t = j / N * 2 - 1, [dx, dz] = turn(at.ry, s * 3.7, 7.6 + t * 4.6), X = at.x + dx, Z = at.z + dz; p.push(X, heightAt(X, Z) + 0.03, Z); u.push(i / N, 1 - j / N); if (i < N && j < N) { const o = j * (N + 1) + i; ix.push(o, o + 1, o + N + 2, o, o + N + 2, o + N + 1); } }
  const mesh = new Mesh('rosecast75', bag.stage.scene), d = new VertexData(); d.positions = p; d.uvs = u; d.indices = ix; d.applyToMesh(mesh); mesh.material = m; mesh.alphaIndex = 4; bag.still(mesh, { receive: false }); return mesh;
}
