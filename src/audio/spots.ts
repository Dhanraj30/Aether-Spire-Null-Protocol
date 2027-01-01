import type { FloorId } from '../core/types';

export type SpotKind = 'fire' | 'stream' | 'trickle' | 'fall' | 'lake' | 'frogs' | 'leaves' | 'wheat' | 'drips' | 'hens';
/** Something in the world with a sound of its own; r is how far off it can just be heard. */
export interface SoundSpot { kind: SpotKind; x: number; z: number; r: number; gain?: number }

/** Floor 22's brook; follows STREAM in world/floor22-land.ts, which is not imported so that floor stays a file of its own. */
const BROOK = [[-47, -22], [-50, -29], [-53.4, -37], [-56.2, -44.5], [-58.4, -50.7], [-62, -61.5], [-62.8, -68], [-61.9, -75], [-60, -84]];
export const SPOTS: Record<FloorId, SoundSpot[]> = {
  1: [
    { kind: 'fire', x: -7, z: -55, r: 9 }, { kind: 'fire', x: 7, z: -55, r: 9 },
    { kind: 'stream', x: -16.2, z: -61, r: 17 },        // mill wheel
    { kind: 'trickle', x: 10.2, z: -75, r: 8 },          // market well
    { kind: 'fall', x: 19.5, z: -33, r: 26, gain: 0.8 }, // water leaving the meadow for the clouds
    { kind: 'trickle', x: -110, z: -50, r: 9 }, { kind: 'hens', x: -105, z: -48.5, r: 13 }, { kind: 'hens', x: -116.5, z: -51.5, r: 13 },
    { kind: 'leaves', x: -74, z: -41.4, r: 16 },         // windmill
    { kind: 'leaves', x: -20, z: -78, r: 12, gain: 0.7 }, { kind: 'fire', x: -114, z: -91, r: 10, gain: 0.7 },
    { kind: 'fire', x: 200, z: -66, r: 18 }, { kind: 'fire', x: 200, z: -29, r: 16 }, { kind: 'fire', x: 200, z: -100, r: 12 },
  ],
  22: [
    { kind: 'fire', x: -4.2, z: -78, r: 11 },
    { kind: 'lake', x: 0, z: 0, r: 46 }, { kind: 'fall', x: 0, z: 50, r: 66 }, { kind: 'fall', x: 36, z: 42, r: 40, gain: 0.7 },
    // the brook, as a chain of points
    ...BROOK.map(([x, z]) => ({ kind: 'stream' as const, x, z, r: 11, gain: 0.62 })), { kind: 'frogs', x: -60, z: -85.2, r: 24 }, { kind: 'frogs', x: 15, z: -26, r: 20, gain: 0.7 },
    { kind: 'leaves', x: -29, z: -109, r: 16 }, { kind: 'leaves', x: -19, z: -123, r: 16 }, { kind: 'leaves', x: -10, z: -137, r: 15 },
    { kind: 'fall', x: -52, z: -151, r: 34 }, { kind: 'drips', x: -30, z: -145, r: 16 },
    { kind: 'drips', x: 200, z: -100, r: 18 }, { kind: 'drips', x: 200, z: -66, r: 24 }, { kind: 'drips', x: 233, z: -66, r: 14 }, { kind: 'drips', x: 200, z: -29, r: 22 },
  ],
  41: [
    { kind: 'fire', x: -4, z: -77.5, r: 11 }, { kind: 'fire', x: -80, z: -61, r: 11 }, { kind: 'drips', x: -86, z: -99, r: 10 },
    { kind: 'leaves', x: -54, z: -80, r: 18, gain: 0.6 },
    { kind: 'drips', x: 200, z: -100, r: 18 }, { kind: 'drips', x: 200, z: -66, r: 24 }, { kind: 'drips', x: 200, z: -29, r: 22 },
  ],
  75: [
    { kind: 'fire', x: 10.4, z: -72.2, r: 11 }, { kind: 'fire', x: 0, z: -78, r: 12, gain: 0.5 }, { kind: 'leaves', x: -80, z: -60, r: 22, gain: 0.5 },
    { kind: 'fire', x: 200, z: -66, r: 16, gain: 0.6 }, { kind: 'fire', x: 200, z: -29, r: 14, gain: 0.6 },
  ],
};
