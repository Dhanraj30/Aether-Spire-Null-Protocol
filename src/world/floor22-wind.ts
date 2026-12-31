import { Color3, MaterialDefines, MaterialPluginBase, Mesh, ShaderMaterial, UniformBuffer, VertexData, type BaseTexture, type Material } from '@babylonjs/core';
import { fx, FX_FOG, FX_HEAD, type Mood } from './flame';
import type { Bag } from './floor22geo';

/**
 * One wind for the whole floor. Gust fronts cross the land at about 7 m/s; everything that moves samples the same field,
 * so a gust can be watched running over the grass, through the branches and into the smoke.
 */
export const WIND = { x: -0.86, z: -0.51 };
export const GUST = `
float gust22(vec2 p,float t){ vec2 W=vec2(${WIND.x},${WIND.z}),Q=vec2(-W.y,W.x); float a=dot(p,W),b=dot(p,Q);
  float front=smoothstep(-.35,1.,sin(a*.085-t*.62+1.4*sin(b*.05+t*.11)+.7*sin(b*.115-a*.04)));
  float puff=.5+.5*sin(a*.42-t*2.9+1.3*sin(b*.31+t*.4)); return .16+front*(.34+.5*puff); }`;
/** The same field on the CPU, for the drifting leaves and the ambience. */
export function gustAt(x: number, z: number, t: number): number {
  const a = x * WIND.x + z * WIND.z, b = -x * WIND.z + z * WIND.x, s = Math.sin(a * 0.085 - t * 0.62 + 1.4 * Math.sin(b * 0.05 + t * 0.11) + 0.7 * Math.sin(b * 0.115 - a * 0.04)), q = Math.max(0, Math.min(1, (s + 0.35) / 1.35));
  return 0.16 + q * q * (3 - 2 * q) * (0.34 + 0.5 * (0.5 + 0.5 * Math.sin(a * 0.42 - t * 2.9 + 1.3 * Math.sin(b * 0.31 + t * 0.4))));
}

export interface Sway {
  /** Lean in metres per metre of height squared at full gust. */ lean: number;
  /** Up and down swing of branches per metre from the trunk. */ branch: number;
  /** Fast shiver of leaves, metres. */ flutter: number;
  /** Natural frequency: about 1 for tall trees, 5 for grass. */ freq: number;
  /** How much a passing gust brightens the plant: this is what makes the waves visible. */ sheen?: number;
  /** Hangs from its origin and swings as one piece; lean is then the angle at full gust. */ hang?: boolean;
}
/** Wind for thin-instanced plants (the instance origin is the root) and, with hang, for things on a string. */
export class GustPlugin extends MaterialPluginBase {
  constructor(m: Material, private mood: Mood, private s: Sway) { super(m, 'Gust22', 220, { GUST22: false }); this._enable(true); }
  override prepareDefines(d: MaterialDefines) { (d as any).GUST22 = true; }
  override getClassName() { return 'GustPlugin22'; }
  override getUniforms() { return { ubo: [{ name: 'gustA', size: 4, type: 'vec4' }, { name: 'gustB', size: 4, type: 'vec4' }], vertex: '#ifdef GUST22\nuniform vec4 gustA; uniform vec4 gustB;\n#endif' }; }
  override bindForSubMesh(u: UniformBuffer) { const s = this.s; u.updateFloat4('gustA', this.mood.time, s.lean, s.branch, s.flutter); u.updateFloat4('gustB', s.freq, s.sheen ?? 0, s.hang ? 1 : 0, 0); }
  override getCustomCode(type: string): Record<string, string> | null {
    return type === 'vertex' ? {
      CUSTOM_VERTEX_DEFINITIONS: `#ifdef GUST22\nvarying float vGust;${GUST}\n#endif`,
      CUSTOM_VERTEX_UPDATE_WORLDPOS: `
#ifdef GUST22
  { vec3 o=finalWorld[3].xyz; float h=worldPos.y-o.y, t=gustA.x, ph=dot(o.xz,vec2(2.31,1.73)); vec2 W=vec2(${WIND.x},${WIND.z});
  float g=gust22(o.xz,t), gl=gust22(worldPos.xz,t); vec2 arm=worldPos.xz-o.xz; float r=length(arm), ang=r>.01?atan(arm.y,arm.x):0.;
  if(gustB.z>.5){ float q=gustA.y*(g+.45*sin(t*gustB.x+ph)*(.3+g)),q2=gustA.y*.4*sin(t*gustB.x*1.13+ph*2.)*(.3+g); worldPos.y=o.y+h*cos(q)+dot(arm,W)*sin(q); worldPos.xz+=-h*(W*sin(q)+vec2(-W.y,W.x)*q2); vGust=0.; } else {
  float b=gustA.y*h*h*(g*(1.+.38*sin(t*gustB.x+ph))+.16*sin(t*gustB.x*.63+ph*1.7));
  worldPos.xz+=W*b+vec2(-W.y,W.x)*b*.28*sin(t*gustB.x*.81+ph*.6); worldPos.y-=b*b/(2.*abs(h)+1.);
  float sw=sin(t*2.1+ang*3.+h*.85+ph)*(.22+gl)+.35*sin(t*3.7+ang*5.+h*1.9)*gl; worldPos.y+=gustA.z*r*(sw-gl*.45); worldPos.xz+=W*(gustA.z*r*.8*(gl+.4*sw));
  worldPos.xyz+=vec3(.6,1.,.5)*gustA.w*sin(t*8.5+dot(worldPos.xyz,vec3(3.1,2.3,2.7)))*gl*min(r+abs(h)*.4,1.5);
  vGust=(gl-.35)*gustB.y*clamp(abs(h)*2.,0.,1.); } }
#endif` } : {
      CUSTOM_FRAGMENT_DEFINITIONS: '#ifdef GUST22\nvarying float vGust;\n#endif',
      CUSTOM_FRAGMENT_BEFORE_FOG: '#ifdef GUST22\ncolor.rgb*=1.+vGust*vec3(1.,1.02,.8);\n#endif',
    };
  }
}
/** Cloth, nets, pennants: the 'flap' attribute says how far each vertex is from where it is held (0 = fixed). */
export class FlapPlugin extends MaterialPluginBase {
  constructor(m: Material, private mood: Mood) { super(m, 'Flap22', 221, { FLAP22: false }); this._enable(true); }
  override prepareDefines(d: MaterialDefines) { (d as any).FLAP22 = true; }
  override getClassName() { return 'FlapPlugin22'; }
  override getAttributes(a: string[]) { a.push('flap'); }
  override getUniforms() { return { ubo: [{ name: 'flapT', size: 1, type: 'float' }], vertex: '#ifdef FLAP22\nuniform float flapT;\n#endif' }; }
  override bindForSubMesh(u: UniformBuffer) { u.updateFloat('flapT', this.mood.time); }
  override getCustomCode(type: string): Record<string, string> | null {
    return type !== 'vertex' ? null : {
      CUSTOM_VERTEX_DEFINITIONS: `#ifdef FLAP22\nattribute float flap;${GUST}\n#endif`,
      CUSTOM_VERTEX_UPDATE_WORLDPOS: `
#ifdef FLAP22
  { float g=gust22(worldPos.xz,flapT), w=dot(worldPos.xz,vec2(1.9,2.3)); worldPos.xz+=vec2(${WIND.x},${WIND.z})*flap*(g*.42+(.10+.22*g)*sin(flapT*3.+g*2.4-flap*2.6+w)); worldPos.y+=flap*g*(.12+.08*sin(flapT*5.1+w*1.7)); }
#endif` };
  }
}

/** Leaves and pine needles carried past the camera. They speed up and lift when a gust goes by. */
export class Drift {
  private mat: ShaderMaterial; private ox = 0; private oy = 0; private oz = 0; amount = 1; floor = 0; private v = { x: 0, y: 0, z: 0, w: 0 };
  constructor(bag: Bag, n: number) {
    const p: number[] = [], u: number[] = [], ix: number[] = []; let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < n; k++) { const a = r(), b = r(), c = r(); for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(a, b, c); u.push(x, y); } ix.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3); }
    this.mat = fx(bag, 'drift22', `${FX_HEAD} attribute vec2 uv; uniform vec4 uOff; varying vec2 vU; varying float vA,vK,vL;
void main(){ vec3 s=position,B=vec3(30.,9.,30.); float ph=s.x*61.+s.z*37.; vec3 q=s*vec3(1.,1.,1.)+vec3(uOff.x+sin(uT*.9+ph)*.6,uOff.y*(.6+s.y*.8)+sin(uT*1.3+ph*2.)*.18,uOff.z+cos(uT*.7+ph)*.6)/B; q.xz-=uCam.xz/B.xz; q=fract(q);
  vec3 p=vec3((q.x-.5)*B.x+uCam.x,uOff.w+q.y*B.y,(q.z-.5)*B.z+uCam.z); vK=fract(s.y*13.7); float d=distance(p,uCam);
  float a=uT*(1.4+s.x*2.6)+ph,b=uT*(1.9+s.z*2.)+ph*1.3; vec3 X=vec3(cos(a),sin(a)*sin(b)*.6,sin(a)),Y=normalize(cross(X,vec3(sin(b),cos(b),.35)));
  float ndl=step(.55,vK); vec2 sz=mix(vec2(.012,.085),vec2(.055,.075),ndl)*(.75+fract(s.x*29.)*.6); p+=X*uv.x*sz.x+Y*uv.y*sz.y; vL=.65+.35*abs(normalize(cross(X,Y)).y);
  vU=uv; vA=smoothstep(1.2,3.,d)*smoothstep(.5,.38,abs(q.x-.5))*smoothstep(.5,.38,abs(q.z-.5))*smoothstep(0.,.06,q.y)*smoothstep(1.,.85,q.y); gl_Position=viewProjection*vec4(p,1.); }`,
    `precision highp float; varying vec2 vU; varying float vA,vK,vL; uniform float uAmt; void main(){ float leaf=step(.55,vK); float w=mix(1.,1.-vU.y*vU.y*.92,leaf); float a=step(abs(vU.x),w)*vA*uAmt; if(a<.02) discard;
  vec3 c=leaf<.5?vec3(.55,.42,.24):mix(vec3(.86,.68,.26),vec3(.60,.70,.30),fract(vK*7.)); gl_FragColor=vec4(c*vL*(1.-.25*smoothstep(.12,.0,abs(vU.x))*leaf),a); }`, { attributes: ['uv'], uniforms: ['uOff', 'uAmt'] });
    const m = new Mesh('drift22', bag.stage.scene), d = new VertexData(); d.positions = p; d.uvs = u; d.indices = ix; d.applyToMesh(m); m.material = this.mat; m.alwaysSelectAsActiveMesh = true; m.isPickable = false; m.alphaIndex = 48; bag.add(m);
  }
  update(dt: number, time: number, cam: { x: number; z: number }) {
    const g = gustAt(cam.x, cam.z, time), v = 0.5 + g * 4.6; this.ox += WIND.x * v * dt; this.oz += WIND.z * v * dt; this.oy += (g * 0.9 - 0.75) * dt;
    this.v.x = this.ox; this.v.y = this.oy; this.v.z = this.oz; this.v.w = this.floor; this.mat.setVector4('uOff', this.v as any); this.mat.setFloat('uAmt', this.amount);
  }
}

/** Chimney smoke, bent and thinned by the wind. One draw for the whole village. */
export class Smoke {
  constructor(bag: Bag, data: BaseTexture, at: { x: number; y: number; z: number; k?: number }[], each = 15) {
    const p: number[] = [], u: number[] = [], a: number[] = [], ix: number[] = []; let n = 0;
    at.forEach((c, j) => { for (let k = 0; k < each; k++) { for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(c.x, c.y, c.z); u.push(x, y); a.push((k + 0.37 * j) / each, (k * 0.618 + j * 0.31) % 1, c.k ?? 1); } ix.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4; } });
    const mat = fx(bag, 'smoke22', `${FX_HEAD} attribute vec2 uv; attribute vec3 puff; varying vec2 vU; varying float vL,vS; varying vec3 vP; ${GUST}
void main(){ float l=fract(uT*.075+puff.x); float g=gust22(position.xz,uT-l*5.); vec3 p=position; p.y+=(1.-exp(-l*1.7))*9.5*puff.z; p.xz+=vec2(${WIND.x},${WIND.z})*l*l*(4.+g*9.); p.x+=sin(l*9.+puff.y*20.+uT*.3)*.35*l; p.z+=cos(l*7.+puff.y*30.)*.35*l;
  float s=(.2+l*1.55)*puff.z; float an=puff.y*6.28+l*1.5; vec2 q=vec2(uv.x*cos(an)-uv.y*sin(an),uv.x*sin(an)+uv.y*cos(an))*s; vec3 r=vec3(view[0][0],view[1][0],view[2][0]),up=vec3(view[0][1],view[1][1],view[2][1]); p+=r*q.x+up*q.y; vU=uv; vL=l; vS=puff.y; vP=p; gl_Position=viewProjection*vec4(p,1.); }`,
    `precision highp float; varying vec2 vU; varying float vL,vS; varying vec3 vP; uniform sampler2D nz; ${FX_FOG} void main(){ float n=texture2D(nz,vU*.16+vS*3.+vL*.1).r*.6+texture2D(nz,vU*.35-vS).b*.4; float m=1.-dot(vU,vU); float a=smoothstep(.05,.75,m*(.5+n))*smoothstep(0.,.07,vL)*pow(1.-vL,1.4)*.5; if(a<.004) discard;
  vec3 c=mix(vec3(.62,.64,.68),vec3(.97,.96,.93),clamp(.45+vU.y*.3+n*.4,0.,1.)); gl_FragColor=vec4(mix(uFog.rgb,c,fogK(vP)),a*smoothstep(1.5,5.,distance(vP,uCam))); }`, { attributes: ['uv', 'puff'], samplers: ['nz'] });
    mat.setTexture('nz', data); const m = new Mesh('smoke22', bag.stage.scene), d = new VertexData(); d.positions = p; d.uvs = u; d.indices = ix; d.applyToMesh(m); m.setVerticesData('puff', a, false, 3); m.material = mat; m.alwaysSelectAsActiveMesh = true; m.isPickable = false; m.alphaIndex = 44; bag.add(m);
  }
}

/** Running water: strips that carry depth (metres) and speed per vertex, uv in metres across and along. */
export class Brook {
  sun = new Color3(1, 0.95, 0.8);
  constructor(bag: Bag, data: BaseTexture, g: { p: number[]; u: number[]; k: number[]; i: number[] }) {
    const mat = fx(bag, 'brook22', `${FX_HEAD} attribute vec2 uv; attribute vec2 flow; varying vec2 vU,vF; varying vec3 vP; void main(){ vU=uv; vF=flow; vP=position; gl_Position=viewProjection*vec4(position,1.); }`,
      `precision highp float; varying vec2 vU,vF; varying vec3 vP; uniform sampler2D nz; ${FX_FOG}
void main(){ float D=vF.x,sp=vF.y; vec3 V=normalize(uCam-vP); vec2 q=vU; float t=uT*sp;
  float a=texture2D(nz,vec2(q.x*.16,q.y*.07-t*.10)).b,b=texture2D(nz,vec2(q.x*.33+.3,q.y*.13-t*.17)).b,c=texture2D(nz,q*.11+vec2(uT*.012,-t*.05)).r;
  vec3 col=mix(vec3(.62,.86,.74),vec3(.16,.56,.56),smoothstep(.02,.5,D+(c-.5)*.18)); col=mix(col,vec3(.07,.40,.45),smoothstep(.5,1.2,D)); vec3 n=normalize(vec3((a-.5)*.7,1.,(b-.5)*.7)); float fr=pow(1.-max(dot(V,n),0.),3.);
  col=mix(col,vec3(.80,.92,.90),clamp(fr*.75+.06,0.,.62)); float web=texture2D(nz,q*.16+vec2(uT*.01,-t*.09)).g; col+=vec3(.30,.40,.30)*smoothstep(.12,.02,web)*smoothstep(.6,.1,D)*.6;
  float streak=smoothstep(.56,.70,a*.6+b*.4+(sp-1.)*.09); float foam=max(streak*smoothstep(.6,2.2,sp),smoothstep(.13,.02,D+(b-.5)*.12)*.75); col=mix(col,vec3(.97,1.,.99),clamp(foam,0.,1.)*.85);
  vec3 h=normalize(vec3(.70,.62,-.34)+V); vec3 n2=normalize(vec3((b-.5)*1.1,1.,(a-.5)*1.1)); col+=vec3(1.,.95,.8)*smoothstep(.5,.8,pow(max(dot(n2,h),0.),90.))*.7;
  gl_FragColor=vec4(mix(uFog.rgb,col,fogK(vP)),smoothstep(-.02,.07,D)*mix(.72,.94,smoothstep(.1,.7,D+foam))); }`, { attributes: ['uv', 'flow'], samplers: ['nz'] });
    mat.setTexture('nz', data); const m = new Mesh('brook22', bag.stage.scene), d = new VertexData(); d.positions = g.p; d.uvs = g.u; d.indices = g.i; d.applyToMesh(m); m.setVerticesData('flow', g.k, false, 2); m.material = mat; m.isPickable = false; m.alphaIndex = 2; bag.still(m, { receive: false });
  }
}

/** Low mist that lies on uneven ground: each card knows the height it rests on and thins out before it touches it. */
export class GroundMist {
  private mat: ShaderMaterial; amount = 1;
  constructor(bag: Bag, data: BaseTexture, at: { x: number; y: number; z: number; w: number; h: number; a: number }[], private color: Color3) {
    const p: number[] = [], u: number[] = [], a: number[] = [], ix: number[] = [];
    at.forEach((c, k) => { for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(c.x, c.y, c.z); u.push(x, y); a.push(c.w, c.h, c.a, (k * 0.618) % 1); } ix.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3); });
    this.mat = fx(bag, 'gmist22', `${FX_HEAD} attribute vec2 uv; attribute vec4 card; varying vec2 vU; varying vec3 vP; varying float vH,vA,vS; void main(){ vec3 r=normalize(vec3(view[0][0],0.,view[2][0])); vH=(uv.y*.5+.5)*card.y*2.; vec3 p=position+r*(uv.x*card.x+sin(uT*.07+card.w*20.)*card.x*.12)+vec3(${WIND.x},0.,${WIND.z})*sin(uT*.05+card.w*40.)*1.5; p.y+=vH-.4; vU=uv; vP=p; vA=card.z; vS=card.w; gl_Position=viewProjection*vec4(p,1.); }`,
      `precision highp float; varying vec2 vU; varying vec3 vP; varying float vH,vA,vS; uniform sampler2D nz; uniform vec3 uCol; uniform float uAmt; ${FX_FOG} void main(){ vec2 u=vU*vec2(.25,.14)+vS*3.; float n=texture2D(nz,u+vec2(uT*.012,0.)).r*.6+texture2D(nz,u*2.3-vec2(uT*.02,0.)).b*.4; float m=max(1.-vU.x*vU.x,0.)*smoothstep(.25,1.9,vH)*smoothstep(1.,-.1,vU.y); float a=smoothstep(.1,.8,m*(.3+n*1.1))*vA*uAmt*smoothstep(5.,18.,distance(vP,uCam)); if(a<.004) discard; gl_FragColor=vec4(mix(uCol,uFog.rgb,(1.-fogK(vP))*.6),a); }`, { attributes: ['uv', 'card'], uniforms: ['uCol', 'uAmt'], samplers: ['nz'] });
    this.mat.setTexture('nz', data); const m = new Mesh('gmist22', bag.stage.scene), d = new VertexData(); d.positions = p; d.uvs = u; d.indices = ix; d.applyToMesh(m); m.setVerticesData('card', a, false, 4); m.material = this.mat; m.alwaysSelectAsActiveMesh = true; m.isPickable = false; m.alphaIndex = 30; bag.add(m);
  }
  update() { this.mat.setColor3('uCol', this.color); this.mat.setFloat('uAmt', this.amount); }
}
