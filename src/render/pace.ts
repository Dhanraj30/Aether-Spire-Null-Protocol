import type { Stage } from './stage';
import { gfx, type Quality } from './gfx';

/**
 * Keeps play smooth on slower machines without giving up a sharp picture. Only when frames are clearly late does it first
 * leave out costly effects, and only then draw a little coarser, never by much. A coarser step that does not make frames faster
 * is taken back: then the processor, or a browser that caps the frame rate, is the limit and a softer picture helps nobody.
 */
interface Step { scale: number; off: ('ao' | 'shafts' | 'valley' | 'particles')[] }
const STEPS: Step[] = [{ scale: 1, off: [] }, { scale: 1, off: ['ao', 'shafts'] }, { scale: 1.12, off: ['ao', 'shafts', 'valley', 'particles'] }, { scale: 1.25, off: ['ao', 'shafts', 'valley', 'particles'] }, { scale: 1.5, off: ['ao', 'shafts', 'valley', 'particles'] }];
/** Frames slower than this, in ms, count as late: about 43 a second. */
const LATE = 23, GOOD = 18.5, WINDOW = 1800;
/** Coarsest picture allowed, in screen points per drawn pixel; Low has its own. */
const COARSEST = 1.2;
/** Pictures a second worth drawing. The laptop's heat follows this number more than anything else. */
export const frames = (cool: boolean, calm: boolean, fight: boolean, focus: boolean): number => (!focus ? 20 : calm || (cool && !fight) ? 30 : 60);
export class Pace {
  private step = 0; private base = 1; private n = 0; private sum = 0; private bad = 0; private good = 0; private wait = 12; private sinceUp = 99; private hold = 0; private before = 0; private after: number[] = []; private pause = 0; private sharp = false;
  private chill = false; private cap = 0; private drawn = 0; private hz = 60;
  constructor(private stage: Stage) {
    // How often this screen shows a picture: one of the shortest of its first intervals, as loading makes many long.
    // The engine's own limit carries remainders over, which makes uneven steps; whole screen intervals look smooth.
    (stage.engine as unknown as { _isOverFrameTime(t?: number): boolean })._isOverFrameTime = (t) => { if (!t || !this.cap) { this.drawn = t ?? 0; return false; } if (t - this.drawn < 1000 / this.cap - 5) return true; this.drawn = t; return false; };
    const d: number[] = []; let last = 0; const f = (t: number) => { if (last) d.push(t - last); last = t; if (d.length < 40) requestAnimationFrame(f); else this.hz = 1000 / d.sort((a, b) => a - b)[4]; }; if (typeof requestAnimationFrame !== 'undefined') requestAnimationFrame(f);
  }
  /** Cool laptop: a lighter picture, and half the frames outside fights. */
  cool(on: boolean): void { this.chill = on; this.bad = this.good = this.pause = this.before = 0; this.set(0); }
  /** Called every frame. calm: nothing on the screen needs quick answers. */
  limit(calm: boolean, fight: boolean): void {
    const want = frames(this.chill, calm, fight, typeof document === 'undefined' || document.hasFocus()), cap = want >= 60 && this.hz < 75 ? 0 : want; if (cap === this.cap) return;
    this.cap = cap; this.rest(1);
  }
  /** Call when the player picks a quality; base is that level's own scaling. */
  reset(_q: Quality, base: number): void { this.base = base; this.wait = 12; this.good = this.bad = this.pause = this.before = 0; this.set(0); }
  /** true: never change the picture, whatever the frame rate. */
  keepSharp(on: boolean): void { this.sharp = on; this.bad = this.good = this.pause = this.before = 0; this.set(0); }
  /** Do not judge frames for a moment, after loading or a jump to another place. */
  rest(seconds = 2.5): void { this.hold = seconds; this.n = this.sum = 0; }
  get level(): number { return this.step; }
  update(ms: number): void {
    if (this.sharp || (this.cap && this.cap < 60)) return; const s = ms / 1000; if (this.hold > 0) { this.hold -= Math.min(s, 0.1); return; }
    // One long hitch says nothing about the steady load.
    if (ms > 150) return; this.n++; this.sum += ms; this.sinceUp += s; this.pause = Math.max(0, this.pause - s);
    if (this.sum < WINDOW) return; const avg = this.sum / this.n; this.n = this.sum = 0;
    // Other programs make single windows noisy, so a step is judged on the better of two.
    if (this.before) {
      this.after.push(avg); if (this.after.length < 2) return;
      const helped = Math.min(...this.after) <= this.before * 0.94; this.before = 0; this.after = [];
      // Leaving out effects keeps the picture sharp, so only a coarser step is undone.
      if (!helped) { this.pause = 40; this.bad = 0; if (STEPS[this.step].scale > STEPS[this.step - 1].scale) { this.set(this.step - 1); return; } }
    }
    if (avg > LATE) { this.good = 0; if (++this.bad >= 2 && this.step < STEPS.length - 1 && !this.pause) { this.bad = 0; if (this.sinceUp < 8) this.wait = Math.min(180, this.wait * 2.5); this.before = avg; this.after = []; this.set(this.step + 1); } return; }
    this.bad = 0; if (avg > GOOD) { this.good = 0; return; }
    this.good += WINDOW / 1000; if (this.step > 0 && this.good > this.wait) { this.good = 0; this.sinceUp = 0; this.set(this.step - 1); }
  }
  private set(i: number): void {
    const s = STEPS[(this.step = Math.max(0, i))]; this.hold = 1.2; this.stage.engine.setHardwareScalingLevel(Math.max(this.base, Math.min(COARSEST, this.base * Math.max(s.scale, this.chill && !this.sharp ? 1.2 : 1))));
    for (const k of ['ao', 'shafts', 'valley', 'particles'] as const) gfx.set(k, s.off.includes(k) || (this.chill && (k === 'ao' || k === 'shafts')) ? 0 : undefined);
  }
}
