/** Allows `rate` events a second on average, with bursts of up to `burst`. */
export class TokenBucket {
  private tokens: number;
  private last = performance.now();
  private readonly rate: number;
  private readonly burst: number;
  constructor(rate: number, burst: number) { this.rate = rate; this.burst = burst; this.tokens = burst; }
  take(): boolean {
    const now = performance.now();
    this.tokens = Math.min(this.burst, this.tokens + ((now - this.last) / 1000) * this.rate);
    this.last = now;
    if (this.tokens < 1) return false;
    this.tokens--;
    return true;
  }
}

/** Counts events per key in a fixed window. Keys live in memory only and are forgotten with the window. */
export class WindowCounter {
  private counts = new Map<string, number>();
  private readonly timer: NodeJS.Timeout;
  private readonly max: number;
  constructor(max: number, windowMs: number) {
    this.max = max;
    this.timer = setInterval(() => this.counts.clear(), windowMs);
    this.timer.unref();
  }
  take(key: string): boolean {
    const n = (this.counts.get(key) ?? 0) + 1;
    this.counts.set(key, n);
    return n <= this.max;
  }
  stop() { clearInterval(this.timer); }
}
