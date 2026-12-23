/**
 * One Euro filter (Casiez, Roussel and Vogel, 2012): a low-pass filter whose cutoff
 * rises with speed. Heavy smoothing when still, almost none when moving fast.
 */
export class OneEuroFilter {
  private value: number | null = null;
  private speed = 0;
  private lastT = 0;
  private readonly minCutoff: number;
  private readonly beta: number;
  private readonly speedCutoff: number;

  constructor(minCutoff = 1.2, beta = 0.06, speedCutoff = 1) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.speedCutoff = speedCutoff;
  }

  reset() { this.value = null; this.speed = 0; }

  /** @param t timestamp in milliseconds */
  filter(x: number, t: number): number {
    const dt = (t - this.lastT) / 1000;
    // First sample, or a long gap: start again from here rather than sweeping across.
    if (this.value === null || dt > 1 || dt < -1) {
      this.value = x; this.speed = 0; this.lastT = t;
      return x;
    }
    if (dt <= 0) return this.value;
    this.lastT = t;
    this.speed += alpha(this.speedCutoff, dt) * ((x - this.value) / dt - this.speed);
    this.value += alpha(this.minCutoff + this.beta * Math.abs(this.speed), dt) * (x - this.value);
    return this.value;
  }
}

function alpha(cutoff: number, dt: number) {
  const r = 2 * Math.PI * cutoff * dt;
  return r / (r + 1);
}

/** Frame-rate independent easing factor: the share of the gap to close in `dt` seconds. */
export const approach = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
