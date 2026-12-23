import type { HotId } from './room/objects.ts';
import type { Rect, Rects } from './room/room.ts';

export const HOLD_SECONDS = 0.8;
/** A shaky hand may slip off for this long without losing its place. */
const GRACE_SECONDS = 0.2;

/** The object under the light. Targets are a little larger than they look, and the nearest centre wins. */
export function under(x: number, y: number, rects: Rects, margin: number): HotId | null {
  let best: HotId | null = null, bestScore = 1;
  for (const id of Object.keys(rects) as HotId[]) {
    const r: Rect = rects[id];
    const score = Math.max(Math.abs(x - r.x - r.w / 2) / (r.w / 2 + margin), Math.abs(y - r.y - r.h / 2) / (r.h / 2 + margin));
    if (score < bestScore) { best = id; bestScore = score; }
  }
  return best;
}

/** Counts how long the light has rested on one thing. */
export class Hold {
  id: HotId | null = null;
  private held = 0;
  private away = 0;
  get progress() { return Math.min(1, this.held / HOLD_SECONDS); }

  /** Returns the object the moment it has been held long enough. */
  update(id: HotId | null, dt: number): HotId | null {
    if (id !== null && id === this.id) { this.held += dt; this.away = 0; }
    else if (this.id !== null && id === null && (this.away += dt) < GRACE_SECONDS) return null;
    else { this.id = id; this.held = id ? dt : 0; this.away = 0; }
    if (this.id === null || this.held < HOLD_SECONDS) return null;
    const done = this.id;
    this.id = null; this.held = 0;
    return done;
  }
}
