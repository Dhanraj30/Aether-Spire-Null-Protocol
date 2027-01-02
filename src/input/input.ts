import type { CommandId, Intent, MoveAxes, ShapeId } from '../core/types';
import { StrokeGate, type Pt, type Resolved } from './recognizer';
import { RuneCanvas } from './rune';
import type { Sticks } from './pad';

const TURN = 2.3;             // rad/s, keyboard camera
const STROLL = 0.46;          // share of full speed: a true walk
const EASE = 0.4;             // s from the first step to full speed
const DRAG = 0.0052;          // rad per pixel, right-drag
const WHEEL = 0.0042;         // rad per pixel, two-finger scroll
const HOLD = 260;             // ms: a press this long, without a stroke, is a heavy blow
const CLICK = 14;             // px of travel below which a press is a click, not a stroke
const COMMANDS: Record<string, CommandId> = { Digit1: 'switch', Numpad1: 'switch', KeyR: 'switch', Digit2: 'heal', Numpad2: 'heal', KeyH: 'heal', Digit3: 'burst', Numpad3: 'burst', KeyF: 'burst' };
const SKILLS: Record<string, ShapeId> = { KeyJ: 'slash', KeyK: 'zed', KeyI: 'circle', KeyO: 'cross' };
const HELD = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyQ', 'KeyC', 'ShiftLeft', 'ShiftRight']);
const now = () => performance.now();
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/**
 * Keyboard, trackpad and mouse (touch works too) turned into Intents plus polled movement axes.
 * Keys are matched by physical position (event.code), so WASD stays under the left hand on any layout.
 */
export class Input {
  private held = new Set<string>();
  private out: MoveAxes = { x: 0, y: 0, look: 0, sprint: false };
  private look = 0; private polled = now();
  private on = true; private cross = false;
  private gate = new StrokeGate(); private timer = 0;
  private rune: RuneCanvas;
  private pts: Pt[] | null = null; private drawId = -1; private travel = 0; private startT = 0; private touch = false;
  private turnId = -1; private lastX = 0; private lastY = 0; private lift = 0; private hoverX = 0; private hoverY = 0;
  private flip = false;
  /** Set while the keys only mean "push": strikes still count, but no rune is drawn over the scene. */
  quiet = false;
  private stroll = false; private pick = 0;
  private tapT = 0; private tapSide = 0; private strafe = 0; private strafeUntil = 0; private walk = 0; private holdTimer = 0; private edge = false;
  private off = new AbortController();
  private restore: [string, string, string];

  constructor(private target: HTMLElement, private o: { onIntent(i: Intent): void; onWalk?(on: boolean): void }) {
    this.rune = new RuneCanvas(target.parentElement ?? document.body);
    const root = document.documentElement;
    this.restore = [root.style.overscrollBehavior, target.style.touchAction, target.style.userSelect];
    // the wheel handler stops back-swipe over the game; this covers the rest of the page
    root.style.overscrollBehavior = 'none'; target.style.touchAction = 'none'; target.style.userSelect = 'none';
    const signal = this.off.signal;
    window.addEventListener('keydown', this.keyDown, { signal });
    window.addEventListener('keyup', (e) => { this.held.delete(e.code); if (e.key === 'Meta') this.held.clear(); }, { signal });
    window.addEventListener('blur', this.release, { signal });
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.release(); }, { signal });
    target.addEventListener('pointerdown', this.pointerDown, { signal });
    target.addEventListener('pointermove', this.pointerMove, { signal });
    target.addEventListener('pointerup', this.pointerUp, { signal });
    target.addEventListener('pointercancel', this.pointerCancel, { signal });
    target.addEventListener('contextmenu', (e) => { if (this.mine(e)) e.preventDefault(); }, { signal });
    // stops the middle-click autoscroll cursor
    target.addEventListener('mousedown', (e) => { if (e.button === 1 && this.mine(e)) e.preventDefault(); }, { signal });
    target.addEventListener('wheel', this.wheel, { signal, passive: false });
  }

  /** Current movement; also hands over and clears the camera turn gathered since the last call. The object is reused.
   *  calm: no fight on, so the first steps build up and the walk key counts; in a fight every step is instant. */
  axes(calm = false, stick?: Sticks): MoveAxes {
    const t = now(), dt = Math.min(0.1, (t - this.polled) / 1000), h = this.held, o = this.out; this.polled = t;
    const right = h.has('KeyD') || h.has('ArrowRight'), left = h.has('KeyA') || h.has('ArrowLeft');
    let x = (right ? 1 : 0) - (left ? 1 : 0), y = (h.has('KeyW') || h.has('ArrowUp') ? 1 : 0) - (h.has('KeyS') || h.has('ArrowDown') ? 1 : 0);
    if (!x && (t < this.strafeUntil)) x = this.strafe;
    if (!y) y = this.walk;
    if (x && y) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    o.sprint = h.has('ShiftLeft') || h.has('ShiftRight');
    const full = this.stroll && !o.sprint ? STROLL : 1;
    this.pick = !calm ? 1 : !x && !y ? STROLL : this.pick < full ? Math.min(full, this.pick + dt * (1 - STROLL) / EASE) : Math.max(full, this.pick - dt * (1 - STROLL) / EASE);
    o.x = x * this.pick; o.y = y * this.pick;
    o.look = this.look + ((h.has('KeyC') ? 1 : 0) - (h.has('KeyQ') ? 1 : 0)) * TURN * dt;
    this.look = 0;
    // A tilted stick already says how fast; keys and stick never add up to more than a run.
    if (stick && this.on) { o.look += stick.look; if (stick.x || stick.y) { o.x = stick.x; o.y = stick.y; o.sprint ||= stick.sprint; } }
    return o;
  }
  /** Look up (+) or down (-) gathered since the last call, in radians: scroll, or drag with the right button. */
  tilt(stick?: Sticks): number { const v = this.lift + (this.on ? stick?.tilt ?? 0 : 0); this.lift = 0; return v; }
  /** While off, nothing is emitted, axes read zero and browser defaults are left alone. */
  setEnabled(on: boolean): void { if (this.on === on) return; this.on = on; this.release(); }
  /** Call when the two-blade skill unlocks. Until then a diagonal never waits for a possible second stroke. */
  setCrossEnabled(on: boolean): void { this.cross = this.gate.crossEnabled = on; if (!on) this.flush(true); }
  dispose(): void {
    this.release(); this.off.abort(); this.rune.dispose();
    document.documentElement.style.overscrollBehavior = this.restore[0]; this.target.style.touchAction = this.restore[1]; this.target.style.userSelect = this.restore[2];
  }

  private emit(i: Intent): void { if (this.on) this.o.onIntent(i); }
  private side(): -1 | 0 | 1 { const h = this.held, d = +(h.has('KeyD') || h.has('ArrowRight')) - +(h.has('KeyA') || h.has('ArrowLeft')); return d as -1 | 0 | 1; }
  /** The game surface itself, not a button or panel laid over it. */
  private mine(e: Event): boolean { return e.target === this.target || e.target instanceof HTMLCanvasElement; }
  private release = (): void => {
    this.held.clear(); this.look = this.lift = 0; this.walk = 0; this.strafeUntil = 0; clearTimeout(this.holdTimer); clearTimeout(this.timer);
    this.pts = null; this.drawId = this.turnId = -1; this.gate.reset(); this.rune.cancel();
  };

  private keyDown = (e: KeyboardEvent): void => {
    if (!this.on || typing(e.target)) return;
    // macOS never sends keyup for keys released while Cmd is down, so do not track them at all
    if (e.metaKey || e.ctrlKey || e.altKey) { if (e.metaKey) this.held.clear(); return; }
    const c = e.code;
    if (HELD.has(c)) { this.held.add(c); if (c.startsWith('Arrow')) e.preventDefault(); return; }
    if (c === 'Tab') { e.preventDefault(); if (!e.repeat) this.emit({ type: 'menu' }); return; }
    if (c === 'Space') { e.preventDefault(); if (!e.repeat) this.emit({ type: 'jump', dir: this.side(), auto: true }); return; }
    if (e.repeat) return;
    if (c === 'KeyE') this.emit({ type: 'interact' });
    else if (c === 'KeyV') this.emit({ type: 'jump', dir: this.side() });
    else if (c === 'KeyB') this.emit({ type: 'dodge', dir: this.side() });
    else if (c === 'KeyL') this.emit({ type: 'lock' });
    else if (c === 'KeyU') this.emit({ type: 'heavy' });
    else if (c === 'KeyX') this.emit({ type: 'lead' });
    else if (c === 'KeyZ') { this.stroll = !this.stroll; this.o.onWalk?.(this.stroll); }
    else if (c === 'KeyG') this.emit({ type: e.shiftKey ? 'lens' : 'view' });
    else if (c === 'KeyT') this.emit({ type: 'warp' });
    else if (COMMANDS[c]) this.emit({ type: 'command', command: COMMANDS[c], source: 'key' });
    else if (SKILLS[c]) this.skillKey(SKILLS[c]);
  };
  /** A skill on a key or a controller button. */
  skill(shape: ShapeId): void { if (this.on) this.skillKey(shape); }
  private skillKey(shape: ShapeId): void {
    if (shape === 'cross' && !this.cross) shape = 'basic';
    const angle = shape === 'slash' || shape === 'basic' ? this.nextAngle() : shape === 'cross' ? Math.PI * 3 / 4 : 0;
    if (shape !== 'basic' && !this.quiet) this.rune.stamp(shape, angle);
    this.emit({ type: 'strike', shape, angle, confidence: 1 });
  }
  /** Keys and clicks carry no direction, so alternate the two downward diagonals: repeated cuts look like a combo. */
  private nextAngle(): number { this.flip = !this.flip; return this.flip ? Math.PI / 4 : Math.PI * 3 / 4; }

  private wheel = (e: WheelEvent): void => {
    if (!this.on || !this.mine(e)) return;
    e.preventDefault();
    if (e.ctrlKey) return; // pinch
    const unit = e.deltaMode === 1 ? 16 : 1;
    // a vertical scroll always leaks a little sideways movement; ignore it
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) * 0.6) this.look += Math.max(-120, Math.min(120, e.deltaX * unit)) * WHEEL;
    else this.lift -= Math.max(-120, Math.min(120, e.deltaY * unit)) * WHEEL * 0.6;
  };

  private pointerDown = (e: PointerEvent): void => {
    if (!this.on || !this.mine(e)) return;
    if (e.button === 1) { this.emit({ type: 'lock' }); return; }
    try { this.target.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    if (e.button === 2 || (e.button === 0 && e.ctrlKey)) { this.turnId = e.pointerId; this.lastX = e.clientX; this.lastY = e.clientY; return; }
    if (e.button !== 0 || this.pts) return;
    this.fire(this.gate.down(now()));
    this.arm();
    this.touch = e.pointerType === 'touch'; this.edge = this.touch && e.clientY < 36;
    this.drawId = e.pointerId; this.travel = 0; this.startT = now(); this.pts = [{ x: e.clientX, y: e.clientY }];
    if (this.edge) return;
    this.rune.begin(e.clientX, e.clientY);
    if (this.touch) {
      const s = this.sideOf(e.clientX);
      this.holdTimer = window.setTimeout(() => { if (this.travel < CLICK) { if (s) { this.strafe = s; this.strafeUntil = Infinity; } else this.walk = 1; } }, 190);
    }
  };
  private pointerMove = (e: PointerEvent): void => {
    if (e.pointerId === this.turnId) {
      if (!(e.buttons & 3)) { this.turnId = -1; return; }
      this.look += (e.clientX - this.lastX) * DRAG; this.lift -= (e.clientY - this.lastY) * DRAG * 0.8; this.lastX = e.clientX; this.lastY = e.clientY; return;
    }
    if (!this.pts) {
      if (this.gate.waiting) { this.gate.hover(Math.hypot(e.clientX - this.hoverX, e.clientY - this.hoverY)); this.arm(); }
      this.hoverX = e.clientX; this.hoverY = e.clientY; return;
    }
    if (e.pointerId !== this.drawId) return;
    const list = e.getCoalescedEvents?.() ?? [];
    for (const q of list.length ? list : [e]) {
      const p = this.pts[this.pts.length - 1], d = Math.hypot(q.clientX - p.x, q.clientY - p.y);
      if (d < 0.5) continue;
      this.travel += d; this.pts.push({ x: q.clientX, y: q.clientY });
      if (!this.edge) this.rune.point(q.clientX, q.clientY);
    }
  };
  private pointerUp = (e: PointerEvent): void => {
    if (e.pointerId === this.turnId) { this.turnId = -1; return; }
    if (e.pointerId !== this.drawId || !this.pts) return;
    clearTimeout(this.holdTimer); this.walk = 0; if (this.strafeUntil === Infinity) this.strafeUntil = 0;
    const pts = this.pts, t = now(); this.pts = null; this.drawId = -1; this.hoverX = e.clientX; this.hoverY = e.clientY;
    if (this.edge) { if (e.clientY - pts[0].y > 70) this.emit({ type: 'menu' }); return; }
    let box = 0; for (const p of pts) box = Math.max(box, Math.hypot(p.x - pts[0].x, p.y - pts[0].y));
    if (box < CLICK) {
      this.flush(true); this.rune.cancel();
      if (this.touch) { if (t - this.startT < 260) this.tap(this.sideOf(e.clientX), t); }
      else if (t - this.startT >= HOLD) this.emit({ type: 'heavy' });
      else this.emit({ type: 'strike', shape: 'basic', angle: this.nextAngle(), confidence: 1 });
      return;
    }
    this.rune.end();
    this.fire(this.gate.stroke(pts, t, this.touch));
    this.arm();
  };
  private pointerCancel = (e: PointerEvent): void => {
    if (e.pointerId === this.turnId) this.turnId = -1;
    if (e.pointerId === this.drawId) { this.pts = null; this.drawId = -1; this.walk = 0; this.strafeUntil = 0; clearTimeout(this.holdTimer); this.rune.cancel(); this.flush(true); }
  };

  private sideOf(x: number): -1 | 0 | 1 { return x < innerWidth * 0.36 ? -1 : x > innerWidth * 0.64 ? 1 : 0; }
  private tap(side: -1 | 0 | 1, t: number): void {
    if (t - this.tapT < 320 && side === this.tapSide) { this.tapT = 0; this.strafeUntil = 0; this.emit(side ? { type: 'dodge', dir: side } : { type: 'jump', dir: 0, auto: true }); return; }
    this.tapT = t; this.tapSide = side; if (side) { this.strafe = side; this.strafeUntil = t + 380; }
  }

  private arm(): void {
    clearTimeout(this.timer); const d = this.gate.deadline;
    if (d !== null) this.timer = window.setTimeout(() => this.flush(false), Math.max(0, d - now()) + 1);
  }
  private flush(force: boolean): void { this.fire(this.gate.poll(force ? Infinity : now())); if (!force) this.arm(); }
  private fire(list: Resolved[]): void {
    for (const r of list) { this.rune.resolve(r.shape); this.emit({ type: 'strike', shape: r.shape, angle: r.angle, confidence: r.confidence }); }
  }
}
