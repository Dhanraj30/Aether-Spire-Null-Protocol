import type { FloorId, Weapon } from '../core/types';

export const WEAPONS: Record<string, Weapon> = {
  wayfarer: { id: 'wayfarer', name: "Wayfarer's Edge", desc: 'Plain steel, honestly balanced. Everyone starts somewhere.', power: 1, color: '#6fe9f5' },
  cinderbrand: { id: 'cinderbrand', name: 'Cinderbrand', desc: 'Reforged from the Warlord\'s second blade. Still warm in rain.', power: 1.14, color: '#ff3b52' },
  unsigned: { id: 'unsigned', name: 'Hollis, Signed', desc: 'The first blade Brannoc ever put a name to. It is not his own.', power: 1.32, color: '#ffc766' },
  tidewake: { id: 'tidewake', name: 'Tidewake', desc: 'Lake glass over a drowned core. It hums before bad weather.', power: 1.28, color: '#4fe0c8' },
  rimeheart: { id: 'rimeheart', name: 'Rimeheart', desc: 'Split from the Giant\'s chest in one clean piece. It ticks, very slowly, like a pond in March.', power: 1.42, color: '#8fdcff' },
  driftfang: { id: 'driftfang', name: 'Driftfang', desc: 'Whale bone and blue steel. The bear kept it with the fish, which it seems to resent.', power: 1.5, color: '#bfe8ff' },
  nulledge: { id: 'nulledge', name: 'Null Edge', desc: 'The Sentinel\'s own silence, cut down to a size you can carry.', power: 1.55, color: '#a06bff' },
  hartsong: { id: 'hartsong', name: 'Hartsong', desc: 'Found in the roots on Windfall Downs. The crystal in it grows a little each spring.', power: 1.18, color: '#8df0c8' },
  duskwing: { id: 'duskwing', name: 'Duskwing', desc: 'Light as a leaf and warm as a lamp. Moths follow you now.', power: 1.38, color: '#ffd98a' },
  lastlight: { id: 'lastlight', name: 'Last Light', desc: 'Somebody stayed with this sword to the end. It has not forgotten.', power: 1.62, color: '#bcd8ff' },
  nightlamp: { id: 'nightlamp', name: 'Nightlamp', desc: 'Nine small lights live in the blade. They quarrel over who gets the tip.', power: 1.66, color: '#ffe9a0' },
  waymark: { id: 'waymark', name: 'Waymark', desc: 'Odalys had it etched with every path you walked for her map.', power: 1.7, color: '#ff9f6a' },
  dawnward: { id: 'dawnward', name: 'Dawnward', desc: 'Kept behind the first seal. It is always a little warm on the side that faces east.', power: 1.3, color: '#ffcf6a' },
  stillwater: { id: 'stillwater', name: 'Stillwater', desc: 'Kept behind the lake\'s seal. Hold it level and it shows you the sky.', power: 1.56, color: '#7fe9ff' },
  heldtide: { id: 'heldtide', name: 'Held Tide', desc: 'Kept behind the harbour\'s seal. A whole wave is waiting in it, and it is very patient.', power: 1.7, color: '#6fc8ff' },
  nightfall: { id: 'nightfall', name: 'Unlit Star', desc: 'Kept behind the last seal. Dark until it is needed, and then very bright.', power: 1.84, color: '#c39bff' },
};
export const FLOOR_REWARD: Record<FloorId, string> = { 1: 'cinderbrand', 22: 'tidewake', 41: 'rimeheart', 75: 'nulledge' };

export const ITEMS = {
  ember: { id: 'ember', name: 'Ember Shard', desc: 'A sliver of Shardling that refuses to go cold.' },
  scale: { id: 'scale', name: 'Lake Scale', desc: 'Shed by a Bogcrawler. Fishermen swear by them.' },
  rime: { id: 'rime', name: 'Rime Fang', desc: 'From a Rime Wolf. Leave it in a drink and the drink stays cold all day.' },
  wick: { id: 'wick', name: 'Blue Wick', desc: 'All that is left of a Gravewisp. It still leans toward the light.' },
  honey: { id: 'honey', name: 'Down Honey', desc: 'Honeycomb from the Windfall hives. Somebody in the meadow would love this.' },
  songleaf: { id: 'songleaf', name: 'Page of a Song', desc: 'Three verses, kept in three places nobody was meant to look.' },
  bell: { id: 'bell', name: "Pell's Bell", desc: 'A thank-you. It rings slightly flat.' },
} as const;
export type ItemId = keyof typeof ITEMS;

// ---------- the smith ----------
export const MAX_FORGE = 3;
/** Each step adds this share of the blade's power. */
export const FORGE_STEP = 0.04;
export const FORGE_STEPS = ['As it was found', 'Edge polished and engraved', 'Guard and pommel made richer', 'Runes woken, and the blade drawn longer'] as const;
type Cost = Partial<Record<ItemId, number>>;
/** Everything here is dropped by common enemies. A blade asks for what the floor it comes from has. */
const COSTS: Record<'ember' | 'scale' | 'rime' | 'wick', [Cost, Cost, Cost]> = {
  ember: [{ ember: 3 }, { ember: 6 }, { ember: 8, scale: 3 }],
  scale: [{ scale: 3 }, { scale: 5, ember: 3 }, { scale: 8, ember: 5 }],
  rime: [{ rime: 3 }, { rime: 5, scale: 2 }, { rime: 8, scale: 4 }],
  wick: [{ wick: 3 }, { wick: 5, scale: 2 }, { wick: 8, scale: 4 }],
};
const FROM: Record<string, keyof typeof COSTS> = { tidewake: 'scale', duskwing: 'scale', rimeheart: 'rime', driftfang: 'rime', heldtide: 'rime', nulledge: 'wick', lastlight: 'wick', nightlamp: 'wick', waymark: 'scale' };
/** Price of the next step for a blade at this level, or null when it is finished. */
export const forgeCost = (id: string, level: number): [ItemId, number][] | null => (level >= MAX_FORGE ? null : (Object.entries(COSTS[FROM[id] ?? 'ember'][level]) as [ItemId, number][]));
export const powerOf = (w: Weapon, level = w.level ?? 0): number => w.power * (1 + FORGE_STEP * level);

