import { useState } from 'react';
import { useSettings, useSports } from '../../app/context';
import { patchSettings } from '../../data/repo';
import { sameSport } from '../../domain/sports';
import { toast } from '../../ui/ui';

/** Los más comunes, para no escribir. Se guarda el nombre tal como se lee. */
const COMMON = [
  'Squash',
  'Kickboxing',
  'Fútbol',
  'Tenis',
  'Pádel',
  'Correr',
  'Bicicleta',
  'Natación',
  'Yoga',
];

/** Suma un deporte a tu lista: con un toque o escribiéndolo. */
export function AddSport({ onAdded }: { onAdded?: (tag?: string) => void }) {
  const settings = useSettings();
  const sports = useSports();
  const [name, setName] = useState('');
  const add = async (raw: string) => {
    const n = raw.trim();
    if (!n) return;
    if (sports.some((x) => sameSport(x.name, n))) return toast(`${n} ya está en tu lista`);
    // Sin ninguno, el primero es el principal.
    await patchSettings(
      sports.length ? { moreSports: [...(settings?.moreSports ?? []), n] } : { sportName: n },
    );
    setName('');
    toast(`${n}: listo para anotar`);
    onAdded?.(sports.length ? n : undefined);
  };
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        void add(name);
      }}
    >
      <div className="flex flex-wrap gap-2" role="group" aria-label="Deportes comunes">
        {COMMON.filter((x) => !sports.some((y) => sameSport(x, y.name))).map((x) => (
          <button key={x} type="button" className="chip" onClick={() => void add(x)}>
            {x}
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        <input
          className="field min-w-0 flex-1"
          aria-label="Escribe otro deporte"
          placeholder="Escribe otro"
          maxLength={40}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button className="btn-ghost shrink-0" disabled={!name.trim()}>
          Agregar
        </button>
      </div>
    </form>
  );
}
