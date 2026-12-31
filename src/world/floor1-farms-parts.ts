import { Effect, MaterialPluginBase, RawTexture, ShaderMaterial, Texture, Vector3, type Material, type MaterialDefines, type Scene, type UniformBuffer } from '@babylonjs/core';
import { meadowFar } from './meadow';
import { toon } from '../render/toon';
import { n3 } from './citadel';
import { clamp, Halos, hex, Kit, mix, mul, rng, smooth, Stamp, WindPlugin, type P3, type RGB } from './floor1-geo';
import { barrel, bush, C, Dresser, leaves, sack, tree } from './floor1-props';

const TAU = Math.PI * 2;
export const GOLD = hex('#d9a94e'), STRAW = hex('#e8c878'), EARTH = hex('#a87a54');

// ---------- crops and meadow: one atlas, one material ----------
/** 2 x 2: wheat, meadow grass with seed heads / wild flowers on their stems, broad crop leaves. v = 0 is the bottom row. */
function cropTexture(scene: Scene): Texture {
  const S = 1024, H = S / 2, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d', { willReadFrequently: true })!, R = rng(907), hsl = (h: number, s: number, l: number) => `hsl(${h},${s}%,${l}%)`;
  const stem = (x: number, y0: number, dx: number, l: number, w: number, f0: string, f1: string): [number, number] => { const g = c.createLinearGradient(0, y0, 0, y0 - l); g.addColorStop(0, f0); g.addColorStop(1, f1); c.strokeStyle = g; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y0); c.quadraticCurveTo(x + dx * 0.15, y0 - l * 0.6, x + dx, y0 - l); c.stroke(); return [x + dx, y0 - l]; };
  const clip = (x: number, y: number, f: () => void) => { c.save(); c.beginPath(); c.rect(x + 3, y + 3, H - 6, H - 3); c.clip(); f(); c.restore(); };
  clip(0, 0, () => { // wheat: stalks, then nodding ears with their beards
    for (let i = 0; i < 46; i++) { const x = H * (0.14 + R() * 0.72), b = (R() - 0.5) * 90, l = H * (0.3 + R() * 0.45), w = 5 + R() * 5; stem(x, H, b, l, w, hsl(40, 46, 46), hsl(46, 62, 66)); }
    for (let i = 0; i < 25; i++) {
      const f = i / 25, x = H * (0.12 + R() * 0.76), dx = (R() - 0.5) * 60 + 22, [ex, ey] = stem(x, H, dx, H * (0.52 + R() * 0.2), 5.5, hsl(40, 44, 44), hsl(45, 66, 62)), a = 0.16 + dx * 0.006 + R() * 0.25, L = 100 + R() * 30, li = 58 + f * 14;
      c.save(); c.translate(ex, ey); c.rotate(a); c.strokeStyle = hsl(46, 74, 78); c.lineWidth = 2.6; for (let k = 0; k < 9; k++) { const y = -k * L / 10; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(0, y); c.lineTo(s * (20 + k), y - 46); c.stroke(); } }
      for (let k = 0; k < 9; k++) { const y = -k * L / 9, w = 9.5 * (1 - k * 0.045); for (const s of [-1, 1]) { c.fillStyle = hsl(38 + R() * 7, 72, li - (s < 0 ? 9 : 0) + R() * 5); c.beginPath(); c.ellipse(s * w * 0.72, y - 5, w * 0.66, 12.5, s * 0.42, 0, 7); c.fill(); } } c.fillStyle = hsl(43, 76, li + 6); c.beginPath(); c.ellipse(0, -L - 3, 6, 13, 0, 0, 7); c.fill(); c.restore();
    }
  });
  clip(H, 0, () => { // meadow grass: thin blades, some with soft seed heads
    for (let i = 0; i < 74; i++) { const f = i / 74, x = H * 1.5 + (R() - 0.5) * H * 0.62, l = H * (0.34 + R() * 0.5), b = (x - H * 1.5) * (0.3 + R() * 0.5) + (R() - 0.4) * 90, w = 6 + R() * 7, g = c.createLinearGradient(0, H, 0, H - l); g.addColorStop(0, hsl(86, 30, 32)); g.addColorStop(1, hsl(66 + R() * 22, 36, 62 + f * 18)); c.fillStyle = g; c.beginPath(); c.moveTo(x - w, H); c.quadraticCurveTo(x - w * 0.5 + b * 0.2, H - l * 0.6, x + b, H - l); c.quadraticCurveTo(x + w * 0.9 + b * 0.2, H - l * 0.55, x + w, H); c.fill(); }
    for (let i = 0; i < 5; i++) { const x = H * (1.24 + i * 0.12 + R() * 0.05), b = (R() - 0.4) * 80, [ex, ey] = stem(x, H, b, H * (0.7 + R() * 0.14), 5, hsl(80, 26, 40), hsl(60, 36, 62)); c.save(); c.translate(ex, ey); c.rotate(b * 0.006 + 0.1); c.fillStyle = hsl(50, 38, 68); c.beginPath(); c.moveTo(0, -46); c.quadraticCurveTo(11, -8, 0, 26); c.quadraticCurveTo(-11, -8, 0, -46); c.fill(); c.restore(); }
  });
  clip(0, H, () => { // wild flowers, white: each plant takes its colour from its tint
    for (let i = 0; i < 26; i++) stem(H * (0.3 + R() * 0.4), S, (R() - 0.5) * 210, H * (0.25 + R() * 0.35), 7, hsl(90, 32, 36), hsl(84, 34, 56));
    for (let i = 0; i < 15; i++) { const x = H * (0.3 + R() * 0.4), [ex, ey] = stem(x, S, (x - H / 2) * 1.2 + (R() - 0.5) * 80, H * (0.42 + R() * 0.42), 5, hsl(90, 32, 36), hsl(84, 34, 52)), r = 25 + R() * 12, l = 84 + R() * 12; for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + i; c.fillStyle = hsl(30, 12, l - (k % 2) * 7); c.beginPath(); c.ellipse(ex + Math.cos(a) * r * 0.55, ey + Math.sin(a) * r * 0.42, r * 0.5, r * 0.36, a, 0, 7); c.fill(); } c.fillStyle = hsl(42, 82, 52); c.beginPath(); c.arc(ex, ey, r * 0.26, 0, 7); c.fill(); }
  });
  clip(H, H, () => { // one broad, veined leaf, stalk at the bottom
    const g = c.createRadialGradient(H * 1.5, S - H * 0.4, 20, H * 1.5, S - H * 0.5, H * 0.52); g.addColorStop(0, hsl(92, 26, 72)); g.addColorStop(1, hsl(104, 27, 47)); c.fillStyle = g; c.beginPath(); for (let k = 0; k <= 60; k++) { const a = k / 60 * TAU, r = H * 0.44 * (1 + 0.045 * Math.sin(a * 13) + 0.03 * Math.sin(a * 7 + 1)); c.lineTo(H * 1.5 + Math.sin(a) * r * 0.94, S - H * 0.48 + Math.cos(a) * r); } c.fill(); c.fillRect(H * 1.5 - 22, S - 40, 44, 40);
    c.strokeStyle = hsl(80, 34, 82); for (let k = -4; k <= 4; k++) { c.lineWidth = k ? 6 : 13; c.beginPath(); c.moveTo(H * 1.5, S - 10); c.quadraticCurveTo(H * 1.5 + k * 16, S - H * 0.4, H * 1.5 + k * 46, S - H * (0.84 - Math.abs(k) * 0.075)); c.stroke(); }
  });
  // Empty texels take the mean colour of their quarter, otherwise mip levels bleed black into the edges.
  const d = c.getImageData(0, 0, S, S).data; for (const [x0, y0] of [[0, 0], [H, 0], [0, H], [H, H]]) { const m = [0, 0, 0, 0]; for (let y = y0; y < y0 + H; y += 3) for (let x = x0; x < x0 + H; x += 3) { const o = (y * S + x) * 4; if (d[o + 3] > 200) { m[0] += d[o]; m[1] += d[o + 1]; m[2] += d[o + 2]; m[3]++; } } for (let y = y0; y < y0 + H; y++) for (let x = x0; x < x0 + H; x++) { const o = (y * S + x) * 4; if (d[o + 3] < 128) { d[o] = m[0] / m[3]; d[o + 1] = m[1] / m[3]; d[o + 2] = m[2] / m[3]; } } }
  const t = RawTexture.CreateRGBATexture(new Uint8Array(d.buffer), S, S, scene, true, true, Texture.TRILINEAR_SAMPLINGMODE); t.name = 'cropAtlas'; t.anisotropicFilteringLevel = 8; t.hasAlpha = true; t.wrapU = t.wrapV = 0; return t;
}
/** Plants sink into the ground at the end of their reach, so nothing pops when a patch is switched off. */
class SinkPlugin extends MaterialPluginBase {
  constructor(m: Material, private eye: { p: Vector3 }, private reach: number, private from = 0) { super(m, 'Sink', 230, { SINK: false }); this._enable(true); }
  override prepareDefines(d: MaterialDefines) { (d as any).SINK = true; }
  override getClassName() { return 'SinkPlugin'; }
  override getUniforms() { return { ubo: [{ name: 'sinkE', size: 4, type: 'vec4' }, { name: 'sinkN', size: 4, type: 'vec4' }], vertex: '#ifdef SINK\nuniform vec4 sinkE; uniform vec4 sinkN;\n#endif' }; }
  override bindForSubMesh(u: UniformBuffer) { u.updateFloat4('sinkE', this.eye.p.x, this.eye.p.y, this.eye.p.z, this.reach); u.updateFloat4('sinkN', this.from, 0, 0, 0); }
  override getCustomCode(type: string) { return type !== 'vertex' ? null : { CUSTOM_VERTEX_UPDATE_WORLDPOS: '#ifdef SINK\n  float sinkD=distance(worldPos.xz,sinkE.xz); worldPos.y-=1.5*smoothstep(sinkE.w*.76,sinkE.w,sinkD)+1.5*(1.-smoothstep(sinkN.x*.78,sinkN.x+.01,sinkD))*step(.5,sinkN.x);\n#endif' }; }
}
export const REACH = { near: 44, mid: 78, far: 118 };
export function cropMaterials(scene: Scene, eye: { p: Vector3 }) {
  const tex = cropTexture(scene), of = (name: keyof typeof REACH) => { const m = toon(scene, 'f1-crop-' + name, '#ffffff', { map: tex, rim: 0.12, rough: 0.96, sss: 0.12, relief: 0 }); m.backFaceCulling = false; new WindPlugin(m, 0.2); new SinkPlugin(m, eye, REACH[name], name === 'far' ? meadowFar() * 0.9 : 0); return m; };
  return { near: of('near'), mid: of('mid'), far: of('far'), dispose() { for (const m of [this.near, this.mid, this.far]) m.dispose(); tex.dispose(); } };
}
type Crop = 'wheat' | 'grass' | 'flower';
const QUAD: Record<Crop, [number, number]> = { wheat: [0, 0.5], grass: [0.5, 0.5], flower: [0, 0] };
/** Crossed cards, one metre high and wide, rooted at the origin. */
export function tuft(kind: Crop, mat: string, planes: number, sway = 0.9): Stamp {
  const s = new Stamp(new Kit('f1-' + kind)), [u, v] = QUAD[kind], e = 0.006, dark = kind === 'wheat' ? 0.66 : 0.7, b: [number, number, number, number] = [dark, dark * 1.02, dark * 0.94, 0], g = kind === 'wheat' ? 0.86 : 1.02, t: [number, number, number, number] = [g, g * 0.99, g * 0.92, sway];
  for (let i = 0; i < planes; i++) { const a = i * Math.PI / planes + 0.2, c = Math.cos(a) * 0.5, q = Math.sin(a) * 0.5; s.kit.card(mat, [[-c, -0.05, -q], [c, -0.05, q], [c, 0.95, q], [-c, 0.95, -q]], [[u + e, v + 0.002], [u + 0.5 - e, v + 0.002], [u + 0.5 - e, v + 0.5 - e], [u + e, v + 0.5 - e]], [0, 1, 0.12], [b, b, t, t]); }
  return s;
}
export function cabbage(): Stamp {
  const s = new Stamp(new Kit('f1-cabbage')), k = s.kit, R = rng(31); k.ball('paint', 0, 0.2, 0, 0.17, 0.16, 0.17, 7, { ink: 0, tint: (_u, v) => mul(hex('#c9dc9a'), 0.7 + v * 0.4) });
  for (let i = 0; i < 9; i++) { const a = i * 2.4, out = i < 5 ? 0.42 : 0.24, up = i < 5 ? 0.17 : 0.3, w = 0.2 + R() * 0.05, dx = Math.sin(a), dz = Math.cos(a), P = (o: number, y: number, q: number): P3 => [dx * o + dz * q, y, dz * o - dx * q], l: [number, number, number, number] = [1.05, 1.1, 0.98, 0.05], d: [number, number, number, number] = [0.66, 0.74, 0.66, 0]; k.card('crop', [P(0.05, 0.03, -w), P(0.05, 0.03, w), P(out, up, w), P(out, up, -w)], [[0.506, 0.006], [0.994, 0.006], [0.994, 0.494], [0.506, 0.494]], [dx * 0.4, 0.9, dz * 0.4], [d, d, l, l]); }
  return s;
}
export function pumpkin(): Stamp {
  const s = new Stamp(new Kit('f1-pumpkin')), k = s.kit; k.surf('gloss', 20, 8, (u, v) => { const a = u * TAU, b = v * Math.PI, r = 0.3 * Math.sin(b) ** 0.8 * (1 + 0.075 * Math.cos(a * 8)); return [Math.sin(a) * r, 0.21 - Math.cos(b) * 0.2 - 0.05 * (1 - Math.sin(b)) * Math.sign(-Math.cos(b)), Math.cos(a) * r]; }, { wrap: true, ink: 0, tint: (u, v) => mul(hex('#f09a3a'), 0.62 + 0.25 * v + 0.16 * Math.cos(u * TAU * 8)) });
  k.rod('wood', [0, 0.36, 0], [0.04, 0.5, 0.02], 0.028, 5, { ink: 0, color: hex('#8d8a4c') }); return s;
}
export function vine(): Stamp { const s = new Stamp(new Kit('f1-vine')), k = s.kit; for (let i = 0; i < 5; i++) { const a = i * 1.3, dx = Math.sin(a), dz = Math.cos(a), o = 0.22 + (i % 3) * 0.13, w = 0.21, y = 0.2 + (i % 2) * 0.08; k.card('crop', [[dx * o - dz * w, y - 0.08, dz * o + dx * w], [dx * o + dz * w, y - 0.08, dz * o - dx * w], [dx * (o + 0.36) + dz * w, y, dz * (o + 0.36) - dx * w], [dx * (o + 0.36) - dz * w, y, dz * (o + 0.36) + dx * w]], [[0.506, 0.006], [0.994, 0.006], [0.994, 0.494], [0.506, 0.494]], [0, 1, 0], [[0.7, 0.76, 0.6, 0], [0.7, 0.76, 0.6, 0], [0.95, 1, 0.8, 0.1], [0.95, 1, 0.8, 0.1]]); } return s; }

// ---------- running water ----------
Effect.ShadersStore['aeBrookVertexShader'] = `precision highp float; attribute vec3 position; attribute vec2 uv; attribute vec4 color; uniform mat4 world,viewProjection; varying vec2 vU; varying vec4 vF; varying vec3 vP; void main(){ vU=uv; vF=color; vP=(world*vec4(position,1.)).xyz; gl_Position=viewProjection*vec4(vP,1.); }`;
Effect.ShadersStore['aeBrookFragmentShader'] = `precision highp float; varying vec2 vU; varying vec4 vF; varying vec3 vP; uniform float uT,uFog; uniform vec3 uCam,uFogC;
float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+1.),f.x),f.y); }
void main(){ float D=vF.x,sp=vF.y,t=mod(uT,600.)*(1.+sp*1.6); vec2 q=vU; float a=ns(vec2(q.x*2.1,q.y*.75-t*.95)),b=ns(vec2(q.x*4.6+7.,q.y*1.5-t*1.5)),c=ns(vec2(q.x*7.+3.,q.y*2.6-t*2.3));
  vec3 V=normalize(uCam-vP); D=max(0.,D+(b-.5)*.03);
  // Clear water: a thin brown-green over the bed, deep olive-blue in the middle, the sky only at a low angle.
  vec3 col=mix(vec3(.34,.36,.22),vec3(.10,.235,.235),smoothstep(.10,.42,D)); float al=mix(.10,.74,smoothstep(.03,.40,D));
  vec3 n=normalize(vec3((a-.5)*.5+(b-.5)*.4+(c-.5)*.2,1.,(b-.5)*.5+(a-.5)*.3)); float fr=pow(1.-max(dot(V,n),0.),4.); vec3 sky=mix(vec3(.50,.63,.72),vec3(.93,.86,.74),clamp(V.y*-1.+.6+(a-.5)*.6,0.,1.)); col=mix(col,sky,clamp(fr*.85,0.,.6)); al=max(al,fr*.75);
  float net=1.-abs(ns(q*vec2(2.6,1.9)+vec2(a,b-uT*.25))*2.-1.); col+=vec3(.42,.38,.22)*pow(net,7.)*smoothstep(.34,.08,D)*.5; al=max(al,pow(net,7.)*smoothstep(.34,.08,D)*.3);
  float edge=smoothstep(.060,.022,D+(c-.5)*.05)*.38,fall=smoothstep(.62-.34*sp,.80-.28*sp,a*.5+b*.3+c*.2)*smoothstep(.22,.75,sp),stone=vF.z*smoothstep(.36,.66,b*.45+c*.35+vF.z*.42); float foam=clamp(max(max(edge,fall),stone),0.,1.);
  col=mix(col,vec3(.93,.95,.90),foam*.9); al=max(al,foam*.88); col+=vec3(1.,.9,.7)*smoothstep(.80,.90,a*.4+b*.35+c*.25)*.45*(1.-foam);
  float d=distance(vP,uCam)*uFog; col=mix(uFogC,col,exp(-d*d)); gl_FragColor=vec4(col,smoothstep(0.,.05,D)*al*vF.w); }`;
/** uv in metres across and along; vertex colour holds depth and how steeply the water drops. */
export function brookMaterial(scene: Scene): ShaderMaterial {
  const m = new ShaderMaterial('f1-brook', scene, 'aeBrook', { attributes: ['position', 'uv', 'color'], uniforms: ['world', 'viewProjection', 'uT', 'uFog', 'uCam', 'uFogC'], needAlphaBlending: true });
  m.setFloat('uT', 0); m.setVector3('uCam', Vector3.Zero()); m.setFloat('uFog', scene.fogDensity); m.setColor3('uFogC', scene.fogColor); m.backFaceCulling = false; m.disableDepthWrite = true; return m;
}

// ---------- stone, wood, trees ----------
/** One length of dry-stone wall, 2.5 m, with a row of stones standing on top. */
export function wallStamp(): Stamp {
  const s = new Stamp(new Kit('f1-farmwall')), k = s.kit, R = rng(77);
  for (let j = 0; j < 4; j++) { let x = -1.28; while (x < 1.2) { const w = 0.3 + R() * 0.36; k.box('stone', x + w / 2, -0.12 + j * 0.23, (R() - 0.5) * 0.06, w * 0.97, 0.235, 0.56 - j * 0.045, { ink: 0, color: mul(mix(C.stoneD, hex('#b9b3a4'), R() * 0.7), 0.74 + R() * 0.28), ry: (R() - 0.5) * 0.08, rz: (R() - 0.5) * 0.05 }); x += w; } }
  for (let i = 0, x = -1.26; i < 5; i++) { const w = [0.54, 0.46, 0.56, 0.44, 0.52][i]; k.box('stone', x + w / 2, 0.79, (R() - 0.5) * 0.03, w * 0.985, 0.11, 0.58, { ink: 0, color: mul(C.stoneD, 0.92 + R() * 0.14), taper: [0.97, 0.9], ry: (R() - 0.5) * 0.05 }); x += w; } return s;
}
export function fenceStamp(): Stamp {
  const s = new Stamp(new Kit('f1-farmfence')), k = s.kit; for (const x of [-1.25, 0]) k.box('wood', x, -0.25, 0, 0.13, 1.45, 0.13, { ink: 0, color: C.woodL, taper: 0.8, rz: x ? 0.03 : -0.02 });
  for (const [y, r] of [[0.32, 0.015], [0.66, -0.02], [0.98, 0.01]]) k.box('wood', 0, y, 0.075, 2.62, 0.11, 0.05, { ink: 0, color: mul(C.woodL, 0.95 + y * 0.1), rz: r }); return s;
}
/** Weathered boulders: layered, split and flat-topped rather than round. */
export function crag(seed: number, tall = 0.8): Stamp {
  const s = new Stamp(new Kit('f1-crag' + seed)), sd = seed * 7.3; s.kit.surf('rock', 24, 14, (u, v) => {
    const a = u * TAU, b = (v - 0.5) * Math.PI, c = Math.cos(b), n: P3 = [Math.sin(a) * c, Math.sin(b), Math.cos(a) * c], q = 1 + n3(n[0] * 1.2 + sd, n[1] * 1.2, n[2] * 1.2) * 0.5 + n3(n[0] * 3.4 + sd, n[1] * 5, n[2] * 3.4) * 0.17, y = n[1] * tall * q, st = 0.24, f = y / st - Math.floor(y / st), yy = (Math.floor(y / st) + smooth(0.25, 0.8, f)) * st, sq = 1 / Math.max(Math.abs(n[0]) + Math.abs(n[2]) * 0.35, Math.abs(n[2]) + Math.abs(n[0]) * 0.35, 0.5) * 0.92;
    return [n[0] * q * sq * (1 + 0.07 * (f - 0.5)), Math.min(yy, tall * 0.92 + n3(n[0] * 3, sd, n[2] * 3) * 0.12), n[2] * q * sq * (1 + 0.07 * (f - 0.5))];
  }, { wrap: true, ink: 0, map: (u, v) => [u * 1.2, v * 0.55], tint: (u, v) => { const m = smooth(0.62, 0.95, v + n3(Math.sin(u * TAU) * 2, v * 3, Math.cos(u * TAU) * 2 + sd) * 0.25); return mul(mix(hex('#d9cbb8'), hex('#a8b070'), m * 0.6), 0.62 + 0.42 * smooth(0.2, 0.75, v)); } }); return s;
}
export function treeStamp(name: string, seed: number, h: number, col: string, dense: number): Stamp { const s = new Stamp(new Kit('f1-' + name)); tree(new Dresser(s.kit, new Halos(), seed), 0, 0.5, 0, h, hex(col), dense); return s; }
export function appleTree(): Stamp { const s = treeStamp('apple', 83, 4.4, '#9dbb62', 0.85), R = rng(12); for (let i = 0; i < 22; i++) { const a = R() * TAU, q = 0.9 + R() * 0.75, y = 2.5 + R() * 1.4; s.kit.ball('gloss', Math.sin(a) * q, y, Math.cos(a) * q, 0.085, 0.085, 0.085, 5, { ink: 0, color: hex(i % 3 ? '#e0523c' : '#f0a848') }); } return s; }
/** A tall column of leaves, as along the lanes of old farm country. */
export function poplar(): Stamp {
  const s = new Stamp(new Kit('f1-poplar')), k = s.kit, R = rng(55), col = hex('#a8c66c'); k.cyl('wood', 0, -0.4, 0, 0.24, 0.07, 9, 8, { ink: 0, color: hex('#a08468') });
  for (let i = 0; i < 9; i++) { const y = 2 + i * 1.12, r = [0.8, 1.15, 1.3, 1.32, 1.25, 1.1, 0.92, 0.7, 0.42][i]; k.ball('paint', 0, y, 0, r * 0.62, 0.85, r * 0.62, 7, { ink: 0, tint: (_u, v) => mul(col, 0.42 + v * 0.16) }); leaves(k, R, (R() - 0.5) * 0.2, y, (R() - 0.5) * 0.2, r, 26, mul(col, 0.86 + i * 0.025 + R() * 0.08), 'leaf', 0.66, 0.5); } return s;
}
export function pineStamp(): Stamp { const s = new Stamp(new Kit('f1-pine2')), k = s.kit; k.cyl('wood', 0, -0.3, 0, 0.25, 0.05, 8.4, 7, { color: C.woodD, ink: 0 }); for (let i = 0; i < 7; i++) { const y = 1.4 + i * 1.03, r = 2.1 * (1 - i / 8.2); k.surf('paint', 14, 3, (u, v) => { const a = u * TAU, q = r * v * (1 + 0.15 * Math.sin(a * 7 + i * 2) * v); return [Math.sin(a) * q, y + 1.5 * (1 - v) - 0.25 * v * v + 0.12 * Math.sin(a * 7 + i * 2 + 1.6) * v, Math.cos(a) * q]; }, { wrap: true, ink: 0, side: [0, 1, 0], tint: (_u, v) => mul(hex('#5f8060'), 0.6 + v * 0.42 + i * 0.03) }); } return s; }
export function bushStamp(): Stamp { const s = new Stamp(new Kit('f1-bush2')); bush(new Dresser(s.kit, new Halos(), 72), 0, 0, 0, 1); return s; }
export function haystack(): Stamp {
  const st = new Stamp(new Kit('f1-rick')), k = st.kit, R = rng(305), s = 1; k.surf('paint', 40, 14, (u, v) => { const a = u * TAU, y = v * 2.95 * s, r = s * (v < 0.42 ? 1.16 + 0.42 * v : 1.34 * Math.sqrt(Math.max(0, 1 - ((v - 0.42) / 0.58) ** 1.7))) + n3(Math.sin(a) * 3, v * 7, Math.cos(a) * 3) * 0.09; return [Math.sin(a) * r, y - 0.2, Math.cos(a) * r]; }, { wrap: true, tint: (u, v) => mul(hex('#d3a04a'), (0.6 + 0.3 * v + 0.2 * n3(Math.sin(u * TAU) * 9, v * 2.5, Math.cos(u * TAU) * 9)) * (0.86 + 0.14 * Math.sin(v * 44 + n3(Math.sin(u * TAU) * 2, 1, Math.cos(u * TAU) * 2)))) }); k.rod('wood', [0, 2.4 * s, 0], [0.05, 3.3 * s, 0.03], 0.04, 5, { color: C.wood });
  // Loose straw: thin blades hanging down the slope, longer round the foot.
  for (let i = 0; i < 620; i++) { const v = i < 130 ? R() * 0.1 : 0.06 + R() * 0.9, a = R() * TAU, y = v * 2.95 * s, r = s * (v < 0.42 ? 1.16 + 0.42 * v : 1.34 * Math.sqrt(1 - ((v - 0.42) / 0.58) ** 1.7)) + 0.05, l = (0.3 + R() * 0.34) * s, w = 0.012 + R() * 0.02, o = 0.02 + R() * R() * 0.12, dx = Math.sin(a), dz = Math.cos(a), sk = (R() - 0.5) * 0.16, t = 0.52 + v * 0.22 + R() * 0.3, c: [number, number, number, number] = [0.9 * t, 0.68 * t, 0.31 * t, 0], up = Math.max(0, v - 0.42) * 0.9;
    const P = (e: number, q: number): P3 => [dx * (r + o * q - up * l * (1 - q)) + dz * (e * w + sk * q), y - 0.12 - l * q * (1 - up * 0.5), dz * (r + o * q - up * l * (1 - q)) - dx * (e * w + sk * q)]; k.card('paint', [P(1, 1), P(-1, 1), P(-1, 0), P(1, 0)], [[0, 0], [1, 0], [1, 1], [0, 1]], [dx * 0.8, 0.6, dz * 0.8], [c, c, c, c]); }
  return st;
}

// ---------- buildings ----------
/** A tower mill: stone foot, gallery, white tower, thatched cap. The sails are a kit of their own. */
export function mill(d: Dresser) {
  const k = d.k; k.lathe('stone', 0, -1.6, 0, [[4, 0], [3.75, 1.6], [3.45, 4.2], [3.6, 4.25], [3.6, 4.5]], 28, { color: C.stone, ao: 0.6 });
  k.lathe('plaster', 0, 2.6, 0, [[3.3, 0], [2.85, 3.2], [2.3, 8.4]], 28, { color: hex('#fff6e2'), ao: 0.86 });
  for (let i = 0; i < 10; i++) { const a = i * TAU / 10 + 0.31; k.rod('wood', [Math.sin(a) * 3.32, 2.8, Math.cos(a) * 3.32], [Math.sin(a) * 2.32, 10.9, Math.cos(a) * 2.32], 0.085, 6, { color: C.wood, ink: 0 }); }
  // gallery
  k.lathe('plank', 0, 4.15, 0, [[3, 0], [4.7, 0], [4.7, 0.14], [3, 0.14]], 28, { color: C.woodL }); for (let i = 0; i < 20; i++) { const a = i * TAU / 20, x = Math.sin(a), z = Math.cos(a); k.box('wood', x * 4.6, 4.2, z * 4.6, 0.09, 1.05, 0.09, { color: C.wood, ink: 0 }); if (i % 2) k.rod('wood', [x * 3.3, 2.9, z * 3.3], [x * 4.55, 4.12, z * 4.55], 0.07, 5, { color: C.wood, ink: 0 }); }
  for (const y of [4.75, 5.2]) k.surf('wood', 40, 4, (u, v) => { const a = u * TAU, b = v * TAU; return [Math.sin(a) * (4.6 + Math.cos(b) * 0.045), y + Math.sin(b) * 0.045, Math.cos(a) * (4.6 + Math.cos(b) * 0.045)]; }, { wrap: true, color: C.wood, ink: 0 });
  k.lathe('wood', 0, 10.8, 0, [[2.45, 0], [2.7, 0.1], [2.7, 0.36], [2.4, 0.4]], 28, { color: C.wood });
  k.surf('roof', 28, 8, (u, v) => { const a = u * TAU, r = 2.85 * Math.pow(Math.max(0, 1 - v), 0.62), w = 1 + 0.12 * Math.cos(a) * (1 - v); return [Math.sin(a) * r, 11.1 + v * 3.1, Math.cos(a) * r * w]; }, { wrap: true, tint: (u, v) => mul(hex('#c98f58'), 0.78 + v * 0.3 + 0.05 * Math.sin(u * TAU * 14)) }); k.cyl('steel', 0, 14.1, 0, 0.09, 0.02, 0.9, 6, { color: C.brass, ink: 0 });
  // door at the back of the walk, windows up the tower, tail pole
  for (const [a, w] of [[2.2, 1.25], [0.2, 0]] as const) k.at(0, 0, 0, a, () => { if (w) { k.box('stone', 0, -0.2, 3.95, 2.1, 0.35, 1.1, { color: C.stone }); k.box('plank', 0, 0.1, 3.72, w, 2.15, 0.2, { color: hex('#6f8f6a') }); for (const s of [-1, 1]) k.box('wood', s * 0.74, 0, 3.74, 0.2, 2.35, 0.32, { color: C.wood }); k.box('wood', 0, 2.3, 3.72, 1.75, 0.22, 0.36, { color: C.wood }); } k.box('plank', 0, 4.3, 2.94, 0.95, 1.8, 0.16, { color: hex('#6f8f6a') }); });
  for (const [a, y, r] of [[-1, 6.6, 2.74], [1.3, 6.2, 2.78], [2.6, 7.2, 2.67], [0.55, 8.8, 2.5], [-2.2, 8.4, 2.54]] as const) k.at(0, 0, 0, a, () => { k.box('lit', 0, y, r, 0.6, 0.85, 0.08, { color: hex('#ffd894'), ink: 0 }); for (const q of [y - 0.1, y + 0.85]) k.box('wood', 0, q, r, 0.86, 0.1, 0.2, { color: C.wood, ink: 0 }); for (const s of [-1, 1]) k.box('wood', s * 0.36, y, r, 0.1, 0.9, 0.17, { color: C.wood, ink: 0 }); });
  k.rod('wood', [0, 11.6, 1.7], [0, 11.75, 4.05], 0.2, 10, { color: C.woodD }); for (const s of [-1, 1]) k.rod('wood', [s * 1.5, 11.6, -1.9], [0, 4.6, -5.4], 0.09, 6, { color: C.wood, ink: 0 });
  sack(d, 3.9, 1.6, 1.1); sack(d, 4.4, 1, 0.95); barrel(d, 3.2, 2.9); d.contact(0, 0, 12, 12, 0, 0.7, 0.08);
}
export const SAIL = { y: 11.75, z: 4.15 };
export function sails(): Kit {
  const k = new Kit('f1-millsails'); for (let i = 0; i < 4; i++) {
    const a = i * TAU / 4, c = Math.cos(a), s = Math.sin(a), P = (r: number, w: number, z = 0): P3 => [c * w - s * r, s * w + c * r, z]; k.rod('wood', P(0, 0), P(8.2, 0), 0.1, 6, { color: C.wood, ink: 0 });
    for (let j = 0; j < 13; j++) k.rod('wood', P(1.5 + j * 0.54, -0.35), P(1.5 + j * 0.54, 1.5), 0.028, 4, { color: C.woodL, ink: 0 }); for (const w of [-0.35, 0.75, 1.5]) k.rod('wood', P(1.5, w), P(8, w), 0.03, 4, { color: C.woodL, ink: 0 });
    for (const e of [-1, 1]) k.surf('paint', 4, 12, (u, v) => { const [x, y] = P(1.55 + v * 6.35, 0.08 + u * 1.38); return [x, y, -0.05 + e * 0.008 + Math.sin(u * 3.1) * 0.16]; }, { side: [0, 0, e], ink: 0, tint: (_u, v) => (v > 0.82 ? hex('#d98068') : hex('#fff3da')) });
  } k.cyl('wood', 0, -0.2, 0, 0.28, 0.28, 0.4, 8, { color: C.woodD, ink: 0 }); return k;
}
/** The big doors, hay loft and side lean-to that turn a timber house into a barn. */
export function barnFront(d: Dresser) {
  const k = d.k, red = hex('#a85a44'); k.at(1.7, 0, 0, 0, () => { k.box('paint', 0, 0.1, 0.02, 3.2, 3, 0.1, { color: hex('#4a2f28'), ink: 0 }); for (const s of [-1, 1]) { k.box('wood', s * 1.75, 0, 0.1, 0.26, 3.2, 0.3, { color: C.wood }); k.at(s * 1.6, 0, 0.14, s * -1.05, () => { k.box('plank', -s * 0.78, 0.12, 0, 1.52, 2.9, 0.09, { color: red }); for (const y of [0.4, 2.5]) k.box('wood', -s * 0.78, y, 0.06, 1.5, 0.16, 0.05, { color: C.cream, ink: 0 }); k.box('wood', -s * 0.78, 0.2, 0.055, 0.15, 2.75, 0.04, { color: C.cream, ink: 0, rz: s * 0.55 }); }); } k.box('wood', 0, 3.1, 0.1, 3.9, 0.26, 0.34, { color: C.wood });
    for (let i = 0; i < 5; i++) k.box('paint', (i % 3 - 1) * 0.85, 0.02 + (i > 2 ? 0.55 : 0), 0.35 - (i > 2 ? 0.15 : 0), 0.82, 0.55, 0.6, { color: GOLD, ry: (i % 2) * 0.1, ao: 0.7 }); });
  for (const [x, y] of [[5.4, 0], [6.3, 0], [5.85, 0.95]] as const) k.at(x, y + 0.5, -2.4 - y * 0.2, 0, () => { k.surf('paint', 16, 1, (u, v) => { const a = u * TAU; return [Math.sin(a) * 0.52, Math.cos(a) * 0.52, (v - 0.5) * 1.1]; }, { wrap: true, color: mul(GOLD, 0.95), ink: 0.004 }); for (const e of [-1, 1]) k.surf('paint', 16, 3, (u, v) => { const a = u * TAU; return [Math.sin(a) * 0.52 * v, Math.cos(a) * 0.52 * v, e * 0.55]; }, { wrap: true, side: [0, 0, e], ink: 0, tint: (_u, v) => mul(GOLD, 0.8 + 0.25 * Math.abs(Math.sin(v * 9))) }); });
}
export function cart(d: Dresser) {
  const k = d.k, wheel = (x: number, z: number) => k.at(x, 0.52, z, 0, () => { k.surf('wood', 18, 4, (u, v) => { const a = u * TAU, b = v * TAU; return [Math.cos(b) * 0.05, Math.sin(a) * (0.48 + Math.sin(b) * 0.05), Math.cos(a) * (0.48 + Math.sin(b) * 0.05)]; }, { wrap: true, color: C.wood }); for (let i = 0; i < 8; i++) { const a = i * TAU / 8; k.rod('wood', [0, 0, 0], [0, Math.sin(a) * 0.46, Math.cos(a) * 0.46], 0.028, 4, { color: C.woodL, ink: 0 }); } k.ball('wood', 0, 0, 0, 0.1, 0.1, 0.1, 6, { ink: 0, color: C.woodD }); });
  for (const x of [-0.78, 0.78]) wheel(x, 0); k.box('plank', 0, 0.62, 0, 1.3, 0.1, 2.3, { color: C.woodL }); for (const x of [-0.66, 0.66]) k.box('plank', x, 0.7, 0, 0.07, 0.42, 2.3, { color: C.woodL, rz: x * -0.2 }); for (const x of [-0.5, 0.5]) k.rod('wood', [x, 0.62, 1.1], [x, 0.2, 2.7], 0.045, 6, { color: C.wood });
  for (let i = 0; i < 11; i++) k.surf('gloss', 12, 6, (u, v) => { const a = u * TAU, b = v * Math.PI, r = 0.24 * Math.sin(b) ** 0.8 * (1 + 0.07 * Math.cos(a * 6)); return [((i * 7) % 5 - 2) * 0.23 + Math.sin(a) * r, 0.92 + (i > 7 ? 0.27 : 0) - Math.cos(b) * 0.17, ((i * 3) % 7 - 3) * 0.27 + Math.cos(a) * r]; }, { wrap: true, ink: 0, tint: (u, v) => mul(hex(i % 4 ? '#f09a3a' : '#e8b860'), 0.66 + 0.3 * v + 0.12 * Math.cos(u * TAU * 6)) }); d.contact(0, 0, 3, 3.6, 0, 0.6, 0.04);
}
export function scarecrow(d: Dresser) {
  const k = d.k, coat = hex('#3f5f78'), coatD = hex('#2f4a60'), trews = hex('#7a4a36'), straw = hex('#e6b95a'), R = d.R; k.at(0, 0, 0, 0, () => {
    k.rod('wood', [0, -0.3, -0.06], [0, 1.9, -0.06], 0.05, 6, { color: C.woodD }); k.rod('wood', [-1.02, 1.5, -0.04], [1.02, 1.56, -0.04], 0.04, 6, { color: C.woodD });
    // patched trousers, an open coat with a belt, and sleeves that hang from the cross-beam
    for (const s of [-1, 1]) k.surf('cloth', 9, 4, (u, v) => { const a = u * TAU, q = 0.115 + 0.025 * v; return [s * (0.17 - 0.05 * v) + Math.sin(a) * q, 0.32 + v * 0.62, Math.cos(a) * q * 0.85]; }, { wrap: true, ink: 0.002, tint: (u, v) => [...mul(s > 0 && v > 0.3 && v < 0.6 && u < 0.4 ? hex('#c9925a') : trews, 0.85 + v * 0.2), (1 - v) * 0.2] });
    k.surf('cloth', 16, 6, (u, v) => { const a = u * TAU, q = [0.31, 0.27, 0.215, 0.205, 0.25, 0.26, 0.12][Math.round(v * 6)], h = v < 0.1 ? 0.05 * Math.sin(a * 5) : 0; return [Math.sin(a) * q * 1.12, 0.72 + v * 0.98 + h, Math.cos(a) * q * 0.72]; }, { wrap: true, ink: 0.002, tint: (u, v) => [...(Math.abs(u) < 0.07 || u > 0.93 ? hex('#e9d7b0') : mul(coat, 0.8 + v * 0.3)), (1 - v) * 0.22] });
    k.surf('paint', 16, 1, (u, v) => { const a = u * TAU; return [Math.sin(a) * 0.245, 1.08 + v * 0.08, Math.cos(a) * 0.165]; }, { wrap: true, ink: 0, color: hex('#c9a15a') });
    for (const s of [-1, 1]) { k.surf('cloth', 10, 4, (u, v) => { const a = u * TAU, q = 0.095 + v * 0.05; return [s * (0.2 + v * 0.62), 1.52 + s * 0.02 - v * 0.03 + Math.cos(a) * q - v * 0.05 * (Math.cos(a) < 0 ? 1 : 0), Math.sin(a) * q]; }, { wrap: true, ink: 0.002, tint: (_u, v) => [...(v > 0.85 ? hex('#c9925a') : mul(coatD, 0.95 + v * 0.2)), v * 0.15] });
      for (let i = 0; i < 9; i++) k.rod('paint', [s * 0.8, 1.5, 0], [s * (0.98 + R() * 0.16), 1.38 + R() * 0.26, (R() - 0.5) * 0.24], 0.012, 4, { ink: 0, color: mul(straw, 0.8 + R() * 0.3) }); for (let i = 0; i < 6; i++) k.rod('paint', [s * 0.17, 0.36, 0], [s * 0.17 + (R() - 0.5) * 0.24, 0.12 + R() * 0.06, (R() - 0.5) * 0.22], 0.012, 4, { ink: 0, color: mul(straw, 0.8 + R() * 0.3) }); }
    // a red neckerchief, a sacking head with stitched eyes and smile, a wide dark hat
    k.surf('cloth', 14, 2, (u, v) => { const a = u * TAU, q = 0.2 - v * 0.07; return [Math.sin(a) * q, 1.62 + v * 0.13, Math.cos(a) * q]; }, { wrap: true, ink: 0, color: hex('#d8402f') }); k.poly('cloth', [[-0.13, 1.66, 0.17], [0.13, 1.66, 0.17], [0.02, 1.38, 0.23]], [0, 0, 1], { color: hex('#c8382a') });
    k.surf('paint', 18, 10, (u, v) => { const a = u * TAU, b = v * Math.PI, q = 0.205 * Math.sin(b) ** 0.75 * (1 + 0.03 * Math.sin(a * 6) * (1 - v)); return [Math.sin(a) * q, 1.94 - Math.cos(b) * 0.235, Math.cos(a) * q * 0.95]; }, { wrap: true, ink: 0.003, tint: (_u, v) => mul(hex('#f0d9a4'), 0.72 + v * 0.34) });
    for (const s of [-1, 1]) for (const t of [-1, 1]) k.box('paint', s * 0.082, 1.965, 0.196, 0.075, 0.018, 0.014, { ink: 0, color: hex('#3a2a26'), rz: t * 0.75 }); for (let i = -3; i <= 3; i++) k.box('paint', i * 0.03, 1.845 + i * i * 0.0045, 0.19 - i * i * 0.0022, 0.012, 0.04, 0.014, { ink: 0, color: hex('#3a2a26') }); k.poly('paint', [[-0.03, 1.9, 0.2], [0.03, 1.9, 0.2], [0, 1.94, 0.235]], [0, 0, 1], { color: hex('#d8844a') });
    k.surf('paint', 22, 5, (u, v) => { const a = u * TAU, [q, y] = [[0.47, 0], [0.24, 0.03], [0.22, 0.05], [0.19, 0.2], [0.1, 0.35], [0, 0.33]][Math.round(v * 5)]; return [Math.sin(a) * q + (v > 0.7 ? 0.05 : 0), 2.07 + y + (v === 0 ? 0.045 * Math.sin(a * 2 + 0.6) : 0), Math.cos(a) * q]; }, { wrap: true, ink: 0.003, tint: (_u, v) => (v > 0.3 && v < 0.5 ? hex('#d8402f') : mul(hex('#6b4a34'), 0.8 + v * 0.4)) });
  }, 1.22);
}
export function bridge(k: Kit, half: number, w: number, deck: (t: number) => number) {
  const n = 26; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n * 2 * half - half, y = deck(t), s = (deck(t + 0.1) - deck(t - 0.1)) / 0.2; k.box('plank', 0, y - 0.1, t, w * 2 + 0.3, 0.1, 2 * half / n * 0.94, { color: mul(C.woodL, 0.86 + ((i * 7) % 5) * 0.045), rx: -Math.atan(s), ink: 0.004 }); }
  for (const e of [-1, 1]) {
    for (let i = 0; i < 12; i++) { const a = -half + i * half / 6, b = a + half / 6, y = (t: number) => deck(clamp(t, -half, half)); k.rod('wood', [e * w, y(a) - 0.2, a], [e * w, y(b) - 0.2, b], 0.13, 6, { color: C.wood }); for (const h of [0.55, 0.95]) k.rod('wood', [e * (w + 0.08), y(a) + h, a], [e * (w + 0.08), y(b) + h, b], 0.05, 6, { color: C.woodL }); if (i % 2 === 0) k.box('wood', e * (w + 0.08), y(a) - 0.35, a, 0.15, 1.45, 0.15, { color: C.wood }); }
    k.box('wood', e * (w + 0.08), deck(half) - 0.35, half, 0.15, 1.45, 0.15, { color: C.wood }); for (const t of [-half + 0.4, half - 0.4]) for (let i = 0; i < 3; i++) k.box('stone', e * (w - 0.3 - i * 0.7), deck(t) - 1.75, t, 0.72, 1.6, 1.1, { color: mul(C.stone, 0.82 + i * 0.05), ry: i * 0.1 });
  }
}

// ---------- animals: body, head and two pairs of legs, so that they can walk and graze ----------
export interface Beast { body: Stamp; head: Stamp; a: Stamp; b: Stamp; /** Where the neck turns. */ neck: [y: number, z: number]; hip: number; graze: number; step: number }
type Ring = [along: number, y: number, halfWidth: number, up: number, down: number];
/** A body through rings: smooth between them, boxier than a circle, darker underneath as an animal's shadow side is. */
function limb(k: Kit, axis: 'z' | 'y', rings: Ring[], nu: number, nv: number, tint: (p: P3, under: number) => RGB, at: [number, number] = [0, 0], square = 0.82, rough = 0) {
  const g = (t: number): number[] => { const q = clamp(t) * (rings.length - 1), i = Math.min(rings.length - 2, q | 0), f = q - i, R = (n: number) => rings[clamp(n, 0, rings.length - 1)]; return rings[0].map((_, j) => { const a = R(i - 1)[j], b = R(i)[j], c = R(i + 1)[j], d = R(i + 2)[j]; return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f); }); };
  k.surf('paint', nu, nv, (u, v) => { const [l, y, w, up, dn] = g(v), a = u * TAU, sx = Math.sin(a), cy = Math.cos(a), bx = Math.sign(sx) * Math.abs(sx) ** square * Math.max(0, w), by = Math.sign(cy) * Math.abs(cy) ** square * (cy > 0 ? up : dn), n = rough ? 1 + Math.abs(n3(sx * 3, l * 7, cy * 3)) * rough : 1; return axis === 'z' ? [at[0] + bx * n, at[1] + y + by * n, l] : [at[0] + bx, l, at[1] + y + by]; }, { wrap: true, ink: 0, tint: (u, _v, p) => tint(p, axis === 'z' ? 0.5 - 0.5 * Math.cos(u * TAU) : 0) });
}
export function sheep(): Beast {
  const S = (n: string) => new Stamp(new Kit('f1-sheep' + n)), body = S('B'), head = S('H'), a = S('L'), b = S('M'), wool = hex('#fff3df'), dark = hex('#4d3f3d'), curl = (p: P3) => 0.9 + 0.2 * n3(p[0] * 7, p[1] * 7, p[2] * 7);
  limb(body.kit, 'z', [[-0.5, 0.66, 0.02, 0.02, 0.02], [-0.45, 0.66, 0.2, 0.2, 0.18], [-0.24, 0.66, 0.31, 0.27, 0.26], [0.08, 0.64, 0.32, 0.27, 0.29], [0.34, 0.68, 0.27, 0.27, 0.27], [0.5, 0.74, 0.17, 0.2, 0.2], [0.56, 0.78, 0.03, 0.04, 0.05]], 22, 18, (p, q) => mul(mix(wool, hex('#a8937c'), q * q * 0.75), curl(p)), [0, 0], 0.95, 0.24); body.kit.ball('paint', 0, 0.62, -0.5, 0.06, 0.13, 0.06, 6, { ink: 0, color: mul(wool, 0.8) });
  limb(head.kit, 'z', [[-0.04, 0.06, 0.09, 0.09, 0.09], [0.08, 0.07, 0.1, 0.085, 0.1], [0.2, 0.03, 0.075, 0.075, 0.075], [0.31, -0.02, 0.052, 0.05, 0.052], [0.345, -0.03, 0.02, 0.02, 0.02]], 14, 10, (_p, q) => mul(dark, 1.1 - q * 0.35)); head.kit.ball('paint', 0, 0.15, 0.03, 0.12, 0.075, 0.12, 9, { ink: 0, tint: (_u, v) => mul(wool, 0.76 + v * 0.26) }, (p) => 1 + Math.abs(n3(p[0] * 4, p[1] * 4, p[2] * 4)) * 0.3);
  for (const s of [-1, 1]) { head.kit.at(s * 0.09, 0.09, 0.05, 0, () => head.kit.surf('paint', 6, 5, (u, v) => { const w = 0.045 * Math.sin(Math.PI * clamp(v * 0.94 + 0.06)) ** 0.7, q = u * TAU; return [s * v * 0.17, -v * v * 0.07 + Math.sin(q) * 0.012, Math.cos(q) * w]; }, { wrap: true, ink: 0, color: dark })); head.kit.ball('paint', s * 0.078, 0.075, 0.17, 0.018, 0.02, 0.022, 6, { ink: 0, color: hex('#e9c46a') }); head.kit.ball('paint', s * 0.09, 0.075, 0.175, 0.009, 0.012, 0.011, 5, { ink: 0, color: hex('#1d1512') }); }
  for (const [k, s] of [[a, 1], [b, -1]] as const) for (const e of [-1, 1]) limb(k.kit, 'y', [[-0.4, 0.02, 0.036, 0.045, 0.036], [-0.35, 0.01, 0.034, 0.04, 0.034], [-0.32, 0, 0.026, 0.028, 0.028], [-0.18, e < 0 ? -0.015 : 0, 0.033, 0.034, 0.036], [-0.04, 0, 0.045, 0.055, 0.055], [0.06, 0, 0.07, 0.08, 0.08]], 8, 9, (p) => (p[1] < -0.345 ? hex('#2b211f') : p[1] > -0.06 ? mul(wool, 0.68) : dark), [s * e * 0.16, e * 0.27]);
  return { body, head, a, b, neck: [0.8, 0.48], hip: 0.4, graze: 0.95, step: 0.5 };
}
export function cow(): Beast {
  const S = (n: string) => new Stamp(new Kit('f1-cow' + n)), body = S('B'), head = S('H'), a = S('L'), b = S('M'), RUST = hex('#a8623a'), DEEP = hex('#7c4228'), CREAM = hex('#f7e8d0'), pink = hex('#dfa493'), hoof = hex('#40302a');
  // Large patches with a clear edge, the shade of the hair following the ribs, dark below.
  const hide = (p: P3, q: number): RGB => { const e = n3(p[0] * 0.55 + 4.2, p[1] * 0.5, p[2] * 0.75 + 1) + n3(p[0] * 5, p[1] * 5, p[2] * 5) * 0.025, c = mix(CREAM, mix(RUST, DEEP, clamp(0.35 + n3(p[0] * 3, p[1] * 1.5, p[2] * 6) * 0.8)), smooth(-0.07, -0.02, e)); return mul(mix(c, hex('#6e4c40'), q * q * 0.6), 0.96 + n3(p[0] * 9, p[1] * 2, p[2] * 14) * 0.08); };
  limb(body.kit, 'z', [[-0.98, 1.08, 0.03, 0.05, 0.06], [-0.94, 1.1, 0.22, 0.25, 0.3], [-0.74, 1.1, 0.35, 0.32, 0.36], [-0.46, 1.08, 0.36, 0.31, 0.38], [-0.08, 1.05, 0.41, 0.3, 0.46], [0.3, 1.06, 0.38, 0.31, 0.42], [0.62, 1.1, 0.31, 0.33, 0.42], [0.84, 1.18, 0.22, 0.27, 0.36], [1.02, 1.28, 0.15, 0.2, 0.25], [1.14, 1.34, 0.12, 0.15, 0.17]], 26, 34, hide);
  for (const s of [-1, 1]) body.kit.ball('paint', s * 0.22, 1.24, -0.7, 0.13, 0.12, 0.17, 9, { ink: 0, tint: (_u, _v, p) => hide([p[0] + s * 0.22, p[1] + 1.24, p[2] - 0.7], 0) }); // hip bones
  body.kit.ball('paint', 0, 0.68, -0.52, 0.17, 0.14, 0.2, 10, { ink: 0, tint: (_u, v) => mul(pink, 0.72 + v * 0.3) }); for (const s of [-1, 1]) for (const z of [-0.6, -0.45]) body.kit.cyl('paint', s * 0.075, 0.5, z, 0.017, 0.026, 0.09, 6, { ink: 0, color: mul(pink, 0.85) });
  body.kit.rod('paint', [0, 1.33, -0.95], [0, 1.18, -1.04], 0.035, 6, { ink: 0, color: RUST }); body.kit.rod('paint', [0, 1.2, -1.035], [0.015, 0.62, -1.05], 0.02, 6, { ink: 0, color: RUST }); body.kit.ball('paint', 0.015, 0.54, -1.05, 0.045, 0.14, 0.045, 7, { ink: 0, color: DEEP });
  const face = (p: P3, q: number): RGB => (p[2] > 0.44 ? mul(pink, 1 - q * 0.3) : mul(mix(CREAM, mix(RUST, DEEP, 0.25), smooth(0.045, 0.075, Math.abs(p[0]) + n3(p[0] * 5, p[1] * 5, p[2] * 5) * 0.02)), 1.02 - q * 0.38));
  limb(head.kit, 'z', [[-0.12, 0.0, 0.1, 0.13, 0.15], [0, 0.06, 0.14, 0.13, 0.17], [0.12, 0.07, 0.145, 0.12, 0.17], [0.26, 0.02, 0.112, 0.105, 0.125], [0.4, -0.05, 0.095, 0.085, 0.09], [0.49, -0.08, 0.108, 0.082, 0.088], [0.55, -0.09, 0.085, 0.06, 0.07], [0.575, -0.095, 0.02, 0.02, 0.02]], 20, 24, face, [0, 0], 0.78);
  for (const s of [-1, 1]) {
    head.kit.surf('paint', 8, 6, (u, v) => { const q = u * TAU, w = 0.075 * Math.sin(Math.PI * clamp(v * 0.93 + 0.07)) ** 0.75; return [s * (0.12 + v * 0.24), 0.1 - v * 0.05 + Math.cos(q) * w, 0.02 - v * 0.03 + Math.sin(q) * 0.02]; }, { wrap: true, ink: 0, tint: (u) => (u < 0.5 ? mul(pink, 0.8) : RUST) });
    head.kit.surf('gloss', 7, 6, (u, v) => { const q = u * TAU, w = 0.032 * (1 - v * 0.82); return [s * (0.09 + 0.15 * Math.sin(v * 1.7)) + Math.cos(q) * w, 0.17 + 0.2 * v * v + Math.sin(q) * w, 0.0 + v * 0.05]; }, { wrap: true, ink: 0, tint: (_u, v) => mix(hex('#efe0bd'), hex('#4b3a32'), smooth(0.6, 0.95, v)) });
    head.kit.ball('paint', s * 0.128, 0.085, 0.165, 0.026, 0.034, 0.042, 8, { ink: 0, color: mul(DEEP, 0.8) }); head.kit.ball('gloss', s * 0.139, 0.088, 0.172, 0.021, 0.025, 0.028, 8, { ink: 0, color: hex('#1a100c') }); head.kit.ball('paint', s * 0.157, 0.1, 0.18, 0.005, 0.006, 0.006, 4, { ink: 0, color: [1.2, 1.2, 1.2] }); head.kit.ball('paint', s * 0.05, -0.065, 0.556, 0.019, 0.015, 0.014, 6, { ink: 0, color: hex('#6b3a34') });
  } head.kit.box('paint', 0, -0.137, 0.5, 0.14, 0.008, 0.1, { ink: 0, color: hex('#7a4640') }); head.kit.ball('paint', 0, 0.2, 0.05, 0.075, 0.045, 0.08, 7, { ink: 0, color: CREAM });
  for (const [k, s] of [[a, 1], [b, -1]] as const) for (const e of [-1, 1]) { const x = s * e * 0.22, back = e < 0; limb(k.kit, 'y', back
    ? [[-0.7, 0.0, 0.06, 0.09, 0.06], [-0.61, -0.01, 0.055, 0.075, 0.06], [-0.55, -0.035, 0.042, 0.045, 0.045], [-0.36, -0.07, 0.042, 0.045, 0.05], [-0.22, -0.09, 0.058, 0.06, 0.08], [-0.05, -0.02, 0.085, 0.12, 0.12], [0.16, 0.02, 0.12, 0.2, 0.19], [0.36, 0.03, 0.09, 0.17, 0.17]]
    : [[-0.7, 0.015, 0.06, 0.09, 0.055], [-0.61, 0, 0.055, 0.075, 0.055], [-0.55, -0.005, 0.043, 0.046, 0.046], [-0.38, 0, 0.044, 0.046, 0.046], [-0.29, 0.012, 0.062, 0.062, 0.055], [-0.12, 0, 0.068, 0.075, 0.075], [0.12, 0, 0.1, 0.13, 0.13], [0.32, 0, 0.08, 0.13, 0.13]], 12, 20, (p) => (p[1] < -0.62 ? hoof : mul(mix(CREAM, RUST, smooth(-0.3, -0.12, p[1] + n3(p[0] * 6, p[1] * 5, p[2] * 6) * 0.12)), 0.8 + 0.2 * smooth(-0.6, 0.1, p[1]))), [x, e * 0.62]); }
  return { body, head, a, b, neck: [1.36, 1.1], hip: 0.7, graze: 1.12, step: 0.6 };
}
export function hen(): Stamp {
  const s = new Stamp(new Kit('f1-farmhen')), h = s.kit; h.ball('paint', 0, 0.27, 0, 0.13, 0.13, 0.19, 9, { ink: 0, tint: (_u, v) => mul([1, 1, 1], 0.72 + v * 0.34) }); h.ball('paint', 0, 0.42, 0.15, 0.062, 0.09, 0.066, 7, { ink: 0 }); h.ball('paint', 0, 0.36, -0.19, 0.05, 0.13, 0.06, 6, { ink: 0, color: [0.62, 0.55, 0.52] });
  h.ball('paint', 0, 0.52, 0.16, 0.014, 0.036, 0.045, 5, { ink: 0, color: hex('#d8443c') }); h.ball('paint', 0, 0.425, 0.225, 0.014, 0.014, 0.034, 5, { ink: 0, color: hex('#f0b04e') }); for (const e of [-1, 1]) h.rod('paint', [e * 0.05, 0.16, 0], [e * 0.055, 0, 0.02], 0.011, 4, { ink: 0, color: hex('#e8a24c') }); return s;
}
