import type { Intent, ShapeId } from '../core/types';

/** What the sticks ask for this frame; Input mixes it with the keys. */
export interface Sticks { x: number; y: number; look: number; sprint: boolean; /** Looking up (+) or down (-). */ tilt?: number }
interface Hooks {
  onIntent(i: Intent): void; onSkill(s: ShapeId): void;
  /** Something to talk to, open or enter is in reach: the lower button uses it instead of jumping. */ near(): boolean;
  /** A title, menu or conversation is up: buttons act as its keys. */ inUi(): boolean;
}
const DEAD = 0.16, TURN = 2.9;
/** A dead zone in the middle, then a soft start, so small tilts give small steps. */
export function shape(x: number, y: number): [number, number] {
  const l = Math.hypot(x, y); if (l < DEAD) return [0, 0]; const k = Math.min(1, (l - DEAD) / (0.94 - DEAD)) ** 1.35 / l; return [x * k, y * k];
}
/** Buttons of the browser's "standard" layout (Xbox names; PlayStation: A cross, B circle, X square, Y triangle). */
const A = 0, X = 2, Y = 3, LB = 4, RB = 5, LT = 6, RT = 7, BACK = 8, START = 9, LS = 10, RS = 11, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15, B = 1;
const PLAY: Partial<Record<number, Intent | ShapeId>> = {
  [X]: 'basic', [Y]: { type: 'heavy' }, [RB]: 'slash', [RT]: 'zed', [LB]: 'circle', [LT]: 'cross', [START]: { type: 'menu' }, [RS]: { type: 'lock' },
  [UP]: { type: 'command', command: 'burst', source: 'button' }, [LEFT]: { type: 'command', command: 'switch', source: 'button' }, [RIGHT]: { type: 'command', command: 'heal', source: 'button' }, [DOWN]: { type: 'interact' },
};
const KEYS: Partial<Record<number, string>> = { [A]: 'Enter', [B]: 'Escape', [START]: 'Escape', [UP]: 'ArrowUp', [DOWN]: 'ArrowDown', [LEFT]: 'ArrowLeft', [RIGHT]: 'ArrowRight' };

/** Game controllers. Polled once per frame, because browsers send no events for their buttons. */
export class Pad {
  readonly out: Sticks = { x: 0, y: 0, look: 0, sprint: false, tilt: 0 };
  private was: boolean[] = []; private index = -1; private run = false; private tilt = ''; private again = 0; private back = 0;
  constructor(private h: Hooks) {}
  private find(): Gamepad | null {
    const all = navigator.getGamepads?.() ?? []; let g = this.index >= 0 ? all[this.index] : null;
    if (!g?.connected) { g = null; for (const q of all) if (q?.connected && q.mapping === 'standard') { g = q; break; } this.index = g?.index ?? -1; if (g) this.was = g.buttons.map((b) => b.pressed); }
    return g ?? null;
  }
  poll(dt: number): void {
    const g = this.find(), o = this.out; o.x = o.y = o.look = o.tilt = 0; o.sprint = false; if (!g) { this.was = []; return; }
    const ui = this.h.inUi(), [x, y] = shape(g.axes[0] ?? 0, g.axes[1] ?? 0), hit = (i: number) => !!g.buttons[i]?.pressed && !this.was[i];
    if (ui) {
      for (const i in KEYS) if (hit(+i)) this.key(KEYS[i]!);
      // The stick steps through a list, and keeps stepping while it is held.
      const t = Math.hypot(x, y) < 0.5 ? '' : Math.abs(x) > Math.abs(y) ? (x > 0 ? 'ArrowRight' : 'ArrowLeft') : y > 0 ? 'ArrowDown' : 'ArrowUp'; this.again -= dt;
      if (t && (t !== this.tilt || this.again <= 0)) { this.key(t); this.again = t !== this.tilt ? 0.42 : 0.14; } this.tilt = t; this.run = false; this.back = 0;
    } else {
      this.tilt = 'held'; const [r, up] = shape(g.axes[2] ?? 0, g.axes[3] ?? 0);
      o.x = x; o.y = -y; o.look = r * TURN * dt; o.tilt = -up * TURN * 0.6 * dt;
      // One press of the stick starts a sprint; it lasts until the stick is let go.
      if (hit(LS)) this.run = !this.run; if (Math.hypot(x, y) < 0.3) this.run = false; o.sprint = this.run;
      const side = x > 0.5 ? 1 : x < -0.5 ? -1 : 0;
      if (hit(A)) this.h.onIntent(this.h.near() ? { type: 'interact' } : { type: 'jump', dir: side }); if (hit(B)) this.h.onIntent({ type: 'dodge', dir: side });
      // Back: a tap changes who leads, holding it changes the view.
      if (g.buttons[BACK]?.pressed) { const b = this.back; if (b >= 0) { this.back = b + dt; if (this.back > 0.45) { this.back = -1; this.h.onIntent({ type: 'view' }); } } }
      else { if (this.back > 0) this.h.onIntent({ type: 'lead' }); this.back = 0; }
      for (const i in PLAY) if (hit(+i)) { const p = PLAY[i]!; typeof p === 'string' ? this.h.onSkill(p) : this.h.onIntent(p); }
    }
    this.was = g.buttons.map((b) => b.pressed);
  }
  private key(key: string): void { window.dispatchEvent(new KeyboardEvent('keydown', { key, code: key, bubbles: true, cancelable: true })); }
  rumble(strong: number, ms: number): void {
    const g = this.index >= 0 ? navigator.getGamepads()[this.index] : null; void g?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: strong * 0.6 }).catch(() => {});
  }
}
