import { expect, test, type Page, type WebSocketRoute } from '@playwright/test';
import { beam, brightness, centreOf, lightPhone, openPhone, orient, roomReady, state, watchErrors } from './helpers.ts';

async function codeOn(page: Page) {
  await page.goto('/');
  await roomReady(page);
  const url = await page.locator('.code').getAttribute('data-url');
  expect(url).toMatch(/^http:\/\/localhost:4173\/torch#[\w-]{32}$/);
  return url!;
}

test('two windows: a simulated phone pairs, moves the beam, discovers, drops and hands back to the mouse', async ({ page, browser }) => {
  const errors = watchErrors(page);
  const url = await codeOn(page);
  await expect(page.getByText('Point your phone here.')).toBeVisible();
  const phone = await openPhone(browser, url);
  const phoneErrors = watchErrors(phone);
  await phone.evaluate(() => { const w = window as unknown as { buzz: number }; w.buzz = 0; Object.defineProperty(navigator, 'vibrate', { value: () => { w.buzz++; return true; } }); });
  await expect(page.getByText('Now tap “Turn on flashlight” on your phone')).toBeVisible();
  await page.waitForTimeout(1000);
  const dark = await brightness(page, 720, 260);

  await lightPhone(phone);
  await expect(page.locator('.notice')).toHaveText('Phone connected');
  await expect(page.locator('.code')).toHaveCount(0);
  await orient(phone, 0, 7); // a little above the centre, on bare wall
  await expect.poll(() => brightness(page, 720, 260)).toBeGreaterThan(dark + 60);
  expect((await beam(page)).source).toBe('phone');

  await orient(phone, -13, 0);
  await expect.poll(async () => (await beam(page)).x).toBeLessThan(-0.47);
  await orient(phone, 13, 0);
  await expect.poll(async () => (await beam(page)).x).toBeGreaterThan(0.47);

  // Re-centre: the direction it faces now becomes the middle.
  await phone.getByRole('button', { name: 'Re-centre' }).click();
  await expect.poll(async () => Math.abs((await beam(page)).x)).toBeLessThan(0.03);
  await orient(phone, 0, 0);
  await phone.locator('.lens').dblclick();
  await expect.poll(async () => Math.abs((await beam(page)).x)).toBeLessThan(0.03);

  // Hold the phone's light on the chess piece.
  const c = await centreOf(page, 'chess');
  await orient(phone, ((c.x / 1440) * 2 - 1) * 26, (1 - (c.y / 900) * 2) * 17);
  await expect(page.locator('.caption h2')).toHaveText('Checkmate 3D');
  // One buzz for each discovery. The beam also rested on the monitor while it was centred.
  const buzz = () => phone.evaluate(() => (window as unknown as { buzz: number }).buzz);
  await expect.poll(async () => (await buzz()) - (await state(page)).found.length).toBe(0);
  expect(await buzz()).toBeGreaterThan(0);

  // The mouse works while the phone is paired, then the phone leads again.
  await page.mouse.move(300, 300); await page.mouse.move(200, 300);
  await expect.poll(async () => (await beam(page)).source).toBe('pointer');
  await expect.poll(async () => (await beam(page)).source).toBe('phone');

  expect(phoneErrors).toEqual([]);
  await phone.close();
  await expect(page.locator('.notice')).toHaveText('Phone disconnected. Your mouse has the light again.');
  await page.mouse.move(700, 300); await page.mouse.move(360, 450);
  await expect.poll(async () => (await beam(page)).x).toBeLessThan(-0.47);
  expect((await beam(page)).source).toBe('pointer');
  await expect(page.locator('.code')).toBeVisible(); // it can be scanned again
  expect(errors).toEqual([]);
});

test('a dropped phone returns to the same room by itself, and a second phone is told why it cannot join', async ({ page, browser }) => {
  const url = await codeOn(page);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, permissions: ['accelerometer', 'gyroscope'] });
  const phone = await context.newPage();
  let wire: WebSocketRoute | null = null;
  await phone.routeWebSocket(/socket\.io/, (ws) => { ws.connectToServer(); wire = ws; });
  await phone.goto(url);
  await lightPhone(phone);
  await expect.poll(async () => (await state(page)).link).toBe('lit');

  const second = await openPhone(browser, url);
  await expect(second.locator('#status')).toHaveText('Already in use');
  await expect(second.getByRole('button', { name: 'Turn on flashlight' })).toBeHidden();

  await wire!.close();
  await expect.poll(async () => (await state(page)).link).toBe('lost');
  await expect.poll(async () => (await state(page)).link).toBe('lit'); // no taps needed
  await orient(phone, 13, 0);
  await expect.poll(async () => (await beam(page)).x).toBeGreaterThan(0.47);
});

test('motion refused: the phone becomes a touchpad', async ({ page, browser }) => {
  const url = await codeOn(page);
  const phone = await openPhone(browser, url, { motion: false });
  const button = phone.getByRole('button', { name: 'Turn on flashlight' });
  await expect(button).toBeEnabled();
  await button.click();
  await expect(phone.getByText('this screen is a touchpad')).toBeVisible();
  await expect.poll(async () => (await state(page)).link).toBe('lit');
  await phone.mouse.move(120, 300); await phone.mouse.down(); await phone.mouse.move(260, 300, { steps: 8 }); await phone.mouse.up();
  await expect.poll(async () => (await beam(page)).x).toBeGreaterThan(0.4);
});

test('an old or missing code gets a clear message', async ({ browser }) => {
  const phone = await openPhone(browser, `http://localhost:4173/torch#${'a'.repeat(32)}`);
  await expect(phone.locator('#status')).toHaveText('This code has expired');
  const lost = await openPhone(browser, 'http://localhost:4173/torch');
  await expect(lost.locator('#status')).toHaveText('No code found');
});
