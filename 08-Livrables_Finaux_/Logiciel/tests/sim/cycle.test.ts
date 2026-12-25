import { describe, expect, it } from 'vitest';
import { COOK_MODES, SPEC } from '../../src/sim/profiles';
import type { CookMode, RiceType } from '../../src/sim/types';
import { cooker, eventTime, events, runUntil } from './helpers';

function cookTime(mode: CookMode): number {
  const sim = cooker([{ type: 'selectMode', mode }, { type: 'start' }]);
  runUntil(sim, 'idle');
  return eventTime(sim, 'cookingDone');
}

describe('cooking modes', () => {
  it('[REQ-01] fast is shorter than normal, and normal shorter than slow', () => {
    expect(cookTime('fast')).toBeLessThan(cookTime('normal'));
    expect(cookTime('normal')).toBeLessThan(cookTime('slow'));
  });

  it.each(COOK_MODES)('[REQ-01] %s mode fully cooks the default load', (mode) => {
    const sim = cooker([{ type: 'selectMode', mode }, { type: 'start' }]);
    runUntil(sim, 'idle');
    expect(sim.snapshot().doneness).toBeGreaterThan(0.95);
  });

  it('[REQ-02] slow mode holds 60 °C first, while fast goes straight to the boil', () => {
    const slow = cooker([{ type: 'selectMode', mode: 'slow' }, { type: 'start' }]);
    const fast = cooker([{ type: 'selectMode', mode: 'fast' }, { type: 'start' }]);
    slow.advance(880);
    fast.advance(880);
    expect(slow.snapshot().phase).toBe('hold');
    expect(slow.snapshot().temperature).toBeGreaterThan(57);
    expect(slow.snapshot().temperature).toBeLessThan(61);
    expect(fast.snapshot().temperature).toBeGreaterThan(95);
  });

  it('[REQ-02] normal mode reduces power at the boil and fast does not', () => {
    const power = (mode: CookMode): number => {
      const sim = cooker([{ type: 'selectMode', mode }, { type: 'start' }]);
      while (sim.snapshot().phase !== 'boiling') sim.step();
      return sim.snapshot().heaterWatts;
    };
    expect(power('fast')).toBeCloseTo(250);
    expect(power('normal')).toBeLessThan(200);
  });
});

describe('[REQ-09] buttons', () => {
  it('cycles through the three modes from the mode button', () => {
    const sim = cooker();
    const seen = [0, 1, 2].map(() => {
      sim.dispatch({ type: 'nextMode' });
      return sim.snapshot().mode;
    });
    expect(seen).toEqual(['slow', 'fast', 'normal']);
  });

  it('toggles soaking and keep-warm', () => {
    const sim = cooker([{ type: 'toggleSoak' }, { type: 'toggleKeepWarm' }]);
    expect(sim.snapshot()).toMatchObject({ soakSelected: true, keepWarmSelected: true });
    sim.dispatch({ type: 'toggleSoak' });
    sim.dispatch({ type: 'toggleKeepWarm' });
    expect(sim.snapshot()).toMatchObject({ soakSelected: false, keepWarmSelected: false });
  });

  it('locks mode and soaking during a cycle but still accepts keep-warm', () => {
    const sim = cooker([{ type: 'start' }]);
    sim.dispatch({ type: 'nextMode' });
    sim.dispatch({ type: 'toggleSoak' });
    sim.dispatch({ type: 'toggleKeepWarm' });
    expect(sim.snapshot()).toMatchObject({ mode: 'normal', soakSelected: false, keepWarmSelected: true });
  });
});

describe('soaking', () => {
  it('[REQ-03] lasts exactly 1 hour with the heater off, then cooks', () => {
    const sim = cooker([{ type: 'toggleSoak' }, { type: 'start' }]);
    sim.advance(1800);
    expect(sim.snapshot().heaterWatts).toBe(0);
    runUntil(sim, 'cooking');
    const duration = eventTime(sim, 'cookingStarted') - eventTime(sim, 'soakingStarted');
    expect(duration).toBeCloseTo(3600, 5);
    expect(SPEC.soakSeconds).toBe(3600);
  });

  it('[REQ-03] hydrates the rice without cooking it', () => {
    const sim = cooker([{ type: 'toggleSoak' }, { type: 'start' }]);
    sim.advance(3590);
    expect(sim.snapshot().absorbedWaterGrams).toBeGreaterThan(80);
    expect(sim.snapshot().doneness).toBeLessThan(0.001);
  });
});

describe('keep-warm', () => {
  it('[REQ-04] lasts exactly 4 hours, then stops', () => {
    const sim = cooker([{ type: 'toggleKeepWarm' }, { type: 'start' }]);
    runUntil(sim, 'keepWarm');
    runUntil(sim, 'idle');
    const duration = eventTime(sim, 'keepWarmDone') - eventTime(sim, 'keepWarmStarted');
    expect(duration).toBeCloseTo(14400, 5);
    expect(SPEC.keepWarmSeconds).toBe(14400);
    expect(sim.snapshot().heaterWatts).toBe(0);
  });

  it('[REQ-04] holds the rice near 68 °C', () => {
    const sim = cooker([{ type: 'toggleKeepWarm' }, { type: 'start' }]);
    runUntil(sim, 'keepWarm');
    sim.advance(3.5 * 3600);
    expect(sim.snapshot().temperature).toBeGreaterThan(66);
    expect(sim.snapshot().temperature).toBeLessThan(69);
  });

  it('[REQ-29] follows the cooking cut-off automatically when selected', () => {
    const sim = cooker([{ type: 'toggleKeepWarm' }, { type: 'start' }]);
    runUntil(sim, 'keepWarm');
    expect(events(sim).slice(-2)).toEqual(['cookingDone', 'keepWarmStarted']);
  });

  it('[REQ-04] [REQ-29] is skipped when not selected', () => {
    const sim = cooker([{ type: 'start' }]);
    runUntil(sim, 'idle');
    sim.advance(60);
    expect(sim.snapshot().state).toBe('idle');
    expect(events(sim)).not.toContain('keepWarmStarted');
  });
});

describe('thermostat cut-off', () => {
  it('[REQ-29] ends cooking just after the free water is gone', () => {
    const sim = cooker([{ type: 'start' }]);
    let dryAt = 0;
    while (sim.snapshot().state === 'cooking') {
      if (dryAt === 0 && sim.snapshot().freeWaterGrams <= 0) dryAt = sim.time;
      sim.step();
    }
    const delay = eventTime(sim, 'cookingDone') - dryAt;
    expect(dryAt).toBeGreaterThan(0);
    expect(delay).toBeGreaterThan(0);
    expect(delay).toBeLessThan(180);
    expect(sim.snapshot().temperature).toBeLessThan(107);
    expect(sim.snapshot().heaterWatts).toBe(0);
  });
});

describe('display, indicator and buzzer', () => {
  it('[REQ-06] counts soaking and keep-warm down exactly', () => {
    const sim = cooker([{ type: 'toggleSoak' }, { type: 'toggleKeepWarm' }, { type: 'start' }]);
    sim.advance(600);
    expect(sim.snapshot().remaining).toBeCloseTo(3000, 5);
    expect(sim.snapshot().remainingIsEstimate).toBe(false);
    runUntil(sim, 'cooking');
    runUntil(sim, 'keepWarm');
    sim.advance(3600);
    expect(sim.snapshot().remaining).toBeCloseTo(10800, 5);
  });

  it.each(COOK_MODES)('[REQ-06] estimates %s cooking time within 15 percent for the default load', (mode) => {
    const sim = cooker([{ type: 'selectMode', mode }, { type: 'start' }]);
    const estimate = sim.snapshot().remaining ?? 0;
    expect(sim.snapshot().remainingIsEstimate).toBe(true);
    runUntil(sim, 'idle');
    expect(Math.abs(estimate / eventTime(sim, 'cookingDone') - 1)).toBeLessThan(0.15);
  });

  it('[REQ-06] shows no time when idle', () => {
    expect(cooker().snapshot().remaining).toBeNull();
  });

  it('[REQ-07] indicator is on only while a cycle runs', () => {
    const sim = cooker([{ type: 'toggleSoak' }, { type: 'toggleKeepWarm' }]);
    expect(sim.snapshot().operating).toBe(false);
    sim.dispatch({ type: 'start' });
    for (const state of ['soaking', 'cooking', 'keepWarm'] as const) {
      runUntil(sim, state);
      expect(sim.snapshot().operating).toBe(true);
    }
    runUntil(sim, 'idle');
    expect(sim.snapshot().operating).toBe(false);
  });

  it.each([true, false])('[REQ-08] buzzer sounds briefly when cooking ends (keep-warm: %s)', (keepWarm) => {
    const sim = cooker([{ type: 'start' }]);
    if (keepWarm) sim.dispatch({ type: 'toggleKeepWarm' });
    while (sim.snapshot().state === 'cooking') {
      expect(sim.snapshot().buzzer).toBe(false);
      sim.advance(1);
    }
    expect(sim.snapshot().buzzer).toBe(true);
    sim.advance(5);
    expect(sim.snapshot().buzzer).toBe(false);
  });
});

describe('[REQ-35] rice types', () => {
  const finish = (riceType: RiceType, grams = 450): { time: number; doneness: number } => {
    const sim = cooker([{ type: 'setRiceType', riceType }, { type: 'setWater', grams }, { type: 'start' }]);
    runUntil(sim, 'idle');
    return { time: eventTime(sim, 'cookingDone'), doneness: sim.snapshot().doneness };
  };

  it('brown rice stays undercooked with the water that suits white rice', () => {
    expect(finish('white').doneness).toBeGreaterThan(0.95);
    expect(finish('brown').doneness).toBeLessThan(0.95);
    expect(finish('brown', 650).doneness).toBeGreaterThan(0.95);
  });

  it('changes the cooking time', () => {
    const times = [finish('white').time, finish('basmati').time, finish('brown').time];
    expect(new Set(times).size).toBe(3);
  });
});
