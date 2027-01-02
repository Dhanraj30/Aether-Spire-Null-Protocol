import { Camera, CascadedShadowGenerator, Constants, Effect, Matrix, Node, PostProcess, Texture, TransformNode, Vector2, Vector3, Viewport } from '@babylonjs/core';
import type { Stage } from '../render/stage';
import { gfx, type GfxKey } from '../render/gfx';
import { MotionVectors } from '../render/motionblur';
import { skyLight } from '../render/skylight';
import { toonWeather } from '../render/toon';
import { AirParticles, type Air } from '../render/gpuparticles';
import { Weather, weatherNow } from '../render/weather';
import { groundAt } from '../core/height';
import { WorldMaps } from '../render/worldmaps';
import type { FloorId } from '../core/types';
const S = Effect.ShadersStore;
// Neutral brights bloom only above a high threshold; saturated cyan, violet and crimson bloom early,
// so blades and runes glow without the sunset sky washing out.
S['fxBrightFragmentShader'] = `precision highp float; 
varying vec2 vUV;

uniform sampler2D textureSampler;

uniform vec2 px;
vec3 pick(vec2 o){ vec3 c=min(texture2D(textureSampler,vUV+o*px).rgb,vec3(4.0)); float m=max(c.r,max(c.g,c.b)); if(!(c.r+c.g+c.b<20.)) return vec3(0.); float hot=.55*smoothstep(.92,1.7,m)+.03; float cool=smoothstep(0.18,0.55,min(c.b,1.2)-c.r)*smoothstep(0.6,0.95,m); float red=smoothstep(0.5,0.85,c.r-c.g)*smoothstep(-0.25,0.0,c.b-c.g)*smoothstep(0.75,1.0,m); return c*clamp(hot+cool*0.75+red*0.7,0.0,1.0); }
void main(){ gl_FragColor=vec4((pick(vec2(-1.,-1.))+pick(vec2(1.,-1.))+pick(vec2(-1.,1.))+pick(vec2(1.,1.)))*0.25,1.0); }`;
S['fxBlurFragmentShader'] = `precision highp float; 
varying vec2 vUV;

uniform sampler2D textureSampler;

uniform vec2 px;
void main(){ vec3 c=texture2D(textureSampler,vUV).rgb*0.227; c+=(texture2D(textureSampler,vUV+px*1.385).rgb+texture2D(textureSampler,vUV-px*1.385).rgb)*0.316; c+=(texture2D(textureSampler,vUV+px*3.231).rgb+texture2D(textureSampler,vUV-px*3.231).rgb)*0.0705; gl_FragColor=vec4(c,1.0); }`;
S['fxFinalFragmentShader'] = `precision highp float; 
varying vec2 vUV;

uniform sampler2D textureSampler;

uniform sampler2D sceneTex;

uniform sampler2D nearTex;
#ifdef DEPTH

uniform highp sampler2D depthTex;

uniform vec4 lens;
float dz(vec2 u){ return lens.z*lens.w/(lens.w-texture2D(depthTex,u).r*(lens.w-lens.z)); }
#endif
#ifdef AIR

uniform sampler2D airTex;

uniform vec4 beam;

uniform vec4 airPx;
#endif
#ifdef WIDE

uniform sampler2D wideTex;
#endif
#ifdef RAYS

uniform sampler2D rayTex;
#endif
#ifdef MOTION

uniform sampler2D velTex;

uniform sampler2D tileTex;
#endif

uniform vec2 px;

uniform vec3 shadowTint;

uniform vec3 lightTint;

uniform vec4 grade;

uniform vec4 fx;

uniform vec4 flash;

uniform vec3 tone; uniform vec4 ink; // x: drawn in two inks (negative: turned round), y: speed lines, zw: where they run to

uniform float aspect;

uniform vec3 shaft;
float h(float n){ return fract(sin(n)*43758.5453); }
#ifdef ACES
// Film shoulder on the strongest channel, so hue holds and brighter never comes out darker; real glare then loses its colour, as on film.
vec3 film(vec3 c){ float m=max(max(c.r,max(c.g,c.b)),1e-4), w=m<.62?m:.62+.40*(1.-exp(-(m-.62)/.40)); vec3 own=c*(w/m); return mix(own,vec3(w),.92*smoothstep(1.0,3.4,m)); }
#endif
vec3 src(vec2 u){
#ifdef FXAA
  vec3 m=texture2D(sceneTex,u).rgb; vec3 L=vec3(0.299,0.587,0.114); float a=dot(texture2D(sceneTex,u+vec2(-1.,-1.)*px).rgb,L),b=dot(texture2D(sceneTex,u+vec2(1.,-1.)*px).rgb,L),c=dot(texture2D(sceneTex,u+vec2(-1.,1.)*px).rgb,L),d=dot(texture2D(sceneTex,u+vec2(1.,1.)*px).rgb,L),e=dot(m,L);
  float lo=min(e,min(min(a,b),min(c,d))),hi=max(e,max(max(a,b),max(c,d))); if(hi-lo<0.05) return m; vec2 g=vec2(c+d-a-b,a+c-b-d); g=clamp(g/(min(abs(g.x),abs(g.y))+0.02),-6.0,6.0)*px;
  return 0.5*(texture2D(sceneTex,u-g*0.1667).rgb+texture2D(sceneTex,u+g*0.1667).rgb);
#else
  return texture2D(sceneTex,u).rgb;
#endif
}
#ifdef MOTION
// 1 where the moving thing is what the eye sees at u, 0 where something stands in front of it.
vec3 vel(vec2 u){ vec4 v=texture2D(velTex,u); return vec3(v.xy,v.a>.5&&abs(v.z-dz(u))<.12+v.z*.03?1.:0.); }
// Numbers, sparks and mist are blended over the picture, which lifts its alpha above 1: those pixels stay as they are.
vec3 smear(vec2 u,vec3 c){
  vec2 w=texture2D(tileTex,u).xy; float l=length(w/px); if(l<2.||texture2D(sceneTex,u).a>1.12) return c;
  vec3 me=vel(u); vec3 sum=c; float t=1.;
  for(int i=0;i<SMEAR;i++){ float k=(float(i)+.5)/float(SMEAR)*2.-1.; vec2 q=u+w*k*.5; vec3 v=vel(q); float reach=smoothstep(.0,.35,length(v.xy)/length(w)-abs(k)*.75); vec4 s=texture2D(sceneTex,q);
    float mine=smoothstep(.1,.5,length(me.xy)/length(w)); float a=max(v.z*reach,me.z*mine*(1.-v.z)*.55); a=max(a,me.z*mine*v.z*.8)*step(s.a,1.12); sum+=min(s.rgb,vec3(4.))*a; t+=a; }
  return sum/t; }
#endif
void main(){
#ifdef WIDE
  vec4 wide=texture2D(wideTex,vUV);
#else
  vec4 wide=texture2D(textureSampler,vUV);
#endif
  vec2 q=vUV-0.5; q.x*=aspect; float r=length(q); float as=fx.x; vec2 dir=(vUV-0.5); vec3 c;
  if(as>0.01){ float k=as*0.0035*smoothstep(0.22,0.9,r); c=vec3(src(vUV-dir*k*1.6).r,src(vUV).g,src(vUV+dir*k*1.6).b); } else c=src(vUV);
#ifdef MOTION
  c=smear(vUV,c);
#endif
#ifdef AIR
  // The half-size picture of shade and beams is read from the four neighbours that lie at this pixel's own depth.
  { float z=dz(vUV); vec2 a=vec2(0.); float t=1e-4; for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-.5:.5,(i==0||i==2)?-.5:.5)*airPx.xy; vec3 s=texture2D(airTex,vUV+o).rgb; float w=1./(.02+abs(s.b-z)/z); a+=s.rg*w; t+=w; } a/=t; if(t<1e-3) a=vec2(1.,0.);
    float ao=a.x; c*=mix(vec3(ao),vec3(1.0),(1.0-ao)*vec3(0.36,0.20,0.24)); c+=beam.rgb*a.y*(1.-.45*min(1.,max(c.r,max(c.g,c.b)))); }
#endif
#ifdef RAYS
  vec3 ray=vec3(0.0); for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.0:1.0,(i==0||i==2)?-1.0:1.0)*px*1.6; ray+=texture2D(rayTex,vUV+o.yx*vec2(1.0,0.6)+o*0.4).rgb*0.25; } c=max(c+ray,0.0);
#endif
#ifdef BLOOM
  c+=(texture2D(nearTex,vUV).rgb*0.26+wide.rgb*0.70)*grade.z; c+=shaft*wide.a;
#endif
#ifdef ACES
  c=film(max(c,0.));
#else
  c=mix(c,1.0-exp(-c*1.6),smoothstep(0.9,2.2,max(c.r,max(c.g,c.b))));
#endif
  float l=dot(c,vec3(0.299,0.587,0.114)); c=mix(vec3(l),c,grade.x); c=max(c,0.0); c=mix(c,pow(c*2.5,vec3(1.45))*.4,grade.y*(1.-smoothstep(.3,1.,l))*smoothstep(.02,.22,l)); float s=clamp(l,0.0,1.0); c*=mix(shadowTint,lightTint,smoothstep(0.08,0.8,s));
  if(as>0.01){ float e=smoothstep(0.30,0.95,r)*as; float g=dot(c,vec3(0.299,0.587,0.114)); c=mix(c,g*vec3(0.62,0.88,1.05),e*0.8);
    float an=atan(q.y,q.x)*28.0; float id=floor(an); float f=fract(an); float t=floor(fx.y*18.0); float on=step(0.72,h(id*7.13+t*3.1)); float st=0.42+0.35*h(id+t); float ln=on*smoothstep(0.5,0.0,abs(f-0.5)/max(0.05,(r-st)*1.4))*smoothstep(st,st+0.25,r); c=mix(c,vec3(0.86,0.98,1.0),ln*as*0.55); }
  if(ink.y>0.01){ vec2 p=vUV-ink.zw; p.x*=aspect; float R=length(p), an=atan(p.y,p.x)*34.0, id=floor(an), t=floor(fx.y*20.0), w=h(id*5.31+t*1.7); float st=mix(0.30,0.62,h(id*2.3+t)); float ln=step(0.45,w)*smoothstep(0.5,0.1,abs(fract(an)-0.5)/max(0.08,(R-st)*1.7))*smoothstep(st,st+0.3,R); c=mix(c,w>0.72?vec3(0.02,0.03,0.08):vec3(0.96,0.99,1.0),ln*ink.y); }
  if(abs(ink.x)>0.01){ vec2 p=vUV-ink.zw; p.x*=aspect; float R=length(p), a0=atan(p.y,p.x); float g=dot(c,vec3(0.299,0.587,0.114)); float two=smoothstep(0.40,0.46,g);
    float id=floor(a0*22.0), ray=step(0.5,h(id*3.17))*smoothstep(0.5,0.25,abs(fract(a0*22.0)-0.5)/max(0.05,(R-0.16-0.2*h(id))*2.2)); two=max(two,ray*step(0.16,R)); two=max(two,1.0-smoothstep(0.05,0.07,R*(1.0+0.35*sin(a0*9.0))));
    if(ink.x<0.0) two=1.0-two; vec3 lo=vec3(0.02,0.02,0.07); c=mix(c,mix(lo,mix(vec3(1.0,0.99,0.96),tone,smoothstep(0.62,0.50,g)*0.95),two),abs(ink.x)); }
  c=mix(c,flash.rgb,flash.a*(0.35+0.65*smoothstep(0.1,0.9,r)));
  c*=1.0-grade.w*smoothstep(0.45,1.15,r); c+=(h(dot(vUV,vec2(12.9898,78.233))+fx.y)-0.5)*fx.z; gl_FragColor=vec4(clamp(c,0.0,1.0),1.0); }`;
// Passes the wide bloom through and gathers sun shafts in alpha: bright sky smeared away from the sun, cut by silhouettes.
S['fxShaftFragmentShader'] = `precision highp float; 
varying vec2 vUV;

uniform sampler2D textureSampler;

uniform sampler2D sceneTex;

uniform vec4 sun;
void main(){ float s=0.0; if(sun.z>0.01){ vec2 d=(sun.xy-vUV)*0.055; vec2 u=vUV+d*fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5); float w=1.0; for(int i=0;i<16;i++){ vec3 c=texture2D(sceneTex,u).rgb; float l=dot(c,vec3(0.3,0.59,0.11)); s+=smoothstep(0.72,0.98,l)*w; w*=0.93; u+=d; }
  float r=length((vUV-sun.xy)*vec2(sun.w,1.0)); s*=0.095*sun.z*smoothstep(1.25,0.0,r); } gl_FragColor=vec4(texture2D(textureSampler,vUV).rgb,s); }`;
// The pyramid: each level is half the last, read with 13 taps so that small bright things do not flicker; on the way back up every
// level is spread by a tent and laid over the finer one. Wide glows this way cost next to nothing.
S['fxDownFragmentShader'] = `precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler;
uniform vec2 px;
vec3 t(float x,float y){ return texture2D(textureSampler,vUV+vec2(x,y)*px).rgb; }
void main(){ vec3 c=t(0.,0.)*.125+(t(-2.,-2.)+t(2.,-2.)+t(-2.,2.)+t(2.,2.))*.03125+(t(0.,-2.)+t(0.,2.)+t(-2.,0.)+t(2.,0.))*.0625+(t(-1.,-1.)+t(1.,-1.)+t(-1.,1.)+t(1.,1.))*.125; gl_FragColor=vec4(c,1.); }`;
S['fxUpFragmentShader'] = `precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler;
uniform sampler2D fineTex;
uniform vec2 px;
uniform float wide;
vec3 t(float x,float y){ return texture2D(textureSampler,vUV+vec2(x,y)*px).rgb; }
void main(){ vec3 c=t(0.,0.)*.25+(t(-1.,0.)+t(1.,0.)+t(0.,-1.)+t(0.,1.))*.125+(t(-1.,-1.)+t(1.,-1.)+t(-1.,1.)+t(1.,1.))*.0625; gl_FragColor=vec4(mix(texture2D(fineTex,vUV).rgb,c,wide),1.); }`;
const DEPTH_FN = `
uniform highp sampler2D depthTex;

uniform vec4 lens;
float dz(vec2 u){ return lens.z*lens.w/(lens.w-texture2D(depthTex,u).r*(lens.w-lens.z)); }
vec3 at(vec2 u,float z){ return vec3((u*2.0-1.0)*lens.xy,1.0)*z; }`;
// Half size. Red: ambient occlusion, creases and contact points, two sizes of reach in one spiral. Green: sunbeams, a walk from the eye
// to the surface that asks the shadow map at every step whether the air there is lit. Blue: distance, for the blur and the upscale.
S['fxAirFragmentShader'] = `precision highp float;
precision highp sampler2DArrayShadow;

varying vec2 vUV;

uniform sampler2D textureSampler;
${DEPTH_FN}

uniform highp sampler2DArrayShadow shadowTex;

uniform mat4 camW;

uniform mat4 casc[4];

uniform vec4 split;

uniform vec4 toSun;

uniform vec4 walk;

uniform vec4 aoP;

uniform vec2 px;
float lit(vec3 w,float vz){
  int i=vz<split.x?0:vz<split.y?1:vz<split.z?2:3; if(i>=CASCADES) return 1.; vec4 c=(i==0?casc[0]:i==1?casc[1]:i==2?casc[2]:casc[3])*vec4(w,1.); vec3 s=c.xyz*.5+.5; if(s.x<0.||s.x>1.||s.y<0.||s.y>1.) return 1.; return texture(shadowTex,vec4(s.xy,float(i),clamp(s.z,0.,.9999))); }
void main(){
  float z=dz(vUV); float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); float ao=1., beam=0.; vec3 p=at(vUV,z);
  if(aoP.x>0.&&z<90.){
    float zl=dz(vUV-vec2(px.x,0.)),zr=dz(vUV+vec2(px.x,0.)),zd=dz(vUV-vec2(0.,px.y)),zu=dz(vUV+vec2(0.,px.y));
    vec3 ax=abs(zl-z)<abs(zr-z)?p-at(vUV-vec2(px.x,0.),zl):at(vUV+vec2(px.x,0.),zr)-p, ay=abs(zd-z)<abs(zu-z)?p-at(vUV-vec2(0.,px.y),zd):at(vUV+vec2(0.,px.y),zu)-p; vec3 n=normalize(cross(ax,ay)); if(dot(n,p)>0.) n=-n;
    float occ=0., rad=min(aoP.y/(z*lens.y)*.5,.17), asp=lens.x/lens.y;
    for(int i=0;i<TAPS;i++){ float f=(float(i)+j)/float(TAPS), an=float(i)*2.39996+j*6.28318; vec2 u=vUV+vec2(cos(an)/asp,sin(an))*rad*f; vec3 v=at(u,dz(u))-p; float d2=dot(v,v); occ+=max(0.,dot(v,n)-.0035*z-.012)/(d2+.05)*smoothstep(aoP.y*aoP.y*1.5,0.,d2); }
    ao=clamp(1.-occ*aoP.x/float(TAPS),.30,1.); ao=mix(ao,1.,smoothstep(35.,90.,z)); }
  if(toSun.w>0.){
    vec3 o=camW[3].xyz, e=(camW*vec4(p,1.)).xyz-o; float L=length(e), far=min(L,walk.x); vec3 d=e/L; float k=z/L, a=0., t=1e-4;
    for(int i=0;i<STEPS;i++){ float s=(float(i)+j)/float(STEPS); s=far*s*(.35+.65*s); vec3 w=o+d*s; float m=exp(-s*.012)*(.35+1.3*s/far); a+=lit(w,s*k)*exp(-max(w.y-o.y-1.,0.)*walk.y)*m; t+=m; }
    // Beams are what is seen between shade: a ray through nothing but sun adds no haze.
    a/=t; float open=smoothstep(.50,.98,a); a*=1.-open*.93; float c=max(dot(d,toSun.xyz),0.); beam=a*(.30+.70*c*c+1.1*pow(c,10.))*toSun.w*smoothstep(1.,14.,far)*mix(1.,.45,smoothstep(150.,500.,z)); }
  gl_FragColor=vec4(ao,beam,min(z,6e4),1.); }`;
S['fxAirBlurFragmentShader'] = `precision highp float; 
varying vec2 vUV;

uniform sampler2D textureSampler;

uniform vec2 px;
void main(){ float z=texture2D(textureSampler,vUV).b; vec2 a=vec2(0.); float t=0.; for(int y=0;y<4;y++) for(int x=0;x<4;x++){ vec3 s=texture2D(textureSampler,vUV+(vec2(float(x),float(y))-1.5)*px).rgb; float w=1./(.015+abs(s.b-z)/z); a+=s.rg*w; t+=w; } gl_FragColor=vec4(a/t,z,1.); }`;
// The strongest movement in each tile, then in its neighbours, so a smear can start outside the thing that moves.
S['fxTileFragmentShader'] = `precision highp float; 
varying vec2 vUV;

uniform sampler2D textureSampler;

uniform sampler2D velTex;

uniform vec2 px;
void main(){ vec2 m=vec2(0.); float b=0.; for(int y=0;y<6;y++) for(int x=0;x<6;x++){ vec4 v=texture2D(velTex,vUV+(vec2(float(x),float(y))-2.5)/6.*px); float l=dot(v.xy,v.xy)*step(.5,v.a); if(l>b){ b=l; m=v.xy; } } gl_FragColor=vec4(m,0.,1.); }`;
S['fxTile2FragmentShader'] = `precision highp float; 
varying vec2 vUV;

uniform sampler2D textureSampler;

uniform vec2 px;
void main(){ vec2 m=vec2(0.); float b=0.; for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 v=texture2D(textureSampler,vUV+vec2(float(x),float(y))*px).xy; float l=dot(v,v); if(l>b){ b=l; m=v; } } gl_FragColor=vec4(m,0.,1.); }`;
// Ultra only, half size: marches a mirrored ray through the depth picture for pixels on the ground, so paving shows what stands on it.
// rgb holds the signed colour change.
S['fxRayFragmentShader'] = `precision highp float; 
varying vec2 vUV;

uniform sampler2D textureSampler;

uniform sampler2D sceneTex;
${DEPTH_FN}

uniform mat4 camW;

uniform vec4 wet;
float hs(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hs(i),hs(i+vec2(1.,0.)),f.x),mix(hs(i+vec2(0.,1.)),hs(i+vec2(1.,1.)),f.x),f.y); }
vec2 scr(vec3 v){ return v.xy/(v.z*lens.xy)*0.5+0.5; }
void main(){ float z=dz(vUV); if(z>300.0){ gl_FragColor=vec4(0.,0.,0.,1.); return; }
  vec3 p=at(vUV,z); vec3 ax=dFdx(p),ay=dFdy(p); vec3 n=normalize(cross(ax,ay)); if(dot(n,p)>0.0) n=-n; float j=hs(gl_FragCoord.xy);
  vec3 w=(camW*vec4(p,1.0)).xyz; vec3 up=(vec4(0.,1.,0.,0.)*camW).xyz; vec3 dv=normalize(p); vec3 refl=vec3(0.0);
  if(wet.x>0.0&&abs(w.y)<0.07&&dot(n,up)>0.85&&z<60.0){
    vec3 r=reflect(dv,up); r=normalize(r+(vec3(hs(gl_FragCoord.xy+3.1),hs(gl_FragCoord.xy+7.7),hs(gl_FragCoord.xy+9.3))-0.5)*wet.y);
    float puddle=smoothstep(wet.z,wet.z+0.22,vn(w.xz*0.42)*0.65+vn(w.xz*1.35+7.0)*0.35); float fr=pow(1.0-max(0.0,-dot(dv,up)),2.5);
    float k=wet.x*(0.18+0.82*puddle)*(0.2+0.8*fr); float t=0.08+0.1*j,prev=0.0; vec2 hit=vec2(-1.0);
    if(k>0.01){ for(int i=0;i<34;i++){ vec3 q=p+r*t; if(q.z<0.2) break; vec2 u=scr(q); if(u.x<0.||u.x>1.||u.y<0.||u.y>1.) break; float s=dz(u);
        if(q.z>s&&q.z-s<0.35+t*0.18){ float a=prev,b=t; for(int m=0;m<5;m++){ float c=0.5*(a+b); vec3 e=p+r*c; if(e.z>dz(scr(e))) b=c; else a=c; } hit=scr(p+r*b); break; }
        prev=t; t=t*1.16+0.05; }
      if(hit.x>=0.0){ vec2 e=smoothstep(vec2(0.0),vec2(0.12),hit)*smoothstep(vec2(0.0),vec2(0.12),1.0-hit); refl=(min(texture2D(sceneTex,hit).rgb,vec3(1.6))-min(texture2D(sceneTex,vUV).rgb,vec3(1.6)))*k*e.x*e.y; } } }
  gl_FragColor=vec4(refl,1.); }`;
// How wet the ground is: reflection strength, blur, puddle threshold. Floors 22 and 75 already have true mirrors for water and polished stone.
const WET: Record<FloorId, [number, number, number]> = { 1: [1.0, 0.035, 0.42], 22: [0.55, 0.05, 0.48], 41: [0.8, 0.03, 0.5], 75: [0, 0, 1] };
// saturation, filmic S-curve amount, bloom, vignette + tints
const LOOK: Record<FloorId, { g: [number, number, number, number]; s: Vector3; l: Vector3 }> = {
  1: { g: [1.10, 0.26, 0.95, 0.16], s: new Vector3(0.94, 0.97, 1.08), l: new Vector3(1.02, 1.0, 0.985) },
  22: { g: [1.12, 0.32, 0.9, 0.16], s: new Vector3(0.94, 0.99, 1.06), l: new Vector3(1.03, 1.0, 0.97) },
  41: { g: [1.1, 0.24, 1.1, 0.18], s: new Vector3(0.92, 0.98, 1.1), l: new Vector3(1.03, 1.0, 0.98) },
  75: { g: [1.07, 0.16, 1.2, 0.24], s: new Vector3(0.93, 0.95, 1.12), l: new Vector3(0.97, 1.0, 1.05) },
};
/** What drifts through the air on each floor. */
const AIR: Record<FloorId, Air> = { 1: { dust: 0.6, embers: 0, leaves: 0.24 }, 22: { dust: 0.6, embers: 0, leaves: 0.24 }, 41: { dust: 0.4, embers: 0, leaves: 0 }, 75: { dust: 0.5, embers: 0.12, leaves: 0 } };
/** Sunbeams per floor: strength, and how fast they thin out with height. */
const BEAM: Record<FloorId, [number, number]> = { 1: [0.55, 0.035], 22: [1.05, 0.03], 41: [0.6, 0.035], 75: [0.55, 0.04] };
const KEYS: GfxKey[] = ['ao', 'shafts', 'hdr', 'aces', 'motionblur'];
/**
 * Bright pass, two blur levels, shade and beams at half size, then one combined grade.
 * The scene's own depth buffer is kept (resolved from the multisampled one), so nothing has to be drawn twice to know distances.
 */
export class Post {
  private chain: PostProcess[] = []; private at: Record<string, number> = {}; private q: 'low' | 'high' | 'ultra' = 'high'; private floor: FloorId = 1; private g = [1, 1, 1, 0.2]; private s = Vector3.One(); private l = Vector3.One(); private primed = false; private time = 0; private px = new Vector2(); private sun = new Vector3(); private far = new Vector3(); private fwd = new Vector3(); private shaft = new Vector3(); private id = Matrix.Identity(); private vp = new Viewport(0, 0, 1, 1);
  private maps: WorldMaps; private weather: Weather; /** Dust, embers and leaves. Amounts follow the floor unless airHold is set. */ readonly air: AirParticles; airHold = false; private vectors: MotionVectors | null = null; private key = ''; private unwatch: () => void; private casc = new Float32Array(64); private beam = [0, 0.03]; private wetness = 0; private dark = false;
  /** Root of the played character, whose head and torso never smear. */
  hero: Node | null = null;
  assist = 0; flash = [1, 1, 1, 0]; ink = [0, 0, 0.5, 0.5]; /** The third colour of an impact frame. */ tone: readonly [number, number, number] = [1, 0.99, 0.96]; grain = 0;
  constructor(private stage: Stage, private camera: Camera) { this.maps = new WorldMaps(stage); this.weather = new Weather(stage, camera); this.air = new AirParticles(stage, camera); this.build(); this.unwatch = gfx.watch(() => { if (this.want() !== this.key) { this.clear(); this.build(); } }); }
  private want(): string { return this.q + KEYS.map((k) => gfx.get(k)).join(); }
  /** What pass `name` drew. */
  private out(e: Effect, sampler: string, name: string): void { e.setTextureFromPostProcess(sampler, this.chain[this.at[name] + 1]); }
  private depth(e: Effect): void {
    const cam = this.camera, { engine } = this.stage, t = Math.tan(cam.fov / 2), d = this.chain[0].inputTexture.depthStencilTexture; if (d) e._bindTexture('depthTex', d);
    e.setFloat4('lens', t * engine.getRenderWidth() / engine.getRenderHeight(), t, cam.minZ, cam.maxZ);
  }
  private build(): void {
    this.key = this.want(); const { engine } = this.stage, csm = this.stage.shadows as CascadedShadowGenerator; const cam = this.camera; const hi = this.q !== 'low', ultra = this.q === 'ultra'; const type = gfx.on('hdr') ? Constants.TEXTURETYPE_HALF_FLOAT : Constants.TEXTURETYPE_UNSIGNED_BYTE; const L = Texture.BILINEAR_SAMPLINGMODE;
    const ao = gfx.get('ao'), shafts = gfx.get('shafts'), motion = gfx.get('motionblur'), air = ao > 0 || shafts > 0, depth = air || motion > 0 || ultra; this.at = {}; this.chain = [];
    const mk = (n: string, f: string, u: string[], sm: string[], ratio: number, def = '', ty = type) => { const p = new PostProcess(n, f, u, sm, ratio, cam, L, engine, false, def, ty); this.at[n] = this.chain.length; this.chain.push(p); return p; };
    const setPx = (p: PostProcess, x: number, y: number) => { p.onApply = (e) => { this.px.set(x / p.width, y / p.height); e.setVector2('px', this.px); }; };
    const HALF = Constants.TEXTURETYPE_HALF_FLOAT;
    // A pass's own type and size describe what it reads, so half-float passes come after a half-float one.
    if (hi) {
      const a = mk('fxBright', 'fxBright', ['px'], [], 1); setPx(a, 1, 1);
      const b = mk('fxB1', 'fxBlur', ['px'], [], 0.25); setPx(b, 1, 0); const c = mk('fxB2', 'fxBlur', ['px'], [], 0.25); setPx(c, 0, 1);
      // Down to a 64th of the picture and back up: three octaves of glow around the small one.
      const down = (n: string, r: number) => setPx(mk(n, 'fxDown', ['px'], [], r), 1, 1), up = (n: string, r: number, fine: string, wide: number) => { const p = mk(n, 'fxUp', ['px', 'wide'], ['fineTex'], r); p.onApply = (x) => { this.px.set(1 / p.width, 1 / p.height); x.setVector2('px', this.px); x.setFloat('wide', wide); this.out(x, 'fineTex', fine); }; };
      down('fxD1', 0.25); down('fxD2', 0.125); down('fxD3', 0.0625); down('fxD4', 0.03125); up('fxU3', 0.015625, 'fxD3', 0.55); up('fxU2', 0.03125, 'fxD2', 0.55); up('fxU1', 0.0625, 'fxD1', 0.55);
      const g = mk('fxShaft', 'fxShaft', ['sun'], ['sceneTex'], 0.125);
      g.onApply = (x) => { x.setTextureFromPostProcess('sceneTex', this.chain[0]); x.setFloat4('sun', this.sun.x, this.sun.y, this.sun.z * (shafts > 0 ? 0.45 : 1), engine.getRenderWidth() / engine.getRenderHeight()); };
    }
    if (hi && air) {
      const n = csm.numCascades, p = mk('fxAir', 'fxAir', ['px', 'camW', 'casc', 'split', 'toSun', 'walk', 'aoP', 'lens'], ['depthTex', 'shadowTex'], 0.125, `#define TAPS ${ao > 1 ? 14 : 9}\n#define STEPS ${shafts > 1 ? 26 : 16}\n#define CASCADES ${n}\n`);
      p.onApply = (e) => {
        this.px.set(1 / engine.getRenderWidth(), 1 / engine.getRenderHeight()); e.setVector2('px', this.px); this.depth(e); e.setMatrix('camW', cam.getWorldMatrix()); e.setDepthStencilTexture('shadowTex', csm.getShadowMapForRendering());
        const z = (csm as unknown as { _viewSpaceFrustumsZ: number[] })._viewSpaceFrustumsZ; for (let i = 0; i < 4; i++) csm.getCascadeTransformMatrix(Math.min(i, csm.numCascades - 1))?.copyToArray(this.casc, i * 16);
        e.setMatrices('casc', this.casc); e.setFloat4('split', z[0] ?? 0, z[1] ?? z[0] ?? 0, z[2] ?? 1e6, 1e6); const s = this.stage.sun.direction, l = s.length() || 1;
        e.setFloat4('toSun', -s.x / l, -s.y / l, -s.z / l, shafts > 0 && !this.dark ? 1 : 0); e.setFloat4('walk', Math.min(55, csm.shadowMaxZ), this.beam[1], this.time, 0); e.setFloat4('aoP', ao > 0 ? (ao > 1 ? 1.15 : 1.05) : 0, 0.95, 0, 0);
      };
      const q = mk('fxAirBlur', 'fxAirBlur', ['px'], [], 0.5, '', HALF); setPx(q, 1, 1);
    }
    if (hi && motion > 0) {
      this.vectors = new MotionVectors(this.stage, cam); const v = this.vectors;
      const t = mk('fxTile', 'fxTile', ['px'], ['velTex'], air ? 0.5 : 0.125, '', air ? HALF : type); t.onApply = (e) => { this.px.set(16 / engine.getRenderWidth(), 16 / engine.getRenderHeight()); e.setVector2('px', this.px); e.setTexture('velTex', v.map); };
      const u = mk('fxTile2', 'fxTile2', ['px'], [], 0.0625, '', HALF); setPx(u, 1, 1);
    }
    if (ultra) {
      const y = mk('fxRay', 'fxRay', ['camW', 'lens', 'wet'], ['sceneTex', 'depthTex'], motion > 0 ? 0.0625 : air ? 0.5 : 0.125, '', motion > 0 || air ? HALF : type);
      y.onApply = (x) => { const w = WET[this.floor], r = this.wetness; x.setTextureFromPostProcess('sceneTex', this.chain[0]); this.depth(x); x.setMatrix('camW', cam.getWorldMatrix()); x.setFloat4('wet', Math.max(w[0], r), w[1], w[2] - r * 0.12, 0); };
    }
    const defs = ['FXAA', hi && 'BLOOM', hi && air && 'AIR', hi && depth && 'DEPTH', ultra && 'RAYS', hi && motion > 0 && `MOTION\n#define SMEAR ${motion > 1 ? 13 : 9}`, this.chain.length > 11 && 'WIDE', gfx.on('aces') && 'ACES'].filter(Boolean).map((d) => `#define ${d}\n`).join('');
    const last = this.chain.length ? this.chain[this.chain.length - 1].name : '', lastSize: Record<string, number> = { fxShaft: 0.125, fxAirBlur: 0.5, fxTile2: 0.0625, fxRay: 0.5 };
    const f = mk('fxFinal', 'fxFinal', ['px', 'shadowTint', 'lightTint', 'grade', 'fx', 'flash', 'ink', 'tone', 'aspect', 'shaft', 'lens', 'beam', 'airPx'], ['sceneTex', 'nearTex', 'wideTex', 'depthTex', 'airTex', 'rayTex', 'velTex', 'tileTex'], hi ? lastSize[last] : 1, defs, last === 'fxShaft' || !last ? type : HALF);
    f.onApply = (e) => {
      const w = engine.getRenderWidth(), h = engine.getRenderHeight(); this.px.set(1 / w, 1 / h); e.setVector2('px', this.px);
      e.setTextureFromPostProcess('sceneTex', this.chain[0]); if (hi) { this.out(e, 'nearTex', 'fxB2'); this.out(e, 'wideTex', 'fxShaft'); if (depth) this.depth(e); }
      if (hi && air) { this.out(e, 'airTex', 'fxAirBlur'); const s = this.stage.sun, b = this.beam[0] * s.intensity; e.setFloat4('beam', s.diffuse.r * b, s.diffuse.g * 0.93 * b, s.diffuse.b * 0.80 * b, 0); e.setFloat4('airPx', 2 / w, 2 / h, 0, 0); }
      if (ultra) this.out(e, 'rayTex', 'fxRay'); if (this.vectors) { e.setTexture('velTex', this.vectors.map); this.out(e, 'tileTex', 'fxTile2'); }
      const R = weatherNow.rain * skyLight.amount, N = weatherNow.snow * skyLight.amount;
      e.setFloat3('shadowTint', this.s.x * (1 - R * 0.06), this.s.y * (1 - R * 0.02), this.s.z * (1 + R * 0.02)); e.setFloat3('lightTint', this.l.x * (1 - R * 0.10 - N * 0.03), this.l.y * (1 - R * 0.05), this.l.z * (1 + N * 0.03)); e.setFloat4('grade', this.g[0] * (1 - R * 0.14 - N * 0.06), this.g[1], this.g[2], this.g[3]); e.setFloat4('fx', this.assist, this.time, this.grain, 0);
      e.setFloat4('flash', this.flash[0], this.flash[1], this.flash[2], this.flash[3]); e.setFloat4('ink', this.ink[0], this.ink[1], this.ink[2], this.ink[3]); e.setFloat3('tone', ...this.tone); e.setFloat('aspect', w / h); e.setVector3('shaft', this.shaft);
    };
    // The first pass owns the picture the scene is drawn into. Its depth is a texture, resolved together with the colour.
    const first = this.chain[0]; if (hi) first.samples = 4;
    if (hi && depth) first.onSizeChangedObservable.add(() => { const t = first.inputTexture; t.createDepthStencilTexture(0, false, engine.isStencilEnable, 1, engine.isStencilEnable ? Constants.TEXTUREFORMAT_DEPTH24_STENCIL8 : Constants.TEXTUREFORMAT_DEPTH24); t.resolveMSAADepth = true; });
  }
  setQuality(q: 'low' | 'high' | 'ultra'): void { this.q = q; gfx.setQuality(q); if (this.want() !== this.key) { this.clear(); this.build(); } }
  update(floor: FloorId, dt: number): void {
    this.time = (this.time + dt) % 100; this.floor = floor; const t = LOOK[floor], k = this.primed ? Math.min(1, dt * 1.5) : 1; this.primed = true;
    for (let i = 0; i < 4; i++) this.g[i] += (t.g[i] - this.g[i]) * k; Vector3.LerpToRef(this.s, t.s, k, this.s); Vector3.LerpToRef(this.l, t.l, k, this.l);
    // Where the sun sits on screen; shafts fade as it leaves the frame and stop when it is behind the camera.
    const L = this.stage.sun, cam = this.camera; this.far.copyFrom(L.direction).normalize().scaleInPlace(-400); cam.getDirectionToRef(Vector3.LeftHandedForwardReadOnly, this.fwd); const facing = Vector3.Dot(this.fwd, this.far) / 400; this.far.addInPlace(cam.globalPosition);
    Vector3.ProjectToRef(this.far, this.id, this.stage.scene.getTransformMatrix(), this.vp, this.sun); const x = this.sun.x, y = 1 - this.sun.y, off = Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5)) - 0.5;
    this.sun.set(x, y, this.q !== 'low' && facing > 0.15 ? Math.max(0, 1 - Math.max(0, off) * 2.5) * L.intensity : 0); this.shaft.set(L.diffuse.r * 0.5, L.diffuse.g * 0.45, L.diffuse.b * 0.36);
    const B = BEAM[floor]; this.beam[0] += (B[0] * skyLight.amount - this.beam[0]) * k; this.beam[1] = B[1]; this.dark = L.intensity < 0.02 || !L.isEnabled(); this.wetness = toonWeather.wet * skyLight.amount; if (this.vectors) { this.vectors.hero = this.hero; this.vectors.update(dt); }
    const hero = this.hero ?? this.stage.scene.getTransformNodeByName('person-hero'), hp = hero ? (hero as TransformNode).getAbsolutePosition() : null, at = hp ?? cam.globalPosition;
    if (!this.airHold) { const a = AIR[floor], o = this.air.amount, open = skyLight.amount, wet = Math.max(weatherNow.rain, weatherNow.snow) * open; o.dust = a.dust * (1 - wet); o.embers = a.embers; o.leaves = a.leaves * (1 - 0.7 * wet) * open; }
    this.weather.update(dt); this.air.update(dt, hp, groundAt(at.x, at.z));
    this.maps.update(cam.globalPosition, dt, gfx.on('valley'), toonWeather.wet + toonWeather.snow > 0);
    this.flash[3] = Math.max(0, this.flash[3] - dt * 2.6);
  }
  private clear(): void { this.vectors?.dispose(); this.vectors = null; for (const p of this.chain) p.dispose(this.camera); this.chain = []; }
  dispose(): void { this.unwatch(); this.clear(); this.maps.dispose(); this.weather.dispose(); this.air.dispose(); }
}
