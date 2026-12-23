import { REACH, clamp, isToken, type JoinError } from '@flashlight/shared';
import { PhoneLink, type PhoneState } from '../link/phone.ts';
import { relayUrl } from '../link/relay.ts';
import { askForMotion, watchMotion } from './motion.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const torch = $('torch'), status = $('status'), line = $('line');
const onButton = $<HTMLButtonElement>('on'), centreButton = $('centre'), offButton = $('off'), home = $('home');

const REFUSED: Record<JoinError, [string, string]> = {
  'room-full': ['Already in use', 'Another phone is holding this flashlight. Reload the page on the laptop for a new code.'],
  'room-not-found': ['This code has expired', 'Reload the page on the laptop and scan the new code.'],
  'rate-limited': ['Too many tries', 'Wait a few minutes, then scan the code again.'],
  'bad-request': ['That code did not work', 'Reload the page on the laptop and scan the new code.'],
};

let link: PhoneLink | null = null;
let motion: ReturnType<typeof watchMotion> | null = null;
let mode: 'off' | 'motion' | 'touch' = 'off';
const pad = { yaw: 0, pitch: 0 };

function setMode(next: typeof mode) {
  mode = next;
  torch.dataset.mode = next;
  const lit = next !== 'off';
  onButton.hidden = lit;
  centreButton.hidden = offButton.hidden = !lit;
  line.textContent = !lit ? '' : next === 'touch'
    ? 'No motion here, so this screen is a touchpad. Drag to move the light.'
    : 'Point the back of your phone at the laptop, then look around.';
}

function giveUp(title: string, detail: string) {
  motion?.stop(); motion = null;
  setMode('off');
  status.textContent = title; line.textContent = detail;
  onButton.hidden = true; home.hidden = false;
}

function show(state: PhoneState) {
  if (state.kind === 'refused') return giveUp(...REFUSED[state.reason]);
  onButton.disabled = state.kind !== 'ready';
  status.textContent = state.kind === 'ready' ? (mode === 'off' ? 'Connected. Ready when you are.' : 'Connected')
    : state.kind === 'alone' ? 'Waiting for the laptop…' : 'Reconnecting…';
}

function recentre() {
  if (mode === 'off') return;
  pad.yaw = pad.pitch = 0;
  link?.recentre();
  if (mode === 'motion') motion?.recentre(); else link?.aim(0, 0);
}

function fallBackToTouch() { motion = null; setMode('touch'); link?.aim(pad.yaw, pad.pitch); }

async function turnOn() {
  onButton.disabled = true;
  void keepAwake();
  const allowed = await askForMotion();
  onButton.disabled = false;
  link?.aim(0, 0);
  if (allowed) {
    setMode('motion');
    motion = watchMotion((yaw, pitch) => link?.aim(yaw, pitch), fallBackToTouch);
  } else fallBackToTouch();
  link?.setLight(true);
  status.textContent = 'Connected';
}

function turnOff() {
  motion?.stop(); motion = null;
  link?.setLight(false);
  setMode('off');
  status.textContent = 'Connected. Ready when you are.';
}

let lock: WakeLockSentinel | null = null;
async function keepAwake() {
  try { lock = await navigator.wakeLock?.request('screen') ?? null; } catch { lock = null; }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && mode !== 'off' && (!lock || lock.released)) void keepAwake(); });

// Touchpad drag, and double-tap anywhere to re-centre.
let drag: { x: number; y: number; far: number } | null = null;
let lastTap = { t: -Infinity, x: 0, y: 0 };
torch.addEventListener('pointerdown', (e) => { if (e.isPrimary) drag = { x: e.clientX, y: e.clientY, far: 0 }; });
addEventListener('pointermove', (e) => {
  if (!drag || !e.isPrimary) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  drag = { x: e.clientX, y: e.clientY, far: drag.far + Math.hypot(dx, dy) };
  if (mode !== 'touch') return;
  const perPixel = (REACH.yaw * 2.4) / Math.min(innerWidth, 600);
  pad.yaw = clamp(pad.yaw + dx * perPixel, -REACH.yaw * 1.2, REACH.yaw * 1.2);
  pad.pitch = clamp(pad.pitch - dy * perPixel * 0.7, -REACH.pitch * 1.2, REACH.pitch * 1.2);
  link?.aim(pad.yaw, pad.pitch);
});
addEventListener('pointerup', (e) => {
  const still = drag && drag.far < 12;
  drag = null;
  if (!still || (e.target as Element).closest('button, a')) return;
  const again = e.timeStamp - lastTap.t < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 40;
  lastTap = again ? { t: -Infinity, x: 0, y: 0 } : { t: e.timeStamp, x: e.clientX, y: e.clientY };
  if (again) recentre();
});
addEventListener('pointercancel', () => { drag = null; });

onButton.addEventListener('click', () => void turnOn());
centreButton.addEventListener('click', recentre);
offButton.addEventListener('click', turnOff);

const token = location.hash.slice(1);
if (!relayUrl) giveUp('Not switched on yet', 'The phone flashlight is not available right now.');
else if (!isToken(token)) giveUp('No code found', 'Open the site on a laptop and scan the code with this phone.');
else {
  link = new PhoneLink(token, {
    state: show,
    message: () => { try { navigator.vibrate?.(35); } catch { /* never depended on */ } },
  });
}
// Scanning a new code in the same tab only changes the hash.
addEventListener('hashchange', () => location.reload());
