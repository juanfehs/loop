import { Icon } from './ui';

export function moved<T>(xs: readonly T[], i: number, by: 1 | -1): T[] {
  const out = [...xs];
  const j = i + by;
  if (j < 0 || j >= out.length) return out;
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

/** Lista que se ordena con flechas: sirve igual con el dedo, el teclado y un lector de pantalla. */
export function Reorder({
  items,
  label,
  onMove,
}: {
  items: { id: string; name: string; note?: string }[];
  label: string;
  onMove: (from: number, by: 1 | -1) => void;
}) {
  return (
    <ol className="divide-y divide-line" aria-label={label}>
      {items.map((x, i) => (
        <li key={x.id} className="flex min-h-[52px] items-center gap-2">
          <span className="num w-5 shrink-0 text-sm text-muted">{i + 1}</span>
          <span className="min-w-0 flex-1 leading-snug">
            {x.name}
            {x.note && <span className="block text-sm text-muted">{x.note}</span>}
          </span>
          {([-1, 1] as const).map((by) => (
            <button
              key={by}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-fg transition active:bg-raised disabled:opacity-25"
              aria-label={`${by < 0 ? 'Subir' : 'Bajar'} ${x.name}`}
              disabled={by < 0 ? i === 0 : i === items.length - 1}
              onClick={() => onMove(i, by)}
            >
              <Icon name="next" size={18} className={by < 0 ? '-rotate-90' : 'rotate-90'} />
            </button>
          ))}
        </li>
      ))}
    </ol>
  );
}
