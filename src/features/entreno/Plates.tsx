import { useEffect, useState } from 'react';
import { platesPerSide, PLATE_COLORS } from '../../domain/strength';
import { Sheet, Stepper } from '../../ui/ui';

export function PlateBar({ perSide }: { perSide: number[] }) {
  const h = (p: number) => 40 + Math.min(1, p / 25) * 80;
  return (
    <div
      className="flex h-32 items-center justify-center"
      role="img"
      aria-label={`Por lado: ${perSide.join(', ') || 'nada'} kg`}
    >
      <div className="h-3 w-16 rounded-l bg-muted" />
      {perSide.map((p, i) => (
        <div
          key={i}
          className="mx-[1px] flex w-5 items-center justify-center rounded text-[9px] font-bold text-ink"
          style={{ height: h(p), background: PLATE_COLORS[String(p)] ?? '#94A3B8' }}
        >
          <span className="-rotate-90">{p}</span>
        </div>
      ))}
      <div className="h-3 w-6 rounded-r bg-muted" />
    </div>
  );
}

export function PlatesSheet({
  kg,
  onClose,
  barKg,
  plates,
}: {
  kg: number | null;
  onClose: () => void;
  barKg: number;
  plates: number[];
}) {
  const [v, setV] = useState(kg ?? 60);
  useEffect(() => {
    if (kg !== null) setV(kg);
  }, [kg]);
  const r = platesPerSide(v, barKg, plates);
  return (
    <Sheet open={kg !== null} onClose={onClose} title="Calculadora de discos">
      <div className="flex justify-center">
        <Stepper value={v} onChange={setV} step={2.5} min={barKg} label="Carga total" suffix="kg" />
      </div>
      <PlateBar perSide={r.perSide} />
      <p className="num text-center text-lg font-semibold">
        Por lado: {r.perSide.length ? r.perSide.join(' + ') : 'solo la barra'} kg
      </p>
      <p className="text-center text-sm text-muted">
        Barra de {barKg} kg
        {r.remainderKg ? ` · faltan ${r.remainderKg} kg con tus discos (${r.achievedKg} kg)` : ''}
      </p>
    </Sheet>
  );
}
