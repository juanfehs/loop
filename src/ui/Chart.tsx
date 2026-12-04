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
  band,
}: {
  x: number[];
  series: ChartSeries[];
  height?: number;
  yLabel?: string;
  dates?: boolean;
  band?: [number, number];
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
      legend: { show: true, live: false },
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
      hooks: band
        ? {
            drawClear: [
              (u: uPlot) => {
                const ctx = u.ctx;
                const y0 = u.valToPos(band[1], 'y', true);
                const y1 = u.valToPos(band[0], 'y', true);
                ctx.save();
                ctx.fillStyle = 'rgba(47,143,131,0.15)';
                ctx.fillRect(u.bbox.left, y0, u.bbox.width, y1 - y0);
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
  }, [x, series, height, yLabel, dates, band]);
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
