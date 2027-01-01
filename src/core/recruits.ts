import type { GearId, TownLook } from './types';

/** Adventurers who can be signed into the guild. Each has a trade in a fight, a temper, and a look of their own. */
export type Role = 'tank' | 'healer' | 'mage' | 'archer' | 'twin' | 'support';
export interface Recruit { id: string; name: string; role: Role; title: string; gear: GearId; about: string; look: Partial<TownLook> }
export const RECRUITS: Recruit[] = [
  { id: 'hadric', name: 'Hadric', role: 'tank', title: 'Shield', gear: 'bulwark', about: 'Counts people before and after every fight. The numbers must match.',
    look: { fem: false, outfit: 'armour', hair: 'short', beard: 'full', hairColor: '#8f9298', skin: '#e0a981', eye: '#9a6a34', main: '#4b4e57', shirt: '#5c5a5e', legs: '#3a3f4c', trim: '#d3a04a', age: 0.45, size: 1.15, build: 'giant' } },
  { id: 'maelle', name: 'Maelle', role: 'healer', title: 'Healer', gear: 'mender', about: 'Gentle hands, sharp tongue. Will scold you while closing the wound.',
    look: { fem: true, outfit: 'robe', hair: 'long', hairColor: '#d09a5c', skin: '#f6d3b6', eye: '#4f9a6a', main: '#dfe8dc', shirt: '#f4efe0', legs: '#4f7f6c', trim: '#d8a84c', age: 0.15, size: 0.94, build: 'small' } },
  { id: 'corvane', name: 'Corvane', role: 'mage', title: 'Mage', gear: 'arcanist', about: 'Expelled from two academies, both of which are still smoking.',
    look: { fem: false, outfit: 'robe', hair: 'swept', beard: 'none', hairColor: '#dfe0ea', skin: '#f3d3c0', eye: '#8f5fe0', main: '#332f42', shirt: '#cfc6e0', legs: '#2c2840', trim: '#d8a84c', age: 0.15, size: 1.09, build: 'reed' } },
  { id: 'sorrel', name: 'Sorrel', role: 'archer', title: 'Archer', gear: 'longbow', about: 'Says little. Has already seen the thing you are about to point at.',
    look: { fem: true, outfit: 'coat', hair: 'ponytail', hairColor: '#a8452c', skin: '#efc3a0', eye: '#5a8a4a', main: '#47653c', shirt: '#dccfa8', legs: '#54432f', trim: '#c98f3e', age: 0.15, size: 1.03, build: 'lean' } },
  { id: 'rook', name: 'Rook', role: 'twin', title: 'Ring Blades', gear: 'twins', about: 'Never walks where a run will do. Bets on everything, loses, grins.',
    look: { fem: false, outfit: 'coat', hair: 'curly', beard: 'none', hairColor: '#2b2226', skin: '#c58a62', eye: '#d08a26', main: '#3a2a30', shirt: '#8a2f34', legs: '#2c2a32', trim: '#b9bfc9', age: 0.05, size: 0.93, build: 'wiry' } },
  { id: 'isaura', name: 'Isaura', role: 'support', title: 'Banner', gear: 'banner', about: 'Knows four hundred marching songs, and that you are tired.',
    look: { fem: true, outfit: 'coat', hair: 'bun', hairColor: '#1f1a20', skin: '#7c4f38', eye: '#8a5a34', main: '#a8662a', shirt: '#f0e4c8', legs: '#4a2f34', trim: '#f0d48a', age: 0.35, size: 1.1, build: 'strong' } },
];
for (const r of RECRUITS) r.look.gear = r.gear;
