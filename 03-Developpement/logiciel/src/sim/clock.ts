import { LIMITS, TIME_STEP } from './profiles';

/** Converts real elapsed time into a whole number of fixed simulation steps. */
export class FixedStepClock {
  private pending = 0;

  /** Long gaps (e.g. a minimised window) are truncated rather than caught up. */
  steps(realSeconds: number, speed: number): number {
    const factor = Math.min(LIMITS.speed.max, Math.max(LIMITS.speed.min, speed));
    this.pending += Math.min(Math.max(realSeconds, 0), 0.25) * factor;
    const count = Math.floor(this.pending / TIME_STEP + 1e-9);
    this.pending = Math.max(0, this.pending - count * TIME_STEP);
    return count;
  }
}
