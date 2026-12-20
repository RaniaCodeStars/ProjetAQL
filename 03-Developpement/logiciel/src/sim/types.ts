export type CookerState = 'off' | 'idle' | 'soaking' | 'cooking' | 'keepWarm' | 'fault';
export type CookMode = 'fast' | 'normal' | 'slow';
export type RiceType = 'white' | 'basmati' | 'brown';
export type Market = 'america' | 'asia';
export type FaultCode = 'potMissing' | 'overTemperature' | 'dryHeating' | 'sensorFailure';
export type SensorCondition = 'ok' | 'disconnected' | 'stuck';
/** Sub-phase of the cooking state. */
export type CookPhase = 'hold' | 'heating' | 'boiling';

export type ControllerEvent =
  | 'poweredOn'
  | 'poweredOff'
  | 'startRefusedNoPot'
  | 'soakingStarted'
  | 'cookingStarted'
  | 'boilingDetected'
  | 'cookingDone'
  | 'keepWarmStarted'
  | 'keepWarmDone'
  | 'cancelled'
  | 'faultCleared'
  | 'faultClearRefused'
  | `fault:${FaultCode}`;

/** Things only the simulator knows: the real cooker could not report them. */
export type SimulatorEvent =
  | 'unplugged'
  | 'powerCut'
  | 'powerRestored'
  | 'potRemoved'
  | 'potInserted'
  | 'lidOpened'
  | 'lidClosed'
  | 'waterRemoved'
  | 'overfilled'
  | 'boilOver'
  | 'sensorOk'
  | 'sensorDisconnected'
  | 'sensorStuck'
  | 'cutoffTripped'
  | 'cutoffReset'
  | 'cutoffResetRefused';

export interface LogEntry {
  readonly id: number;
  /** Simulated seconds since start. */
  readonly time: number;
  readonly source: 'cooker' | 'simulator';
  readonly event: ControllerEvent | SimulatorEvent;
}

export type Command =
  | { readonly type: 'setPlugged'; readonly value: boolean }
  | { readonly type: 'setPowerCut'; readonly value: boolean }
  | { readonly type: 'setPot'; readonly present: boolean }
  | { readonly type: 'setLid'; readonly open: boolean }
  | { readonly type: 'selectMode'; readonly mode: CookMode }
  | { readonly type: 'nextMode' }
  | { readonly type: 'toggleSoak' }
  | { readonly type: 'toggleKeepWarm' }
  | { readonly type: 'start' }
  | { readonly type: 'cancel' }
  | { readonly type: 'setRice'; readonly grams: number }
  | { readonly type: 'setWater'; readonly grams: number }
  | { readonly type: 'setRiceType'; readonly riceType: RiceType }
  | { readonly type: 'setAmbient'; readonly celsius: number }
  | { readonly type: 'setMarket'; readonly market: Market }
  | { readonly type: 'setSupplyFactor'; readonly factor: number }
  | { readonly type: 'removeWater' }
  | { readonly type: 'overfill' }
  | { readonly type: 'setSensor'; readonly condition: SensorCondition }
  | { readonly type: 'resetCutoff' };

export interface Snapshot {
  readonly time: number;
  readonly state: CookerState;
  readonly phase: CookPhase | null;
  readonly fault: FaultCode | null;
  readonly mode: CookMode;
  readonly soakSelected: boolean;
  readonly keepWarmSelected: boolean;
  /** Seconds in the current cycle, or null when none is running. */
  readonly cycleElapsed: number | null;
  readonly remaining: number | null;
  readonly remainingIsEstimate: boolean;
  readonly operating: boolean;
  readonly buzzer: boolean;

  readonly plugged: boolean;
  readonly powerCut: boolean;
  readonly market: Market;
  readonly supplyVolts: number;
  readonly potPresent: boolean;
  readonly lidOpen: boolean;
  readonly sensorCondition: SensorCondition;
  /** What the cooker's software reads; null when disconnected. */
  readonly measuredTemperature: number | null;
  readonly cutoffTripped: boolean;
  readonly heaterWatts: number;

  readonly temperature: number;
  readonly ambient: number;
  readonly riceType: RiceType;
  readonly riceGrams: number;
  readonly freeWaterGrams: number;
  readonly absorbedWaterGrams: number;
  readonly fillMillilitres: number;
  readonly overfilled: boolean;
  /** 0 = raw, 1 = fully cooked. */
  readonly doneness: number;
  readonly boiling: boolean;
  readonly steamGramsPerSecond: number;
  readonly boilingOver: boolean;
}
