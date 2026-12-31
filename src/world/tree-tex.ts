import { Texture, type Scene } from '@babylonjs/core';
import { grab } from './forest-way';

/** Photo-made leaves and bark for the hand-built trees of floors 1 and 22. Pictures: public/tex/trees (model-lab/trees/tex.py, sources in SOURCES.txt). */
const url = (f: string) => `${import.meta.env.BASE_URL}tex/${f}.webp`;
let job: Promise<ImageBitmap | null> | null = null;
/** Left half a round clump of leaves, right half a pine bough. null when it cannot be had: the painted leaves stay then. */
export const treeLeaf = (): Promise<ImageBitmap | null> => (job ??= grab(url('trees/leaf')).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none' })).catch(() => { job = null; return null; }));
type Ctx = CanvasRenderingContext2D;
/** Puts the clump (0) or the bough (1) in place of what is painted in a square of the canvas. */
export function drawLeaf(c: Ctx, pic: ImageBitmap | null, which: 0 | 1, x: number, y: number, s: number) { if (!pic) return; c.clearRect(x, y, s, s); c.drawImage(pic, which * 512, 0, 512, 512, x + 3, y + 3, s - 6, s - 6); }
/** The bough in one colour, for painting whole trees. */
export function tintedBough(pic: ImageBitmap, r: number, g: number, b: number): HTMLCanvasElement {
  const v = document.createElement('canvas'); v.width = v.height = 256; const c = v.getContext('2d')!; c.drawImage(pic, 512, 0, 512, 512, 0, 0, 256, 256);
  c.globalCompositeOperation = 'multiply'; c.fillStyle = `rgb(${r * 255 | 0},${g * 255 | 0},${b * 255 | 0})`; c.fillRect(0, 0, 256, 256); c.globalCompositeOperation = 'destination-in'; c.drawImage(pic, 512, 0, 512, 512, 0, 0, 256, 256); return v;
}
const tile = (scene: Scene, f: string) => { const t = new Texture(url(f), scene); t.anisotropicFilteringLevel = 8; return t; };
export const barkTex = (scene: Scene) => ({ map: tile(scene, 'trees/bark_c'), bump: tile(scene, 'trees/bark_n') });
export const birchTex = (scene: Scene) => tile(scene, 'land/birch_c');
