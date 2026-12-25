import { describe, expect, it } from 'vitest';
import { StateMachine, TRANSITIONS } from '../../src/sim/stateMachine';
import type { CookerState } from '../../src/sim/types';
import { cooker, events, runUntil } from './helpers';

const STATES = Object.keys(TRANSITIONS) as CookerState[];

/** A legal route from off to each state. */
const ROUTES: Record<CookerState, CookerState[]> = {
  off: [],
  idle: ['idle'],
  soaking: ['idle', 'soaking'],
  cooking: ['idle', 'cooking'],
  keepWarm: ['idle', 'cooking', 'keepWarm'],
  fault: ['idle', 'fault'],
};

describe('[REQ-27] transition table', () => {
  for (const from of STATES) {
    for (const to of STATES) {
      const legal = TRANSITIONS[from].includes(to);
      it(`${from} -> ${to} is ${legal ? 'allowed' : 'rejected'}`, () => {
        const machine = new StateMachine();
        for (const state of ROUTES[from]) machine.to(state);
        if (legal) {
          machine.to(to);
          expect(machine.current).toBe(to);
        } else {
          expect(() => {
            machine.to(to);
          }).toThrow('Illegal transition');
          expect(machine.current).toBe(from);
        }
      });
    }
  }
});

describe('[REQ-27] [REQ-33] transitions driven through the cooker', () => {
  it('off -> idle -> off with the plug', () => {
    const sim = cooker();
    expect(sim.snapshot().state).toBe('idle');
    sim.dispatch({ type: 'setPlugged', value: false });
    expect(sim.snapshot().state).toBe('off');
  });

  it('ignores every button while off', () => {
    const sim = cooker();
    sim.dispatch({ type: 'setPlugged', value: false });
    for (const type of ['start', 'cancel', 'toggleSoak', 'toggleKeepWarm', 'nextMode'] as const) {
      sim.dispatch({ type });
    }
    expect(sim.snapshot()).toMatchObject({
      state: 'off',
      mode: 'normal',
      soakSelected: false,
      keepWarmSelected: false,
    });
  });

  it('soaking -> cooking -> keepWarm -> idle over a full cycle', () => {
    const sim = cooker([{ type: 'toggleSoak' }, { type: 'toggleKeepWarm' }, { type: 'start' }]);
    expect(sim.snapshot().state).toBe('soaking');
    runUntil(sim, 'cooking');
    runUntil(sim, 'keepWarm');
    runUntil(sim, 'idle');
    expect(events(sim)).toEqual([
      'poweredOn',
      'soakingStarted',
      'cookingStarted',
      'boilingDetected',
      'cookingDone',
      'keepWarmStarted',
      'keepWarmDone',
    ]);
  });

  it.each(['soaking', 'cooking', 'keepWarm'] as const)('cancel: %s -> idle with the heater off', (state) => {
    const sim = cooker([{ type: 'toggleKeepWarm' }]);
    if (state === 'soaking') sim.dispatch({ type: 'toggleSoak' });
    sim.dispatch({ type: 'start' });
    runUntil(sim, state);
    sim.dispatch({ type: 'cancel' });
    expect(sim.snapshot()).toMatchObject({ state: 'idle', heaterWatts: 0, operating: false });
  });

  it.each(['soaking', 'cooking', 'keepWarm'] as const)('unplugging: %s -> off', (state) => {
    const sim = cooker([{ type: 'toggleKeepWarm' }]);
    if (state === 'soaking') sim.dispatch({ type: 'toggleSoak' });
    sim.dispatch({ type: 'start' });
    runUntil(sim, state);
    sim.dispatch({ type: 'setPlugged', value: false });
    expect(sim.snapshot()).toMatchObject({ state: 'off', heaterWatts: 0 });
  });

  it.each(['soaking', 'cooking', 'keepWarm'] as const)('pot removed: %s -> fault -> off', (state) => {
    const sim = cooker([{ type: 'toggleKeepWarm' }]);
    if (state === 'soaking') sim.dispatch({ type: 'toggleSoak' });
    sim.dispatch({ type: 'start' });
    runUntil(sim, state);
    sim.dispatch({ type: 'setPot', present: false });
    expect(sim.snapshot().state).toBe('fault');
    sim.dispatch({ type: 'setPlugged', value: false });
    expect(sim.snapshot()).toMatchObject({ state: 'off', fault: null });
  });
});
