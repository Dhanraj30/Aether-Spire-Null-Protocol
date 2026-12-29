import { Input } from '../src/input/input';
import type { Intent } from '../src/core/types';
const cv = document.getElementById('game') as HTMLCanvasElement; cv.width = innerWidth; cv.height = innerHeight;
const c = cv.getContext('2d')!, W = cv.width, H = cv.height;
// stand-in scene: bright sunset sky above mid-tone paving, the two backgrounds the trail must read against
const sky = c.createLinearGradient(0, 0, 0, H * 0.55); sky.addColorStop(0, '#7d7488'); sky.addColorStop(0.6, '#f0b277'); sky.addColorStop(1, '#ffe2a8');
c.fillStyle = sky; c.fillRect(0, 0, W, H); c.fillStyle = '#a98f74'; c.fillRect(0, H * 0.55, W, H);
for (let j = 0; j < 9; j++) for (let i = -10; i < 26; i++) { const y = H * 0.55 + j * j * 5, h = 10 + j * 9; c.fillStyle = `hsl(${28 + (i * 7 + j * 3) % 9},22%,${48 + (i * 13 + j * 5) % 11}%)`; c.fillRect(i * (40 + j * 14) + (j % 2) * 20, y, 38 + j * 14, h); }
const log: Intent[] = [], stamps: number[] = [];
const el = document.getElementById('log')!;
const input = new Input(cv, { onIntent(i) { log.push(i); stamps.push(performance.now()); el.textContent = log.slice(-6).map((x) => JSON.stringify(x)).join('\n'); } });
const total = { x: 0, y: 0, look: 0, sprint: false };
(function loop() { const a = input.axes(); total.x = a.x; total.y = a.y; total.sprint = a.sprint; total.look += a.look; requestAnimationFrame(loop); })();
Object.assign(window, { input, log, stamps, total, __ready: true });
