import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { fmtKg, formatDayMonth, isoWeekday, WEEKDAYS, type DayKey } from '../domain/dates';
import {
  niceTicks,
  trendSlots,
  trendSummary,
  type TrendPoint,
  type TrendRange,
  type TrendSlot,
} from '../domain/trend';

const RANGES: Record<TrendRange, { short: string; long: string }> = {
  semana: { short: '7 días', long: '7 días' },
  mes: { short: '28 días', long: '28 días' },
  semestre: { short: '6 meses', long: '6 meses' },
};

const H = 148;
const TOP = 10;
const AXIS = 24;
const RIGHT = 36;

/**
 * Barras o línea de una sola medida. Se toca (o se arrastra) para leer un tramo. La franja es el rango
 * de referencia. Los datos van también en una tabla para lectores de pantalla.
 */
export function TrendPlot({
  slots,
  kind,
  band,
  fmt,
  name,
  slotName,
  axisName,
  selected,
  onSelect,
}: {
  slots: TrendSlot[];
  kind: 'bar' | 'line';
  band?: [number, number];
  fmt: (v: number) => string;
  /** Qué se mide, con su unidad. */
  name: string;
  slotName: (s: TrendSlot) => string;
  /** Texto del eje para un tramo, o null si no lleva. */
  axisName: (s: TrendSlot, i: number) => string | null;
  selected: number | null;
  onSelect: (i: number | null) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const gid = useId();
  const [w, setW] = useState(320);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth || 320));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const vals = slots.flatMap((s) => (s.v === null ? [] : [s.v]));
  if (!vals.length) return null;
  const hiV = Math.max(...vals);
  const loV = Math.min(...vals);
  // Las barras salen de cero; la línea se acerca a sus datos.
  const pad = kind === 'bar' ? 0 : Math.max((hiV - loV) * 0.18, Math.abs(hiV) * 0.004, 0.1);
  const min = kind === 'bar' ? 0 : loV - pad;
  const max = kind === 'bar' ? Math.max(hiV, band?.[1] ?? 0) * 1.06 || 1 : hiV + pad;
  const plotW = Math.max(40, w - RIGHT);
  const step = plotW / slots.length;
  const x = (i: number) => step * (i + 0.5);
  const y = (v: number) => TOP + (1 - (v - min) / (max - min)) * (H - TOP);
  const barW = Math.min(22, Math.max(3, step - (step > 14 ? 8 : 2)));
  const pts = slots.flatMap((s, i) => (s.v === null ? [] : [{ i, v: s.v }]));
  const line = pts.map((p, k) => `${k ? 'L' : 'M'}${x(p.i).toFixed(1)} ${y(p.v).toFixed(1)}`).join('');
  const area = `${line}L${x(pts[pts.length - 1].i)} ${H}L${x(pts[0].i)} ${H}Z`;
  const pick = (clientX: number) => {
    const left = ref.current!.getBoundingClientRect().left;
    const at = clientX - left;
    return pts.reduce((a, b) => (Math.abs(x(b.i) - at) < Math.abs(x(a.i) - at) ? b : a)).i;
  };
  const showDots = pts.length <= 12;
  // Con otros datos la línea se traza de nuevo; al elegir un punto o girar el teléfono, no.
  const drawKey = `${name}-${slots.length}-${slots[0].from}`;
  return (
    <div ref={ref} className="w-full">
      <svg
        width={w}
        height={H + AXIS}
        className="block cursor-pointer select-none"
        style={{ touchAction: 'pan-y' }}
        aria-hidden
        onPointerDown={(e) => {
          const i = pick(e.clientX);
          onSelect(i === selected ? null : i);
        }}
        onPointerMove={(e) => {
          if (e.pointerType === 'mouse' ? e.buttons === 1 : e.pressure > 0) onSelect(pick(e.clientX));
        }}
      >
        <defs>
          <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="rgb(var(--c-data))" stopOpacity="0.28" />
            <stop offset="1" stopColor="rgb(var(--c-data))" stopOpacity="0" />
          </linearGradient>
          {/* Se mide en la gráfica, no en cada barra: la misma altura tiene siempre el mismo tono. */}
          <linearGradient id={`${gid}b`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={TOP} y2={H}>
            <stop offset="0" stopColor="rgb(var(--c-data))" />
            <stop offset="1" stopColor="rgb(var(--c-data))" stopOpacity="0.45" />
          </linearGradient>
        </defs>
        {band && band[0] < max && band[1] > min && (
          <rect
            x={0}
            width={plotW}
            y={y(Math.min(band[1], max))}
            height={y(Math.max(band[0], min)) - y(Math.min(band[1], max))}
            rx={6}
            fill="rgb(var(--c-data))"
            opacity={0.1}
          />
        )}
        {niceTicks(min, max).map((t) => (
          <g key={t}>
            <line x1={0} x2={plotW} y1={y(t)} y2={y(t)} stroke="var(--line)" />
            <text x={w} y={y(t) + 4} textAnchor="end" className="num fill-muted text-[13px]">
              {t}
            </text>
          </g>
        ))}
        {kind === 'bar' ? (
          <g key={drawKey}>
            {pts.map(({ i, v }) => {
              const top = Math.min(y(v), H - 2);
              const r = Math.min(4, barW / 2, H - top);
              const l = x(i) - barW / 2;
              return (
                <path
                  key={i}
                  className="grow"
                  style={{ ['--i' as string]: i }}
                  d={`M${l} ${H}V${top + r}q0 ${-r} ${r} ${-r}h${barW - 2 * r}q${r} 0 ${r} ${r}V${H}Z`}
                  fill={`url(#${gid}b)`}
                  opacity={selected === null || selected === i ? 1 : 0.35}
                />
              );
            })}
          </g>
        ) : (
          <g key={drawKey}>
            {pts.length > 1 && <path d={area} fill={`url(#${gid})`} className="draw-fill" />}
            <path
              className="draw"
              pathLength={1}
              d={line}
              fill="none"
              stroke="rgb(var(--c-data))"
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {selected !== null && (
              <line x1={x(selected)} x2={x(selected)} y1={TOP} y2={H} stroke="rgb(var(--c-muted))" />
            )}
            {pts
              .filter((p, k) => showDots || p.i === selected || k === pts.length - 1)
              .map((p) => (
                <circle
                  key={p.i}
                  cx={x(p.i)}
                  cy={y(p.v)}
                  r={p.i === selected ? 6 : 4}
                  fill="rgb(var(--c-data))"
                  stroke="var(--card)"
                  strokeWidth={2}
                  className="draw-dot"
                />
              ))}
            {pts.length > 1 && (
              <circle
                className="ping"
                cx={x(pts[pts.length - 1].i)}
                cy={y(pts[pts.length - 1].v)}
                r={5}
                fill="rgb(var(--c-data))"
              />
            )}
          </g>
        )}
        {slots.map((s, i) => {
          const t = axisName(s, i);
          return (
            t && (
              <text
                key={s.from}
                x={Math.max(x(i), i === 0 && slots.length > 8 ? 0 : t.length * 3.7)}
                y={H + 18}
                // La primera y la última no se salen del dibujo.
                textAnchor={i === 0 && slots.length > 8 ? 'start' : 'middle'}
                className="num fill-muted text-[13px]"
              >
                {t}
              </text>
            )
          );
        })}
      </svg>
      <table className="sr-only">
        <caption>{name}</caption>
        <tbody>
          {pts.map(({ i, v }) => (
            <tr key={i}>
              <th scope="row">{slotName(slots[i])}</th>
              <td>{fmt(v)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Cuánto cambió, con flecha y texto: nunca solo con color. El color se guarda para cambios claros. */
export function Delta({
  v,
  fmt,
  than,
  good,
}: {
  v: number;
  fmt: (v: number) => string;
  than: string;
  /** Hacia dónde es mejorar; sin esto el cambio es neutro. */
  good?: 'sube' | 'baja';
}) {
  const same = fmt(Math.abs(v)) === fmt(0);
  const up = v > 0;
  const tone = same || !good ? 'text-muted' : (good === 'sube') === up ? 'text-ok' : 'text-warn';
  return (
    <span className="num text-sm text-muted">
      {same ? (
        'Igual'
      ) : (
        <span className={`font-semibold ${tone}`}>
          <span aria-hidden>{up ? '▲ ' : '▼ '}</span>
          {fmt(Math.abs(v))} {up ? 'más' : 'menos'}
        </span>
      )}{' '}
      {than}
    </span>
  );
}

/**
 * Una medida a lo largo del tiempo: el número, cuánto cambió y su gráfica. Al tocar la gráfica, el
 * número pasa a ser el de ese día o esa semana.
 */
export function TrendCard({
  title,
  unit,
  points,
  today,
  kind = 'bar',
  mode = 'media',
  digits = 1,
  band,
  bandText,
  good,
  ranges = ['semana', 'mes', 'semestre'],
  initial = 'mes',
  empty,
  info,
  children,
}: {
  title: string;
  unit: string;
  points: TrendPoint[];
  today: DayKey;
  kind?: 'bar' | 'line';
  mode?: 'media' | 'ultimo';
  digits?: number;
  band?: [number, number];
  bandText?: string;
  good?: 'sube' | 'baja';
  ranges?: TrendRange[];
  initial?: TrendRange;
  empty: string;
  info?: ReactNode;
  children?: ReactNode;
}) {
  const [range, setRange] = useState<TrendRange>(initial);
  const [sel, setSel] = useState<number | null>(null);
  const slots = trendSlots(points, today, range);
  const sum = trendSummary(points, today, range, mode);
  const fmt = (v: number) => fmtKg(v, digits);
  const slotName = (s: TrendSlot) =>
    range === 'semestre'
      ? `Semana del ${formatDayMonth(s.from)}`
      : `${WEEKDAYS[isoWeekday(s.from) - 1]} ${formatDayMonth(s.from)}`;
  const axisName = (s: TrendSlot, i: number) => {
    if (range === 'semana') return WEEKDAYS[isoWeekday(s.from) - 1][0];
    if (range === 'mes') return i % 7 === 0 ? formatDayMonth(s.from) : null;
    const every = slots.length > 14 ? 6 : 3;
    return i % every === 0 ? formatDayMonth(s.from) : null;
  };
  const picked = sel !== null && slots[sel]?.v != null ? slots[sel] : null;
  return (
    <section className="card" aria-label={title}>
      <div className="flex min-h-[28px] items-center justify-between gap-2">
        <h2 className="metric-label">{title}</h2>
        {info && <span className="-my-3 -mr-2">{info}</span>}
      </div>
      {points.length === 0 ? (
        <p className="mt-1 text-muted">{empty}</p>
      ) : (
        <>
          <div aria-live="polite">
            <p className="num mt-1 text-[40px] font-light leading-none tracking-tight">
              {picked ? fmt(picked.v!) : sum.value === null ? '–' : fmt(sum.value)}{' '}
              <span className="text-[17px] text-muted">{unit}</span>
            </p>
            <p className="mt-1.5 min-h-[22px] text-sm text-muted">
              {picked ? (
                slotName(picked)
              ) : sum.value === null ? (
                'Sin registros en este periodo'
              ) : sum.delta === null ? (
                mode === 'media' ? (
                  `Promedio de ${RANGES[range].long}`
                ) : (
                  'Lo más reciente'
                )
              ) : (
                <Delta
                  v={sum.delta}
                  fmt={fmt}
                  good={sum.clear ? good : undefined}
                  than={
                    mode === 'media'
                      ? `que los ${RANGES[range].long} anteriores`
                      : `que el ${formatDayMonth(sum.since!)}`
                  }
                />
              )}
            </p>
          </div>
          <div className="mt-3">
            <TrendPlot
              slots={slots}
              kind={kind}
              band={band}
              fmt={(v) => `${fmt(v)} ${unit}`}
              name={title}
              slotName={slotName}
              axisName={axisName}
              selected={picked ? sel : null}
              onSelect={setSel}
            />
          </div>
          {band && bandText && (
            <p className="mt-2 flex items-center gap-2 text-sm text-muted">
              <span className="h-3 w-5 shrink-0 rounded-[4px] bg-data/20" aria-hidden />
              {bandText}
            </p>
          )}
          {ranges.length > 1 && (
            <div
              className="segmented mt-3 [&>*]:min-h-[44px]"
              role="radiogroup"
              aria-label={`Periodo de ${title}`}
            >
              {ranges.map((r) => (
                <button
                  key={r}
                  role="radio"
                  aria-checked={range === r}
                  onClick={() => {
                    setRange(r);
                    setSel(null);
                  }}
                >
                  {RANGES[r].short}
                </button>
              ))}
            </div>
          )}
          {children}
        </>
      )}
    </section>
  );
}
