import { BaseTexture, Color3, Constants, DynamicTexture, Mesh, Quaternion, ShaderMaterial, Vector3, VertexData, type StandardMaterial } from '@babylonjs/core';
import { DUNGEON } from '../core/data';
import type { FloorId } from '../core/types';
import { ORDER } from '../growth/seal';
import { block, shadeC, type DKit } from './dungeon-kit';
import { bake } from './dungeon-fx';
import { fx, FX_FOG, FX_HEAD, PortalPane } from './flame';
import { Bag, Geo, smooth } from './floor22geo';

const V = DUNGEON.vault, S = DUNGEON.seal, DZ = -15.75, CY = 2.62, R = 2.2;
const TINT: Record<FloorId, Color3> = { 1: new Color3(1.5, 0.72, 0.2), 22: new Color3(1.45, 0.86, 0.34), 41: new Color3(1.4, 0.82, 0.4), 75: new Color3(1.35, 0.7, 0.34) };
type C2 = CanvasRenderingContext2D;
/** The three signs, drawn in a box from -1 to 1. */
const SIGN: ((c: C2) => void)[] = [
  (c) => { c.moveTo(0, -0.85); c.bezierCurveTo(0.75, -0.1, 0.62, 0.75, 0, 0.8); c.bezierCurveTo(-0.62, 0.75, -0.6, 0.05, -0.25, -0.25); c.bezierCurveTo(-0.2, 0.05, 0.02, -0.1, 0, -0.85); c.moveTo(0, 0.1); c.lineTo(0, 0.5); },
  (c) => { for (const y of [-0.42, 0.02, 0.46]) { c.moveTo(-0.8, y + 0.1); c.bezierCurveTo(-0.45, y - 0.4, -0.3, y + 0.42, 0.05, y); c.bezierCurveTo(0.3, y - 0.3, 0.5, y + 0.3, 0.8, y - 0.1); } },
  (c) => { for (let k = 0; k <= 8; k++) { const a = k * Math.PI / 4 - Math.PI / 2, q = k % 2 ? 0.26 : 0.88; if (k) c.lineTo(Math.cos(a) * q, Math.sin(a) * q); else c.moveTo(0, -q); } c.moveTo(0.1, 0); c.arc(0, 0, 0.1, 0, 7); },
];
const neon = (c: C2, w: number, f: () => void) => { for (const [k, a] of [[5, 0.12], [2.6, 0.25], [1, 1]] as const) { c.globalAlpha = a; c.lineWidth = w * k; c.beginPath(); f(); c.stroke(); } c.globalAlpha = 1; };
const poly = (c: C2, n: number, q: number, a0: number) => { for (let k = 0; k <= n; k++) { const a = a0 + k / n * Math.PI * 2; if (k) c.lineTo(Math.cos(a) * q, Math.sin(a) * q); else c.moveTo(Math.cos(a) * q, Math.sin(a) * q); } };

/** The round stone door behind the sigil, the seal of light on it, and the three stones that open it. */
export class SealDoor {
  private planes: { mat: ShaderMaterial; mesh: Mesh; amt: number; want: number }[] = []; private door: Mesh | null = null; private pane: PortalPane; private k = 0; private t = 0; private miss = 0; private lit: number[] = [];
  /** Adds the stones and the frame to the dungeon's own stonework, before that is baked. */
  static stonework(D: DKit): void {
    const g = D.cast; for (const s of [-1, 1]) { g.at(S.x + s * 2.62, 0, DZ - 0.15).tint(D.trim); block(g, D.r, 0, 0, 0, 0.8, 0.4, 1.0, 0.06); for (let k = 0; k < 5; k++) block(g, D.r, 0, 0.4 + k * 0.84, 0, 0.62, 0.825, 0.72, 0.05); block(g, D.r, 0, 4.6, 0, 0.86, 0.34, 0.95, 0.06); }
    g.at(S.x, 0, DZ - 0.15).tint(D.trim); for (let k = 0; k < 7; k++) block(g, D.r, (k - 3) * 0.86, 4.94, 0, 0.84, 0.62 - Math.abs(k - 3) * 0.06, 0.8, 0.06); g.tint(shadeC(D.trim, 0.9)); for (let k = 0; k < 3; k++) for (let e = 0; e < 5; e++) block(g, D.r, (e - 2) * 1.12, k * 0.1, -0.75 - k * -0.28, 1.1, 0.1, 0.5, 0.025);
    DUNGEON.stones.forEach((q) => {
      const ry = Math.atan2(V.x - q.x, V.z - 3 - q.z); g.at(q.x, 0, q.z, ry).tint(D.trim); block(g, D.r, 0, 0, 0, 1.2, 0.22, 1.0, 0.05); block(g, D.r, 0, 0.22, 0, 0.92, 0.18, 0.76, 0.05); g.tint(shadeC(D.wall, 1.15)); block(g, D.r, 0, 0.4, 0, 0.74, 1.5, 0.42, 0.09, { top: 0.86, jitter: 0.012 });
      D.colliders.push({ x: q.x, z: q.z, r: 0.62 }); D.lamps.push({ x: q.x + Math.sin(ry), y: 1.5, z: q.z + Math.cos(ry), r: 3.2, k: 0.7, ch: 1 });
    });
    for (const x of [-2.6, 0, 2.6]) D.colliders.push({ x: S.x + x, z: DZ + 0.9, r: 1.5 }); D.lamps.push({ x: S.x, y: 2.6, z: DZ - 1.6, r: 5, k: 0.5, ch: 1 });
  }
  constructor(private bag: Bag, private floor: FloorId, data: BaseTexture, stone: StandardMaterial, D: DKit) {
    const col = TINT[floor], tex = (n: number, f: (c: C2) => void) => { const cv = document.createElement('canvas'); cv.width = cv.height = n; const c = cv.getContext('2d')!; c.fillStyle = '#000'; c.fillRect(0, 0, n, n); c.translate(n / 2, n / 2); c.scale(n / 2, n / 2); c.strokeStyle = c.fillStyle = '#fff'; c.lineJoin = c.lineCap = 'round'; f(c); const t = bag.add(new DynamicTexture('seal', cv, bag.stage.scene, true)); t.update(true); return t; };
    const plane = (map: BaseTexture, x: number, y: number, z: number, ry: number, r: number) => {
      const mat = fx(bag, 'seal', `${FX_HEAD} attribute vec2 uv; uniform mat4 world; varying vec2 vU; varying vec3 vP; void main(){ vec4 p=world*vec4(position,1.); vP=p.xyz; vU=uv; gl_Position=viewProjection*p; gl_Position.z-=.0006*gl_Position.w; }`,
        `precision highp float; varying vec2 vU; varying vec3 vP; uniform sampler2D map; uniform vec3 uCol; uniform float uAmt; ${FX_FOG}
void main(){ float m=texture2D(map,vU).r; float r=length(vU-.5)*2.; float a=(smoothstep(.1,.95,m)*1.25+m*.55)*(.9+.1*sin(uT*2.3-r*6.))*uAmt; vec3 c=mix(uCol,vec3(1.7,1.5,1.1),smoothstep(.75,1.,m)*.55); gl_FragColor=vec4(c*a*max(fogK(vP),.4),a); }`, { attributes: ['uv'], uniforms: ['uCol', 'uAmt'], samplers: ['map'], blend: 'add' });
      mat.alphaMode = Constants.ALPHA_ONEONE; mat.setTexture('map', map); mat.setColor3('uCol', col);
      const mesh = new Mesh('seal', bag.stage.scene), d = new VertexData(); d.positions = [-r, -r, 0, r, -r, 0, r, r, 0, -r, r, 0]; d.uvs = [1, 0, 0, 0, 0, 1, 1, 1]; d.indices = [0, 1, 2, 0, 2, 3]; d.applyToMesh(mesh); mesh.position.set(x, y, z); mesh.rotationQuaternion = Quaternion.RotationAxis(Vector3.Up(), ry); mesh.material = mat; mesh.isPickable = false; mesh.alphaIndex = 28; bag.add(mesh);
      const o = { mat, mesh, amt: 0, want: 0 }; this.planes.push(o); return o;
    };
    // 0: outer ring, 1: inner figure, 2 to 4: the signs in the order they are wanted, 5 to 7: the stones.
    const z = DZ - 0.33; plane(tex(512, (c) => { neon(c, 0.018, () => { poly(c, 72, 0.93, 0); }); neon(c, 0.01, () => { poly(c, 72, 0.8, 0); }); neon(c, 0.011, () => { for (let k = 0; k < 36; k++) { const a = k / 36 * Math.PI * 2, q = k % 3 ? 0.855 : 0.83; c.moveTo(Math.cos(a) * q, Math.sin(a) * q); c.lineTo(Math.cos(a + (k % 3 === 1 ? 0.05 : 0)) * 0.9, Math.sin(a + (k % 3 === 1 ? 0.05 : 0)) * 0.9); } }); }), S.x, CY, z, Math.PI, R);
    plane(tex(512, (c) => { neon(c, 0.02, () => { poly(c, 4, 0.79, 0); }); neon(c, 0.013, () => { poly(c, 4, 0.79, Math.PI / 4); }); neon(c, 0.012, () => { poly(c, 48, 0.2, 0); }); }), S.x, CY, z - 0.02, Math.PI, R);
    ORDER[floor].forEach((s, k) => { const a = (k - 1) * 1.28, y = CY + (k === 1 ? 0.78 : -0.42), x = Math.sin(a) * 0.9; plane(tex(256, (c) => { neon(c, 0.075, () => { c.save(); c.scale(0.72, 0.72); SIGN[s](c); c.restore(); }); }), S.x + x, y, z - 0.04, Math.PI, 0.46); });
    DUNGEON.stones.forEach((q, k) => { const ry = Math.atan2(V.x - q.x, V.z - 3 - q.z), n = 0.24; plane(tex(256, (c) => { neon(c, 0.07, () => { c.save(); c.scale(0.68, 0.68); SIGN[k](c); c.restore(); }); neon(c, 0.03, () => { poly(c, 40, 0.86, 0); }); }), q.x + Math.sin(ry) * n, 1.24, q.z + Math.cos(ry) * n, ry, 0.36); });
    // The door is one carved disc of stone that sinks into the floor.
    const g = new Geo(); g.uv = 0.35; g.at(S.x, CY, DZ).tint(shadeC(D.wall, 0.34));
    const prof: [number, number][] = [[0, -0.18], [0.5, -0.18], [0.53, -0.13], [1.7, -0.13], [1.74, -0.22], [2.02, -0.22], [2.1, -0.15], [2.1, 0.2]]; for (let k = 0; k < prof.length - 1; k++) { const [a, za] = prof[k], [b, zb] = prof[k + 1]; g.sheet(48, 1, (u, v) => { const w = u * Math.PI * 2, q = a + (b - a) * v; return [Math.cos(w) * q, Math.sin(w) * q, za + (zb - za) * v]; }, k === prof.length - 2 ? (p) => [p[0], p[1], 0] : [0, 0, -1], { uv: (_u, _v, p) => [p[0] * 0.35, p[1] * 0.35] }); }
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + 0.39; g.tint(shadeC(D.trim, 0.34)).beam([Math.cos(a) * 0.62, Math.sin(a) * 0.62, -0.15], [Math.cos(a) * 1.66, Math.sin(a) * 1.66, -0.15], 0.035, 5); }
    this.door = bag.add(bake(g, 'sealDoor', stone, bag.stage.scene, D.lamps)); this.door.isPickable = false; this.door.receiveShadows = true;
    this.pane = new PortalPane(bag, data, S.x, CY - 2.1, DZ + 0.35, Math.PI, 4.3, 4.3, col.scale(0.42), false); this.pane.power = 1;
  }
  /** The state of the puzzle. now: without the movement, for a door opened on an earlier visit. */
  set(lit: number[], open: boolean, now = false): void { this.lit = [...lit]; this.want = open ? 1 : 0; if (now) this.k = this.want; }
  private want = 0;
  /** All three stones go dark, with a red blink. */
  wrong(): void { this.lit = []; this.miss = 1; }
  update(dt: number, time: number): void {
    this.t += dt; this.miss = Math.max(0, this.miss - dt * 1.1); this.k += Math.sign(this.want - this.k) * Math.min(Math.abs(this.want - this.k), dt / 3.2); const o = smooth(0.1, 0.4, this.k), P = this.planes, order = ORDER[this.floor];
    // While it waits, the seal says its order again and again: first, second, third, pause.
    const beat = (this.t * 0.85) % 4.6; P[0].want = 0.75 * (1 - o); P[1].want = (0.45 + this.lit.length * 0.2) * (1 - o);
    order.forEach((s, k) => { const on = this.lit.includes(s), p = Math.max(0, 1 - Math.abs(beat - k - 0.5) * 1.6); P[2 + k].want = (on ? 1.15 : 0.16 + p * 1.1) * (1 - o); });
    for (let k = 0; k < 3; k++) P[5 + k].want = this.lit.includes(k) || this.want ? 1.25 : this.miss > 0 ? this.miss * (Math.sin(this.t * 24) > 0 ? 0.9 : 0.1) : 0.24 + 0.06 * Math.sin(time * 1.4 + k * 2);
    const flare = Math.sin(smooth(0, 0.3, this.k) * Math.PI) * 1.6; for (const p of P) { p.amt += (p.want - p.amt) * Math.min(1, dt * 7); p.mat.setFloat('uAmt', p.amt + (this.want && this.k < 0.3 && P.indexOf(p) < 5 ? flare : 0)); }
    Quaternion.RotationAxisToRef(Vector3.Forward(), this.t * 0.1 + this.k * 5, spin); base.multiplyToRef(spin, P[0].mesh.rotationQuaternion!); Quaternion.RotationAxisToRef(Vector3.Forward(), -this.lit.length * Math.PI / 4 - this.k * 4, spin); base.multiplyToRef(spin, P[1].mesh.rotationQuaternion!);
    const sink = smooth(0.3, 1, this.k); if (this.door) { this.door.position.y = -sink * 4.9; this.door.position.x = sink > 0 && sink < 1 ? Math.sin(this.t * 60) * 0.012 : 0; this.door.setEnabled(sink < 1); } this.pane.update();
  }
}
const spin = new Quaternion(), base = Quaternion.RotationAxis(Vector3.Up(), Math.PI);
