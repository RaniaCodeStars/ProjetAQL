import { describe, expect, it } from 'vitest';
import { rattleAngle, rippleHeight } from '../../src/render/effects';

const times = Array.from({ length: 600 }, (_, i) => i / 60);

describe('[REQ-32] boiling motion', () => {
  it('the lid is still when not boiling', () => {
    expect(times.every((t) => rattleAngle(0, t) === 0)).toBe(true);
  });

  it('the lid knocks upwards only, by a small angle, and keeps moving', () => {
    const angles = times.map((t) => rattleAngle(1, t));
    expect(Math.max(...angles)).toBeLessThanOrEqual(0);
    expect(Math.min(...angles)).toBeGreaterThan(-0.05);
    expect(Math.min(...angles)).toBeLessThan(-0.01);
  });

  it('the surface is flat when still and stays within a few millimetres when boiling', () => {
    expect(Math.abs(rippleHeight(0.3, 0.2, 1, 0))).toBe(0);
    const heights = times.map((t) => rippleHeight(0.3, 0.2, t, 1));
    expect(Math.max(...heights)).toBeGreaterThan(0.005);
    expect(Math.max(...heights)).toBeLessThan(0.04);
  });
});
