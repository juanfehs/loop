import { useState } from 'react';
import { OWN_SLOTS } from '../../builder/catalog';
import type { Settings } from '../../data/db';
import { patchSettings } from '../../data/repo';
import { Icon, Section, toast } from '../../ui/ui';
import { MotiveForm } from '../crear/Motivo';
import { OwnForm } from '../crear/Propias';

/** Por qué entrenas: lo ves en Hoy cuando llevas días sin entrenar y al terminar un bloque. */
export function TuMotivo({ s }: { s: Settings }) {
  const saved = s.motive ?? { why: [], whyText: '' };
  const [m, setM] = useState(saved);
  return (
    <Section title="Por qué entrenas">
      <p className="text-sm text-muted">
        Loop te lo recuerda si pasas días sin entrenar. Solo lo ves tú, en este teléfono y en tus respaldos.
      </p>
      <MotiveForm value={m} onChange={setM} />
      <button
        className="btn-ghost w-full"
        disabled={JSON.stringify(m) === JSON.stringify(saved)}
        onClick={async () => {
          const empty = !m.why.length && !m.whyText.trim();
          await patchSettings({ motive: empty ? undefined : { ...m, whyText: m.whyText.trim() } });
          toast('Guardado');
        }}
      >
        Guardar
      </button>
    </Section>
  );
}

/** Máquinas y ejercicios que agregó la persona. Quitar uno solo lo saca de las listas. */
export function TusMaquinas({ s }: { s: Settings }) {
  const all = s.machines ?? [];
  const [adding, setAdding] = useState(false);
  const shown = all.filter((m) => !m.hidden);
  const hide = (id: string, hidden: boolean) =>
    patchSettings({ machines: all.map((m) => (m.id === id ? { ...m, hidden: hidden || undefined } : m)) });
  return (
    <Section title="Tus máquinas y ejercicios">
      <p className="text-sm text-muted">
        Las que Loop no conoce. Puedes usarlas al sustituir un ejercicio y al crear tu próxima rutina.
      </p>
      {shown.length > 0 && (
        <ul className="group-list" aria-label="Las que agregaste">
          {shown.map((m) => (
            <li key={m.id} className="flex min-h-[56px] items-center gap-3 px-4 py-2">
              <span className="min-w-0 flex-1">
                {m.name}
                <span className="block text-sm text-muted">
                  {OWN_SLOTS.find((x) => x.slot === m.slot)?.label}
                </span>
              </span>
              <button
                className="text-link"
                aria-label={`Quitar ${m.name}`}
                onClick={async () => {
                  await hide(m.id, true);
                  toast('Quitada. Lo que entrenaste con ella sigue.', {
                    label: 'Deshacer',
                    run: () => void hide(m.id, false),
                  });
                }}
              >
                Quitar
              </button>
            </li>
          ))}
        </ul>
      )}
      {adding ? (
        <OwnForm
          taken={all}
          onAdd={async (m) => {
            await patchSettings({ machines: [...all, m] });
            toast(`${m.name}: lista para usar`);
            setAdding(false);
          }}
          onCancel={() => setAdding(false)}
        />
      ) : (
        <button className="btn-ghost w-full" onClick={() => setAdding(true)}>
          <Icon name="plus" size={18} /> Agregar una
        </button>
      )}
    </Section>
  );
}
