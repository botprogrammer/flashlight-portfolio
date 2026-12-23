/** Seconds after the last discovery at which the room is fully lit. */
export const ENDING_SECONDS = 4.2;

const FLICKS: [start: number, end: number, level: number][] = [[0.9, 1.02, 0.5], [1.5, 1.66, 0.65]];
const WARM = 2.15;

/** Brightness of the ceiling light: dark, two flicks well under three a second, then a slow warm-up. */
export function ceilingLevel(t: number, reducedMotion: boolean): number {
  if (reducedMotion) return ease(t / 3);
  for (const [a, b, level] of FLICKS) if (t >= a && t < b) return level;
  return t < WARM ? 0 : ease((t - WARM) / (ENDING_SECONDS - WARM));
}

const ease = (k: number) => { const c = Math.min(1, Math.max(0, k)); return c * c * (3 - 2 * c); };
