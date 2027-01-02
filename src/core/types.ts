/**
 * Shared contracts. Every module talks through these types and the event bus.
 * World space: 1 unit = 1 metre, Y up, left-handed (Babylon default).
 * yaw 0 faces +Z; forward = (sin yaw, cos yaw). Town, road and arena lie at y = 0; the wilds roll (core/height.ts).
 */
import type { JobState } from '../growth/jobs';
import type { GuildState } from '../growth/guild';
import type { LeadLook, Who } from './look';
export interface V2 { x: number; z: number }

export type FloorId = 1 | 22 | 41 | 75;
export type ZoneId = 'town' | 'field' | 'arena';

// ---------- input ----------
/** What the player drew. 'basic' = unrecognised stroke, still a cut. */
export type ShapeId = 'basic' | 'slash' | 'zed' | 'circle' | 'cross';
export type CommandId = 'switch' | 'heal' | 'burst';
export type Intent =
  /** angle: screen-space stroke direction, radians, 0 = right, +PI/2 = down. */
  | { type: 'strike'; shape: ShapeId; angle: number; confidence: number }
  | { type: 'command'; command: CommandId; source: 'voice' | 'button' | 'key' }
  /** dir: -1 left, 1 right, 0 = backwards / current movement direction. */
  | { type: 'dodge'; dir: -1 | 0 | 1 }
  /** auto: the shared key, a jump in peace and a dodge while the sword is out. */
  | { type: 'jump'; dir: -1 | 0 | 1; auto?: boolean }
  | { type: 'interact' }
  | { type: 'menu' }
  /** Next camera view: behind, first person, diorama. */
  | { type: 'view' }
  /** Open or close the tuning panel of the diorama view. */
  | { type: 'lens' }
  | { type: 'lock' }
  /** A slow blow that breaks guards. Costs stamina. */
  | { type: 'heavy' }
  /** Change who is played, Kael or Lyra. Refused in a fight. */
  | { type: 'lead' }
  /** Use a teleport crystal: back to the floor's town. Refused while sealed. */
  | { type: 'warp' };
/** Polled every frame. x: strafe -1..1, y: forward -1..1, look: camera yaw delta in radians this frame. */
export interface MoveAxes { x: number; y: number; look: number; sprint: boolean }

// ---------- simulation ----------
export type SkillId = 'basic' | 'heavy' | 'slash' | 'zed' | 'circle' | 'cross' | 'burst';
export type EntityKind = 'player' | 'partner' | 'mob' | 'boss' | 'npc' | 'ally';
export type Archetype =
  | 'hero' | 'vanguard'
  | 'shardling' | 'bogcrawler' | 'rimewolf' | 'gravewisp'   // mobs for floors 1, 22, 41, 75
  | 'cragstag' | 'lanternmoth' | 'hoarbear' | 'oathhusk'   // rare beasts of the wilds, floors 1, 22, 41, 75
  | 'ignis' | 'leviathan' | 'colossus' | 'sentinel'   // guardians
  | 'smith' | 'merchant' | 'townsfolk' | 'guard' | 'climber';
/** Actors turn (action.name, action.t / action.dur, action.variant) into a pose. */
export type ActionName =
  | 'idle' | 'move' | 'jump' | 'dodge' | 'hurt' | 'stagger' | 'death' | 'recover'
  | 'skill'      // variant = SkillId (player); hits at even spacing across the action
  | 'parry'      // guard up / parry flash
  | 'dash'       // partner switch dash or gap closer
  | 'windup' | 'attack'   // variant = AttackId (mobs, bosses): windup = telegraph time, attack = the hit
  | 'phase'      // boss phase transition roar
  | 'talk' | 'work' | 'heal' | 'downed';
export type AttackId =
  | 'swipe'                                              // mobs
  | 'cleave' | 'slam' | 'charge' | 'flurry' | 'spin'     // ignis: cleave/slam/charge = axe, flurry/spin = blades
  | 'tail' | 'spit' | 'lunge' | 'wave'                   // leviathan
  | 'crush' | 'spires' | 'hail' | 'quake' | 'ram'         // colossus
  | 'greatcut' | 'pierce' | 'nova' | 'riposte' | 'cage'; // sentinel
export interface ActionState { name: ActionName; t: number; dur: number; variant?: string; seq: number }
export interface Entity {
  id: number; kind: EntityKind; archetype: Archetype; name: string;
  x: number; z: number; yaw: number;
  /** Current planar speed in m/s, and its sideways component, for locomotion blending. */
  speed: number; strafe: number;
  hp: number; maxHp: number; alive: boolean; radius: number;
  phase: number;            // bosses: 1-based
  dual: boolean;            // player holds two blades
  armed?: boolean;          // sword drawn; false = in its scabbard, undefined = always in hand
  air?: number;             // metres above the ground during a jump
  fly?: boolean;            // in the air with the glider, open or folded
  glide?: boolean;          // the glider is open
  bank?: number;            // leaning into a turn while gliding, -1 left to 1 right
  dive?: number;            // gliding: 1 nose down, -1 braking
  /** One turn of the whole body: a somersault into the wing, a barrel roll, a three-point landing, a roll out of a fast one. */
  tumble?: { kind: 'open' | 'left' | 'right' | 'plant' | 'roll'; t: number; dur: number };
  friend?: string;          // belongs to another real player, by connection
  size?: number;            // drawn this much larger than its kind (elders); default 1
  look?: Partial<TownLook>; // townspeople only
  action: ActionState;
}
export type TelegraphShape = 'circle' | 'ring' | 'cone' | 'line';
export interface Telegraph {
  id: number; shape: TelegraphShape; x: number; z: number; yaw: number;
  radius: number;           // circle, ring (outer), cone length
  inner: number;            // ring inner radius
  angle: number;            // cone full angle, radians
  width: number; length: number; // line, starts at x,z and runs along yaw
  t: number; dur: number;
}
export interface Projectile { id: number; x: number; y: number; z: number; r: number; kind: 'spit' | 'nova' }
/** Read-only view for rendering; the same object is mutated each step. */
export interface Art { kind: 'vanish' | 'sky' | 'clash'; t: number; dur: number; foe: number; push: number }
export interface SimState {
  time: number;
  timeScale: number;        // < 1 during System Assist slow motion
  floor: FloorId; zone: ZoneId;
  player: Entity; partner: Entity;
  /** The partner has not joined yet: she or he stands somewhere on the road and does not follow. */
  alone?: boolean;
  entities: Entity[];       // everything, including player and partner
  telegraphs: Telegraph[]; projectiles: Projectile[];
  lockId: number | null;
  burst: number;            // 0..1 meter
  potions: number; maxPotions: number;
  switchCooldown: number; switchWindow: boolean; // window = SWITCH is worth pressing now
  parryStreak: number;
  stamina: number;          // 0..1, spent by dodges and heavy blows
  cooldowns: Partial<Record<SkillId, { left: number; dur: number }>>;
  /** The guardian is on its knees: the next strike is the finishing move. */
  finish: boolean;
  finisher: { t: number; dur: number; boss: number; hit: boolean } | null;
  /** A move played out as a short scene, see combat/arts.ts. push: 0 the foe wins the clash, 1 the player does. */
  art?: Art | null;
  sealed: boolean;          // floor 75 trap: arena sealed, no leaving, potions weaker
  bossActive: boolean; floorCleared: boolean; playerDown: boolean;
  /** What the adaptive guardian has learned: 0..1 per habit, for the UI. */
  pickups?: Pickup[]; warps?: number;
  adapt: Partial<Record<SkillId | 'dodgeLeft' | 'dodgeRight', number>>;
}
/** Collectible crystal standing in the world. heal: +1 potion charge, warp: +1 teleport crystal. */
export interface Pickup { id: number; x: number; z: number; kind: 'heal' | 'warp'; taken: boolean }
export interface Circle { x: number; z: number; r: number }

// ---------- growth ----------
export type Trait = 'vanguard' | 'tactician' | 'lonewolf' | 'altruist' | 'reckless';
export type Karma = 'green' | 'amber' | 'crimson';
export interface SkillProgress { level: number; xp: number; next: number }
/** level: how often the smith has worked it, 0..3. */
export interface Weapon { id: string; name: string; desc: string; power: number; color: string; level?: number }
export interface QuestView { id: string; title: string; steps: { text: string; done: boolean }[]; done: boolean; hidden: boolean }
export interface GrowthState {
  level: number; xp: number; next: number;
  skills: Record<SkillId, SkillProgress>;
  traits: Record<Trait, number>;      // 0..100
  karma: Karma; karmaValue: number;   // -100..100
  bond: number;                       // 0..100
  twinFang: boolean;                  // hidden unique skill unlocked
  weapons: Weapon[]; equipped: string;
  /** Weapon paths: nodes learned, points left, and who is being played. */
  nodes: string[]; points: number; lead: Who;
  /** What the two are called and how they look; the character screen sets the played one's. */
  names: Record<Who, string>; look: Record<Who, LeadLook>;
  items: { id: string; name: string; desc: string; count: number }[];
  quests: QuestView[]; jobs: JobState; guild: GuildState;
  cleared: FloorId[]; unlocked: FloorId[];
}
/** What growth feeds back to combat. */
export type Difficulty = 'easy' | 'medium' | 'hard';
export interface Modifiers {
  damage: Record<SkillId, number>;    // multiplier
  maxHp: number; parryWindow: number; switchWindow: number; twinFang: boolean;
  /** Close enough that the partner strikes together with the burst. */
  joint?: boolean;
  perks?: Partial<Perks>;
}
/** From the weapon paths. Extra shares: 0.15 means 15 % more. */
export interface Perks {
  cooldown: number; dodgeCost: number; stamina: number; combo: number; burst: number; switchBonus: number;
  /** Next strike after a perfect dodge. */
  slipstream: number;
  /** Share of health that a perfect dodge gives back. */
  secondWind: number;
}

// ---------- events ----------
export interface GameEvents {
  strike: { shape: ShapeId; angle: number };                       // stroke accepted
  skillStart: { skill: SkillId; hits: number; dur: number; angle: number };
  assist: { on: boolean };                                          // slow motion begins / ends
  hit: { attacker: number; target: number; amount: number; x: number; y: number; z: number; heavy: boolean; skill?: SkillId };
  playerHit: { amount: number; hp: number; by: number };
  parry: { x: number; y: number; z: number; streak: number; by: 'player' | 'partner' };
  dodge: { perfect: boolean };
  jump: { id: number; x: number; z: number };                      // feet leave the ground
  land: { id: number; x: number; z: number };
  glide: { id: number; open: boolean };
  /** A hard landing on one knee. */
  plant: { x: number; z: number };
  /** A flier with nowhere to land: on while the picture should be dark, off once they stand where they took off. */
  carried: { on: boolean };
  switch: { success: boolean; window: boolean };
  /** A guild member shoots, heals, sings or calls the enemy; from x, z to tx, tz. */
  ally: { what: 'arrow' | 'star' | 'bolt' | 'heal' | 'song' | 'taunt'; id: number; x: number; z: number; tx: number; tz: number };
  combo: { name: string };                                          // a named chain of skills was completed
  finishReady: { id: number };
  finisher: { id: number; archetype: Archetype; dur: number };      // the finishing move begins; the blow lands at 80 %
  art: { kind: Art['kind']; step: 'start' | 'pass' | 'slam' | 'push' | 'win' | 'lose' | 'free'; id: number; x: number; z: number };
  lead: { name: string };                                           // the played character changed
  windup: { id: number; attack: AttackId; dur: number };
  bossPhase: { id: number; phase: number };
  bossAdapt: { habit: string; line: string };
  death: { id: number; archetype: Archetype; kind: EntityKind; x: number; z: number; worth?: number };
  bossStart: { id: number; name: string };
  floorCleared: { floor: FloorId };
  playerDown: Record<string, never>;
  respawn: Record<string, never>;
  heal: { amount: number; hp: number };
  burst: Record<string, never>;
  sealed: { on: boolean };
  pickup: { id: number; kind: 'heal' | 'warp'; x: number; z: number };
  warp: { ok: boolean };                                            // ok false = crystal cracked by the seal
  zone: { zone: ZoneId };
  callout: { who: string; text: string; tone: 'warn' | 'calm' | 'cheer' }; // partner lines: shown and spoken
  toast: { text: string; tone: 'info' | 'gold' | 'danger' };
  weapon: { id: string; level: number; fresh: boolean };             // a blade was acquired (fresh) or improved by the smith
  levelUp: { level: number };
  skillUp: { skill: SkillId; level: number };
  unlockTwinFang: Record<string, never>;
  karma: { karma: Karma };
  quest: { id: string; done: boolean };
  joined: { name: string };                                         // the partner walks with the player from now on
  townHit: { id: number };                                          // player struck a townsperson
  helped: { who: string };
  found: { id: string; name: string };                              // a place in the wilds, the first time
  step: { surface: Sole; foot?: 0 | 1; /** 0 strolling .. 1 running flat out. */ run?: number };
  uiHover: Record<string, never>; uiClick: Record<string, never>; menu: { open: boolean };
}

// ---------- world ----------
/**
 * A place worth walking to. Looked at with E; the reward is given once.
 * sigil: opens the guardian's gate. light: one of Nim's lost lights, never shown on the map.
 */
export interface Find extends V2 {
  id: string; name: string; kind: 'chest' | 'shrine' | 'vista' | 'relic' | 'sigil' | 'light' | 'legend';
  yaw?: number; lines: string[];
  reward: { xp?: number; item?: string; count?: number; weapon?: string; karma?: number };
}
export interface NpcSpawn extends V2 { archetype: Archetype; name: string; yaw: number; look?: Partial<TownLook>;
  /** Walks between these points, with a rest at each; `pace` in m/s. */ walk?: V2[]; pace?: number }
/** How a townsperson looks. Anything left out is chosen from the name, so the same person always looks the same. */
/** What a guild member fights with. */
export type GearId = 'bulwark' | 'mender' | 'arcanist' | 'longbow' | 'twins' | 'banner';
/** How a body is built; see BUILDS in actors/build.ts. */
export type BuildId = 'plain' | 'slim' | 'broad' | 'stout' | 'giant' | 'small' | 'reed' | 'lean' | 'wiry' | 'strong';
export interface TownLook {
  gear?: GearId; build?: BuildId;
  fem: boolean;
  hair: 'short' | 'swept' | 'curly' | 'balding' | 'bob' | 'bun' | 'braid' | 'long' | 'ponytail';
  beard: 'none' | 'short' | 'full';
  hat: 'none' | 'beret' | 'straw' | 'hood' | 'kettle' | 'goggles';
  outfit: 'vest' | 'coat' | 'dress' | 'apron' | 'robe' | 'smith' | 'guard' | 'armour';
  /** Colours as #rrggbb: skin, hair, eyes, main cloth, shirt, trousers or underskirt, border and scarf. */
  skin: string; hairColor: string; eye: string; main: string; shirt: string; legs: string; trim: string;
  /** 0 young .. 1 old. */
  age: number;
  /** Body size, 1 = 1.75 m man or 1.66 m woman; children about 0.72. */
  size: number;
}

/** What is under somebody's boots, for the sound of a step. */
export type Sole = 'stone' | 'dirt' | 'grass' | 'wood' | 'snow';
