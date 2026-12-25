import { DEFAULTS, PHYSICS as P, RICE } from './profiles';
import type { RiceType } from './types';

export interface PlantInput {
  readonly heaterWatts: number;
  readonly lidOpen: boolean;
  readonly potPresent: boolean;
  readonly ambient: number;
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** Pot and contents as one thermal mass, with boiling and water absorption. */
export class Plant {
  temperature: number;
  riceType: RiceType = 'white';
  riceGrams: number = DEFAULTS.riceGrams;
  freeWater: number = DEFAULTS.waterGrams;
  absorbed = 0;
  boiling = false;
  boilingOver = false;
  steamRate = 0;

  constructor(ambient: number) {
    this.temperature = ambient;
  }

  get heatCapacity(): number {
    return P.potHeat + P.riceHeat * this.riceGrams + P.waterHeat * (this.freeWater + this.absorbed);
  }

  get fill(): number {
    return this.freeWater + this.absorbed + this.riceGrams * P.riceMillilitresPerGram;
  }

  get overfilled(): boolean {
    return this.fill > P.safeFill;
  }

  /** Cold-soaked water softens the rice but does not cook it. */
  get doneness(): number {
    if (this.riceGrams === 0) return 0;
    const perGram = this.absorbed / this.riceGrams;
    return clamp01((perGram - P.soakAbsorption) / (RICE[this.riceType].absorption - P.soakAbsorption));
  }

  /** Replaces the contents with raw rice and fresh water at ambient temperature. */
  load(riceGrams: number, waterGrams: number, ambient: number): void {
    this.riceGrams = riceGrams;
    this.freeWater = waterGrams;
    this.absorbed = 0;
    const total = this.heatCapacity;
    this.temperature = (P.potHeat * this.temperature + (total - P.potHeat) * ambient) / total;
  }

  /** Tops the free water up to a level, mixing in water at ambient temperature. */
  topUp(waterGrams: number, ambient: number): void {
    const added = waterGrams - this.freeWater;
    if (added <= 0) return;
    const before = this.heatCapacity;
    const addedHeat = added * P.waterHeat;
    this.temperature = (before * this.temperature + addedHeat * ambient) / (before + addedHeat);
    this.freeWater = waterGrams;
  }

  step(dt: number, input: PlantInput): void {
    const exposed = input.lidOpen || !input.potPresent;
    const excess = this.temperature - input.ambient;

    // Surface evaporation with the lid open, only while there is free water.
    let surfaceWatts = 0;
    if (exposed && this.freeWater > 0 && excess > 0) {
      surfaceWatts = P.openSurfaceWatts * clamp01(this.temperature / P.boilingPoint) ** 3;
    }
    const surfaceSteam = Math.min(this.freeWater, (surfaceWatts * dt) / P.latentHeat);
    this.freeWater -= surfaceSteam;

    const loss = (exposed ? P.lossOpen : P.lossClosed) * excess;
    const heat = input.potPresent ? input.heaterWatts : 0;
    const capacity = this.heatCapacity;
    this.temperature += ((heat - loss) * dt - surfaceSteam * P.latentHeat) / capacity;

    // Free water pins the temperature at 100 °C; the excess energy makes steam.
    let boilSteam = 0;
    if (this.freeWater > 0 && this.temperature > P.boilingPoint) {
      const surplus = (this.temperature - P.boilingPoint) * capacity;
      boilSteam = Math.min(this.freeWater, surplus / P.latentHeat);
      this.freeWater -= boilSteam;
      this.temperature = P.boilingPoint + (surplus - boilSteam * P.latentHeat) / capacity;
    }
    this.boiling = boilSteam > 0;
    this.steamRate = (surfaceSteam + boilSteam) / dt;

    this.boilingOver = this.boiling && this.overfilled;
    if (this.boilingOver) {
      const spill = ((this.fill - P.safeFill) * dt) / P.boilOverSeconds;
      this.freeWater = Math.max(0, this.freeWater - spill);
    }
    this.absorb(dt);
  }

  private absorb(dt: number): void {
    const rice = RICE[this.riceType];
    const soakLimit = P.soakAbsorption * this.riceGrams;
    const fullLimit = rice.absorption * this.riceGrams;
    const heat = clamp01((this.temperature - P.hotAbsorptionStart) / (P.boilingPoint - P.hotAbsorptionStart));
    let rate = (heat * fullLimit) / rice.cookSeconds;
    if (this.absorbed < soakLimit) rate += soakLimit / P.soakSeconds;
    const limit = heat > 0 ? fullLimit : soakLimit;
    const amount = Math.max(0, Math.min(rate * dt, this.freeWater, limit - this.absorbed));
    this.absorbed += amount;
    this.freeWater -= amount;
  }
}
