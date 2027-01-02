import type { Difficulty, FloorId, GrowthState, Intent, SimState } from '../core/types';
export type Quality = 'low' | 'high' | 'ultra';
export interface UiCallbacks {
  intent(i: Intent): void;
  equip(weaponId: string): void;
  improve(weaponId: string): boolean; // at the smith's bench; false when the price cannot be paid
  learn(node: string | null): void;   // null gives all points back
  /** The window for playing with friends, and what to say about it in the menu. */
  friends(): void; company(): string;
  travel(floor: FloorId): void;       // only for unlocked floors; the game refuses while sealed
  /** Scenes, cut-ins and comic effects in fights. */ setScenes(on: boolean): void;
  setVoice(on: boolean): void; setVolume(v: number): void; /** Background music; nature sounds always play. */ setMusic(on: boolean): void; setQuality(q: Quality): void; /** Less heat: a lighter picture and fewer frames outside fights. */ setCool(on: boolean): void; /** Camera sway and motion blur; off for people who get motion sick. */ setMotion(on: boolean): void; /** Never lower the picture to keep the frame rate up. */ setSharp(on: boolean): void; /** Name of the camera view in use, and the step to the next one. */ view(): string; nextView(): void; /** Preset of the diorama view. */ look(): string; nextLook(): void;
  difficulty(): Difficulty; setDifficulty(d: Difficulty): void;
  begin(): void;                      // "Link Start"-style first click is the audio unlock; use an original phrase
}
export interface Dialogue { who: string; lines: string[]; choices?: { label: string; pick(): void }[] }
export interface Ui {
  update(s: SimState, g: GrowthState, dt: number): void;
  toggleMenu(force?: boolean, tab?: 'map'): void; readonly menuOpen: boolean;
  openForge(): void;                  // the smith's bench; counts as an open dialogue
  openBoard(guild?: boolean): void;                  // the notice board of the Climbers' Hall; also counts as an open dialogue
  say(d: Dialogue): void; closeDialogue(): void; readonly dialogueOpen: boolean; readonly dialogueTyping: boolean;
  prompt(text: string | null): void;  // "E  Talk to Brannoc"
  voiceStatus(state: 'off' | 'listening' | 'unsupported' | 'denied', heard?: string): void;
}
