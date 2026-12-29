// node tools/tour.mjs <url> <outPrefix> '[["name",x,y,z,yawDeg,pitchDeg],...]'   One page, many camera spots (sandbox pages with window.cam).
import { chromium } from 'playwright';
const [url, out, spots] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1344, height: 756 } });
p.on('console', (m) => { if (m.type() === 'error') console.log('[error]', m.text().slice(0, 900)); });
p.on('pageerror', (e) => console.log('[pageerror]', e.stack?.slice(0, 1200)));
try {
  await p.goto(url); await p.waitForFunction('window.__ready === true', null, { timeout: 60000 });
  console.log(JSON.stringify(await p.evaluate('window.info?.()')));
  for (const [n, x, y, z, yaw, pitch] of JSON.parse(spots)) {
    await p.evaluate(([x, y, z, yaw, pitch]) => { cam.position.set(x, y + (w.height?.(x, z) ?? 0), z); cam.rotation.set(pitch * Math.PI / 180, yaw * Math.PI / 180, 0); stage.sun.position.set(x + 40, 50, z + 46); }, [x, y, z, yaw, pitch]);
    await p.waitForTimeout(500); await p.screenshot({ path: `${out}${n}.png` });
    console.log(n, 'draws', await p.evaluate('window.__draws()'));
  }
} finally { await b.close(); }
