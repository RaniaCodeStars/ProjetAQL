import type { CookMode, Market, RiceType } from './types';

/** Values fixed by documents/project.pdf. Do not tune these. */
export const SPEC = {
  heaterWatts: 250,
  maxTemperature: 140,
  soakSeconds: 3600,
  keepWarmSeconds: 4 * 3600,
} as const;

/** Simulation step in seconds. */
export const TIME_STEP = 0.1;

export interface CookProfile {
  /** Warm hold before heating, or null. */
  readonly hold: { readonly celsius: number; readonly seconds: number } | null;
  readonly heatDuty: number;
  readonly boilDuty: number;
  /** Nominal boiling time for the default load; used only for the displayed estimate. */
  readonly nominalBoilSeconds: number;
}

/** Project assumption A-01: the PDF names the three modes but gives no curves. */
export const COOK_PROFILES: Readonly<Record<CookMode, CookProfile>> = {
  fast: { hold: null, heatDuty: 1, boilDuty: 1, nominalBoilSeconds: 1260 },
  normal: { hold: null, heatDuty: 1, boilDuty: 0.65, nominalBoilSeconds: 2100 },
  slow: { hold: { celsius: 60, seconds: 900 }, heatDuty: 1, boilDuty: 0.55, nominalBoilSeconds: 2400 },
};
export const COOK_MODES: readonly CookMode[] = ['fast', 'normal', 'slow'];

/** Project assumptions for the embedded software. */
export const CONTROL = {
  /** Free water cannot exceed 100 °C, so passing this means it is gone. */
  cookedTemperature: 105,
  plateauMin: 98.5,
  plateauMax: 103,
  plateauTolerance: 1,
  plateauSeconds: 60,
  keepWarmTemperature: 68,
  /** Heater duty per degree below target, for hold and keep-warm. */
  regulationGain: 0.2,
  sensorMin: -20,
  sensorMax: 200,
  overTemperatureClear: 100,
  buzzerSeconds: 3,
  nominalHeatSeconds: 840,
  nominalHeatRise: 80,
  minimumEstimateSeconds: 60,
} as const;

export interface RiceProperties {
  /** Water absorbed per gram of rice when fully cooked. */
  readonly absorption: number;
  /** Seconds at 100 °C to absorb it all. */
  readonly cookSeconds: number;
}

export const RICE: Readonly<Record<RiceType, RiceProperties>> = {
  white: { absorption: 1.1, cookSeconds: 900 },
  basmati: { absorption: 1.0, cookSeconds: 720 },
  brown: { absorption: 1.4, cookSeconds: 1800 },
};

export interface MarketProperties {
  readonly nominalVolts: number;
  readonly frequency: string;
  readonly plug: 'flatPins' | 'roundPins';
}

export const MARKETS: Readonly<Record<Market, MarketProperties>> = {
  america: { nominalVolts: 110, frequency: '60 Hz', plug: 'flatPins' },
  asia: { nominalVolts: 220, frequency: '50-60 Hz', plug: 'roundPins' },
};

/** Plausible physical constants; not calibrated against a real cooker. */
export const PHYSICS = {
  waterHeat: 4.186, // J/(g K)
  riceHeat: 1.6, // J/(g K)
  potHeat: 360, // J/K
  latentHeat: 2257, // J/g
  boilingPoint: 100,
  lossClosed: 0.3, // W/K
  lossOpen: 0.7, // W/K
  openSurfaceWatts: 20, // evaporative loss at 100 °C with the lid open
  /** Share of the dry rice mass absorbed by cold soaking. */
  soakAbsorption: 0.3,
  soakSeconds: 2400,
  hotAbsorptionStart: 60,
  riceMillilitresPerGram: 0.75,
  potCapacity: 1800, // mL
  safeFill: 1300, // mL; more than this boils over
  boilOverSeconds: 60,
  sensorLagSeconds: 2,
  sensorNoise: 0.15,
  cutoffResetTemperature: 60,
} as const;

export const LIMITS = {
  riceGrams: { min: 0, max: 500 },
  waterGrams: { min: 0, max: 1400 },
  ambient: { min: 0, max: 40 },
  supplyFactor: { min: 0.9, max: 1.1 },
  speed: { min: 1, max: 100 },
} as const;

export const DEFAULTS = {
  riceGrams: 300,
  waterGrams: 450,
  ambient: 22,
  overfillGrams: 1400,
} as const;

/** Water that cooks the rice fully: what it absorbs plus what boils off meanwhile. */
export function recommendedWater(type: RiceType, riceGrams: number): number {
  const { absorption, cookSeconds } = RICE[type];
  const steamPerSecond = 0.1; // at full power
  return Math.round((absorption * riceGrams + steamPerSecond * cookSeconds + 30) / 10) * 10;
}
