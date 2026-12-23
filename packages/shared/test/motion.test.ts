import { describe, expect, it } from 'vitest';
import {
  PhonePointer, REACH, backDirection, directionToAim, directionToYawPitch, quaternionFromOrientation, softClamp, wrapDegrees,
} from '../src/index.ts';

const back = (a: number, b: number, g: number) => backDirection(quaternionFromOrientation(a, b, g));
const near = (got: number[], want: number[]) => got.forEach((v, i) => expect(v).toBeCloseTo(want[i]!, 6));

/** Independent check: the third column of the rotation matrix printed in the W3C spec, negated. */
function specBack(a: number, b: number, g: number) {
  const r = Math.PI / 180;
  const [cX, cY, cZ] = [Math.cos(b * r), Math.cos(g * r), Math.cos(a * r)];
  const [sX, sY, sZ] = [Math.sin(b * r), Math.sin(g * r), Math.sin(a * r)];
  return [-(cY * sZ * sX + cZ * sY), -(sZ * sY - cZ * cY * sX), -(cX * cY)];
}

/** Builds alpha, beta, gamma for a phone whose back faces yaw/pitch, spun by `roll` about that axis. */
function anglesFor(yaw: number, pitch: number, roll: number): [number, number, number] {
  const r = Math.PI / 180;
  const [y, p, k] = [yaw * r, pitch * r, roll * r];
  const f = [Math.sin(y) * Math.cos(p), Math.cos(y) * Math.cos(p), Math.sin(p)] as const;
  const right0 = [Math.cos(y), -Math.sin(y), 0] as const;
  const up0 = [-Math.sin(y) * Math.sin(p), -Math.cos(y) * Math.sin(p), Math.cos(p)] as const;
  const X = right0.map((v, i) => v * Math.cos(k) + up0[i]! * Math.sin(k));
  const Y = right0.map((v, i) => -v * Math.sin(k) + up0[i]! * Math.cos(k));
  const Z = f.map((v) => -v);
  // Inverse of R = Rz(alpha) Rx(beta) Ry(gamma), as browsers do: gamma within ±90.
  const tilt = Math.asin(Math.max(-1, Math.min(1, Y[2]!)));
  if (Math.hypot(Y[0]!, Y[1]!) < 1e-9) {
    // Exactly upright: alpha and gamma turn about the same axis, so gamma is taken as 0.
    const s = Math.sign(Y[2]!);
    return [Math.atan2(Z[0]! * s, -Z[1]! * s) / r, 90 * s, 0];
  }
  const [alpha, beta, gamma] = Z[2]! > 0
    ? [Math.atan2(-Y[0]!, Y[1]!), tilt, Math.atan2(-X[2]!, Z[2]!)]
    : [Math.atan2(Y[0]!, -Y[1]!), Math.PI - tilt, Math.atan2(X[2]!, -Z[2]!)];
  return [alpha / r, beta / r, gamma / r];
}

describe('quaternion', () => {
  it('agrees with the rotation matrix in the W3C spec for many poses', () => {
    for (let a = 0; a < 360; a += 40) for (let b = -170; b <= 170; b += 34) for (let g = -85; g <= 85; g += 34) near(back(a, b, g), specBack(a, b, g));
  });
  it('knows the simple poses', () => {
    near(back(0, 0, 0), [0, 0, -1]); // flat on a table: the back faces down
    near(back(0, 90, 0), [0, 1, 0]); // upright, facing north
    near(back(270, 90, 0), [1, 0, 0]); // upright, turned right to face east
    near(back(0, 135, 0), [0, Math.SQRT1_2, Math.SQRT1_2]); // tipped up
  });
});

describe('centring', () => {
  it('starts at zero wherever the phone happens to point', () => {
    for (const [y, p] of [[0, 0], [123, -30], [-179, 40]] as const) {
      const r = new PhonePointer().read(...anglesFor(y, p, 10));
      expect(r.yaw).toBeCloseTo(0); expect(r.pitch).toBeCloseTo(0);
    }
  });
  it('measures right and up as positive, and recentres on demand', () => {
    const p = new PhonePointer();
    p.read(...anglesFor(40, 5, 0));
    const moved = p.read(...anglesFor(55, 15, 0));
    expect(moved.yaw).toBeCloseTo(15); expect(moved.pitch).toBeCloseTo(10);
    p.recentre();
    expect(p.read(...anglesFor(55, 15, 0)).yaw).toBeCloseTo(0);
    expect(p.read(...anglesFor(50, 15, 0)).yaw).toBeCloseTo(-5);
  });
});

describe('yaw wrap-around', () => {
  it('wraps to [-180, 180)', () => {
    expect([0, 179, 180, 181, -181, 359, 720, -540].map(wrapDegrees)).toEqual([0, 179, -180, -179, 179, -1, 0, -180]);
  });
  it('crosses south and north without a jump', () => {
    for (const start of [175, -5, 355]) {
      const p = new PhonePointer();
      p.read(...anglesFor(start, 0, 0));
      for (let d = 1; d <= 20; d++) expect(p.read(...anglesFor(start + d, 0, 0)).yaw).toBeCloseTo(d);
    }
  });
});

describe('an upright phone', () => {
  it('stays continuous through beta = 90, where the raw angles jump', () => {
    const p = new PhonePointer();
    p.read(...anglesFor(10, 0, 3));
    let last = { yaw: 0, pitch: 0 };
    let largestRawJump = 0;
    let lastAlpha: number | null = null;
    for (let i = 0; i <= 200; i++) {
      const pitch = Math.sin(i / 20) * 6;
      const [a, b, g] = anglesFor(10 + Math.sin(i / 31) * 8, pitch, 3);
      if (lastAlpha !== null) largestRawJump = Math.max(largestRawJump, Math.abs(wrapDegrees(a - lastAlpha)));
      lastAlpha = a;
      const now = p.read(a, b, g);
      if (i) { expect(Math.abs(now.yaw - last.yaw)).toBeLessThan(0.5); expect(Math.abs(now.pitch - last.pitch)).toBeLessThan(0.5); }
      last = now;
    }
    expect(largestRawJump).toBeGreaterThan(90); // proves this path really crosses the bad spot
  });
  it('keeps the last yaw when pointing straight up or down', () => {
    expect(directionToYawPitch([0, 0, -1], 42)).toEqual({ yaw: 42, pitch: -90 });
  });
});

describe('rolling', () => {
  it('does not move the beam', () => {
    for (const [yaw, pitch] of [[0, 0], [30, -35], [-100, 20]] as const) {
      const p = new PhonePointer();
      p.read(...anglesFor(yaw, pitch, 0));
      for (let roll = -170; roll <= 170; roll += 10) {
        const r = p.read(...anglesFor(yaw, pitch, roll));
        expect(r.yaw).toBeCloseTo(0, 5); expect(r.pitch).toBeCloseTo(0, 5);
      }
    }
  });
});

describe('clamping', () => {
  it('is exact in the middle, soft at the edge and never leaves the room', () => {
    expect(softClamp(0.5)).toBe(0.5);
    let last = -Infinity;
    for (let v = -6; v <= 6; v += 0.01) {
      const c = softClamp(v);
      expect(Math.abs(c)).toBeLessThanOrEqual(1);
      expect(c).toBeGreaterThanOrEqual(last);
      last = c;
    }
    const slope = (softClamp(0.8 + 1e-4) - softClamp(0.8)) / 1e-4;
    expect(slope).toBeCloseTo(1, 2);
  });
  it('maps reach to the view and holds at the far edge', () => {
    expect(directionToAim({ yaw: REACH.yaw / 2, pitch: -REACH.pitch / 2 })).toEqual({ x: 0.5, y: -0.5 });
    const far = directionToAim({ yaw: 179, pitch: -90 });
    expect(far.x).toBeCloseTo(1); expect(far.y).toBeCloseTo(-1);
  });
});
