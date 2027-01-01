import { isleAt, SKIES } from './sky';
import { LOOKS, MORE } from './folk';
import { LODGES, lodgePeople } from './lodge';
import type { Archetype, Circle, Find, FloorId, NpcSpawn, SkillId, V2 } from './types';
/** Every player-facing name lives here, so renaming never touches game code. */
export const TITLE = 'Aether Spire: Null Protocol';
export const NAMES = {
  hero: 'Kael', partner: 'Lyra', smith: 'Brannoc', climber: 'The Climber', registrar: 'Ilse',
  switch: 'Switch', heal: 'Heal', burst: 'Burst', assist: 'System Assist',
} as const;
export const SKILLS: Record<SkillId, { name: string; hits: number; dur: number; gesture: string }> = {
  basic:  { name: 'Quick Cut',      hits: 1,  dur: 0.40, gesture: 'any stroke' },
  heavy:  { name: 'Breaking Blow',  hits: 1,  dur: 0.95, gesture: 'hold, then let go' },
  slash:  { name: 'Meteor Line',    hits: 2,  dur: 0.65, gesture: 'diagonal line' },
  zed:    { name: 'Tri-Arc Rush',   hits: 4,  dur: 1.00, gesture: 'Z' },
  circle: { name: 'Aegis Ring',     hits: 1,  dur: 0.60, gesture: 'circle' },       // parry stance, then a counter hit
  cross:  { name: 'Twin-Fang Sync', hits: 16, dur: 2.20, gesture: 'X in two strokes' },
  burst:  { name: 'Null Cascade',   hits: 8,  dur: 1.60, gesture: 'Burst when the meter is full' },
};
/**
 * Floor layout, the same for every floor. Player walks +Z:
 * town (safe) -> field (mobs) -> gate -> arena (guardian).
 */
export const LAYOUT = {
  town:  { x: 0, z: -78, r: 24 },
  field: { x: 0, z: -40, halfW: 11, z0: -56, z1: -20 },  // walkway, |x| <= halfW
  arena: { x: 0, z: 0, r: 18 },
  gateZ: -18,
  spawn: { x: 0, z: -90, yaw: 0 },
  smith: { x: -14, z: -76, yaw: Math.PI / 2 },
  /** Moves to the crossroads when that country is built. */
  climber: { x: -151.4, z: -134.6, yaw: -0.24 },
};
/** The climbers' ledger, a few steps from where a new climb begins. */
export const LEDGER = { x: 1.6, z: -86.2, yaw: -2.75 };
/** Where the partner holds the road until the two meet. */
export const MEET = { x: 0.8, z: -44.5, yaw: Math.PI };
/**
 * The dungeon under every floor: one plan, built far to the east of the floor and dressed differently each time.
 * Entered through FloorDef.cave. hall -> gallery -> vault (the sigil); a side passage leads to the secret room.
 */
export const DUNGEON = {
  /** Everything with x beyond this is underground. */
  x: 150,
  start: { x: 200, z: -105, yaw: 0 }, exit: { x: 200, z: -108 },
  hall: { x: 200, z: -100, r: 9 }, gallery: { x: 200, z: -66, r: 14 }, secret: { x: 233, z: -66, r: 7 }, vault: { x: 200, z: -29, r: 13 },
  /** Passages, overlapping the rooms they join. */
  ways: [{ x0: 197.6, x1: 202.4, z0: -93, z1: -78 }, { x0: 212, x1: 228, z0: -67.6, z1: -64.4 }, { x0: 197.6, x1: 202.4, z0: -54, z1: -40 }],
  mobs: [{ x: 194, z: -70 }, { x: 206, z: -62 }, { x: 201, z: -58 }, { x: 194, z: -27 }, { x: 206, z: -27 }] as V2[],
  elder: { x: 200, z: -24 },
  /** The round door behind the sigil, and the three stones that open it. */
  seal: { x: 200, z: -16.6 }, stones: [{ x: 192.2, z: -25.5 }, { x: 207.8, z: -25.5 }, { x: 207, z: -35.6 }] as V2[],
};
/** The chamber behind the seal, where the floor's great sword waits. Built and lit on its own, like the hall. */
export const SHRINE = { x: 200, z: 5, r: 10.6, start: { x: 200, z: -3.6, yaw: 0 }, exit: { x: 200, z: -5 }, /** Nobody walks up the steps. */ steps: 2.7 };
/** Night camp: a scene of its own, reached from a cold ring of stones on each floor. Seats are measured from the fire. */
export const CAMP = { x: 900, z: 900, seats: [{ x: -1.62, z: 0.5, yaw: 1.95 }, { x: 1.62, z: 0.5, yaw: -1.95 }] } as const;
export const CAMPS: Record<FloorId, { x: number; z: number }> = { 1: { x: -144, z: -31.4 }, 22: { x: -67, z: -96.5 }, 41: { x: -67.5, z: -88.5 }, 75: { x: -70, z: -90.5 } };
export const inShrine = (x: number, z: number): boolean => x > 150 && z > -9 && z < 20;
/**
 * The Climbers' Hall: one room, built far from the floor like the dungeon and entered through a door in the market.
 * x runs across the room, z from the door to the notice board.
 */
export const HALL = {
  x0: 189.6, x1: 210.4, z0: 31.4, z1: 50.4,
  start: { x: 200, z: 33.6, yaw: 0 }, exit: { x: 200, z: 31.8 },
  /** Where the board is read from, across the counter. */
  board: { x: 199.4, z: 44.3 },
  door: { x: 12.8, z: -93.2, yaw: -0.698 },
};
export const inHall = (x: number, z: number): boolean => x > 150 && z > 26;
export interface FloorDef {
  id: FloorId; name: string; town: string; arena: string;
  boss: Archetype; bossName: string; bossHp: number; mob: Archetype; mobName: string;
  mobs: V2[]; npcs: NpcSpawn[];
  /** Open country beside the road, as overlapping circles. The first one opens onto the field; keep z + r below -20. */
  wilds: Circle[]; wildsName: string;
  /** Named spots inside the open country; the first match counts. */
  places?: (Circle & { id: string; name: string; note: string })[];
  /** Flat ground for fights: drawn level, so warnings lie flat on it. */
  camps: Circle[];
  wildMobs: V2[];
  rare: Archetype; rareName: string; rareAt: V2;
  finds: Find[]; /** Name of the sword chamber. */ shrine: string;
  village: Circle & { name: string };
  /** The way down: stand here to enter. yaw faces out of the cave mouth. */
  cave: V2 & { yaw: number; name: string };
  elderName: string;
}
const mobs: V2[] = [{ x: -5, z: -50 }, { x: 5, z: -46 }, { x: 0, z: -38 }, { x: -6, z: -31 }, { x: 6, z: -29 }];
export const FLOORS: Record<FloorId, FloorDef> = {
  1: {
    id: 1, name: 'Emerald Citadel', town: 'Celestial Market', arena: 'Stone Arena',
    shrine: 'First Light', boss: 'ignis', bossName: 'Ignis Warlord', bossHp: 1500, mob: 'shardling', mobName: 'Shardling', mobs,
    npcs: [
      { archetype: 'smith', name: NAMES.smith, ...LAYOUT.smith },
      { archetype: 'merchant', name: 'Maren', x: 14, z: -80, yaw: -Math.PI / 2 },
      { archetype: 'townsfolk', name: 'Pell', x: 6, z: -70, yaw: 2.6 },
      { archetype: 'townsfolk', name: 'Isolde', x: 7.4, z: -71.4, yaw: -0.6 },
      { archetype: 'guard', name: 'Gate Guard', x: -4.5, z: -58, yaw: Math.PI },
      { archetype: 'guard', name: 'Gate Guard', x: 4.5, z: -58, yaw: Math.PI },
      { archetype: 'townsfolk', name: 'Odalys', x: -17, z: -39, yaw: 2.2 },
      { archetype: 'townsfolk', name: 'Corin', x: -52, z: -57, yaw: 1.2 },
      { archetype: 'climber', name: NAMES.climber, ...LAYOUT.climber },
      { archetype: 'townsfolk', name: 'Nim', x: -105, z: -46, yaw: 2 },
      { archetype: 'merchant', name: 'Berrin', x: -115, z: -54, yaw: 1 },
      { archetype: 'guard', name: 'Old Harrow', x: -108, z: -66, yaw: 0.2 },
    ],
    wildsName: 'Windfall Downs',
    wilds: [{ x: -22, z: -45, r: 13 }, { x: -42, z: -52, r: 14 }, { x: -62, z: -66, r: 17 }, { x: -76, z: -86, r: 14 }, { x: -84, z: -58, r: 16 }, { x: -110, z: -50, r: 20 }, { x: -110, z: -80, r: 16 },
      // The old wood, south out of the Stag's Hollow. floor1-land.ts counts on this order.
      { x: -68.0, z: -99.5, r: 5 }, { x: -64.6, z: -104.3, r: 5 }, { x: -63.2, z: -110.0, r: 5 }, { x: -64.2, z: -115.8, r: 5 }, { x: -67.8, z: -120.4, r: 5 }, { x: -71.6, z: -124.8, r: 5 }, { x: -73.8, z: -130.2, r: 5 }, { x: -73.4, z: -136.0, r: 5 }, { x: -70.5, z: -141.1, r: 5 }, { x: -66.3, z: -145.3, r: 5 }, { x: -61.2, z: -148.2, r: 5 }, { x: -56.2, z: -151.3, r: 5 }, { x: -51.3, z: -154.6, r: 5 }, { x: -48.0, z: -159.5, r: 5 }, { x: -46.0, z: -165.0, r: 6 },
      // Larkmere, the farm country west of Hollowbrook. floor1-farms-plan.ts counts on this order.
      { x: -135, z: -42, r: 8.5 }, { x: -149, z: -46, r: 17 }, { x: -150, z: -66, r: 13 }, { x: -170, z: -44, r: 20 }, { x: -168, z: -66, r: 16 }, { x: -181, z: -67, r: 11 }, { x: -190, z: -53, r: 17 }, { x: -210, z: -47, r: 20 }, { x: -228, z: -55, r: 14 }, { x: -206, z: -66, r: 12 }, { x: -210, z: -78, r: 14 }, { x: -217, z: -92, r: 14 }, { x: -209, z: -106, r: 13 }, { x: -200, z: -110, r: 8 },
      // Widens the neck between Hollowbrook's meadow and the Stag's Hollow.
      { x: -80.5, z: -73, r: 6 },
      // Amberfell: the golden hillside, the Woven Cross, the abbey and the lookout. floor1-vale-plan.ts takes everything from here on.
      { x: -157.5, z: -82, r: 6 }, { x: -154.5, z: -91, r: 9 }, { x: -150, z: -103, r: 12 }, { x: -137.5, z: -104.5, r: 10 }, { x: -153.5, z: -117, r: 9 }, { x: -152, z: -133, r: 10 }, { x: -140.2, z: -141.6, r: 7.5 }, { x: -129.2, z: -149.3, r: 9.5 }, { x: -121.9, z: -154.5, r: 11 }, { x: -114.5, z: -159.6, r: 10 }, { x: -108.8, z: -163.6, r: 6.5 }, { x: -106.4, z: -165.3, r: 4.5 }, { x: -159.5, z: -139, r: 6 }, { x: -167, z: -145, r: 6 }, { x: -175, z: -150, r: 6.5 }],
    places: [{ x: -120, z: -156, r: 19, id: 'abbey', name: 'Hollin Abbey', note: 'an old house of the climbers' }, { x: -137.6, z: -144.6, r: 6.2, id: 'abbey', name: 'Hollin Abbey', note: 'an old house of the climbers' }, { x: -152, z: -133, r: 16.5, id: 'cross', name: 'The Woven Cross', note: 'three ways, one basket-maker' }, { x: -175, z: -150, r: 14, id: 'lookout', name: 'Heron\'s Lean', note: 'the end of the ground' }, { x: -148, z: -101, r: 21, id: 'meadow', name: 'Amberfell', note: 'golden grass to the shoulder' }],
    village: { x: -110, z: -50, r: 20, name: 'Hollowbrook' }, cave: { x: -114, z: -91, yaw: 0.35, name: 'The Ember Deep' }, elderName: 'Elder Shardling',
    camps: [{ x: -40, z: -52, r: 8 }, { x: -63, z: -66, r: 9 }, { x: -78, z: -88, r: 9 }, { x: -229, z: -55, r: 9 }, { x: -137.5, z: -104.5, r: 8.5 }, { x: -140.2, z: -141.6, r: 6.5 }],
    wildMobs: [{ x: -38, z: -54 }, { x: -42, z: -49 }, { x: -60, z: -63 }, { x: -65, z: -69 }, { x: -66, z: -62 }, { x: -226, z: -51 }, { x: -232, z: -53 }, { x: -230, z: -60 }, { x: -224.5, z: -58 }, { x: -136, z: -108 }, { x: -133, z: -103 }, { x: -139, z: -101 }, { x: -141.5, z: -144.5 }, { x: -138, z: -138.5 }],
    rare: 'cragstag', rareName: 'Old Cragstag', rareAt: { x: -78, z: -88 },
    finds: [
      { id: 'f1-mill', name: 'The Miller\'s Rest', kind: 'chest', x: -20.5, z: -54, yaw: 0.3, reward: { xp: 40, item: 'honey', count: 1 },
        lines: ['A lunch box, wedged under a loose stone. The note says: "For whoever is hungry."', 'There is honeycomb inside, wrapped in a clean cloth.'] },
      { id: 'f1-vista', name: 'Cloudfall Edge', kind: 'vista', x: -45, z: -41.5, yaw: 0.2, reward: { xp: 60 },
        lines: ['The meadow ends and the sky starts. Far below, the clouds move like slow water.', '{p} says nothing for a while. Then: "All right. That was worth the walk."'] },
      { id: 'f1-shrine', name: 'Shrine of the First Climb', kind: 'shrine', x: -72, z: -57, yaw: 2.4, reward: { xp: 80, karma: 6 },
        lines: ['Names are cut into the stone, hundreds of them, each one by a different hand.', 'You leave yours, small, near the bottom.'] },
      { id: 'f1-stag', name: 'The Stag\'s Hollow', kind: 'relic', x: -83, z: -95, yaw: 0.6, reward: { xp: 120, weapon: 'hartsong' },
        lines: ['A sword stands in the roots, grown over with crystal. The Cragstag had been guarding it.', 'It comes free at the first pull, as if it had been waiting for you to ask.'] },
      { id: 'f1-sigil', name: 'Sigil of the First Gate', kind: 'sigil', x: 200, z: -19.5, yaw: Math.PI, reward: { xp: 90 },
        lines: ['A disc of warm brass, heavier than it looks, set into the rock like a coin in bread.', 'Far above, something heavy turns over in a lock. The guardian\'s gate is open.'] },
      { id: 'f1-legend', name: 'Dawnward', kind: 'legend', x: SHRINE.x, z: SHRINE.z, reward: { xp: 420, weapon: 'dawnward' },
        lines: ['It was never locked away. It was kept, by people who meant to come back for it.', 'The light goes out of the room and into your hand.'] },
      { id: 'f1-secret', name: 'The Quiet Room', kind: 'chest', x: 236, z: -66, yaw: -Math.PI / 2, reward: { xp: 90, item: 'songleaf', count: 1 },
        lines: ['Somebody lived here for a winter. There is a bed, a shelf, and a page of music.', 'The tune on it is short, and you already seem to know how it ends.'] },
      { id: 'f1-arch', name: 'The Sleeper\'s Arch', kind: 'chest', x: -62.2, z: -150.3, yaw: 0.53, reward: { xp: 100, item: 'honey', count: 2 },
        lines: ['The old giant fell a hundred years ago and never quite reached the ground. Small things have lived under it ever since.', 'A chest is pushed deep into the ferns, where the rain cannot get at it. Two combs of dark forest honey, still sealed.'] },
      { id: 'f1-light1', name: 'A lost light', kind: 'light', x: -29, z: -34.5, reward: { xp: 25 }, lines: ['A light no bigger than a berry. It hides behind your hand, then follows you.'] },
      { id: 'f1-light2', name: 'A lost light', kind: 'light', x: -122, z: -38, reward: { xp: 25 }, lines: ['A light no bigger than a berry. It hides behind your hand, then follows you.'] },
      { id: 'f1-light3', name: 'A lost light', kind: 'light', x: 228, z: -61.5, reward: { xp: 25 }, lines: ['A light no bigger than a berry. It hides behind your hand, then follows you.'] },
      { id: 'f1-drift-pillars', name: 'The Colonnade Adrift', kind: 'vista', x: -53.6, z: -14.6, yaw: 0.2, reward: { xp: 90 },
        lines: ['From here the whole kingdom is an edge: a green line, a white tower, and then nothing at all.', '{p} looks down once, and not again. "Nobody has stood here since it was part of the ground."'] },
      { id: 'f1-drift-orchard', name: 'The Orchard That Left', kind: 'chest', x: -79.4, z: 2.6, yaw: 2.6, reward: { xp: 110, item: 'honey', count: 2 },
        lines: ['Four trees in a row, still in blossom. Somebody planted them along a fence that is not here any more.', 'In the box: two combs of honey, and a note with a price on it from before the town had walls.'] },
      { id: 'f1-drift-bells', name: 'Shrine of the Wind Bells', kind: 'shrine', x: -118.6, z: -4.4, yaw: 0.5, reward: { xp: 110, karma: 6 },
        lines: ['Three bells, and no rope on any of them. They were never meant for hands.', 'The wind comes up over the edge, and the smallest one answers.'] },
      { id: 'f1-drift-spring', name: 'The Spring With No Hill', kind: 'vista', x: -147.2, z: 4.2, yaw: 0.9, reward: { xp: 90 },
        lines: ['Water rises out of the grass, crosses four steps of meadow and falls off the world.', '{p} puts a hand in it. "Cold. So where does it come from?" Neither of you has an answer.'] },
      { id: 'f1-drift-nest', name: 'The High Nest', kind: 'chest', x: -102.6, z: 42.2, yaw: 2.4, reward: { xp: 190, item: 'songleaf', count: 2 },
        lines: ['Whole branches, woven the way a thrush weaves grass. Two eggs the size of buckets, and still warm.', 'Between them lies a climber\'s box, kept as carefully as the eggs. You take what is inside, and leave quickly.'] },
      { id: 'f1-crow', name: 'Old Tatterby\'s Pocket', kind: 'chest', x: -152, z: -60.4, yaw: 0.9, reward: { xp: 70, item: 'honey', count: 2 },
        lines: ['The scarecrow has worn the same coat for thirty harvests. Somebody still mends it.', 'At its feet, under the straw, is a box. "Whoever walks through my wheat this carefully may have lunch."'] },
      { id: 'f1-ring', name: 'The Counting Stones', kind: 'shrine', x: -209.5, z: -107, yaw: 0.7, reward: { xp: 110, karma: 6 },
        lines: ['Nine stones, and nobody in Hollowbrook has ever counted the same number twice.', 'You count them. Then you count them again, and decide not to tell anyone.'] },
      { id: 'f1-larkmere', name: 'Larkmere Rise', kind: 'vista', x: -197.5, z: -112, yaw: 0.6, reward: { xp: 90 },
        lines: ['All of it at once: the wheat, the mill, the brook going over the edge of the world.', '{p} sits down in the grass. "They built farms up here," {she} says. "They meant to stay."'] },
      { id: 'f1-abbey', name: 'The Lamp at Hollin', kind: 'chest', x: -105.8, z: -161.5, yaw: -1.2, reward: { xp: 130, item: 'songleaf', count: 1 },
        lines: ['Somebody still fills the lamp over the chapel door. The oil is fresh, and nobody is here.', 'The box beneath it is not locked. On the lid, in three different hands: "Take what helps. Leave the light."'] },
      { id: 'f1-abbey-view', name: 'Heron\'s Lean', kind: 'vista', x: -175.6, z: -151.4, yaw: 0.9, reward: { xp: 100 },
        lines: ['The hill stops here, and so does the wind. Past the bent tree there is only mountain, and light, and a long way down.', '{p} leans the way the tree leans. "It has been trying to leave for a hundred years," {she} says. "Look how well it holds on."'] },
    ],
  },
  22: {
    id: 22, name: 'Whispering Pine Lake', town: 'Pinewatch Camp', arena: 'Turquoise Landing',
    shrine: 'The Still Below', boss: 'leviathan', bossName: 'Vael, the Drowned Leviathan', bossHp: 2100, mob: 'bogcrawler', mobName: 'Bogcrawler', mobs,
    npcs: [
      { archetype: 'merchant', name: 'Tobin', x: 12, z: -78, yaw: -Math.PI / 2 },
      { archetype: 'townsfolk', name: 'Wynn', x: -8, z: -72, yaw: 2.2 },
      { archetype: 'townsfolk', name: 'Odalys', x: -17, z: -39, yaw: 2.2 },
      { archetype: 'merchant', name: 'Fenn', x: -72, z: -58, yaw: 0.8 },
      { archetype: 'townsfolk', name: 'Nim', x: -80, z: -64, yaw: 1.4 },
      { archetype: 'guard', name: 'Ferrywarden Ode', x: -74, z: -78, yaw: 0.2 },
    ],
    wildsName: 'The Hushwood',
    wilds: [{ x: -21, z: -44, r: 12 }, { x: -38, z: -52, r: 13 }, { x: -48, z: -70, r: 14 }, { x: -44, z: -92, r: 14 }, { x: -76, z: -62, r: 20 }, { x: -76, z: -92, r: 15 },
      // The bamboo way, then the gorge behind its shrine. floor22-land.ts counts on this order.
      { x: -34.5, z: -101.5, r: 6 }, { x: -31, z: -106.5, r: 5.5 }, { x: -27, z: -112.5, r: 5.5 }, { x: -22.5, z: -119, r: 5.5 }, { x: -17.5, z: -125.5, r: 5.5 }, { x: -13, z: -131.5, r: 6 }, { x: -9, z: -138, r: 8 },
      { x: -17, z: -142.6, r: 3 }, { x: -22.5, z: -144, r: 4.5 }, { x: -30, z: -145.2, r: 7 }, { x: -38.5, z: -147, r: 8 }, { x: -47, z: -149, r: 8 }],
    village: { x: -76, z: -62, r: 20, name: 'Fernmere' }, cave: { x: -80, z: -102, yaw: 0.35, name: 'The Sunken Stair' }, elderName: 'Elder Bogcrawler',
    camps: [{ x: -37, z: -52, r: 8 }, { x: -49, z: -71, r: 9 }, { x: -44, z: -94, r: 9 }],
    wildMobs: [{ x: -35, z: -55 }, { x: -40, z: -50 }, { x: -46, z: -68 }, { x: -52, z: -74 }],
    rare: 'lanternmoth', rareName: 'The Lantern Moth', rareAt: { x: -44, z: -94 },
    finds: [
      { id: 'f22-boat', name: 'The Dry Boat', kind: 'chest', x: -27, z: -37, yaw: 1.2, reward: { xp: 70, item: 'scale', count: 2 },
        lines: ['A rowing boat, a long way from any water. Someone carried it here and sat in it.', 'Two lake scales lie under the bench, polished smooth by a thumb.'] },
      { id: 'f22-ring', name: 'The Listening Ring', kind: 'vista', x: -32, z: -62, yaw: 2, reward: { xp: 90 },
        lines: ['Seven pines grow in a circle, all leaning in.', 'Stand in the middle and the whispering stops. It feels like being listened to.'] },
      { id: 'f22-shrine', name: 'Shrine of Small Lights', kind: 'shrine', x: -59, z: -66, yaw: 1.5, reward: { xp: 110, karma: 6 },
        lines: ['Hundreds of glass floats hang from the branches. Each one holds a drop of the lake.', 'One is empty. You hang it back up with the others.'] },
      { id: 'f22-moth', name: 'The Moth\'s Bower', kind: 'relic', x: -46, z: -103, yaw: 0.1, reward: { xp: 180, weapon: 'duskwing' },
        lines: ['Silk covers everything here, and under the silk there is a blade as light as a leaf.', 'It gives off a little warmth, like a lamp somebody has only just put out.'] },
      { id: 'f22-sigil', name: 'Sigil of the Lake Gate', kind: 'sigil', x: 200, z: -19.5, yaw: Math.PI, reward: { xp: 150 },
        lines: ['Green glass, always wet. The rings in it move when you look away.', 'Far above, something heavy turns over in a lock. The guardian\'s gate is open.'] },
      { id: 'f22-legend', name: 'Stillwater', kind: 'legend', x: SHRINE.x, z: SHRINE.z, reward: { xp: 640, weapon: 'stillwater' },
        lines: ['The water in the room stands perfectly still. So does the blade.', 'When you lift it, somewhere far above, the whole lake breathes out.'] },
      { id: 'f22-secret', name: 'The Dry Bell', kind: 'chest', x: 236, z: -66, yaw: -Math.PI / 2, reward: { xp: 150, item: 'songleaf', count: 1 },
        lines: ['An air pocket under the lake, with a bell hung in it and a page of music nailed beside it.', 'It is the same hand as before. The second verse.'] },
      { id: 'f22-moondoor', name: 'The Moon Door', kind: 'vista', x: -7.4, z: -140.6, yaw: -0.55, reward: { xp: 120 },
        lines: ['Two rows of lanterns lead here, none of them lit, to a round door with nothing behind it but more stone.', 'Stand still and the bamboo knocks, once, and then again further off, as if something were walking away uphill.', 'Under the knocking there is another sound. Water, a lot of it, somewhere to the west behind the wall of rock.'] },
      { id: 'f22-gorge', name: 'The Drowned Gorge', kind: 'chest', x: -45.6, z: -145.0, yaw: 2.2, reward: { xp: 160, item: 'scale', count: 2 },
        lines: ['Whoever built these walls meant to keep the water out. The water was patient.', 'A chest is wedged above the pool, green all over. The lid lifts as if somebody had oiled the hinges this morning.', 'Two lake scales, still wet, a long way uphill from the lake.'] },
      { id: 'f22-light1', name: 'A lost light', kind: 'light', x: -15, z: -35, reward: { xp: 25 }, lines: ['A light no bigger than a berry. It hides behind your hand, then follows you.'] },
      { id: 'f22-light2', name: 'A lost light', kind: 'light', x: -90, z: -53, reward: { xp: 25 }, lines: ['A light no bigger than a berry. It hides behind your hand, then follows you.'] },
      { id: 'f22-light3', name: 'A lost light', kind: 'light', x: 228, z: -61.5, reward: { xp: 25 }, lines: ['A light no bigger than a berry. It hides behind your hand, then follows you.'] },
    ],
  },
  41: {
    id: 41, name: 'Nethermere Ice', town: 'Rimequay', arena: 'The Bell Square',
    shrine: 'The Held Tide', boss: 'colossus', bossName: 'Orrum, the Crystal Giant', bossHp: 2450, mob: 'rimewolf', mobName: 'Rime Wolf', mobs,
    npcs: [
      { archetype: 'guard', name: 'Harbourmaster Sten', x: 8.5, z: -73, yaw: -2.2 },
      { archetype: 'townsfolk', name: 'Liv', x: -8, z: -71.5, yaw: 2.2 },
      { archetype: 'townsfolk', name: 'Odalys', x: -17, z: -39, yaw: 2.2 },
      { archetype: 'townsfolk', name: 'Aune', x: -83, z: -57.5, yaw: 0.6 },
      { archetype: 'merchant', name: 'Kell', x: -76.5, z: -56, yaw: 2.4 },
      { archetype: 'townsfolk', name: 'Signe', x: -88.5, z: -64.5, yaw: 1.5 },
    ],
    wildsName: 'The Locked Shore',
    wilds: [{ x: -21, z: -44, r: 12 }, { x: -40, z: -42, r: 13 }, { x: -58, z: -54, r: 13 }, { x: -82, z: -62, r: 19 }, { x: -54, z: -80, r: 15 }, { x: -80, z: -91, r: 15 }],
    village: { x: -82, z: -62, r: 19, name: 'Netherstrand' }, cave: { x: -87, z: -100, yaw: 0.35, name: 'The Blue Throat' }, elderName: 'Elder Rime Wolf',
    camps: [{ x: -40, z: -43, r: 8 }, { x: -57.5, z: -55, r: 8 }, { x: -52, z: -81, r: 9 }],
    wildMobs: [{ x: -38, z: -40 }, { x: -43, z: -46 }, { x: -55, z: -52 }, { x: -60, z: -58 }],
    rare: 'hoarbear', rareName: 'The Hoar Bear', rareAt: { x: -52, z: -81 },
    finds: [
      { id: 'f41-hull', name: 'The Patient Boat', kind: 'chest', x: -30.5, z: -35, yaw: 2.4, reward: { xp: 95, item: 'rime', count: 2 },
        lines: ['The ice took this boat between two strokes of the oars. They are still raised.', 'Under the bench, somebody left two wolf fangs and a dry pair of gloves. The gloves fit.'] },
      { id: 'f41-vista', name: 'The Street Below', kind: 'vista', x: -45, z: -33, yaw: 0, reward: { xp: 115 },
        lines: ['You wipe the snow away with a sleeve. There is a street down there, and every lamp on it is lit.', 'A door opens, a long way under your boots. Nobody comes out. It closes again.'] },
      { id: 'f41-shrine', name: 'Shrine of the Last Boat', kind: 'shrine', x: -66, z: -50, yaw: 1.6, reward: { xp: 140, karma: 6 },
        lines: ['One small lantern for everyone who was late, and one for the ferryman who waited.', 'You fill them with oil. The ferryman\'s was nearly dry.'] },
      { id: 'f41-den', name: 'The Bear\'s Larder', kind: 'relic', x: -51.5, z: -91.5, yaw: 0, reward: { xp: 220, weapon: 'driftfang' },
        lines: ['Salmon, a boot, a ship\'s wheel, and a sword. All frozen in one neat row.', 'The sword is the only thing with no tooth marks. It must have bitten back.'] },
      { id: 'f41-sigil', name: 'Sigil of the Ice Gate', kind: 'sigil', x: 200, z: -19.5, yaw: Math.PI, reward: { xp: 195 },
        lines: ['A disc of ice that does not melt in your hand. There is a tiny bell frozen in the middle of it.', 'Far above, something heavy turns over in a lock. The guardian\'s gate is open.'] },
      { id: 'f41-legend', name: 'Held Tide', kind: 'legend', x: SHRINE.x, z: SHRINE.z, reward: { xp: 810, weapon: 'heldtide' },
        lines: ['The wave came for the town and somebody put this sword in front of it. Both of them are still standing there.', 'When you draw it, the drowned bells ring once, all together, and then the ice is quiet.'] },
      { id: 'f41-secret', name: 'The Dry Pantry', kind: 'chest', x: 236, z: -66, yaw: -Math.PI / 2, reward: { xp: 195, item: 'rime', count: 3 },
        lines: ['Shelves cut into the ice, all labelled in the same careful hand: peas, plums, Thursday.', 'Thursday is a tin of wolf fangs. You decide not to ask about the others.'] },
    ],
  },
  75: {
    id: 75, name: 'Blue-Flame Obsidian Sanctum', town: 'Last Vigil', arena: 'The Null Nave',
    shrine: 'The Unlit Star', boss: 'sentinel', bossName: 'Abyssal Greatsword Sentinel', bossHp: 2800, mob: 'gravewisp', mobName: 'Gravewisp', mobs,
    npcs: [
      { archetype: 'guard', name: 'Last Watcher', x: 8, z: -74, yaw: -2.2 },
      { archetype: 'townsfolk', name: 'Odalys', x: -17, z: -39, yaw: 2.2 },
      { archetype: 'guard', name: 'Sister Vey', x: -78, z: -76, yaw: 0.2 },
      { archetype: 'townsfolk', name: 'Nim', x: -84, z: -62, yaw: 1.4 },
      { archetype: 'merchant', name: 'Tolly', x: -76, z: -56, yaw: 2.2 },
    ],
    wildsName: 'The Unlit Cloister',
    wilds: [{ x: -21, z: -44, r: 12 }, { x: -39, z: -48, r: 12 }, { x: -52, z: -64, r: 14 }, { x: -50, z: -86, r: 14 }, { x: -80, z: -60, r: 19 }, { x: -80, z: -89, r: 14 }],
    village: { x: -80, z: -60, r: 19, name: 'Candlewick' }, cave: { x: -84, z: -98, yaw: 0.35, name: 'The Ossuary of Bells' }, elderName: 'Elder Gravewisp',
    camps: [{ x: -39, z: -48, r: 8 }, { x: -53, z: -65, r: 9 }, { x: -50, z: -88, r: 9 }],
    wildMobs: [{ x: -37, z: -45 }, { x: -41, z: -51 }, { x: -50, z: -62 }, { x: -56, z: -68 }],
    rare: 'oathhusk', rareName: 'The Oathhusk', rareAt: { x: -50, z: -88 },
    finds: [
      { id: 'f75-bell', name: 'The Fallen Bell', kind: 'chest', x: -24, z: -53.5, yaw: 0.4, reward: { xp: 120, item: 'wick', count: 2 },
        lines: ['The bell fell mouth down and trapped a small flame under it. It is still burning.', 'You lift the edge. Two blue wicks roll out, and the dark steps back a little.'] },
      { id: 'f75-vista', name: 'The Broken Rose', kind: 'vista', x: -46, z: -39.5, yaw: 0.2, reward: { xp: 140 },
        lines: ['The window is gone, but its light still falls on the floor, in every colour.', 'There is no sun on this floor. You decide not to think about that.'] },
      { id: 'f75-shrine', name: 'Shrine of the Kept Watch', kind: 'shrine', x: -63.5, z: -60, yaw: 1.6, reward: { xp: 170, karma: 6 },
        lines: ['Candles, burned down to different heights. One for each night somebody stayed.', 'You light a new one from the last.'] },
      { id: 'f75-oath', name: 'The Oath Stone', kind: 'relic', x: -51, z: -97, yaw: 0, reward: { xp: 260, weapon: 'lastlight' },
        lines: ['The words on the stone have been scratched out, all but two: "I stayed."', 'The sword in front of it is unmarked. It has never been drawn in anger.'] },
      { id: 'f75-sigil', name: 'Sigil of the Null Gate', kind: 'sigil', x: 200, z: -19.5, yaw: Math.PI, reward: { xp: 240 },
        lines: ['It is so cold it burns. The mark on it is only an empty circle.', 'Far above, something heavy turns over in a lock. The guardian\'s gate is open.'] },
      { id: 'f75-legend', name: 'Unlit Star', kind: 'legend', x: SHRINE.x, z: SHRINE.z, reward: { xp: 980, weapon: 'nightfall' },
        lines: ['There is no hilt mark, no maker, no date. Only a small star, cut by somebody with cold hands.', 'It lights when you touch it, as if it had only been waiting to be asked.'] },
      { id: 'f75-secret', name: 'The Singer\'s Cell', kind: 'chest', x: 236, z: -66, yaw: -Math.PI / 2, reward: { xp: 240, item: 'songleaf', count: 1 },
        lines: ['A narrow bed, a candle, and the last page. The ink runs out before the tune does.', 'You hum the ending. It was never hard to guess. It just needed someone to come this far.'] },
      { id: 'f75-light1', name: 'A lost light', kind: 'light', x: -14, z: -36, reward: { xp: 25 }, lines: ['A light no bigger than a berry. It hides behind your hand, then follows you.'] },
      { id: 'f75-light2', name: 'A lost light', kind: 'light', x: -94, z: -52, reward: { xp: 25 }, lines: ['A light no bigger than a berry. It hides behind your hand, then follows you.'] },
      { id: 'f75-light3', name: 'A lost light', kind: 'light', x: 228, z: -61.5, reward: { xp: 25 }, lines: ['A light no bigger than a berry. It hides behind your hand, then follows you.'] },
    ],
  },
};
FLOORS[1].npcs.push({ archetype: 'townsfolk', name: NAMES.registrar, ...LEDGER });
for (const f of [1, 22, 41, 75] as FloorId[]) { FLOORS[f].npcs.push(...MORE[f], ...lodgePeople(f)); for (const n of FLOORS[f].npcs) n.look ??= LOOKS[n.name]; }
export const FLOOR_ORDER: FloorId[] = [1, 22, 41, 75];
/** Shared palette, sampled from the concept art. */
export const PAL = {
  cyan: '#6fe9f5', cyanDeep: '#1c5c74', crimson: '#ff3b52', violet: '#a06bff', gold: '#ffc766', amber: '#f0a13a',
  sunset: '#ffb866', skyTop: '#6d6a86', cloud: '#ffe2b8', cloudShade: '#a98a86',
  stone: '#b39a7c', stoneDark: '#6e5b4c', plaster: '#ead9b8', timber: '#5b3a26', roof: '#a8472f', grass: '#7f9a45',
  ink: '#2a1a1c',
};

export interface Place { id: string; name: string; note: string }
/** The named area under a point, for the header, the banner and the map. */
export function placeAt(floor: FloorId, x: number, z: number, zone: 'town' | 'field' | 'arena'): Place {
  const f = FLOORS[floor], note = `Floor ${f.id}`;
  if (inHall(x, z)) return { id: 'hall', name: 'Climbers\' Hall', note: `${note}, safe ground` };
  if (inShrine(x, z)) return { id: 'shrine', name: f.shrine, note: `${note}, behind the seal` };
  if (isleAt(floor, x, z)) return { id: 'drift', name: SKIES[floor]!.name, note: `${note}, adrift above the clouds` };
  if (x > DUNGEON.x) return { id: 'cave', name: f.cave.name, note: `${note}, underground` };
  if (zone === 'town') return { id: 'town', name: f.town, note: `${note}, safe ground` };
  if (zone === 'arena') return { id: 'arena', name: f.arena, note: `${note}, guardian ahead` };
  if (Math.hypot(x - LODGES[floor].x, z - LODGES[floor].z) < LODGES[floor].r) return { id: 'lodge', name: LODGES[floor].name, note: `${note}, the guild's own ground` };
  if (Math.hypot(x - f.village.x, z - f.village.z) < f.village.r) return { id: 'village', name: f.village.name, note: `${note}, village` };
  for (const p of f.places ?? []) if (Math.hypot(x - p.x, z - p.z) < p.r) return { id: p.id, name: p.name, note: `${note}, ${p.note}` };
  if (x < -LAYOUT.field.halfW - 1) return { id: 'wilds', name: f.wildsName, note };
  return { id: 'field', name: f.name, note };
}
