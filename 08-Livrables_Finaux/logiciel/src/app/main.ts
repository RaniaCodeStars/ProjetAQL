import type { PanelButton } from '../render/controlPanel';
import { CookerScene, type SceneAction } from '../render/scene';
import { FixedStepClock } from '../sim/clock';
import { recommendedWater } from '../sim/profiles';
import { Simulation } from '../sim/simulation';
import type { Command, LogEntry } from '../sim/types';
import { Buzzer } from '../ui/buzzer';
import { ControlsPanel } from '../ui/controls';
import { el, setText } from '../ui/dom';
import { History } from '../ui/history';
import { bannerText, isNotice } from '../ui/telemetry';
import { TelemetryPanel } from '../ui/telemetryPanel';
import { formatTime } from '../ui/text';

const PANEL_REFRESH_MS = 100;
const NOTICE_MS = 5000;
const PANEL_BUTTONS: readonly string[] = ['nextMode', 'toggleSoak', 'toggleKeepWarm', 'start', 'cancel'];

const sim = new Simulation();
const clock = new FixedStepClock();
const history = new History();
const buzzer = new Buzzer();
let speed = 1;
let lastLogId = 0;
let notice: { readonly entry: LogEntry; readonly until: number } | null = null;

function send(command: Command): void {
  if (PANEL_BUTTONS.includes(command.type)) scene.pressButton(command.type as PanelButton);
  sim.dispatch(command);
}

/** The lid has to be open to move the pot. */
function togglePot(): void {
  const { potPresent } = sim.snapshot();
  send({ type: 'setLid', open: true });
  send({ type: 'setPot', present: !potPresent });
}

function refill(): void {
  const { riceType, riceGrams } = sim.snapshot();
  send({ type: 'setRice', grams: riceGrams });
  send({ type: 'setWater', grams: recommendedWater(riceType, riceGrams) });
}

function onSceneAction(action: SceneAction): void {
  const s = sim.snapshot();
  if (action === 'toggleLid') send({ type: 'setLid', open: !s.lidOpen });
  else if (action === 'togglePot') togglePot();
  else if (action === 'togglePlug') send({ type: 'setPlugged', value: !s.plugged });
  else send({ type: action });
}

const controls = new ControlsPanel({
  command: send,
  togglePot,
  refill,
  setSpeed: (value) => {
    speed = value;
  },
});
const telemetry = new TelemetryPanel(() => {
  send({ type: 'resetCutoff' });
});
const banner = el('p', { class: 'banner', role: 'alert', 'data-testid': 'banner', hidden: '' });
const view = el('main', { id: 'scene', 'aria-label': 'Vue 3D du cuiseur de riz' }, banner);
const dock = el('div', { class: 'dock' }, controls.faults, telemetry.journal);
document.querySelector('#app')?.append(controls.root, el('div', { class: 'center' }, view, dock), telemetry.root);
const scene = new CookerScene(view, onSceneAction);

/** Handles events logged since the last frame. */
function readLog(now: number): void {
  for (const entry of sim.log) {
    if (entry.id <= lastLogId) continue;
    lastLogId = entry.id;
    telemetry.addLog(entry);
    if (entry.event === 'cookingDone') buzzer.play();
    if (isNotice(entry)) notice = { entry, until: now + NOTICE_MS };
  }
}

let wasOperating = false;
let lastFrame = performance.now();
let lastRefresh = 0;

function frame(now: number): void {
  // The first frame's timestamp can precede the start time.
  const dt = Math.max(0, now - lastFrame) / 1000;
  lastFrame = now;

  const steps = clock.steps(dt, speed);
  for (let i = 0; i < steps; i += 1) {
    sim.step();
    if (i % 20 === 0) history.add(sim.snapshot());
  }
  readLog(now);

  const snapshot = sim.snapshot();
  if (snapshot.operating && !wasOperating) history.clear(snapshot.time);
  wasOperating = snapshot.operating;
  scene.update(snapshot, Math.min(dt, 0.1));

  if (now - lastRefresh >= PANEL_REFRESH_MS) {
    lastRefresh = now;
    controls.update(snapshot, speed);
    telemetry.update(snapshot, history.samples, formatTime(snapshot.time));
    if (notice && now > notice.until) notice = null;
    const message = bannerText(snapshot, notice?.entry ?? null);
    banner.hidden = message === '';
    setText(banner, message);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

if (new URLSearchParams(location.search).has('e2e')) {
  Object.assign(window, { buttonPosition: (id: PanelButton) => scene.buttonPosition(id) });
}
