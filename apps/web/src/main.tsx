import { createRoot } from 'react-dom/client';
import type { ObjectId } from '@flashlight/shared';
import { Aim } from './aim.ts';
import type { Experience } from './experience.ts';
import { LaptopLink } from './link/laptop.ts';
import { get, notify, set } from './store.ts';
import { App } from './ui/App.tsx';

const canvas = document.querySelector<HTMLCanvasElement>('#room')!;
const ring = document.querySelector<SVGSVGElement>('#ring')!;
const resumeUrl = document.querySelector<HTMLAnchorElement>('a.resume')!.getAttribute('href')!;
const touch = matchMedia('(hover: none) and (pointer: coarse)').matches;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const aim = new Aim();
const keys = new Set<string>();
let experience: Experience | null = null;

function has3D() {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}
const goPlain = () => location.replace(`${resumeUrl}#no-3d`);

/** The first movement switches the torch on. */
function moved() { if (!get().moved) { if (experience) experience.strike(); else set({ moved: true }); } }

const toScreen = (x: number, y: number) => aim.point((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2);
/** Where the mouse was last seen. Browsers send a move on load, and after layout changes, that nobody made. */
let seen: { x: number; y: number } | null = null;
let finger: { lift: number } | null = null;
addEventListener('pointermove', (e) => {
  if (touch && e.pointerType === 'mouse') return;
  if (e.pointerType !== 'mouse') {
    if (!finger || !e.isPrimary) return;
    // Raise the light a little above the finger as it drags, so the hand does not hide it.
    finger.lift = Math.min(56, finger.lift + Math.hypot(e.movementX, e.movementY) * 0.35);
    toScreen(e.clientX, e.clientY - finger.lift);
    return;
  }
  const real = seen !== null && (seen.x !== e.clientX || seen.y !== e.clientY);
  seen = { x: e.clientX, y: e.clientY };
  if (!real) return;
  toScreen(e.clientX, e.clientY);
  moved();
});
canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'mouse') { if (!e.isPrimary) return; finger = { lift: 0 }; }
  toScreen(e.clientX, e.clientY);
  moved();
});
for (const end of ['pointerup', 'pointercancel']) addEventListener(end, () => { finger = null; });

addEventListener('keydown', (e) => {
  if (!e.key.startsWith('Arrow') || e.altKey || e.ctrlKey || e.metaKey) return;
  e.preventDefault();
  keys.add(e.key);
  moved();
});
addEventListener('keyup', (e) => keys.delete(e.key));
addEventListener('blur', () => keys.clear());

const link = new LaptopLink(touch ? '' : (import.meta.env.VITE_RELAY_URL ?? '').trim().replace(/\/+$/, ''), {
  state(state, torchUrl) {
    const before = get().link;
    set({ link: state, torchUrl });
    if (state === 'lit' && before !== 'lit') { experience?.strike(); set({ moved: true }); notify('Phone connected'); }
    if (before === 'lit' && state !== 'lit') {
      aim.phoneGone();
      notify(state === 'joined' ? 'Phone light is off. Your mouse has the light.' : 'Phone disconnected. Your mouse has the light again.');
    }
  },
  aim: (m) => aim.phone(m),
  recentre: () => aim.phoneRecentred(),
});

function focusObject(id: ObjectId) {
  const r = get().rects?.[id];
  if (!r) return;
  aim.goTo(((r.x + r.w / 2) / innerWidth) * 2 - 1, 1 - ((r.y + r.h / 2) / innerHeight) * 2);
  moved();
}

async function toggleSound() {
  const next = !get().sound;
  set({ sound: next });
  (await import('./sound.ts')).setSound(next);
}

if (!has3D()) goPlain();
else {
  createRoot(document.querySelector('#ui')!).render(
    <App resumeUrl={resumeUrl} touch={touch} focusObject={focusObject} toggleSound={() => void toggleSound()} lightsOff={() => experience?.lightsOff()} />,
  );
  void link.start();
  import('./experience.ts')
    .then(({ startExperience }) => startExperience({ aim, canvas, ring, keys, reducedMotion, onFound: (n) => link.found(n) }))
    .then((e) => {
      experience = e;
      // Read-only window for the tests and for measuring.
      Object.assign(window, { flashlight: { aim, room: e.room, state: get } });
    })
    .catch((error: unknown) => { console.error(error); goPlain(); });
}
