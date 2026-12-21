import { MARKETS, PHYSICS } from '../sim/profiles';
import type { LogEntry, Snapshot } from '../sim/types';
import { EVENT_TEXT, FAULT_TEXT, formatNumber, formatTime, PHASE_TEXT, STATE_TEXT } from './text';

export interface Row {
  readonly label: string;
  readonly value: string;
  /** Drives the status dot; the value text always says the same thing. */
  readonly status?: 'on' | 'off' | 'alert';
}

export interface Telemetry {
  readonly state: string;
  readonly detail: string;
  readonly elapsed: string;
  readonly remaining: string;
  readonly measures: readonly Row[];
  readonly sensors: readonly Row[];
  readonly actuators: readonly Row[];
}

const onOff = (on: boolean, yes: string, no: string): Pick<Row, 'value' | 'status'> => ({
  value: on ? yes : no,
  status: on ? 'on' : 'off',
});

export function toTelemetry(s: Snapshot): Telemetry {
  const { nominalVolts } = MARKETS[s.market];
  const about = s.remainingIsEstimate ? '≈ ' : '';
  return {
    state: STATE_TEXT[s.state],
    detail: s.phase ? PHASE_TEXT[s.phase] : '',
    elapsed: s.cycleElapsed === null ? '–' : formatTime(s.cycleElapsed),
    remaining: s.remaining === null ? '–' : about + formatTime(s.remaining),
    measures: [
      { label: 'Température réelle', value: `${formatNumber(s.temperature, 1)} °C` },
      { label: 'Eau libre', value: `${formatNumber(s.freeWaterGrams)} mL` },
      { label: 'Eau absorbée par le riz', value: `${formatNumber(s.absorbedWaterGrams)} mL` },
      {
        label: 'Remplissage de la marmite',
        value: `${formatNumber((100 * s.fillMillilitres) / PHYSICS.potCapacity)} %`,
        ...(s.overfilled ? { status: 'alert' as const } : {}),
      },
      { label: 'Cuisson du riz', value: s.riceGrams > 0 ? `${formatNumber(100 * s.doneness)} %` : 'pas de riz' },
    ],
    sensors: [
      {
        label: 'Température',
        value: s.measuredTemperature === null ? 'aucun signal' : `${formatNumber(s.measuredTemperature, 1)} °C`,
        status: s.sensorCondition === 'ok' ? 'on' : 'alert',
      },
      { label: 'Présence de la marmite', value: s.potPresent ? 'présente' : 'absente', status: s.potPresent ? 'on' : 'alert' },
    ],
    actuators: [
      { label: 'Élément chauffant', value: `${formatNumber(s.heaterWatts)} W`, status: s.heaterWatts >= 0.5 ? 'on' : 'off' },
      { label: 'Voyant « en opération »', ...onOff(s.operating, 'allumé', 'éteint') },
      { label: 'Avertisseur sonore', ...onOff(s.buzzer, 'actif', 'silencieux') },
      {
        label: 'Coupure thermique',
        value: s.cutoffTripped ? 'déclenchée' : 'armée',
        status: s.cutoffTripped ? 'alert' : 'on',
      },
      {
        label: 'Alimentation',
        value: `${formatNumber(s.supplyVolts)} V (nominal ${String(nominalVolts)} V)`,
        status: s.supplyVolts > 0 ? 'on' : 'off',
      },
    ],
  };
}

export function logLine(entry: LogEntry): { time: string; source: string; text: string } {
  return {
    time: formatTime(entry.time),
    source: entry.source === 'cooker' ? 'Cuiseur' : 'Simulateur',
    text: EVENT_TEXT[entry.event],
  };
}

const NOTICES: ReadonlySet<LogEntry['event']> = new Set([
  'startRefusedNoPot',
  'faultClearRefused',
  'cutoffTripped',
  'cutoffResetRefused',
  'overfilled',
  'boilOver',
] satisfies LogEntry['event'][]);

/** Message over the 3D view: the current fault, else a recent notice. */
export function bannerText(s: Snapshot, recent: LogEntry | null): string {
  if (recent && NOTICES.has(recent.event)) return EVENT_TEXT[recent.event];
  return s.fault ? FAULT_TEXT[s.fault] : '';
}

export function isNotice(entry: LogEntry): boolean {
  return NOTICES.has(entry.event);
}
