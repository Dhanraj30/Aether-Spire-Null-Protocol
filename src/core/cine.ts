import { Vector3 } from '@babylonjs/core';
import type { GameCamera } from './camera';

export type P3 = [number, number, number];
/** One camera move. `say` is written under the picture, with a speaker or as narration. */
export interface Shot { from: P3; to: P3; look: P3; lookTo?: P3; dur: number; fov?: number; say?: string; who?: string }
const ease = (t: number) => { const q = Math.max(0, Math.min(1, t)); return q * q * (3 - 2 * q); };

/** Short films inside the game: bars above and below, no screen furniture, any key goes on. Runs after every other camera. */
export class Cine {
  private shots: Shot[] = []; private i = 0; private t = 0; private back = 1; private done: (() => void) | null = null;
  private el = document.createElement('div'); private text = document.createElement('div');
  private pos = new Vector3(); private look = new Vector3(); private a = new Vector3(); private b = new Vector3(); private cut = false;
  constructor(private g: GameCamera, private host: HTMLElement) {
    this.el.className = 'as-film'; this.text.className = 'as-film-t'; this.el.append(this.text, Object.assign(document.createElement('small'), { textContent: 'Any key to go on' })); this.el.hidden = true; host.append(this.el);
    addEventListener('keydown', (e) => { if (!this.on) return; if (e.key === 'Tab') e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat && this.t > 0.35) this.next(); }, true);
    this.el.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (this.t > 0.35) this.next(); });
  }
  /** The film has the camera. */
  get on(): boolean { return this.shots.length > 0; }
  /** Also true while the picture glides back to the player. */
  get busy(): boolean { return this.on || this.back < 1; }
  play(shots: Shot[], done?: () => void): void {
    this.shots = shots; this.i = 0; this.t = 0; this.back = 0; this.done = done ?? null; this.el.hidden = false; this.host.querySelector('.as-ui')?.classList.add('film'); this.write();
  }
  private write(): void { const s = this.shots[this.i]; this.text.replaceChildren(); if (s.who) this.text.append(Object.assign(document.createElement('b'), { textContent: s.who })); this.text.append(s.say ?? ''); this.text.style.animation = 'none'; void this.text.offsetWidth; this.text.style.animation = ''; }
  private next(): void {
    if (++this.i < this.shots.length) { this.t = 0; this.write(); return; }
    this.shots = []; this.back = 0; this.el.hidden = true; this.host.querySelector('.as-ui')?.classList.remove('film'); const d = this.done; this.done = null; d?.();
  }
  /** Leaving in the middle, for instance to another floor. */
  stop(): void { if (this.on) { this.done = null; this.i = this.shots.length; this.next(); } this.back = 1; }
  apply(dt: number): void {
    const cam = this.g.cam;
    if (this.on) {
      this.t += dt; const s = this.shots[this.i], k = ease(this.t / s.dur) * 0.7 + Math.min(1, this.t / s.dur) * 0.3;
      Vector3.LerpToRef(this.a.set(...s.from), this.b.set(...s.to), k, this.pos); Vector3.LerpToRef(this.a.set(...s.look), this.b.set(...(s.lookTo ?? s.look)), k, this.look);
      cam.position.copyFrom(this.pos); cam.setTarget(this.look); cam.fov = s.fov ?? 0.8; this.cut = true; if (this.t >= s.dur) this.next();
    } else if (this.back < 1) {
      this.back = this.cut ? Math.min(1, this.back + dt / 0.9) : 1; const w = 1 - ease(this.back); if (w > 0) { Vector3.LerpToRef(cam.position, this.pos, w, cam.position); Vector3.LerpToRef(this.g.lookAt, this.look, w, this.a); cam.setTarget(this.a); } else this.cut = false;
    }
  }
}
