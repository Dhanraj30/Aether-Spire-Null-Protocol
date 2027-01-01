import { FLOORS, LAYOUT } from '../core/data';
import type { FloorId, V2 } from '../core/types';

export interface Pin extends V2 { color: string; big?: boolean }
const FONT = '"Avenir Next Condensed","Roboto Condensed","Arial Narrow",sans-serif';
/** A floor as a hand-coloured map on parchment, for the board in the hall and the one on the screen. */
export function drawJobMap(cv: HTMLCanvasElement, floor: FloorId, pins: Pin[], words = 1): void {
  const c = cv.getContext('2d')!, W = cv.width, H = cv.height, F = FLOORS[floor], T = LAYOUT.town, A = LAYOUT.arena;
  const all = [...F.wilds, T, A]; let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const q of all) { x0 = Math.min(x0, q.x - q.r); x1 = Math.max(x1, q.x + q.r); z0 = Math.min(z0, q.z - q.r); z1 = Math.max(z1, q.z + q.r); }
  const pad = W * 0.05, k = Math.min((W - pad * 2) / (x1 - x0), (H - pad * 2) / (z1 - z0)), ox = (W - (x1 - x0) * k) / 2, oy = (H - (z1 - z0) * k) / 2, X = (x: number) => ox + (x - x0) * k, Y = (z: number) => H - oy - (z - z0) * k;
  let s = 11 + floor; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const g = c.createRadialGradient(W / 2, H / 2, W * 0.1, W / 2, H / 2, W * 0.7); g.addColorStop(0, '#f0dcae'); g.addColorStop(1, '#c9a467'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) { c.fillStyle = r() < 0.5 ? 'rgba(120,80,30,.05)' : 'rgba(255,244,214,.10)'; c.beginPath(); c.ellipse(r() * W, r() * H, r() * W * 0.05, r() * W * 0.02, r() * 3, 0, 7); c.fill(); }
  const blob = (grow: number, fill: string) => { c.fillStyle = fill; for (const q of all) { c.beginPath(); c.arc(X(q.x), Y(q.z), q.r * k + grow, 0, 7); c.fill(); } c.fillRect(X(-11) - grow, Y(-18) - grow, 22 * k + grow * 2, 38 * k + grow * 2); };
  blob(W * 0.012, 'rgba(110,70,28,.35)'); blob(W * 0.005, '#6d4a22'); blob(0, floor === 1 ? '#d5c883' : floor === 22 ? '#a9bf8d' : floor === 41 ? '#cfdce4' : '#a8a5b8');
  c.fillStyle = 'rgba(80,96,46,.5)'; for (const q of F.wilds) for (let i = 0; i < q.r * 0.5; i++) { const a = r() * 7, d = Math.sqrt(r()) * q.r * 0.85, x = X(q.x + Math.sin(a) * d), y = Y(q.z + Math.cos(a) * d), h = W * 0.011; c.beginPath(); c.moveTo(x, y - h); c.lineTo(x + h * 0.55, y + h * 0.5); c.lineTo(x - h * 0.55, y + h * 0.5); c.fill(); }
  const house = (x: number, z: number, h: number) => { const px = X(x), py = Y(z); c.fillStyle = '#8f3f2c'; c.beginPath(); c.moveTo(px, py - h); c.lineTo(px + h * 0.8, py - h * 0.2); c.lineTo(px - h * 0.8, py - h * 0.2); c.fill(); c.fillStyle = '#f3e4c2'; c.fillRect(px - h * 0.55, py - h * 0.2, h * 1.1, h * 0.7); };
  for (const [dx, dz] of [[-9, 6], [8, 8], [0, -10], [-13, -8], [12, -6]]) house(T.x + dx, T.z + dz, W * 0.016); for (const [dx, dz] of [[-7, 4], [7, 5], [0, -7]]) house(F.village.x + dx, F.village.z + dz, W * 0.014);
  c.strokeStyle = '#6d2f24'; c.lineWidth = W * 0.005; c.beginPath(); c.arc(X(A.x), Y(A.z), A.r * k * 0.6, 0, 7); c.stroke();
  c.fillStyle = '#3d2a4a'; c.beginPath(); c.arc(X(F.cave.x), Y(F.cave.z), W * 0.012, Math.PI, 0); c.fill();
  if (words) { c.textAlign = 'center'; c.lineJoin = 'round'; const t = (s: string, x: number, z: number, dy: number, q = 1) => { c.font = `600 ${W * 0.03 * q * words}px ${FONT}`; const w = c.measureText(s).width / 2 + 6, px = Math.max(w, Math.min(W - w, X(x))); c.strokeStyle = 'rgba(243,224,180,.9)'; c.lineWidth = W * 0.008; c.strokeText(s, px, Y(z) + dy); c.fillStyle = '#4a2f16'; c.fillText(s, px, Y(z) + dy); };
    t(F.town, T.x, T.z, T.r * k + W * 0.03); t(F.village.name, F.village.x, F.village.z, F.village.r * k * 0.75 + W * 0.02); t(F.arena, A.x, A.z, -A.r * k * 0.75); t(F.cave.name, F.cave.x, F.cave.z, W * 0.032, 0.85); const seen = new Set<string>(); for (const p of F.places ?? []) if (!seen.has(p.name)) { seen.add(p.name); t(p.name, p.x, p.z, W * 0.035, 0.85); } }
  c.strokeStyle = 'rgba(90,56,22,.8)'; c.lineWidth = W * 0.004; c.strokeRect(W * 0.018, W * 0.018, W - W * 0.036, H - W * 0.036);
  for (const p of pins) { const h = W * (p.big ? 0.042 : 0.024), x = X(p.x), y = Y(p.z); c.fillStyle = 'rgba(40,20,5,.35)'; c.beginPath(); c.ellipse(x, y, h * 0.5, h * 0.2, 0, 0, 7); c.fill(); c.fillStyle = p.color; c.strokeStyle = '#3a1a10'; c.lineWidth = W * 0.003; c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x - h * 0.75, y - h * 0.8, x - h * 0.55, y - h * 1.7, x, y - h * 1.7); c.bezierCurveTo(x + h * 0.55, y - h * 1.7, x + h * 0.75, y - h * 0.8, x, y); c.fill(); c.stroke(); c.fillStyle = '#fff4dc'; c.beginPath(); c.arc(x, y - h * 1.08, h * 0.24, 0, 7); c.fill(); }
}
