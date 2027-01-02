import { Camera, Color4, Constants, FreeCamera, RenderTargetTexture, Vector3 } from '@babylonjs/core';
import { createActor } from '../actors/model';
import type { Entity } from '../core/types';
import type { Who } from '../core/look';
import type { Stage } from '../render/stage';
import './cutin.css';

const W = 1640, H = 300;
/** The eyes of one climber, drawn once behind the loading screen and kept until their looks change. */
export async function portrait(stage: Stage, who: Who): Promise<HTMLCanvasElement | null> {
  const { scene } = stage, body = createActor(stage, who, 49999), at = new Vector3(0, 900, 0);
  const e: Entity = { id: 49999, kind: 'npc', archetype: who, name: '', x: at.x, z: at.z, yaw: Math.PI, speed: 0, strafe: 0, hp: 1, maxHp: 1, alive: true, radius: 0.4, phase: 1, dual: false, armed: false, action: { name: 'idle', t: 0, dur: 1, seq: 0 } };
  const cam = new FreeCamera('cutin', new Vector3(), scene); cam.inputs.clear(); cam.minZ = 0.05; cam.maxZ = 20;
  const t = new RenderTargetTexture('cutin', { width: W, height: H }, scene, { generateMipMaps: false, type: Constants.TEXTURETYPE_UNSIGNED_BYTE });
  try {
    for (let i = 0; i < 3; i++) body.sync(e, 1 / 60, i / 60);
    const gy = body.root.position.y, y = gy + body.height * 0.885; const side = who === 'vanguard' ? -1 : 1; /* her fringe hides one eye from the other side */ const dx = who === 'vanguard' ? -0.05 : 0; cam.position.set(at.x + dx - 0.42 * side, y - 0.02, at.z - 0.95); cam.setTarget(new Vector3(at.x + dx - 0.02 * side, y, at.z)); cam.fov = 0.165; cam.mode = Camera.PERSPECTIVE_CAMERA;
    t.activeCamera = cam; t.clearColor = new Color4(0, 0, 0, 0); t.renderList = body.root.getChildMeshes(); t.samples = 4;
    for (let i = 0; i < 40 && !t.isReadyForRendering(); i++) await new Promise((d) => setTimeout(d, 50));
    t.render(); const px = await t.readPixels(); if (!px) return null;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d')!, img = g.createImageData(W, H), src = new Uint8Array(px.buffer, px.byteOffset, W * H * 4);
    for (let r = 0; r < H; r++) img.data.set(src.subarray((H - 1 - r) * W * 4, (H - r) * W * 4), r * W * 4); for (let i = 3; i < img.data.length; i += 4) if (img.data[i] > 8) img.data[i] = 255; g.putImageData(img, 0, 0); return cv;
  } catch (err) { console.warn('[cut-in]', err); return null; } finally { t.dispose(); cam.dispose(); body.dispose(); }
}

/** Bands across the screen: the eyes before the burst, and names in large letters. */
export class CutIn {
  private el = document.createElement('div'); private bar = document.createElement('div'); private timer: ReturnType<typeof setTimeout> | undefined; private faces: Partial<Record<Who, HTMLCanvasElement>> = {};
  constructor(host: HTMLElement) { this.el.className = 'as-cut'; this.el.setAttribute('aria-hidden', 'true'); this.bar.className = 'as-clash'; this.bar.innerHTML = '<b>Strike! Strike! Strike!</b><i><u></u></i>'; host.append(this.el, this.bar); }
  async prepare(stage: Stage): Promise<void> { for (const w of ['hero', 'vanguard'] as const) { const c = await portrait(stage, w); if (c) this.faces[w] = c; } }
  face(w: Who): HTMLCanvasElement | undefined { return this.faces[w]; }
  /** One band per fighter; two when they strike together. */
  eyes(who: Who[], title: string, ms: number): void {
    this.el.replaceChildren(); this.el.className = `as-cut eyes n${who.length}`;
    who.forEach((w) => { const d = document.createElement('div'); d.className = `band ${w}`; const s = document.createElement('div'); s.className = 'lines'; d.append(s); const c = this.faces[w]; if (c) d.append(c); this.el.append(d); });
    this.el.append(Object.assign(document.createElement('b'), { textContent: title })); this.show(ms);
  }
  /** A guardian's name; `small` above it. */
  name(big: string, small: string, ms: number): void { this.el.className = 'as-cut name'; const [a, ...r] = big.split(', '); this.el.replaceChildren(Object.assign(document.createElement('small'), { textContent: small }), Object.assign(document.createElement('b'), { textContent: a }), Object.assign(document.createElement('span'), { textContent: r.join(', ') })); this.show(ms); }
  private show(ms: number): void { this.el.classList.remove('on'); void this.el.offsetWidth; this.el.style.setProperty('--ms', `${ms}ms`); this.el.classList.add('on'); clearTimeout(this.timer); this.timer = setTimeout(() => this.hide(), ms); }
  hide(): void { clearTimeout(this.timer); this.el.classList.remove('on'); }
  clash(push: number | null): void { this.bar.classList.toggle('on', push !== null); if (push !== null) (this.bar.querySelector('u') as HTMLElement).style.width = `${Math.round(push * 100)}%`; }
}
