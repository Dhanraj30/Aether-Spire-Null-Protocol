import { NAMES } from '../core/data';
import type { AttackId } from '../core/types';
import type { Core } from './core';
import { PARTNER } from './tuning';

type Tone = 'warn' | 'calm' | 'cheer';
type Cue = AttackId | 'adapt' | 'phase' | 'low' | 'streak' | 'perfect' | 'guard' | 'down' | 'back' | 'start' | 'won' | 'sealed' | 'noWarp' | 'unlock';
/** The microphone may hear these, so no line may contain a voice command word. */
export const LINES: Record<Cue, { tone: Tone; text: string[] }> = {
  swipe: { tone: 'warn', text: ['Claws coming. Step aside.', 'That one is winding up.', 'Mind its reach.'] },
  cleave: { tone: 'warn', text: ['Wide axe! Get behind him.', 'Cleave, circle round!', 'Big arc. Go to his back.'] },
  slam: { tone: 'warn', text: ['He is jumping! Clear the circle.', 'Overhead! Move your feet.', 'Look up and get out!'] },
  charge: { tone: 'warn', text: ['Charge! Sidestep.', 'He is lining you up. Go wide.', 'Straight line, step off it!'] },
  flurry: { tone: 'warn', text: ['Five quick cuts! Ring up.', 'Fast blades. Guard or run.', 'Flurry! Hold your ring.'] },
  spin: { tone: 'warn', text: ['Spinning! Back off.', 'Give him room, he is turning.', 'Whirl! Four beats, count them.'] },
  tail: { tone: 'warn', text: ['Tail! Get behind it.', 'Sweep, both ways!', 'It is coiling. Go round.'] },
  spit: { tone: 'warn', text: ['Acid, keep walking!', 'Three shots. Do not stand still.', 'Watch the puddles!'] },
  lunge: { tone: 'warn', text: ['It wants to bite. Sidestep!', 'Lunge! Off the line.', 'Jaws, straight ahead!'] },
  wave: { tone: 'warn', text: ['Rings on the water. Step through!', 'Tide rising, near then far!', 'Wait for the ring, then cross.'] },
  crush: { tone: 'warn', text: ['Both fists! Get behind him.', 'He is lifting it all. Go round!', 'Big and slow. Be elsewhere.'] },
  spires: { tone: 'warn', text: ['Spikes in a line! Step off it.', 'Ice under us, go sideways!', 'Watch the crack, then watch your feet.'] },
  hail: { tone: 'warn', text: ['He is throwing himself at us! Keep walking.', 'Falling ice. Four of them!', 'Look up, keep moving!'] },
  quake: { tone: 'warn', text: ['Away first, then back in!', 'The ice will jump. Run, then return.', 'Stomp! Near, then far.'] },
  ram: { tone: 'warn', text: ['He is running! Sidestep.', 'All of him, straight at us!', 'He cannot turn. Go wide!'] },
  greatcut: { tone: 'warn', text: ['Two heavy cuts! Get round.', 'Greatsword, wide!', 'Swing and return, watch both!'] },
  pierce: { tone: 'warn', text: ['Thrust! Off the line.', 'Point first. Sidestep!', 'It is aiming. Do not freeze.'] },
  nova: { tone: 'warn', text: ['Out first, then in!', 'Blue fire! Run, then return.', 'Core flare. Get clear.'] },
  riposte: { tone: 'warn', text: ['It read that one!', 'Counter coming, guard!', 'It was waiting for you!'] },
  cage: { tone: 'warn', text: ['Stay in the middle, then leave!', 'Cage! Stand still, now go.', 'Ring around you. Wait for it.'] },
  adapt: { tone: 'warn', text: ['It is learning you. Change the pattern.', 'Same move too often. Surprise it.', 'It knows that trick now.'] },
  phase: { tone: 'warn', text: ['Something changed. Stay sharp!', 'New stance. Watch first.', 'It is angry. Good, we are winning.'] },
  low: { tone: 'warn', text: ['You are bleeding light. Drink something!', 'Fall back a moment, I have you.', 'Kael, potion. Please.'] },
  streak: { tone: 'cheer', text: ['Perfect rhythm. Keep it.', 'Not one through! More!', 'You are reading every cut.'] },
  perfect: { tone: 'cheer', text: ['Close! Beautiful.', 'Right through it!', 'I felt that miss from here.'] },
  guard: { tone: 'calm', text: ['Mine. Hit it now!', 'I have the front!', 'Got it. Your turn!'] },
  down: { tone: 'warn', text: ['I need a moment...', 'Keep moving. I will get up.'] },
  back: { tone: 'calm', text: ['Back on my feet.', 'Sorry. Where were we?'] },
  start: { tone: 'calm', text: ['Together, then.', 'Read it first. Then cut.', 'I take left. You take the glory.'] },
  won: { tone: 'cheer', text: ['It is over. Look at that light!', 'One more floor below us.', 'We did it. Breathe.'] },
  sealed: { tone: 'warn', text: ['The doors are gone. Only forward now.', 'No way out, and the potions run thin.'] },
  noWarp: { tone: 'warn', text: ['The crystal just went dark. We finish this here.', 'It will not carry us out. Eyes front.', 'No road home from this room, Kael.'] },
  unlock: { tone: 'cheer', text: ['Two blades? Since when?', 'Your other hand. It is glowing!'] },
};
const URGENT: ReadonlySet<Cue> = new Set<Cue>(['unlock', 'noWarp', 'won', 'sealed', 'guard', 'adapt', 'phase']);

export class Callouts {
  private wait = 0;
  private last = new Map<Cue, number>();
  constructor(private core: Core) {}
  tick(dt: number): void { this.wait -= dt; }
  say(cue: Cue): void {
    if (this.wait > (URGENT.has(cue) ? PARTNER.calloutGap - 0.8 : 0)) return;
    const { partner: q, player: p, alone } = this.core.state;
    if (!q.alive && cue !== 'down') return;
    if (alone && Math.hypot(q.x - p.x, q.z - p.z) > 14) return;
    const { tone, text } = LINES[cue], prev = this.last.get(cue) ?? -1;
    let i = Math.floor(this.core.rand() * text.length);
    if (i === prev) i = (i + 1) % text.length;
    this.last.set(cue, i);
    this.wait = PARTNER.calloutGap;
    this.core.bus.emit('callout', { who: q.name, text: text[i].replace(NAMES.hero, p.name), tone });
  }
}
