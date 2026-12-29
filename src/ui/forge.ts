import type { Bus } from '../core/bus';
import type { GrowthState, Weapon } from '../core/types';
import { FORGE_STEPS, forgeCost, ITEMS, MAX_FORGE, powerOf, WEAPONS } from '../growth/content';
import { drawSword } from '../actors/swords';

/** Pictures of swords for the menus, the smith's bench, and the card that shows a new blade. */
const icons = new Map<string, string>();
/** Small picture of a blade as it looks at this level, point up to the right. */
export function swordIcon(id: string, level = 0): string {
  const key = id + level; let s = icons.get(key);
  if (!s) { const c = document.createElement('canvas'); c.width = 132; c.height = 124; drawSword(c, id, level, { spin: 0.25, tilt: 0.78, fill: 1.12 }); icons.set(key, (s = `<img class="as-swd" src="${c.toDataURL()}" alt="">`)); }
  return s;
}
export const plus = (w: Weapon): string => (w.level ? ` +${w.level}` : '');
const count = (g: GrowthState, id: string) => g.items.find((i) => i.id === id)?.count ?? 0;
const affords = (g: GrowthState, w: Weapon) => { const c = forgeCost(w.id, w.level ?? 0); return !!c && c.every(([i, n]) => count(g, i) >= n); };

export interface Forge { readonly open: boolean; show(): void; hide(): void; key(e: KeyboardEvent): void; update(dt: number, idle: boolean): void }
export function createForge(root: HTMLElement, bus: Bus, state: () => GrowthState | null, improve: (id: string) => boolean): Forge {
  const pane = document.createElement('div'), card = document.createElement('div'); pane.className = 'as-forge hit'; card.className = 'as-card'; pane.hidden = card.hidden = true;
  pane.setAttribute('role', 'dialog'); pane.setAttribute('aria-label', 'The smith\'s bench'); card.setAttribute('aria-live', 'polite'); root.append(pane, card);
  let open = false, at = 0, t = 0, next = 0, struck = 0, up = 0; const queue: { id: string; level: number; fresh: boolean }[] = []; let shown: (typeof queue)[number] | null = null;
  const slim = () => state()?.lead === 'vanguard';
  const paint = () => {
    const g = state(); if (!g) return; at = Math.min(at, g.weapons.length - 1); const w = g.weapons[at], lv = w.level ?? 0, cost = forgeCost(w.id, lv), can = affords(g, w);
    pane.innerHTML = `<h3>The smith's bench</h3><div class="as-fl">${g.weapons.map((x, i) => `<div class="as-fw ${i === at ? 'cur' : ''}" data-w="${i}">${swordIcon(x.id, x.level)}<div>${x.name}${plus(x)}<small>${x.level === MAX_FORGE ? 'Finished' : affords(g, x) ? 'Ready to improve' : 'Needs materials'}${x.id === g.equipped ? ', in hand' : ''}</small></div></div>`).join('')}</div>
<div class="as-fv"><figure><canvas width="520" height="${cost ? 138 : 210}" data-lv="${lv}"></canvas><figcaption>${lv ? `Now +${lv}` : 'Now'}<b>Power ${powerOf(w).toFixed(2)}</b></figcaption></figure>
${cost ? `<figure class="nx"><canvas width="520" height="138" data-lv="${lv + 1}"></canvas><figcaption>After +${lv + 1}<b>Power ${powerOf(w, lv + 1).toFixed(2)}</b></figcaption></figure><p>${FORGE_STEPS[lv + 1]}</p>
<div class="as-fc">${cost.map(([i, n]) => `<span class="${count(g, i) >= n ? '' : 'no'}">${ITEMS[i].name}<b>${count(g, i)} / ${n}</b></span>`).join('')}</div><div class="as-ch as-fg ${can ? 'cur' : 'no'}" data-go="1">${can ? 'Work the blade' : 'Not enough materials'}</div>` : '<p>There is nothing left to teach this blade.</p>'}</div>
<div class="as-hint"><span class="kc">\u2191</span><span class="kc">\u2193</span> Blade<span class="kc">E</span> Improve<span class="kc">Esc</span> Leave</div>`;
    pane.querySelector('.as-fw.cur')?.scrollIntoView({ block: 'nearest' }); next = 0;
  };
  const go = () => { const g = state(); if (!g) return; if (improve(g.weapons[at].id)) { struck = 1; paint(); pane.classList.remove('hot'); void pane.offsetWidth; pane.classList.add('hot'); } else bus.emit('uiHover', {}); };
  const move = (d: number) => { const n = state()?.weapons.length ?? 1; at = (at + d + n) % n; bus.emit('uiHover', {}); paint(); };
  const hide = () => { if (!open) return; open = false; pane.hidden = true; root.classList.remove('talk'); };
  pane.addEventListener('click', (e) => { const q = e.target as HTMLElement, w = q.closest<HTMLElement>('[data-w]'); if (w) { at = +w.dataset.w!; bus.emit('uiClick', {}); paint(); } else if (q.closest('[data-go]')) go(); });
  bus.on('weapon', (e) => { const same = queue.findIndex((q) => q.id === e.id); if (same >= 0) queue.splice(same, 1, { ...e, fresh: e.fresh || queue[same].fresh }); else queue.push({ ...e }); });
  return {
    get open() { return open; },
    show() { const g = state(); if (!g) return; open = true; at = Math.max(0, g.weapons.findIndex((w) => w.id === g.equipped)); pane.hidden = false; pane.classList.remove('hot'); root.classList.add('talk'); paint(); },
    hide,
    /** The bench takes every key while it is open. */
    key(e) {
      e.preventDefault(); e.stopImmediatePropagation(); const k = e.key.toLowerCase();
      if (k === 'escape' || k === 'tab') hide(); else if (k === 'arrowdown' || k === 's' || k === 'arrowright') move(1); else if (k === 'arrowup' || k === 'w' || k === 'arrowleft') move(-1); else if ((k === 'enter' || k === ' ' || k === 'e') && !e.repeat) go();
    },
    update(dt, idle) {
      t += dt; struck = Math.max(0, struck - dt); const g = state(); if (!g) return;
      if (open && (next -= dt) <= 0) { next = 1 / 24; const id = g.weapons[at].id; pane.querySelectorAll('canvas').forEach((c) => drawSword(c, id, +c.dataset.lv!, { slim: slim(), spin: Math.sin(t * 0.9) * 0.95, fill: 0.98 })); }
      if (!shown && idle && !open && queue.length) {
        shown = queue.shift()!; up = 4.2; next = 0; const w = WEAPONS[shown.id];
        card.innerHTML = `<small>${shown.fresh ? 'A new blade' : 'Fresh from the forge'}</small><canvas width="560" height="150"></canvas><b>${w.name}${shown.level ? ` +${shown.level}` : ''}</b><span>${shown.fresh ? w.desc : FORGE_STEPS[shown.level]}</span>`; card.style.setProperty('--w', w.color); card.hidden = false;
      }
      if (shown) { up -= dt; if (up <= 0 || open) { shown = null; card.hidden = true; } else if ((next -= dt) <= 0) { next = 1 / 24; drawSword(card.querySelector('canvas')!, shown.id, shown.level, { slim: slim(), spin: Math.max(0, up - 3.3) * 1.5 + Math.sin(t * 1.1) * 0.3, fill: 0.98 }); } }
    },
  };
}
