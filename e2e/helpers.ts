import { expect, type Browser, type ConsoleMessage, type Page } from '@playwright/test';

/** Collects console errors and uncaught exceptions. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m: ConsoleMessage) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  return errors;
}

type Sensor = { pose: [number, number]; timer?: number };
type SensorWindow = Window & { sensor: Sensor };

/** Streams DeviceOrientationEvents at 60 a second, as a real sensor does, from an upright phone. */
const startSensor = (phone: Page) => phone.evaluate(() => {
  const w = window as unknown as SensorWindow;
  w.sensor = { pose: [0, 0] };
  w.sensor.timer = window.setInterval(() => {
    const [yaw, pitch] = w.sensor.pose;
    dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: (((360 - yaw) % 360) + 360) % 360, beta: 90 + pitch, gamma: 0 }));
  }, 16);
});

/** Turns the simulated phone to face `yaw`, tipped up by `pitch`, in degrees. */
export const orient = (phone: Page, yaw: number, pitch: number) =>
  phone.evaluate((pose) => { (window as unknown as SensorWindow).sensor.pose = pose; }, [yaw, pitch] as [number, number]);

/** Turns it smoothly from one pose to another. */
export const sweep = (phone: Page, from: [number, number], to: [number, number], ms: number) => phone.evaluate(([f, t, d]) => new Promise<void>((done) => {
  const w = window as unknown as SensorWindow;
  const start = performance.now();
  const id = setInterval(() => {
    const k = Math.min(1, (performance.now() - start) / d), e = k * k * (3 - 2 * k);
    w.sensor.pose = [f[0] + (t[0] - f[0]) * e, f[1] + (t[1] - f[1]) * e];
    if (k === 1) { clearInterval(id); done(); }
  }, 8);
}), [from, to, ms] as const);

export async function openPhone(browser: Browser, url: string, { motion = true } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, permissions: motion ? ['accelerometer', 'gyroscope'] : [] });
  const phone = await context.newPage();
  await phone.goto(url);
  return phone;
}

export async function lightPhone(phone: Page) {
  const button = phone.getByRole('button', { name: 'Turn on flashlight' });
  await expect(button).toBeEnabled();
  await startSensor(phone);
  await button.click();
  await expect(phone.locator('#torch')).toHaveAttribute('data-mode', 'motion');
}

type Hook = {
  aim: { x: number; y: number; source: string };
  state: () => { rects: Record<string, { x: number; y: number; w: number; h: number }>; found: string[]; phase: string; secret: boolean; moved: boolean; link: string };
  room: { stats: Record<string, unknown>; spot: { x: number; y: number; z: number } };
};
declare global { interface Window { flashlight: Hook } }

export const roomReady = (page: Page) => page.waitForFunction(() => window.flashlight, null, { timeout: 90_000 });
export const state = (page: Page) => page.evaluate(() => { const { found, phase, secret, moved, link } = window.flashlight.state(); return { found, phase, secret, moved, link }; });
export const beam = (page: Page) => page.evaluate(() => ({ x: window.flashlight.aim.x, y: window.flashlight.aim.y, source: window.flashlight.aim.source }));
export const centreOf = (page: Page, id: string) => page.evaluate((i) => { const r = window.flashlight.state().rects[i]!; return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; }, id);

/** Average brightness, 0 to 255, of real screen pixels around a point. */
export async function brightness(page: Page, x: number, y: number, size = 40): Promise<number> {
  const png = (await page.screenshot({ clip: { x: x - size / 2, y: y - size / 2, width: size, height: size } })).toString('base64');
  return page.evaluate(async (data) => {
    const img = new Image(); img.src = `data:image/png;base64,${data}`; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d')!; g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let sum = 0; for (let i = 0; i < d.length; i += 4) sum += (d[i]! + d[i + 1]! + d[i + 2]!) / 3;
    return sum / (d.length / 4);
  }, png);
}
