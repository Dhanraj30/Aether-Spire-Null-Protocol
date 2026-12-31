import { BaseTexture, Color3, Constants, RawTexture, Scene, Texture, Vector3 } from '@babylonjs/core';
import { gfx } from './gfx';

/**
 * The sky as one picture that everything else looks things up in: what steel reflects, what colour far hills fade into.
 * Half a panorama, horizon at the bottom, zenith at the top, the sun in the middle of its width. It is either a real sky
 * (public/sky, see SOURCES.txt there) or a small one painted from the floor's own colours. Coarser mips are blurrier skies.
 */
export const skyEnv = {
  tex: null as BaseTexture | null,
  /** x: turn that puts the sun where the floor wants it; y: mips the picture lacks compared with one 4096 wide; z: 1 for a real sky. */
  turn: 0, lod: 0, photo: 0,
  /** The fog colour this sky was made with: when a floor changes its fog, distance takes the same change of hue. */
  fog: new Color3(1, 1, 1),
};
/** Needs the uniforms envP (turn, lod, _, _) and the sampler envMap. b: blur, 0 sharp .. 9. Colours are as shown on screen and may exceed 1. */
export const ENV_FN = `
float envTurn(vec3 d){ return atan(d.x,d.z)*.15915494+envP.x; }
// y: sine of the height above the horizon. The second line is a short stand-in for asin(y)*2/pi.
vec3 envAt(float turn,float y,float b){ y=clamp(y,0.,1.); float v=1.-sqrt(1.-y)*(1.-y*(.1350-y*(.0472-.0119*y)));
  vec3 s=textureLod(envMap,vec2(turn,v),max(b-envP.y,0.)).rgb; return s/(1.25-min(s,vec3(1.))); }
vec3 envSky(vec3 d,float b){ return envAt(envTurn(d),d.y,b); }`;
const FILES: Record<string, string> = { sunset: 'golden', lake: 'day' };
const turnFor = (az: number) => 0.5 - az / 360;

/** Makes the painted stand-in and starts loading the real picture. Returns what undoes both. */
export function openSky(scene: Scene, preset: string, sunAz: number, paint: (d: Vector3) => Color3, fog: Color3): { photo: () => Texture | null; dispose(): void } {
  const W = 256, H = 64, d = new Uint8Array(W * H * 4), v = new Vector3(), enc = (x: number) => Math.min(255, (1.25 * x / (1 + x)) * 255 + 0.5), a0 = sunAz * Math.PI / 180;
  for (let y = 0, o = 0; y < H; y++) for (let x = 0; x < W; x++, o += 4) {
    const e = (y + 0.5) / H * Math.PI / 2, a = a0 + ((x + 0.5) / W - 0.5) * Math.PI * 2; v.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
    const c = paint(v); d[o] = enc(c.r); d[o + 1] = enc(c.g); d[o + 2] = enc(c.b); d[o + 3] = 255;
  }
  const small = new RawTexture(d, W, H, Constants.TEXTUREFORMAT_RGBA, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE); small.name = 'skySmall'; small.wrapU = Texture.WRAP_ADDRESSMODE; small.wrapV = Texture.CLAMP_ADDRESSMODE;
  skyEnv.turn = turnFor(sunAz); skyEnv.fog.copyFrom(fog); skyEnv.tex = small; skyEnv.lod = 4; skyEnv.photo = 0;
  let big: Texture | null = null, there = false, gone = false; const file = FILES[preset];
  const want = () => {
    const on = !!file && gfx.on('hdri');
    if (on && !big) { const t: Texture = (big = new Texture(`${import.meta.env.BASE_URL}sky/${file}.webp`, scene, { samplingMode: Texture.TRILINEAR_SAMPLINGMODE, onLoad: () => { if (gone) return; there = true; want(); }, onError: () => console.warn(`[sky] ${file}.webp is missing, painted sky kept`) })); t.wrapU = Texture.WRAP_ADDRESSMODE; t.wrapV = Texture.CLAMP_ADDRESSMODE; }
    const real = on && there; skyEnv.tex = real ? big : small; skyEnv.lod = real ? 0 : 4; skyEnv.photo = real ? 1 : 0;
  };
  want(); const off = gfx.watch(want);
  return { photo: () => (skyEnv.photo && there ? big : null), dispose() { gone = true; off(); if (skyEnv.tex === small || skyEnv.tex === big) { skyEnv.tex = null; skyEnv.photo = 0; } small.dispose(); big?.dispose(); } };
}
