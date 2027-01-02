import type { Entity } from '../core/types';

export type RGB = readonly [number, number, number];
/**
 * The hand each fighter is drawn with. ink: a violet-white line in night blue, splashed with magenta. flame: crimson ribbons, a gold blade, broken ground.
 * edge: the bright line, body: the stroke itself, hot: the splash, dark: what is left behind, trail: the ribbon at the blade.
 */
export interface Paint { id: 'ink' | 'flame'; who: string; /** Number of the second colour inside a stroke, see ACCENT. */ n: number; /** Blows throw stones too. */ stone?: boolean; edge: RGB; body: RGB; hot: RGB; dark: RGB; trail: RGB; flash: string }
const INK: Paint = { id: 'ink', who: 'kael', n: 0, edge: [0.8, 0.66, 1], body: [0.1, 0.16, 0.95], hot: [1, 0.03, 0.34], dark: [0.035, 0.03, 0.2], trail: [0.42, 0.24, 1], flash: '#1c1450' };
const FLAME: Paint = { id: 'flame', who: 'lyra', n: 1, stone: true, edge: [1, 0.74, 0.36], body: [1, 0.09, 0.13], hot: [1, 0.45, 0.06], dark: [0.32, 0.01, 0.05], trail: [1, 0.2, 0.16], flash: '#561a08' };
/** The guild, each by their trade. */
const GUILD: Record<string, Paint> = {
  Hadric: { id: 'flame', who: 'hadric', n: 2, stone: true, edge: [1, 0.86, 0.55], body: [0.62, 0.3, 0.07], hot: [1, 0.55, 0.12], dark: [0.12, 0.07, 0.04], trail: [0.85, 0.45, 0.12], flash: '#4a2c0a' },
  Rook: { id: 'ink', who: 'rook', n: 3, edge: [1, 0.84, 0.8], body: [0.5, 0.01, 0.04], hot: [1, 0.16, 0.05], dark: [0.05, 0.0, 0.02], trail: [0.85, 0.05, 0.07], flash: '#4a0a0c' },
  Isaura: { id: 'flame', who: 'isaura', n: 4, edge: [1, 0.96, 0.75], body: [1, 0.52, 0.05], hot: [1, 0.8, 0.25], dark: [0.3, 0.12, 0.02], trail: [1, 0.66, 0.15], flash: '#4a3408' },
  Sorrel: { id: 'flame', who: 'sorrel', n: 5, edge: [0.86, 1, 0.6], body: [0.1, 0.62, 0.16], hot: [0.55, 0.95, 0.2], dark: [0.02, 0.16, 0.06], trail: [0.3, 0.9, 0.3], flash: '#12380f' },
  Corvane: { id: 'ink', who: 'corvane', n: 6, edge: [0.72, 0.95, 1], body: [0.22, 0.03, 0.72], hot: [0.62, 0.12, 1], dark: [0.05, 0.01, 0.2], trail: [0.25, 0.75, 1], flash: '#2a0f58' },
  Maelle: { id: 'flame', who: 'maelle', n: 7, edge: [1, 0.95, 0.9], body: [1, 0.36, 0.56], hot: [0.5, 1, 0.74], dark: [0.1, 0.3, 0.2], trail: [0.6, 1, 0.8], flash: '#17402c' },
};
/** Shader text: the second colour by Paint.n. */
export const ACCENT = `vec3 accent(float n){ return n<0.5?vec3(1.0,0.03,0.34):n<1.5?vec3(1.0,0.62,0.16):n<2.5?vec3(0.34,0.24,0.18):n<3.5?vec3(1.0,0.16,0.05):n<4.5?vec3(0.1,0.62,0.6):n<5.5?vec3(0.75,1.0,0.35):n<6.5?vec3(0.2,0.8,1.0):vec3(0.5,1.0,0.74); }`;
/** Kael and Lyra, whoever plays them, and the guild members on the road; nobody else has a hand of their own. */
export const paintOf = (e: Entity | undefined | null): Paint | null => !e || e.kind === 'mob' || e.kind === 'boss' ? null : e.archetype === 'hero' ? INK : e.archetype === 'vanguard' ? FLAME : e.kind === 'ally' ? GUILD[e.name] ?? null : null;
