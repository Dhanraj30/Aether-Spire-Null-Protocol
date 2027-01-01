import type { Stage } from '../render/stage';
import { Colossus } from './colossus';
import { FROST_BEASTS } from './frostbeasts';
import { Ignis } from './ignis';
import { Leviathan } from './leviathan';
import { MOBS } from './mobs';
import { Sentinel } from './sentinel';
import type { ActorView } from './types';
import { WILD } from './wildbeasts';

const KINDS = { ignis: Ignis, leviathan: Leviathan, sentinel: Sentinel, colossus: Colossus, ...MOBS, ...WILD, ...FROST_BEASTS };
export type MonsterKind = keyof typeof KINDS;
export const createMonster = (stage: Stage, archetype: MonsterKind): ActorView => new KINDS[archetype](stage);
