import { Simulation, type SimulationOptions } from '../../src/sim/simulation';
import type { Command, CookerState, LogEntry } from '../../src/sim/types';

/** A plugged-in cooker with the default load, after the given commands. */
export function cooker(commands: readonly Command[] = [], options: SimulationOptions = {}): Simulation {
  const sim = new Simulation(options);
  sim.dispatch({ type: 'setPlugged', value: true });
  for (const command of commands) sim.dispatch(command);
  return sim;
}

/** Advances until the state is reached; fails rather than looping forever. */
export function runUntil(sim: Simulation, state: CookerState, limitSeconds = 8 * 3600): void {
  const end = sim.time + limitSeconds;
  while (sim.snapshot().state !== state) {
    if (sim.time >= end) throw new Error(`Never reached ${state}; still ${sim.snapshot().state}`);
    sim.step();
  }
}

export function events(sim: Simulation): LogEntry['event'][] {
  return sim.log.map((entry) => entry.event);
}

export function eventTime(sim: Simulation, event: LogEntry['event']): number {
  const entry = sim.log.find((e) => e.event === event);
  if (!entry) throw new Error(`No ${event} event`);
  return entry.time;
}
