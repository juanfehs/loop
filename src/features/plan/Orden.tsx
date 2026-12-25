import { useState } from 'react';
import { useLoadAdjustments, useProgram, useSettings } from '../../app/context';
import { patchSettings } from '../../data/repo';
import type { DayId } from '../../data/programSchema';
import { effectiveRows, inOrder, unitsOf } from '../../domain/program';
import { moved, Reorder } from '../../ui/Reorder';
import { Sheet, toast } from '../../ui/ui';

/**
 * Orden de los ejercicios de un día. Se guarda aparte del plan (`settings.order`), así las series ya
 * anotadas siguen en su ejercicio y siempre se puede volver al orden original.
 */
export function OrdenSheet({ week, day, onClose }: { week: number; day: DayId; onClose: () => void }) {
  const program = useProgram();
  const adjs = useLoadAdjustments();
  const settings = useSettings();
  const saved = settings?.order?.[day];
  const [units, setUnits] = useState(() => unitsOf(inOrder(effectiveRows(program, week, day, adjs), saved)));
  const save = async (list: string[] | undefined) => {
    const { [day]: _, ...rest } = settings?.order ?? {};
    const order = list ? { ...rest, [day]: list } : rest;
    await patchSettings({ order: Object.keys(order).length ? order : undefined });
    toast(list ? 'Orden guardado' : 'Orden original');
    onClose();
  };
  return (
    <Sheet open onClose={onClose} title={`Orden del Día ${day}`}>
      <p className="mb-2 text-sm text-muted">
        Vale para todas las semanas. Lo más importante para ti, primero: ahí tienes más energía.
      </p>
      <Reorder
        label="Ejercicios"
        items={units.map((u) => ({
          id: String(u[0].index),
          name: [...new Set(u.map((r) => r.exercise.name))].join(' + '),
        }))}
        onMove={(i, by) => setUnits(moved(units, i, by))}
      />
      <button className="btn-primary mt-4 w-full" onClick={() => save(units.map((u) => u[0].exerciseId))}>
        Guardar orden
      </button>
      {saved && (
        <button className="btn-ghost mt-2 w-full" onClick={() => save(undefined)}>
          Volver al orden original
        </button>
      )}
    </Sheet>
  );
}
