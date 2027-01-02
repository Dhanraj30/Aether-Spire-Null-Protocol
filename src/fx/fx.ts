import { Camera, Color3, Matrix, Vector3, Vector4 } from '@babylonjs/core';
import type { ActorView } from '../actors/types';
import type { Bus } from '../core/bus';
import type { Archetype, Entity, GameEvents, SimState } from '../core/types';
import { groundAt } from '../core/height';
import type { Stage } from '../render/stage';
import { gfx } from '../render/gfx';
import { Arcs } from './arcs';
import { Ghosts } from './body';
import { Crystals } from './crystals';
import { G, Ground } from './ground';
import { Moves } from './moves';
import { paintOf, type Paint, type RGB } from './paint';
import { Post } from './post';
import { Shards } from './shards';
import { K, Spawn, Sprites, warm } from './sprites';
import { Trails } from './trails';

const CYAN: RGB = [0.30, 0.88, 1], VIOLET: RGB = [0.66, 0.38, 1], CRIMSON: RGB = [1, 0.2, 0.28], GOLD: RGB = [1, 0.72, 0.3], WHITE: RGB = [1, 1, 1], GREEN: RGB = [0.45, 1, 0.62], BLUE: RGB = [0.3, 0.62, 1], DUST: RGB = [0.66, 0.57, 0.48];
/** Shard colours: main, accent. */
const CRYSTAL: Partial<Record<Archetype, [string, string]>> = {
  shardling: ['#56d9e8', '#8df0c8'], bogcrawler: ['#4fd6a4', '#b6e86a'], rimewolf: ['#9fe6ff', '#e8f6ff'], gravewisp: ['#7ea2ff', '#c48cff'], hoarbear: ['#8fd8ff', '#f2f8ff'], cragstag: ['#6fe0c4', '#ffe29a'], lanternmoth: ['#ffb65a', '#9a8cf0'], oathhusk: ['#a8d8ff', '#e8d49a'],
  ignis: ['#ff5a4a', '#ffb45e'], leviathan: ['#35cfd2', '#6a8cff'], colossus: ['#5fd0ff', '#c4a8ff'], sentinel: ['#5f7cff', '#b06bff'],
};
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class Fx {
  readonly shakeOffset = new Vector3();
  /** Seconds of real time the game should hold the simulation still. Counts itself down in update(). */
  hitStop = 0;
  /** Radians to add to the camera's field of view. */
  fovKick = 0;
  readonly post: Post;
  private sprites: Sprites; private trails: Trails; private ground: Ground; private shards: Shards; private ghosts: Ghosts; private arcs: Arcs; private moves: Moves;
  private still = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  /** Less shaking and flashing, when the game's camera sway is off or the system asks for it. */
  private get calm(): boolean { return !!this.still?.matches || !gfx.on('chasecam'); }
  private off: (() => void)[] = []; private trauma = 0; private clock = 0; private sinceStop = 1; private assist = false; private assistT = 0; private kick = 0; private warmT = 1.5;
  private angle = 0; private state: SimState | null = null; private pending: { view: ActorView; e: GameEvents['death']; t: number }[] = []; private hidden: ActorView[] = [];
  private ghostN = 0; private ghostT = 0; private ghostId = -1; private spitT = 0; private heal = 0; private col = new Vector4(); private high = true; private dashSeq = -1; private dustT = 0; private blow = { id: -1, x: 0, z: 0 }; private crystals: Crystals;
  private sp: Spawn = { k: 0, x: 0, y: 0, z: 0, life: 1, s0: 1, r: 1, g: 1, b: 1 };

  constructor(stage: Stage, private camera: Camera, bus: Bus, private o: { actor(id: number): ActorView | undefined }) {
    const { scene } = stage; warm.on = true; scene.setRenderingAutoClearDepthStencil(1, false, false, false);
    this.ground = new Ground(scene); this.ghosts = new Ghosts(scene); this.shards = new Shards(scene); this.trails = new Trails(scene); this.arcs = new Arcs(scene); this.crystals = new Crystals(scene); this.sprites = new Sprites(scene); this.moves = new Moves(this, this.arcs, this.ground, this.sprites); this.post = new Post(stage, camera);
    void this.shards.loadPhysics();
    this.ground.onImpact = (t) => { const f = t.shape === 'line' ? t.length / 2 : t.shape === 'cone' ? t.radius * 0.55 : 0; const x = t.x + Math.sin(t.yaw) * f, z = t.z + Math.cos(t.yaw) * f; this.dust(x, z, 12, Math.min(3, t.radius || t.length / 3)); this.debris(x, z, 9, 5); this.shake(0.32); };
    const on = <E extends keyof GameEvents>(k: E, f: (e: GameEvents[E]) => void) => this.off.push(bus.on(k, f));
    on('hit', (e) => this.onHit(e)); on('parry', (e) => this.onParry(e)); on('death', (e) => this.onDeath(e));
    on('skillStart', (e) => { this.angle = e.angle; this.kick = Math.max(this.kick, 0.03); const p = this.state?.player; if (p) this.dust(p.x, p.z, 4, 0.4); });
    on('assist', (e) => { this.assist = e.on; if (e.on) this.flash(this.hot(), 0.18); });
    on('dodge', (e) => { this.ghostN = 3; this.ghostT = 0; this.ghostId = this.state?.player.id ?? -1; const p = this.state?.player; if (p) { this.dust(p.x, p.z, 6, 0.4); if (e.perfect) { this.ground.add(G.shock, p.x, p.z, 0.4, 3, 0.45, ...this.hot(p)); this.flash(this.hot(p), 0.16); } } });
    on('plant', (e) => { this.dust(e.x, e.z, 22, 0.7); this.ground.add(G.shock, e.x, e.z, 0.3, 2.6, 0.4, 1, 0.95, 0.8); this.shake(0.16); });
    on('jump', (e) => this.dust(e.x, e.z, 4, 0.25)); on('land', (e) => this.dust(e.x, e.z, 8, 0.4));
    on('switch', (e) => { const p = this.state?.partner; if (!p || !e.success) return; this.ghostN = 4; this.ghostT = 0; this.ghostId = p.id; this.kick = 0.07; });
    on('heal', () => { this.heal = 0.9; const p = this.state?.player; if (p) { this.ground.add(G.rune, p.x, p.z, 0.4, 1.5, 1.2, ...GREEN, 0.9); this.beam(p.x, p.z, 0.6, 2.9, 0.9, GREEN, 0.4); this.moves.heal(p, this.high); } });
    on('ally', (e) => this.onAlly(e));
    on('burst', () => { const p = this.state?.player; if (!p) return; this.ground.add(G.rune, p.x, p.z, 1, 3.4, 1.7, ...this.hot(p), 0.75); this.beam(p.x, p.z, 0.9, 7, 0.8, paintOf(p)?.trail ?? BLUE, 0.35); this.shake(0.6); this.stop(0.1); this.flash(this.hot(p), 0.2); this.kick = 0.12; });
    // A boss can grant several levels at once; stacked beams would whiten the screen and hide the shatter.
    let levelled = -9;
    on('levelUp', () => { const p = this.state?.player, now = performance.now() / 1000; if (!p || now - levelled < 1.9) return; levelled = now; this.beam(p.x, p.z, 0.8, 7, 1.4, GOLD, 0.3); this.ground.add(G.rune, p.x, p.z, 0.5, 2.4, 1.9, ...GOLD); this.ground.add(G.shock, p.x, p.z, 0.4, 5, 0.8, ...GOLD); this.motes(p.x, p.z, 36, 1.1, GOLD, 1.6); this.moves.level(p, this.high); });
    on('unlockTwinFang', () => { const p = this.state?.player; if (!p) return; this.ground.add(G.rune, p.x, p.z, 0.5, 4, 2.6, ...VIOLET); this.beam(p.x - 0.5, p.z, 0.6, 11, 2.2, CYAN, 0.8); this.beam(p.x + 0.5, p.z, 0.6, 11, 2.2, VIOLET, 0.8); this.motes(p.x, p.z, 60, 2, VIOLET, 2.2); this.flash(VIOLET, 0.4); });
    on('bossPhase', (e) => { const b = this.ent(e.id); if (!b) return; this.ground.add(G.shock, b.x, b.z, 1, 14, 1, ...CRIMSON); this.put(K.bubble, b.x, 1.6, b.z, 0.6, 1, 8, CRIMSON, 1); this.fan(b.x, 1.8, b.z, 40, 11, CRIMSON, GOLD); this.debris(b.x, b.z, 22, 7); this.dust(b.x, b.z, 16, 2.5); this.shake(0.9); this.flash(CRIMSON, 0.3); });
    on('playerHit', () => { this.flash(CRIMSON, 0.34); this.shake(0.4); });
    on('pickup', (e) => { const c = e.kind === 'heal' ? GREEN : BLUE; this.put(K.star, e.x, 0.9, e.z, 0.35, 0.2, 0.9, WHITE, 1.6); this.put(K.ring, e.x, 0.9, e.z, 0.45, 0.2, 1.2, c, 1.5); this.ground.add(G.shock, e.x, e.z, 0.3, 1.8, 0.5, ...c); this.motes(e.x, e.z, 18, 0.4, c, 1.3); });
    on('warp', (e) => { const p = this.state?.player; if (!p) return; const { x, z } = p;
      if (e.ok) { this.beam(x, z, 1.1, 10, 1.3, BLUE, 0.9); this.ground.add(G.rune, x, z, 0.6, 2.3, 1.5, ...BLUE); this.ground.add(G.shock, x, z, 0.4, 3.2, 0.6, ...CYAN, 0.45); this.motes(x, z, 44, 1, BLUE, 2.4); this.flash(BLUE, 0.5); this.kick = 0.1; }
      else { this.put(K.cut, x, 1.9, z, 0.4, 0.1, 0.16, WHITE, 1.4); for (let i = 0; i < 26; i++) this.throw_(K.chip, x, 1.9, z, rnd(-2.4, 2.4), rnd(0, 3), rnd(-2.4, 2.4), rnd(0.6, 1.2), rnd(0.03, 0.09), 0.7, i % 4 ? BLUE : CRIMSON, 1.2, 9, 0.5, true, rnd(-12, 12)); this.put(K.star, x, 1.9, z, 0.24, 0.2, 0.5, BLUE, 1.2); this.ground.add(G.shock, x, z, 0.4, 1.8, 0.45, ...CRIMSON, 0.5); this.flash(CRIMSON, 0.2); this.shake(0.3); } });
    on('combo', () => { this.loud = this.clock; }); on('art', (e) => this.onArt(e)); on('finisher', () => { this.loud = -9; });
    on('respawn', () => { for (const v of this.hidden) if (!v.root.isDisposed()) v.root.setEnabled(true); this.hidden.length = 0; this.pending.length = 0; });
  }
  /** Milliseconds spent in the last physics step, for profiling. */
  get physicsMs(): number { return this.shards.stepMs; }
  get physicsReady(): boolean { return this.shards.physicsReady; }
  shake(a: number): void { this.trauma = Math.min(1, this.trauma + a); }
  setQuality(q: 'low' | 'high' | 'ultra'): void { this.high = q !== 'low'; this.post.setQuality(q); this.shards.scale = this.high ? 1 : 0.5; this.sprites.limit = this.high ? 1600 : 700; }

  update(s: SimState, dt: number, realDt: number): void {
    this.state = s; this.clock = (this.clock + realDt) % 1000; this.sinceStop += realDt; if (warm.on && (this.warmT -= realDt) <= 0) warm.on = false; this.hitStop = Math.max(0, this.hitStop - realDt);
    const pd = Math.max(dt, realDt * 0.35); // impacts keep playing while the simulation is held
    const sp = this.sprites, cam = this.camera; sp.begin(); this.ground.begin(); this.trails.begin(dt); const near = this.near(s); this.trails.twin = s.player.action.variant === 'cross';
    for (let i = this.pending.length - 1; i >= 0; i--) { const p = this.pending[i]; p.t -= realDt; if (p.t <= 0) { this.pending.splice(i, 1); this.shatter(p.view, p.e, true); } }
    for (const e of s.entities) { if (!e.alive) continue; const v = this.o.actor(e.id); if (v) this.trails.feed(e, v); }
    if (this.ghostN > 0 && (this.ghostT -= realDt) <= 0) { const v = this.o.actor(this.ghostId); this.ghostN--; this.ghostT = 0.06; if (v) { const c = paintOf(this.ent(this.ghostId))?.trail ?? GOLD; this.ghosts.bake(v, c[0], c[1], c[2]); } }
    this.moves.update(s, dt, this.high, near); const pa = s.partner.action; if (pa.name === 'dash' && pa.seq !== this.dashSeq) { this.dashSeq = pa.seq; this.streaks(s.partner, paintOf(s.partner)?.hot ?? GOLD); }
    const pl = s.player; if (this.heal > 0) { this.heal -= pd; for (let i = 0; i < 2; i++) { const a = this.clock * 9 + i * Math.PI, u = 1 - this.heal / 0.9; this.put(K.chip, pl.x + Math.cos(a) * 0.65, 0.1 + u * 1.9, pl.z + Math.sin(a) * 0.65, 0.5, 0.055, 0.02, GREEN, 1.7); } }
    if ((this.dustT -= dt) <= 0) { this.dustT = 0.13; if (pl.action.name === 'skill' && pl.speed > 1.5) this.dust(pl.x, pl.z, 2, 0.25); for (const e of s.entities) if (e.kind === 'boss' && e.alive && (e.action.name === 'windup' || e.action.name === 'attack')) this.wisps(e); }
    // Spit is a heavy glob with a wet tail; nova is a cold star.
    const tail = (this.spitT -= dt) <= 0; if (tail) this.spitT = 0.03;
    for (const p of s.projectiles) { const c = p.kind === 'spit' ? CYAN : VIOLET, r = p.r; const g = p.kind === 'spit' ? 0.7 : 1;
      sp.draw(K.soft, p.x, p.y, p.z, r * 3.2, c[0], c[1] * g, c[2], 0.55); sp.draw(K.orb, p.x, p.y, p.z, r * 1.7, c[0], c[1] * (p.kind === 'spit' ? 0.95 : 0.8), c[2] * (p.kind === 'spit' ? 0.85 : 1), 1, 1.35);
      if (p.kind === 'nova') sp.draw(K.star, p.x, p.y, p.z, r * 2.6, 0.7, 0.8, 1, 0.8, 1.6, this.clock * 3);
      if (tail) this.put(p.kind === 'spit' ? K.orb : K.chip, p.x + rnd(-r, r) * 0.4, p.y + rnd(-r, r) * 0.4, p.z + rnd(-r, r) * 0.4, 0.35, r * 0.6, 0.02, c, 1.2, 0, p.kind === 'spit' ? 3 : -0.5); }
    if (s.lockId !== null) { const e = this.ent(s.lockId), v = e && this.o.actor(e.id); if (e?.alive && v) { const pu = 1 + 0.04 * Math.sin(this.clock * 5); this.ground.put(G.lock, e.x, e.z, 0, (e.radius + 0.55) * pu, 0, 0, 0, 0, 0, 0, 0.06, CYAN[0], CYAN[1], CYAN[2], 0.75); sp.draw(K.reticle, e.x, v.height * 0.58, e.z, 0.34 * pu, 0.75, 0.97, 1, 0.85, 1.1, this.clock * 0.8); } }
    this.crystals.update(s.pickups, this.clock, cam.globalPosition, sp);
    this.ground.end(s.telegraphs, pd); this.trails.end(dt); this.arcs.end(pd, 1); this.shards.update(pd, cam.globalPosition); this.ghosts.update(pd, cam.globalPosition, this.col); sp.end(pd, cam);
    this.trauma = Math.max(0, this.trauma - realDt * 1.9); const k = this.trauma * this.trauma * (this.calm ? 0.06 : 0.32), t = this.clock * 31;
    this.shakeOffset.set((Math.sin(t) + Math.sin(t * 1.73 + 1)) * 0.5 * k, (Math.sin(t * 1.31 + 2) + Math.sin(t * 2.1)) * 0.5 * k, (Math.sin(t * 0.91 + 4) + Math.sin(t * 1.9 + 3)) * 0.35 * k);
    this.assistT += ((this.assist ? 1 : 0) - this.assistT) * Math.min(1, realDt * 11); this.kick *= Math.max(0, 1 - realDt * 5); this.fovKick = this.calm ? 0 : this.assistT * 0.075 + this.kick;
    this.post.assist = this.assistT < 0.01 ? 0 : this.assistT; this.ink(realDt); this.grind(s); this.post.update(s.floor, realDt);
  }
  private loud = -9; private inkT = 0; private inkWait = 0; private lines = 0; private spot = new Vector3(); private seen = new Vector3(); /** Comic-book moments; off together with the fight scenes. */ bold = true;
  /** One blow drawn in two inks, for a tenth of a second and never twice within one. */
  impact(x: number, y: number, z: number, lines = 1): void {
    if (!this.bold || this.calm) return; this.spot.set(x, y, z); this.lines = Math.max(this.lines, lines); if (this.inkWait > 0) return; this.inkWait = 1.1; this.inkT = 0.13; this.stop(0.13);
  }
  /** Speed lines around a point, without the ink. */
  rush(x: number, y: number, z: number, a: number): void { if (!this.bold || this.calm) return; this.spot.set(x, y, z); this.lines = Math.max(this.lines, a); }
  private ink(dt: number): void {
    const k = this.post.ink, cam = this.camera; this.inkWait -= dt; this.lines = Math.max(0, this.lines - dt * 2.4);
    if (this.inkT > 0) { k[0] = this.inkT > 0.07 ? -1 : 1; this.inkT -= dt; } else k[0] = 0; k[1] = Math.min(0.85, this.lines); if (!k[0] && !k[1]) return;
    Vector3.ProjectToRef(this.spot, Matrix.IdentityReadOnly, cam.getScene().getTransformMatrix(), cam.viewport.toGlobal(1, 1), this.seen); k[2] = Math.min(0.9, Math.max(0.1, this.seen.x)); k[3] = Math.min(0.9, Math.max(0.1, 1 - this.seen.y));
  }
  /** The splash colour of whoever is played. */
  private hot(e: Entity | undefined = this.state?.player): RGB { return paintOf(e)?.hot ?? CYAN; }
  /** One long straight cut in the air: middle, direction, half width, half length. */
  cutLine(x: number, y: number, z: number, dx: number, dy: number, dz: number, w: number, l: number, c: RGB, life: number, a = 1, delay = 0): void { const o = this.sp; o.k = K.cut; o.x = x; o.y = y; o.z = z; o.vx = o.vy = o.vz = o.grav = o.drag = o.spin = 0; o.life = life * 1.6; /* long enough to be seen as a line, not a flicker */ o.delay = delay; o.a = a; o.gain = 1.9; o.p = -1; o.bounce = o.pop = false; o.r = c[0]; o.g = c[1]; o.b = c[2]; o.s0 = w; o.s1 = 0.004; o.stretch = l / w; o.rot = 0; o.ax = dx; o.ay = dy; o.az = dz; this.sprites.spawn(o); }
  private onArt(e: GameEvents['art']): void {
    const p = this.state?.player, f = this.ent(e.id); if (!p || !f) return; const pt = paintOf(p), CYAN: RGB = pt?.edge ?? BLUE, HOT = this.hot(p); const gy = groundAt(f.x, f.z);
    if (e.kind === 'vanish' && e.step === 'start') { this.ghostN = 4; this.ghostT = 0; this.ghostId = p.id; this.dust(p.x, p.z, 10, 0.4); this.ground.add(G.shock, p.x, p.z, 0.3, 2.4, 0.35, ...CYAN); }
    else if (e.step === 'pass') {
      // The path itself lights up: one long cut through the foe.
      const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz) || 1, o = this.sp; for (let i = 0; i < 3; i++) { o.k = K.cut; o.x = (p.x + e.x) / 2; o.y = 1.15 + (i - 1) * 0.16; o.z = (p.z + e.z) / 2; o.vx = o.vy = o.vz = o.grav = o.drag = o.spin = 0; o.life = 0.5 - i * 0.1; o.delay = 0; o.a = 1; o.gain = 1.9; o.p = -1; o.bounce = o.pop = false; const c = i === 1 ? WHITE : CYAN; o.r = c[0]; o.g = c[1]; o.b = c[2]; o.s0 = i === 1 ? 0.09 : 0.05; o.s1 = 0.006; o.stretch = d / (2 * o.s0); o.ax = dx / d; o.ay = (i - 1) * 0.05; o.az = dz / d; this.sprites.spawn(o); }
      if (pt?.id === 'ink') this.moves.splashes(pt, f.x, f.z, 1.9, this.high); else if (pt) { for (let i = 1; i < 6; i++) this.moves.pyre(pt, e.x + dx * i / 6, e.z + dz * i / 6, 0.35, 3); }
      this.ghostN = 2; this.ghostT = 0; this.ghostId = p.id; this.dust(p.x, p.z, 14, 0.5); this.rush(f.x, gy + 1.2, f.z, 0.8); this.loud = this.clock;
    }
    else if (e.kind === 'sky' && e.step === 'start') { this.dust(p.x, p.z, 16, 0.6); this.loud = this.clock; this.rush(f.x, gy + 1.6, f.z, 0.7); }
    else if (e.step === 'slam') { if (pt?.id === 'ink') this.moves.splashes(pt, e.x, e.z, 3, this.high); else if (pt) this.moves.planted(pt, e.x, e.z, p.yaw, this.high, 1); this.ground.add(G.crack, e.x, e.z, 1, 3.4, 2.6, ...WHITE, 0.8); this.ground.add(G.shock, e.x, e.z, 0.5, 6, 0.6, ...CYAN); this.debris(e.x, e.z, 24, 7); this.dust(e.x, e.z, 22, 1.3); this.shake(0.8); this.kick = 0.1; this.loud = this.clock; }
    else if (e.kind === 'clash') {
      const mx = (p.x + f.x) / 2, mz = (p.z + f.z) / 2; if (e.step === 'push') { this.fan(mx, 1.35, mz, 12, 8, HOT, WHITE); this.spatter(p, mx, 1.35, mz, 3, 4); this.shake(0.12); } else if (e.step === 'start') { this.fan(mx, 1.35, mz, 50, 12, HOT, WHITE); this.spatter(p, mx, 1.35, mz, 16, 7); this.ground.add(G.shock, mx, mz, 0.5, 7, 0.7, ...HOT); this.impact(mx, gy + 1.35, mz, 1); }
      else if (e.step === 'win') { this.fan(mx, 1.4, mz, 80, 14, CYAN, WHITE); this.ground.add(G.shock, mx, mz, 0.5, 9, 0.8, ...CYAN); this.loud = this.clock; }
    }
  }
  /** While the blades are locked they keep grinding. */
  private grind(s: SimState): void { const a = s.art; if (a?.kind !== 'clash') return; const f = this.ent(a.foe); if (!f || Math.random() > 0.5) return; const p = s.player, k = 0.42; this.fan(p.x + (f.x - p.x) * k, 1.4, p.z + (f.z - p.z) * k, 3, 7, this.hot(p), WHITE); if (Math.random() < 0.3) this.spatter(p, p.x + (f.x - p.x) * k, 1.4, p.z + (f.z - p.z) * k, 1, 4); this.rush(p.x + (f.x - p.x) * k, groundAt(p.x, p.z) + 1.4, p.z + (f.z - p.z) * k, 0.35); }
  view(id: number): ActorView | undefined { return this.o.actor(id); }
  /** Seen through the fighter's own eyes: everything close has to stay thin. */
  private near(s: SimState): boolean { const c = this.camera.globalPosition, p = s.player; return Math.hypot(c.x - p.x, c.z - p.z) < 0.9; }
  private ent(id: number): Entity | undefined { const l = this.state?.entities; if (l) for (const e of l) if (e.id === id) return e; return undefined; }
  private stop(t: number): void { const v = this.sinceStop < 0.16 ? Math.min(t, 0.02) : t; if (v > this.hitStop) { this.hitStop = v; this.sinceStop = 0; } }
  private flash(c: RGB, a: number): void { if (this.calm) a *= 0.35; const f = this.post.flash; if (a > f[3]) { f[0] = c[0]; f[1] = c[1]; f[2] = c[2]; f[3] = a; } }
  put(k: number, x: number, y: number, z: number, life: number, s0: number, s1: number, c: RGB, gain = 1.4, vy = 0, grav = 0, rot = Math.random() * 6): void {
    const o = this.sp; o.k = k; o.x = x; o.y = y; o.z = z; o.vx = 0; o.vy = vy; o.vz = 0; o.life = life; o.delay = 0; o.s0 = s0; o.s1 = s1; o.stretch = 1; o.r = c[0]; o.g = c[1]; o.b = c[2]; o.a = 1; o.rot = rot; o.spin = 0; o.grav = grav; o.drag = 0; o.gain = gain; o.p = -1; o.ax = o.ay = o.az = 0; o.bounce = false; o.pop = false; this.sprites.spawn(o);
  }
  /** Re-spawn helper for moving sprites: set up with put() defaults, then override. */
  throw_(k: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s: number, stretch: number, c: RGB, gain: number, grav: number, drag: number, bounce = false, spin = 0, a = 1, s1 = 0): void {
    const o = this.sp; o.k = k; o.x = x; o.y = y; o.z = z; o.vx = vx; o.vy = vy; o.vz = vz; o.life = life; o.delay = 0; o.s0 = s; o.s1 = s1; o.stretch = stretch; o.r = c[0]; o.g = c[1]; o.b = c[2]; o.a = a; o.rot = Math.random() * 6; o.spin = spin; o.grav = grav; o.drag = drag; o.gain = gain; o.p = -1; o.ax = o.ay = o.az = 0; o.bounce = bounce; o.pop = false; this.sprites.spawn(o);
  }
  fan(x: number, y: number, z: number, n: number, v: number, a: RGB, b: RGB, dx = 0, dy = 0, dz = 0): void {
    for (let i = 0; i < n; i++) { const th = Math.random() * 6.283, ph = rnd(-0.6, 1), q = v * rnd(0.35, 1), c = Math.cos(ph); this.throw_(K.spark, x, y, z, (Math.cos(th) * c + dx) * q, (Math.sin(ph) + dy) * q, (Math.sin(th) * c + dz) * q, rnd(0.18, 0.5), rnd(0.014, 0.032), rnd(8, 18), i % 3 ? a : b, 2, 9, 3.2, true); }
  }
  dust(x: number, z: number, n: number, r: number): void { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = rnd(0.6, 2.2); this.throw_(K.dust, x + Math.cos(a) * r, rnd(0.1, 0.3), z + Math.sin(a) * r, Math.cos(a) * v, rnd(0.3, 1), Math.sin(a) * v, rnd(0.45, 0.95), rnd(0.12, 0.25), 1, DUST, 1, 0, 2.2, false, rnd(-1, 1), 0.42, rnd(0.45, 0.8)); } }
  debris(x: number, z: number, n: number, v: number): void { const c: RGB = [0.45, 0.37, 0.32]; for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, q = rnd(0.3, 0.8) * v; this.throw_(K.chip, x + Math.cos(a) * 0.5, 0.1, z + Math.sin(a) * 0.5, Math.cos(a) * q, rnd(0.5, 1.1) * v, Math.sin(a) * q, rnd(0.6, 1.1), rnd(0.03, 0.1), 0.8, c, 0.9, 13, 0.3, true, rnd(-12, 12), 1, 0.02); } }
  motes(x: number, z: number, n: number, r: number, c: RGB, up: number): void { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, q = Math.sqrt(Math.random()) * r; this.throw_(K.chip, x + Math.cos(a) * q, rnd(0, 0.8), z + Math.sin(a) * q, 0, rnd(0.6, 1.6) * up, 0, rnd(0.8, 1.9), rnd(0.03, 0.07), 0.8, c, 1.8, 0, 0.3, false, rnd(-3, 3)); } }
  /** Guild members, each in their own hand: a green arrow with leaves in its wake, a violet star that bursts into paint, petals, golden silk, a wall of stone. */
  private onAlly(e: GameEvents['ally']): void {
    const dx = e.tx - e.x, dz = e.tz - e.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, t = d / 34, n = this.high ? 1 : 0.5, pt = paintOf(this.ent(e.id)) ?? paintOf({ kind: 'ally', name: 'Maelle' } as Entity)!;
    if (e.what === 'arrow') {
      this.cutLine((e.x + e.tx) / 2, 1.3, (e.z + e.tz) / 2, ux, 0, uz, 0.09, d / 2, pt.trail, 0.32, 0.9); this.cutLine((e.x + e.tx) / 2, 1.3, (e.z + e.tz) / 2, ux, 0, uz, 0.03, d / 2, WHITE, 0.24);
      // The wind of the shot winds round its path and takes leaves along.
      for (let i = 0; i < 26 * n; i++) { const f = i / (26 * n), a = f * 15, r = 0.12 + 0.3 * f, v = rnd(4, 9); this.throw_(K.tongue, e.x + dx * f + uz * Math.cos(a) * r, 1.3 + Math.sin(a) * r, e.z + dz * f - ux * Math.cos(a) * r, ux * v, rnd(-0.5, 1), uz * v, rnd(0.4, 0.75), rnd(0.08, 0.15), 1.8, i % 3 ? pt.body : pt.hot, 1.1, 1, 2.4, false, 0, 1, 0.02); }
      this.ring(e.tx, e.tz, pt.hot, 1.5); this.spatter(this.ent(e.id), e.tx, 1.2, e.tz, 9, 6, ux, uz);
    } else if (e.what === 'bolt') {
      for (let i = 0; i < 22 * n; i++) { const f = rnd(0, 0.35), a = Math.random() * 6.283, v = rnd(0.55, 0.9); this.throw_(K.tongue, e.x + dx * f, 1.45 + Math.sin(a) * 0.18, e.z + dz * f, ux * d / t * v * 0.8 + uz * Math.cos(a) * 1.5, Math.sin(a) * 1.5, uz * d / t * v * 0.8 - ux * Math.cos(a) * 1.5, t * 1.8, rnd(0.1, 0.19), 1.4, i % 3 ? pt.body : pt.edge, 1.1, 0, 0.3, false, 0, 1, 0.03); }
      this.throw_(K.orb, e.x + ux * 0.5, 1.45, e.z + uz * 0.5, ux * 34, 0, uz * 34, t, 0.17, 1, pt.hot, 1.6, 0, 0); this.ring(e.tx, e.tz, pt.hot, 1.3); this.petals(e.tx, e.tz, 10 * n, 0.5, pt);
    } else if (e.what === 'star') {
      const drop = (ox: number, oz: number, s: number, c: RGB) => this.throw_(K.comet, e.tx + ox - 1.6, 7.4, e.tz + oz, 7.3, -32, 0, 0.22, s, 5, c, 1.7, 0, 0, false, 0, 1, s * 0.8);
      drop(0, 0, 0.5, pt.hot); drop(0, 0, 0.24, WHITE); for (let i = 0; i < 6 * n; i++) drop(rnd(-1.4, 1.4), rnd(-1.4, 1.4), rnd(0.08, 0.18), i % 2 ? pt.trail : pt.hot);
      this.ground.add(G.rune, e.tx, e.tz, 0.8, 3, 1.1, ...pt.hot, 0.9); this.ground.add(G.splash, e.tx, e.tz, 1.1, 2.9, 1.6, ...pt.hot, 0.95, 0, 0.18); this.ground.add(G.shock, e.tx, e.tz, 0.4, 3.8, 0.5, ...pt.trail, 1, 0, 0.18);
      this.beam(e.tx, e.tz, 0.6, 7, 0.45, pt.trail, 0.55); this.spatter(this.ent(e.id), e.tx, 0.4, e.tz, 18, 8); this.shake(0.2);
    } else if (e.what === 'heal') { this.ground.add(G.rune, e.tx, e.tz, 0.4, 1.6, 1.4, ...pt.hot, 0.9); this.beam(e.tx, e.tz, 0.6, 2.9, 0.9, GREEN, 0.35); this.petals(e.tx, e.tz, 34 * n, 1.1, pt); this.motes(e.tx, e.tz, 12, 0.7, pt.hot, 1); }
    else if (e.what === 'song') { this.ground.add(G.shock, e.x, e.z, 0.5, 7, 0.9, ...pt.hot); this.ground.add(G.rune, e.x, e.z, 0.5, 2.6, 1.3, ...pt.body, 0.8); this.moves.silk(this.ent(e.id), pt); this.motes(e.x, e.z, 26, 1.8, pt.hot, 1.5); }
    else { this.moves.wall(pt, e.x, e.z, this.high); this.shake(0.35); }
  }
  /** Petals turning upwards round somebody. */
  private petals(x: number, z: number, n: number, r: number, pt: Paint): void { for (let i = 0; i < n; i++) { const a = i * 2.4, q = r * rnd(0.5, 1); this.throw_(K.tongue, x + Math.cos(a) * q, rnd(0.1, 1.2), z + Math.sin(a) * q, -Math.sin(a) * 2.2, rnd(0.6, 2.2), Math.cos(a) * 2.2, rnd(0.7, 1.4), rnd(0.11, 0.2), 1.25, i % 4 === 0 ? pt.edge : i % 4 === 1 ? pt.hot : pt.body, 1.1, 0.4, 0.9, false, 0, 1, 0.03); } }
  private ring(x: number, z: number, c: RGB, r: number): void { this.ground.add(G.shock, x, z, 0.2, r, 0.35, ...c); }
  private beam(x: number, z: number, w: number, h: number, life: number, c: RGB, a: number): void {
    const q = this.sp; q.k = K.beam; q.x = x; q.y = h / 2; q.z = z; q.vx = q.vy = q.vz = 0; q.life = life; q.delay = 0; q.s0 = w * 0.5; q.s1 = w; q.stretch = h / (2 * w); q.r = c[0]; q.g = c[1]; q.b = c[2]; q.a = a; q.rot = q.spin = q.grav = q.drag = 0; q.gain = 1.4; q.p = -1; q.ax = q.az = 0; q.ay = 1; q.bounce = q.pop = false; this.sprites.spawn(q);
  }
  private streaks(e: Entity, c: RGB): void { const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw); for (let i = 0; i < 16; i++) { const o = rnd(-0.5, 0.5); this.throw_(K.spark, e.x + fz * o - fx * rnd(0, 1), rnd(0.2, 1.7), e.z - fx * o - fz * rnd(0, 1), fx * rnd(9, 17), 0, fz * rnd(9, 17), rnd(0.18, 0.36), rnd(0.012, 0.03), rnd(18, 40), i % 3 ? c : WHITE, 1.8, 0, 2); } this.dust(e.x, e.z, 7, 0.4); }
  private wisps(e: Entity): void { const h = this.o.actor(e.id)?.height ?? 2.5; const c = e.archetype === 'leviathan' || e.archetype === 'colossus' ? CYAN : e.archetype === 'sentinel' ? VIOLET : CRIMSON; for (let i = 0; i < 2; i++) { const a = Math.random() * 6.283; this.throw_(K.spark, e.x + Math.cos(a) * e.radius, rnd(0.1, h * 0.8), e.z + Math.sin(a) * e.radius, -Math.sin(a) * 1.4, rnd(1, 2.4), Math.cos(a) * 1.4, rnd(0.4, 0.8), rnd(0.02, 0.045), rnd(6, 12), c, 1.5, 0, 0.6); } }

  /** Paint or fire thrown out of a blow. */
  private spatter(by: Entity | undefined, x: number, y: number, z: number, n: number, v: number, dx = 0, dz = 0): void {
    const pt = paintOf(by); if (!pt) return; if (!this.high) n = Math.ceil(n / 2);
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, q = rnd(0.3, 1) * v, vx = Math.cos(a) * q * 0.7 + dx * v * 0.6, vz = Math.sin(a) * q * 0.7 + dz * v * 0.6;
      if (pt.id === 'ink') this.throw_(K.splat, x, y, z, vx, rnd(-0.1, 0.8) * v, vz, rnd(0.3, 0.7), rnd(0.05, 0.17), 1, i % 4 ? pt.hot : pt.trail, 1.15, 10, 1, true, 0, 1, rnd(0.03, 0.1));
      else this.throw_(K.tongue, x, y, z, vx, rnd(0.1, 0.9) * v, vz, rnd(0.25, 0.5), rnd(0.07, 0.17), rnd(2, 3), i % 3 ? pt.body : pt.hot, 1.1, -1, 2, false, 0, 1, 0.03); }
  }
  private onHit(e: GameEvents['hit']): void {
    const s = this.state; const a = this.ent(e.attacker), t = this.ent(e.target); const taken = !!s && (e.target === s.player.id || e.target === s.partner.id);
    let dx = 0, dz = 0; if (a && t) { dx = t.x - a.x; dz = t.z - a.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; this.blow.id = t.id; this.blow.x = dx; this.blow.z = dz; }
    const pt = taken ? null : paintOf(a), c = taken ? CRIMSON : pt ? pt.hot : e.skill === 'cross' && Math.random() < 0.5 ? VIOLET : CYAN; const h = e.heavy ? 1.6 : 1; const { x, y, z } = e;
    this.put(K.star, x, y, z, 0.15 * h, 0.25 * h, 0.72 * h, WHITE, 1.4); this.put(K.soft, x, y, z, 0.16, 0.45 * h, 0.8 * h, c, 0.7);
    this.fan(x, y, z, e.heavy ? 22 : 9, 8 * h, c, taken ? GOLD : WHITE, dx * 0.7, 0.2, dz * 0.7);
    if (this.high) for (let i = 0; i < (e.heavy ? 7 : 3); i++) { const q = rnd(7, 13); this.throw_(K.comet, x, y, z, (dx + rnd(-0.75, 0.75)) * q, rnd(-0.25, 0.75) * q, (dz + rnd(-0.75, 0.75)) * q, rnd(0.1, 0.19), rnd(0.02, 0.036) * h, rnd(7, 11), i % 3 ? c : WHITE, 1.6, 0, 3); }
    if (pt && t && a && pt.who === 'hadric') { this.ground.add(G.crack, t.x - dx * 0.7, t.z - dz * 0.7, 1.2, 1.7, 1.5, ...pt.hot, 1); this.ground.add(G.shock, t.x - dx * 0.7, t.z - dz * 0.7, 0.3, 2.4, 0.4, ...pt.hot); this.moves.rocks(pt, t.x - dx * 0.7, t.z - dz * 0.7, this.high ? 14 : 5, 5); this.dust(t.x - dx, t.z - dz, 8, 0.6); }
    else if (pt && a && pt.who === 'isaura') this.moves.streamer(pt, a, x, y, z, dx, dz);
    if (pt) { this.spatter(a, x, y, z, e.heavy ? 14 : 5, e.heavy ? 7 : 5, dx, dz); if (e.heavy && t) { if (pt.id === 'ink') this.ground.add(G.splash, t.x + dx * 0.6, t.z + dz * 0.6, 0.5, 1.5, 1.4, ...pt.hot, 0.9); else if (pt.stone) this.moves.rocks(pt, t.x, t.z, this.high ? 8 : 4, 5); } }
    for (let i = 0; i < (e.heavy ? 9 : 4); i++) this.throw_(K.chip, x, y, z, dx * 2 + rnd(-2.6, 2.6), rnd(1, 4), dz * 2 + rnd(-2.6, 2.6), rnd(0.4, 0.8), rnd(0.03, 0.075), 0.7, c, 1.3, 10, 0.6, true, rnd(-14, 14));
    if (!taken) { const o = this.sp; const an = this.angle + rnd(-0.35, 0.35) + (e.skill === 'cross' && Math.random() < 0.5 ? 1.57 : 0); const m = this.camera.getWorldMatrix().m; const ca = Math.cos(an), sa = -Math.sin(an);
      for (let i = 0; i < (e.heavy ? 2 : 1); i++) { o.k = K.cut; o.x = x; o.y = y; o.z = z; o.vx = o.vy = o.vz = o.grav = o.drag = o.spin = 0; o.life = 0.2; o.a = 1; o.gain = 1.7; o.p = -1; o.bounce = o.pop = false; const q = pt ? (i ? pt.hot : pt.edge) : i ? GOLD : c; o.r = q[0]; o.g = q[1]; o.b = q[2]; o.s0 = 0.075 * h; o.s1 = 0.01; o.stretch = 17; o.delay = i * 0.03; const w = i ? 0.35 : 0; o.ax = m[0] * ca + m[4] * (sa + w); o.ay = m[1] * ca + m[5] * (sa + w); o.az = m[2] * ca + m[6] * (sa + w); this.sprites.spawn(o); } }
    if (e.amount > 0) { const j = rnd(-0.35, 0.35), top = y + rnd(0.35, 0.8); const sz = e.heavy ? 0.24 : 0.15; if (taken) this.sprites.number(x + j, top, z, e.amount, 0.17, 1, 0.42, 0.42, false, '-'); else if (e.heavy) this.sprites.number(x + j, top, z, e.amount, sz, 1, 0.86, 0.5, true); else this.sprites.number(x + j, top, z, e.amount, sz, 0.96, 0.98, 1, false); }
    this.shake(e.heavy ? 0.42 : 0.13); this.stop(e.heavy ? 0.085 : 0.035); if (e.heavy) { this.kick = Math.max(this.kick, 0.05); if (t) this.dust(t.x, t.z, 5, t.radius); }
    // The last blow of a chain, of the burst, or of a scene gets its own picture.
    if (e.heavy && !taken && a === s?.player && (e.skill === 'burst' || s?.finisher || this.clock - this.loud < 1.9)) { this.loud = -9; this.post.tone = pt ? (pt.id === 'ink' ? [1, 0.16, 0.5] : [1, 0.42, 0.2]) : [1, 0.99, 0.96]; this.impact(x, y + groundAt(x, z), z); }
    this.o.actor(e.target)?.flash(taken ? '#ff3b52' : '#ffffff', e.heavy ? 0.12 : 0.07);
  }
  private onParry(e: GameEvents['parry']): void {
    const { x, y, z } = e; const partner = e.by === 'partner'; const own = partner ? this.state?.partner : this.state?.player, GOLD: RGB = paintOf(own)?.hot ?? CYAN, c = paintOf(own)?.edge ?? CYAN; this.spatter(own, x, y, z, partner ? 14 : 9, 6);
    if (partner) { this.put(K.cross, x, y, z, 0.6, 1.3, 2.5, GOLD, 1.5, 0, 0, 0.12); this.put(K.soft, x, y, z, 0.3, 0.9, 1.4, GOLD, 0.5); }
    this.put(K.ring, x, y, z, 0.38, 0.25, partner ? 2 : 1.6, c, 1.8); this.put(K.star, x, y, z, 0.3, 0.35, partner ? 0.8 : 1.2, WHITE, 1.4, 0, 0, 0.78); this.fan(x, y, z, partner ? 60 : 38, partner ? 13 : 11, GOLD, WHITE);
    this.ground.add(G.shock, x, z, 0.4, 3.6, 0.5, c[0], c[1], c[2]); this.moves.parry(partner ? this.state?.partner : this.state?.player, partner); this.shake(partner ? 0.5 : 0.3); this.stop(0.12); this.flash(c, 0.2); this.kick = Math.max(this.kick, 0.05);
  }
  private onDeath(e: GameEvents['death']): void {
    if (e.kind !== 'mob' && e.kind !== 'boss') return; const v = this.o.actor(e.id); if (!v) return;
    if (e.kind === 'boss') { this.pending.push({ view: v, e, t: 0.5 }); this.hitStop = 0.5; this.sinceStop = 0; v.flash('#ffffff', 0.5); this.put(K.star, e.x, v.height * 0.6, e.z, 0.22, 0.2, v.height * 0.28, WHITE, 1.1, 0, 0, 0.4); this.flash(WHITE, 0.22); this.shake(0.5); const h = Color3.FromHexString((CRYSTAL[e.archetype] ?? ['#6fe9f5'])[0]); this.ghosts.bake(v, h.r, h.g, h.b, 0.56, true); v.root.setEnabled(false); } else this.shatter(v, e, false);
  }
  private shatter(v: ActorView, e: GameEvents['death'], boss: boolean): void {
    if (v.root.isDisposed()) return; const [a, b] = CRYSTAL[e.archetype] ?? ['#6fe9f5', '#a06bff']; const ca = Color3.FromHexString(a), cb = Color3.FromHexString(b); const c: RGB = [ca.r, ca.g, ca.b];
    if (boss) v.root.setEnabled(true); else this.ghosts.bake(v, c[0], c[1], c[2], 0.24, true);
    this.shards.burst(v, boss ? 620 : 64, ca, cb, boss ? 0.052 * v.height : 0.1, e.x, e.z, boss ? 5.2 : 3.2, this.blow.id === e.id ? this.blow.x : 0, this.blow.id === e.id ? this.blow.z : 0); v.root.setEnabled(false); this.hidden.push(v);
    const y = v.height * 0.5; this.put(K.soft, e.x, y, e.z, 0.3, v.height * 0.5, v.height * 0.8, c, 0.35); this.fan(e.x, y, e.z, boss ? 90 : 16, boss ? 13 : 7, c, WHITE); this.ground.add(G.shock, e.x, e.z, 0.4, boss ? 12 : 2.6, boss ? 1.1 : 0.5, c[0], c[1], c[2], boss ? 0.5 : 0.8);
    if (boss) { this.beam(e.x, e.z, 1.3, 14, 1.9, c, 0.28); this.motes(e.x, e.z, 70, 3.5, c, 1.6); this.shake(1); this.kick = 0.12; this.flash(c, 0.25); } else this.shake(0.16);
  }
  dispose(): void { this.off.forEach((f) => f()); this.sprites.dispose(); this.trails.dispose(); this.arcs.dispose(); this.ground.dispose(); this.shards.dispose(); this.ghosts.dispose(); this.crystals.dispose(); this.post.dispose(); this.pending.length = 0; this.hidden.length = 0; }
}
