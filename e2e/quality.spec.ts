import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';
import { centreOf, lightPhone, openPhone, roomReady } from './helpers.ts';

test('the QR code on screen really decodes to the torch link, large and in the corner', async ({ page }) => {
  await page.goto('/');
  await roomReady(page);
  const code = page.locator('.code');
  const url = await code.getAttribute('data-url');
  const read = async () => { const png = PNG.sync.read(await code.screenshot()); return jsQR(new Uint8ClampedArray(png.data), png.width, png.height, { inversionAttempts: 'dontInvert' })?.data; };
  await page.waitForTimeout(1500);
  expect(await read()).toBe(url);
  await page.mouse.move(700, 200); await page.mouse.move(800, 200);
  await expect(page.locator('.invitation')).toHaveAttribute('data-aside', 'true');
  await page.waitForTimeout(500);
  expect(await read()).toBe(url);
});

test('no accessibility violations on any page, including caption contrast', async ({ page, browser }) => {
  const scan = async (p: typeof page) => (await new AxeBuilder({ page: p }).analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  await page.goto('/resume');
  expect(await scan(page)).toEqual([]);
  await page.goto('/');
  await roomReady(page);
  await page.waitForTimeout(2000);
  expect(await scan(page)).toEqual([]);
  const url = await page.locator('.code').getAttribute('data-url');
  const c = await centreOf(page, 'chess');
  await page.mouse.move(c.x, c.y, { steps: 3 });
  await expect(page.locator('.caption')).toBeVisible();
  await page.waitForTimeout(1000);
  expect(await scan(page)).toEqual([]);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, permissions: ['accelerometer', 'gyroscope'] });
  const phone = await context.newPage();
  await phone.goto(url!);
  await lightPhone(phone);
  await phone.waitForTimeout(600);
  expect(await scan(phone)).toEqual([]);
});

test('drawing pauses in a hidden tab, and a hint comes after 12 quiet seconds', async ({ page }) => {
  await page.goto('/');
  await roomReady(page);
  await page.mouse.move(700, 60); await page.mouse.move(720, 60);
  type Inside = { hintTo: string | null; renderer: { info: { render: { frame: number } } } };
  const inside = () => page.evaluate(() => { const r = window.flashlight.room as unknown as Inside; return { hint: r.hintTo, frame: r.renderer.info.render.frame }; });
  expect((await inside()).hint).toBeNull();
  await expect.poll(async () => (await inside()).hint).not.toBeNull();
  const hide = (hidden: boolean) => page.evaluate((h) => { Object.defineProperty(document, 'hidden', { value: h, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, hidden);
  await hide(true); await page.waitForTimeout(300);
  const a = (await inside()).frame; await page.waitForTimeout(1500);
  expect((await inside()).frame).toBe(a);
  await hide(false);
  await expect.poll(async () => (await inside()).frame).toBeGreaterThan(a);
});

test('dark screen, message and resume link are there before the 3D code arrives', async ({ page }) => {
  let release = () => {};
  const gate = new Promise<void>((r) => { release = r; });
  await page.route(/assets\/experience/, async (r) => { await gate; await r.continue(); });
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page.getByRole('link', { name: 'Just show me the resume' })).toBeVisible();
  await expect(page.locator('.line')).toBeVisible();
  expect(await page.evaluate(() => 'flashlight' in window)).toBe(false);
  release();
  await roomReady(page);
});

test('sound is off until asked for', async ({ page }) => {
  await page.goto('/');
  const button = page.getByRole('button', { name: /^Sound/ });
  await expect(button).toHaveText('Sound off');
  await button.click();
  await expect(button).toHaveText('Sound on');
  await expect(button).toHaveAttribute('aria-pressed', 'true');
});

test('the phone page works in landscape and turns off cleanly', async ({ page, browser }) => {
  await page.goto('/');
  await roomReady(page);
  const phone = await openPhone(browser, (await page.locator('.code').getAttribute('data-url'))!);
  await phone.setViewportSize({ width: 844, height: 390 });
  await lightPhone(phone);
  await expect(phone.getByRole('button', { name: 'Re-centre' })).toBeInViewport({ ratio: 1 });
  await expect(phone.getByRole('button', { name: 'Turn off' })).toBeInViewport({ ratio: 1 });
  await phone.getByRole('button', { name: 'Turn off' }).click();
  await expect(page.locator('.notice')).toHaveText('Phone light is off. Your mouse has the light.');
});
