import { type AssetContainer, type BaseTexture, DynamicTexture, type PBRMaterial, type Texture } from '@babylonjs/core';
import { BASE_LOOK, type LeadLook, type Who } from '../core/look';
import { repaint, touched, type Sheet } from './repaint';

/** The two leads' pictures as they lie in the model files (still packed, a few MB), and the textures made from them. */
interface Kept { blob: Blob; tex: BaseTexture }
const kept: Record<Who, Partial<Record<Sheet, Kept>>> = { hero: {}, vanguard: {} };
/** Colours on the textures at this moment, and body height, read whenever a body is built. */
const worn: Record<Who, LeadLook> = { hero: { ...BASE_LOOK.hero }, vanguard: { ...BASE_LOOK.vanguard } };
export const tallness = (who: string): number => (who === 'hero' || who === 'vanguard' ? worn[who].tall : 1);

export function keepSheets(who: Who, data: ArrayBuffer, box: AssetContainer): void {
  const n = new DataView(data).getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, n))), bin = 20 + n + 8;
  for (const m of j.materials ?? []) {
    const t = m.pbrMetallicRoughness?.baseColorTexture; if (!t || !['face', 'skin', 'hair', 'cloth', 'metal'].includes(m.name)) continue;
    const im = j.images[j.textures[t.index].source], v = j.bufferViews[im.bufferView], tex = (box.materials.find((q) => q.name === m.name) as PBRMaterial | undefined)?.albedoTexture; if (!tex) continue;
    kept[who][m.name as Sheet] = { tex, blob: new Blob([new Uint8Array(data, bin + (v.byteOffset ?? 0), v.byteLength).slice()], { type: im.mimeType }) };
  }
}

let line: Promise<void> = Promise.resolve();
const wish: Partial<Record<Who, LeadLook>> = {};
/** Gives a lead these colours and this height. Quick changes are merged; a body already standing keeps its height until it is built again. */
export function dress(who: Who, look: LeadLook): Promise<void> {
  wish[who] = { ...look };
  return (line = line.then(async () => {
    const want = wish[who]; if (!want) return; delete wish[who];
    const old = worn[who]; worn[who] = want;
    for (const s of touched(who, old, want)) {
      const k = kept[who][s], inner = k?.tex.getInternalTexture(); if (!k || !inner) continue;
      const pic = await createImageBitmap(k.blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), cv = new OffscreenCanvas(pic.width, pic.height), c = cv.getContext('2d', { willReadFrequently: true })!;
      c.drawImage(pic, 0, 0); pic.close(); const px = c.getImageData(0, 0, cv.width, cv.height); repaint(px.data, who, s, want); c.putImageData(px, 0, 0);
      k.tex.getScene()!.getEngine().updateDynamicTexture(inner, cv, inner.invertY);
      // The engine would hold on to the canvas (up to 36 MB) in case the graphics card is lost.
      inner._dynamicTextureSource = null; cv.width = cv.height = 1;
    }
  }).catch((e) => console.warn('[look]', e)));
}

/** Colours for a friend's body: pictures of its own, because the shared ones show this player's choice. Empty where the two agree. */
export async function paintApart(who: Who, look: LeadLook): Promise<Partial<Record<Sheet, DynamicTexture>>> {
  await line; const out: Partial<Record<Sheet, DynamicTexture>> = {};
  for (const s of touched(who, worn[who], look)) {
    const k = kept[who][s], scene = k?.tex.getScene(); if (!k || !scene) continue;
    const pic = await createImageBitmap(k.blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), cv = new OffscreenCanvas(pic.width, pic.height), c = cv.getContext('2d', { willReadFrequently: true })!;
    c.drawImage(pic, 0, 0); pic.close(); const px = c.getImageData(0, 0, cv.width, cv.height); repaint(px.data, who, s, look); c.putImageData(px, 0, 0);
    const old = k.tex as Texture, t = new DynamicTexture(`friend-${s}`, { width: cv.width, height: cv.height }, scene, true); scene.getEngine().updateDynamicTexture(t.getInternalTexture(), cv, k.tex.getInternalTexture()?.invertY ?? false); const inner = t.getInternalTexture(); if (inner) inner._dynamicTextureSource = null; cv.width = cv.height = 1;
    t.hasAlpha = old.hasAlpha; t.wrapU = old.wrapU; t.wrapV = old.wrapV; t.coordinatesIndex = old.coordinatesIndex; t.anisotropicFilteringLevel = 8; out[s] = t;
  }
  return out;
}
