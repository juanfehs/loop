import { useEffect, useState } from 'react';
import { plateSetupOf, useSettings, type PlateSetup } from '../../app/context';
import { patchSettings } from '../../data/repo';
import {
  kgToLb,
  lbToKg,
  nearestLoadable,
  platesPerSide,
  PLATE_COLORS,
  PLATE_COLORS_LB,
} from '../../domain/strength';
import { Sheet, Stepper } from '../../ui/ui';

const fmt = (x: number, d = 1) => x.toLocaleString('es-CO', { maximumFractionDigits: d });

export function PlateBar({ perSide, unit = 'kg' }: { perSide: number[]; unit?: 'kg' | 'lb' }) {
  const biggest = unit === 'lb' ? 55 : 25;
  const colors = unit === 'lb' ? PLATE_COLORS_LB : PLATE_COLORS;
  const h = (p: number) => 40 + Math.min(1, p / biggest) * 80;
  return (
    <div
      className="flex h-32 items-center justify-center"
      role="img"
      aria-label={`Por lado: ${perSide.map((p) => fmt(p, 2)).join(', ') || 'nada'} ${unit}`}
    >
      <div className="h-3 w-16 rounded-l bg-muted" />
      {perSide.map((p, i) => (
        <div
          key={i}
          className="mx-[1px] flex w-5 items-center justify-center rounded text-[9px] font-bold text-ink"
          style={{ height: h(p), background: colors[String(p)] ?? '#94A3B8' }}
        >
          <span className="-rotate-90">{fmt(p, 2)}</span>
        </div>
      ))}
      <div className="h-3 w-6 rounded-r bg-muted" />
    </div>
  );
}

/** Carga de la calculadora en la unidad de los discos, a partir de una carga en kg. */
function startValue(kg: number, s: PlateSetup) {
  return s.unit === 'lb' ? nearestLoadable(kgToLb(kg), s.bar, s.plates) : kg;
}

/**
 * Calculadora de discos. Las cargas del plan y del historial están en kg; si tu gimnasio usa
 * libras, la calculadora arma la carga en lb más cercana y te dice cuántos kg son.
 */
export function PlatesSheet({ kg, onClose }: { kg: number | null; onClose: () => void }) {
  const settings = useSettings();
  const ps = plateSetupOf(settings);
  const [v, setV] = useState(() => startValue(kg ?? 60, ps));
  useEffect(() => {
    if (kg !== null) setV(startValue(kg, plateSetupOf(settings)));
    // Solo al abrir con una carga nueva; cambiar de unidad convierte en setUnit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kg]);
  const r = platesPerSide(v, ps.bar, ps.plates);
  const step = 2 * Math.min(...ps.plates);
  const lb = ps.unit === 'lb';
  const onBarKg = lb ? lbToKg(r.achievedKg) : r.achievedKg;

  const setUnit = (unit: 'kg' | 'lb') => {
    if (unit === ps.unit) return;
    const next = plateSetupOf(settings, unit);
    const curKg = lb ? lbToKg(v) : v;
    setV(
      unit === 'lb'
        ? nearestLoadable(kgToLb(curKg), next.bar, next.plates)
        : nearestLoadable(curKg, next.bar, next.plates),
    );
    void patchSettings({ plateUnit: unit });
  };

  return (
    <Sheet open={kg !== null} onClose={onClose} title="Calculadora de discos">
      <div className="mb-3 flex justify-center">
        <div role="radiogroup" aria-label="Unidad de los discos" className="segmented w-40">
          {(['lb', 'kg'] as const).map((u) => (
            <button key={u} role="radio" aria-checked={ps.unit === u} onClick={() => setUnit(u)}>
              {u}
            </button>
          ))}
        </div>
      </div>
      <div className="flex justify-center">
        <Stepper value={v} onChange={setV} step={step} min={ps.bar} label="Carga total" suffix={ps.unit} />
      </div>
      <PlateBar perSide={r.perSide} unit={ps.unit} />
      <p className="num text-center text-lg font-semibold">
        Por lado: {r.perSide.length ? r.perSide.map((p) => fmt(p, 2)).join(' + ') : 'solo la barra'} {ps.unit}
      </p>
      <p className="text-center text-sm text-muted">
        Barra de {fmt(ps.bar, 2)} {ps.unit}
        {r.remainderKg
          ? ` · faltan ${fmt(r.remainderKg, 2)} ${ps.unit} con tus discos (${fmt(r.achievedKg, 2)} ${ps.unit})`
          : ''}
      </p>
      {lb && (
        <div className="mt-3 space-y-1 rounded-2xl bg-raised p-3 text-center text-sm">
          <p className="num">
            En la barra:{' '}
            <b>
              {fmt(r.achievedKg, 2)} lb = {fmt(onBarKg)} kg
            </b>
          </p>
          {kg !== null && (
            <p className="num text-muted">
              El plan pide {fmt(kg)} kg ≈ {fmt(kgToLb(kg))} lb
              {Math.abs(onBarKg - kg) >= 0.1
                ? ` (${onBarKg > kg ? '+' : '−'}${fmt(Math.abs(onBarKg - kg))} kg)`
                : ''}
            </p>
          )}
          <p className="text-xs text-muted">
            La app guarda en kg: si levantas esto, anota {fmt(onBarKg)} kg.
          </p>
        </div>
      )}
    </Sheet>
  );
}
