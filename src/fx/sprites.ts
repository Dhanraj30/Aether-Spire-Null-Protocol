import { groundAt } from '../core/height';
import { Camera, Mesh, Scene, ShaderMaterial, Texture, VertexData, Vector3 } from '@babylonjs/core';

/** Sprite looks, all drawn by one shader so every particle in the game is a single draw call. */
export const K = { spark: 0, star: 1, ring: 2, chip: 3, soft: 4, beam: 5, bubble: 6, orb: 7, reticle: 8, dust: 9, cut: 10, glyph: 11, cross: 12, comet: 13, blade: 14, splat: 15, rock: 16, lattice: 17, tongue: 18 } as const;

// Glyph atlas: 8 x 2 cells of digits and marks, then one wide row holding the critical label.
const GLYPHS = '0123456789+,-';
const CELL = 64;
function atlas(scene: Scene): Texture {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256;
  const c = cv.getContext('2d')!;
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  const put = (s: string, x: number, y: number, font: string, w: number) => {
    c.font = font; c.lineWidth = w; c.strokeStyle = '#1d1420'; c.strokeText(s, x, y); c.fillStyle = '#fff'; c.fillText(s, x, y);
  };
  [...GLYPHS].forEach((g, i) => put(g, (i % 8 + 0.5) * CELL, (Math.floor(i / 8) + 0.5) * CELL + 3, `italic 700 54px "Avenir Next Condensed","Arial Narrow",sans-serif`, 9));
  put('CRITICAL', 256, 192, `italic 700 62px "Avenir Next Condensed","Arial Narrow",sans-serif`, 10);
  const t = new Texture('data:fxglyphs', scene, { buffer: cv.toDataURL('image/png'), invertY: false, samplingMode: Texture.TRILINEAR_SAMPLINGMODE } as any);
  t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE;
  return t;
}

const VS = `precision highp float;
attribute vec3 position; attribute vec4 world0; attribute vec4 world1; attribute vec4 world2; attribute vec4 world3;
uniform mat4 viewProjection; uniform vec3 uCam; uniform vec3 uRight; uniform vec3 uUp;
varying vec2 vQ; varying vec4 vC; varying vec4 vP;
void main(){
  vec2 q=position.xy; vec3 c=world0.xyz; float s=world0.w; float al=length(world1.xyz); vec3 p;
  if(al>0.001){ vec3 ax=world1.xyz/al; vec3 sd=cross(ax,uCam-c); sd/=max(length(sd),0.001); p=c+ax*q.y*s*world1.w+sd*q.x*s; }
  else { float a=world3.y, ca=cos(a), sa=sin(a); vec2 r=vec2(q.x*ca-q.y*sa,q.x*sa+q.y*ca); r.x*=world1.w; p=c+(uRight*r.x+uUp*r.y)*s; }
  vQ=q; vC=world2; vP=vec4(world3.x,world3.y,world3.z,world3.w);
  gl_Position=viewProjection*vec4(p,1.0);
  float k=world3.x;
  if(k>10.5&&k<11.5) { p=c; gl_Position=viewProjection*vec4(p,1.0); vec4 o=viewProjection*vec4(p+(uRight*(q.x*world1.w+world3.y)+uUp*q.y)*s,1.0); gl_Position=o; gl_Position.z=-0.96*gl_Position.w; }
  else if(k>0.5&&k<2.5||k>7.5&&k<8.5||k>9.5) gl_Position.z-=0.004*gl_Position.w;
}`;
const FS = `precision highp float;
varying vec2 vQ; varying vec4 vC; varying vec4 vP; uniform sampler2D uAtlas;
void main(){
  float k=vP.x, gain=vP.z, e=vP.w; vec2 q=clamp(vQ,-1.0,1.0); float r=length(q); float a=0.0; float core=0.0; float opa=0.35;
  if(k<0.5){ float w=1.0-abs(q.x); float t=1.0-abs(q.y); float taper=smoothstep(0.0,0.9,t); a=smoothstep(1.0-taper,1.0,w*1.02)*taper; core=smoothstep(0.55,1.0,w)*t; opa=0.6; }
  else if(k<1.5){ float s1=max(0.0,1.0-abs(q.x)*14.0*(0.25+abs(q.y)))*max(0.0,1.0-abs(q.y)); float s2=max(0.0,1.0-abs(q.y)*14.0*(0.25+abs(q.x)))*max(0.0,1.0-abs(q.x));
    vec2 d=vec2(q.x+q.y,q.x-q.y)*0.95; float s3=max(0.0,1.0-abs(d.x)*18.0*(0.3+abs(d.y)))*max(0.0,1.0-abs(d.y)*1.5)+max(0.0,1.0-abs(d.y)*18.0*(0.3+abs(d.x)))*max(0.0,1.0-abs(d.x)*1.5);
    a=clamp(s1+s2+s3*0.6+pow(max(0.0,1.0-r),4.0)*1.3,0.0,1.0); core=a*a; opa=0.7; }
  else if(k<2.5){ float w=mix(0.16,0.03,e); float d=abs(r-(0.95-w)); a=smoothstep(w,0.0,d)+0.16*smoothstep(0.2,0.95,r)*step(r,0.95-w); core=smoothstep(w*0.45,0.0,d); opa=0.5; }
  else if(k<3.5){ float d=abs(q.x)*1.5+abs(q.y); a=step(d,0.95)*(0.5+0.4*step(q.x,0.0)+0.2*q.y); core=smoothstep(0.7,0.95,d)*step(d,0.95); opa=0.85; }
  else if(k<4.5){ a=pow(max(0.0,1.0-r),2.2); opa=0.25; }
  else if(k<5.5){ float x=abs(q.x); float y=q.y*0.5+0.5; float fall=smoothstep(0.0,0.05,y)*pow(1.0-y,1.4); a=(pow(max(0.0,1.0-x),1.6)*0.55+smoothstep(0.22,0.0,x)*0.8+0.35*smoothstep(0.06,0.0,abs(x-0.72)))*fall; core=smoothstep(0.2,0.0,x)*fall; opa=0.4; }
  else if(k<6.5){ float rim=pow(clamp(r,0.0,1.0),7.0)*step(r,1.0)*smoothstep(1.0,0.965,r); a=rim+0.10*step(r,0.98); core=smoothstep(0.90,0.97,r)*smoothstep(1.0,0.97,r); opa=0.4; }
  else if(k<7.5){ float b=smoothstep(0.62,0.5,r); a=max(b,pow(max(0.0,1.0-r),1.7)); core=smoothstep(0.55,0.05,length(q-vec2(-0.12,0.14))); opa=0.85; }
  else if(k<8.5){ float ring=smoothstep(0.035,0.0,abs(r-0.72)); float an=atan(q.y,q.x); float seg=step(0.28,abs(fract(an/1.5708+0.5)-0.5)*1.0+0.03); vec2 d=abs(q); float m=min(abs(d.x-0.0)+abs(d.y-0.86),abs(d.y)+abs(d.x-0.86)); float tri=smoothstep(0.12,0.09,m); a=clamp(ring*seg+tri,0.0,1.0); core=tri; opa=0.9; }
  else if(k<9.5){ float n=sin(q.x*5.0+vP.w*9.0)*sin(q.y*6.0+vP.w*17.0)*0.18; a=smoothstep(1.0,0.25,r+n)*0.6; gain=1.0; opa=1.0; }
  else if(k<10.5){ float t=1.0-abs(q.y); float w=abs(q.x)/max(0.001,pow(t,0.75)); a=smoothstep(1.0,0.0,w); core=smoothstep(0.42,0.15,w); opa=0.7; }
  else if(k<11.5){ vec2 uv; if(e<20.0){ vec2 cell=vec2(mod(e,8.0),floor(e/8.0)); uv=vec2((cell.x+q.x*0.5+0.5)/8.0,(cell.y+0.5-q.y*0.5)*0.25); } else uv=vec2(q.x*0.5+0.5,0.75-q.y*0.125);
    vec4 t=texture2D(uAtlas,uv); float A=t.a*vC.a; if(A<0.01) discard; vec3 col=mix(vec3(0.11,0.07,0.12),vC.rgb*mix(0.86,1.12,q.y*0.5+0.5),t.r); gl_FragColor=vec4(col*A,A); return; }
  else if(k>14.5){ vec3 c; float al; float w=0.03+fwidth(r);
    if(k<15.5){ // a blob of paint with arms and loose drops
      float an=atan(q.y,q.x), z=vP.y*3.0; float R=0.40+0.10*sin(an*2.0+z)+0.06*sin(an*5.0-z*2.3)+0.38*pow(max(0.0,sin(an+z*1.7)),20.0)+0.26*pow(max(0.0,sin(an*2.0-z*2.9)),16.0)+0.10*pow(max(0.0,sin(an*3.0+z*4.1)),9.0); R*=1.0-0.35*e; al=smoothstep(R+w,R-w,r); for(int i=0;i<3;i++){ float b=z*1.9+float(i)*2.3; al=max(al,smoothstep(0.07+w,0.07-w,length(q-vec2(cos(b),sin(b))*(0.68+0.1*sin(b*5.0))))); } c=vC.rgb*mix(0.55,1.15,step(r,R*0.72)); }
    else if(k<16.5){ // broken stone: two flat faces and a hot rim
      float m=max(max(dot(q,vec2(0.97,0.26)),dot(q,vec2(-0.42,0.91))),max(max(dot(q,vec2(-0.99,-0.10))*1.9,dot(q,vec2(-0.45,-0.89))),dot(q,vec2(0.92,-0.39))*1.45)); al=smoothstep(0.72+w,0.72-w,m); c=mix(vec3(0.07,0.045,0.06),vec3(0.34,0.24,0.22),step(0.0,q.x*0.8+q.y-0.1)); c=mix(c,vC.rgb*1.2,smoothstep(0.58,0.68,m)*(1.0-e)); }
    else if(k<17.5){ // a great blade of light over the real one: crossed lines in a hot frame
      float y=q.y*0.5+0.5, x=abs(q.x), A=max(e,1.0); float ww=y<0.10?0.30:(y<0.22?mix(0.95,0.60,(y-0.10)/0.12):(y<0.62?0.56:(y<0.68?mix(0.56,0.86,(y-0.62)/0.06):0.86*(1.0-(y-0.68)/0.32)))); float f=fwidth(q.x)+0.02; float in_=smoothstep(ww+f,ww-f,x); float gr=min(abs(fract((q.x*0.9+q.y*A)*0.62)-0.5),abs(fract((q.x*0.9-q.y*A)*0.62)-0.5)); float ln=max(smoothstep(0.10,0.04,gr),smoothstep(ww-0.24,ww-0.13,x));
      c=mix(mix(vec3(0.75,0.03,0.05),vec3(1.0,0.45,0.05),y),vec3(1.0,0.86,0.42)*1.7,ln); al=in_*(0.62+0.38*ln); float halo=pow(max(0.0,1.0-max(0.0,x-ww)/0.35),3.0)*(1.0-in_)*smoothstep(1.0,0.9,y)*0.35; al*=vC.a; halo*=vC.a; if(al+halo<0.01) discard; gl_FragColor=vec4(c*al*gain+vC.rgb*halo*gain,al*0.9+halo*0.2); return; }
    else { // a tongue of fire, root at -y
      float y=q.y*0.5+0.5; float cx=0.34*sin(y*3.4+vP.y)*y, ww=0.55*pow(max(0.0,1.0-y),0.8)*smoothstep(0.0,0.16,y)*(1.0-0.5*e), x=abs(q.x-cx); float f=fwidth(q.x)+0.02; al=smoothstep(ww+f,ww-f,x); c=mix(vC.rgb,vec3(1.0,0.80,0.45)*1.4,smoothstep(ww*0.5+f,ww*0.5-f,x)*step(y,0.66)); }
    al*=min(1.0,vC.a); if(al<0.02) discard; gl_FragColor=vec4(c*al*gain,al*0.94); return; }
  else if(k<13.5&&k>12.5){ // meteor: white head at +y, streaming tail
    float y=q.y*0.5+0.5; float w=mix(0.10,0.85,pow(y,1.6))*sqrt(max(0.0,1.0-pow(y,14.0))); float n=0.6+0.4*sin(q.x*23.0+vP.y*9.0+sin(q.y*9.0+e*20.0))*sin(q.x*11.0-q.y*4.0); float x=abs(q.x)/max(w,0.001); float f=pow(max(0.0,1.0-x),1.3); a=f*n*pow(y,1.3)+smoothstep(0.35,0.0,x)*pow(y,2.0); core=smoothstep(0.45,0.0,x)*pow(y,3.0); opa=0.4; }
  else if(k>13.5){ float x=abs(q.x), y=abs(q.y); float en=smoothstep(1.0,0.7,y); a=(pow(max(0.0,1.0-x),3.0)*0.75+smoothstep(0.16,0.0,x)*0.5)*en; core=smoothstep(0.2,0.0,x)*en*0.7; opa=0.2; }
  else { // four long crescents crossing at the centre: the partner parry
    float x=0.0; for(int i=0;i<2;i++){ vec2 d=i==0?vec2(q.x+q.y,q.x-q.y)*0.7071:vec2(q.x-q.y,q.x+q.y)*0.7071; float bow=d.x-0.22*(1.0-d.y*d.y)+0.22; float w=0.075*max(0.0,1.0-abs(d.y)); x+=smoothstep(w,0.0,abs(bow)); }
    a=clamp(x+pow(max(0.0,1.0-r),5.0),0.0,1.0); core=a*a; opa=0.7; }
  a*=vC.a; if(a<0.004) discard;
  vec3 col=mix(vC.rgb,vec3(1.0),clamp(core,0.0,1.0)*0.85);
  gl_FragColor=vec4(col*a*gain,a*opa);
}`;

/** While on, idle meshes draw one zero-size instance so every shader compiles before the first fight. */
export const warm = { on: true };
const S = 26; // floats per simulated sprite
export interface Spawn {
  k: number; x: number; y: number; z: number; vx?: number; vy?: number; vz?: number; life: number; delay?: number;
  s0: number; s1?: number; stretch?: number; r: number; g: number; b: number; a?: number; rot?: number; spin?: number;
  grav?: number; drag?: number; gain?: number; p?: number; ax?: number; ay?: number; az?: number; bounce?: boolean; pop?: boolean;
}
/** Pooled billboards. Spawned sprites are simulated; draw() adds one for this frame only. */
export class Sprites {
  readonly mesh: Mesh; private mat: ShaderMaterial; private tex: Texture;
  private d: Float32Array; private n = 0; private out: Float32Array; private m = 0;
  private right = new Vector3(); private up = new Vector3();
  limit: number;
  constructor(scene: Scene, private cap = 1600, private extra = 200) {
    this.limit = cap; this.d = new Float32Array(cap * S); this.out = new Float32Array((cap + extra) * 16);
    this.tex = atlas(scene);
    const m = this.mat = new ShaderMaterial('fxSprites', scene, { vertexSource: VS, fragmentSource: FS }, { attributes: ['position'], uniforms: ['viewProjection', 'uCam', 'uRight', 'uUp'], samplers: ['uAtlas'], needAlphaBlending: true });
    m.alphaMode = 7; m.backFaceCulling = false; m.disableDepthWrite = true; m.setTexture('uAtlas', this.tex);
    this.mesh = fxMesh('fxSprites', scene, [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], [0, 1, 2, 0, 2, 3], m, 4);
    this.mesh.thinInstanceSetBuffer('matrix', this.out, 16, false); this.mesh.setEnabled(false);
  }
  spawn(o: Spawn): void {
    if (this.n >= this.limit) return;
    const d = this.d, i = this.n++ * S;
    d[i] = o.x; d[i + 1] = o.y + groundAt(o.x, o.z); d[i + 2] = o.z; d[i + 3] = o.vx ?? 0; d[i + 4] = o.vy ?? 0; d[i + 5] = o.vz ?? 0;
    d[i + 6] = -(o.delay ?? 0); d[i + 7] = o.life; d[i + 8] = o.s0; d[i + 9] = o.s1 ?? o.s0; d[i + 10] = o.stretch ?? 1;
    d[i + 11] = o.r; d[i + 12] = o.g; d[i + 13] = o.b; d[i + 14] = o.a ?? 1; d[i + 15] = o.k; d[i + 16] = o.rot ?? 0; d[i + 17] = o.spin ?? 0;
    d[i + 18] = o.grav ?? 0; d[i + 19] = o.drag ?? 0; d[i + 20] = o.gain ?? 1.4; d[i + 21] = o.p ?? -1;
    d[i + 22] = o.ax ?? 0; d[i + 23] = o.ay ?? 0; d[i + 24] = o.az ?? 0; d[i + 25] = (o.bounce ? 1 : 0) + (o.pop ? 2 : 0);
  }
  /** Heights are above the ground, here and in spawn(). */
  draw(k: number, x: number, y: number, z: number, s: number, r: number, g: number, b: number, a: number, gain = 1.4, rot = 0, p = 0, stretch = 1): void { this.raw(k, x, y + groundAt(x, z), z, s, r, g, b, a, gain, rot, p, stretch); }
  /** A streak between two world points, for this frame only. */
  line(k: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, w: number, r: number, g: number, b: number, a: number, gain = 1.2, shape = 0): void { const l = Math.hypot(bx - ax, by - ay, bz - az) || 0.01; this.raw(k, (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, w, r, g, b, a, gain, 0, shape ? l / (2 * w) : 0, l / (2 * w), bx - ax, by - ay, bz - az); }
  private raw(k: number, x: number, y: number, z: number, s: number, r: number, g: number, b: number, a: number, gain = 1.4, rot = 0, p = 0, stretch = 1, ax = 0, ay = 0, az = 0): void {
    if (this.m >= this.cap + this.extra) return;
    const o = this.out, j = this.m++ * 16;
    o[j] = x; o[j + 1] = y; o[j + 2] = z; o[j + 3] = s; o[j + 4] = ax; o[j + 5] = ay; o[j + 6] = az; o[j + 7] = stretch;
    o[j + 8] = r; o[j + 9] = g; o[j + 10] = b; o[j + 11] = a; o[j + 12] = k; o[j + 13] = rot; o[j + 14] = gain; o[j + 15] = p;
  }
  begin(): void { this.m = 0; }
  end(dt: number, cam: Camera): void {
    const d = this.d;
    for (let q = 0; q < this.n;) {
      const i = q * S; const t = (d[i + 6] += dt); const life = d[i + 7];
      if (t >= life) { this.n--; if (q !== this.n) d.copyWithin(i, this.n * S, this.n * S + S); continue; }
      q++; if (t < 0) continue;
      const dr = Math.max(0, 1 - d[i + 19] * dt); d[i + 3] *= dr; d[i + 4] = d[i + 4] * dr - d[i + 18] * dt; d[i + 5] *= dr;
      d[i] += d[i + 3] * dt; d[i + 1] += d[i + 4] * dt; d[i + 2] += d[i + 5] * dt; d[i + 16] += d[i + 17] * dt;
      const fl = d[i + 25];
      const low = fl & 1 && d[i + 4] < 0 ? groundAt(d[i], d[i + 2]) + 0.03 : -1e9;
      if (d[i + 1] < low) { d[i + 1] = low; d[i + 4] *= -0.35; d[i + 3] *= 0.6; d[i + 5] *= 0.6; }
      const u = t / life, k = d[i + 15]; const ease = 1 - (1 - u) * (1 - u) * (1 - u);
      let s = d[i + 8] + (d[i + 9] - d[i + 8]) * ease;
      let a = d[i + 14] * (u < 0.55 ? 1 : 1 - (u - 0.55) / 0.45);
      if (fl & 2) { s *= u < 0.12 ? 1.7 - 5.8 * u : 1; a = d[i + 14] * Math.min(1, (1 - u) * 3.5); }
      let ax = d[i + 22], ay = d[i + 23], az = d[i + 24];
      if ((k === K.spark || k === K.comet || k === K.tongue) && !ax && !ay && !az) { ax = d[i + 3]; ay = d[i + 4]; az = d[i + 5]; }
      this.raw(k, d[i], d[i + 1], d[i + 2], s, d[i + 11], d[i + 12], d[i + 13], a, d[i + 20], d[i + 16], d[i + 21] < 0 ? u : d[i + 21], d[i + 10], ax, ay, az);
    }
    const on = this.m > 0 || warm.on; if (this.mesh.isEnabled(false) !== on) this.mesh.setEnabled(on);
    if (!on) return;
    cam.getDirectionToRef(Vector3.RightReadOnly, this.right); cam.getDirectionToRef(Vector3.UpReadOnly, this.up);
    this.mat.setVector3('uCam', cam.globalPosition); this.mat.setVector3('uRight', this.right); this.mat.setVector3('uUp', this.up);
    this.mesh.thinInstanceCount = Math.max(1, this.m); this.mesh.thinInstanceBufferUpdated('matrix');
  }
  /** Floating number built from atlas glyphs. */
  number(x: number, y: number, z: number, value: number, size: number, r: number, g: number, b: number, crit: boolean, prefix = ''): void {
    const str = prefix + String(Math.max(1, Math.round(value))); const step = 0.98; const life = crit ? 1.05 : 0.8;
    const o: Spawn = { k: K.glyph, x, y, z, vy: 1.5, drag: 2.2, life, s0: size, r, g, b, pop: true, gain: 1 };
    for (let i = 0; i < str.length; i++) { o.rot = (i - (str.length - 1) / 2) * step; o.p = GLYPHS.indexOf(str[i]); this.spawn(o); }
    if (crit) { o.s0 = size * 0.5; o.y = y + size * 1.35; o.rot = 0; o.p = 20; o.stretch = 4; o.r = 1; o.g = 0.76; o.b = 0.36; this.spawn(o); }
  }
  dispose(): void { this.mesh.dispose(); this.mat.dispose(); this.tex.dispose(); }
}
export function fxMesh(name: string, scene: Scene, pos: number[] | Float32Array, idx: number[] | Uint32Array, mat: ShaderMaterial, order: number): Mesh {
  const m = new Mesh(name, scene); const vd = new VertexData(); vd.positions = pos; vd.indices = idx; vd.applyToMesh(m, true);
  m.material = mat; m.isPickable = false; m.alwaysSelectAsActiveMesh = true; m.doNotSyncBoundingInfo = true;
  m.renderingGroupId = 1; m.alphaIndex = order; // group 1: after water and clouds, sharing the scene depth
  return m;
}
