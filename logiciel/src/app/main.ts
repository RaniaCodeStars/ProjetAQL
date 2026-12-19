import { CookerScene, type SceneAction } from '../render/scene';
import { FixedStepClock } from '../sim/clock';
import { Simulation } from '../sim/simulation';

const host = document.querySelector<HTMLElement>('#scene');
if (!host) throw new Error('Missing #scene');

const sim = new Simulation();
const clock = new FixedStepClock();

function act(action: SceneAction): void {
  const s = sim.snapshot();
  switch (action) {
    case 'toggleLid':
      sim.dispatch({ type: 'setLid', open: !s.lidOpen });
      break;
    case 'togglePot':
      sim.dispatch({ type: 'setLid', open: true });
      sim.dispatch({ type: 'setPot', present: !s.potPresent });
      break;
    case 'togglePlug':
      sim.dispatch({ type: 'setPlugged', value: !s.plugged });
      break;
    default:
      scene.pressButton(action);
      sim.dispatch({ type: action });
  }
}

const scene = new CookerScene(host, act);

let last = performance.now();
function frame(now: number): void {
  // The first frame's timestamp can precede the start time.
  const dt = Math.max(0, now - last) / 1000;
  last = now;
  const steps = clock.steps(dt, 1);
  for (let i = 0; i < steps; i += 1) sim.step();
  scene.update(sim.snapshot(), Math.min(dt, 0.1));
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
