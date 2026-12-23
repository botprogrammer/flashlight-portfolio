import { Aim } from './aim.ts';
import { LaptopLink } from './link/laptop.ts';
import { qrPath } from './link/qr.ts';

const $ = (id: string) => document.getElementById(id)!;
const dot = $('dot');
const aim = new Aim();
const trips: number[] = [];
const median = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1]!;

const SAY = {
  off: 'No relay address is set. Add VITE_RELAY_URL and build again.', waking: 'Waking the relay…',
  ready: 'Scan this with your phone.', joined: 'Now tap “Turn on flashlight”.', lit: '', lost: 'The phone dropped. Waiting for it to return…',
};
const link = new LaptopLink((import.meta.env.VITE_RELAY_URL ?? '').replace(/\/+$/, ''), {
  state(state, url) {
    $('pair').hidden = state === 'lit';
    $('pair').style.display = state === 'lit' ? 'none' : '';
    $('say').textContent = SAY[state];
    $('qr').innerHTML = '';
    if (state === 'ready' || state === 'lost') {
      const { path, size } = qrPath(url);
      $('qr').innerHTML = `<svg viewBox="-4 -4 ${size + 8} ${size + 8}" data-url="${url}"><path d="${path}"/></svg>`;
    }
    if (state === 'lost') aim.phoneGone();
  },
  aim: (m) => aim.phone(m),
  recentre: () => aim.phoneRecentred(),
  roundTrip(ms) { trips.push(ms); if (trips.length > 15) trips.shift(); },
});
if (!import.meta.env.VITE_RELAY_URL) $('say').textContent = SAY.off;
void link.start();

let last = performance.now(), frames = 0;
function frame(now: number) {
  aim.step(Math.min((now - last) / 1000, 0.1));
  last = now;
  frames++;
  dot.style.transform = `translate3d(${(aim.x * innerWidth) / 2}px, ${(-aim.y * innerHeight) / 2}px, 0)`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

let since = performance.now();
setInterval(() => {
  const s = (performance.now() - since) / 1000;
  since = performance.now();
  $('ups').textContent = (aim.updates / s).toFixed(0);
  $('fps').textContent = (frames / s).toFixed(0);
  $('rtt').textContent = trips.length ? `${median(trips).toFixed(1)} ms` : 'waiting';
  aim.updates = 0;
  frames = 0;
  link.probe();
}, 1000);
