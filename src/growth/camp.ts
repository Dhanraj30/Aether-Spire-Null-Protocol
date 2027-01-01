import type { Modifiers } from '../core/types';
import type { Dialogue } from '../ui/types';
import { ITEMS, type ItemId } from './content';
import type { Growth } from './growth';

/** From this bond on, the partner strikes together with the burst. */
export const JOINT_BOND = 40;
/** Playing time a meal lasts, in seconds. */
export const MEAL_TIME = 300;
export const MEALS = {
  broth: { name: 'Ember Broth', item: 'ember', n: 2, note: 'blows land 12 % harder', line: 'It bites back. I like a soup with opinions.' },
  stew: { name: 'Lake Stew', item: 'scale', n: 2, note: '30 more health', line: 'Scales and all? Fine. I have eaten worse in better company.' },
  tea: { name: 'Blue Tea', item: 'wick', n: 2, note: 'the burst charges half again as fast', line: 'It is cold and warm at once. Do not ask me how.' },
} as const satisfies Record<string, { name: string; item: ItemId; n: number; note: string; line: string }>;
export type MealId = keyof typeof MEALS;

/** Conversations by the fire, in order. Each opens at a bond and brings the two closer, once. {me} is the player's name. */
export const TALKS: { bond: number; title: string; lines: string[] }[] = [
  { bond: 0, title: 'Why did you start climbing?', lines: ['Everyone asks that. I used to say: for the view.', 'The truth is smaller. A door was open, and nobody told me not to.', 'And then it was a long way back down.'] },
  { bond: 22, title: 'You talk in your sleep', lines: ['I do not. What did I say?', 'Counting stairs. That sounds like me.', 'If I ever stop counting, {me}, wake me up.'] },
  { bond: 32, title: 'Who taught you to fight?', lines: ['Someone who hated losing more than they liked winning.', 'They said: watch the feet, never the face. I watched your feet for a whole day.', 'You step left when you are unsure. Now I stand on your left.'] },
  { bond: 42, title: 'That last fight', lines: ['You moved and I had already moved. Did you feel that?', 'I did not think about it. I only knew where you would be.', 'Next time you let everything go, do not wait for me. I will be there.'] },
  { bond: 56, title: 'What is at the top?', lines: ['A hundred floors, and I never made a plan for the hundred and first.', 'Maybe a small house. A bad cook. A window that faces down, for once.', 'You could visit. You could also just stay, {me}.'] },
];
const CLOSER = 7;

/** What two climbers do at a fire. */
export class Camp {
  meal: { id: MealId; left: number } | null = null;
  constructor(private g: Growth) {}
  get talk(): number { const k = TALKS.findIndex((_, i) => !this.g.flags.has(`camp-${i}`)); return k; }
  /** The next conversation, if the two are close enough for it. */
  get ready(): boolean { const k = this.talk; return k >= 0 && this.g.state.bond >= TALKS[k].bond; }
  speak(): Dialogue {
    const g = this.g, who = g.partnerName, k = this.talk, me = g.state.names[g.state.lead];
    if (k < 0) return { who, lines: ['We have said most of it, I think.', 'Quiet is good too.'] };
    if (!this.ready) return { who, lines: ['Not tonight. Ask me again when we have been through a little more.', 'Cover me when I call for it. That is how I get to know people.'] };
    const before = g.state.bond; g.flags.add(`camp-${k}`); g.state.bond = Math.min(100, before + CLOSER);
    g.bus.emit('toast', { text: before < JOINT_BOND && g.state.bond >= JOINT_BOND ? 'Two as One: your partner now strikes with your burst' : 'You two are closer now', tone: 'gold' });
    return { who, lines: TALKS[k].lines.map((l) => l.replace('{me}', me)) };
  }
  can(id: MealId): boolean { return this.g.count(MEALS[id].item) >= MEALS[id].n; }
  cook(id: MealId): boolean {
    const m = MEALS[id]; if (!this.can(id) || !this.g.take(m.item, m.n)) return false;
    this.meal = { id, left: MEAL_TIME }; this.g.bus.emit('toast', { text: `${m.name}: ${m.note}, for ${MEAL_TIME / 60} minutes`, tone: 'gold' }); return true;
  }
  /** Counts only while playing, not at the fire or in menus. */
  tick(dt: number): void { if (this.meal && (this.meal.left -= dt) <= 0) { this.g.bus.emit('toast', { text: `The ${MEALS[this.meal.id].name} has worn off`, tone: 'info' }); this.meal = null; } }
  season(m: Modifiers): Modifiers {
    m.joint = this.g.joined && this.g.state.bond >= JOINT_BOND; const id = this.meal?.id;
    if (id === 'broth') for (const k in m.damage) m.damage[k as keyof typeof m.damage] *= 1.12;
    if (id === 'stew') m.maxHp += 30;
    if (id === 'tea') m.perks = { ...m.perks, burst: (m.perks?.burst ?? 0) + 0.5 };
    return m;
  }
  recipe(id: MealId): string { const m = MEALS[id]; return `${m.name} (${m.n} ${ITEMS[m.item].name}, you have ${this.g.count(m.item)})`; }
  save(): [MealId, number] | null { return this.meal && [this.meal.id, Math.round(this.meal.left)]; }
  load(v: unknown): void { if (Array.isArray(v) && typeof v[0] === 'string' && Object.hasOwn(MEALS, v[0]) && typeof v[1] === 'number' && v[1] > 0) this.meal = { id: v[0] as MealId, left: Math.min(MEAL_TIME, v[1]) }; }
}
