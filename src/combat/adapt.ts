import { SKILLS } from '../core/data';
import type { SkillId } from '../core/types';
import type { Core } from './core';
import { ADAPT } from './tuning';

export type Habit = SkillId | 'dodgeLeft' | 'dodgeRight';
const SKILL_HABITS: SkillId[] = ['basic', 'slash', 'zed', 'circle', 'cross'];

/** The final guardian's memory: a decaying share of recent actions per habit. */
export class Adapt {
  private learned = new Set<Habit>();
  private quiet = 0;
  constructor(private core: Core) {}

  private get on(): boolean { return this.core.boss.archetype === 'sentinel' && this.core.state.bossActive; }
  value(h: Habit): number { return this.core.state.adapt[h] ?? 0; }
  knows(h: Habit): boolean { return this.on && this.learned.has(h); }
  /** -1 / 1 when one dodge side is predictable, else 0. */
  side(): -1 | 0 | 1 { return this.knows('dodgeLeft') ? -1 : this.knows('dodgeRight') ? 1 : 0; }

  skill(id: SkillId): void {
    if (!this.on || id === 'burst') return;
    for (const h of SKILL_HABITS) this.blend(h, h === id ? 1 : 0, ADAPT.gain);
  }
  dodge(dir: -1 | 0 | 1): void {
    if (!this.on) return;
    this.blend('dodgeLeft', dir === -1 ? 1 : 0, ADAPT.dodgeGain);
    this.blend('dodgeRight', dir === 1 ? 1 : 0, ADAPT.dodgeGain);
  }
  tick(dt: number): void {
    if (!this.on) return;
    this.quiet -= dt;
    const k = Math.pow(0.5, dt / ADAPT.halfLife), a = this.core.state.adapt;
    for (const h in a) { a[h as Habit]! *= k; this.check(h as Habit); }
  }
  reset(): void {
    this.learned.clear(); this.quiet = 0;
    const a = this.core.state.adapt;
    for (const h in a) delete a[h as Habit];
  }

  private blend(h: Habit, to: number, g: number): void {
    const a = this.core.state.adapt, v = a[h] ?? 0;
    a[h] = v + (to - v) * g;
    this.check(h);
  }
  private check(h: Habit): void {
    const v = this.value(h);
    if (v >= ADAPT.learn && !this.learned.has(h)) {
      this.learned.add(h);
      if (this.quiet <= 0) {
        this.quiet = ADAPT.announceGap;
        this.core.bus.emit('bossAdapt', { habit: h, line: this.line(h) });
        this.core.callouts.say('adapt');
      }
    } else if (v < ADAPT.forget && this.learned.delete(h) && this.quiet <= 0) {
      this.quiet = ADAPT.announceGap;
      this.core.bus.emit('toast', { text: 'The Sentinel loses your rhythm.', tone: 'info' });
    }
  }
  private line(h: Habit): string {
    if (h === 'dodgeLeft') return 'The Sentinel now guards your left step.';
    if (h === 'dodgeRight') return 'The Sentinel now guards your right step.';
    if (h === 'circle') return 'The Sentinel holds its swing, waiting out your Aegis Ring.';
    return `The Sentinel has memorised ${SKILLS[h].name}. It will answer the next one.`;
  }
}
