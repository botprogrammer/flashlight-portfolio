/** Gives things up in the order the brief sets: resolution, then dust, then shadow size. Shadows never go. */
export const LEVELS = [
  { pixelRatio: 2, dust: 1, shadow: 2048 },
  { pixelRatio: 1.5, dust: 1, shadow: 2048 },
  { pixelRatio: 1.25, dust: 1, shadow: 2048 },
  { pixelRatio: 1, dust: 1, shadow: 2048 },
  { pixelRatio: 0.8, dust: 1, shadow: 2048 },
  { pixelRatio: 0.8, dust: 0.4, shadow: 2048 },
  { pixelRatio: 0.8, dust: 0, shadow: 2048 },
  { pixelRatio: 0.8, dust: 0, shadow: 1024 },
  { pixelRatio: 0.8, dust: 0, shadow: 512 },
] as const;

const SAMPLE = 45;
const TOO_SLOW_MS = 21;
/** Drops in a row that may fail to help before we accept that drawing is not the bottleneck. */
const PATIENCE = 3;

export class Quality {
  level: number;
  private frames: number[] = [];
  private best = Infinity;
  private bestLevel = 0;
  private useless = 0;
  private settled = false;
  constructor(devicePixelRatio: number) {
    // Start at the first level that is not sharper than the screen itself.
    const i = LEVELS.findIndex((l) => l.pixelRatio <= devicePixelRatio);
    this.level = Math.min(i < 0 ? 3 : i, 3);
  }
  /** Feed every frame's length. Returns true when the level just changed. */
  frame(ms: number): boolean {
    if (ms > 1000 || this.settled) return false; // over a second means the tab was away
    this.frames.push(ms);
    // On a very slow machine do not wait for the full sample.
    if (this.frames.length < (ms > 60 ? 8 : SAMPLE)) return false;
    const sorted = this.frames.sort((a, b) => a - b), middle = sorted[sorted.length >> 1]!;
    this.frames = [];
    if (middle < TOO_SLOW_MS) return false;
    if (middle < this.best * 0.95) { this.best = middle; this.bestLevel = this.level; this.useless = 0; }
    else if (++this.useless >= PATIENCE) {
      // Low-power modes and some browsers cap the frame rate. Give back what we took for nothing.
      this.settled = true;
      this.level = this.bestLevel;
      return true;
    }
    if (this.level >= LEVELS.length - 1) return false;
    this.level++;
    return true;
  }
}
