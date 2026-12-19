import type { CookerState } from './types';

/** Every permitted transition. Anything else is a programming error. */
export const TRANSITIONS: Readonly<Record<CookerState, readonly CookerState[]>> = {
  off: ['idle'],
  idle: ['off', 'soaking', 'cooking', 'fault'],
  soaking: ['off', 'idle', 'cooking', 'fault'],
  cooking: ['off', 'idle', 'keepWarm', 'fault'],
  keepWarm: ['off', 'idle', 'fault'],
  fault: ['off', 'idle'],
};

export class StateMachine {
  private state: CookerState = 'off';

  get current(): CookerState {
    return this.state;
  }

  get running(): boolean {
    return this.state === 'soaking' || this.state === 'cooking' || this.state === 'keepWarm';
  }

  to(next: CookerState): void {
    if (!TRANSITIONS[this.state].includes(next)) {
      throw new Error(`Illegal transition: ${this.state} -> ${next}`);
    }
    this.state = next;
  }
}
