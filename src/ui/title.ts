import './ui.css';
import { TITLE } from '../core/data';
import type { Difficulty } from '../core/types';
export const LEVEL_TEXT: Record<Difficulty, string> = { easy: 'Softer hits, slower guardians, one attacker at a time', medium: 'The intended climb', hard: 'Harder hits, quicker warnings, enemies attack in packs' };
/** Title screen. The 3D scene stays visible behind it. */
export function createTitle(host: HTMLElement, o: { difficulty: Difficulty; onDifficulty(d: Difficulty): void; onBegin(): void; hasSave: boolean; onReset(): void }): { hide(): void } {
  const el = document.createElement('div'); el.className = 'as-title'; el.dataset.ui = '1'; const [a, b] = TITLE.split(': ');
  el.innerHTML = `<h1>${a}</h1><h2>${b}</h2><div><button data-b>${o.hasSave ? 'Resume the climb' : 'Begin the climb'}</button>${o.hasSave ? '<button class="q" data-r>Start a new climb</button>' : ''}</div><div class="lv" role="radiogroup" aria-label="Difficulty">${(['easy', 'medium', 'hard'] as const).map((d) => `<button class="q" role="radio" data-lv="${d}">${d[0].toUpperCase() + d.slice(1)}</button>`).join('')}<small></small></div><p>Move with W A S D. Hold and drag to draw a cut. Space to dodge, Tab for the ribbon.</p>`;
  host.append(el); let done = false; const begin = el.querySelector<HTMLButtonElement>('[data-b]')!;
  const go = () => { if (done) return; done = true; o.onBegin(); hide(); };
  const key = (e: KeyboardEvent) => { if (!done && e.key === 'Enter' && !(document.activeElement as HTMLElement)?.matches('[data-r],[data-lv]')) { e.preventDefault(); e.stopImmediatePropagation(); go(); } };
  const hide = () => { done = true; removeEventListener('keydown', key, true); el.classList.add('out'); setTimeout(() => el.remove(), 750); };
  for (const n of ['pointerdown', 'pointerup', 'pointermove', 'wheel']) el.addEventListener(n, (e) => e.stopPropagation());
  const lv = [...el.querySelectorAll<HTMLButtonElement>('[data-lv]')], note = el.querySelector('.lv small')!;
  const pick = (d: Difficulty) => { for (const b of lv) b.setAttribute('aria-checked', String(b.dataset.lv === d)); note.textContent = LEVEL_TEXT[d]; };
  for (const b of lv) b.onclick = () => { const d = b.dataset.lv as Difficulty; o.onDifficulty(d); pick(d); }; pick(o.difficulty);
  begin.onclick = go; addEventListener('keydown', key, true);
  const r = el.querySelector<HTMLButtonElement>('[data-r]'); let sure = false;
  if (r) r.onclick = () => { if (!sure) { sure = true; r.textContent = 'Erase the saved climb? Click again to confirm'; return; } o.onReset(); r.remove(); begin.textContent = 'Begin the climb'; };
  return { hide };
}
