import { DUNGEON, FLOOR_ORDER, FLOORS, HALL } from '../core/data';
import { LODGES } from '../core/lodge';
import type { FloorId, V2 } from '../core/types';
import type { Dialogue } from '../ui/types';
import { ITEMS, type ItemId } from './content';
import type { Growth } from './growth';

/**
 * Work from the board in the Climbers' Hall. hunt: clear monsters from a place. see: go there and look.
 * carry: bring something to a person. Everything happens in places the floors already have.
 */
export interface Job {
  id: string; floor: FloorId; title: string; from: string; text: string;
  kind: 'hunt' | 'see' | 'carry'; need: number;
  /** hunt and see: the place. carry: taken from the person. */
  at: V2; r: number; who?: string; what: string;
  /** Said by the person who gets it, or shown on arrival. */ then: string;
  xp: number; item: ItemId; count: number;
  /** From the lodge's board, meant for a party; boss: the floor's guardian counts; mark: where the map points when the place itself is below ground. */
  guild?: boolean; boss?: boolean; mark?: V2;
}
type Row = Omit<Job, 'at' | 'r' | 'need' | 'count'> & Partial<Pick<Job, 'at' | 'r' | 'need' | 'count'>>;
const ROWS: Row[] = [
  { id: 'road', floor: 1, title: 'Sweep the bridge road', from: 'The Gate Guard', kind: 'hunt', need: 4, at: { x: 0, z: -40 }, r: 16, what: 'Drive off Shardlings on the road', text: 'They are back between the arch and the gate. The carts will not move until somebody moves them.', then: 'The road is clear.', xp: 90, item: 'ember' },
  { id: 'bread', floor: 1, title: 'A loaf overdue', from: 'Marta, the inn', kind: 'carry', who: 'Berrin', what: 'Take the empty baskets to Berrin', text: 'Berrin of Hollowbrook sends bread and I send back the baskets. I have nine of his baskets.', then: 'My baskets! All nine! Tell Marta the crust has been spoken to.', xp: 80, item: 'ember' },
  { id: 'hollow', floor: 1, title: 'Shardlings on the Downs', from: 'Corin, shepherd', kind: 'hunt', need: 3, at: { x: -62, z: -66 }, r: 13, what: 'Drive off Shardlings on the Downs', text: 'Three of them sit where my sheep used to. The sheep are being very polite about it.', then: 'The Downs are quiet. A sheep looks at you, and approves.', xp: 110, item: 'ember' },
  { id: 'lean', floor: 1, title: 'What the lookout sees', from: 'Aldous', kind: 'see', at: { x: -175, z: -150 }, r: 13, what: 'Look out from Heron\'s Lean', text: 'My knees have retired. Go to Heron\'s Lean and tell me whether the far falls still run.', then: 'The falls still run, white all the way down. Aldous will be pleased.', xp: 130, item: 'ember' },
  { id: 'peg', floor: 1, title: 'New twine for Nettle', from: 'Vesna, letters', kind: 'carry', who: 'Nettle', what: 'Bring the twine to Nettle', text: 'One parcel, light, smells of wax. It is for the basket-maker at the Woven Cross.', then: 'Waxed twine. Now it will be a proper basket, and not a suggestion of one.', xp: 120, item: 'ember' },
  { id: 'field', floor: 1, title: 'Trouble in the far field', from: 'Orrin, Larkmere', kind: 'hunt', need: 3, at: { x: -228, z: -55 }, r: 13, what: 'Drive off Shardlings in the far field', text: 'They have found the last field and they do not walk between the rows.', then: 'The far field is safe. The wheat will remember.', xp: 150, item: 'ember', count: 3 },
  { id: 'amber', floor: 1, title: 'The golden slope', from: 'Nettle', kind: 'hunt', need: 3, at: { x: -137, z: -104 }, r: 12, what: 'Drive off Shardlings in Amberfell', text: 'I cut my reeds up there. I would like to go on having hands to cut them with.', then: 'Only wind in the long grass now.', xp: 150, item: 'ember', count: 3 },
  { id: 'wood', floor: 1, title: 'Count the old wood', from: 'Odalys', kind: 'see', at: { x: -73.4, z: -136 }, r: 8, what: 'Walk into the old wood', text: 'My map stops at the first trees. Walk in until it is green in every direction and remember it for me.', then: 'Green in every direction. You will not forget it.', xp: 110, item: 'ember' },
  { id: 'crawl', floor: 22, title: 'Claws under the boards', from: 'Oskar, Pinewatch', kind: 'hunt', need: 2, at: { x: -49, z: -71 }, r: 12, what: 'Drive off Bogcrawlers in the Hushwood', text: 'Two Bogcrawlers in the Hushwood. They eat rope. I sell rope. You see the difficulty.', then: 'The Hushwood lives up to its name again.', xp: 220, item: 'scale' },
  { id: 'nets', floor: 22, title: 'A needle for Fenn', from: 'Hanne', kind: 'carry', who: 'Fenn', what: 'Bring the net needle to Fenn', text: 'He has been mending nets with a fork. A fork! Take him this.', then: 'A real needle. I had grown rather good with the fork.', xp: 200, item: 'scale' },
  { id: 'wolves', floor: 41, title: 'Wolves on the ice road', from: 'Harbourmaster Sten', kind: 'hunt', need: 2, at: { x: -57.5, z: -55 }, r: 12, what: 'Drive off Rime Wolves by the shore', text: 'Two of them sit by the shore road and look at the sledges. They do not do anything. I would like them to stop not doing it.', then: 'The sledges are through. Nobody was looked at.', xp: 290, item: 'rime' },
  { id: 'lampoil', floor: 41, title: 'Oil for the bell light', from: 'Ruso, lamps', kind: 'carry', who: 'Signe', what: 'Carry the lamp oil to Signe', text: 'She keeps the light the late boats steer by. There have been no boats for sixty years. She says that only makes them later.', then: 'Good, it was down to a thumb. If they come tonight, they will see us.', xp: 260, item: 'rime' },
  { id: 'wisp', floor: 75, title: 'Wisps in the cloister', from: 'Ansel, lamps', kind: 'hunt', need: 2, at: { x: -53, z: -65 }, r: 12, what: 'Drive off Gravewisps in the cloister', text: 'I light a lamp, they lean over it, it goes out. I have counted. It is always the same two.', then: 'The lamps stay lit behind you.', xp: 360, item: 'wick' },
  { id: 'soup', floor: 75, title: 'Supper for Candlewick', from: 'Bea', kind: 'carry', who: 'Tolly', what: 'Carry the soup to Tolly', text: 'It is a long street and he forgets to eat. Do not run. You will see why.', then: 'Is that the soup? It is the same soup! Oh, that is good.', xp: 320, item: 'wick' },
];
/** Work for a whole party, the same three kinds on every floor: the rare beast, the old one in the deep, the guardian. */
const PAY: Record<FloorId, [number, ItemId]> = { 1: [260, 'ember'], 22: [620, 'scale'], 41: [840, 'rime'], 75: [1100, 'wick'] };
for (const f of FLOOR_ORDER) {
  const F = FLOORS[f], [xp, item] = PAY[f], from = LODGES[f].name;
  ROWS.push(
    { id: `g${f}-rare`, floor: f, guild: true, title: `Hunt: ${F.rareName}`, from, kind: 'hunt', need: 1, at: F.rareAt, r: 9, what: `Bring down ${F.rareName}`, text: `It has sent four hunters home limping. Go as a party: one to hold its eye, and the rest anywhere but in front of it.`, then: `${F.rareName} is down.`, xp, item, count: 4 },
    { id: `g${f}-deep`, floor: f, guild: true, title: `Raid: ${F.cave.name}`, from, kind: 'hunt', need: 3, at: DUNGEON.elder, r: 9, mark: F.cave, what: `Clear the vault of ${F.cave.name}`, text: `The ${F.elderName} has company down there. Take light, take a healer, and count heads on the way out.`, then: 'The vault is silent.', xp: Math.round(xp * 1.3), item, count: 5 },
    { id: `g${f}-boss`, floor: f, guild: true, boss: true, title: `Guardian: ${F.bossName}`, from, kind: 'hunt', need: 1, at: { x: 0, z: 0 }, r: 20, what: `Defeat ${F.bossName}`, text: `It is back at its post, as they always are. The guild pays for every time it is put down again.`, then: `${F.bossName} has fallen to the guild.`, xp: Math.round(xp * 1.8), item, count: 6 },
  );
}
const spot = (f: FloorId, name: string): V2 => { const n = FLOORS[f].npcs.find((q) => q.name === name); if (!n) throw new Error(`Nobody called ${name} on floor ${f}`); return { x: n.x, z: n.z }; };
export const JOBS: Job[] = ROWS.map((q) => ({ r: 3, need: 1, count: 2, ...q, at: q.at ?? spot(q.floor, q.who!) }));
export const JOB: Record<string, Job> = Object.fromEntries(JOBS.map((j) => [j.id, j]));
export const HANDS = 3, SHOWN = 6;
/** Standing in the hall: how the name in the ledger is written, by jobs finished. */
export const RANKS: [number, string][] = [[0, 'Fresh Ink'], [3, 'Dry Ink'], [8, 'Bold Ink'], [15, 'Gold Ink']];

export interface JobState { active: { id: string; n: number }[]; done: Record<string, number>; track: string | null }
/** Every part is checked on its own, like the rest of a save. */
export function tidyJobs(v: unknown): JobState {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>, active: JobState['active'] = [], done: JobState['done'] = {};
  for (const a of Array.isArray(o.active) ? o.active : []) { const q = a as { id?: unknown; n?: unknown } | null; if (q && typeof q.id === 'string' && Object.hasOwn(JOB, q.id) && active.length < HANDS && !active.some((x) => x.id === q.id)) active.push({ id: q.id, n: typeof q.n === 'number' && q.n > 0 ? Math.min(JOB[q.id].need, Math.floor(q.n)) : 0 }); }
  if (o.done && typeof o.done === 'object') for (const [id, n] of Object.entries(o.done)) if (Object.hasOwn(JOB, id) && typeof n === 'number' && n > 0) done[id] = Math.min(999, Math.floor(n));
  return { active, done, track: active.some((a) => a.id === o.track) ? (o.track as string) : active[0]?.id ?? null };
}

export class Jobs {
  constructor(private g: Growth) {
    g.bus.on('death', (e) => { for (const { job, at } of this.open('hunt')) if (e.kind === (job.boss ? 'boss' : 'mob') && Math.hypot(e.x - job.at.x, e.z - job.at.z) < job.r + 4) this.bump(job, at.n + 1); });
  }
  private get s(): JobState { return this.g.state.jobs; }
  private open(kind: Job['kind']) { return this.s.active.map((at) => ({ at, job: JOB[at.id] })).filter(({ at, job }) => job.kind === kind && job.floor === this.g.floor && at.n < job.need); }
  private bump(j: Job, n: number): void {
    const a = this.s.active.find((x) => x.id === j.id)!; a.n = Math.min(j.need, n); this.g.refreshQuests();
    if (a.n < j.need) { this.g.bus.emit('toast', { text: `${j.title}: ${a.n} of ${j.need}`, tone: 'info' }); return; }
    if (j.kind !== 'carry') this.g.bus.emit('toast', { text: j.then, tone: 'gold' }); this.g.bus.emit('toast', { text: `${j.title}: report to ${j.guild ? 'the guildhouse' : 'the Climbers\' Hall'}`, tone: 'gold' });
    this.g.bus.emit('quest', { id: `job-${j.id}`, done: false });
  }
  get total(): number { return Object.values(this.s.done).reduce((a, b) => a + b, 0); }
  get rank(): string { return RANKS.filter(([n]) => this.total >= n).at(-1)![1]; }
  get nextRank(): { name: string; left: number } | null { const r = RANKS.find(([n]) => this.total < n); return r ? { name: r[1], left: r[0] - this.total } : null; }
  progress(id: string): number | null { return this.s.active.find((a) => a.id === id)?.n ?? null; }
  ready(id: string): boolean { return this.progress(id) === JOB[id].need; }
  get finished(): Job[] { return this.s.active.filter((a) => this.ready(a.id)).map((a) => JOB[a.id]); }
  /** What hangs on the board: work taken first, then what has been done least. */
  board(guild = false): Job[] {
    const mine = this.s.active.map((a) => JOB[a.id]), rest = JOBS.filter((j) => this.g.state.unlocked.includes(j.floor) && !mine.includes(j) && !!j.guild === guild && !(guild && j.boss && !this.g.state.cleared.includes(j.floor) && !this.g.gateOpen(j.floor)));
    // At the lodge, this floor's work comes first.
    if (guild) return [...mine, ...rest.sort((a, b) => +(b.floor === this.g.floor) - +(a.floor === this.g.floor))].slice(0, SHOWN);
    return [...mine, ...rest.sort((a, b) => (this.s.done[a.id] ?? 0) - (this.s.done[b.id] ?? 0) || JOBS.indexOf(a) - JOBS.indexOf(b))].slice(0, SHOWN);
  }
  /** Set by the game: monsters return to a place when somebody is sent to clear it. */
  onHunt: ((j: Job) => void) | null = null;
  take(id: string): boolean {
    const j = JOB[id]; if (!j || !this.g.state.unlocked.includes(j.floor) || this.progress(id) !== null || this.s.active.length >= HANDS) return false;
    this.s.active.push({ id, n: 0 }); this.s.track = id; if (j.kind === 'hunt') this.onHunt?.(j); this.g.refreshQuests(); this.g.bus.emit('quest', { id: `job-${id}`, done: false }); return true;
  }
  drop(id: string): void { this.s.active = this.s.active.filter((a) => a.id !== id); if (this.s.track === id) this.s.track = this.s.active[0]?.id ?? null; this.g.refreshQuests(); }
  /** Marks this one on the map. */
  follow(id: string): void { if (this.progress(id) !== null) this.s.track = id; }
  claim(id: string): boolean {
    if (!this.ready(id)) return false; const j = JOB[id], g = this.g, before = this.rank;
    this.drop(id); this.s.done[id] = (this.s.done[id] ?? 0) + 1; g.give(j.item, j.count); g.addKarma(4); g.gainXp(j.xp);
    g.bus.emit('toast', { text: `${j.title}: ${j.xp} experience, ${ITEMS[j.item].name} x${j.count}`, tone: 'gold' });
    if (this.rank !== before) { g.give(j.item, 3); g.bus.emit('toast', { text: `Your name is now written in ${this.rank}`, tone: 'gold' }); }
    g.refreshQuests(); return true;
  }
  /** Where the player is, a few times a second. */
  tick(x: number, z: number): void { for (const { job } of this.open('see')) if (Math.hypot(x - job.at.x, z - job.at.z) < job.r) this.bump(job, 1); }
  /** Talking to the person something is for. */
  meet(name: string): Dialogue | null {
    const q = this.open('carry').find(({ job }) => job.who === name); if (!q) return null; this.bump(q.job, 1); return { who: name, lines: [q.job.then] };
  }
  goal(): { title: string; text: string; at?: V2 } | null {
    const id = this.s.track, j = id ? JOB[id] : null; if (!j) return null; const n = this.progress(j.id)!;
    if (n >= j.need && j.guild) return { title: j.title, text: 'Report to the guildhouse', at: LODGES[this.g.floor] };
    if (n >= j.need) return this.g.floor === 1 ? { title: j.title, text: 'Report to the Climbers\' Hall', at: HALL.door } : { title: j.title, text: 'Report to the Climbers\' Hall on floor 1' };
    if (this.g.floor !== j.floor) return { title: j.title, text: `Go to floor ${j.floor}` };
    return { title: j.title, text: j.need > 1 ? `${j.what} (${n}/${j.need})` : j.what, at: j.mark ?? j.at };
  }
}
