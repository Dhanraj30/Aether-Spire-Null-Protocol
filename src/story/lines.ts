import type { Dialogue } from '../ui/types';
import type { Growth } from '../growth/growth';
import { FLOORS, NAMES } from '../core/data';

type Choice = NonNullable<Dialogue['choices']>[number];
const reply = (g: Growth, who: string, label: string, act: () => void, ...lines: string[]): Choice => ({ label, pick: () => { act(); g.reply({ who, lines }); } });

/** The first conversation of a climb. Signing happens even when it is closed half way: see opening.ts. */
export function ledger(g: Growth): Dialogue {
  const me = g.state.names[g.state.lead], other = g.partnerName, who = NAMES.registrar, she = g.state.lead === 'hero' ? 'she' : 'he';
  const end = [`Everybody says that on page one.`, `${other} went out through the arch at dawn, alone, and the road has been loud since. If ${she} is still standing, ${she} could use a second line in the book too.`];
  return { who, lines: [`There. ${me}, in ink. Now the Spire has to put up with you.`, 'Name, blade, boots. And one line I cannot fill in: who climbs with you?'], choices: [
    reply(g, who, 'I climb alone.', () => g.trait('lonewolf', 6), ...end),
    reply(g, who, 'I have not met them yet.', () => g.trait('altruist', 6), 'Then leave room for the name. People forget to.', ...end.slice(1)),
  ] };
}

/** After the fight on the road. */
export function meeting(g: Growth): Dialogue {
  const me = g.state.names[g.state.lead], who = g.partnerName, lyra = g.state.lead === 'hero';
  const lines = lyra
    ? ['You cut exactly where I was not looking. Do you do that on purpose?', `${who}. I hold the front. I am told I hold it for too long.`]
    : ['I had a plan for the last one. You were quicker than the plan.', `${who}. I go in fast and think about it afterwards. It has worked so far, mostly.`];
  const on = lyra
    ? [`${me}, then. I keep the shield up, you keep them busy. Call me when it gets heavy.`, `The great gate is locked and the way to open it lies west, under a hill. There is a village first. They have bread.`]
    : [`${me}. Good. You hold them, I go round. Call me when it gets heavy.`, `The great gate is locked and the way to open it lies west, under a hill. There is a village first. I smelled bread.`];
  return { who, lines, choices: [
    reply(g, who, 'I saw an opening.', () => g.trait('tactician', 6), lyra ? 'So did I. It is strange to see the same one.' : 'Most people only see the teeth.', ...on),
    reply(g, who, 'You looked as if you needed a hand.', () => g.trait('altruist', 6), lyra ? 'I did. I will deny it by supper.' : 'I did, a little. Thank you.', ...on),
    reply(g, who, 'I had it handled.', () => g.trait('lonewolf', 5), lyra ? 'Of course. And I was only resting my shield.' : 'Then we both did. That is twice as handled.', ...on),
  ] };
}

/** Said once each, on the way, in the order they are reached. {me} is the played character. */
export const ON_THE_WAY: { floor: number; place: string; text: string[] }[] = [
  { floor: 1, place: 'field', text: ['The arena is straight on. Not yet. West, over the grass.'] },
  { floor: 1, place: 'wilds', text: ['Look at that. The whole hill is moving.', 'I walked this road twice and never looked up.'] },
  { floor: 1, place: 'village', text: ['Smoke from every chimney. Somebody up here decided to stay.', 'Ask Old Harrow about the hill, {me}. He watches it as if it owed him money.'] },
  { floor: 1, place: 'meadow', text: ['Shh. Listen. Nothing wants to eat us here.'] },
  { floor: 1, place: 'cross', text: ['Three ways, and no sign says which one is right. I like that.'] },
  { floor: 1, place: 'abbey', text: ['They climbed before us. Someone still sweeps the steps.'] },
  { floor: 1, place: 'cave', text: ['Stay close. My voice comes back a moment late in here.'] },
  { floor: 22, place: 'town', text: ['It smells of rain and pine. We came a long way up, {me}.'] },
  { floor: 22, place: 'wilds', text: ['The trees stop talking when we pass. Did you notice?'] },
  { floor: 22, place: 'village', text: ['Lanterns on every porch. They are waiting for someone.'] },
  { floor: 41, place: 'town', text: ['There are lamps under the ice, {me}. Somebody is still lighting them.'] },
  { floor: 41, place: 'wilds', text: ['Walk where I walk. If it sings, stand still.'] },
  { floor: 41, place: 'village', text: ['Every door a different colour. They must be so tired of white.'] },
  { floor: 75, place: 'town', text: ['No sky. I did not think I would miss it this much.'] },
  { floor: 75, place: 'village', text: ['A light in every window. That is the bravest thing I have seen up here.'] },
];
export const HOME = (g: Growth): string => `${FLOORS[1].village.name}: ${g.partnerName} walks with you now`;
