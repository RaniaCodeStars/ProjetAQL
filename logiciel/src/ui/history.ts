import type { Snapshot } from '../sim/types';

export interface Sample {
  /** Simulated seconds since the history was cleared. */
  readonly time: number;
  readonly temperature: number;
  /** Sensor reading; null when disconnected. */
  readonly measured: number | null;
}

const FIRST_INTERVAL = 5;
const MAX_SAMPLES = 1200;

/** Temperature samples for the graph, thinned out as the run gets longer. */
export class History {
  private readonly data: Sample[] = [];
  private interval = FIRST_INTERVAL;
  private origin = 0;
  private next = 0;

  get samples(): readonly Sample[] {
    return this.data;
  }

  clear(time: number): void {
    this.data.length = 0;
    this.interval = FIRST_INTERVAL;
    this.origin = time;
    this.next = time;
  }

  add(s: Snapshot): void {
    if (s.time < this.next) return;
    this.next = s.time + this.interval;
    this.data.push({ time: s.time - this.origin, temperature: s.temperature, measured: s.measuredTemperature });
    if (this.data.length <= MAX_SAMPLES) return;
    const kept = this.data.filter((_, i) => i % 2 === 0);
    this.data.splice(0, this.data.length, ...kept);
    this.interval *= 2;
  }
}
