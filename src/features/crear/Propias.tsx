import { useState } from 'react';
import { OWN_SLOTS, ownId, type OwnExercise } from '../../builder/catalog';
import { Icon } from '../../ui/ui';

/** Name and movement of a machine Loop does not know, or of an exercise a professional gave them. */
export function OwnForm({
  taken,
  slot: start = '',
  loaded = true,
  onAdd,
  onCancel,
}: {
  /** Every machine they ever added, hidden ones too: ids are never used twice. */
  taken: readonly OwnExercise[];
  slot?: string;
  /** Whether "Lleva peso en kilos" starts checked. */
  loaded?: boolean;
  onAdd: (m: OwnExercise) => void;
  onCancel?: () => void;
}) {
  const [name, setName] = useState('');
  const [slot, setSlot] = useState(start);
  const [kg, setKg] = useState(loaded && start !== 'recuperacion');
  const clean = name.trim().replace(/\s+/g, ' ');
  const repeated = taken.some((m) => !m.hidden && m.name.toLowerCase() === clean.toLowerCase());
  return (
    <div className="card space-y-3 p-4" role="group" aria-label="Agregar una propia">
      <div>
        <label className="label" htmlFor="own-name">
          Cómo se llama
        </label>
        <input
          id="own-name"
          className="field"
          placeholder={start === 'recuperacion' ? 'Ej.: rotación con banda roja' : 'Ej.: hack squat'}
          maxLength={40}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        {repeated && <p className="mt-1 text-sm text-warn">Ya tienes una con ese nombre.</p>}
      </div>
      <div>
        <label className="label" htmlFor="own-slot">
          Qué haces en ella
        </label>
        <select
          id="own-slot"
          className="field"
          value={slot}
          onChange={(e) => {
            setSlot(e.target.value);
            if (e.target.value === 'recuperacion') setKg(false);
          }}
        >
          <option value="" disabled>
            Elige el movimiento
          </option>
          {OWN_SLOTS.map((s) => (
            <option key={s.slot} value={s.slot}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
      <label className="flex min-h-[44px] items-center gap-3 text-[15px]">
        <input
          type="checkbox"
          className="h-5 w-5 accent-[rgb(var(--c-accent))]"
          checked={kg}
          onChange={(e) => setKg(e.target.checked)}
        />
        Lleva peso en kilos
      </label>
      <div className="flex gap-2">
        <button
          className="btn-primary flex-1"
          disabled={!clean || !slot || repeated}
          onClick={() => {
            onAdd({ id: ownId(clean, taken), name: clean, slot, kg });
            setName('');
          }}
        >
          Agregar
        </button>
        {onCancel && (
          <button className="btn-ghost" onClick={onCancel}>
            Cancelar
          </button>
        )}
      </div>
    </div>
  );
}

/** Their machines as chips, to count on them or not, and the way to add one. */
export function OwnPicker({
  machines,
  value,
  onChange,
  onAdd,
  rehab = false,
  loaded,
}: {
  machines: readonly OwnExercise[];
  value: string[];
  onChange: (ids: string[]) => void;
  onAdd: (m: OwnExercise) => void;
  /** Only the exercises a professional gave them. */
  rehab?: boolean;
  loaded?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const shown = machines.filter((m) => !m.hidden && (m.slot === 'recuperacion') === rehab);
  const title = rehab ? 'Lo que te mandaron' : 'Tus máquinas y ejercicios';
  return (
    <div role="group" aria-label={title} className="space-y-2">
      <p className="label !mb-0">{title}</p>
      {shown.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {shown.map((m) => (
            <button
              key={m.id}
              className="chip"
              aria-pressed={value.includes(m.id)}
              onClick={() =>
                onChange(value.includes(m.id) ? value.filter((x) => x !== m.id) : [...value, m.id])
              }
            >
              {m.name}
            </button>
          ))}
        </div>
      )}
      {open ? (
        <OwnForm
          taken={machines}
          slot={rehab ? 'recuperacion' : ''}
          loaded={loaded}
          onAdd={(m) => {
            onAdd(m);
            setOpen(false);
          }}
          onCancel={() => setOpen(false)}
        />
      ) : (
        <button className="btn-ghost w-full" onClick={() => setOpen(true)}>
          <Icon name="plus" size={18} /> {rehab ? 'Agregar un ejercicio' : 'Agregar una que no está'}
        </button>
      )}
    </div>
  );
}
