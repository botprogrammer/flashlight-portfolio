import { expect, test } from '@playwright/test';
import { lightPhone, openPhone, orient, sweep, watchErrors } from './helpers.ts';

test('beam test: a simulated phone moves the circle smoothly', async ({ page, browser }) => {
  const errors = watchErrors(page);
  await page.goto('/beam-test');
  const url = await page.locator('#qr svg').getAttribute('data-url');
  expect(url).toMatch(/\/torch#[\w-]{32}$/);
  const phone = await openPhone(browser, url!);
  await lightPhone(phone);
  await expect(page.locator('#pair')).toBeHidden();

  const x = () => page.locator('#dot').evaluate((d) => new DOMMatrix(getComputedStyle(d).transform).e);
  await page.evaluate(() => {
    const w = window as unknown as { track: [number, number][] };
    w.track = [];
    const dot = document.getElementById('dot')!;
    const log = () => { w.track.push([performance.timeOrigin + performance.now(), new DOMMatrix(getComputedStyle(dot).transform).e]); requestAnimationFrame(log); };
    log();
  });
  await sweep(phone, [0, 0], [13, 0], 900); // half the reach: half way to the right edge
  await expect.poll(x).toBeGreaterThan(355);
  expect(await x()).toBeLessThan(365);

  const track = await page.evaluate(() => (window as unknown as { track: [number, number][] }).track);
  const moving = track.filter(([, v]) => v > 5 && v < 350);
  const steps = moving.slice(1).map(([, v], i) => v - moving[i]![1]);
  const gaps = moving.slice(1).map(([t], i) => t - moving[i]![0]);
  console.log(`frames while moving: ${moving.length}, biggest step ${Math.max(...steps).toFixed(1)} px, slowest frame ${Math.max(...gaps).toFixed(1)} ms`);
  expect(Math.min(...steps)).toBeGreaterThan(-0.5); // never goes backwards
  expect(Math.max(...steps)).toBeLessThan(60); // never leaps

  // Hold with a slightly shaky hand and read the live numbers.
  for (let i = 0; i < 90; i++) { await orient(phone, 13 + Math.sin(i * 1.7) * 0.1, Math.cos(i * 2.3) * 0.1); await phone.waitForTimeout(16); }
  const ups = Number(await page.locator('#ups').textContent());
  console.log(`updates per second ${ups}, round trip ${await page.locator('#rtt').textContent()}, fps ${await page.locator('#fps').textContent()}`);
  expect(ups).toBeGreaterThan(20); expect(ups).toBeLessThan(36);
  expect(errors).toEqual([]);
});
