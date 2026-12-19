import { COOK_MODES, LIMITS } from '../sim/profiles';
import type { Command, CookMode, SensorCondition, Snapshot } from '../sim/types';
import { button, el, section, select, setText, slider, toggle } from './dom';
import { formatNumber, MARKET_TEXT, MODE_TEXT, RICE_TEXT } from './text';

export interface ControlHandlers {
  readonly command: (command: Command) => void;
  readonly togglePot: () => void;
  readonly refill: () => void;
  readonly setSpeed: (speed: number) => void;
}

const SUPPLY_TEXT = { '0.9': 'Basse (-10 %)', '1': 'Nominale', '1.1': 'Haute (+10 %)' } as const;

/** Left panel: every control, kept in step with the engine's snapshot. */
export class ControlsPanel {
  readonly root: HTMLElement;
  /** Fault buttons, shown under the 3D view. */
  readonly faults: HTMLElement;
  private readonly updates: ((s: Snapshot, speed: number) => void)[] = [];

  constructor(handlers: ControlHandlers) {
    this.root = el(
      'aside',
      { class: 'panel', 'aria-label': 'Commandes' },
      this.cookerSection(handlers),
      this.contentsSection(handlers),
      this.supplySection(handlers),
      this.simulationSection(handlers),
    );
    this.faults = this.faultSection(handlers);
  }

  update(s: Snapshot, speed: number): void {
    for (const update of this.updates) update(s, speed);
  }

  private cookerSection({ command }: ControlHandlers): HTMLElement {
    const modes = COOK_MODES.map((mode: CookMode) => ({
      mode,
      field: toggle(`mode-${mode}`, MODE_TEXT[mode], () => {
        command({ type: 'selectMode', mode });
      }),
    }));
    const soak = toggle('soak', 'Trempage 1 h', () => {
      command({ type: 'toggleSoak' });
    });
    const keepWarm = toggle('keep-warm', 'Maintien 4 h', () => {
      command({ type: 'toggleKeepWarm' });
    });
    const start = button('start', 'Marche', () => {
      command({ type: 'start' });
    }, 'primary');
    const cancel = button('cancel', 'Annuler', () => {
      command({ type: 'cancel' });
    }, 'danger');
    this.updates.push((s) => {
      const idle = s.state === 'idle';
      for (const { mode, field } of modes) field.update(s.state !== 'off' && s.mode === mode, !idle);
      soak.update(s.soakSelected, !idle);
      keepWarm.update(s.keepWarmSelected, !(idle || s.state === 'soaking' || s.state === 'cooking'));
      start.disabled = !idle;
      cancel.disabled = !(s.operating || s.state === 'fault');
    });
    return section(
      'Cuiseur',
      el('div', { class: 'row', role: 'group', 'aria-label': 'Mode de cuisson' }, ...modes.map((m) => m.field.root)),
      el('div', { class: 'row' }, soak.root, keepWarm.root),
      el('div', { class: 'row' }, start, cancel),
    );
  }

  private contentsSection({ command, togglePot, refill }: ControlHandlers): HTMLElement {
    const grams = { ...LIMITS.riceGrams, step: 10 };
    const rice = slider('rice', 'Riz', grams, (v) => `${formatNumber(v)} g`, (value) => {
      command({ type: 'setRice', grams: value });
    });
    const water = slider('water', 'Eau', { ...LIMITS.waterGrams, step: 10 }, (v) => `${formatNumber(v)} mL`, (value) => {
      command({ type: 'setWater', grams: value });
    });
    const type = select('rice-type', 'Type de riz', RICE_TEXT, (riceType) => {
      command({ type: 'setRiceType', riceType });
    });
    const refillButton = button('refill', 'Riz cru et eau conseillée', refill);
    let lidOpen = false;
    const lid = button('lid', '', () => {
      command({ type: 'setLid', open: !lidOpen });
    });
    const pot = button('pot', '', togglePot);
    this.updates.push((s) => {
      lidOpen = s.lidOpen;
      type.update(s.riceType, s.operating);
      rice.update(s.riceGrams, s.operating);
      water.update(s.freeWaterGrams + s.absorbedWaterGrams, s.operating);
      refillButton.disabled = s.operating;
      setText(lid, s.lidOpen ? 'Fermer couvercle' : 'Ouvrir couvercle');
      setText(pot, s.potPresent ? 'Retirer marmite' : 'Remettre marmite');
    });
    return section(
      'Marmite',
      type.root,
      rice.root,
      water.root,
      el('div', { class: 'row' }, refillButton),
      el('div', { class: 'row' }, lid, pot),
    );
  }

  private supplySection({ command }: ControlHandlers): HTMLElement {
    let plugged = false;
    const plug = button('plug', '', () => {
      command({ type: 'setPlugged', value: !plugged });
    });
    const market = select('market', 'Marché', MARKET_TEXT, (value) => {
      command({ type: 'setMarket', market: value });
    });
    const supply = el('select', { id: 'supply', 'data-testid': 'supply' });
    for (const [value, label] of Object.entries(SUPPLY_TEXT)) supply.append(el('option', { value }, label));
    supply.value = '1';
    supply.addEventListener('change', () => {
      command({ type: 'setSupplyFactor', factor: Number(supply.value) });
    });
    this.updates.push((s) => {
      plugged = s.plugged;
      setText(plug, s.plugged ? 'Débrancher' : 'Brancher');
      plug.classList.toggle('primary', !s.plugged);
      market.update(s.market, s.operating);
    });
    return section(
      'Alimentation',
      el('div', { class: 'row' }, plug),
      market.root,
      el('div', { class: 'field' }, el('label', { for: 'supply' }, 'Tension'), supply),
    );
  }

  private simulationSection({ command, setSpeed }: ControlHandlers): HTMLElement {
    const speedField = slider('speed', 'Vitesse', { ...LIMITS.speed, step: 1 }, (v) => `${formatNumber(v)}×`, setSpeed);
    const ambient = slider('ambient', 'Température ambiante', { ...LIMITS.ambient, step: 1 }, (v) => `${formatNumber(v)} °C`, (value) => {
      command({ type: 'setAmbient', celsius: value });
    });
    this.updates.push((s, speed) => {
      speedField.update(speed);
      ambient.update(s.ambient);
    });
    return section('Simulation', speedField.root, ambient.root);
  }

  /** Each button creates the condition; the cooker then reacts by itself. */
  private faultSection({ command }: ControlHandlers): HTMLElement {
    let sensor: SensorCondition = 'ok';
    let powerCut = false;
    const setSensor = (condition: SensorCondition) => () => {
      command({ type: 'setSensor', condition: sensor === condition ? 'ok' : condition });
    };
    const noWater = button('fault-no-water', "Retirer l'eau", () => {
      command({ type: 'removeWater' });
    });
    const overfill = button('fault-overfill', 'Trop remplir', () => {
      command({ type: 'overfill' });
    });
    const lid = button('fault-lid', 'Couvercle ouvert', () => {
      command({ type: 'setLid', open: true });
    });
    const disconnected = toggle('fault-sensor-off', 'Capteur débranché', setSensor('disconnected'));
    const stuck = toggle('fault-sensor-stuck', 'Capteur bloqué', setSensor('stuck'));
    const power = toggle('fault-power', 'Coupure de courant', () => {
      command({ type: 'setPowerCut', value: !powerCut });
    });
    this.updates.push((s) => {
      sensor = s.sensorCondition;
      powerCut = s.powerCut;
      lid.disabled = s.lidOpen;
      disconnected.update(sensor === 'disconnected');
      stuck.update(sensor === 'stuck');
      power.update(powerCut);
    });
    return section(
      'Pannes',
      el('div', { class: 'row' }, noWater, overfill),
      el('div', { class: 'row' }, disconnected.root, stuck.root),
      el('div', { class: 'row' }, lid, power.root),
    );
  }
}
