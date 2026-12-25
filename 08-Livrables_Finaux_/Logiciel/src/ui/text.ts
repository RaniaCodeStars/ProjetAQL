import type {
  CookerState,
  CookMode,
  CookPhase,
  FaultCode,
  LogEntry,
  Market,
  RiceType,
  SensorCondition,
  Snapshot,
} from '../sim/types';

export const STATE_TEXT: Readonly<Record<CookerState, string>> = {
  off: 'Hors tension',
  idle: 'En attente',
  soaking: 'Trempage',
  cooking: 'Cuisson',
  keepWarm: 'Maintien au chaud',
  fault: 'Défaut',
};

export const PHASE_TEXT: Readonly<Record<CookPhase, string>> = {
  hold: 'palier à 60 °C',
  heating: 'montée en température',
  boiling: 'ébullition',
};

export const MODE_TEXT: Readonly<Record<CookMode, string>> = {
  fast: 'Rapide',
  normal: 'Normal',
  slow: 'Lent',
};

export const RICE_TEXT: Readonly<Record<RiceType, string>> = {
  white: 'Riz blanc',
  basmati: 'Riz basmati',
  brown: 'Riz complet',
};

export const MARKET_TEXT: Readonly<Record<Market, string>> = {
  america: 'Amérique, 110 V / 60 Hz',
  asia: 'Asie, 220 V / 50-60 Hz',
};

export const SENSOR_TEXT: Readonly<Record<SensorCondition, string>> = {
  ok: 'Fonctionnel',
  disconnected: 'Débranché',
  stuck: 'Bloqué sur une valeur',
};

export const FAULT_TEXT: Readonly<Record<FaultCode, string>> = {
  potMissing: 'Marmite absente. Remettez-la, puis appuyez sur Annuler.',
  overTemperature: 'Limite de 140 °C atteinte. Laissez refroidir, puis appuyez sur Annuler.',
  dryHeating: "Chauffe à sec : il n'y a pas d'eau. Appuyez sur Annuler, puis ajoutez de l'eau.",
  sensorFailure: 'Capteur de température en panne. Réparez-le, puis appuyez sur Annuler.',
};

/** Short codes for the cooker's own display. */
export const FAULT_CODE: Readonly<Record<FaultCode, string>> = {
  potMissing: 'E1',
  overTemperature: 'E2',
  dryHeating: 'E3',
  sensorFailure: 'E4',
};

export const EVENT_TEXT: Readonly<Record<LogEntry['event'], string>> = {
  poweredOn: 'Mise sous tension',
  poweredOff: 'Mise hors tension',
  startRefusedNoPot: 'Démarrage refusé : marmite absente',
  soakingStarted: 'Début du trempage (1 h)',
  cookingStarted: 'Début de la cuisson',
  boilingDetected: 'Ébullition détectée',
  cookingDone: 'Cuisson terminée, signal sonore',
  keepWarmStarted: 'Début du maintien au chaud (4 h)',
  keepWarmDone: 'Fin du maintien au chaud',
  cancelled: "Cycle annulé par l'utilisateur",
  faultCleared: 'Défaut acquitté',
  faultClearRefused: 'Acquittement refusé : la cause est toujours présente',
  'fault:potMissing': 'Défaut E1 : marmite absente',
  'fault:overTemperature': 'Défaut E2 : 140 °C atteints, chauffe coupée',
  'fault:dryHeating': 'Défaut E3 : chauffe à sec',
  'fault:sensorFailure': 'Défaut E4 : capteur de température',
  unplugged: 'Cordon débranché',
  powerCut: 'Coupure de courant',
  powerRestored: 'Courant rétabli',
  potRemoved: 'Marmite retirée',
  potInserted: 'Marmite en place',
  lidOpened: 'Couvercle ouvert',
  lidClosed: 'Couvercle fermé',
  waterRemoved: "L'eau a été retirée",
  overfilled: 'Marmite trop remplie : risque de débordement',
  boilOver: "L'eau déborde",
  sensorOk: 'Capteur de température réparé',
  sensorDisconnected: 'Capteur de température débranché',
  sensorStuck: 'Capteur de température bloqué',
  cutoffTripped: 'Coupure thermique matérielle déclenchée',
  cutoffReset: 'Coupure thermique réarmée',
  cutoffResetRefused: 'Réarmement refusé : cuiseur encore trop chaud',
};

/** h:mm:ss */
export function formatTime(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${String(Math.floor(total / 3600))}:${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}`;
}

export function formatNumber(value: number, digits = 0): string {
  return value.toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** What the cooker's own display shows. */
export function displayText(s: Snapshot): { main: string; sub: string } {
  switch (s.state) {
    case 'off':
      return { main: '', sub: '' };
    case 'idle':
      return { main: '-:--', sub: 'PRÊT' };
    case 'fault':
      return { main: s.fault ? FAULT_CODE[s.fault] : 'E0', sub: 'DÉFAUT' };
    default: {
      const minutes = Math.ceil((s.remaining ?? 0) / 60 - 1e-6);
      const main = `${String(Math.floor(minutes / 60))}:${String(minutes % 60).padStart(2, '0')}`;
      const sub = { soaking: 'TREMPAGE', cooking: 'CUISSON', keepWarm: 'MAINTIEN' }[s.state];
      return { main: s.remainingIsEstimate ? `≈${main}` : main, sub };
    }
  }
}
