import { describe, expect, it, vi } from 'vitest';
import { Aim } from '../src/aim.ts';
import { HOLD_SECONDS, Hold, under } from '../src/discovery.ts';
import { ENDING_SECONDS, ceilingLevel } from '../src/room/ceiling.ts';
import { LEVELS, Quality } from '../src/room/quality.ts';
import type { Rects } from '../src/room/room.ts';

const rect = (x: number, y: number) => ({ x, y, w: 100, h: 100 });
const rects: Rects = { monitor: rect(0, 0), chess: rect(300, 0), poster: rect(600, 0), drawer: rect(900, 0), secret: rect(980, 60) };

describe('discovery', () => {
  it('finds what is under the light, and the nearest centre when targets overlap', () => {
    expect(under(50, 50, rects, 10)).toBe('monitor');
    expect(under(108, 50, rects, 10)).toBe('monitor');
    expect(under(200, 50, rects, 10)).toBeNull();
    expect(under(940, 40, rects, 10)).toBe('drawer');
    expect(under(1030, 110, rects, 10)).toBe('secret');
  });
  it('needs about 0.8 seconds, forgives a slip, and starts again after leaving', () => {
    const h = new Hold();
    let t = 0;
    while (!h.update('chess', 0.05)) t += 0.05;
    expect(t).toBeCloseTo(HOLD_SECONDS, 0); expect(t).toBeGreaterThan(0.7); expect(t).toBeLessThan(0.86);
    h.update('chess', 0.5); h.update(null, 0.1);
    expect(h.update('chess', 0.35)).toBe('chess');
    h.update('chess', 0.5); h.update(null, 0.3);
    expect(h.update('chess', 0.35)).toBeNull();
    h.update('chess', 0.3);
    expect(h.update('poster', 0.3)).toBeNull();
  });
});

describe('the ceiling light', () => {
  const samples = (reduced: boolean) => Array.from({ length: 5000 }, (_, i) => ceilingLevel(i / 1000, reduced));
  it('flicks twice, warms up, and never flashes more than three times in a second', () => {
    const v = samples(false), starts: number[] = [];
    for (let i = 1; i < v.length; i++) if (v[i - 1]! === 0 && v[i]! > 0) starts.push(i);
    expect(starts).toHaveLength(3); // two flicks and the warm-up
    for (const s of starts) expect(starts.filter((x) => x >= s && x < s + 1000).length).toBeLessThanOrEqual(3);
    expect(ceilingLevel(ENDING_SECONDS, false)).toBe(1);
  });
  it('only ever brightens with reduced motion', () => {
    const v = samples(true);
    for (let i = 1; i < v.length; i++) expect(v[i]!).toBeGreaterThanOrEqual(v[i - 1]!);
    expect(ceilingLevel(ENDING_SECONDS, true)).toBe(1);
  });
});

describe('quality', () => {
  it('steps down resolution, then dust, then shadows, and never removes shadows', () => {
    const rank = (i: number) => { const a = LEVELS[i - 1]!, b = LEVELS[i]!; return b.pixelRatio < a.pixelRatio ? 0 : b.dust < a.dust ? 1 : 2; };
    const order = LEVELS.slice(1).map((_, i) => rank(i + 1));
    expect(order).toEqual([...order].sort());
    expect(Math.min(...LEVELS.map((l) => l.shadow))).toBeGreaterThan(0);
  });
  it('leaves a fast machine alone and rescues a slow one', () => {
    const fast = new Quality(2), slow = new Quality(2);
    // The slow machine's frame time follows the number of pixels it has to fill.
    for (let i = 0; i < 1000; i++) { fast.frame(16.7); slow.frame(4 + 15 * LEVELS[slow.level]!.pixelRatio ** 2); }
    expect(fast.level).toBe(0); expect(LEVELS[slow.level]!.pixelRatio).toBe(1);
  });
  it('gives quality back when the frame rate is capped and dropping it changes nothing', () => {
    const capped = new Quality(2);
    for (let i = 0; i < 1000; i++) capped.frame(33.3);
    expect(capped.level).toBe(0);
  });
});

describe('aim', () => {
  it('lets the mouse interrupt the phone, then hands back, and survives a disconnect without a jump', () => {
    vi.useFakeTimers({ toFake: ['performance'] });
    const aim = new Aim();
    const run = (s: number, phone?: number) => { let jump = 0; for (let i = 0; i < s * 60; i++) { vi.advanceTimersByTime(1000 / 60); if (phone !== undefined) aim.phone({ type: 'aim', yaw: phone, pitch: 0, t: performance.now() }); const x = aim.x; aim.step(1 / 60); jump = Math.max(jump, Math.abs(aim.x - x)); } return jump; };
    vi.advanceTimersByTime(5000);
    run(1.5, 13); expect(aim.source).toBe('phone'); expect(aim.x).toBeCloseTo(0.5, 2);
    aim.point(-0.5, 0); run(0.8, 13); expect(aim.source).toBe('pointer'); expect(aim.x).toBeLessThan(-0.4);
    expect(run(2, 13)).toBeLessThan(0.12); expect(aim.x).toBeCloseTo(0.5, 2);
    aim.phoneGone(); expect(run(1)).toBeLessThan(0.01); expect(aim.x).toBeCloseTo(0.5, 1);
    aim.point(0, 0); run(1.5); expect(aim.x).toBeCloseTo(0, 2);
    vi.useRealTimers();
  });
});
