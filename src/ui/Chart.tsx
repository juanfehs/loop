import { useEffect, useRef } from 'react';
import uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';

export interface ChartSeries {
  label: string;
  color: string;
  values: (number | null)[];
  points?: boolean;
  line?: boolean;
  dash?: number[];
  width?: number;
}

/** Gráfica de líneas con uPlot. `x` en segundos (fechas) o índices. */
export function LineChart({
  x,
  series,
  height = 220,
  yLabel,
  dates = true,
  legend = true,
  band,
  xBand,
}: {
  x: number[];
  series: ChartSeries[];
  height?: number;
  yLabel?: string;
  dates?: boolean;
  /** Con una sola línea y su título encima, la leyenda sobra. */
  legend?: boolean;
  band?: [number, number];
  /** Franja vertical suave (x en las mismas unidades que `x`), p. ej. la transición entre ciclos. */
  xBand?: [number, number];
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !x.length) return;
    const css = getComputedStyle(document.documentElement);
    const fg = `rgb(${css.getPropertyValue('--c-muted').trim().split(' ').join(',')})`;
    const grid = `rgba(${css.getPropertyValue('--c-line').trim().split(' ').join(',')},0.6)`;
    const opts: uPlot.Options = {
      width: el.clientWidth,
      height,
      legend: { show: legend, live: false },
      cursor: { drag: { x: false, y: false } },
      scales: { x: { time: dates } },
      axes: [
        {
          stroke: fg,
          grid: { stroke: grid },
          ticks: { stroke: grid },
          values: dates
            ? (_u, vals) =>
                vals.map((v) => {
                  const d = new Date(v * 1000);
                  return `${d.getDate()}/${d.getMonth() + 1}`;
                })
            : undefined,
        },
        { stroke: fg, grid: { stroke: grid }, ticks: { stroke: grid }, label: yLabel, size: 48 },
      ],
      series: [
        {},
        ...series.map((s) => ({
          label: s.label,
          stroke: s.color,
          width: s.width ?? 2,
          dash: s.dash,
          spanGaps: true,
          points: { show: s.points ?? false, size: 6, fill: s.color, stroke: s.color },
          paths: s.line === false ? () => null : undefined,
        })),
      ],
      hooks:
        band || xBand
          ? {
              drawClear: [
                (u: uPlot) => {
                  const ctx = u.ctx;
                  ctx.save();
                  if (band) {
                    const y0 = u.valToPos(band[1], 'y', true);
                    const y1 = u.valToPos(band[0], 'y', true);
                    ctx.fillStyle = 'rgba(47,143,131,0.15)';
                    ctx.fillRect(u.bbox.left, y0, u.bbox.width, y1 - y0);
                  }
                  if (xBand) {
                    const x0 = Math.max(u.bbox.left, u.valToPos(xBand[0], 'x', true));
                    const x1 = Math.min(u.bbox.left + u.bbox.width, u.valToPos(xBand[1], 'x', true));
                    ctx.fillStyle = 'rgba(148,163,184,0.16)';
                    if (x1 > x0) ctx.fillRect(x0, u.bbox.top, x1 - x0, u.bbox.height);
                  }
                  ctx.restore();
                },
              ],
            }
          : undefined,
    };
    const u = new uPlot(opts, [x, ...series.map((s) => s.values)] as uPlot.AlignedData, el);
    const ro = new ResizeObserver(() => u.setSize({ width: el.clientWidth, height }));
    ro.observe(el);
    return () => {
      ro.disconnect();
      u.destroy();
    };
  }, [x, series, height, yLabel, dates, band, xBand, legend]);
  return (
    <div
      ref={ref}
      className="w-full"
      role="img"
      aria-label={`Gráfica: ${series.map((s) => s.label).join(', ')}`}
    />
  );
}

export const ts = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12).getTime() / 1000;
};
