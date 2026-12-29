/**
 * One switch per graphics feature. Each quality level sets every switch; a player or a test can override single ones.
 * Values are strengths: 0 is off, 1 is normal, 2 is the finer version that only Ultra uses.
 */
export type Quality = 'low' | 'high' | 'ultra';
export type GfxKey =
  | 'grain'        // world-space noise on ground and stone
  | 'relief'       // stronger normal maps on scales and walls
  | 'ao'           // ambient occlusion
  | 'valley'       // sun shadows beyond the cascades, over the whole floor
  | 'reflections'  // planar reflections on the lake
  | 'sss'          // light through skin, leaves, cloth, wax
  | 'clouds'       // ray-marched clouds
  | 'hdr'          // half-float picture
  | 'aces'         // ACES tone curve
  | 'weather'      // rain and snow
  | 'particles'    // dust, embers and leaves simulated on the graphics chip
  | 'skylight'     // ambient light by direction, taken from the sky
  | 'shafts'       // sunbeams marched through the shadow maps
  | 'motionblur'   // per-object
  | 'chasecam';    // see core/chasecam.ts
type Table = Record<GfxKey, number>;
const LEVELS: Record<Quality, Table> = {
  low: { grain: 1, relief: 1, ao: 0, valley: 0, reflections: 1, sss: 1, clouds: 0, hdr: 0, aces: 0, weather: 1, particles: 0, skylight: 1, shafts: 0, motionblur: 0, chasecam: 1 },
  high: { grain: 1, relief: 1, ao: 1, valley: 1, reflections: 1, sss: 1, clouds: 1, hdr: 1, aces: 1, weather: 1, particles: 1, skylight: 1, shafts: 1, motionblur: 0, chasecam: 1 },
  ultra: { grain: 1, relief: 1, ao: 2, valley: 1, reflections: 2, sss: 1, clouds: 2, hdr: 1, aces: 1, weather: 1, particles: 2, skylight: 1, shafts: 2, motionblur: 2, chasecam: 1 },
};
let level: Quality = 'high';
const own: Partial<Table> = {}, watchers = new Set<() => void>();
export const gfx = {
  get quality(): Quality { return level; },
  get(k: GfxKey): number { return own[k] ?? LEVELS[level][k]; },
  on(k: GfxKey): boolean { return this.get(k) > 0; },
  /** true, false or a strength; undefined goes back to what the quality level says. */
  set(k: GfxKey, v?: boolean | number): void { if (v === undefined) delete own[k]; else own[k] = +v; watchers.forEach((f) => f()); },
  setQuality(q: Quality): void { if (q === level) return; level = q; watchers.forEach((f) => f()); },
  /** Runs after any change. Returns the function that stops it. */
  watch(f: () => void): () => void { watchers.add(f); return () => { watchers.delete(f); }; },
};
