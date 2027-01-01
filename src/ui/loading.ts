import { FLOORS, SKILLS } from '../core/data';
import type { FloorId } from '../core/types';

/** Things worth knowing, one per wait. */
const TIPS = [
  `Drag to draw a cut. A diagonal line is ${SKILLS.slash.name}, a Z is ${SKILLS.zed.name}.`,
  `Draw a circle as a blow lands. ${SKILLS.circle.name} turns it back.`,
  'Space jumps. In a fight it dodges.',
  'Space again in the air opens the glider. Columns of wind carry it up.',
  'Press B on the glider for a barrel roll. Your partner will answer it.',
  'Press G to change the view: from behind, through your own eyes, or from above.',
  'Press Z to walk instead of jog. Some roads are worth it.',
  'Press L to keep your eyes on one enemy.',
  'A gate crystal carries you back to the gate. Press T to break one.',
  'Brannoc can improve a blade, and it changes shape as it grows.',
];
/**
 * The loading screen. Its markup and style live in index.html, so it stands before any script has arrived.
 * Without a floor it shows the drawn spire, with a floor that floor's picture. Moving parts use only transform and opacity:
 * those keep running while a floor is being built.
 */
export class Loading {
  private el = document.getElementById('boot')!; private at = 0; private timer = 0; private tip = Math.floor(Math.random() * TIPS.length);
  private q = (s: string) => this.el.querySelector<HTMLElement>(s)!;
  on = true;
  constructor() { addEventListener('unhandledrejection', () => { if (this.on) this.q('.b-say').textContent = 'This is taking longer than it should. If nothing happens, reload the page.'; }); }

  /** Resolves once the screen is fully drawn, so heavy work may start. */
  async open(floor: FloorId | null, say: string): Promise<void> {
    if (this.on) { this.to(this.at, say); return; }
    this.on = true; this.at = 0; const f = floor === null ? null : FLOORS[floor], pic = this.q('.b-pic') as HTMLImageElement;
    this.el.classList.toggle('floor', !!f);
    if (f) {
      this.q('.b-no').textContent = `Floor ${f.id}`; this.q('.b-name').textContent = f.name; this.q('.b-tip').textContent = TIPS[this.tip++ % TIPS.length];
      const src = `${import.meta.env.BASE_URL}load/${f.id}.webp`; if (!pic.src.endsWith(src)) pic.src = src;
      await Promise.race([pic.decode().catch(() => {}), new Promise((r) => setTimeout(r, 600))]);
    }
    this.el.classList.add('still'); this.to(0, say); void this.el.offsetWidth; this.el.classList.remove('still', 'gone');
    await new Promise((r) => setTimeout(r, 420));
  }
  /** Share done, 0 to 1. It never runs backwards. */
  to(share: number, say?: string): void {
    this.at = Math.max(this.at, Math.min(1, share)); this.el.style.setProperty('--p', this.at.toFixed(3)); this.el.setAttribute('aria-valuenow', String(Math.round(this.at * 100)));
    if (say) this.q('.b-say').textContent = say;
  }
  /** Follows a count between two shares until the promise is through. */
  async during<T>(work: Promise<T>, from: number, to: number, share: () => number): Promise<T> {
    clearInterval(this.timer); this.timer = window.setInterval(() => this.to(from + (to - from) * share()), 120);
    try { return await work; } finally { clearInterval(this.timer); this.to(to); }
  }
  /** Lets the new step be drawn before the page is busy again. */
  async step(share: number, say?: string): Promise<void> { this.to(share, say); await new Promise((r) => setTimeout(r, 30)); }
  async close(): Promise<void> {
    if (!this.on) return; this.to(1); await new Promise((r) => setTimeout(r, 220));
    this.on = false; this.el.classList.add('gone'); await new Promise((r) => setTimeout(r, 600));
  }
}
