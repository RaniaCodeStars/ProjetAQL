import { MARKETS, PHYSICS } from '../sim/profiles';
import type { MarketProperties } from '../sim/profiles';
import type { Snapshot } from '../sim/types';
import { displayText } from '../ui/text';

/** Scene units are decimetres, so 1 litre is 1 cubic unit. */
export const POT_RADIUS = 0.85;
export const POT_DEPTH = 0.9;
const POT_AREA = Math.PI * POT_RADIUS ** 2;
/** Loose grains leave gaps that water fills. */
const RICE_PACKING = 0.6;

export type LedName = 'fast' | 'normal' | 'slow' | 'soak' | 'keepWarm' | 'operating';
export const LED_NAMES: readonly LedName[] = ['fast', 'normal', 'slow', 'soak', 'keepWarm', 'operating'];

export interface Visuals {
  readonly lidOpen: boolean;
  readonly potPresent: boolean;
  readonly plugged: boolean;
  readonly plug: MarketProperties['plug'];
  readonly display: { readonly main: string; readonly sub: string };
  readonly fault: boolean;
  readonly leds: Readonly<Record<LedName, boolean>>;
  /** Heights above the pot floor; 0 means nothing to draw. */
  readonly waterHeight: number;
  readonly riceHeight: number;
  /** 0 = raw, 1 = cooked. */
  readonly riceCooked: number;
  readonly brownRice: boolean;
  /** Effects, each from 0 to 1. */
  readonly steam: number;
  readonly bubbles: number;
  readonly lidRattle: number;
  readonly boilOver: boolean;
  readonly heaterGlow: number;
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const height = (millilitres: number): number => millilitres / 1000 / POT_AREA;

/** Everything the 3D view shows, derived from engine state alone. */
export function toVisuals(s: Snapshot): Visuals {
  const powered = s.state !== 'off';
  const hasWater = s.freeWaterGrams > 0.5;
  const solid = s.riceGrams * PHYSICS.riceMillilitresPerGram;
  const bed = s.riceGrams > 0 ? solid / RICE_PACKING + s.absorbedWaterGrams : 0;

  // Wisps appear from about 50 °C on wet contents and grow with temperature;
  // actual evaporation drives the rest.
  const wet = s.freeWaterGrams + s.absorbedWaterGrams > 0;
  const wisps = wet ? 0.3 * clamp01((s.temperature - 50) / 50) : 0;
  const boil = s.boiling ? clamp01(s.steamGramsPerSecond / 0.1) : 0;
  const simmer = hasWater ? 0.25 * clamp01((s.temperature - 85) / 15) : 0;

  return {
    lidOpen: s.lidOpen,
    potPresent: s.potPresent,
    plugged: s.plugged,
    plug: MARKETS[s.market].plug,
    display: displayText(s),
    fault: s.state === 'fault',
    leds: {
      fast: powered && s.mode === 'fast',
      normal: powered && s.mode === 'normal',
      slow: powered && s.mode === 'slow',
      soak: powered && s.soakSelected,
      keepWarm: powered && s.keepWarmSelected,
      operating: s.operating,
    },
    waterHeight: hasWater ? height(s.fillMillilitres) : 0,
    riceHeight: height(bed),
    riceCooked: s.doneness,
    brownRice: s.riceType === 'brown',
    steam: clamp01(wisps + 0.7 * boil),
    bubbles: s.boiling ? 0.4 + 0.6 * boil : simmer,
    lidRattle: s.boiling && !s.lidOpen && s.potPresent ? boil : 0,
    boilOver: s.boilingOver,
    heaterGlow: clamp01(s.heaterWatts / 250),
  };
}
