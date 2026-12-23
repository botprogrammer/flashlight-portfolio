import { expect, test } from '@playwright/test';
import { beam, brightness, centreOf, roomReady, state, watchErrors } from './helpers.ts';

const TITLES = { poster: 'Royal Brothers', monitor: 'Trade Replay', chess: 'Checkmate 3D', drawer: 'Resume' } as const;
const NO_RELAY = 'http://localhost:4174';

test('mouse mode: beam, all four discoveries, secret, ending and lights off, with no console errors', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Just show me the resume' })).toBeVisible();
  await roomReady(page);
  await page.waitForTimeout(1500);
  const wall = { x: 620, y: 250 };
  const before = await brightness(page, wall.x, wall.y);
  await page.mouse.move(wall.x - 40, wall.y); await page.mouse.move(wall.x, wall.y);
  await expect.poll(() => brightness(page, wall.x, wall.y)).toBeGreaterThan(before + 90);
  expect(await brightness(page, 1330, 760)).toBeLessThan(40); // away from the beam it stays dark

  for (const [i, id] of (Object.keys(TITLES) as (keyof typeof TITLES)[]).entries()) {
    const c = await centreOf(page, id);
    await page.mouse.move(c.x, c.y, { steps: 3 });
    await expect(page.locator('.caption h2')).toHaveText(TITLES[id]);
    await expect(page.locator('.dots i.on')).toHaveCount(i + 1);
    await expect(page.locator('[aria-live=polite]')).toContainText(`${i + 1} of 4 found`);
    if (id === 'poster' || id === 'monitor') await expect(page.locator('.caption a')).toHaveCount(0); // empty links stay hidden
    if (id === 'chess') await expect(page.locator('.caption a')).toHaveAttribute('href', 'https://checkmate3d.onrender.com/');
    if (id === 'monitor') {
      const s = await centreOf(page, 'secret');
      await page.mouse.move(s.x, s.y, { steps: 3 });
      await expect(page.locator('.caption')).toHaveText('You’re curious. We’d get along.');
      await expect(page.locator('.dots i.on')).toHaveCount(2); // the secret does not count
    }
  }
  await expect(page.getByRole('heading', { name: 'Pranav Goswami' })).toBeVisible();
  for (const [name, href] of [['Email', 'mailto:p03goswami@gmail.com'], ['GitHub', 'https://github.com/botprogrammer'], ['LinkedIn', 'https://linkedin.com/in/p03goswami'], ['Resume', '/resume']] as const) {
    await expect(page.locator('.credits').getByRole('link', { name })).toHaveAttribute('href', href);
  }
  expect(await brightness(page, 1330, 200)).toBeGreaterThan(90); // the far wall is lit now
  await page.getByRole('button', { name: 'Switch the lights off' }).click();
  expect(await state(page)).toMatchObject({ phase: 'dark', found: [] });
  const c = await centreOf(page, 'chess');
  await page.mouse.move(c.x, c.y, { steps: 3 });
  await expect(page.locator('.caption h2')).toHaveText('Checkmate 3D');
  expect(errors).toEqual([]);
});

test('keyboard mode: arrows move the light, Tab visits all four, Enter opens the link', async ({ page, context }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await roomReady(page);
  await page.keyboard.down('ArrowRight');
  await expect.poll(async () => (await beam(page)).x).toBeGreaterThan(0.2);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.down('ArrowUp');
  await expect.poll(async () => (await beam(page)).y).toBeGreaterThan(0.2);
  await page.keyboard.up('ArrowUp');

  await page.keyboard.press('Tab'); // the resume link comes first
  await expect(page.getByRole('link', { name: 'Just show me the resume' })).toBeFocused();
  for (const id of ['poster', 'monitor', 'chess'] as const) {
    await page.keyboard.press('Tab');
    await expect(page.locator(`.hotspot[data-id=${id}]`)).toBeFocused();
    await expect(page.locator('.caption h2')).toHaveText(TITLES[id]);
  }
  await context.route('https://checkmate3d.onrender.com/**', (r) => r.fulfill({ body: 'ok' }));
  const opened = context.waitForEvent('page');
  await page.keyboard.press('Enter');
  expect((await opened).url()).toBe('https://checkmate3d.onrender.com/');
  await page.bringToFront();
  await page.keyboard.press('Tab');
  await expect(page.locator('.caption h2')).toHaveText('Resume');
  await expect(page.getByRole('heading', { name: 'Pranav Goswami' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('touch mode: dragging a finger finds things, with no QR code', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const errors = watchErrors(page);
  await page.goto('/');
  await expect(page.getByText('Drag a finger to look around')).toBeVisible();
  await roomReady(page);
  await page.waitForTimeout(1500);
  expect((await state(page)).moved).toBe(false); // nothing happens until a finger lands
  const cdp = await context.newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  for (const id of ['poster', 'chess', 'monitor', 'drawer'] as const) {
    const c = await centreOf(page, id);
    await touch('touchStart', 195, 500);
    for (let k = 1; k <= 8; k++) await touch('touchMove', 195 + ((c.x - 195) * k) / 8, 500 + ((c.y + 56 - 500) * k) / 8);
    await expect(page.locator('.caption h2')).toHaveText(TITLES[id]);
    await touch('touchEnd');
  }
  await expect(page.locator('.code')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Pranav Goswami' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  expect(errors).toEqual([]);
});

test('no relay address: the whole site works with the mouse', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(NO_RELAY);
  await expect(page.getByText('Move your mouse to look around')).toBeVisible();
  await roomReady(page);
  for (const id of ['drawer', 'chess', 'monitor', 'poster'] as const) {
    const c = await centreOf(page, id);
    await page.mouse.move(c.x, c.y, { steps: 3 });
    await expect(page.locator('.caption h2')).toHaveText(TITLES[id]);
  }
  await expect(page.getByRole('heading', { name: 'Pranav Goswami' })).toBeVisible();
  await expect(page.locator('.code')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('relay switched off: no QR code appears and the mouse still finds things', async ({ page }) => {
  await page.route('http://localhost:8787/**', (r) => r.abort('connectionrefused'));
  const crashes: string[] = [];
  page.on('pageerror', (e) => crashes.push(String(e)));
  await page.goto('/');
  await roomReady(page);
  await expect(page.getByText('Move your mouse to look around')).toBeVisible();
  const c = await centreOf(page, 'chess');
  await page.mouse.move(c.x, c.y, { steps: 3 });
  await expect(page.locator('.caption h2')).toHaveText('Checkmate 3D');
  await expect(page.locator('.code')).toHaveCount(0);
  expect((await state(page)).link).toBe('waking');
  expect(crashes).toEqual([]);
});

test('/resume works with JavaScript disabled and shows no phone number', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/resume');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pranav Goswami');
  for (const t of ['Tekion', 'Royal Brothers', 'Trade Replay', 'Checkmate 3D']) await expect(page.getByRole('heading', { name: t, exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'p03goswami@gmail.com' })).toBeVisible();
  await expect(page.locator('#no-3d')).toBeHidden();
  expect(await page.locator('script').count()).toBe(0);
  expect(await page.locator('body').innerText()).not.toMatch(/\+?\d[\d\s-]{8,}/);
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'The resume does not.' })).toBeVisible();
});

test('without WebGL the visitor lands on the plain page with a friendly line', async ({ page }) => {
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  await page.goto('/');
  await expect(page).toHaveURL(/\/resume#no-3d$/);
  await expect(page.getByText('This browser can’t show the 3D room')).toBeVisible();
});

test('reduced motion: no dust, and still a complete journey', async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1000, height: 640 } })).newPage();
  await page.goto('/');
  await roomReady(page);
  expect(await page.evaluate(() => (window.flashlight.room as unknown as { dust: { points: { visible: boolean } } }).dust.points.visible)).toBe(false);
  for (const id of ['poster', 'monitor', 'chess', 'drawer'] as const) {
    const c = await centreOf(page, id);
    await page.mouse.move(c.x, c.y, { steps: 3 });
    await expect(page.locator('.caption h2')).toHaveText(TITLES[id]);
  }
  await expect(page.getByRole('heading', { name: 'Pranav Goswami' })).toBeVisible();
});
