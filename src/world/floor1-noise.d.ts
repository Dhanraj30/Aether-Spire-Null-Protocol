declare module 'fastnoise-lite' {
  export default class FastNoiseLite {
    static NoiseType: Record<'OpenSimplex2' | 'OpenSimplex2S' | 'Cellular' | 'Perlin' | 'ValueCubic' | 'Value', string>;
    static FractalType: Record<'None' | 'FBm' | 'Ridged' | 'PingPong', string>;
    constructor(seed?: number);
    SetNoiseType(t: string): void; SetFractalType(t: string): void; SetFractalOctaves(n: number): void; SetFrequency(f: number): void; SetSeed(s: number): void;
    GetNoise(x: number, y: number, z?: number): number;
  }
}
