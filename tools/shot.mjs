// node tools/shot.mjs <url> <out.png> [--js "code"] [--wait ms] [--size 1344x756] [--n frames --every ms]
// Renders on the real GPU. Prints console errors and fps. The page sets window.__ready = true when loaded.
import { chromium } from 'playwright';
const [url, out, ...r] = process.argv.slice(2);
const opt = (k, d) => { const i = r.indexOf('--' + k); return i < 0 ? d : r[i + 1]; };
const [w, h] = opt('size', '1344x756').split('x').map(Number);
const b = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: w, height: h } });
p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(`[${m.type()}]`, m.text().slice(0, 1500)); });
p.on('pageerror', (e) => console.log('[pageerror]', e.stack?.slice(0, 1500)));
try {
  await p.goto(url); await p.waitForFunction('window.__ready === true', null, { timeout: 60000 });
  const js = opt('js'); if (js) console.log('js ->', JSON.stringify(await p.evaluate(js)));
  await p.waitForTimeout(+opt('wait', 800));
  const n = +opt('n', 1);
  for (let i = 0; i < n; i++) { await p.screenshot({ path: n > 1 ? out.replace('.png', `-${i}.png`) : out }); if (i < n - 1) await p.waitForTimeout(+opt('every', 120)); }
  const fps = await p.evaluate(() => new Promise((d) => { let c = 0; const t0 = performance.now(); const f = () => { c++; const t = performance.now() - t0; t > 1000 ? d(Math.round(c * 1000 / t)) : requestAnimationFrame(f); }; f(); }));
  console.log('fps', fps, 'draws', await p.evaluate(() => window.__draws?.() ?? 'n/a'));
} finally { await b.close(); }
