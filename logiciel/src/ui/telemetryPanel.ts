import type { LogEntry, Snapshot } from '../sim/types';
import { TemperatureChart } from './chart';
import { button, el, section, setText } from './dom';
import type { Sample } from './history';
import { logLine, type Row, toTelemetry } from './telemetry';

const MAX_LINES = 200;

/** Right panel: state, graph, measures, sensors, actuators and event log. */
export class TelemetryPanel {
  readonly root: HTMLElement;
  /** Event log, shown under the 3D view. */
  readonly journal: HTMLElement;
  private readonly state = el('strong', { 'data-testid': 'state' });
  private readonly detail = el('span', { 'data-testid': 'phase' });
  private readonly elapsed = el('dd', { 'data-testid': 'elapsed' });
  private readonly remaining = el('dd', { 'data-testid': 'remaining' });
  private readonly clock = el('dd', { 'data-testid': 'clock' });
  private readonly measures = new RowList('measures');
  private readonly sensors = new RowList('sensors');
  private readonly actuators = new RowList('actuators');
  private readonly reset: HTMLButtonElement;
  private readonly log = el('ol', { class: 'log', 'data-testid': 'log', tabindex: '0', 'aria-label': 'Journal' });
  private readonly chart = new TemperatureChart();

  constructor(onResetCutoff: () => void) {
    this.reset = button('reset-cutoff', 'Réarmer la coupure thermique', onResetCutoff);
    const item = (label: string, value: HTMLElement): HTMLElement => el('div', {}, el('dt', {}, label), value);
    this.root = el(
      'aside',
      { class: 'panel', 'aria-label': 'Télémétrie' },
      el(
        'section',
        {},
        el('h2', {}, 'État'),
        el('p', { class: 'state', role: 'status' }, this.state, this.detail),
        el(
          'dl',
          { class: 'times' },
          item('Écoulé', this.elapsed),
          item('Restant', this.remaining),
          item('Horloge simulée', this.clock),
        ),
      ),
      section('Température (°C) depuis le début du cycle', this.chart.root),
      section('Mesures', this.measures.root),
      section('Capteurs', this.sensors.root),
      section('Actionneurs et protections', this.actuators.root, el('div', { class: 'row' }, this.reset)),
    );
    this.journal = section('Journal', this.log);
  }

  update(s: Snapshot, samples: readonly Sample[], clock: string): void {
    const t = toTelemetry(s);
    setText(this.state, t.state);
    setText(this.detail, t.detail);
    setText(this.elapsed, t.elapsed);
    setText(this.remaining, t.remaining);
    setText(this.clock, clock);
    this.root.dataset['state'] = s.state;
    this.measures.update(t.measures);
    this.sensors.update(t.sensors);
    this.actuators.update(t.actuators);
    this.reset.hidden = !s.cutoffTripped;
    this.chart.draw(samples);
  }

  addLog(entry: LogEntry): void {
    const { time, source, text } = logLine(entry);
    this.log.prepend(
      el('li', { 'data-source': entry.source }, el('time', {}, time), el('span', { class: 'source' }, source), el('span', {}, text)),
    );
    while (this.log.childElementCount > MAX_LINES) this.log.lastElementChild?.remove();
  }
}

class RowList {
  readonly root: HTMLElement;
  private readonly rows: { readonly root: HTMLElement; readonly value: HTMLElement }[] = [];

  constructor(id: string) {
    this.root = el('dl', { class: 'rows', 'data-testid': id });
  }

  update(rows: readonly Row[]): void {
    rows.forEach((row, i) => {
      let line = this.rows[i];
      if (!line) {
        const value = el('dd');
        line = { root: el('div', {}, el('dt', {}, row.label), value), value };
        this.rows.push(line);
        this.root.append(line.root);
      }
      setText(line.value, row.value);
      line.root.dataset['status'] = row.status ?? '';
    });
  }
}
