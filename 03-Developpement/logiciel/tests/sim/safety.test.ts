import { describe, expect, it } from 'vitest';
import { Controller } from '../../src/sim/controller';
import { PowerSupply, ThermalCutoff } from '../../src/sim/hardware';
import type { ControllerEvent } from '../../src/sim/types';
import { cooker, events, runUntil } from './helpers';

const READY = { powered: true, temperature: 22, potPresent: true };

function runningController(): { controller: Controller; log: ControllerEvent[] } {
  const log: ControllerEvent[] = [];
  const controller = new Controller((event) => log.push(event));
  controller.step(0, READY);
  controller.start();
  return { controller, log };
}

describe('pot presence', () => {
  it('[REQ-10] refuses to start without the pot', () => {
    const sim = cooker([{ type: 'setPot', present: false }, { type: 'start' }]);
    expect(sim.snapshot()).toMatchObject({ state: 'idle', heaterWatts: 0 });
    expect(events(sim)).toContain('startRefusedNoPot');
  });

  it('[REQ-10] refuses soaking without the pot too', () => {
    const sim = cooker([{ type: 'toggleSoak' }, { type: 'setPot', present: false }, { type: 'start' }]);
    expect(sim.snapshot().state).toBe('idle');
  });

  it('[REQ-10] stops at once if the pot is removed, and clears only when it is back', () => {
    const sim = cooker([{ type: 'start' }]);
    sim.advance(60);
    sim.dispatch({ type: 'setPot', present: false });
    expect(sim.snapshot()).toMatchObject({ state: 'fault', fault: 'potMissing', heaterWatts: 0 });
    sim.dispatch({ type: 'cancel' });
    expect(sim.snapshot().state).toBe('fault');
    sim.dispatch({ type: 'setPot', present: true });
    sim.dispatch({ type: 'cancel' });
    expect(sim.snapshot().state).toBe('idle');
  });
});

describe('software limit at 140 °C', () => {
  it('[REQ-05] [REQ-11] cuts the heater at exactly 140 °C', () => {
    const { controller, log } = runningController();
    expect(controller.heaterDuty).toBe(1);
    controller.step(0.1, { ...READY, temperature: 140 });
    expect(controller.heaterDuty).toBe(0);
    expect(controller.fault).toBe('overTemperature');
    expect(log).toContain('fault:overTemperature');
  });

  it('[REQ-11] reports dry heating, not over-temperature, just below 140 °C', () => {
    const { controller } = runningController();
    controller.step(0.1, { ...READY, temperature: 139.9 });
    expect(controller.fault).toBe('dryHeating');
  });

  it('[REQ-11] can be acknowledged only after cooling', () => {
    const { controller, log } = runningController();
    controller.step(0.1, { ...READY, temperature: 141 });
    controller.cancel();
    expect(controller.state).toBe('fault');
    expect(log).toContain('faultClearRefused');
    controller.step(0.1, { ...READY, temperature: 80 });
    controller.cancel();
    expect(controller.state).toBe('idle');
  });

  it.each(['fast', 'normal', 'slow'] as const)('[REQ-05] stays far below 140 °C in a full %s cycle', (mode) => {
    const sim = cooker([{ type: 'selectMode', mode }, { type: 'toggleKeepWarm' }, { type: 'start' }]);
    let peak = 0;
    while (sim.snapshot().operating) {
      sim.advance(1);
      peak = Math.max(peak, sim.snapshot().temperature);
    }
    expect(peak).toBeLessThan(110);
  });
});

describe('hardware thermal cut-off', () => {
  it('[REQ-12] trips above 140 °C, not at 140 °C, and latches', () => {
    const cutoff = new ThermalCutoff();
    expect(cutoff.step(140)).toBe(false);
    expect(cutoff.step(140.01)).toBe(true);
    cutoff.step(20);
    expect(cutoff.tripped).toBe(true);
  });

  it('[REQ-12] resets only when cool', () => {
    const cutoff = new ThermalCutoff();
    cutoff.step(150);
    expect(cutoff.reset(100)).toBe(false);
    expect(cutoff.tripped).toBe(true);
    expect(cutoff.reset(40)).toBe(true);
    expect(cutoff.tripped).toBe(false);
  });

  it('[REQ-12] removes power whatever the software commands', () => {
    const supply = new PowerSupply();
    supply.plugged = true;
    expect(supply.heaterWatts(1, false)).toBeCloseTo(250);
    expect(supply.heaterWatts(1, true)).toBe(0);
  });

  it('[REQ-12] [REQ-40] protects the cooker when the sensor is stuck', () => {
    const sim = cooker([{ type: 'start' }]);
    sim.advance(300);
    sim.dispatch({ type: 'setSensor', condition: 'stuck' });
    for (let i = 0; i < 3 * 3600 && !sim.snapshot().cutoffTripped; i += 1) sim.advance(1);
    expect(sim.snapshot()).toMatchObject({ cutoffTripped: true, state: 'cooking', heaterWatts: 0 });
    let peak = sim.snapshot().temperature;
    for (let i = 0; i < 600; i += 1) {
      sim.advance(1);
      peak = Math.max(peak, sim.snapshot().temperature);
    }
    expect(peak).toBeLessThan(141);
  });

  it('[REQ-12] can be reset from the cooker once cool, and not before', () => {
    const sim = cooker([{ type: 'start' }]);
    sim.dispatch({ type: 'setSensor', condition: 'stuck' });
    for (let i = 0; i < 3 * 3600 && !sim.snapshot().cutoffTripped; i += 1) sim.advance(1);
    sim.dispatch({ type: 'resetCutoff' });
    expect(sim.snapshot().cutoffTripped).toBe(true);
    expect(events(sim).at(-1)).toBe('cutoffResetRefused');
    sim.dispatch({ type: 'cancel' });
    sim.advance(6 * 3600);
    sim.dispatch({ type: 'resetCutoff' });
    expect(sim.snapshot().cutoffTripped).toBe(false);
  });
});

describe('[REQ-40] disconnected sensor', () => {
  it('stops a running cycle and clears once reconnected', () => {
    const sim = cooker([{ type: 'start' }]);
    sim.advance(60);
    sim.dispatch({ type: 'setSensor', condition: 'disconnected' });
    expect(sim.snapshot()).toMatchObject({ state: 'fault', fault: 'sensorFailure', heaterWatts: 0 });
    sim.dispatch({ type: 'cancel' });
    expect(sim.snapshot().state).toBe('fault');
    sim.dispatch({ type: 'setSensor', condition: 'ok' });
    sim.dispatch({ type: 'cancel' });
    expect(sim.snapshot().state).toBe('idle');
  });

  it('prevents starting', () => {
    const sim = cooker([{ type: 'setSensor', condition: 'disconnected' }, { type: 'start' }]);
    expect(sim.snapshot()).toMatchObject({ state: 'fault', fault: 'sensorFailure' });
  });

  it.each([-21, 201, Number.NaN])('rejects an implausible reading of %d', (temperature) => {
    const { controller } = runningController();
    controller.step(0.1, { ...READY, temperature });
    expect(controller.fault).toBe('sensorFailure');
  });
});

describe('[REQ-37] no water', () => {
  it.each(['fast', 'normal', 'slow'] as const)('%s mode detects dry heating', (mode) => {
    const sim = cooker([{ type: 'setWater', grams: 0 }, { type: 'selectMode', mode }, { type: 'start' }]);
    runUntil(sim, 'fault', 3600);
    expect(sim.snapshot()).toMatchObject({ fault: 'dryHeating', heaterWatts: 0 });
    expect(sim.snapshot().temperature).toBeLessThan(110);
    expect(events(sim)).not.toContain('cookingDone');
  });

  it.each([0, 100, 300, 500])('detects it with %i g of rice, at low and high voltage', (grams) => {
    for (const factor of [0.9, 1.1]) {
      const sim = cooker([
        { type: 'setRice', grams },
        { type: 'setWater', grams: 0 },
        { type: 'setSupplyFactor', factor },
        { type: 'start' },
      ]);
      runUntil(sim, 'fault', 3600);
      expect(sim.snapshot().fault).toBe('dryHeating');
    }
  });

  it('detects water removed during heating', () => {
    const sim = cooker([{ type: 'start' }]);
    sim.advance(300);
    sim.dispatch({ type: 'removeWater' });
    runUntil(sim, 'fault', 3600);
    expect(sim.snapshot().fault).toBe('dryHeating');
  });

  it('can be acknowledged and restarted with water', () => {
    const sim = cooker([{ type: 'setWater', grams: 0 }, { type: 'start' }]);
    runUntil(sim, 'fault', 3600);
    sim.dispatch({ type: 'cancel' });
    sim.dispatch({ type: 'setWater', grams: 450 });
    sim.advance(30);
    sim.dispatch({ type: 'start' });
    runUntil(sim, 'idle');
    expect(events(sim)).toContain('cookingDone');
  });
});

describe('[REQ-38] overfilled pot', () => {
  it('boils over, spills to the safe level and raises no cooker fault', () => {
    const sim = cooker([{ type: 'overfill' }, { type: 'start' }]);
    expect(sim.snapshot().overfilled).toBe(true);
    runUntil(sim, 'idle', 12 * 3600);
    expect(events(sim)).toEqual(expect.arrayContaining(['overfilled', 'boilOver', 'cookingDone']));
    expect(sim.snapshot().overfilled).toBe(false);
  });

  it('does not boil over at the default fill', () => {
    const sim = cooker([{ type: 'start' }]);
    runUntil(sim, 'idle');
    expect(events(sim)).not.toContain('boilOver');
  });
});

describe('[REQ-39] lid left open', () => {
  it('cooks more slowly, with no fault', () => {
    const time = (open: boolean): number => {
      const sim = cooker([{ type: 'setLid', open }, { type: 'start' }]);
      runUntil(sim, 'idle');
      return sim.time;
    };
    expect(time(true)).toBeGreaterThan(time(false) * 1.1);
  });
});

describe('[REQ-41] power cut', () => {
  it('loses the cycle and returns to idle when power is back', () => {
    const sim = cooker([{ type: 'toggleKeepWarm' }, { type: 'start' }]);
    sim.advance(600);
    const hot = sim.snapshot().temperature;
    sim.dispatch({ type: 'setPowerCut', value: true });
    expect(sim.snapshot()).toMatchObject({ state: 'off', heaterWatts: 0, supplyVolts: 0 });
    sim.advance(600);
    expect(sim.snapshot().temperature).toBeLessThan(hot);
    sim.dispatch({ type: 'setPowerCut', value: false });
    sim.advance(60);
    expect(sim.snapshot()).toMatchObject({ state: 'idle', keepWarmSelected: false, heaterWatts: 0 });
  });

  it('does not power an unplugged cooker when the mains return', () => {
    const sim = cooker([{ type: 'setPowerCut', value: true }, { type: 'setPlugged', value: false }]);
    sim.dispatch({ type: 'setPowerCut', value: false });
    expect(sim.snapshot().state).toBe('off');
  });
});
