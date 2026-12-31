/** What the player chooses on the character screen. Pure data: no engine, no page. */
export type Who = 'hero' | 'vanguard';
export interface LeadLook { hair: string; eye: string; skin: string; cloth: string; tall: number }
export type Part = 'hair' | 'eye' | 'skin' | 'cloth';
export const WHO: Who[] = ['hero', 'vanguard'];
/** The colours the two were painted with. Choosing them again gives back the original textures untouched. */
export const BASE_LOOK: Record<Who, LeadLook> = {
  hero: { hair: '#2f3a63', eye: '#4f93c8', skin: '#fbdcc0', cloth: '#35588f', tall: 1 },
  vanguard: { hair: '#c9d0de', eye: '#7a5fb5', skin: '#fbdccb', cloth: '#a3213a', tall: 1 },
};
const own = (p: Part, name: Record<Who, string>) => (w: Who): [string, string] => [name[w], BASE_LOOK[w][p]];
const hair = own('hair', { hero: 'Midnight', vanguard: 'Silver' }), eye = own('eye', { hero: 'Sky', vanguard: 'Violet' }), skin = own('skin', { hero: 'Fair', vanguard: 'Fair' }), cloth = own('cloth', { hero: 'Azure', vanguard: 'Crimson' });
/** Name and colour, the character's own first. */
export function swatches(w: Who, p: Part): [string, string][] {
  switch (p) {
    case 'hair': return [hair(w), ['Raven', '#26242c'], ['Chestnut', '#6e4027'], ['Copper', '#b4532a'], ['Honey', '#c8944a'], w === 'hero' ? ['Silver', '#c9d0de'] : ['Midnight', '#2f3a63'], ['Rose', '#c9788d'], ['Moss', '#4b6f52']];
    case 'eye': return [eye(w), ['Leaf', '#4f9a4a'], ['Amber', '#d08a26'], ['Hazel', '#8a5a30'], ['Ember', '#c0443a'], w === 'hero' ? ['Violet', '#7a5fb5'] : ['Sky', '#4f93c8'], ['Slate', '#6b7a8c']];
    case 'skin': return [skin(w), ['Peach', '#efbf9b'], ['Honey', '#d9a273'], ['Bronze', '#b57a4e'], ['Umber', '#8a5636'], ['Deep', '#633a26']];
    case 'cloth': return [cloth(w), w === 'hero' ? ['Crimson', '#96263a'] : ['Azure', '#35588f'], ['Forest', '#2f6a46'], ['Violet', '#5d4096'], ['Ember', '#b65f28'], ['Teal', '#1f7078'], ['Slate', '#454c5a']];
  }
}
export const TALL: [string, number][] = [['Shorter', 0.95], ['Middle', 1], ['Taller', 1.05]];
export const NAME_MAX = 14;

const HEX = /^#[0-9a-f]{6}$/i;
/** Letters of any script, marks, spaces, apostrophes and hyphens. */
export function tidyName(v: unknown, fallback: string): string {
  if (typeof v !== 'string') return fallback;
  const s = [...v.normalize('NFC').replace(/[^\p{L}\p{M}\p{N}' \-]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, NAME_MAX).join('').trim();
  return s || fallback;
}
export function tidyLook(v: unknown, w: Who): LeadLook {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>, b = BASE_LOOK[w];
  const c = (p: Part) => (typeof o[p] === 'string' && HEX.test(o[p] as string) ? (o[p] as string).toLowerCase() : b[p]);
  return { hair: c('hair'), eye: c('eye'), skin: c('skin'), cloth: c('cloth'), tall: TALL.some(([, t]) => t === o.tall) ? (o.tall as number) : 1 };
}
export function randomLook(w: Who, r: () => number = Math.random): LeadLook {
  const one = <T,>(a: T[]) => a[Math.min(a.length - 1, Math.floor(r() * a.length))];
  return { hair: one(swatches(w, 'hair'))[1], eye: one(swatches(w, 'eye'))[1], skin: one(swatches(w, 'skin'))[1], cloth: one(swatches(w, 'cloth'))[1], tall: one(TALL)[1] };
}
