import './creator.css';
import { BASE_LOOK, NAME_MAX, randomLook, swatches, TALL, tidyName, type LeadLook, type Part, type Who } from '../core/look';

export interface Made { who: Who; name: string; look: LeadLook }
export interface CreatorHooks {
  names: Record<Who, string>;
  /** Something changed: `part` tells the picture where to look. */
  onChange(m: Made, part: Part | 'who' | 'tall' | 'name' | 'all'): void;
  onTurn(rad: number): void;
  onDone(m: Made): void;
}
const PARTS: [Part, (w: Who) => string][] = [['hair', () => 'Hair'], ['eye', () => 'Eyes'], ['skin', () => 'Skin'], ['cloth', (w) => (w === 'hero' ? 'Coat' : 'Cape')]];
const WHO_TEXT: Record<Who, string> = { hero: 'He. Quick sword, long coat', vanguard: 'She. Rapier, shield and plate' };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** The character screen: rows on the right, the figure on the left is drawn by story/mirror.ts. Mouse, keyboard and controller. */
export function createCreator(host: HTMLElement, h: CreatorHooks): { hide(): void } {
  const names = { ...h.names }, looks: Record<Who, LeadLook> = { hero: { ...BASE_LOOK.hero }, vanguard: { ...BASE_LOOK.vanguard } };
  let who: Who = 'hero', row = 0, done = false;
  const el = document.createElement('div'); el.className = 'as-cr'; el.dataset.ui = '1'; host.append(el);
  const made = (): Made => ({ who, name: tidyName(names[who], h.names[who]), look: { ...looks[who] } });
  const label = (p: Part) => swatches(who, p).find(([, c]) => c === looks[who][p])?.[0] ?? '';
  const paint = () => {
    const l = looks[who], keep = document.activeElement === el.querySelector('input');
    el.innerHTML = `<div class="turn"></div><p>Drag to turn. Arrow keys choose, Enter begins.</p><div class="panel"><h2>Who climbs?</h2>
<div class="row" data-r="who"><div class="who" role="radiogroup" aria-label="Character">${(['hero', 'vanguard'] as Who[]).map((w) => `<button role="radio" aria-checked="${w === who}" data-who="${w}"><b>${esc(h.names[w])}</b><small>${WHO_TEXT[w]}</small></button>`).join('')}</div></div>
<div class="row" data-r="name"><span>Name</span><input maxlength="${NAME_MAX}" spellcheck="false" autocomplete="off" aria-label="Name" value="${esc(names[who])}"></div>
${PARTS.map(([p, t]) => `<div class="row" data-r="${p}"><span>${t(who)}<b>${label(p)}</b></span><div class="sw" role="radiogroup" aria-label="${t(who)}">${swatches(who, p).map(([n, c]) => `<button role="radio" aria-checked="${c === l[p]}" aria-label="${n}" title="${n}" data-p="${p}" data-c="${c}" style="--c:${c}"></button>`).join('')}</div></div>`).join('')}
<div class="row" data-r="tall"><span>Height</span><div class="tl" role="radiogroup" aria-label="Height">${TALL.map(([n, v]) => `<button role="radio" aria-checked="${v === l.tall}" data-t="${v}">${n}</button>`).join('')}</div></div>
<div class="row" data-r="go"><div class="go"><button data-go>Begin the climb</button><button data-luck>Surprise me</button></div></div></div>`;
    const input = el.querySelector('input')!; input.oninput = () => { names[who] = input.value; h.onChange(made(), 'name'); }; input.onfocus = () => { row = 1; mark(); };
    if (keep) { input.focus(); input.setSelectionRange(99, 99); } mark(); drag();
  };
  const rows = () => [...el.querySelectorAll<HTMLElement>('.row')];
  const mark = () => rows().forEach((r, i) => { r.classList.toggle('on', i === row); if (i === row) r.scrollIntoView({ block: 'nearest' }); });
  const change = (part: Part | 'who' | 'tall' | 'all') => { paint(); h.onChange(made(), part); };
  const act = (b: HTMLElement) => {
    const d = b.dataset;
    if (d.who) { if (d.who !== who) { who = d.who as Who; change('who'); } }
    else if (d.p) { looks[who][d.p as Part] = d.c!; change(d.p as Part); }
    else if (d.t) { looks[who].tall = +d.t; change('tall'); }
    else if ('luck' in d) { looks[who] = randomLook(who); change('all'); }
    else if ('go' in d) finish();
  };
  const finish = () => { if (done) return; done = true; h.onDone(made()); };
  const drag = () => {
    const t = el.querySelector<HTMLElement>('.turn')!; let x = 0, on = false;
    t.onpointerdown = (e) => { on = true; x = e.clientX; t.setPointerCapture(e.pointerId); (document.activeElement as HTMLElement | null)?.blur(); }; t.onpointermove = (e) => { if (on) { h.onTurn((e.clientX - x) * 0.011); x = e.clientX; } }; t.onpointerup = t.onpointercancel = () => { on = false; };
    t.onwheel = (e) => { e.preventDefault(); h.onTurn(e.deltaX * 0.005); };
  };
  el.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('button'); if (!b) return; row = Math.max(0, rows().findIndex((r) => r.contains(b))); act(b); });
  for (const n of ['pointerdown', 'pointerup', 'pointermove', 'wheel', 'mousedown']) el.addEventListener(n, (e) => e.stopPropagation());
  const key = (e: KeyboardEvent) => {
    if (done) return; const typing = document.activeElement instanceof HTMLInputElement, k = e.key, eat = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (k === 'ArrowDown' || k === 'ArrowUp') { eat(); row = (row + (k === 'ArrowDown' ? 1 : -1) + rows().length) % rows().length; const i = rows()[row].querySelector('input'); if (i) i.focus(); else (document.activeElement as HTMLElement | null)?.blur(); mark(); }
    else if ((k === 'ArrowLeft' || k === 'ArrowRight') && !typing) {
      eat(); const b = [...rows()[row].querySelectorAll<HTMLElement>('[role=radio]')]; if (!b.length) return;
      act(b[(b.findIndex((x) => x.getAttribute('aria-checked') === 'true') + (k === 'ArrowRight' ? 1 : -1) + b.length) % b.length]);
    } else if (k === 'Enter') { const b = document.activeElement?.closest?.('button'); if (b && el.contains(b)) { e.stopImmediatePropagation(); return; } eat(); finish(); }
    else if (k !== 'Tab') e.stopImmediatePropagation(); // letters belong to the name field, not to the game
  };
  addEventListener('keydown', key, true);
  paint();
  return { hide() { done = true; removeEventListener('keydown', key, true); el.classList.add('out'); setTimeout(() => el.remove(), 520); } };
}
