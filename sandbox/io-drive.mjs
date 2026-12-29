// node sandbox/io-drive.mjs : drives real pointer, wheel, key and touch events through src/input/input.ts
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=metal', '--enable-gpu'] });
let fail = 0; const ok = (name, v, extra = '') => { if (!v) fail++; console.log(v ? 'ok  ' : 'FAIL', name, extra); };
const errors = [];
const open = async (o = {}) => { const c = await b.newContext({ viewport: { width: 1344, height: 756 }, ...o }); const p = await c.newPage(); await p.routeWebSocket(/.*/, () => {}); p.on('pageerror', (e) => errors.push(e.message)); await p.goto('http://localhost:5172/sandbox/io-input.html'); await p.waitForFunction('window.__ready'); return p; };
const p = await open();
const take = async () => p.evaluate(() => { const l = log.splice(0); stamps.length = 0; return l; });
const path = async (pts, steps = 8, hold = 0) => {
  await p.mouse.move(...pts[0]); await p.mouse.down();
  for (let i = 1; i < pts.length; i++) for (let k = 1; k <= steps; k++) await p.mouse.move(pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k / steps + Math.random() * 3 - 1.5, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k / steps + Math.random() * 3 - 1.5);
  if (hold) await p.waitForTimeout(hold);
  await p.mouse.up();
};
const shot = (n) => p.screenshot({ path: `shots/io-${n}.png` });
const burst = async (n, times) => { let t = 0; for (const x of times) { await p.waitForTimeout(Math.max(0, x - t)); t = x; await shot(`${n}-${x}`); } };
const circle = (x, y, r, a0 = -1.5) => Array.from({ length: 26 }, (_, i) => [x + Math.cos(a0 + i / 25 * 6.4) * r, y + Math.sin(a0 + i / 25 * 6.4) * r]);

// screenshots of each stage
await p.mouse.move(420, 520); await p.mouse.down();
for (let i = 1; i <= 24; i++) await p.mouse.move(420 + i * 20, 520 - i * 13 - Math.sin(i / 24 * 3.14) * 30);
await shot('draw'); await p.mouse.up(); await burst('slash', [0, 90]);
ok('slash', (await take())[0]?.shape === 'slash'); await p.waitForTimeout(700);
await path([[480, 230], [860, 235], [500, 540], [880, 535]]); await burst('zed', [0, 160]);
ok('zed', (await take())[0]?.shape === 'zed'); await p.waitForTimeout(700);
await path(circle(672, 380, 150), 2); await burst('circle', [0]);
ok('circle', (await take())[0]?.shape === 'circle'); await p.waitForTimeout(700);
await path([[500, 400], [900, 405]]); ok('flat line is basic', (await take())[0]?.shape === 'basic');
await p.waitForTimeout(600); ok('overlay sleeps when idle', await p.evaluate(() => document.querySelectorAll('canvas')[1].style.display === 'none' && document.querySelectorAll('canvas')[1].width === 1));

// cross and its timing
await path([[500, 250], [800, 520]]); ok('slash is instant while cross is locked', (await take()).length === 1);
await p.evaluate(() => input.setCrossEnabled(true)); await p.waitForTimeout(500);
await path([[500, 230], [820, 540]]); await path([[820, 230], [500, 540]]); await burst('cross', [0, 200]);
let l = await take(); ok('cross', l.length === 1 && l[0].shape === 'cross', JSON.stringify(l)); await p.waitForTimeout(700);
await path([[500, 250], [800, 520]]); const t0 = await p.evaluate(() => performance.now()); await p.waitForFunction(() => stamps.length > 0);
const lag = await p.evaluate((t) => stamps[0] - t, t0); ok('lone slash releases when the pointer rests', lag < 230, lag.toFixed(0) + ' ms'); await take();

// buttons and fields never draw
await p.mouse.move(1290, 710); await p.mouse.down(); await p.mouse.move(900, 400, { steps: 5 }); await p.mouse.up(); ok('press starting on a button does not draw', (await take()).length === 0);
await p.click('#field'); await p.keyboard.type('wasd 123 e'); ok('typing is ignored', (await take()).length === 0); await p.evaluate(() => document.activeElement.blur());
// keys
await p.keyboard.down('a'); await p.keyboard.down('w'); await p.keyboard.down('Shift'); await p.keyboard.press('Space'); await p.waitForTimeout(60);
let a = await p.evaluate(() => ({ ...total })); l = await take(); ok('dodge follows A', l[0]?.type === 'dodge' && l[0].dir === -1); ok('diagonal movement normalised, sprinting', a.sprint && Math.abs(Math.hypot(a.x, a.y) - 1) < 1e-6 && a.x < 0 && a.y > 0);
await p.evaluate(() => window.dispatchEvent(new Event('blur'))); await p.waitForTimeout(60); a = await p.evaluate(() => ({ ...total })); ok('blur clears held keys', !a.x && !a.y && !a.sprint);
for (const k of ['a', 'w', 'Shift']) await p.keyboard.up(k);
for (const [k, want] of [['1', 'switch'], ['r', 'switch'], ['2', 'heal'], ['h', 'heal'], ['3', 'burst'], ['f', 'burst']]) { await p.keyboard.press(k); ok('key ' + k, (await take())[0]?.command === want); }
for (const [k, want] of [['e', 'interact'], ['Tab', 'menu'], ['l', 'lock'], ['t', 'warp']]) { await p.keyboard.press(k); ok('key ' + k, (await take())[0]?.type === want); }
for (const [k, want] of [['j', 'slash'], ['k', 'zed'], ['i', 'circle'], ['o', 'cross']]) { await p.keyboard.press(k); ok('key ' + k, (await take())[0]?.shape === want); }
await p.mouse.click(600, 400, { button: 'middle' }); ok('middle click locks', (await take())[0]?.type === 'lock');
await p.mouse.click(600, 400); ok('click is a basic cut', (await take())[0]?.shape === 'basic');
await p.focus('#hud'); await p.evaluate(() => { window.clicks = 0; hud.onclick = () => clicks++; }); await p.keyboard.press('Space'); ok('Space dodges instead of re-pressing a focused button', (await take())[0]?.type === 'dodge' && !(await p.evaluate(() => clicks)));
// camera
const look = async (f) => { await p.evaluate(() => { total.look = 0; }); await f(); await p.waitForTimeout(80); return p.evaluate(() => total.look); };
ok('C turns right', await look(async () => { await p.keyboard.down('c'); await p.waitForTimeout(200); await p.keyboard.up('c'); }) > 0.3);
ok('right-drag turns', Math.abs(await look(async () => { await p.mouse.move(500, 300); await p.mouse.down({ button: 'right' }); await p.mouse.move(600, 300, { steps: 5 }); await p.mouse.up({ button: 'right' }); }) - 0.52) < 0.02);
ok('two-finger scroll turns', await look(() => p.mouse.wheel(100, 5)) > 0.3); ok('vertical scroll does not', await look(() => p.mouse.wheel(10, 100)) === 0);
ok('nothing drawn by camera moves', (await take()).length === 0);
await p.evaluate(() => input.setEnabled(false)); await p.keyboard.press('1'); await path([[500, 250], [800, 520]]); ok('disabled input is silent', (await take()).length === 0);

// touch
const q = await open({ hasTouch: true }); const cdp = await q.context().newCDPSession(q);
const T = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
const swipe = async (pts) => { await T('touchStart', ...pts[0]); for (const s of pts.slice(1)) await T('touchMove', ...s); await T('touchEnd'); };
const tl = () => q.evaluate(() => log.splice(0));
await swipe([[600, 10], [600, 60], [600, 140]]); ok('touch: swipe from the top edge opens the menu', (await tl())[0]?.type === 'menu');
await swipe([[1200, 400]]); await q.waitForTimeout(40); ok('touch: side tap strafes', await q.evaluate(() => total.x) === 1);
await swipe([[1200, 400]]); l = await tl(); ok('touch: double tap dodges', l[0]?.type === 'dodge' && l[0].dir === 1, JSON.stringify(l));
await swipe(Array.from({ length: 12 }, (_, i) => [400 + i * 25, 250 + i * 22])); ok('touch: drag draws', (await tl())[0]?.shape === 'slash');
ok('no page errors', !errors.length, errors.join(' | ')); console.log(fail ? `${fail} FAILED` : 'all passed'); await b.close();
