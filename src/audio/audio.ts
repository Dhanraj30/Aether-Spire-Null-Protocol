import type { Bus } from '../core/bus';
import { NAMES } from '../core/data';
import type { Archetype, AttackId, FloorId, GameEvents, SimState } from '../core/types';
import { Ambience } from './ambience';
import { Graph } from './graph';
import { Player } from './music';
import type { ThemeId } from './score';
import { paintOf } from '../fx/paint';
import { SFX, type Hand, type Material, type SfxName, type Weight } from './sfx';
import { spoken } from './spoken';
import type { SoundSpot, SpotKind } from './spots';

export type Mood = 'title' | 'town' | 'field' | 'boss1' | 'boss22' | 'boss41' | 'boss75' | 'victory';
const WEIGHT: Record<AttackId, Weight> = {
  swipe: 'light', flurry: 'light', spin: 'light', tail: 'light', lunge: 'light', pierce: 'light', riposte: 'light',
  crush: 'heavy', quake: 'heavy', ram: 'heavy', spires: 'heavy', hail: 'magic', cleave: 'heavy', slam: 'heavy', charge: 'heavy', greatcut: 'heavy', wave: 'heavy', spit: 'magic', nova: 'magic', cage: 'trap',
};
const MATERIAL: Partial<Record<Archetype, Material>> = { shardling: 'crystal', bogcrawler: 'wet', gravewisp: 'spirit', cragstag: 'crystal', lanternmoth: 'spirit', oathhusk: 'metal', rimewolf: 'wet', hoarbear: 'wet', colossus: 'crystal', leviathan: 'wet', ignis: 'metal', sentinel: 'metal' };
export function themeFor(mood: Mood, floor: FloorId): ThemeId {
  if (mood === 'town' || mood === 'field') return floor === 1 ? 'town' : floor === 22 ? 'lake' : floor === 41 ? 'harbour' : 'nave';
  return mood;
}
const ALIAS: Record<string, SpotKind | undefined> = { stream: 'stream', cascade: 'fall', hens: 'hens', wheat: 'wheat', leaves: 'leaves', windmill: 'leaves', 'upland-wind': 'leaves' };
const VOICES = ['Samantha', 'Ava', 'Allison', 'Serena', 'Zoe', 'Karen', 'Moira', 'Tessa', 'Jenny', 'Aria', 'Zira'];
const LOOKAHEAD = 0.28, TICK = 60, SWINGS: Record<string, number> = { basic: 1, heavy: 1, slash: 2, zed: 4, circle: 1, cross: 16, burst: 8 };

/**
 * All sound. Silent and free until unlock(), which has to be called from a click or key press.
 * Combat sounds follow bus events; swings follow the action timers in SimState, so they stay in step with slow motion.
 */
export class GameAudio {
  private ctx: AudioContext | null = null; private g: Graph | null = null;
  private player: Player | null = null; private amb: Ambience | null = null; private old: { drop(): void; at: number }[] = [];
  private mood: Mood = 'title'; private floor: FloorId = 1; private tension = 0; private vol = 0.8;
  private extra: SoundSpot[] = []; private musicOn = false; private rain = 0; private beat = false; private nextBeat = 0; private slow = false; private timer = 0; private speech = false; private voice: SpeechSynthesisVoice | null = null; private utter: SpeechSynthesisUtterance | null = null; private unduck = 0;
  private s: SimState | null = null; private seen = new Map<number, number>(); private swingSeq = -1; private swings = 0; private lastHit = 0; private lastHover = 0;
  private offs: (() => void)[] = [];

  constructor(private bus: Bus) {
    this.listen(); document.addEventListener('visibilitychange', this.visible);
    if ('speechSynthesis' in window) { this.pickVoice(); speechSynthesis.addEventListener?.('voiceschanged', this.pickVoice); }
  }

  async unlock(): Promise<void> {
    if (!this.ctx) {
      try { this.ctx = new AudioContext({ latencyHint: 'interactive' }); } catch { return; } // no audio device: the game plays on in silence
      this.g = new Graph(this.ctx); this.setVolume(this.vol); this.begin(0.8); this.timer = window.setInterval(this.tick, TICK);
    }
    if (this.ctx.state !== 'running') await this.ctx.resume().catch(() => undefined);
    this.tick();
  }
  setVolume(v: number): void { this.vol = Math.min(1, Math.max(0, v)); if (this.g) this.g.master.gain.setTargetAtTime(1.12 * this.vol ** 1.5, this.g.ctx.currentTime, 0.03); }
  setMood(m: Mood, floor: FloorId): void {
    const same = themeFor(m, floor) === themeFor(this.mood, this.floor) && (this.player !== null || !this.musicOn), moved = floor !== this.floor;
    this.mood = m; this.floor = floor; if (!this.g) return;
    if (same && !moved) { this.player?.setTension(this.level()); return; } // town to road: the same tune picks up its drums
    this.begin(m.startsWith('boss') ? 0.05 : 1);
  }
  /** Off by default: the game then has only the sounds of the place. */
  setMusic(on: boolean): void { if (on === this.musicOn) return; this.musicOn = on; if (!this.g) return; if (on) this.begin(1); else if (this.player) { this.player.release(1.5); this.old.push({ drop: this.player.drop.bind(this.player), at: this.g.ctx.currentTime + 4 }); this.player = null; } }
  /** What the floor itself adds to the list in spots.ts; kinds without a recording are left out. */
  setSpots(list: readonly { kind: string; x: number; z: number; r: number }[]): void { this.extra = list.flatMap((p) => { const kind = ALIAS[p.kind]; return kind ? [{ ...p, kind }] : []; }); if (this.amb) this.amb.extra = this.extra; }
  /** 0 dry .. 1 pouring. */
  setRain(x: number): void { this.rain = x; }
  setTension(x: number): void { const v = Math.min(1, Math.max(0, x)); if (Math.abs(v - this.tension) < 0.02 && v !== 0 && v !== 1) return; if (v === this.tension) return; this.tension = v; this.player?.setTension(this.level()); }
  heartbeat(on: boolean): void { if (on && !this.beat && this.g) this.nextBeat = this.g.ctx.currentTime + 0.05; this.beat = on; }
  setSpeech(on: boolean): void { this.speech = on; if (!on && 'speechSynthesis' in window) { speechSynthesis.cancel(); this.hush(); } }
  /** Call every rendered frame. */
  update(s: SimState, _dt: number, yaw = s.player.yaw): void {
    this.s = s; const g = this.g; if (!g) return;
    this.amb?.update({ x: s.player.x, z: s.player.z, yaw, boss: s.bossActive, rain: this.rain, fly: !!s.player.fly });
    const slow = s.timeScale < 0.9;
    if (slow !== this.slow) { this.slow = slow; g.slowmo(slow); this.play(slow ? 'assistOn' : 'assistOff'); }
    const a = s.player.action;
    if (a.name === 'skill') {
      if (a.seq !== this.swingSeq) { this.swingSeq = a.seq; this.swings = 0; }
      const n = SWINGS[a.variant ?? 'basic'] ?? 1;
      // one whoosh just ahead of each evenly spaced hit
      if (this.swings < n && a.t / a.dur >= (this.swings + 0.3) / n) { this.swings++; this.play('cut', { hand: this.hand(s.player), weight: a.variant === 'heavy' ? 0.9 : n > 8 ? 0.05 : n > 2 ? 0.2 : 0.4, gain: n > 8 ? 0.6 : 0.9, pan: this.swings % 2 ? 0.15 : -0.15 }); }
    }
    for (const e of s.entities) {
      if (e.id === s.player.id || e.action.name !== 'attack' || this.seen.get(e.id) === e.action.seq) continue;
      this.seen.set(e.id, e.action.seq); this.play(paintOf(e) ? 'cut' : 'whoosh', { hand: this.hand(e), weight: e.kind === 'boss' ? 1 : 0.35, pan: this.pan(e.x, e.z), gain: e.kind === 'partner' ? 0.55 : e.kind === 'ally' ? 0.4 : 1 });
    }
  }
  dispose(): void {
    clearInterval(this.timer); clearTimeout(this.unduck); for (const f of this.offs) f(); this.offs = []; document.removeEventListener('visibilitychange', this.visible);
    if ('speechSynthesis' in window) { speechSynthesis.removeEventListener?.('voiceschanged', this.pickVoice); speechSynthesis.cancel(); }
    this.g?.dispose(); void this.ctx?.close().catch(() => undefined); this.ctx = null; this.g = null; this.player = null; this.amb = null;
  }

  private level(): number { return this.mood === 'field' ? Math.max(0.5, this.tension) : this.tension; }
  private begin(fade: number): void {
    const g = this.g!, t = g.ctx.currentTime, id = themeFor(this.mood, this.floor);
    if (this.musicOn && this.player?.id !== id) {
      if (this.player) { this.player.release(fade < 0.2 ? 0.6 : 2); this.old.push({ drop: this.player.drop.bind(this.player), at: t + 5 }); }
      this.player = new Player(g, id, t + (fade < 0.2 ? 0.25 : 0.4), this.level(), fade);
    }
    if (this.amb?.floor !== this.floor) {
      if (this.amb) { this.amb.release(2); this.old.push({ drop: this.amb.drop.bind(this.amb), at: t + 5 }); }
      this.amb = new Ambience(g, this.floor, t); this.amb.extra = this.extra;
    }
    g.hall(this.floor === 1 ? 0 : this.floor === 22 || this.floor === 41 ? 1 : 2);
  }
  private tick = (): void => {
    const g = this.g, c = this.ctx; if (!g || !c || c.state !== 'running') return;
    const t = c.currentTime; this.player?.schedule(t + LOOKAHEAD); this.amb?.schedule(t + LOOKAHEAD);
    if (this.beat && t > this.nextBeat - 0.1) { const p = this.s?.player, low = p ? 1 - Math.min(1, p.hp / p.maxHp / 0.3) : 0.5; SFX.heartbeat(g, Math.max(t, this.nextBeat), { urgency: low }); this.nextBeat = Math.max(t, this.nextBeat) + 1.05 - low * 0.35; }
    for (let i = this.old.length - 1; i >= 0; i--) if (this.old[i].at < t) { this.old[i].drop(); this.old.splice(i, 1); }
  };
  private visible = (): void => { if (!this.ctx) return; if (document.hidden) { void this.ctx.suspend().catch(() => undefined); if ('speechSynthesis' in window) speechSynthesis.cancel(); } else void this.ctx.resume().catch(() => undefined); };
  private play(name: SfxName, o?: object): void { const g = this.g; if (g && this.ctx?.state === 'running') (SFX[name] as (g: Graph, t: number, o?: object) => void)(g, g.ctx.currentTime + 0.002, o); }
  /** Left-right position relative to the way the hero faces. */
  private pan(x: number, z: number): number { const p = this.s?.player; if (!p) return 0; return Math.max(-0.6, Math.min(0.6, ((x - p.x) * Math.cos(p.yaw) - (z - p.z) * Math.sin(p.yaw)) / 9)); }
  private hand(e: Parameters<typeof paintOf>[0]): Hand | undefined { return paintOf(e)?.who as Hand | undefined; }
  private entity(id: number) { const l = this.s?.entities; if (l) for (const e of l) if (e.id === id) return e; return undefined; }

  private listen(): void {
    const on: Bus['on'] = (k, f) => { const off = this.bus.on(k, f); this.offs.push(off); return off; };
    on('strike', (e) => { if (e.shape !== 'basic') this.play('rune', { n: { slash: 0, zed: 1, circle: 2, cross: 3 }[e.shape] }); });
    on('hit', (e) => {
      const p = this.s?.player; if (p && e.target === p.id) return; // playerHit covers it
      const now = performance.now(); if (now - this.lastHit < 28) return; this.lastHit = now; // several targets, one blow
      const t = this.entity(e.target); this.play('clash', { heavy: e.heavy, mat: (t && MATERIAL[t.archetype]) ?? 'metal', pan: this.pan(e.x, e.z), gain: !p || e.attacker === p.id ? 0.75 : 0.45 });
      const hand = this.hand(this.entity(e.attacker)); if (hand) this.play('bite', { hand, heavy: e.heavy, pan: this.pan(e.x, e.z), gain: !p || e.attacker === p.id ? 1 : 0.5 });
    });
    on('playerHit', (e) => this.play('hurt', { hard: e.amount > (this.s?.player.maxHp ?? 100) * 0.18 }));
    on('parry', (e) => this.play('parry', { streak: e.streak, partner: e.by === 'partner', hand: this.hand(e.by === 'partner' ? this.s?.partner : this.s?.player), pan: this.pan(e.x, e.z) }));
    on('dodge', (e) => this.play('dodge', e)); on('switch', (e) => this.play('swap', { success: e.success }));
    on('windup', (e) => { const s = this.entity(e.id); if (s?.kind === 'partner') return; this.play('telegraph', { weight: WEIGHT[e.attack], dur: e.dur, pan: s ? this.pan(s.x, s.z) : 0 }); });
    on('bossPhase', () => { this.play('roar', { floor: this.floor }); this.dip(0.45, 900); }); on('bossStart', () => this.play('roar', { floor: this.floor })); on('bossAdapt', () => this.play('adapt'));
    on('death', (e) => { if (e.kind === 'mob' || e.kind === 'boss') this.play('shatter', { big: e.kind === 'boss', pan: this.pan(e.x, e.z) }); });
    on('playerDown', () => this.play('down')); on('respawn', () => this.play('respawn')); on('heal', () => this.play('heal')); on('burst', () => { this.play('cascade', { hand: this.hand(this.s?.player) }); this.dip(0.5, 700); });
    on('skillStart', (e) => { if (e.skill === 'heavy') this.play('gather', { hand: this.hand(this.s?.player), dur: e.dur * 0.55 }); }); on('art', (e) => this.play('scene', { kind: e.kind, step: e.step, hand: this.hand(this.s?.player) })); on('ally', (e) => this.play('guild', { what: e.what, pan: this.pan(e.x, e.z) }));
    on('sealed', (e) => this.play('seal', e)); on('levelUp', () => this.play('levelUp')); on('skillUp', () => this.play('skillUp')); on('weapon', () => this.play('levelUp')); on('unlockTwinFang', () => { this.play('unlock'); this.dip(0.4, 1600); });
    on('karma', (e) => this.play('karma', { bad: e.karma !== 'green' })); on('quest', (e) => this.play('quest', e)); on('townHit', () => this.play('thud')); on('helped', () => this.play('skillUp'));
    on('pickup', (e) => this.play('pickup', e)); on('warp', (e) => { this.play(e.ok ? 'warp' : 'crack'); if (e.ok) this.dip(0.45, 900); });
    let floor: GameEvents['step'] = { surface: 'stone' }; const thump = (e: { id: number }): void => { if (e.id === this.s?.player.id) this.play('step', { ...floor, run: 1.2 }); };
    on('step', (e) => { floor = e; this.play('step', e); }); on('jump', thump); on('land', thump); on('uiClick', () => this.play('click')); on('menu', (e) => this.play('menu', e));
    on('uiHover', () => { const t = performance.now(); if (t - this.lastHover > 45) { this.lastHover = t; this.play('hover'); } });
    on('callout', (e) => { this.play('comm', { warn: e.tone === 'warn' }); if (e.who === NAMES.partner) this.say(e.text, e.tone); });
  }
  private dip(depth: number, ms: number): void { this.g?.duck(depth, 0.03); clearTimeout(this.unduck); this.unduck = window.setTimeout(this.hush, ms); }
  private hush = (): void => { clearTimeout(this.unduck); this.g?.duck(1, 0.35); spoken.until = Math.min(spoken.until, performance.now() + 350); };
  private pickVoice = (): void => {
    const list = speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en') && v.localService);
    this.voice = VOICES.map((n) => list.find((v) => v.name.includes(n))).find(Boolean) ?? list.find((v) => v.default) ?? null;
  };
  private say(text: string, tone: 'warn' | 'calm' | 'cheer'): void {
    // only local voices: a remote one would need the network and arrive too late to be a warning
    if (!this.speech || !('speechSynthesis' in window) || !this.voice || document.hidden || this.vol === 0) return;
    if (speechSynthesis.speaking) { if (tone !== 'warn') return; speechSynthesis.cancel(); }
    const u = new SpeechSynthesisUtterance(text); u.voice = this.voice; u.lang = this.voice.lang; u.volume = Math.min(1, this.vol * 1.2);
    u.rate = tone === 'warn' ? 1.28 : 1.08; u.pitch = tone === 'cheer' ? 1.22 : tone === 'warn' ? 1.15 : 1.08;
    const ms = 700 + text.length * 75; spoken.text = text; spoken.until = performance.now() + ms; this.utter = u; this.dip(0.35, ms);
    u.onend = u.onerror = () => { if (this.utter === u) { this.utter = null; this.hush(); } };
    speechSynthesis.speak(u);
  }
}
