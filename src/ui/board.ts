import './board.css';
import type { Bus } from '../core/bus';
import type { FloorId, GrowthState } from '../core/types';
import { ITEMS } from '../growth/content';
import { HANDS, type Job, type Jobs } from '../growth/jobs';
import { drawJobMap } from './jobmap';

export interface Board { readonly open: boolean; /** guild: the board at the lodge. */ show(guild?: boolean): void; hide(): void; key(e: KeyboardEvent): void }
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
/** The notice board of the Climbers' Hall: notices on the left, the floor's map and the chosen notice on the right. */
export function createBoard(root: HTMLElement, bus: Bus, state: () => GrowthState | null, jobs: Jobs): Board {
  const pane = document.createElement('div'); pane.className = 'as-board hit'; pane.hidden = true; pane.setAttribute('role', 'dialog'); pane.setAttribute('aria-label', 'Notice board'); root.append(pane);
  let open = false, at = 0, list: Job[] = [], sure = false, guild = false;
  /** What the button does for a notice, given how things stand. */
  const step = (j: Job): { text: string; act: 'claim' | 'take' | 'follow' | null } => jobs.ready(j.id) ? { text: 'Hand it in', act: 'claim' }
    : jobs.progress(j.id) !== null ? (state()!.jobs.track === j.id ? { text: 'Marked on your map', act: null } : { text: 'Mark on the map', act: 'follow' })
    : state()!.jobs.active.length >= HANDS ? { text: `You carry ${HANDS} already`, act: null } : { text: 'Take this job', act: 'take' };
  const paint = (fresh = false) => {
    const g = state(); if (!g) return; if (fresh) list = jobs.board(guild); at = Math.max(0, Math.min(at, list.length - 1)); const j = list[at], s = step(j), n = jobs.progress(j.id), up = jobs.nextRank;
    pane.innerHTML = `<header><h3>${guild ? `Missions: ${esc(g.guild.name ?? 'your guild')}` : 'Work for Climbers'}</h3><p>${esc(g.names[g.lead])}, written in <b>${jobs.rank}</b>${up ? `. ${up.left} more for ${up.name}` : ''}</p></header>
<div class="b-notes" role="listbox" aria-label="Notices">${list.map((x, i) => { const p = jobs.progress(x.id); return `<div class="b-note ${i === at ? 'cur' : ''} ${p !== null ? 'mine' : ''}" role="option" aria-selected="${i === at}" data-n="${i}"><b>${esc(x.title)}</b><span>${esc(x.from)}</span>${p === null ? `<em>Floor ${x.floor}</em>` : `<em class="${jobs.ready(x.id) ? 'full' : ''}">${jobs.ready(x.id) ? 'Finished' : x.need > 1 ? `${p} of ${x.need}` : 'Taken'}</em>`}</div>`; }).join('')}</div>
<div class="b-side"><canvas width="880" height="560"></canvas><h4>${esc(j.title)}</h4><p>${esc(j.text)}</p><p class="b-pay">${j.xp} experience<i></i>${ITEMS[j.item].name} x${j.count}</p>
<div class="b-row"><div class="as-ch ${s.act ? 'cur' : 'no'}" data-go="1">${s.text}</div>${n !== null && s.act !== 'claim' ? `<div class="as-ch b-back" data-drop="1">${sure ? 'Really put it back?' : 'Put it back'}</div>` : ''}</div></div>
<div class="as-hint"><span class="kc">\u2190</span><span class="kc">\u2191</span><span class="kc">\u2193</span><span class="kc">\u2192</span><i>Notice</i><span class="kc">E</span><i>${s.act ? s.text : 'Choose'}</i><span class="kc">Esc</span><i>Leave</i></div>`;
    const f: FloorId = j.floor; drawJobMap(pane.querySelector('canvas')!, f, [...list.filter((x) => x.floor === f && x !== j).map((x) => ({ ...(x.mark ?? x.at), color: '#a88a5a' })), { ...(j.mark ?? j.at), color: jobs.ready(j.id) ? '#3f8a4a' : '#c4332b', big: true }]);
  };
  const go = () => { const j = list[at], s = step(j); if (!s.act) { bus.emit('uiHover', {}); return; } bus.emit('uiClick', {}); sure = false; if (s.act === 'claim') jobs.claim(j.id); else if (s.act === 'take') jobs.take(j.id); else jobs.follow(j.id); paint(s.act === 'claim'); };
  const drop = () => { const j = list[at]; if (jobs.progress(j.id) === null || jobs.ready(j.id)) return; if (!sure) sure = true; else { sure = false; jobs.drop(j.id); } paint(); };
  const move = (d: number) => { const n = at + d; if (n < 0 || n >= list.length) return; at = n; sure = false; bus.emit('uiHover', {}); paint(); };
  const hide = () => { if (!open) return; open = false; pane.hidden = true; root.classList.remove('talk'); };
  pane.addEventListener('click', (e) => { const q = e.target as HTMLElement, n = q.closest<HTMLElement>('[data-n]'); if (n) { at = +n.dataset.n!; sure = false; bus.emit('uiClick', {}); paint(); } else if (q.closest('[data-drop]')) drop(); else if (q.closest('[data-go]')) go(); });
  return {
    get open() { return open; },
    show(lodge = false) { if (!state()) return; guild = lodge; open = true; at = 0; sure = false; pane.hidden = false; root.classList.add('talk'); paint(true); },
    hide,
    /** The board takes every key while it is open. */
    key(e) {
      e.preventDefault(); e.stopImmediatePropagation(); const k = e.key.toLowerCase();
      if (k === 'escape' || k === 'tab') hide(); else if (k === 'arrowdown' || k === 's') move(2); else if (k === 'arrowup' || k === 'w') move(-2); else if (k === 'arrowright' || k === 'd') move(1); else if (k === 'arrowleft' || k === 'a') move(-1);
      else if (e.repeat) return; else if (k === 'enter' || k === ' ' || k === 'e') go(); else if (k === 'backspace' || k === 'delete' || k === 'x') drop();
    },
  };
}
