/** Línea mínima de tendencia: un solo tono, sin ejes; el último punto marcado. */
export function Sparkline({
  values,
  label,
  width = 104,
  height = 30,
  i = 0,
}: {
  values: (number | null)[];
  label: string;
  width?: number;
  height?: number;
  /** Su lugar en una lista: se traza después que las de arriba. */
  i?: number;
}) {
  const nums = values.filter((v): v is number => v !== null);
  if (nums.length < 2) return <span style={{ width, height }} className="inline-block" aria-hidden />;
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  const pad = 4;
  const x = (i: number) => pad + (i * (width - 2 * pad)) / Math.max(1, values.length - 1);
  const y = (v: number) => (max === min ? height / 2 : pad + ((max - v) * (height - 2 * pad)) / (max - min));
  // Tramos continuos (un hueco corta la línea).
  const segs: string[] = [];
  let cur: string[] = [];
  values.forEach((v, i) => {
    if (v === null) {
      if (cur.length) segs.push(cur.join(' '));
      cur = [];
    } else cur.push(`${x(i).toFixed(1)},${y(v).toFixed(1)}`);
  });
  if (cur.length) segs.push(cur.join(' '));
  const lastI = values
    .map((v, i) => (v === null ? -1 : i))
    .filter((i) => i >= 0)
    .pop()!;
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={label}
      className="shrink-0"
      style={{ ['--i' as string]: i }}
    >
      {segs.map((p, k) =>
        p.includes(' ') ? (
          <polyline
            key={k}
            points={p}
            fill="none"
            stroke="rgb(var(--c-data))"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={1}
            className="draw"
          />
        ) : (
          <circle key={k} cx={p.split(',')[0]} cy={p.split(',')[1]} r={1.5} fill="rgb(var(--c-data))" />
        ),
      )}
      <circle cx={x(lastI)} cy={y(values[lastI]!)} r={3} fill="rgb(var(--c-data))" className="draw-dot" />
    </svg>
  );
}
