// Takes the review screenshots. Usage: node tools/shots.mjs <url> <folder> [names…]
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const [url, out, ...only] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const sizes = { laptop: { viewport: { width: 1440, height: 900 } }, phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } };

for (const [size, options] of Object.entries(sizes)) {
  if (only.length && !only.some((n) => n.startsWith(size))) continue;
  const want = (n) => !only.length || only.includes(size) || only.includes(`${size}-${n}`);
  const page = await browser.newPage({ ...options, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') console.log('console error:', m.text()); });
  page.on('pageerror', (e) => console.log('page error:', e));
  await page.goto(url);
  await page.waitForFunction(() => window.flashlight, null, { timeout: 120000 });
  // Show what an ordinary laptop or phone draws, not what this machine falls back to.
  await page.evaluate(() => { const { room } = window.flashlight; room.quality.frame = () => false; room.quality.level = 3; room.applyQuality(); room.resize(); });
  const shot = async (n) => { if (want(n)) await page.screenshot({ path: `${out}/${size}-${n}.png` }); };
  // Point through the real input path, then wait for the beam to settle.
  const point = async (x, y, wait = 1500) => {
    if (size === 'laptop') await page.mouse.move(x, y, { steps: 2 });
    else await page.locator('#room').dispatchEvent('pointerdown', { clientX: x, clientY: y, isPrimary: true, pointerType: 'touch', bubbles: true });
    await page.waitForTimeout(wait);
  };
  const at = (id) => page.evaluate((i) => { const r = window.flashlight.state().rects[i]; return [r.x + r.w / 2, r.y + r.h / 2]; }, id);
  const find = async (id) => { await point(...(await at(id)), 200); await page.waitForFunction((i) => window.flashlight.state().found.includes(i) || (i === 'secret' && window.flashlight.state().secret), id, { timeout: 60000 }); await page.waitForTimeout(4500); };
  await page.waitForTimeout(6000);
  await shot('1-dark');
  const { width: w, height: h } = options.viewport;
  await point(w * 0.42, h * 0.36, 2500); await shot('2-beam');
  await find('poster'); await shot('3-poster');
  await find('monitor'); await shot('4-half');
  await find('secret'); await shot('5-secret');
  await find('chess'); await shot('6-chess');
  await find('drawer'); await shot('7-drawer');
  await page.waitForFunction(() => window.flashlight.state().phase === 'lit', null, { timeout: 90000 });
  await point(w * 0.5, h * 0.12, 3500); await shot('8-lit');
  console.log(size, await page.evaluate(() => JSON.stringify(window.flashlight.room.stats)));
  await page.close();
}
await browser.close();
