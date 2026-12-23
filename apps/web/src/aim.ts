import { OneEuroFilter, approach, clamp, directionToAim, softClamp, type AimMessage } from '@flashlight/shared';

export type AimSource = 'pointer' | 'keys' | 'phone';

/** How quickly the beam closes the gap to its target, per second. */
const RATE: Record<AimSource, number> = { pointer: 16, keys: 12, phone: 26 };
/** After someone touches the mouse or keys, the phone waits this long before it leads again. */
const HAND_BACK_MS = 1200;
/** Changing hands is eased over this long, so the beam never teleports. */
const HANDOVER_MS = 700;

/**
 * The one place that decides where the beam points.
 * Every input only sets a target. `step` runs once per drawn frame and moves towards it.
 */
export class Aim {
  x = 0;
  y = 0;
  source: AimSource = 'pointer';
  /** Phone updates received, for the test page. */
  updates = 0;
  private target = { x: 0, y: 0 };
  private phoneTarget: { x: number; y: number } | null = null;
  private lastHand = -Infinity;
  private changedAt = -Infinity;
  private yaw = new OneEuroFilter();
  private pitch = new OneEuroFilter();

  private switchTo(source: AimSource) {
    if (this.source === source) return;
    this.source = source;
    this.changedAt = performance.now();
  }

  /** Mouse or finger, in screen space: x right, y up, each -1 to 1. */
  point(x: number, y: number) {
    this.lastHand = performance.now();
    this.switchTo('pointer');
    this.target = { x: softClamp(x, 0.92), y: softClamp(y, 0.92) };
  }

  /** Arrow keys: move by a step from wherever the beam is heading. */
  nudge(dx: number, dy: number) {
    this.lastHand = performance.now();
    this.switchTo('keys');
    this.target = { x: clamp(this.target.x + dx, -1, 1), y: clamp(this.target.y + dy, -1, 1) };
  }

  /** Tab: go straight to an object. */
  goTo(x: number, y: number) {
    this.lastHand = performance.now();
    this.switchTo('keys');
    this.target = { x, y };
  }

  phone(message: AimMessage) {
    this.updates++;
    this.phoneTarget = directionToAim({ yaw: this.yaw.filter(message.yaw, message.t), pitch: this.pitch.filter(message.pitch, message.t) });
  }

  /** The phone saved a new centre: do not smooth across the jump, ease to it instead. */
  phoneRecentred() {
    this.yaw.reset();
    this.pitch.reset();
    this.changedAt = performance.now();
  }

  /** The phone went away. The beam stays where it is until the mouse moves. */
  phoneGone() {
    this.phoneTarget = null;
    this.yaw.reset();
    this.pitch.reset();
    if (this.source === 'phone') { this.target = { x: this.x, y: this.y }; this.switchTo('pointer'); }
  }

  step(dt: number) {
    const now = performance.now();
    if (this.phoneTarget && now - this.lastHand > HAND_BACK_MS) { this.switchTo('phone'); this.target = this.phoneTarget; }
    const ease = clamp((now - this.changedAt) / HANDOVER_MS, 0, 1);
    const k = approach(5 + (RATE[this.source] - 5) * ease * ease, dt);
    this.x += (this.target.x - this.x) * k;
    this.y += (this.target.y - this.y) * k;
  }
}
