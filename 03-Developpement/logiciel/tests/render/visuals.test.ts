import { describe, expect, it } from 'vitest';
import { POT_DEPTH, toVisuals } from '../../src/render/visuals';
import { PHYSICS } from '../../src/sim/profiles';
import type { Simulation } from '../../src/sim/simulation';
import { cooker, runUntil } from '../sim/helpers';

const visuals = (sim: Simulation) => toVisuals(sim.snapshot());

function untilBoiling(sim: Simulation): Simulation {
  while (sim.snapshot().phase !== 'boiling') sim.step();
  return sim;
}

describe('[REQ-31] lid, pot and contents', () => {
  it('follows the lid, pot and plug', () => {
    const sim = cooker([{ type: 'setLid', open: true }, { type: 'setPot', present: false }]);
    expect(visuals(sim)).toMatchObject({ lidOpen: true, potPresent: false, plugged: true });
  });

  it('shows raw rice under water, and the largest load still fits the pot', () => {
    const { riceHeight, waterHeight } = visuals(cooker());
    expect(riceHeight).toBeGreaterThan(0);
    expect(waterHeight).toBeGreaterThan(riceHeight);
    const full = visuals(cooker([{ type: 'setRice', grams: 500 }, { type: 'setWater', grams: 1400 }]));
    expect(full.waterHeight).toBeLessThan(POT_DEPTH);
    expect(full.riceHeight).toBeLessThan(POT_DEPTH);
  });

  it('draws nothing for an empty pot', () => {
    const sim = cooker([{ type: 'setRice', grams: 0 }, { type: 'setWater', grams: 0 }]);
    expect(visuals(sim)).toMatchObject({ riceHeight: 0, waterHeight: 0 });
  });
});

describe('[REQ-16] plug', () => {
  it('matches the market', () => {
    expect(visuals(cooker()).plug).toBe('flatPins');
    expect(visuals(cooker([{ type: 'setMarket', market: 'asia' }])).plug).toBe('roundPins');
  });
});

describe('[REQ-07] [REQ-32] indicators', () => {
  it('are all dark without power', () => {
    const sim = cooker([{ type: 'toggleSoak' }, { type: 'setPlugged', value: false }]);
    expect(Object.values(visuals(sim).leds).some(Boolean)).toBe(false);
  });

  it('show the mode, the options and operation', () => {
    const sim = cooker([{ type: 'selectMode', mode: 'slow' }, { type: 'toggleKeepWarm' }, { type: 'start' }]);
    expect(visuals(sim).leds).toEqual({
      fast: false,
      normal: false,
      slow: true,
      soak: false,
      keepWarm: true,
      operating: true,
    });
  });
});

describe('[REQ-32] cooking feedback', () => {
  it('has no steam or bubbles when cold', () => {
    expect(visuals(cooker())).toMatchObject({ steam: 0, bubbles: 0, lidRattle: 0 });
  });

  it('steam grows with temperature', () => {
    const sim = cooker([{ type: 'start' }]);
    const levels = [0, 500, 300].map((seconds) => {
      sim.advance(seconds);
      return visuals(sim).steam;
    });
    levels.push(visuals(untilBoiling(sim)).steam);
    expect(levels).toEqual([...levels].sort((a, b) => a - b));
    expect(new Set(levels).size).toBe(4);
  });

  it('rattles the lid when boiling, but not when it is open', () => {
    const sim = untilBoiling(cooker([{ type: 'start' }]));
    expect(visuals(sim).lidRattle).toBeGreaterThan(0);
    sim.dispatch({ type: 'setLid', open: true });
    sim.step();
    expect(visuals(sim).lidRattle).toBe(0);
    expect(visuals(sim).bubbles).toBeGreaterThan(0.3);
  });

  it('water drops and rice swells from raw to cooked', () => {
    const sim = cooker([{ type: 'start' }]);
    const before = visuals(sim);
    expect(before.riceCooked).toBe(0);
    runUntil(sim, 'idle');
    const after = visuals(sim);
    expect(after.waterHeight).toBe(0);
    expect(after.riceCooked).toBeGreaterThan(0.95);
    expect(after.riceHeight).toBeGreaterThan(before.riceHeight);
  });

  it('the heater glows with its power', () => {
    expect(visuals(cooker()).heaterGlow).toBe(0);
    expect(visuals(cooker([{ type: 'start' }])).heaterGlow).toBeCloseTo(1);
  });

  it('[REQ-38] shows the boil-over', () => {
    const sim = cooker([{ type: 'overfill' }, { type: 'start' }]);
    while (!sim.snapshot().boiling) sim.step();
    expect(sim.snapshot().fillMillilitres).toBeGreaterThan(PHYSICS.safeFill);
    expect(visuals(sim).boilOver).toBe(true);
  });
});
