import { SPEC } from '../sim/profiles';
import { el } from './dom';
import type { Sample } from './history';
import { formatNumber, formatTime } from './text';

const COLORS = {
  surface: '#ffffff',
  text: '#191919',
  muted: '#666666',
  grid: '#e6e8eb',
  real: '#257de0',
  sensor: '#f47230',
} as const;
const MARGIN = { top: 10, right: 12, bottom: 22, left: 34 };
const Y_MAX = 160;
const TICK_STEPS = [60, 300, 600, 900, 1800, 3600, 7200];

/** Time-axis ticks: a round step giving at most six labels. */
export function timeTicks(duration: number): number[] {
  const step = TICK_STEPS.find((s) => duration / s <= 5) ?? 7200;
  const ticks: number[] = [];
  for (let t = 0; t <= duration; t += step) ticks.push(t);
  return ticks;
}

/** Live temperature graph with a crosshair readout. */
export class TemperatureChart {
  readonly root: HTMLElement;
  private readonly canvas = el('canvas', { role: 'img', 'aria-label': 'Courbe de température du cycle' });
  private readonly tooltip = el('div', { class: 'chart-tip', hidden: '' });
  private samples: readonly Sample[] = [];
  private pointer: number | null = null;

  constructor() {
    const key = (color: string, label: string): HTMLElement =>
      el('span', {}, el('i', { style: `background:${color}` }), label);
    this.root = el(
      'div',
      { class: 'chart' },
      el('div', { class: 'legend' }, key(COLORS.real, 'Température réelle'), key(COLORS.sensor, 'Lue par le capteur')),
      el('div', { class: 'plot' }, this.canvas, this.tooltip),
    );
    this.canvas.addEventListener('pointermove', (e) => {
      this.pointer = e.offsetX;
      this.draw(this.samples);
    });
    this.canvas.addEventListener('pointerleave', () => {
      this.pointer = null;
      this.draw(this.samples);
    });
  }

  draw(samples: readonly Sample[]): void {
    this.samples = samples;
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    const ratio = window.devicePixelRatio;
    const c = this.canvas.getContext('2d');
    if (!c || width === 0) return;
    if (this.canvas.width !== Math.round(width * ratio) || this.canvas.height !== Math.round(height * ratio)) {
      this.canvas.width = Math.round(width * ratio);
      this.canvas.height = Math.round(height * ratio);
    }
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.clearRect(0, 0, width, height);

    const duration = Math.max(300, samples.at(-1)?.time ?? 0);
    const plotWidth = width - MARGIN.left - MARGIN.right;
    const plotHeight = height - MARGIN.top - MARGIN.bottom;
    const x = (time: number): number => MARGIN.left + (time / duration) * plotWidth;
    const y = (celsius: number): number => MARGIN.top + (1 - Math.min(Math.max(celsius, 0), Y_MAX) / Y_MAX) * plotHeight;

    c.font = '11px "Segoe UI", sans-serif';
    c.lineWidth = 1;
    c.strokeStyle = COLORS.grid;
    c.fillStyle = COLORS.muted;
    c.textBaseline = 'middle';
    c.textAlign = 'right';
    for (let t = 0; t <= Y_MAX; t += 40) {
      line(c, MARGIN.left, y(t), width - MARGIN.right, y(t));
      c.fillText(String(t), MARGIN.left - 6, y(t));
    }
    c.textBaseline = 'alphabetic';
    c.textAlign = 'center';
    for (const t of timeTicks(duration)) c.fillText(formatTime(t).slice(0, -3), x(t), height - 6);

    // The PDF's safety limit.
    c.strokeStyle = COLORS.muted;
    c.lineWidth = 1.5;
    c.setLineDash([6, 4]);
    line(c, MARGIN.left, y(SPEC.maxTemperature), width - MARGIN.right, y(SPEC.maxTemperature));
    c.setLineDash([]);
    c.textAlign = 'left';
    c.fillText(`Limite ${String(SPEC.maxTemperature)} °C`, MARGIN.left + 4, y(SPEC.maxTemperature) + 13);

    // The two lines usually coincide, so the sensor is drawn wider, underneath.
    c.lineWidth = 5;
    c.lineJoin = 'round';
    c.lineCap = 'round';
    this.series(c, COLORS.sensor, samples, (s) => s.measured, x, y);
    c.lineWidth = 2;
    this.series(c, COLORS.real, samples, (s) => s.temperature, x, y);
    this.readout(c, samples, x, y, height, width);
  }

  private series(
    c: CanvasRenderingContext2D,
    color: string,
    samples: readonly Sample[],
    value: (s: Sample) => number | null,
    x: (t: number) => number,
    y: (v: number) => number,
  ): void {
    c.strokeStyle = color;
    c.beginPath();
    let drawing = false;
    for (const sample of samples) {
      const v = value(sample);
      if (v === null) {
        drawing = false;
        continue;
      }
      if (drawing) c.lineTo(x(sample.time), y(v));
      else c.moveTo(x(sample.time), y(v));
      drawing = true;
    }
    c.stroke();
  }

  private readout(
    c: CanvasRenderingContext2D,
    samples: readonly Sample[],
    x: (t: number) => number,
    y: (v: number) => number,
    height: number,
    width: number,
  ): void {
    const pointer = this.pointer;
    let nearest: Sample | null = null;
    if (pointer !== null) {
      for (const sample of samples) {
        if (!nearest || Math.abs(x(sample.time) - pointer) < Math.abs(x(nearest.time) - pointer)) nearest = sample;
      }
    }
    this.tooltip.hidden = nearest === null;
    if (!nearest) return;

    const px = x(nearest.time);
    c.strokeStyle = COLORS.muted;
    c.lineWidth = 1;
    line(c, px, MARGIN.top, px, height - MARGIN.bottom);
    c.beginPath();
    c.arc(px, y(nearest.temperature), 4, 0, Math.PI * 2);
    c.fillStyle = COLORS.real;
    c.strokeStyle = COLORS.surface;
    c.lineWidth = 2;
    c.fill();
    c.stroke();

    const sensor = nearest.measured === null ? 'aucun signal' : `${formatNumber(nearest.measured, 1)} °C`;
    this.tooltip.replaceChildren(
      el('b', {}, formatTime(nearest.time)),
      el('div', {}, `Réelle : ${formatNumber(nearest.temperature, 1)} °C`),
      el('div', {}, `Capteur : ${sensor}`),
    );
    const left = px > width / 2 ? px - this.tooltip.offsetWidth - 10 : px + 10;
    this.tooltip.style.left = `${String(Math.max(0, left))}px`;
  }
}

function line(c: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number): void {
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  c.stroke();
}
