/**
 * Turns a phone's orientation into a beam direction.
 *
 * World frame (W3C DeviceOrientation): x east, y north, z up.
 * Phone frame: x to the right of the screen, y to its top, z out of the glass.
 * The browser reports intrinsic Z-X'-Y'' rotations: alpha, then beta, then gamma.
 */

export interface Quaternion { x: number; y: number; z: number; w: number }
export interface Direction { yaw: number; pitch: number }

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Wraps any angle to [-180, 180). */
export const wrapDegrees = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180;

export function quaternionFromOrientation(alpha: number, beta: number, gamma: number): Quaternion {
  const [z, x, y] = [(alpha * RAD) / 2, (beta * RAD) / 2, (gamma * RAD) / 2];
  const [cz, sz, cx, sx, cy, sy] = [Math.cos(z), Math.sin(z), Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y)];
  // qz(alpha) * qx(beta) * qy(gamma)
  return {
    w: cz * cx * cy - sz * sx * sy,
    x: cz * sx * cy - sz * cx * sy,
    y: cz * cx * sy + sz * sx * cy,
    z: cz * sx * sy + sz * cx * cy,
  };
}

/** The unit vector leaving the back of the phone, in world space: q * (0, 0, -1) * q⁻¹. */
export function backDirection({ x, y, z, w }: Quaternion): [number, number, number] {
  return [-2 * (x * z + w * y), -2 * (y * z - w * x), -(1 - 2 * (x * x + y * y))];
}

/**
 * Yaw grows as the phone turns to the right, pitch as it tips up.
 * Straight up or straight down has no heading, so the last known yaw is kept.
 */
export function directionToYawPitch([x, y, z]: [number, number, number], lastYaw = 0): Direction {
  const flat = Math.hypot(x, y);
  return { yaw: flat < 0.02 ? lastYaw : Math.atan2(x, y) * DEG, pitch: Math.atan2(z, flat) * DEG };
}

/** Holds the centre saved on tap and measures everything from it. */
export class PhonePointer {
  private centre: Direction | null = null;
  private lastYaw = 0;

  /** The next reading becomes the centre. */
  recentre() { this.centre = null; }

  read(alpha: number, beta: number, gamma: number): Direction {
    const now = directionToYawPitch(backDirection(quaternionFromOrientation(alpha, beta, gamma)), this.lastYaw);
    this.lastYaw = now.yaw;
    this.centre ??= now;
    return { yaw: wrapDegrees(now.yaw - this.centre.yaw), pitch: now.pitch - this.centre.pitch };
  }
}

/** How far the hand turns, in degrees, to take the beam from the centre to the edge of the view. */
export const REACH = { yaw: 26, pitch: 17 };

/**
 * Follows the input exactly until `knee`, then eases towards ±1 and never passes it.
 * The slope is continuous at the knee, so there is nothing to feel there.
 */
export function softClamp(v: number, knee = 0.8): number {
  const a = Math.abs(v);
  if (a <= knee) return v;
  return Math.sign(v) * (knee + (1 - knee) * Math.tanh((a - knee) / (1 - knee)));
}

/** Degrees to screen space: x right and y up, both within [-1, 1]. */
export const directionToAim = ({ yaw, pitch }: Direction) => ({
  x: softClamp(yaw / REACH.yaw),
  y: softClamp(pitch / REACH.pitch),
});
