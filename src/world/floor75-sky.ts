import { Color3, Mesh, MeshBuilder, type BaseTexture, type ShaderMaterial, type Vector3 } from '@babylonjs/core';
import { fx, FX_FOG, FX_HEAD } from './flame';
import { Geo, lerp, noise, rng, type Bag, type P } from './floor22geo';

/** Night over the ruins: painted sky with aurora and stars, a sea of mist, and jagged ranges set with dead spires. */
export class Night {
  private sky: ShaderMaterial; private far: ShaderMaterial; private sea: ShaderMaterial; private all: Mesh[]; readonly dome: Mesh;
  /** 0 night .. 1 the first dawn, after the guardian falls. */ dawn = 0;
  constructor(bag: Bag, data: BaseTexture) {
    const scene = bag.stage.scene;
    this.sky = fx(bag, 'sky75', `${FX_HEAD} uniform mat4 world; varying vec3 vD; void main(){ vD=position; gl_Position=viewProjection*vec4(position*.95+uCam,1.); gl_Position.z=gl_Position.w*.99999; }`,
      `precision highp float; varying vec3 vD; uniform sampler2D nz; uniform float uDawn; ${FX_FOG}
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
void main(){ vec3 d=normalize(vD); float y=d.y;
  float n=texture2D(nz,vec2(d.x,d.z)/(abs(y)+.55)*.32+uT*.0012).r, n2=texture2D(nz,vec2(d.z,d.x)/(abs(y)+.4)*.71-uT*.002).b;
  vec3 c=mix(vec3(.085,.165,.285),vec3(.032,.062,.150),smoothstep(0.,.34,y)); c=mix(c,vec3(.014,.024,.070),smoothstep(.28,.95,y));
  c+=vec3(.05,.12,.17)*exp(-abs(y)*9.); c+=vec3(.05,.035,.10)*exp(-pow((dot(d.xz,normalize(vec2(-.8,-.5)))-.75)*2.2,2.))*exp(-abs(y)*3.);
  vec3 g=d*170.; vec3 id=floor(g); float s=h31(id); vec3 f=fract(g)-.5; float star=step(.9925,s)*smoothstep(.34,.0,length(f))*(.35+.65*fract(s*917.))*(.75+.25*sin(uT*(1.+fract(s*77.)*3.)+s*90.)); 
  float cloud=smoothstep(.46,.80,n*.65+n2*.35)*smoothstep(.0,.16,y); c+=vec3(.75,.86,1.)*star*smoothstep(.02,.3,y)*(1.-cloud*.9)*1.1;
  vec3 au=vec3(0.); if(y>.02){ for(int i=0;i<9;i++){ float k=float(i)/8.; vec2 q=d.xz/(y+.16)*(.62+k*.30); vec2 w=q*.105+vec2(uT*.0032,uT*.0014); float a=texture2D(nz,w).r, b=texture2D(nz,q*vec2(.34,.05)+uT*.006).b;
      float ridge=pow(max(1.-abs(a-.52)*7.5,0.),2.2)*(.45+.85*b); au+=mix(vec3(.10,.78,.70),vec3(.46,.24,.98),smoothstep(.1,.9,k))*ridge*(1.-k*.72); } au*=.21*smoothstep(.02,.17,y)*smoothstep(1.,.40,y); }
  c+=au*(1.-cloud*.6)*(1.-uDawn*.85); c=mix(c,c*.72+vec3(.018,.028,.055),cloud*.8);
  vec3 dw=mix(vec3(.93,.60,.36),vec3(.30,.30,.46),smoothstep(0.,.5,y+(n-.5)*.12)); dw=mix(dw,vec3(1.,.80,.56),cloud*.5*smoothstep(.6,.1,y)); c=mix(c,dw,uDawn*.92);
  c=mix(c,mix(uFog.rgb*1.25,c,.35),smoothstep(.03,-.10,y)); gl_FragColor=vec4(c,1.); }`, { uniforms: ['uDawn'], samplers: ['nz'], blend: 'none' }); this.sky.setTexture('nz', data); this.sky.disableDepthWrite = true;
    const dome = this.dome = MeshBuilder.CreateSphere('skyDome', { diameter: 1600, segments: 20, sideOrientation: Mesh.DOUBLESIDE }, scene); dome.material = this.sky; dome.alwaysSelectAsActiveMesh = true; dome.isPickable = false; bag.add(dome);

    // Ranges: folded ridges in three depths. uv.x keeps the depth, so each row fades further into the haze.
    const G = new Geo(), r = rng(751), ridge = (R: number, H: number, n: number, depth: number, seed: number) => {
      // Ridged noise gives arêtes and saddles instead of a row of tents.
      const rg = (x: number, z: number) => 1 - Math.abs(noise(x, z) * 2 - 1), rows = 6;
      const top = (a: number) => { const c = Math.cos(a) * 3, s = Math.sin(a) * 3, b = noise(c * 0.9 + seed, s * 0.9 + seed); return H * (0.16 + 0.62 * b * b + 0.40 * Math.pow(rg(c * 2.3 + seed, s * 2.3), 2.2) + 0.17 * rg(c * 7 + seed, s * 7) + 0.09 * noise(c * 23, s * 23 + seed)); };
      const at = (k: number, row: number): P => { const a = ((k % n) + (row % 2 ? 0.5 : 0)) / n * 6.28319, t = row / rows, c = Math.cos(a), s = Math.sin(a), spur = rg(c * 14 + seed, s * 14) * (1 - t) * 0.10, d = R * (1 + t * 0.20 - spur + (noise(c * 31 + row, s * 31) - 0.5) * 0.035); return [c * d - 60, lerp(-46, top(a), Math.pow(t, 1.5) * (0.86 + 0.14 * rg(c * 19 + row * 3, s * 19)) + (row === rows ? 0.07 : 0)), s * d - 60]; };
      for (let k = 0; k < n; k++) for (let row = 0; row < rows; row++) { const q = [at(k, row), at(k + 1, row), at(k + 1, row + 1), at(k, row + 1)], m: P = [-q[0][0] - 60, 30, -q[0][2] - 60]; for (const t of (k + row) % 2 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 3], [1, 2, 3]]) G.flat(t.map((i) => q[i]), m, t.map((): [number, number] => [depth, 0]), [0.2, 0.25, 0.36]); }
    };
    ridge(600, 215, 240, 0.86, 3); ridge(420, 125, 220, 0.70, 11); ridge(290, 52, 200, 0.5, 23);
    // Dead spires on stacks of rock, some leaning, a few lights still kept in them.
    const spire = (x: number, z: number, h: number, w: number, depth: number, lean: number) => {
      const c: P = [0.16, 0.2, 0.3], uvAll = G.u.length; G.at(x, -46, z, r() * 6, lean, lean * 0.6);
      G.tint([0.17, 0.2, 0.29]).lathe(0, 0, 0, [[w * 3.4, 0], [w * 2.5, 18], [w * 2.0, 32], [w * 1.7, 40], [0, 41]], 7, { flat: true, mod: (a, k) => 0.8 + 0.4 * noise(Math.cos(a) * 2 + x, Math.sin(a) * 2 + k * 3) });
      G.tint([c[0], c[1], c[2]]).lathe(0, 38, 0, [[w, 0], [w * 0.92, h * 0.5], [w * 1.08, h * 0.52], [w * 0.8, h * 0.56], [w * 0.74, h * 0.76], [w * 0.88, h * 0.78], [w * 0.5, h * 0.82], [0, h * 1.35]], 6, { flat: true });
      for (let q = 0; q < 4; q++) { const g = q * 1.5708 + 0.4, X = Math.cos(g) * w * 1.05, Z = Math.sin(g) * w * 1.05, t = h * (0.5 + 0.1 * (q % 2)); G.lathe(X, 38, Z, [[w * 0.26, 0], [w * 0.22, t], [w * 0.3, t + 1], [0, t * 1.32]], 5, { flat: true }); }
      for (let q = 0; q < 5; q++) if (r() < 0.45) { const g = r() * 6.28; G.tint([0, 0, 0]).box(Math.cos(g) * w * 0.9, 38 + h * (0.15 + r() * 0.55), Math.sin(g) * w * 0.9, 1.0, 2.2, 1.0); }
      for (let k = uvAll; k < G.u.length; k += 2) { G.u[k] = depth; G.u[k + 1] = 0; }
    };
    const ring: [number, number, number, number, number][] = []; for (let k = 0; k < 26; k++) { const a = 1.7 + k / 26 * 5.0 + (r() - 0.5) * 0.12, d = 120 + (k * 53 % 140); ring.push([-60 + Math.cos(a) * d, -62 + Math.sin(a) * d, 26 + r() * 46 + d * 0.10, 3.2 + r() * 3.4, 0.2 + (d - 120) / 140 * 0.36]); }
    for (const [x, z, h, w, d] of ring) spire(x, z, h, w, d, r() < 0.25 ? (r() - 0.5) * 0.2 : 0);
    // The great causeway, broken in the middle: what once led pilgrims here.
    for (let k = 0; k < 13; k++) { if (k === 5 || k === 6) continue; const x = -118 - k * 13, z = -96 + k * 9 + Math.sin(k) * 2, u = G.u.length, ry = Math.atan2(-9, -13) + Math.PI / 2; G.at(x, 0, z, ry).tint([0.17, 0.2, 0.29]).box(0, -46, -7.6, 5.5, 46 + 2, 2.6); G.box(0, 0, 0, 5.2, 2.2, 16.2); for (let s = 0; s < 6; s++) { const t = (s + 0.5) / 6 * 2 - 1, y = -7.5 * t * t; G.box(0, y - 0.6, t * 6.6, 4.8, -y + 0.8, 2.4); } if (k % 3 === 0) G.lathe(0, 2.2, -7.6, [[1.1, 0], [0.8, 5], [1.1, 5.4], [0, 10]], 6, { flat: true }); for (let q = u; q < G.u.length; q += 2) { G.u[q] = 0.12 + k * 0.03; G.u[q + 1] = 0; } }
    G.at();
    this.far = fx(bag, 'far75', `${FX_HEAD} attribute vec3 normal; attribute vec4 color; attribute vec2 uv; varying vec3 vP,vN; varying vec4 vC; varying float vZ; void main(){ vP=position; vN=normal; vC=color; vZ=uv.x; gl_Position=viewProjection*vec4(position,1.); }`,
      `precision highp float; varying vec3 vP,vN; varying vec4 vC; varying float vZ; uniform sampler2D nz; uniform float uDawn; ${FX_FOG}
void main(){ vec3 N=normalize(vN); float l=max(dot(N,normalize(vec3(-.45,.60,-.35))),0.), k=texture2D(nz,vP.xz*.004+vP.y*.006).r; vec3 V=normalize(uCam-vP);
  if(vC.b<.01){ float f=.7+.3*sin(uT*2.+vP.x); gl_FragColor=vec4(mix(vec3(.30,.62,.95),vec3(1.,.72,.38),step(.6,fract(vP.x*.37+vP.z*.11)))*f,1.); return; }
  vec3 c=vC.rgb*(.30+.95*l)*(.75+.5*k)+vec3(.10,.17,.27)*pow(1.-abs(dot(N,V)),3.)*.5; c+=vec3(.16,.22,.32)*smoothstep(.45,.9,N.y)*l*smoothstep(20.,120.,vP.y);
  vec3 haze=mix(vec3(.095,.185,.305),vec3(.80,.52,.34),uDawn); c=mix(c,c+vec3(.30,.16,.05),uDawn); float low=exp(-max(vP.y+20.,0.)*.030);
  c=mix(c,haze,clamp(vZ*.95+low*.62+(k-.5)*.14,0.,.97)); gl_FragColor=vec4(c,1.); }`, { attributes: ['normal', 'color', 'uv'], uniforms: ['uDawn'], samplers: ['nz'], blend: 'none' }); this.far.setTexture('nz', data);
    const range = bag.still(G.build('far75', this.far, scene), { receive: false }); range.alwaysSelectAsActiveMesh = true;

    // A sea of mist far below, kept out of the nave's own pit.
    this.sea = fx(bag, 'sea75', `${FX_HEAD} varying vec3 vP; void main(){ vP=position; gl_Position=viewProjection*vec4(position,1.); }`,
      `precision highp float; varying vec3 vP; uniform sampler2D nz; uniform float uDawn; ${FX_FOG}
void main(){ if(length(vP.xz)<37.||(vP.x>-17.&&abs(vP.z+60.)<43.)) discard; vec2 q=vP.xz; float n=texture2D(nz,q*.0062+uT*.0016).r*.6+texture2D(nz,q*.019-uT*.0031).b*.4, m=texture2D(nz,(q+vec2(7.,5.))*.0062+uT*.0016).r*.6+texture2D(nz,(q+vec2(3.,2.))*.019-uT*.0031).b*.4;
  float d=distance(vP,uCam), rel=clamp((n-m)*5.,-1.,1.); vec3 c=mix(vec3(.070,.130,.225),vec3(.125,.220,.340),smoothstep(.30,.74,n))+vec3(.025,.045,.06)*rel; c=mix(c,vec3(.72,.48,.36)*(.6+.6*n),uDawn);
  c=mix(c,mix(vec3(.095,.185,.305),vec3(.80,.52,.34),uDawn),smoothstep(90.,480.,d)); gl_FragColor=vec4(c,smoothstep(.10,.34,n+smoothstep(20.,150.,d)*.5)*.97); }`, { uniforms: ['uDawn'], samplers: ['nz'] }); this.sea.setTexture('nz', data);
    const sea = MeshBuilder.CreateDisc('sea75', { radius: 640, tessellation: 40, sideOrientation: Mesh.DOUBLESIDE }, scene); sea.rotation.x = Math.PI / 2; sea.position.set(-60, -21, -60); sea.bakeCurrentTransformIntoVertices(); sea.material = this.sea; sea.alphaIndex = 1; bag.still(sea, { receive: false }); sea.alwaysSelectAsActiveMesh = true;
    this.all = [dome, range, sea];
  }
  show(on: boolean) { for (const m of this.all) if (m.isEnabled() !== on && m !== this.dome) m.setEnabled(on); }
  /** Indoors, chinks in old masonry should stay dark. */
  veil(on: boolean) { for (const m of this.all) if (m.isVisible === on) m.isVisible = !on; }
  update() { for (const m of [this.sky, this.far, this.sea]) m.setFloat('uDawn', this.dawn); }
}
export const MOON = new Color3(0.62, 0.74, 1);
export type { Vector3 };
