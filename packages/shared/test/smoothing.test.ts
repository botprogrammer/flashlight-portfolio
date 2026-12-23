import { describe, expect, it } from 'vitest';
import { OneEuroFilter, approach } from '../src/index.ts';

describe('OneEuroFilter', () => {
  it('quiets a still hand', () => {
    const f = new OneEuroFilter();
    let seed = 1;
    const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.6;
    const raw: number[] = [], out: number[] = [];
    for (let i = 0; i < 300; i++) { const n = noise(); raw.push(n); out.push(f.filter(n, i * 33)); }
    const travel = (a: number[]) => a.slice(30).reduce((s, v, i, b) => s + (i ? Math.abs(v - b[i - 1]!) : 0), 0);
    expect(travel(out)).toBeLessThan(travel(raw) * 0.35);
  });
  it('keeps up with a fast sweep', () => {
    const f = new OneEuroFilter();
    let y = 0;
    for (let i = 0; i <= 15; i++) y = f.filter(i * 3, i * 33); // about 90 degrees a second
    expect(45 - y).toBeLessThan(4);
  });
  it('restarts after a gap and ignores repeated timestamps', () => {
    const f = new OneEuroFilter();
    f.filter(0, 0);
    expect(f.filter(50, 5000)).toBe(50);
    expect(f.filter(90, 5000)).toBe(50);
  });
});

it('approach does not depend on the frame rate', () => {
  const run = (fps: number) => { let v = 0; for (let i = 0; i < fps; i++) v += (1 - v) * approach(5, 1 / fps); return v; };
  expect(run(30)).toBeCloseTo(run(144), 6);
});
