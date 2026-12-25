import { MARKETS, PHYSICS as P, SPEC } from './profiles';
import type { Market, SensorCondition } from './types';

/** Temperature sensor under the pot, with lag, seeded noise and fault modes. */
export class TemperatureSensor {
  private filtered: number;
  private held: number;
  private condition: SensorCondition = 'ok';

  constructor(
    initial: number,
    private readonly random: () => number,
  ) {
    this.filtered = initial;
    this.held = initial;
  }

  get state(): SensorCondition {
    return this.condition;
  }

  /** What the software reads; null means an open circuit. */
  get reading(): number | null {
    return this.condition === 'disconnected' ? null : this.held;
  }

  setCondition(condition: SensorCondition): void {
    this.condition = condition;
  }

  step(dt: number, temperature: number): void {
    this.filtered += ((temperature - this.filtered) * dt) / P.sensorLagSeconds;
    const noise = (this.random() * 2 - 1) * P.sensorNoise;
    if (this.condition !== 'stuck') this.held = this.filtered + noise;
  }
}

/** Opens on the true temperature, independently of the software and the sensor. */
export class ThermalCutoff {
  private open = false;

  get tripped(): boolean {
    return this.open;
  }

  /** Returns true on the step in which it trips. */
  step(temperature: number): boolean {
    if (this.open || temperature <= SPEC.maxTemperature) return false;
    this.open = true;
    return true;
  }

  /** Manual reset, possible only once cool. */
  reset(temperature: number): boolean {
    if (temperature > P.cutoffResetTemperature) return false;
    this.open = false;
    return true;
  }
}

/** Mains supply. The heater is a resistor rated for its market's nominal voltage. */
export class PowerSupply {
  plugged = false;
  powerCut = false;
  market: Market = 'america';
  factor = 1;

  get live(): boolean {
    return this.plugged && !this.powerCut;
  }

  get volts(): number {
    return this.live ? MARKETS[this.market].nominalVolts * this.factor : 0;
  }

  heaterWatts(duty: number, cutoffTripped: boolean): number {
    if (cutoffTripped) return 0;
    const ratio = this.volts / MARKETS[this.market].nominalVolts;
    return SPEC.heaterWatts * ratio * ratio * duty;
  }
}
