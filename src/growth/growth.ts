import type { Bus } from '../core/bus';
import { FLOOR_ORDER, FLOORS, LAYOUT, LEDGER, MEET, NAMES } from '../core/data';
import type { Entity, Find, FloorId, GrowthState, Karma, Modifiers, Perks, QuestView, SimState, SkillId, SkillProgress, Trait, V2 } from '../core/types';
import { tidyLook, tidyName, type LeadLook, type Who } from '../core/look';
import type { Dialogue } from '../ui/types';
import { BASE_MODS, FLOOR_XP } from '../combat/tuning';
import { FLOOR_REWARD, forgeCost, ITEMS, MAX_FORGE, powerOf, WEAPONS, type ItemId } from './content';
import { NODES, opened, PATH_OF, PATHS, spent } from './paths';
import { talk } from './dialogue';
import { JOB, Jobs, tidyJobs } from './jobs';
import { Camp } from './camp';
import { Guild, tidyGuild } from './guild';
import { LODGES } from '../core/lodge';

const SKILL_IDS: SkillId[] = ['basic', 'heavy', 'slash', 'zed', 'circle', 'cross', 'burst'];
const TRAITS: Trait[] = ['vanguard', 'tactician', 'lonewolf', 'altruist', 'reckless'];
const MAX_LEVEL = 40, MAX_SKILL = 10;
export const QUEST_ID = 'unsigned-blade';
export const SHARDS_NEEDED = 3;
export const WARM_KARMA = 30;
const MARKED = new Set(['chest', 'shrine', 'vista', 'relic']);
export const PLACES = 16, LIGHTS = 9, VERSES = 3;
/** unknown -> gathering (asked about the forge) -> trial (shards handed over) -> done (blade signed). */
export type QuestStage = 'unknown' | 'gathering' | 'trial' | 'done';

const levelCost = (l: number): number => 80 + 45 * (l - 1);
const skillCost = (l: number): number => 60 + 40 * (l - 1);
const num = (v: unknown, lo: number, hi: number, d: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
export const karmaOf = (v: number): Karma => (v >= 0 ? 'green' : v >= -40 ? 'amber' : 'crimson');

export class Growth {
  readonly state: GrowthState;
  /** Set this to show the reply that follows a dialogue choice. */
  onDialogue: ((d: Dialogue) => void) | null = null;
  /** Set this to open the smith's bench. */
  onForge: (() => void) | null = null;
  /** Set this to open the notice board. */
  onBoard: (() => void) | null = null;
  readonly guild = new Guild(this);
  readonly jobs: Jobs;
  stage: QuestStage = 'unknown';
  /** Ignis was beaten at least once without a potion. */
  cleanWin = false;
  readonly flags = new Set<string>();

  /** The floor the player is on; set by the game when it changes. */
  floor: FloorId = 1;
  private inBoss = false;
  private potionUsed = false;
  private coveredFight = false;
  private lastSkill: SkillId | null = null;
  private repeat = 0;
  private credited = true;
  private hpLow = false;

  readonly camp = new Camp(this);
  constructor(readonly bus: Bus, saved?: string) {
    this.state = this.load(saved);
    this.jobs = new Jobs(this);
    if (saved) try { this.camp.load(JSON.parse(saved)?.meal); } catch { /* unreadable save: no meal */ }
    this.refreshQuests();
    this.listen();
  }

  // ---------- what combat reads ----------
  modifiers(): Modifiers {
    const g = this.state, power = powerOf(WEAPONS[g.equipped] ?? WEAPONS.wayfarer, this.levelOf(g.equipped)) * (1 + 0.05 * (g.level - 1));
    const damage = {} as Record<SkillId, number>;
    for (const id of SKILL_IDS) damage[id] = power * (1 + 0.04 * (g.skills[id].level - 1));
    const perks: Partial<Perks> = {}; let parry = 0, hp = 0;
    for (const n of PATHS[PATH_OF[g.equipped] ?? 'edge'].nodes) {
      if (!g.nodes.includes(n.id)) continue;
      for (const id in n.damage) damage[id as SkillId] *= 1 + n.damage[id as SkillId]!;
      Object.assign(perks, n.perks); parry += n.parry ?? 0; hp += n.hp ?? 0;
    }
    return this.camp.season({
      perks, damage, maxHp: BASE_MODS.maxHp + 10 * (g.level - 1) + hp,
      parryWindow: Math.min(0.48, BASE_MODS.parryWindow + 0.012 * (g.skills.circle.level - 1)) + parry,
      switchWindow: BASE_MODS.switchWindow + g.bond * 0.006, twinFang: g.twinFang,
    });
  }
  equip(id: string): void { if (this.state.weapons.some((w) => w.id === id)) this.state.equipped = id; }

  // ---------- weapon paths ----------
  /** One point per level after the first. */
  canLearn(id: string): boolean { const n = NODES[id], g = this.state; return !!n && !g.nodes.includes(id) && g.points >= n.cost && opened(id, g.nodes); }
  learn(id: string): boolean {
    if (!this.canLearn(id)) return false;
    const g = this.state; g.nodes.push(id); g.points -= NODES[id].cost;
    this.bus.emit('toast', { text: `Learned: ${NODES[id].name}`, tone: 'gold' }); return true;
  }
  /** Takes every point back. Free, so trying things out costs nothing. */
  unlearn(): void { const g = this.state; g.nodes = []; g.points = g.level - 1; }

  // ---------- the opening ----------
  /** A new climb, with the character just made. The partner is met on the way. */
  begin(who: Who, name: string, look: LeadLook): void {
    const g = this.state; g.lead = who; g.names[who] = tidyName(name, g.names[who]); g.look[who] = tidyLook(look, who);
    this.flags.add('opening'); this.refreshQuests();
  }
  /** Climbs from before the opening existed never set the flag, and have their partner already. */
  /** On a friend's floor: what is won is kept, but no floor is skipped. */
  visiting = false;
  get joined(): boolean { return this.flags.has('joined') || !this.flags.has('opening'); }
  get partnerName(): string { return this.state.names[this.state.lead === 'hero' ? 'vanguard' : 'hero']; }
  step(flag: 'ledger' | 'joined' | 'home'): void {
    if (this.flags.has(flag)) return; this.flags.add(flag);
    if (flag === 'joined') this.state.bond = Math.min(100, this.state.bond + 5);
    if (flag === 'home') this.gainXp(120);
    this.refreshQuests(); this.bus.emit('quest', { id: 'first', done: flag === 'home' });
  }
  /** What to do next, for the line on the screen. `at` is left out where the way must be found. */
  goal(): { title: string; text: string; at?: V2 } | null {
    const f = this.floor, F = FLOORS[f], g = this.state;
    if (this.flags.has('opening') && !this.flags.has('home') && f === 1) {
      const title = 'Two Lines in a Ledger';
      if (!this.flags.has('ledger')) return { title, text: `Sign ${NAMES.registrar}'s ledger`, at: LEDGER };
      return this.joined ? { title, text: `Walk to ${F.village.name} together`, at: F.village } : { title, text: `Find ${this.partnerName} on the road`, at: MEET };
    }
    const job = this.jobs.goal(); if (job) return job;
    if (this.flags.has('home') && !g.guild.name) return { title: 'A Guild of Your Own', text: `Meet the fighters at ${LODGES[f].name}`, at: LODGES[f] };
    if (g.cleared.includes(f)) return null;
    const title = `The Way to ${F.bossName}`;
    if (this.gateOpen(f)) return { title, text: 'Pass the great gate', at: { x: 0, z: LAYOUT.gateZ } };
    return this.flags.has(`cave-${f}`) ? { title, text: 'Take the sigil from the vault below', at: F.cave } : { title, text: `Find ${F.cave.name}`, at: F.cave };
  }

  // ---------- town ----------
  /** Closest townsperson in talking range, for the "E  Talk to ..." prompt. */
  nearestTalk(s: SimState, range = 3): Entity | null {
    let best: Entity | null = null, bd = range;
    for (const e of s.entities) {
      if (e.kind !== 'npc') continue;
      const d = Math.hypot(e.x - s.player.x, e.z - s.player.z);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }
  dialogue(npcName: string): Dialogue { return this.jobs.meet(npcName) ?? this.guild.speak(npcName) ?? talk(this, npcName); }
  reply(d: Dialogue): void { this.onDialogue?.(d); }

  count(id: ItemId): number { return this.state.items.find((i) => i.id === id)?.count ?? 0; }
  give(id: ItemId, n = 1): void {
    const it = this.state.items.find((i) => i.id === id);
    if (it) it.count += n; else this.state.items.push({ ...ITEMS[id], count: n });
  }
  take(id: ItemId, n: number): boolean {
    const it = this.state.items.find((i) => i.id === id);
    if (!it || it.count < n) return false;
    it.count -= n;
    if (it.count === 0) this.state.items.splice(this.state.items.indexOf(it), 1);
    return true;
  }
  addWeapon(id: string): boolean {
    if (this.state.weapons.some((w) => w.id === id)) return false;
    this.state.weapons.push({ ...WEAPONS[id], level: 0 });
    this.bus.emit('weapon', { id, level: 0, fresh: true });
    return true;
  }

  // ---------- the smith's bench ----------
  levelOf(id: string): number { return this.state.weapons.find((w) => w.id === id)?.level ?? 0; }
  /** The hearth burns from the moment the shards are handed over. */
  get forgeLit(): boolean { return this.stage === 'trial' || this.stage === 'done'; }
  canImprove(id: string): boolean {
    const w = this.state.weapons.find((x) => x.id === id), cost = w && forgeCost(id, w.level ?? 0);
    return this.forgeLit && !!cost && cost.every(([i, n]) => this.count(i) >= n);
  }
  improve(id: string): boolean {
    if (!this.canImprove(id)) return false;
    const w = this.state.weapons.find((x) => x.id === id)!, level = w.level ?? 0;
    for (const [i, n] of forgeCost(id, level)!) this.take(i, n);
    w.level = level + 1; this.refreshQuests();
    this.bus.emit('weapon', { id, level: w.level, fresh: false });
    return true;
  }
  addKarma(v: number): void {
    const g = this.state;
    g.karmaValue = Math.max(-100, Math.min(100, g.karmaValue + v));
    const k = karmaOf(g.karmaValue);
    if (k !== g.karma) { g.karma = k; this.bus.emit('karma', { karma: k }); }
    this.refreshQuests();
  }
  /** Gains shrink near 100, so a trait reflects a habit rather than one long fight. */
  trait(t: Trait, v: number): void {
    const T = this.state.traits;
    T[t] = Math.max(0, Math.min(100, T[t] + (v > 0 ? v * (1 - T[t] / 100) : v)));
  }

  // ---------- places ----------
  hasFound(id: string): boolean { return this.flags.has(`find-${id}`); }
  /** The guardian's gate: open once the sigil is found, and on floors already cleared. */
  gateOpen(f: FloorId): boolean { return this.hasFound(`f${f}-sigil`) || this.state.cleared.includes(f); }
  /** Marked places found, on one floor or on all of them. */
  placesFound(f?: FloorId): number {
    return FLOOR_ORDER.filter((x) => !f || x === f).reduce((n, x) => n + FLOORS[x].finds.filter((q) => MARKED.has(q.kind) && q.x < 150 && this.hasFound(q.id)).length, 0);
  }
  lightsFound(): number { return FLOOR_ORDER.reduce((n, x) => n + FLOORS[x].finds.filter((q) => q.kind === 'light' && this.hasFound(q.id)).length, 0); }
  find(f: Find): Dialogue {
    const first = !this.hasFound(f.id), { reward: r } = f;
    if (first) {
      this.flags.add(`find-${f.id}`);
      if (r.xp) this.gainXp(r.xp);
      if (r.karma) this.addKarma(r.karma);
      if (r.item && Object.hasOwn(ITEMS, r.item)) { const id = r.item as ItemId; this.give(id, r.count ?? 1); this.bus.emit('toast', { text: `Found: ${ITEMS[id].name}${(r.count ?? 1) > 1 ? ` x${r.count}` : ''}`, tone: 'gold' }); }
      if (r.weapon) this.addWeapon(r.weapon);
      if (f.kind === 'light') this.bus.emit('toast', { text: `A lost light (${this.lightsFound()} of 9)`, tone: 'gold' });
      this.bus.emit('found', { id: f.id, name: f.name });
      this.refreshQuests();
    }
    // The one who walks along says it, whoever that is.
    const her = this.state.lead === 'hero', name = this.partnerName;
    return { who: f.name, lines: f.lines.map((l) => l.replaceAll('{p}', name).replaceAll('{she}', her ? 'she' : 'he')) };
  }

  // ---------- the hidden quest ----------
  get trialPassed(): boolean {
    return this.state.cleared.includes(1) && (this.cleanWin || this.state.karmaValue >= WARM_KARMA);
  }
  discover(): void {
    if (this.stage !== 'unknown') return;
    this.stage = 'gathering'; this.refreshQuests();
    this.bus.emit('quest', { id: QUEST_ID, done: false });
    this.bus.emit('toast', { text: 'Hidden quest found: The Unsigned Blade', tone: 'gold' });
  }
  handShards(): boolean {
    if (this.stage !== 'gathering' || !this.take('ember', SHARDS_NEEDED)) return false;
    this.stage = 'trial'; this.refreshQuests();
    this.bus.emit('quest', { id: QUEST_ID, done: false });
    return true;
  }
  forge(): boolean {
    if (this.stage !== 'trial' || !this.trialPassed) return false;
    this.stage = 'done'; this.addWeapon('unsigned'); this.equip('unsigned');
    this.refreshQuests();
    this.bus.emit('quest', { id: QUEST_ID, done: true });
    return true;
  }

  refreshQuests(): void {
    const g = this.state, all = FLOOR_ORDER.every((f) => g.cleared.includes(f));
    const q: QuestView[] = [{
      id: 'ascent', title: 'The Long Way Up', done: all, hidden: false,
      steps: FLOOR_ORDER.map((f) => ({ text: `Floor ${f}: defeat ${FLOORS[f].bossName}`, done: g.cleared.includes(f) })),
    }];
    if (this.flags.has('opening')) { const done = this.flags.has('home'); q.push({ id: 'first', title: 'Two Lines in a Ledger', done, hidden: false, steps: [{ text: `Sign ${NAMES.registrar}'s ledger`, done: this.flags.has('ledger') }, { text: `Find ${this.partnerName} on the road past the arch`, done: this.joined }, { text: `Walk to ${FLOORS[1].village.name} together`, done }] }); }
    if (this.joined) for (const f of FLOOR_ORDER) if (g.unlocked.includes(f) && !g.cleared.includes(f)) q.push({
      id: `gate-${f}`, title: `The Way to ${FLOORS[f].bossName}`, done: false, hidden: false,
      steps: [
        { text: `Find ${FLOORS[f].cave.name}, beyond ${FLOORS[f].village.name}`, done: this.flags.has(`cave-${f}`) || this.gateOpen(f) },
        { text: 'Take the sigil from the vault below', done: this.gateOpen(f) },
        { text: `Pass the gate and defeat ${FLOORS[f].bossName}`, done: false },
      ],
    });
    for (const a of g.jobs.active) { const j = JOB[a.id], full = a.n >= j.need; q.push({ id: `job-${j.id}`, title: j.title, done: false, hidden: false, steps: [{ text: `${j.floor === this.floor ? '' : `Floor ${j.floor}: `}${j.what}${j.need > 1 ? ` (${a.n}/${j.need})` : ''}`, done: full }, { text: j.guild ? 'Report to the guildhouse' : 'Report to the Climbers\' Hall', done: false }] }); }
    if (this.flags.has('map-asked')) { const n = this.placesFound(), done = this.flags.has('map-done'); q.push({ id: 'map', title: 'The Unfinished Map', done, hidden: false, steps: [{ text: `Visit the places worth marking (${n}/${PLACES})`, done: n >= PLACES }, { text: 'Tell Odalys about them', done }] }); }
    if (this.flags.has('lights-asked')) { const n = this.lightsFound(), done = this.flags.has('lights-done'); q.push({ id: 'lights', title: 'Nine Small Lights', done, hidden: false, steps: [{ text: `Find Nim's lost lights, three on each floor (${n}/${LIGHTS})`, done: n >= LIGHTS }, { text: 'Bring them back to Nim', done }] }); }
    if (this.flags.has('lamp-asked')) { const seen = this.hasFound('f1-abbey'), done = this.flags.has('lamp-done'); q.push({ id: 'lamp', title: 'The Lamp in the Abbey', done, hidden: false, steps: [{ text: 'Find the ruined abbey beyond the crossroads', done: seen || done }, { text: 'Tell the Climber about his lamp', done }] }); }
    if (this.count('songleaf') || this.flags.has('song-done')) { const done = this.flags.has('song-done'), n = done ? VERSES : Math.min(VERSES, this.count('songleaf')); q.push({ id: 'song', title: 'Three Verses', done, hidden: false, steps: [{ text: `Find the pages of the song (${n}/${VERSES})`, done: n >= VERSES }, { text: 'Find someone who remembers the tune', done }] }); }
    if (this.stage !== 'unknown') {
      const past = this.stage === 'trial' || this.stage === 'done', done = this.stage === 'done', have = Math.min(SHARDS_NEEDED, this.count('ember'));
      q.push({
        id: QUEST_ID, title: 'The Unsigned Blade', done, hidden: false,
        steps: [
          { text: `Ask ${NAMES.smith} why his forge is cold`, done: true },
          { text: `Bring Ember Shards from the Shardlings (${past ? SHARDS_NEEDED : have}/${SHARDS_NEEDED})`, done: past },
          { text: 'Beat the Ignis Warlord without a potion, or be known for kindness', done: done || (past && this.trialPassed) },
          { text: `Return to ${NAMES.smith}`, done },
        ],
      });
    }
    g.quests = q;
  }

  // ---------- listening ----------
  private listen(): void {
    const { bus } = this;
    bus.on('skillStart', ({ skill }) => {
      const same = skill === this.lastSkill;
      this.repeat = same ? this.repeat + 1 : 0;
      if (!same && this.lastSkill) this.trait('tactician', 0.5);
      if (this.repeat >= 4) this.trait('tactician', -0.4);
      if (this.hpLow) this.trait('reckless', 0.8);
      this.lastSkill = skill; this.credited = false;
    });
    bus.on('hit', ({ skill }) => {
      // Only the player's hits carry a skill. One use earns once, however many blows land.
      if (!skill || (this.credited && skill === this.lastSkill)) return;
      this.credited = true;
      this.skillXp(skill, 12 / (this.inBoss ? 1 : 1 + 0.5 * this.repeat));
    });
    bus.on('parry', ({ by }) => {
      if (by !== 'player') return;
      this.skillXp('circle', 5); this.trait('vanguard', 1);
    });
    bus.on('dodge', ({ perfect }) => { if (perfect) this.trait('tactician', 1.5); });
    bus.on('playerHit', ({ hp }) => { this.hpLow = hp < this.modifiers().maxHp * 0.35; this.trait('reckless', 0.6); });
    bus.on('heal', () => { this.potionUsed = true; this.hpLow = false; this.trait('reckless', -1); });
    bus.on('switch', ({ success, window }) => {
      if (!success) return;
      this.coveredFight = true;
      this.state.bond = Math.min(100, this.state.bond + (window ? 2 : 0.5));
      this.trait('altruist', window ? 1 : 0.3); this.trait('vanguard', 0.5); this.trait('lonewolf', -1);
    });
    bus.on('burst', () => this.trait('vanguard', 1));
    bus.on('bossStart', () => { this.inBoss = true; this.potionUsed = false; this.coveredFight = false; });
    bus.on('respawn', () => { this.inBoss = false; this.hpLow = false; });
    bus.on('death', ({ kind, archetype, worth = 1 }) => {
      if (kind !== 'mob') return;
      const floor = FLOOR_ORDER.find((f) => FLOORS[f].mob === archetype || FLOORS[f].rare === archetype) ?? this.floor;
      this.floor = floor;
      this.gainXp(FLOOR_XP[floor].mob * worth); this.addKarma(1.5);
      if (!this.coveredFight) this.trait('lonewolf', 1.2);
      this.give(floor === 1 ? 'ember' : floor === 22 ? 'scale' : floor === 41 ? 'rime' : 'wick');
      if (floor === 1 && this.stage === 'unknown' && this.count('ember') === 1) {
        this.bus.emit('toast', { text: 'Ember Shard. It is still hot. Someone in town might miss this heat.', tone: 'info' });
      }
      this.refreshQuests();
    });
    bus.on('floorCleared', ({ floor }) => { if (this.visiting && !this.state.unlocked.includes(floor)) bus.emit('toast', { text: 'A fine fight. Your own climb goes on where you left it.', tone: 'gold' }); else this.clear(floor); });
    bus.on('unlockTwinFang', () => {
      this.state.twinFang = true;
      this.bus.emit('toast', { text: 'Hidden skill awakened: Twin-Fang Sync', tone: 'gold' });
    });
    bus.on('townHit', () => {
      this.addKarma(-18); this.trait('reckless', 4); this.trait('altruist', -5);
      this.bus.emit('toast', { text: 'The square goes quiet. Your standing falls.', tone: 'danger' });
    });
    bus.on('helped', () => { this.addKarma(12); this.trait('altruist', 5); });
  }

  private clear(floor: FloorId): void {
    const g = this.state, first = !g.cleared.includes(floor);
    this.inBoss = false; this.floor = floor;
    if (floor === 1 && !this.potionUsed) this.cleanWin = true;
    if (!this.coveredFight) this.trait('lonewolf', 10);
    this.trait('vanguard', 4); this.addKarma(first ? 15 : 4);
    this.gainXp(FLOOR_XP[floor].boss * (first ? 1 : 0.4));
    if (first) {
      g.cleared.push(floor); this.addWeapon(FLOOR_REWARD[floor]);
      const next = FLOOR_ORDER[FLOOR_ORDER.indexOf(floor) + 1];
      if (next && !g.unlocked.includes(next)) {
        g.unlocked.push(next);
        this.bus.emit('toast', { text: `The way opens: Floor ${next}, ${FLOORS[next].name}`, tone: 'gold' });
      }
    }
    this.refreshQuests();
  }
  gainXp(v: number): void {
    const g = this.state;
    if (g.level >= MAX_LEVEL) return;
    g.xp += Math.round(v);
    while (g.xp >= g.next && g.level < MAX_LEVEL) {
      g.xp -= g.next; g.level++; g.points++; g.next = levelCost(g.level);
      this.bus.emit('levelUp', { level: g.level });
    }
  }
  private skillXp(id: SkillId, v: number): void {
    const s = this.state.skills[id];
    if (s.level >= MAX_SKILL) return;
    s.xp += v;
    while (s.xp >= s.next && s.level < MAX_SKILL) {
      s.xp -= s.next; s.level++; s.next = skillCost(s.level);
      this.bus.emit('skillUp', { skill: id, level: s.level });
    }
  }

  // ---------- saving ----------
  serialize(): string {
    const g = this.state;
    return JSON.stringify({
      v: 1, level: g.level, xp: g.xp, skills: g.skills, traits: g.traits, karma: g.karmaValue, bond: g.bond, twinFang: g.twinFang,
      weapons: g.weapons.map((w) => w.id), forged: Object.fromEntries(g.weapons.filter((w) => w.level).map((w) => [w.id, w.level])), equipped: g.equipped, nodes: g.nodes, lead: g.lead, names: g.names, look: g.look, items: g.items.map((i) => [i.id, i.count]),
      cleared: g.cleared, unlocked: g.unlocked, jobs: g.jobs, guild: g.guild, stage: this.stage, cleanWin: this.cleanWin, flags: [...this.flags], meal: this.camp.save(),
    });
  }
  /** Every field is checked on its own, so a damaged save loses only its damaged parts. */
  private load(saved?: string): GrowthState {
    let raw: unknown = null;
    if (saved) try { raw = JSON.parse(saved); } catch { /* unreadable save: start fresh */ }
    const d = obj(raw), sk = obj(d.skills), tr = obj(d.traits), forged = obj(d.forged), names = obj(d.names), look = obj(d.look); // saves from before the smith have no `forged`
    const skills = {} as Record<SkillId, SkillProgress>, traits = {} as Record<Trait, number>;
    for (const id of SKILL_IDS) {
      const s = obj(sk[id]), level = Math.floor(num(s.level, 1, MAX_SKILL, 1));
      skills[id] = { level, next: skillCost(level), xp: num(s.xp, 0, skillCost(level) - 1, 0) };
    }
    for (const t of TRAITS) traits[t] = num(tr[t], 0, 100, 20);
    const weapons = ['wayfarer', ...list(d.weapons)]
      .filter((id, i, a): id is string => typeof id === 'string' && Object.hasOwn(WEAPONS, id) && a.indexOf(id) === i)
      .map((id) => ({ ...WEAPONS[id], level: Math.floor(num(Object.hasOwn(forged, id) ? forged[id] : 0, 0, MAX_FORGE, 0)) }));
    const items: GrowthState['items'] = [];
    for (const it of list(d.items)) {
      const [id, n] = list(it);
      if (typeof id !== 'string' || !Object.hasOwn(ITEMS, id) || items.some((x) => x.id === id)) continue;
      const count = Math.floor(num(n, 0, 999, 0));
      if (count > 0) items.push({ ...ITEMS[id as ItemId], count });
    }
    const cleared = FLOOR_ORDER.filter((f) => list(d.cleared).includes(f));
    const unlocked = FLOOR_ORDER.filter((f, i) => i === 0 || cleared.includes(FLOOR_ORDER[i - 1]) || /* floor 75 was open before the harbour lay in between */ (f === 75 && cleared.includes(22) && list(d.unlocked).includes(75)));
    const level = Math.floor(num(d.level, 1, MAX_LEVEL, 1)); const nodes: string[] = [];
    // Learned in order, so a node whose tier is closed or that costs too much is dropped.
    for (const n of list(d.nodes)) if (typeof n === 'string' && Object.hasOwn(NODES, n) && !nodes.includes(n) && opened(n, nodes) && spent([...nodes, n]) <= level - 1) nodes.push(n);
    const karmaValue = num(d.karma, -100, 100, 10);
    if (d.stage === 'gathering' || d.stage === 'trial' || d.stage === 'done') this.stage = d.stage;
    this.cleanWin = d.cleanWin === true;
    for (const f of list(d.flags)) if (typeof f === 'string' && f.length < 40) this.flags.add(f);
    return {
      level, next: levelCost(level), xp: num(d.xp, 0, levelCost(level) - 1, 0), skills, traits,
      karma: karmaOf(karmaValue), karmaValue, bond: num(d.bond, 0, 100, 10), twinFang: d.twinFang === true,
      weapons, equipped: weapons.some((w) => w.id === d.equipped) ? (d.equipped as string) : 'wayfarer',
      nodes, points: level - 1 - spent(nodes), lead: d.lead === 'vanguard' ? 'vanguard' : 'hero',
      names: { hero: tidyName(names.hero, NAMES.hero), vanguard: tidyName(names.vanguard, NAMES.partner) }, look: { hero: tidyLook(look.hero, 'hero'), vanguard: tidyLook(look.vanguard, 'vanguard') },
      items, quests: [], jobs: tidyJobs(d.jobs), guild: tidyGuild(d.guild), cleared, unlocked,
    };
  }
}
