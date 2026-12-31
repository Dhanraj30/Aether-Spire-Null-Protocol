import { LIMITS, PRESET_NAMES, diorama, type DioramaLook, type Preset } from '../core/diorama';

/** Live tuning of the diorama view, opened with Shift+G. Plain page elements, so the game's blur never touches it. */
export class LensPanel {
  private el = document.createElement('div'); open = false; private off = new AbortController();
  constructor(host: HTMLElement) {
    this.el.style.cssText = 'position:fixed;left:16px;top:120px;width:250px;padding:12px 14px;z-index:40;display:none;background:rgba(16,30,38,.88);border:1px solid rgba(130,220,235,.45);border-radius:6px;color:#e8f7fa;font:13px/1.35 system-ui,sans-serif';
    host.append(this.el); const signal = this.off.signal;
    this.el.addEventListener('input', (e) => { const t = e.target as HTMLInputElement, k = t.name as keyof DioramaLook; diorama.change({ [k]: t.type === 'checkbox' ? t.checked : +t.value } as Partial<DioramaLook>); this.label(); }, { signal });
    // Give the keyboard back to the game after each change.
    this.el.addEventListener('change', (e) => (e.target as HTMLElement).blur(), { signal });
    this.el.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest('button'); if (!b) return; b.blur(); if (b.dataset.p === 'close') this.toggle(false); else { diorama.use(b.dataset.p as Preset); this.draw(); } }, { signal });
  }
  toggle(on = !this.open): void { this.open = on; this.el.style.display = on ? 'block' : 'none'; if (on) this.draw(); }
  private draw(): void {
    const b = 'style="flex:1;padding:5px 0;background:#1d4350;color:inherit;border:1px solid #4d95a5;border-radius:4px;font:inherit;cursor:pointer"', L = diorama.look;
    this.el.innerHTML = `<div style="display:flex;justify-content:space-between;margin-bottom:8px"><b>Diorama <span data-n></span></b><button data-p="close" aria-label="Close" style="background:none;border:0;color:inherit;font:inherit;cursor:pointer">Close</button></div><div style="display:flex;gap:6px;margin-bottom:8px">${PRESET_NAMES.map((p) => `<button data-p="${p}" ${b}>${p}</button>`).join('')}</div>`
      + (Object.keys(LIMITS) as (keyof typeof LIMITS)[]).map((k) => { const [n, a, z, s] = LIMITS[k]; return `<label style="display:grid;grid-template-columns:98px 1fr 38px;gap:6px;align-items:center">${n}<input type="range" name="${k}" min="${a}" max="${z}" step="${s}" value="${L[k]}" style="width:100%"><span data-v="${k}" style="text-align:right"></span></label>`; }).join('')
      + ([['keepFx', 'Keep effects sharp'], ['keepWater', 'Keep water sharp']] as const).map(([k, n]) => `<label style="display:block;margin-top:4px"><input type="checkbox" name="${k}" ${L[k] ? 'checked' : ''}> ${n}</label>`).join('');
    this.label();
  }
  private label(): void { this.el.querySelector('[data-n]')!.textContent = `(${diorama.name ?? 'Custom'})`; this.el.querySelectorAll<HTMLElement>('[data-v]').forEach((s) => { s.textContent = String(+(diorama.look[s.dataset.v as 'fov']).toFixed(2)); }); }
  dispose(): void { this.off.abort(); this.el.remove(); }
}
