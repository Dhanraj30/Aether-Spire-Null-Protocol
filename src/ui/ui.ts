import { SKIES } from '../core/sky';
import './ui.css';
import type { Bus } from '../core/bus';
import type { CommandId, FloorId, GameEvents, GrowthState, SimState, SkillId, Trait } from '../core/types';
import { CAMPS, DUNGEON, HALL, inHall, inShrine, placeAt, SHRINE, FLOORS, FLOOR_ORDER, LAYOUT, NAMES, SKILLS } from '../core/data';
import type { Dialogue, Quality, Ui, UiCallbacks } from './types';
import { LEVEL_TEXT } from './title';
import { ICON } from './icons';
import { createForge, plus, swordIcon } from './forge';
import { createBoard, type Board } from './board';
import { LODGES } from '../core/lodge';
import type { Jobs } from '../growth/jobs';
import { powerOf } from '../growth/content';
import { NODES, opened, PATH_OF, PATHS, type PathId } from '../growth/paths';
import { COMBOS } from '../combat/tuning';

const TABS = [['Inventory', ICON.bag], ['Skills', ICON.skill], ['Floor map', ICON.map], ['Party', ICON.party], ['Settings', ICON.gear]] as const;
const DRAWN: SkillId[] = ['heavy', 'slash', 'zed', 'circle', 'cross'];
const KARMA = { green: '#5fe08a', amber: '#ffb648', crimson: '#ff4a5c' } as const;
const TRAITS: [Trait, string][] = [['vanguard', 'Vanguard'], ['tactician', 'Tactician'], ['altruist', 'Altruist'], ['lonewolf', 'Lone wolf'], ['reckless', 'Reckless']];
const HABIT: Record<string, string> = { dodgeLeft: 'Left step', dodgeRight: 'Right step' };
const CONTROLS = [['W A S D', 'Move'], ['Shift', 'Sprint'], ['Z', 'Walk or jog'], ['Drag', 'Draw a cut'], ['Space', 'Jump; dodge in a fight'], ['V B', 'Jump, dodge step'], ['Hold, U', SKILLS.heavy.name], ['X', 'Change who leads'], ['J K I O', 'Quick skill keys'], ['1 or R', NAMES.switch], ['2 or H', NAMES.heal], ['3 or F', NAMES.burst], ['T', 'Gate crystal'], ['L', 'Lock on'], ['Q C', 'Turn the camera'], ['G', 'Change the view'], ['Shift G', 'Tune the diorama'], ['Scroll', 'Look up and down; zoom in the diorama'], ['E', 'Interact'], ['Tab', 'Ribbon']];
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const STORE = 'aether-ui';

export function createUi(host: HTMLElement, bus: Bus, cb: UiCallbacks, goal: () => { title: string; text: string; at?: { x: number; z: number } } | null = () => null, jobs?: Jobs): Ui {
  const root = document.createElement('div'); root.className = 'as-ui'; root.dataset.ui = '1';
  const btn = (id: CommandId, key: string, big = '') => `<button tabindex="-1" class="as-btn hit ${big}" data-cmd="${id}" aria-label="${NAMES[id]}"><div class="as-disc">${ICON[id]}</div><i class="as-key" style="font-style:normal">${key}</i>${id === 'heal' ? '<b class="as-cnt sh" data-e="pot"></b>' : ''}<span class="sh">${NAMES[id]}</span></button>`;
  root.innerHTML = `<div class="as-low"></div><div class="as-frame"><i></i><i></i></div>
<div class="as-vit"><div class="as-emb">${ICON.emblem}</div><div class="as-karmaw" data-e="kw"><div class="as-karma" data-e="karma"></div></div><div class="as-name sh"><b data-e="lv"></b><span data-e="hn">${NAMES.hero}</span></div><span class="as-hpn sh" data-e="hpn"></span>
<div class="as-bar as-hp"><div class="as-ghost" data-e="hpg"></div><div class="as-fill" data-e="hp"></div></div><div class="as-bar as-bm" data-e="bmw"><div class="as-fill" data-e="bm"></div></div><div class="as-bar as-st" data-e="stw"><div class="as-fill" data-e="sta"></div></div><div class="as-zone sh" data-e="zone"></div></div>
<div class="as-pt" data-e="pt">${ICON.partner}<span class="sh" data-e="pn">${NAMES.partner}</span><div class="as-bar"><div class="as-ghost" data-e="ppg"></div><div class="as-fill" data-e="pp"></div></div></div><div class="as-al sh" data-e="al"></div>
<div class="as-goal sh" data-e="goal" hidden><b data-e="gt"></b><span data-e="gx"></span><em data-e="gd"></em></div>
<div class="as-strk sh" data-e="strk">Parry streak <b data-e="stn"></b><span style="display:flex;gap:2px" data-e="stp"></span></div>
<div class="as-boss" data-e="boss"><div class="as-bn sh" data-e="bn"></div><div class="as-bw l">${ICON.chev}</div><div class="as-bw r">${ICON.chev}</div><div class="as-bb"><div class="as-ghost" data-e="bg"></div><div class="as-fill" data-e="bh"></div></div><div class="as-pips" data-e="pips"><i></i><i></i></div><div class="as-read sh" data-e="read" hidden></div></div>
<div class="as-map"><canvas width="256" height="256" data-e="map"></canvas></div><div class="as-voice" data-e="voice" hidden>${ICON.mic}<span data-e="vt"></span></div>
<div class="as-combo sh" data-e="combo"><span>Combo</span><b data-e="cn"></b><u data-e="ct"></u></div>
<div class="as-act">${btn('switch', '1')}${btn('heal', '2')}${btn('burst', '3', 'big')}</div><button tabindex="-1" class="as-btn as-warp hit" data-e="warp" aria-label="Gate crystal"><div class="as-disc">${ICON.warp}</div><i class="as-key" style="font-style:normal">T</i><b class="as-cnt sh" data-e="wn"></b><span class="sh">Gate</span></button><div class="as-leg sh" data-e="leg"></div>
<div class="as-spl sh" data-e="spl"></div><div class="as-ban sh" data-e="ban"></div><div class="as-tst" data-e="tst"></div><div class="as-rew" data-e="rew"></div><div class="as-call sh" data-e="call" aria-live="polite"></div><div class="as-prm sh" data-e="prm" hidden></div>
<div data-e="over"></div><div class="as-dlg hit" data-e="dlg" hidden></div><div class="as-menu" data-e="menu"><div class="as-rib" data-e="rib"></div><div class="as-pg" data-e="pg"></div></div>`;
  host.append(root);
  const E = {} as Record<string, HTMLElement>; root.querySelectorAll<HTMLElement>('[data-e]').forEach((e) => (E[e.dataset.e!] = e));
  const cmds = Object.fromEntries([...root.querySelectorAll<HTMLElement>('[data-cmd]')].map((b) => [b.dataset.cmd!, b])) as Record<CommandId, HTMLElement>;
  // Every write goes through this cache, so an unchanged value never touches the DOM.
  const memo = new Map<string, unknown>(); const chg = (k: string, v: unknown) => { if (memo.get(k) === v) return false; memo.set(k, v); return true; };
  const text = (k: string, v: string) => { if (chg('t' + k, v)) E[k].textContent = v; };
  const bar = (k: string, v: number) => { const q = Math.round(Math.max(0, Math.min(1, v)) * 400) / 400; if (chg('b' + k, q)) E[k].style.transform = `scaleX(${q})`; };
  const cls = (el: HTMLElement, k: string, c: string, on: boolean) => { if (chg('c' + k + c, on)) el.classList.toggle(c, on); };
  const replay = (el: HTMLElement, c: string) => { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); };
  const later = (key: string, ms: number, f: () => void) => { clearTimeout(timers.get(key)); timers.set(key, window.setTimeout(f, ms)); }; const timers = new Map<string, number>();
  let S: SimState | null = null, Gr: GrowthState | null = null;
  const pref = { volume: 0.8, quality: 'high' as Quality, voice: false, motion: true, scenes: true, sharp: false, cool: false, music: false }; try { const p = JSON.parse(localStorage.getItem(STORE) ?? '{}'); if (typeof p.volume === 'number') pref.volume = Math.min(1, Math.max(0, p.volume)); if (p.quality === 'low' || p.quality === 'ultra') pref.quality = p.quality; if (p.motion === false) pref.motion = false; if (p.scenes === false) pref.scenes = false; if (p.sharp === true) pref.sharp = true; if (p.cool === true) pref.cool = true; if (p.music === true) pref.music = true; } catch { /* unreadable settings fall back to defaults */ }
  const savePref = () => { try { localStorage.setItem(STORE, JSON.stringify({ volume: pref.volume, quality: pref.quality, motion: pref.motion, scenes: pref.scenes, sharp: pref.sharp, cool: pref.cool, music: pref.music })); } catch { /* storage may be blocked */ } };

  // ---------- pointer isolation ----------
  for (const n of ['pointerdown', 'pointerup', 'pointermove', 'click', 'wheel', 'mousedown', 'touchstart'] as const) root.addEventListener(n, (e) => { e.stopPropagation(); if (n === 'mousedown') e.preventDefault(); }, { passive: n === 'wheel' || n === 'touchstart' });
  for (const id of Object.keys(cmds) as CommandId[]) { cmds[id].addEventListener('pointerdown', () => { bus.emit('uiClick', {}); cb.intent({ type: 'command', command: id, source: 'button' }); }); cmds[id].addEventListener('pointerenter', () => bus.emit('uiHover', {})); }

  E.warp.addEventListener('pointerdown', () => { bus.emit('uiClick', {}); cb.intent({ type: 'warp' }); });

  // ---------- gesture legend ----------
  const uses: Record<string, number> = { heavy: 0, slash: 0, zed: 0, circle: 0, cross: 0 };
  const legend = () => { E.leg.innerHTML = DRAWN.filter((k) => k !== 'cross' || Gr?.twinFang).map((k) => `<div data-k="${k}" ><i></i>${ICON[k as 'slash']}<span>${SKILLS[k].name} <small>${SKILLS[k].gesture}</small></span></div>`).join(''); };

  // ---------- minimap ----------
  const mc = (E.map as HTMLCanvasElement).getContext('2d')!; let mapT = 0, mark3: { x: number; z: number } | null = null;
  const drawMap = (s: SimState) => {
    const c = mc, R = 118, k = 5, px = s.player.x, pz = s.player.z; const X = (x: number) => 128 + (x - px) * k, Y = (z: number) => 128 - (z - pz) * k;
    c.clearRect(0, 0, 256, 256); c.save(); c.beginPath(); c.arc(128, 128, R, 0, 7); c.fillStyle = 'rgba(6,30,43,.8)'; c.fill(); c.clip();
    c.lineWidth = 3; c.strokeStyle = 'rgba(127,234,244,.8)'; c.fillStyle = 'rgba(127,234,244,.15)';
    // Open country first, as one shape: outlines, then fills over the inner lines.
    const F = FLOORS[s.floor], deep = px > DUNGEON.x, hall = inHall(px, pz), land = hall ? [] : deep ? inShrine(px, pz) ? [SHRINE] : [DUNGEON.hall, DUNGEON.gallery, DUNGEON.vault] : [...F.wilds, ...(SKIES[F.id]?.isles ?? [])]; c.save(); c.strokeStyle = 'rgba(159,241,200,.75)'; for (const a of land) { c.beginPath(); c.arc(X(a.x), Y(a.z), a.r * k, 0, 7); c.stroke(); } c.fillStyle = deep ? '#1d3448' : '#17443f'; for (const a of land) { c.beginPath(); c.arc(X(a.x), Y(a.z), a.r * k - 1.5, 0, 7); c.fill(); }
    if (hall) { c.fillStyle = '#4a3524'; c.fillRect(X(HALL.x0), Y(HALL.z1), (HALL.x1 - HALL.x0) * k, (HALL.z1 - HALL.z0) * k); c.strokeRect(X(HALL.x0), Y(HALL.z1), (HALL.x1 - HALL.x0) * k, (HALL.z1 - HALL.z0) * k); c.fillStyle = '#ffce7a'; c.fillRect(X(195.4), Y(49.6), 9.2 * k, 5); } else if (deep) for (const w of [DUNGEON.ways[0], DUNGEON.ways[2]]) c.fillRect(X(w.x0), Y(w.z1), (w.x1 - w.x0) * k, (w.z1 - w.z0) * k); else { c.fillStyle = 'rgba(255,206,122,.22)'; c.beginPath(); c.arc(X(F.village.x), Y(F.village.z), F.village.r * k * 0.8, 0, 7); c.fill(); }
    c.restore();
    for (const f of F.finds) { if (f.kind === 'light' || f.id.endsWith('secret')) continue; const x = X(f.x), y = Y(f.z); if (Math.hypot(x - 128, y - 128) > R - 10) continue; c.fillStyle = '#ffce7a'; c.beginPath(); c.moveTo(x, y - 7); c.lineTo(x + 5, y); c.lineTo(x, y + 7); c.lineTo(x - 5, y); c.fill(); }
    // Rising wind: an arrow upwards.
    if (!deep && !hall) for (const w of SKIES[F.id]?.winds ?? []) { const x = X(w.x), y = Y(w.z); if (Math.hypot(x - 128, y - 128) > R - 10) continue; c.strokeStyle = '#eafcff'; c.lineWidth = 3; for (const o of [0, 6]) { c.beginPath(); c.moveTo(x - 7, y + 3 + o); c.lineTo(x, y - 4 + o); c.lineTo(x + 7, y + 3 + o); c.stroke(); } }
    // The Climbers' Hall: a small house, shown only while it is on the map.
    if (!deep && !hall && s.floor === 1) { const x = X(HALL.door.x), y = Y(HALL.door.z); if (Math.hypot(x - 128, y - 128) < R - 10) { c.fillStyle = '#ffce7a'; c.strokeStyle = '#3a2408'; c.lineWidth = 2; c.beginPath(); c.moveTo(x - 9, y + 8); c.lineTo(x - 9, y - 1); c.lineTo(x, y - 10); c.lineTo(x + 9, y - 1); c.lineTo(x + 9, y + 8); c.closePath(); c.fill(); c.stroke(); } }
    // The ring of stones where a camp can be made: a small flame.
    if (!deep && !hall) { const q = CAMPS[F.id], x = X(q.x), y = Y(q.z); if (Math.hypot(x - 128, y - 128) < R - 10) { c.fillStyle = '#ff9a4a'; c.strokeStyle = '#071c28'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y - 10); c.quadraticCurveTo(x + 9, y + 1, x, y + 7); c.quadraticCurveTo(x - 9, y + 1, x, y - 10); c.closePath(); c.fill(); c.stroke(); } }
    if (!deep && !hall) { const dx = (F.cave.x - px) * k, dy = -(F.cave.z - pz) * k, d = Math.hypot(dx, dy), m = d > R - 14 ? (R - 14) / d : 1; c.fillStyle = '#d9b8ff'; c.strokeStyle = '#071c28'; c.lineWidth = 2; c.beginPath(); c.arc(128 + dx * m, 133 + dy * m, 9, Math.PI, 0); c.closePath(); c.fill(); c.stroke(); }
    c.lineWidth = 3; c.strokeStyle = 'rgba(127,234,244,.8)'; c.fillStyle = 'rgba(127,234,244,.15)';
    for (const a of [LAYOUT.town, LAYOUT.arena]) { c.beginPath(); c.arc(X(a.x), Y(a.z), a.r * k, 0, 7); c.fill(); c.stroke(); }
    const f = LAYOUT.field; c.beginPath(); c.rect(X(f.x - f.halfW), Y(f.z1), f.halfW * 2 * k, (f.z1 - f.z0) * k); c.fill(); c.stroke();
    c.strokeStyle = s.sealed ? '#ff4a5c' : '#ffce7a'; c.lineWidth = 5; c.beginPath(); c.moveTo(X(-5), Y(LAYOUT.gateZ)); c.lineTo(X(5), Y(LAYOUT.gateZ)); c.stroke();
    for (const e of s.entities) { if (!e.alive || e.kind === 'player') continue; const dx = (e.x - px) * k, dy = -(e.z - pz) * k, d = Math.hypot(dx, dy), m = d > R - 12 ? (R - 12) / d : 1; if (m < 1 && e.kind !== 'boss' && e.kind !== 'partner') continue; const x = 128 + dx * m, y = 128 + dy * m, r = e.kind === 'boss' ? 15 : 10;
      c.fillStyle = e.kind === 'boss' ? '#ff4a5c' : e.kind === 'mob' ? '#ff8a72' : e.kind === 'partner' ? '#ffce7a' : e.kind === 'ally' ? '#7fc8ff' : '#a9efc4'; c.strokeStyle = '#071c28'; c.lineWidth = 2; c.beginPath(); if (e.kind === 'boss' || e.kind === 'mob') { c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath(); } else c.arc(x, y, r, 0, 7); c.fill(); c.stroke(); }
    const lo = LODGES[s.floor], lx = X(lo.x), lz = Y(lo.z); if (!deep && Math.hypot(lx - 128, lz - 128) < R + 20) { c.fillStyle = '#ffce7a'; c.strokeStyle = '#3a2408'; c.lineWidth = 3; c.beginPath(); c.moveTo(lx, lz - 13); c.lineTo(lx + 13, lz - 1); c.lineTo(lx + 9, lz - 1); c.lineTo(lx + 9, lz + 10); c.lineTo(lx - 9, lz + 10); c.lineTo(lx - 9, lz - 1); c.lineTo(lx - 13, lz - 1); c.closePath(); c.stroke(); c.fill(); }
    if (mark3) { const dx = (mark3.x - px) * k, dy = -(mark3.z - pz) * k, d = Math.hypot(dx, dy), m = d > R - 12 ? (R - 12) / d : 1, x = 128 + dx * m, y = 128 + dy * m; c.fillStyle = '#ffce7a'; c.strokeStyle = '#3a2408'; c.lineWidth = 3; c.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 5 : 14; c.lineTo(x + Math.sin(a) * r, y - Math.cos(a) * r); } c.closePath(); c.stroke(); c.fill(); }
    c.translate(128, 128); c.rotate(s.player.yaw); c.fillStyle = '#fff'; c.strokeStyle = '#0a3a4c'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -18); c.lineTo(12, 13); c.lineTo(0, 6); c.lineTo(-12, 13); c.closePath(); c.fill(); c.stroke(); c.restore();
    c.strokeStyle = '#9ff1f8'; c.lineWidth = 3; c.beginPath(); c.arc(128, 128, R, 0, 7); c.stroke(); c.strokeStyle = 'rgba(255,206,122,.9)'; c.lineWidth = 2; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(128, 128, R + 6, i * 1.5708 + 0.25, i * 1.5708 + 1.32); c.stroke(); } c.fillStyle = '#ffce7a'; c.beginPath(); c.moveTo(128, 1); c.lineTo(136, 13); c.lineTo(120, 13); c.fill();
  };

  // ---------- messages ----------
  let bannerTill = 0; const banner = (big: string, small: string, win = false) => { bannerTill = performance.now() + 3000; E.ban.innerHTML = `<b>${esc(big)}</b><span>${esc(small)}</span>`; E.ban.classList.toggle('win', win); replay(E.ban, 'on'); };
  const splash = (big: string, small: string, gold = false) => { E.spl.innerHTML = `<b>${esc(big)}</b>${small ? `<span>${esc(small)}</span>` : ''}`; E.spl.classList.toggle('gold', gold); replay(E.spl, 'on'); };
  const toast = (t: string, tone: string) => { const d = document.createElement('div'); d.className = 'sh ' + tone; d.textContent = t; E.tst.append(d); while (E.tst.children.length > 4) E.tst.firstChild!.remove(); setTimeout(() => d.remove(), 3600); };
  const on = <K extends keyof GameEvents>(k: K, f: (e: GameEvents[K]) => void) => bus.on(k, f);
  let combo = 0, comboT = 0, xpGain = 0, before: { items: Map<string, number>; weapons: Set<string> } | null = null, rewardIn = 0;
  const snap = () => { if (Gr) { before = { items: new Map(Gr.items.map((i) => [i.id, i.count])), weapons: new Set(Gr.weapons.map((w) => w.id)) }; xpGain = 0; } };
  on('hit', (e) => { if (!S || e.attacker !== S.player.id || e.target === S.player.id) return; combo++; comboT = 2.5; if (combo > 1) { E.cn.textContent = 'x' + combo; replay(E.cn, 'pop'); } });
  on('skillStart', (e) => { if (e.skill !== 'basic') splash(SKILLS[e.skill].name, e.hits > 1 ? `${e.hits} hits` : ''); if (e.skill in uses && ++uses[e.skill] === 3) E.leg.querySelector(`[data-k=${e.skill}]`)?.classList.add('known'); });
  on('combo', (e) => later('splash', 160, () => splash(e.name, 'Combo', true)));
  on('finishReady', () => { splash('It kneels', 'One more strike ends it', true); });
  on('finisher', () => { E.spl.classList.remove('on'); root.classList.add('cine'); }); on('floorCleared', () => later('cine', 700, () => root.classList.remove('cine'))); on('respawn', () => root.classList.remove('cine'));
  on('lead', (e) => toast(`${e.name} takes the lead`, 'gold'));
  let goalT = 0;
  on('joined', (e) => { goalT = 0; splash(`${e.name} joins you`, 'Switch (1) calls your partner to the front. X changes who you play', true); });
  on('switch', (e) => { if (e.success) splash(NAMES.switch + '!', '', true); });
  on('callout', (e) => { E.call.innerHTML = `<b>${esc(e.who)}</b>${esc(e.text)}`; E.call.className = `as-call sh on ${e.tone}`; later('call', 1700 + e.text.length * 45, () => E.call.classList.remove('on')); });
  on('toast', (e) => toast(e.text, e.tone)); on('levelUp', (e) => toast(`Level ${e.level} reached`, 'gold')); on('skillUp', (e) => toast(`${SKILLS[e.skill].name} is now level ${e.level}`, 'info'));
  on('bossAdapt', (e) => toast(e.line, 'danger')); on('sealed', (e) => { if (e.on) toast('The way out is sealed. Potions are weaker here.', 'danger'); });
  on('zone', (e) => { if (!S) return; const p = placeAt(S.floor, S.player.x, S.player.z, e.zone); seenPlace = p.id; banner(p.name, p.note); });
  let seenPlace = '';
  on('bossStart', () => snap());
  on('floorCleared', (e) => { banner(`Floor ${e.floor} cleared`, `${FLOORS[e.floor].bossName} has fallen`, true); rewardIn = 1.2; });
  on('playerDown', () => { E.over.innerHTML = '<div class="as-down sh"><b>Your light fades</b><span>The spire carries you back to safe ground.</span></div>'; if (menuOpen) toggleMenu(false); });
  on('respawn', () => { E.over.textContent = ''; combo = 0; comboT = 0; });
  on('unlockTwinFang', () => { E.over.innerHTML = `<div class="as-unl sh">${ICON.cross}<small>A sealed art awakens</small><b>${SKILLS.cross.name}</b><span>Two blades, sixteen cuts. Draw an X in two strokes.</span></div>`; later('unl', 5000, () => { if (E.over.querySelector('.as-unl')) E.over.textContent = ''; }); });
  on('karma', (e) => toast(e.karma === 'green' ? 'Your karma is clear again' : e.karma === 'amber' ? 'Your karma dims to amber' : 'Your karma burns crimson', e.karma === 'green' ? 'info' : 'danger'));
  on('quest', (e) => { const q = Gr?.quests.find((x) => x.id === e.id); if (q && !e.id.startsWith('job-')) toast(e.done ? `${q.title}: complete` : `${q.title}: updated`, 'gold'); });
  const rewards = (g: GrowthState) => {
    const rows = [`<div>Experience<b>+${Math.round(xpGain).toLocaleString('en')}</b></div>`]; const b = before;
    if (b) { for (const i of g.items) { const d = i.count - (b.items.get(i.id) ?? 0); if (d > 0) rows.push(`<div>${esc(i.name)}<b>x${d}</b></div>`); } for (const w of g.weapons) if (!b.weapons.has(w.id)) rows.push(`<div>${esc(w.name)}<b>New</b></div>`); }
    E.rew.innerHTML = `<h4>Spoils of the floor</h4>${rows.join('')}`; E.rew.classList.add('on'); later('rew', 7500, () => E.rew.classList.remove('on'));
  };

  // ---------- dialogue ----------
  let D: Dialogue | null = null, line = 0, shown = 0, pick = 0;
  const choicesUp = () => !!D && line === D.lines.length - 1 && shown >= D.lines[line].length && !!D.choices?.length;
  const paintDlg = () => { if (!D) return; E.dlg.innerHTML = `<div class="as-dtx"><h4>${esc(D.who)}</h4><p></p></div>${choicesUp() ? `<div class="as-chs">${D.choices!.map((c, i) => `<div class="as-ch ${i === pick ? 'cur' : ''}" data-i="${i}">${esc(c.label)}</div>`).join('')}</div>` : ''}<div class="as-more"><span class="kc">E</span> ${choicesUp() ? 'Choose' : 'Next'}<span class="kc">Esc</span> Close</div>`; E.dlg.querySelector('p')!.textContent = D.lines[line].slice(0, Math.floor(shown)); };
  const closeDialogue = () => { D = null; E.dlg.hidden = true; root.classList.remove('talk'); };
  const choose = (i: number) => { const c = D?.choices?.[i]; if (!c) return; bus.emit('uiClick', {}); closeDialogue(); c.pick(); };
  const advance = () => { if (!D) return; if (shown < D.lines[line].length) { shown = D.lines[line].length; paintDlg(); } else if (choicesUp()) choose(pick); else if (line < D.lines.length - 1) { line++; shown = 0; paintDlg(); } else closeDialogue(); };
  E.dlg.addEventListener('click', (e) => { const c = (e.target as HTMLElement).closest<HTMLElement>('[data-i]'); if (c) choose(+c.dataset.i!); else if (!choicesUp()) advance(); });

  // ---------- the smith's bench, and the card for a new blade ----------
  const forge = createForge(root, bus, () => Gr, cb.improve), board: Board | null = jobs ? createBoard(root, bus, () => Gr, jobs) : null;

  // ---------- ribbon menu ----------
  let menuOpen = false, tab = 0, cur = -1, sig = ''; // cur -1: the tab strip has focus
  const row = (act: string, icon: string, title: string, sub: string, right = '', c = '') => `<div class="as-row ${act ? 'act' : ''} ${c}" ${act ? `data-act="${act}"` : ''}>${icon}<div>${title}<small>${sub}</small></div>${right ? `<em>${right}</em>` : ''}</div>`;
  // One path per weapon family. The path of the blade in hand is shown first and is the one that counts.
  const pathPage = (g: GrowthState) => {
    const mine = PATH_OF[g.equipped] ?? 'edge', order = (Object.keys(PATHS) as PathId[]).sort((a, b) => +(b === mine) - +(a === mine));
    const col = (id: PathId) => `<div class="as-path ${id === mine ? 'on' : ''}"><h5>${PATHS[id].name}<small>${id === mine ? 'Works with the blade in your hand' : `For ${g.weapons.filter((w) => PATH_OF[w.id] === id).map((w) => esc(w.name)).join(', ') || 'blades you have not found'}`}</small></h5>${PATHS[id].nodes.map((n) => { const has = g.nodes.includes(n.id), can = !has && opened(n.id, g.nodes) && g.points >= n.cost; return `<div class="as-node t${n.tier} ${has ? 'has' : can ? 'can act' : 'dis'}" ${can ? `data-act="n:${n.id}"` : ''}><b>${n.name}</b><small>${n.desc}</small><em>${has ? 'Learned' : opened(n.id, g.nodes) ? `${n.cost} ${n.cost > 1 ? 'points' : 'point'}` : 'Learn one above'}</em></div>`; }).join('')}</div>`;
    return `<div class="as-pts">${g.points} ${g.points === 1 ? 'point' : 'points'} to spend, one for every level</div><div class="as-paths">${order.map(col).join('')}</div>${g.nodes.length ? row('n:', '', 'Take all points back', 'Free, as often as you like') : ''}<h5>Combos</h5><div class="as-cmb">${COMBOS.filter((c) => g.twinFang || !c.seq.includes('cross')).map((c) => `<div><b>${c.name}</b><small>${c.seq.map((q) => SKILLS[q].name).join(', then ')}</small></div>`).join('')}</div><h5>Skills</h5>`;
  };
  const pages: ((g: GrowthState, s: SimState) => string)[] = [
    (g, s) => {
      const cells = [...g.weapons.map((w) => ({ act: 'w:' + w.id, icon: swordIcon(w.id, w.level), name: w.name + plus(w), desc: w.desc, side: w.id === g.equipped ? 'Equipped' : `Power ${powerOf(w).toFixed(2)}, Enter to equip`, n: plus(w).trim(), eq: w.id === g.equipped })),
        ...(s.warps ? [{ act: 'i:warp', icon: ICON.warp, name: 'Gate crystal', desc: s.sealed ? 'Dull and cracked while the arena is sealed.' : 'Breaks to carry you back to the gate. Press T.', side: '', n: String(s.warps), eq: false }] : []),
        ...g.items.filter((i) => i.count > 0).map((i) => ({ act: 'i:' + i.id, icon: /tonic|heal|potion/i.test(i.name) ? ICON.sprout : ICON.item, name: i.name, desc: i.desc, side: '', n: String(i.count), eq: false }))].slice(0, 20);
      const d = cells[Math.max(0, cur)] ?? cells[0];
      return `<h3>Inventory</h3><div class="as-inv">${Array.from({ length: Math.max(15, cells.length) }, (_, i) => { const c = cells[i]; return c ? `<div class="as-cell act ${c.eq ? 'eq' : ''}" data-act="${esc(c.act)}" aria-label="${esc(c.name)}">${c.icon}${c.n ? `<b>${c.n}</b>` : ''}</div>` : '<div class="as-cell no"></div>'; }).join('')}</div>${d ? `<div class="as-det"><em>${d.side}</em>${esc(d.name)}<small>${esc(d.desc)}</small></div>` : ''}`;
    },
    (g) => `<h3>Skill loadout</h3>${pathPage(g)}${(['basic', 'heavy', 'slash', 'zed', 'circle', 'burst', 'cross'] as SkillId[]).map((k) => { const p = g.skills[k], open = k !== 'cross' || g.twinFang; return open ? `<div class="as-row">${ICON[k as 'basic']}<div>${SKILLS[k].name}<small>${SKILLS[k].gesture}, ${SKILLS[k].hits} ${SKILLS[k].hits > 1 ? 'hits' : 'hit'}</small><div class="as-xp"><i style="transform:scaleX(${Math.min(1, p.xp / Math.max(1, p.next)).toFixed(2)})"></i></div></div><em>Level ${p.level}</em></div>` : row('', ICON.lock, 'Sealed art', 'It stirs when blade meets blade, again and again, unharmed.', 'Sealed', 'dis'); }).join('')}`,
    (g, s) => { const lv = [[1, 356], [22, 268], [41, 180], [75, 92]] as const; let t = ''; for (let i = 0; i < 13; i++) { const y = 392 - i * 27, w = 78 - i * 5.2; t += `<path d="M${95 - w} ${y} L${95 - w + 5} ${y - 20} H${95 + w - 5} L${95 + w} ${y} Z" fill="rgba(127,234,244,.10)" stroke-width="1" opacity=".75"/>`; } for (const [f, y] of lv) { const o = g.unlocked.includes(f), here = f === s.floor; t += `<path d="M95 ${y - 13} 108 ${y} 95 ${y + 13} 82 ${y}Z" fill="${here ? '#ffce7a' : o ? '#7feaf4' : '#26485a'}" stroke="#eafcff" stroke-width="1.200"/><path d="M108 ${y} H186" stroke="${o ? '#7feaf4' : '#55798a'}" stroke-width="1" stroke-dasharray="3 4"/>`; }
      return `<h3>Floor map</h3><div class="as-two"><svg viewBox="0 0 190 400" style="width:182px;height:386px;flex:none"><path d="M95 8 104 40 95 60 86 40Z" fill="#bff8ff" stroke="none"/>${t}</svg><div style="display:flex;flex-direction:column;justify-content:space-between;padding:42px 0 6px">${[...FLOOR_ORDER].reverse().map((f) => { const o = g.unlocked.includes(f), here = f === s.floor; return row(o && !here ? 'f:' + f : '', '', `Floor ${f}: ${FLOORS[f].name}`, o ? (g.cleared.includes(f) ? 'Guardian defeated' : `Guardian: ${FLOORS[f].bossName}`) : 'Defeat the guardian below to open the way', here ? 'You are here' : o ? 'Travel' : 'Closed', o ? (here ? 'eq' : '') : 'dis'); }).join('')}</div></div>`; },
    (g, s) => { const P = (i: number, r: number) => { const a = -Math.PI / 2 + i * Math.PI * 0.4; return `${(120 + Math.cos(a) * r).toFixed(1)} ${(104 + Math.sin(a) * r).toFixed(1)}`; }; const poly = (r: (i: number) => number) => 'M' + [0, 1, 2, 3, 4].map((i) => P(i, r(i))).join('L') + 'Z';
      const lab = TRAITS.map(([, n], i) => { const [x, y] = P(i, 88).split(' '); return `<text x="${x}" y="${+y + 4}" text-anchor="${i === 0 ? 'middle' : i < 3 ? (i === 1 ? 'middle' : 'start') : i === 4 ? 'middle' : 'end'}" fill="#ecfbff" stroke="none" font-size="13.500">${n}</text>`; }).join('');
      const q = g.quests.filter((x) => !x.hidden).slice(0, 2);
      return `<h3>Party status</h3>${row('friends', ICON.party, 'Play with friends', 'Up to four players in one fight, near or far', cb.company())}<div class="as-two"><div><h5>Nature of ${esc(s.player.name)}</h5><svg viewBox="6 2 228 196" style="width:100%;height:216px">${[24, 48, 72].map((r) => `<path d="${poly(() => r)}" stroke-width="1" opacity=".45"/>`).join('')}<path d="${poly((i) => 8 + g.traits[TRAITS[i][0]] * 0.64)}" fill="rgba(255,206,122,.35)" stroke="#ffce7a" stroke-width="2"/>${lab}</svg>${row('', '', `Karma: ${g.karma}`, 'How the town sees you', `${g.karmaValue > 0 ? '+' : ''}${Math.round(g.karmaValue)}`)}</div><div><h5>${NAMES.partner}</h5><div class="as-row"><div>Bond<small>${s.partner.hp > 0 ? `Health ${Math.round(s.partner.hp)} of ${Math.round(s.partner.maxHp)}` : 'Recovering'}</small><div class="as-xp"><i style="background:#ffce7a;transform:scaleX(${(g.bond / 100).toFixed(2)})"></i></div></div><em>${Math.round(g.bond)}</em></div><h5>Quests</h5>${q.map((x) => row('', '', esc(x.title), x.steps.map((t) => `${t.done ? 'Done: ' : 'Next: '}${esc(t.text)}`).join('<br>'), x.done ? 'Complete' : '')).join('') || row('', '', 'No open quests', 'Talk to the people in town.')}</div></div>`; },
    () => `<h3>Settings</h3>${row('voice', ICON.mic, 'Voice commands', `Say ${NAMES.switch}, ${NAMES.heal} or ${NAMES.burst}`, pref.voice ? 'On' : 'Off')}${row('vol', ICON.gear, 'Volume', 'Left and right to adjust, or click along the row', Math.round(pref.volume * 100) + '%')}${row('music', ICON.gear, 'Music', pref.music ? 'Music plays along with the sounds of nature' : 'Only the sounds of nature', pref.music ? 'On' : 'Off')}${row('qual', ICON.item, 'Picture quality', { low: 'Coolest and quickest: no bloom or sun shafts', high: 'Bloom, sun shafts and smooth edges', ultra: 'HDR sunlight, finer shadows, ray-marched reflections. Runs warmer' }[pref.quality], { low: 'Low', high: 'High', ultra: 'Ultra' }[pref.quality])}${row('cool', ICON.gear, 'Cool laptop', pref.cool ? 'Lighter picture, 30 frames a second, 60 in fights' : 'Turn on if the laptop gets hot', pref.cool ? 'On' : 'Off')}${row('sharp', ICON.item, 'Sharpness', pref.sharp ? 'Always full sharpness, even if play gets slower' : 'Full, but may soften a little on slow computers', pref.sharp ? 'Always' : 'Auto')}${row('view', ICON.item, 'Camera view', 'Behind the character, through their eyes, or a small model seen from above. Key: G', cb.view())}${row('look', ICON.item, 'Diorama style', 'Blur and colour of the view from above. Shift+G opens fine tuning', cb.look())}${row('motion', ICON.item, 'Camera movement', pref.motion ? 'The camera sways and leans as you move' : 'Steady camera, no motion blur', pref.motion ? 'Full' : 'Steady')}${row('scenes', ICON.item, 'Fight scenes', pref.scenes ? 'Cut-ins, guardian scenes, speed lines and ink' : 'The camera stays behind you in every fight', pref.scenes ? 'On' : 'Off')}${row('level', ICON.item, 'Difficulty', LEVEL_TEXT[cb.difficulty()], cb.difficulty()[0].toUpperCase() + cb.difficulty().slice(1))}<h5>Controls</h5><div class="as-kl">${CONTROLS.map(([k, v]) => `<span class="kc">${k}</span><span>${v}</span>`).join('')}</div>`,
  ];
  const acts = () => [...E.pg.querySelectorAll<HTMLElement>('[data-act]')];
  const mark = () => { acts().forEach((a, i) => { a.classList.toggle('cur', i === cur); if (i === cur) a.scrollIntoView({ block: 'nearest' }); }); E.rib.querySelectorAll('.as-tab').forEach((t, i) => t.classList.toggle('cur', cur < 0 && i === tab)); };
  const paintMenu = (force = false) => {
    if (!Gr || !S) return; const html = `<div class="as-scroll">${pages[tab](Gr, S)}</div>` + '<div class="as-hint">Arrows to move, Enter to choose, Esc to close</div>'; if (!force && html === sig) return; const top = force ? 0 : E.pg.firstElementChild?.scrollTop ?? 0; sig = html; E.pg.innerHTML = html; E.pg.firstElementChild!.scrollTop = top;
    E.rib.innerHTML = TABS.map(([n, i], k) => `<div class="as-tab hit ${k === tab ? 'sel' : ''}" role="tab" aria-selected="${k === tab}" data-tab="${k}">${i}${n}</div>`).join(''); cur = Math.min(cur, acts().length - 1); mark();
  };
  const run = (a: string) => {
    bus.emit('uiClick', {}); if (a.startsWith('i:')) { paintMenu(); return; } if (a.startsWith('w:')) cb.equip(a.slice(2)); else if (a.startsWith('n:')) cb.learn(NODES[a.slice(2)] ? a.slice(2) : null); else if (a.startsWith('f:')) { cb.travel(+a.slice(2) as FloorId); toggleMenu(false); return; } else if (a === 'friends') { toggleMenu(false); cb.friends(); return; }
    else if (a === 'voice') { pref.voice = !pref.voice; cb.setVoice(pref.voice); } else if (a === 'qual') { pref.quality = ({ low: 'high', high: 'ultra', ultra: 'low' } as const)[pref.quality]; cb.setQuality(pref.quality); savePref(); } else if (a === 'music') { pref.music = !pref.music; cb.setMusic(pref.music); savePref(); } else if (a === 'scenes') { pref.scenes = !pref.scenes; cb.setScenes(pref.scenes); savePref(); } else if (a === 'cool') { pref.cool = !pref.cool; cb.setCool(pref.cool); savePref(); } else if (a === 'sharp') { pref.sharp = !pref.sharp; cb.setSharp(pref.sharp); savePref(); } else if (a === 'motion') { pref.motion = !pref.motion; cb.setMotion(pref.motion); savePref(); } else if (a === 'view') cb.nextView(); else if (a === 'look') cb.nextLook(); else if (a === 'level') cb.setDifficulty(({ easy: 'medium', medium: 'hard', hard: 'easy' } as const)[cb.difficulty()]); paintMenu();
  };
  const volume = (v: number) => { pref.volume = Math.round(Math.max(0, Math.min(1, v)) * 20) / 20; cb.setVolume(pref.volume); savePref(); paintMenu(); };
  const toggleMenu = (f?: boolean, to?: 'map') => { const o = f ?? !menuOpen; if (o && (forge.open || board?.open)) return; if (o && to === 'map') { tab = 2; if (menuOpen) { cur = -1; paintMenu(true); } } if (o === menuOpen) return; menuOpen = o; cur = -1; if (o) paintMenu(true); E.menu.classList.toggle('on', o); root.classList.toggle('open', o); bus.emit('menu', { open: o }); };
  E.menu.addEventListener('pointerover', (e) => { const t = (e.target as HTMLElement).closest('[data-act],[data-tab]'); if (t && !t.contains(e.relatedTarget as Node)) bus.emit('uiHover', {}); });
  E.menu.addEventListener('click', (e) => { const t = (e.target as HTMLElement).closest<HTMLElement>('[data-act],[data-tab]'); if (!t) return; if (t.dataset.tab) { tab = +t.dataset.tab; cur = -1; bus.emit('uiClick', {}); paintMenu(true); } else if (t.dataset.act === 'vol') { const r = t.getBoundingClientRect(); volume((e.clientX - r.left) / r.width); } else { if (tab === 0) cur = acts().indexOf(t); run(t.dataset.act!); } });
  const onKey = (e: KeyboardEvent) => {
    const eat = () => { e.preventDefault(); e.stopImmediatePropagation(); }; const k = e.key;
    if (forge.open) { forge.key(e); return; } if (board?.open) { board.key(e); return; }
    if (D) { const n = +k; if (choicesUp() && n >= 1 && n <= D.choices!.length) { eat(); choose(n - 1); } else if (choicesUp() && /^Arrow/.test(k)) { eat(); const l = D.choices!.length; pick = (pick + (k === 'ArrowRight' || k === 'ArrowDown' ? 1 : l - 1)) % l; paintDlg(); } else if (k === 'Enter' || k === ' ' || k.toLowerCase() === 'e') { eat(); if (!e.repeat) advance(); } else if (k === 'Escape') { eat(); closeDialogue(); } return; }
    if (!menuOpen) return; const l = acts();
    if (k === 'Escape') { eat(); toggleMenu(false); } else if (k === 'ArrowUp' || k === 'ArrowDown') { eat(); const d = k === 'ArrowDown' ? 1 : -1; bus.emit('uiHover', {}); if (cur < 0) { tab = (tab + d + TABS.length) % TABS.length; paintMenu(true); } else { const step = tab === 0 ? 5 : 1; const n = cur + d * step; cur = tab === 0 ? (n < 0 || n >= l.length ? cur : n) : (n + l.length) % l.length; paintMenu(); mark(); } }
    else if (k === 'ArrowLeft' || k === 'ArrowRight') { eat(); const d = k === 'ArrowRight' ? 1 : -1; if (cur >= 0 && l[cur]?.dataset.act === 'vol') volume(pref.volume + d * 0.05); else if (d > 0 && cur < 0 && l.length) { cur = 0; mark(); } else if (tab === 0 && cur + d >= 0 && cur >= 0) { cur = Math.min(l.length - 1, cur + d); paintMenu(); mark(); } else if (d < 0) { cur = -1; mark(); } }
    else if (k === 'Enter') { eat(); if (cur < 0) { if (l.length) { cur = 0; mark(); } } else if (l[cur]?.dataset.act !== 'vol') run(l[cur].dataset.act!); }
  };
  addEventListener('keydown', onKey, true);
  on('pickup', (e) => toast(e.kind === 'heal' ? 'Healing crystal: one more potion' : 'Gate crystal found', 'info')); on('warp', (e) => { if (!e.ok) toast('The seal cracks the crystal. No way out.', 'danger'); });

  // What to do next, and how far it is.
  const drawGoal = (s: SimState) => {
    const g = goal(); if (chg('gon', !!g && !s.bossActive)) E.goal.hidden = !g || s.bossActive; if (!g) { mark3 = null; return; }
    text('gt', g.title); text('gx', g.text); const deep = s.player.x > DUNGEON.x; mark3 = g.at && !deep ? g.at : null;
    text('gd', mark3 ? `${Math.round(Math.hypot(mark3.x - s.player.x, mark3.z - s.player.z))} m` : '');
  };
  let menuT = 0, cdMax = 1, lastCd = 0, lastXp = -1, lastNext = 0, lastLv = 0, first = true;
  return {
    update(s, g, dt) {
      S = s; Gr = g; const p = s.player; if (first) { first = false; cb.setVolume(pref.volume); cb.setQuality(pref.quality); cb.setMotion(pref.motion); cb.setScenes(pref.scenes); cb.setSharp(pref.sharp); cb.setCool(pref.cool); cb.setMusic(pref.music); snap(); paintMenu(true); E.menu.classList.add('warm'); setTimeout(() => E.menu.classList.remove('warm'), 400); }
      const h = p.hp / Math.max(1, p.maxHp); bar('hp', h); bar('hpg', h); const hc = h > 0.5 ? '#54d884' : h > 0.25 ? '#ffc640' : '#ff4056'; if (chg('hc', hc)) E.hp.style.backgroundColor = hc; text('hpn', `${Math.max(0, Math.ceil(p.hp))} / ${Math.round(p.maxHp)}`); cls(root, 'root', 'low', h <= 0.25 && !s.playerDown);
      text('lv', `Lv ${g.level}`); text('hn', p.name); bar('sta', s.stamina); cls(E.stw, 'stw', 'out', s.stamina < 0.22); cls(E.stw, 'sth', 'full', s.stamina >= 1);
      for (const k of DRAWN) { const c = s.cooldowns[k], v = c && c.left > 0 ? Math.ceil(c.left / c.dur * 24) / 24 : 0, el = E.leg.querySelector<HTMLElement>(`[data-k=${k}]`); if (el && chg('cdn' + k, v)) { el.style.setProperty('--cd', String(v)); el.classList.toggle('wait', v > 0); } } bar('bm', s.burst); cls(E.bmw, 'bmw', 'full', s.burst >= 1); if (chg('ka', g.karma)) { E.kw.style.setProperty('--k', KARMA[g.karma]); E.karma.style.setProperty('--k', KARMA[g.karma]); }
      const f = FLOORS[s.floor], pl = placeAt(s.floor, p.x, p.z, s.zone); if (chg('zone', s.floor + pl.id)) { E.zone.innerHTML = `<em>Floor ${f.id}</em> ${esc(pl.name)}`; if (pl.id !== seenPlace) { seenPlace = pl.id; banner(pl.name, pl.note); } }
      const q = s.partner.hp / Math.max(1, s.partner.maxHp); bar('pp', q); bar('ppg', q); cls(root, 'solo', 'solo', !!s.alone); if ((goalT -= dt) <= 0) { goalT = 0.3; drawGoal(s); } text('pn', s.partner.action.name === 'downed' ? `${s.partner.name}, recovering` : s.partner.name);
      const al = s.entities.filter((e) => e.kind === 'ally'), key = al.map((e) => e.name).join(); if (chg('alk', key)) { E.al.innerHTML = al.map((e) => `<div><span>${esc(e.name)}</span><i><b></b></i></div>`).join(''); root.classList.toggle('party', al.length > 0); root.style.setProperty('--al', `${al.length * 26}px`); }
      al.forEach((e, i) => { const v = Math.round((e.hp / Math.max(1, e.maxHp)) * 50) / 50; if (!chg('al' + i, v + '' + e.alive + e.id)) return; const d = E.al.children[i] as HTMLElement; d.classList.toggle('down', !e.alive); (d.querySelector('b') as HTMLElement).style.transform = `scaleX(${e.alive ? v : 0})`; });
      cls(E.strk, 'strk', 'on', s.parryStreak > 0); if (s.parryStreak > 0 && chg('st', s.parryStreak + '' + g.twinFang)) { E.stn.textContent = String(s.parryStreak); E.stp.innerHTML = g.twinFang ? '' : Array.from({ length: 15 }, (_, i) => `<i class="${i < s.parryStreak ? 'on' : ''}"></i>`).join(''); }
      let b = null; for (const e of s.entities) if (e.kind === 'boss') { b = e; break; } cls(E.boss, 'boss', 'on', !!b && s.bossActive);
      if (b) { bar('bh', b.hp / b.maxHp); bar('bg', b.hp / b.maxHp); text('bn', b.name); if (chg('pip', b.phase)) [...E.pips.children].forEach((x, i) => x.classList.toggle('on', i < b!.phase)); }
      const rd = s.floor === 75 && s.bossActive; if (chg('rd', rd)) E.read.hidden = !rd;
      if (rd) { const top = Object.entries(s.adapt).filter(([, v]) => v! > 0.05).sort((x, y) => y[1]! - x[1]!).slice(0, 3); const html = '<b>Pattern read</b>' + (top.map(([k, v]) => `<span>${HABIT[k] ?? SKILLS[k as SkillId]?.name ?? k}<u><i style="transform:scaleX(${(Math.round(v! * 20) / 20).toFixed(2)})"></i></u></span>`).join('') || '<span>nothing yet</span>'); if (chg('rdh', html)) E.read.innerHTML = html; }
      if (s.switchCooldown > lastCd) cdMax = Math.max(0.1, s.switchCooldown); lastCd = s.switchCooldown; const cd = Math.round(s.switchCooldown / cdMax * 50) * 2; if (chg('cd', cd)) cmds.switch.style.setProperty('--cd', String(cd)); cls(cmds.switch, 'sw', 'hot', s.switchWindow && cd === 0);
      const bc = Math.round((1 - Math.min(1, s.burst)) * 50) * 2; if (chg('bc', bc)) cmds.burst.style.setProperty('--cd', String(bc)); cls(cmds.burst, 'bu', 'hot', s.burst >= 1); text('pot', String(s.potions)); text('wn', String(s.warps ?? 0)); cls(E.warp, 'wo', 'off', !s.warps); cls(E.warp, 'ws', 'sealed', s.sealed); cls(cmds.heal, 'he', 'off', s.potions <= 0);
      if (comboT > 0) { comboT -= dt; bar('ct', comboT / 2.5); if (comboT <= 0) combo = 0; } cls(E.combo, 'combo', 'on', combo > 1); if (chg('tw', g.twinFang)) legend();
      if (lastXp >= 0) { if (g.level > lastLv) xpGain += Math.max(0, lastNext - lastXp) + g.xp; else xpGain += Math.max(0, g.xp - lastXp); } lastXp = g.xp; lastNext = g.next; lastLv = g.level;
      if (rewardIn > 0 && (rewardIn -= dt) <= 0) rewards(g);
      if ((mapT -= dt) <= 0) { mapT = 0.066; drawMap(s); } if (menuOpen && (menuT -= dt) <= 0) { menuT = 0.25; paintMenu(); }
      forge.update(dt, !D && !menuOpen && !root.classList.contains('cine') && rewardIn <= 0 && performance.now() > bannerTill && !s.finisher && !s.playerDown);
      cls(root, 'hurt', 'hurt', s.player.hp < s.player.maxHp);
      if (D && shown < D.lines[line].length) { shown = Math.min(D.lines[line].length, shown + dt * 48); if (shown >= D.lines[line].length) paintDlg(); else E.dlg.querySelector('p')!.textContent = D.lines[line].slice(0, Math.floor(shown)); }
    },
    toggleMenu, get menuOpen() { return menuOpen; },
    say(d) { D = d; line = 0; shown = 0; pick = 0; if (!d.lines.length) d.lines = ['']; E.dlg.hidden = false; root.classList.add('talk'); paintDlg(); }, closeDialogue() { closeDialogue(); forge.hide(); board?.hide(); }, openForge: forge.show, openBoard: (guild) => board?.show(guild), get dialogueOpen() { return !!D || forge.open || !!board?.open; }, get dialogueTyping() { return !!D && shown < D.lines[line].length; },
    prompt(t) { if (!chg('prm', t)) return; E.prm.hidden = !t; if (t) { const m = t.split(/\s{2,}/); E.prm.innerHTML = m.length > 1 ? `<span class="kc">${esc(m[0])}</span>${esc(m.slice(1).join(' '))}` : esc(t); } },
    voiceStatus(st, heard) { const n = { off: '', listening: 'Listening', unsupported: 'Voice not supported here', denied: 'Microphone blocked' }[st]; pref.voice = st === 'listening'; if (chg('vs', st + heard)) { E.voice.hidden = st === 'off'; E.voice.classList.toggle('bad', st === 'denied' || st === 'unsupported'); E.vt.innerHTML = esc(n) + (heard ? ` <b>${esc(heard)}</b>` : ''); } },
  };
}
