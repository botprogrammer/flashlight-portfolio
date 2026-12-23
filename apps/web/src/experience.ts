import { OBJECT_IDS, type ObjectId } from '@flashlight/shared';
import type { Aim } from './aim.ts';
import { Hold, under } from './discovery.ts';
import { ENDING_SECONDS, ceilingLevel } from './room/ceiling.ts';
import type { HotId } from './room/objects.ts';
import { Room } from './room/room.ts';
import * as sound from './sound.ts';
import { get, set } from './store.ts';

const HINT_AFTER = 12, HINT_FOR = 6;
const CAPTION_LINGERS = 7;
const KEY_SPEED = 0.95;

export interface Experience {
  /** The phone's button was tapped: a beam hits the wall. */
  strike(): void;
  lightsOff(): void;
  room: Room;
}

export interface Options {
  aim: Aim;
  canvas: HTMLCanvasElement;
  ring: SVGSVGElement;
  keys: Set<string>;
  reducedMotion: boolean;
  onFound(count: number): void;
}

export async function startExperience({ aim, canvas, ring, keys, reducedMotion, onFound }: Options): Promise<Experience> {
  const room = new Room(canvas, reducedMotion);
  room.onLayout = () => set({ rects: { ...room.rects } });
  room.onLayout();
  await room.warmUp();

  const hold = new Hold();
  const arc = ring.querySelector<SVGCircleElement>('.fill')!;
  let sinceFound = 0, sinceCaption = 0, ending = -1, ringLevel = 0;
  /** An object whose caption has said its piece. It stays quiet until the light leaves it. */
  let quiet: HotId | null = null;
  let still = 0, lastX = 0, lastY = 0;

  function discover(id: HotId) {
    room.setAwake(id, true);
    sound.discovered(id);
    if (id === 'secret') { set({ secret: true, caption: id }); return; }
    const found: ObjectId[] = [...get().found, id];
    sinceFound = 0;
    set({ found, caption: id });
    onFound(found.length);
  }

  function step(dt: number) {
    const s = get();
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const px = ((aim.x + 1) / 2) * w, py = ((1 - aim.y) / 2) * h;

    if (keys.size) {
      const dx = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft')), dy = Number(keys.has('ArrowUp')) - Number(keys.has('ArrowDown'));
      if (dx || dy) aim.nudge(dx * KEY_SPEED * dt, dy * KEY_SPEED * dt * (w / h > 1 ? 1.4 : 0.6));
    }

    const target = s.moved && s.phase !== 'ending' ? under(px, py, room.rects, Math.min(w, h) * 0.022) : null;
    const known = target !== null && (target === 'secret' ? s.secret : s.found.includes(target));
    if (target !== quiet) quiet = null;
    still = Math.hypot(px - lastX, py - lastY) > 3 ? 0 : still + dt;
    if (still === 0) { lastX = px; lastY = py; }
    // Once the room is lit, a resting light should not keep a caption over the credits.
    if (s.phase === 'lit' && s.caption && still > CAPTION_LINGERS) quiet = target;
    sinceCaption += dt;
    let progress = 0;
    if (known) {
      hold.update(null, dt);
      if (quiet === null) {
        sinceCaption = 0;
        if (s.caption !== target) set({ caption: target });
      }
    } else {
      const done = hold.update(target, dt);
      progress = done ? 1 : hold.progress;
      if (done) { sinceCaption = 0; discover(done); }
    }
    if (s.caption && sinceCaption > CAPTION_LINGERS && !document.querySelector('.caption:hover, .caption:focus-within')) set({ caption: null });

    ringLevel += ((progress > 0.04 ? 1 : 0) - ringLevel) * Math.min(1, dt * 10);
    ring.style.transform = `translate(${px}px, ${py}px)`;
    ring.style.opacity = String(ringLevel * 0.8);
    arc.style.strokeDashoffset = String(1 - progress);

    // Twelve quiet seconds earn a hint, then it rests and tries again.
    if (s.moved && s.phase === 'dark' && s.found.length < OBJECT_IDS.length) {
      sinceFound += dt;
      const over = sinceFound - HINT_AFTER;
      room.setHint(over > 0 && over % (HINT_FOR * 2) < HINT_FOR ? nearestHidden(px, py) : null);
    } else room.setHint(null);

    // The ending waits for the last object to finish waking.
    if (s.phase === 'dark' && s.found.length === OBJECT_IDS.length ) {
      ending = ending < 0 ? 0 : ending + dt;
      if (ending > 2.2) { ending = 0; set({ phase: 'ending' }); sound.lightsOn(); }
    } else if (s.phase === 'ending') {
      ending += dt;
      room.setCeiling(ceilingLevel(ending, reducedMotion), Math.max(0, 1 - ending / 0.6));
      if (ending >= ENDING_SECONDS) { quiet = under(px, py, room.rects, Math.min(w, h) * 0.022); set({ phase: 'lit', caption: null }); }
    }
  }

  function nearestHidden(px: number, py: number): ObjectId {
    const { found } = get();
    const distance = (id: ObjectId) => { const r = room.rects[id]; return Math.hypot(r.x + r.w / 2 - px, r.y + r.h / 2 - py); };
    return OBJECT_IDS.filter((id) => !found.includes(id)).sort((a, b) => distance(a) - distance(b))[0]!;
  }

  let last = performance.now(), handle = 0;
  const frame = (now: number) => {
    const ms = now - last;
    last = now;
    const dt = Math.min(ms / 1000, 0.25);
    aim.step(dt);
    step(dt);
    room.setTorch(get().moved);
    room.render(aim, dt);
    room.frameTook(ms);
    handle = requestAnimationFrame(frame);
  };
  const run = () => { cancelAnimationFrame(handle); if (!document.hidden) { last = performance.now(); handle = requestAnimationFrame(frame); } };
  document.addEventListener('visibilitychange', run);
  new ResizeObserver(() => room.resize()).observe(canvas);
  run();
  set({ ready: true });

  return {
    room,
    strike() { set({ moved: true }); room.strike(); sound.click(); },
    lightsOff() {
      for (const id of [...OBJECT_IDS, 'secret'] as const) room.setAwake(id, false);
      room.setCeiling(0, 1);
      sinceFound = 0; ending = -1; hold.update(null, 1);
      set({ phase: 'dark', found: [], secret: false, caption: null });
      sound.click();
    },
  };
}
