// Screens that need the relay: the code, pairing, the phone's torch. Also renders public/share.jpg from the real room.
// Usage: node tools/screens.mjs <folder>, with the relay on 8787 and the site on 4173.
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const site = 'http://localhost:4173', out = process.argv[2];
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const pin = (page) => page.evaluate(() => { const { room } = window.flashlight; room.quality.frame = () => false; room.quality.level = 3; room.applyQuality(); room.resize(); });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(site);
await page.waitForFunction(() => window.flashlight, null, { timeout: 90000 });
await pin(page);
await page.waitForSelector('.code'); await page.waitForTimeout(4000);
await page.screenshot({ path: `${out}/code.png` });
const url = await page.locator('.code').getAttribute('data-url');
await page.mouse.move(500, 300); await page.mouse.move(560, 300); await page.waitForTimeout(3500);
await page.screenshot({ path: `${out}/code-aside.png` });
const phone = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, permissions: ['accelerometer', 'gyroscope'] })).newPage();
await phone.goto(url); await phone.waitForSelector('#on:not([disabled])');
await phone.screenshot({ path: `${out}/torch-ready.png` });
await phone.evaluate(() => setInterval(() => dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: 90, gamma: 0 })), 16));
await phone.click('#on'); await phone.waitForTimeout(900);
await phone.screenshot({ path: `${out}/torch-on.png` });
await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}/paired.png` });
await phone.close(); await page.close();
const plain = await browser.newPage({ viewport: { width: 1000, height: 900 } });
await plain.goto(`${site}/resume`); await plain.screenshot({ path: `${out}/resume.png` });

const share = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await share.goto(site); await share.waitForFunction(() => window.flashlight, null, { timeout: 90000 });
await pin(share); await share.addStyleTag({ content: '#ui, #ring { display: none }' });
await share.mouse.move(500, 200); await share.mouse.move(520, 215); await share.waitForTimeout(6000);
await share.screenshot({ path: 'apps/web/public/share.jpg', type: 'jpeg', quality: 86 });
await browser.close();
