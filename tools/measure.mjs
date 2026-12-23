// Measures frame times and local relay delay, and names the machine. Needs the relay on 8787 and the site on 4173.
import { cpus, platform, release } from 'node:os';
import { chromium } from '@playwright/test';
import { io } from 'socket.io-client';

const stats = (a) => { const s = [...a].sort((x, y) => x - y), at = (q) => s[Math.min(s.length - 1, Math.floor(s.length * q))].toFixed(2); return `median ${at(0.5)} ms, p95 ${at(0.95)} ms, max ${at(1)} ms (n=${s.length})`; };
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto('http://localhost:4173');
await page.waitForFunction(() => window.flashlight, null, { timeout: 90000 });
const gpu = await page.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'); return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL); });
console.log(`Machine: ${cpus().length} × ${cpus()[0].model}, ${platform()} ${release()}, Chromium ${browser.version()}`);
console.log(`Renderer: ${gpu}`);
await page.mouse.move(600, 300); await page.mouse.move(620, 300);
for (const [name, level] of [['full quality, 1440 × 900, 2048 shadows', 3], ['lowest quality, 1152 × 720, 512 shadows', 8]]) {
  const r = await page.evaluate(async (l) => {
    const { room } = window.flashlight; room.quality.frame = () => false; room.quality.level = l; room.applyQuality(); room.resize();
    const draw = room.render, cpu = []; let on = false;
    room.render = function (...a) { const t = performance.now(); draw.apply(this, a); if (on) cpu.push(performance.now() - t); };
    await new Promise((d) => setTimeout(d, 3000)); on = true;
    const gaps = []; let last = performance.now();
    await new Promise((done) => { const f = (t) => { gaps.push(t - last); last = t; if (gaps.length > 60) done(); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
    delete room.render; return { gaps: gaps.slice(1), cpu };
  }, level);
  console.log(`${name}\n  time between frames: ${stats(r.gaps)}\n  our own code per frame: ${stats(r.cpu)}`);
}
console.log('  scene:', JSON.stringify(await page.evaluate(() => window.flashlight.room.stats)));
await browser.close();

const open = () => new Promise((ok, no) => { const s = io('http://localhost:8787', { transports: ['websocket'], forceNew: true, extraHeaders: { origin: 'http://localhost:4173' } }); s.on('connect', () => ok(s)); s.on('connect_error', no); });
const laptop = await open(), phone = await open();
const { token } = await laptop.emitWithAck('room:create');
await phone.emitWithAck('room:join', { token });
const oneWay = [], round = [];
phone.on('msg', (m) => m.type === 'probe' && phone.emit('msg', { type: 'probe-ack', id: m.id }));
for (let i = 0; i < 300; i++) {
  let t = performance.now();
  await new Promise((d) => { laptop.once('msg', d); phone.emit('msg', { type: 'aim', yaw: 1, pitch: 1, t }); });
  oneWay.push(performance.now() - t);
  t = performance.now();
  await new Promise((d) => { laptop.once('msg', d); laptop.emit('msg', { type: 'probe', id: i }); });
  round.push(performance.now() - t);
  await new Promise((d) => setTimeout(d, 33));
}
console.log(`Relay on this machine\n  phone → relay → laptop: ${stats(oneWay)}\n  laptop → phone → laptop: ${stats(round)}`);
laptop.disconnect(); phone.disconnect();
