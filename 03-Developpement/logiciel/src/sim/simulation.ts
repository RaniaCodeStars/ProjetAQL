import { Controller } from './controller';
import { PowerSupply, TemperatureSensor, ThermalCutoff } from './hardware';
import { Plant } from './plant';
import { DEFAULTS, LIMITS, TIME_STEP } from './profiles';
import { createRandom } from './random';
import type { Command, LogEntry, Snapshot } from './types';

export interface SimulationOptions {
  readonly seed?: number;
  readonly ambient?: number;
}

const MAX_LOG = 500;
const SENSOR_EVENTS = { ok: 'sensorOk', disconnected: 'sensorDisconnected', stuck: 'sensorStuck' } as const;

/** The whole cooker: plant, hardware and embedded software on one fixed clock. */
export class Simulation {
  private ticks = 0;
  private ambient: number;
  private potPresent = true;
  private lidOpen = false;
  private wasBoilingOver = false;
  private nextLogId = 1;
  private readonly entries: LogEntry[] = [];
  private readonly plant: Plant;
  private readonly sensor: TemperatureSensor;
  private readonly cutoff = new ThermalCutoff();
  private readonly supply = new PowerSupply();
  private readonly controller: Controller;

  constructor(options: SimulationOptions = {}) {
    this.ambient = options.ambient ?? DEFAULTS.ambient;
    this.plant = new Plant(this.ambient);
    this.sensor = new TemperatureSensor(this.ambient, createRandom(options.seed ?? 1));
    this.controller = new Controller((event) => {
      this.record('cooker', event);
    });
  }

  get time(): number {
    return this.ticks / Math.round(1 / TIME_STEP);
  }

  get log(): readonly LogEntry[] {
    return this.entries;
  }

  dispatch(command: Command): void {
    const { supply, controller, plant } = this;
    // The contents and the market can change only while no cycle is running.
    const locked = controller.operating;
    switch (command.type) {
      case 'setPlugged':
        if (command.value === supply.plugged) return;
        supply.plugged = command.value;
        if (!command.value) this.record('simulator', 'unplugged');
        return this.updateController(0);
      case 'setPowerCut':
        if (command.value === supply.powerCut) return;
        supply.powerCut = command.value;
        this.record('simulator', command.value ? 'powerCut' : 'powerRestored');
        return this.updateController(0);
      case 'setPot':
        if (command.present === this.potPresent) return;
        this.potPresent = command.present;
        this.record('simulator', command.present ? 'potInserted' : 'potRemoved');
        return this.updateController(0);
      case 'setLid':
        if (command.open === this.lidOpen) return;
        this.lidOpen = command.open;
        return this.record('simulator', command.open ? 'lidOpened' : 'lidClosed');
      case 'selectMode':
        return controller.selectMode(command.mode);
      case 'nextMode':
        return controller.nextMode();
      case 'toggleSoak':
        return controller.toggleSoak();
      case 'toggleKeepWarm':
        return controller.toggleKeepWarm();
      case 'start':
        return controller.start();
      case 'cancel':
        return controller.cancel();
      case 'setRice':
        if (!locked) this.reload(clamp(command.grams, LIMITS.riceGrams), plant.freeWater + plant.absorbed);
        return;
      case 'setWater':
        if (!locked) this.reload(plant.riceGrams, clamp(command.grams, LIMITS.waterGrams));
        return;
      case 'setRiceType':
        if (locked) return;
        plant.riceType = command.riceType;
        return this.reload(plant.riceGrams, plant.freeWater + plant.absorbed);
      case 'setAmbient':
        this.ambient = clamp(command.celsius, LIMITS.ambient);
        return;
      case 'setMarket':
        if (!locked) supply.market = command.market;
        return;
      case 'setSupplyFactor':
        supply.factor = clamp(command.factor, LIMITS.supplyFactor);
        return;
      case 'removeWater':
        plant.freeWater = 0;
        return this.record('simulator', 'waterRemoved');
      case 'overfill':
        plant.topUp(DEFAULTS.overfillGrams, this.ambient);
        return this.record('simulator', 'overfilled');
      case 'setSensor':
        if (command.condition === this.sensor.state) return;
        this.sensor.setCondition(command.condition);
        this.record('simulator', SENSOR_EVENTS[command.condition]);
        return this.updateController(0);
      case 'resetCutoff':
        if (!this.cutoff.tripped) return;
        return this.record('simulator', this.cutoff.reset(plant.temperature) ? 'cutoffReset' : 'cutoffResetRefused');
    }
  }

  step(): void {
    this.ticks += 1;
    this.plant.step(TIME_STEP, {
      heaterWatts: this.heaterWatts,
      lidOpen: this.lidOpen,
      potPresent: this.potPresent,
      ambient: this.ambient,
    });
    const plate = this.potPresent ? this.plant.temperature : this.ambient;
    this.sensor.step(TIME_STEP, plate);
    if (this.cutoff.step(plate)) this.record('simulator', 'cutoffTripped');
    if (this.plant.boilingOver && !this.wasBoilingOver) this.record('simulator', 'boilOver');
    this.wasBoilingOver = this.plant.boilingOver;
    this.updateController(TIME_STEP);
  }

  /** Runs for a simulated duration, as fast as possible. */
  advance(seconds: number): void {
    const count = Math.round(seconds / TIME_STEP);
    for (let i = 0; i < count; i += 1) this.step();
  }

  snapshot(): Snapshot {
    const { controller: c, plant: p, supply: s } = this;
    return {
      time: this.time,
      state: c.state,
      phase: c.phase,
      fault: c.fault,
      mode: c.mode,
      soakSelected: c.soakSelected,
      keepWarmSelected: c.keepWarmSelected,
      cycleElapsed: c.cycleElapsed,
      remaining: c.remaining,
      remainingIsEstimate: c.remainingIsEstimate,
      operating: c.operating,
      buzzer: c.buzzer,
      plugged: s.plugged,
      powerCut: s.powerCut,
      market: s.market,
      supplyVolts: s.volts,
      potPresent: this.potPresent,
      lidOpen: this.lidOpen,
      sensorCondition: this.sensor.state,
      measuredTemperature: this.sensor.reading,
      cutoffTripped: this.cutoff.tripped,
      heaterWatts: this.heaterWatts,
      temperature: p.temperature,
      ambient: this.ambient,
      riceType: p.riceType,
      riceGrams: p.riceGrams,
      freeWaterGrams: p.freeWater,
      absorbedWaterGrams: p.absorbed,
      fillMillilitres: p.fill,
      overfilled: p.overfilled,
      doneness: p.doneness,
      boiling: p.boiling,
      steamGramsPerSecond: p.steamRate,
      boilingOver: p.boilingOver,
    };
  }

  private get heaterWatts(): number {
    return this.supply.heaterWatts(this.controller.heaterDuty, this.cutoff.tripped);
  }

  private reload(riceGrams: number, waterGrams: number): void {
    const before = this.plant.overfilled;
    this.plant.load(riceGrams, waterGrams, this.ambient);
    if (this.plant.overfilled && !before) this.record('simulator', 'overfilled');
  }

  /** A zero step lets the software see an input change at once. */
  private updateController(dt: number): void {
    this.controller.step(dt, {
      powered: this.supply.live,
      temperature: this.sensor.reading,
      potPresent: this.potPresent,
    });
  }

  private record(source: LogEntry['source'], event: LogEntry['event']): void {
    this.entries.push({ id: this.nextLogId, time: this.time, source, event });
    this.nextLogId += 1;
    if (this.entries.length > MAX_LOG) this.entries.shift();
  }
}

function clamp(value: number, limits: { readonly min: number; readonly max: number }): number {
  if (!Number.isFinite(value)) return limits.min;
  return Math.min(limits.max, Math.max(limits.min, value));
}
