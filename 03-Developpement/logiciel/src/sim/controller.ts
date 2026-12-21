import { CONTROL as C, COOK_MODES, COOK_PROFILES, SPEC } from './profiles';
import { StateMachine } from './stateMachine';
import type { ControllerEvent, CookMode, CookPhase, CookerState, FaultCode } from './types';

export interface ControllerInput {
  readonly powered: boolean;
  /** Temperature sensor reading; null means an open circuit. */
  readonly temperature: number | null;
  readonly potPresent: boolean;
}

const EPSILON = 1e-6;

/**
 * The cooker's embedded software. It sees only the two sensors named in the PDF
 * and the buttons: never the water level, the lid or the thermal cut-off.
 */
export class Controller {
  private readonly machine = new StateMachine();
  private input: ControllerInput = { powered: false, temperature: null, potPresent: false };
  private selectedMode: CookMode = 'normal';
  private soak = false;
  private keepWarm = false;
  private faultCode: FaultCode | null = null;
  private cookPhase: CookPhase | null = null;

  private cycleTime = 0;
  private stateTime = 0;
  private phaseTime = 0;
  private buzzerTime = 0;
  private plateauReference = 0;
  private plateauTime = 0;
  private heatStartTemperature = 0;
  private boilEstimate = 0;

  constructor(private readonly emit: (event: ControllerEvent) => void) {}

  get state(): CookerState {
    return this.machine.current;
  }
  get phase(): CookPhase | null {
    return this.cookPhase;
  }
  get fault(): FaultCode | null {
    return this.faultCode;
  }
  get mode(): CookMode {
    return this.selectedMode;
  }
  get soakSelected(): boolean {
    return this.soak;
  }
  get keepWarmSelected(): boolean {
    return this.keepWarm;
  }
  /** "In operation" indicator. */
  get operating(): boolean {
    return this.machine.running;
  }
  get buzzer(): boolean {
    return this.buzzerTime > 0;
  }
  get cycleElapsed(): number | null {
    return this.machine.running ? this.cycleTime : null;
  }
  get remainingIsEstimate(): boolean {
    return this.state === 'cooking';
  }

  /** Seconds left in the current state, for the display. */
  get remaining(): number | null {
    switch (this.state) {
      case 'soaking':
        return Math.max(0, SPEC.soakSeconds - this.stateTime);
      case 'keepWarm':
        return Math.max(0, SPEC.keepWarmSeconds - this.stateTime);
      case 'cooking':
        return this.cookingEstimate();
      default:
        return null;
    }
  }

  /** Commanded heater power, 0 to 1. */
  get heaterDuty(): number {
    const t = this.input.temperature;
    if (!this.machine.running || t === null || !this.input.potPresent || t >= SPEC.maxTemperature) return 0;
    if (this.state === 'keepWarm') return regulate(C.keepWarmTemperature, t);
    if (this.state !== 'cooking') return 0;
    const profile = COOK_PROFILES[this.selectedMode];
    if (this.cookPhase === 'hold' && profile.hold) return regulate(profile.hold.celsius, t);
    return this.cookPhase === 'boiling' ? profile.boilDuty : profile.heatDuty;
  }

  selectMode(mode: CookMode): void {
    if (this.state === 'idle') this.selectedMode = mode;
  }

  nextMode(): void {
    const next = COOK_MODES[(COOK_MODES.indexOf(this.selectedMode) + 1) % COOK_MODES.length];
    if (next) this.selectMode(next);
  }

  toggleSoak(): void {
    if (this.state === 'idle') this.soak = !this.soak;
  }

  /** Can still be changed until cooking ends. */
  toggleKeepWarm(): void {
    if (this.state === 'idle' || this.state === 'soaking' || this.state === 'cooking') {
      this.keepWarm = !this.keepWarm;
    }
  }

  start(): void {
    if (this.state !== 'idle') return;
    if (!this.input.potPresent) {
      this.emit('startRefusedNoPot');
      return;
    }
    if (!plausible(this.input.temperature)) {
      this.fail('sensorFailure');
      return;
    }
    this.cycleTime = 0;
    if (this.soak) {
      this.enter('soaking');
      this.emit('soakingStarted');
    } else {
      this.beginCooking();
    }
  }

  cancel(): void {
    if (this.machine.running) {
      this.enter('idle');
      this.emit('cancelled');
    } else if (this.state === 'fault') {
      if (!this.faultCauseGone()) {
        this.emit('faultClearRefused');
        return;
      }
      this.enter('idle');
      this.emit('faultCleared');
    }
  }

  step(dt: number, input: ControllerInput): void {
    this.input = input;
    if (!input.powered) {
      if (this.state !== 'off') this.powerOff();
      return;
    }
    if (this.state === 'off') {
      this.enter('idle');
      this.emit('poweredOn');
    }
    this.buzzerTime = Math.max(0, this.buzzerTime - dt);
    if (!this.machine.running) return;

    this.cycleTime += dt;
    this.stateTime += dt;
    this.phaseTime += dt;

    // Safety checks come before any cycle logic.
    if (!input.potPresent) return this.fail('potMissing');
    const t = input.temperature;
    if (t === null || !plausible(t)) return this.fail('sensorFailure');
    if (t >= SPEC.maxTemperature) return this.fail('overTemperature');

    if (this.state === 'cooking') {
      this.cook(dt, t);
    } else if (this.state === 'soaking' && this.stateTime >= SPEC.soakSeconds - EPSILON) {
      this.beginCooking();
    } else if (this.state === 'keepWarm' && this.stateTime >= SPEC.keepWarmSeconds - EPSILON) {
      this.enter('idle');
      this.emit('keepWarmDone');
    }
  }

  private cook(dt: number, t: number): void {
    const hold = COOK_PROFILES[this.selectedMode].hold;
    if (this.cookPhase === 'hold' && hold) {
      if (this.phaseTime < hold.seconds - EPSILON) return;
      this.beginHeating(t);
    }
    if (this.cookPhase === 'heating') this.watchForBoiling(dt, t);
    if (t < C.cookedTemperature) return;

    // No boiling plateau means there was no water to boil.
    if (this.cookPhase !== 'boiling') return this.fail('dryHeating');
    this.buzzerTime = C.buzzerSeconds;
    this.emit('cookingDone');
    if (this.keepWarm) {
      this.enter('keepWarm');
      this.emit('keepWarmStarted');
    } else {
      this.enter('idle');
    }
  }

  private watchForBoiling(dt: number, t: number): void {
    if (Math.abs(t - this.plateauReference) > C.plateauTolerance) {
      this.plateauReference = t;
      this.plateauTime = 0;
      return;
    }
    this.plateauTime += dt;
    if (this.plateauTime < C.plateauSeconds || t < C.plateauMin || t > C.plateauMax) return;

    // A slow rise to the boil means a large load, which also boils for longer.
    const rise = 100 - this.heatStartTemperature;
    if (rise > 20) {
      const expected = (C.nominalHeatSeconds * rise) / C.nominalHeatRise;
      const load = (this.phaseTime - C.plateauSeconds) / expected;
      this.boilEstimate *= Math.min(6, Math.max(0.3, load));
    }
    this.setPhase('boiling');
    this.emit('boilingDetected');
  }

  private beginCooking(): void {
    this.enter('cooking');
    this.emit('cookingStarted');
    const profile = COOK_PROFILES[this.selectedMode];
    this.boilEstimate = profile.nominalBoilSeconds;
    if (profile.hold) this.setPhase('hold');
    else this.beginHeating(this.input.temperature ?? 0);
  }

  private beginHeating(t: number): void {
    this.setPhase('heating');
    this.heatStartTemperature = t;
    this.plateauReference = t;
    this.plateauTime = 0;
  }

  private cookingEstimate(): number {
    const hold = COOK_PROFILES[this.selectedMode].hold;
    const heatFrom = this.cookPhase === 'hold' && hold ? hold.celsius : this.heatStartTemperature;
    const heat = (C.nominalHeatSeconds * Math.max(0, 100 - heatFrom)) / C.nominalHeatRise;
    let seconds = this.boilEstimate;
    if (this.cookPhase === 'hold' && hold) seconds += hold.seconds - this.phaseTime + heat;
    else if (this.cookPhase === 'heating') seconds += Math.max(0, heat - this.phaseTime);
    else seconds -= this.phaseTime;
    return Math.max(C.minimumEstimateSeconds, seconds);
  }

  private faultCauseGone(): boolean {
    const t = this.input.temperature;
    switch (this.faultCode) {
      case 'potMissing':
        return this.input.potPresent;
      case 'sensorFailure':
        return plausible(t);
      case 'overTemperature':
        return t !== null && t < C.overTemperatureClear;
      default:
        // Dry heating: there is no water sensor, so acknowledgement is enough.
        return true;
    }
  }

  private fail(code: FaultCode): void {
    this.enter('fault');
    this.faultCode = code;
    this.emit(`fault:${code}`);
  }

  private powerOff(): void {
    this.enter('off');
    this.selectedMode = 'normal';
    this.soak = false;
    this.keepWarm = false;
    this.buzzerTime = 0;
    this.emit('poweredOff');
  }

  private enter(state: CookerState): void {
    this.machine.to(state);
    this.stateTime = 0;
    this.faultCode = null;
    this.cookPhase = null;
  }

  private setPhase(phase: CookPhase): void {
    this.cookPhase = phase;
    this.phaseTime = 0;
  }
}

function plausible(t: number | null): boolean {
  return t !== null && Number.isFinite(t) && t >= C.sensorMin && t <= C.sensorMax;
}

function regulate(target: number, t: number): number {
  return Math.min(1, Math.max(0, (target - t) * C.regulationGain));
}
