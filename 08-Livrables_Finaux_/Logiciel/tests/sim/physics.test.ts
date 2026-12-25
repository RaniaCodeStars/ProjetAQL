import { describe, expect, it } from 'vitest';
import { FixedStepClock } from '../../src/sim/clock';
import { Plant } from '../../src/sim/plant';
import { MARKETS, PHYSICS, SPEC } from '../../src/sim/profiles';
import { cooker, events, runUntil } from './helpers';

const CLOSED = { lidOpen: false, potPresent: true, ambient: 20 };

describe('[REQ-28] thermal model', () => {
  it('heats at power over heat capacity when there is no loss', () => {
    const plant = new Plant(20);
    const expected = 250 / plant.heatCapacity;
    plant.step(0.1, { ...CLOSED, heaterWatts: 250 });
    expect((plant.temperature - 20) / 0.1).toBeCloseTo(expected, 6);
  });

  it('stays at 100 °C while water remains, and evaporates it at the expected rate', () => {
    const plant = new Plant(20);
    plant.load(0, 500, 20);
    plant.temperature = 100;
    for (let i = 0; i < 6000; i += 1) plant.step(0.1, { ...CLOSED, heaterWatts: 250 });
    expect(plant.temperature).toBeCloseTo(PHYSICS.boilingPoint, 6);
    const expected = (600 * (250 - PHYSICS.lossClosed * 80)) / PHYSICS.latentHeat;
    expect(500 - plant.freeWater).toBeCloseTo(expected, 0);
  });

  it('rises above 100 °C only once the free water is gone', () => {
    const plant = new Plant(20);
    plant.load(0, 10, 20);
    plant.temperature = 100;
    while (plant.freeWater > 0) {
      expect(plant.temperature).toBeLessThanOrEqual(PHYSICS.boilingPoint + 1e-6);
      plant.step(0.1, { ...CLOSED, heaterWatts: 250 });
    }
    for (let i = 0; i < 100; i += 1) plant.step(0.1, { ...CLOSED, heaterWatts: 250 });
    expect(plant.temperature).toBeGreaterThan(101);
  });

  it('cools towards ambient along the exact exponential', () => {
    const plant = new Plant(80);
    const timeConstant = plant.heatCapacity / PHYSICS.lossClosed;
    for (let i = 0; i < 100_000; i += 1) plant.step(0.1, { ...CLOSED, heaterWatts: 0 });
    expect(plant.temperature).toBeCloseTo(20 + 60 * Math.exp(-10_000 / timeConstant), 2);
  });

  it('mixes added water at its own temperature', () => {
    const plant = new Plant(80);
    plant.topUp(1400, 20);
    expect(plant.freeWater).toBe(1400);
    expect(plant.temperature).toBeLessThan(60);
  });

  it('[REQ-34] a colder room makes cooking longer', () => {
    const time = (celsius: number): number => {
      const sim = cooker([{ type: 'setAmbient', celsius }, { type: 'setWater', grams: 450 }, { type: 'start' }]);
      runUntil(sim, 'idle');
      return sim.time;
    };
    expect(time(5)).toBeGreaterThan(time(35));
  });
});

describe('markets and supply', () => {
  it('[REQ-14] uses 110 V/60 Hz in America and 220 V/50-60 Hz in Asia', () => {
    expect(MARKETS.america).toMatchObject({ nominalVolts: 110, frequency: '60 Hz' });
    expect(MARKETS.asia).toMatchObject({ nominalVolts: 220, frequency: '50-60 Hz' });
  });

  it('[REQ-16] gives each market its own plug', () => {
    expect(MARKETS.america.plug).not.toBe(MARKETS.asia.plug);
  });

  it.each(['america', 'asia'] as const)('[REQ-13] [REQ-14] draws 250 W at nominal voltage in %s', (market) => {
    const sim = cooker([{ type: 'setMarket', market }, { type: 'start' }]);
    expect(SPEC.heaterWatts).toBe(250);
    expect(sim.snapshot().heaterWatts).toBeCloseTo(250, 6);
    expect(sim.snapshot().supplyVolts).toBe(MARKETS[market].nominalVolts);
  });

  for (const market of ['america', 'asia'] as const) {
    for (const factor of [0.9, 1, 1.1]) {
      it(`[REQ-15] completes a cycle in ${market} at ${String(factor * 100)} % of nominal voltage`, () => {
        const sim = cooker([
          { type: 'setMarket', market },
          { type: 'setSupplyFactor', factor },
          { type: 'start' },
        ]);
        runUntil(sim, 'idle');
        expect(events(sim)).toContain('cookingDone');
        expect(sim.snapshot().doneness).toBeGreaterThan(0.95);
      });
    }
  }

  it('[REQ-14] cannot change market during a cycle', () => {
    const sim = cooker([{ type: 'start' }, { type: 'setMarket', market: 'asia' }]);
    expect(sim.snapshot().market).toBe('america');
  });
});

describe('load', () => {
  it('[REQ-34] keeps rice, water and ambient within limits', () => {
    const sim = cooker([
      { type: 'setRice', grams: 9999 },
      { type: 'setWater', grams: -5 },
      { type: 'setAmbient', celsius: Number.NaN },
    ]);
    expect(sim.snapshot()).toMatchObject({ riceGrams: 500, freeWaterGrams: 0, ambient: 0 });
  });

  it('[REQ-34] locks the contents during a cycle', () => {
    const sim = cooker([{ type: 'start' }, { type: 'setRice', grams: 100 }, { type: 'setWater', grams: 100 }]);
    expect(sim.snapshot()).toMatchObject({ riceGrams: 300, freeWaterGrams: 450 });
  });

  it('[REQ-17] keeps the contents when the pot is taken out and put back', () => {
    const sim = cooker([{ type: 'setPot', present: false }]);
    expect(sim.snapshot()).toMatchObject({ potPresent: false, riceGrams: 300, freeWaterGrams: 450 });
    sim.dispatch({ type: 'setPot', present: true });
    expect(sim.snapshot().potPresent).toBe(true);
  });
});

describe('time and determinism', () => {
  const record = (seed: number): string => {
    const sim = cooker([{ type: 'toggleKeepWarm' }, { type: 'start' }], { seed });
    const samples: unknown[] = [];
    for (let i = 0; i < 100; i += 1) {
      sim.advance(60);
      samples.push(sim.snapshot());
    }
    return JSON.stringify([samples, sim.log]);
  };

  it('[REQ-26] the same seed gives an identical run, and another seed differs', () => {
    expect(record(7)).toBe(record(7));
    expect(record(7)).not.toBe(record(8));
  });

  it('[REQ-26] the frame rate does not change the number of steps', () => {
    const total = (fps: number): number => {
      const clock = new FixedStepClock();
      let steps = 0;
      for (let i = 0; i < fps * 10; i += 1) steps += clock.steps(1 / fps, 10);
      return steps;
    };
    expect(Math.abs(total(60) - 1000)).toBeLessThanOrEqual(1);
    expect(Math.abs(total(25) - 1000)).toBeLessThanOrEqual(1);
  });

  it('[REQ-19] [REQ-34] scales time from 1x to 100x and clamps beyond', () => {
    const steps = (speed: number): number => {
      const clock = new FixedStepClock();
      let sum = 0;
      for (let i = 0; i < 10; i += 1) sum += clock.steps(0.1, speed);
      return sum;
    };
    expect(steps(1)).toBe(10);
    expect(steps(100)).toBe(1000);
    expect(steps(5000)).toBe(1000);
    expect(steps(0)).toBe(10);
  });

  it('[REQ-18] [REQ-19] [REQ-25] runs soaking, cooking and keep-warm headless in accelerated time', () => {
    const sim = cooker([{ type: 'toggleSoak' }, { type: 'toggleKeepWarm' }, { type: 'start' }]);
    runUntil(sim, 'cooking');
    runUntil(sim, 'idle');
    expect(sim.time).toBeGreaterThan(5 * 3600);
    expect('document' in globalThis).toBe(false);
  });

  it('[REQ-36] log entries carry the simulated time and their source', () => {
    const sim = cooker();
    sim.advance(12.5);
    sim.dispatch({ type: 'setLid', open: true });
    expect(sim.log.at(-1)).toMatchObject({ time: 12.5, source: 'simulator', event: 'lidOpened' });
  });
});
