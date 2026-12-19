import { describe, expect, it } from 'vitest';
import { COOK_MODES, recommendedWater } from '../../src/sim/profiles';
import { timeTicks } from '../../src/ui/chart';
import { History } from '../../src/ui/history';
import { bannerText, logLine, toTelemetry } from '../../src/ui/telemetry';
import { displayText, formatTime } from '../../src/ui/text';
import { cooker, runUntil } from '../sim/helpers';

describe('[REQ-06] cooker display', () => {
  it('is blank without power and shows no time when idle', () => {
    const sim = cooker();
    expect(displayText(sim.snapshot())).toEqual({ main: '-:--', sub: 'PRÊT' });
    sim.dispatch({ type: 'setPlugged', value: false });
    expect(displayText(sim.snapshot()).main).toBe('');
  });

  it('shows exact time while soaking and marks cooking time as an estimate', () => {
    const sim = cooker([{ type: 'toggleSoak' }, { type: 'start' }]);
    expect(displayText(sim.snapshot())).toEqual({ main: '1:00', sub: 'TREMPAGE' });
    runUntil(sim, 'cooking');
    expect(displayText(sim.snapshot()).main).toMatch(/^≈\d:\d\d$/);
  });

  it('shows a fault code', () => {
    const sim = cooker([{ type: 'start' }, { type: 'setPot', present: false }]);
    expect(displayText(sim.snapshot())).toEqual({ main: 'E1', sub: 'DÉFAUT' });
  });
});

describe('[REQ-36] telemetry', () => {
  const find = (rows: readonly { label: string }[], label: string) => rows.find((r) => r.label === label);

  it('reports state, phase, times, water, sensors and actuators', () => {
    const sim = cooker([{ type: 'start' }]);
    sim.advance(120);
    const t = toTelemetry(sim.snapshot());
    expect(t).toMatchObject({ state: 'Cuisson', detail: 'montée en température', elapsed: '0:02:00' });
    expect(t.remaining).toMatch(/^≈ 0:4\d:\d\d$/);
    expect(find(t.measures, 'Eau libre')).toBeDefined();
    expect(find(t.sensors, 'Présence de la marmite')).toMatchObject({ value: 'présente', status: 'on' });
    expect(find(t.actuators, 'Élément chauffant')).toMatchObject({ value: '250 W', status: 'on' });
    expect(find(t.actuators, 'Voyant « en opération »')).toMatchObject({ value: 'allumé' });
  });

  it('flags a disconnected sensor', () => {
    const sim = cooker([{ type: 'setSensor', condition: 'disconnected' }]);
    expect(find(toTelemetry(sim.snapshot()).sensors, 'Température')).toMatchObject({ value: 'aucun signal', status: 'alert' });
  });

  it('writes log lines with time and source', () => {
    const sim = cooker();
    sim.advance(3725);
    sim.dispatch({ type: 'setLid', open: true });
    const entry = sim.log.at(-1);
    if (!entry) throw new Error('empty log');
    expect(logLine(entry)).toEqual({ time: '1:02:05', source: 'Simulateur', text: 'Couvercle ouvert' });
  });

  it('shows faults and refusals in the banner', () => {
    const sim = cooker([{ type: 'setPot', present: false }, { type: 'start' }]);
    expect(bannerText(sim.snapshot(), sim.log.at(-1) ?? null)).toContain('marmite absente');
    expect(bannerText(sim.snapshot(), null)).toBe('');
  });

  it('keeps the whole run in a bounded history', () => {
    const sim = cooker([{ type: 'toggleKeepWarm' }, { type: 'start' }]);
    const history = new History();
    history.clear(sim.time);
    for (let i = 0; i < 18_000; i += 1) {
      sim.advance(1);
      history.add(sim.snapshot());
    }
    expect(history.samples.length).toBeLessThanOrEqual(1200);
    expect(history.samples.length).toBeGreaterThan(500);
    expect(history.samples[0]?.time).toBeLessThan(10);
    expect(history.samples.at(-1)?.time).toBeGreaterThan(17_900);
  });

  it('uses round time ticks', () => {
    expect(timeTicks(300)).toEqual([0, 60, 120, 180, 240, 300]);
    expect(timeTicks(5 * 3600)).toHaveLength(6);
  });

  it('formats time', () => {
    expect([formatTime(0), formatTime(59.6), formatTime(14400)]).toEqual(['0:00:00', '0:01:00', '4:00:00']);
  });
});

describe('[REQ-35] recommended water', () => {
  it.each(['white', 'basmati', 'brown'] as const)('fully cooks %s rice in every mode and quantity', (riceType) => {
    for (const grams of [100, 300, 500]) {
      for (const mode of COOK_MODES) {
        const sim = cooker([
          { type: 'setRiceType', riceType },
          { type: 'setRice', grams },
          { type: 'setWater', grams: recommendedWater(riceType, grams) },
          { type: 'selectMode', mode },
          { type: 'start' },
        ]);
        runUntil(sim, 'idle');
        expect(sim.snapshot().doneness, `${String(grams)} g ${mode}`).toBeGreaterThan(0.9);
        expect(sim.log.some((e) => e.event === 'boilOver')).toBe(false);
      }
    }
  });
});
