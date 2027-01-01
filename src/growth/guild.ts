import { PARTY } from '../combat/party';
import { RECRUITS, type Recruit } from '../core/recruits';
import type { Dialogue } from '../ui/types';
import type { Growth } from './growth';

/** The player's own guild: what it is called and who is on the road with them. */
export interface GuildState { name: string | null; party: string[] }
export const GUILD_NAMES = ['The Open Door', 'Lanternbearers', 'Ninth Bell', 'The Long Climb'];
export function tidyGuild(v: unknown): GuildState {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>, party: string[] = [];
  for (const id of Array.isArray(o.party) ? o.party : []) if (typeof id === 'string' && RECRUITS.some((r) => r.id === id) && !party.includes(id) && party.length < PARTY.max) party.push(id);
  return { name: typeof o.name === 'string' && GUILD_NAMES.includes(o.name) ? o.name : null, party };
}
/** hello: before they know you; does: what they bring to a fight; yes, home: joining and going back; road: while they travel with you. */
const SAY: Record<string, { hello: string[]; does: string; yes: string; home: string; road: string }> = {
  hadric: { hello: ['You count as two. Good. I like an even number.', 'I stand in front. It is not complicated work, but somebody has to be large.'], does: 'I shout, they come to me instead of you. The shield does the rest. The hammer is for when they will not listen.', yes: 'Then we are one more. I will count again tonight.', home: 'Everyone who left came back. That is the number I wanted.', road: 'All here. I checked.' },
  maelle: { hello: ['Sit. No, show me the other arm. Who bandaged this, a goose?', 'I mend people. I would rather they stopped breaking.'], does: 'When you are hurt I close it. When somebody falls, they get up faster with me near. Do not take that as permission.', yes: 'Fine. But you drink water when I say so.', home: 'Go on, then. And keep that dry!', road: 'Still in one piece? Let us keep it that way.' },
  corvane: { hello: ['Mind the book. It bites people who read over my shoulder.', 'Two academies asked me to leave. The third has not been built yet.'], does: 'I stay well back and drop a piece of the night sky on whatever you are fighting. On everything beside it, too.', yes: 'Excellent. Stand a little to the left of whatever I am looking at.', home: 'I shall be by the board, improving the grammar.', road: 'The book says we are close. The book always says that.' },
  sorrel: { hello: ['Two behind the hill. One on the roof. They are only pigeons.', 'You walk loudly. It is useful. They all look at you.'], does: 'I shoot from far off. I do not miss much.', yes: 'I saw that coming.', home: 'I will keep watch here.', road: 'Nothing behind us. Yet.' },
  rook: { hello: ['A coin says you cannot outrun me to the gate. Two coins. All right, three.', 'They come back when I throw them. Usually.'], does: 'Ring blades, one for each hand. I get close, I get out, nobody knows which way I went. Including me!', yes: 'Ha! I had money on you asking. I owe myself a drink.', home: 'I was winning, just so you know.', road: 'Are we running? We could be running.' },
  isaura: { hello: ['You look tired. I have a song for tired. I have eleven, in fact.', 'A banner tells your friends where you are. It tells the others, too. Good.'], does: 'I raise the standard and sing, and for a while everybody hits harder. Even the shy ones.', yes: 'Then let them see us coming!', home: 'I will keep the fire and the tune.', road: 'Left foot, right foot. The song does the rest.' },
};

export class Guild {
  constructor(private g: Growth) {}
  /** Set by the game: the party has changed. */
  onParty: ((ids: readonly string[]) => void) | null = null;
  private get s(): GuildState { return this.g.state.guild; }
  get name(): string { return this.s.name ?? 'Your guild'; }
  has(id: string): boolean { return this.s.party.includes(id); }
  private changed(): void { this.g.refreshQuests(); this.onParty?.(this.s.party); this.g.bus.emit('quest', { id: 'guild', done: false }); }
  join(id: string): boolean { if (!this.g.joined || this.has(id) || this.s.party.length >= PARTY.max || !RECRUITS.some((r) => r.id === id)) return false; this.s.party.push(id); this.changed(); return true; }
  leave(id: string): boolean { if (!this.has(id)) return false; this.s.party = this.s.party.filter((x) => x !== id); this.changed(); return true; }
  found(name: string): void { if (!GUILD_NAMES.includes(name)) return; this.s.name = name; this.g.bus.emit('toast', { text: `Guild founded: ${name}`, tone: 'gold' }); this.changed(); }
  private naming(who: string, first: string): Dialogue { return { who, lines: [first, 'One thing is missing. A guild needs a name over the door. What shall I paint?'], choices: GUILD_NAMES.map((n) => ({ label: n, pick: () => { this.found(n); this.g.reply({ who, lines: [`${n}. Yes. That will look well up there.`] }); } })) }; }
  speak(name: string): Dialogue | null {
    const r = RECRUITS.find((q) => q.name === name); if (!r) return null; const q = SAY[r.id], { g } = this, bye = { label: 'Leave', pick: () => {} };
    if (!g.joined) return { who: name, lines: [q.hello[0], 'Come back when you are not walking alone. Two is where a guild starts.'] };
    if (this.has(r.id)) return { who: name, lines: [q.road], choices: [{ label: 'Stay with us', pick: () => {} }, { label: 'Wait at the lodge', pick: () => { this.leave(r.id); g.reply({ who: name, lines: [q.home] }); } }] };
    const ask = { label: 'How do you fight?', pick: () => g.reply({ who: name, lines: [q.does], choices: this.offers(r, bye) }) }; return { who: name, lines: q.hello, choices: [...this.offers(r), ask, bye] };
  }
  private offers(r: Recruit, ...more: { label: string; pick(): void }[]) {
    const q = SAY[r.id], { g } = this, full = this.s.party.length >= PARTY.max;
    return [{ label: full ? `Join us (${PARTY.max} travel with you already)` : 'Join us', pick: () => { if (this.join(r.id)) { g.bus.emit('toast', { text: `${r.name} joins the party`, tone: 'gold' }); g.reply(this.s.name ? { who: r.name, lines: [q.yes] } : this.naming(r.name, q.yes)); } else g.reply({ who: r.name, lines: ['Five on the road is as many as one fire can feed. Ask somebody to wait at the lodge first.'] }); } }, ...more];
  }
}
