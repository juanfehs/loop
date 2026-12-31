import { useState } from 'react';
import { useProgram, useSettings, useSports } from '../../app/context';
import { patchSettings } from '../../data/repo';
import { newSport, onlyMySports, sameSport, type Sport } from '../../domain/sports';
import { Icon, toast } from '../../ui/ui';

/** Los más comunes, para no escribir. Se guarda el nombre tal como se lee. */
export const COMMON = [
  'Squash',
  'Kickboxing',
  'Fútbol',
  'Tenis',
  'Pádel',
  'Baloncesto',
  'Correr',
  'Bicicleta',
  'Natación',
  'Caminata',
  'Yoga',
  'Boxeo',
  'Elíptica',
  'Escaladora',
  'Remo',
];

/** Guarda un deporte en tu lista y devuelve cómo se anota (vacío = el principal). */
export function useAddSport() {
  const settings = useSettings();
  const sports = useSports();
  const program = useProgram();
  return async (raw: string): Promise<string | undefined> => {
    const name = raw.trim();
    const known = sports.find((x) => sameSport(x.name, name));
    if (known) return known.tag;
    if (sports.length) {
      await patchSettings({ moreSports: [...(settings?.moreSports ?? []), name] });
      return name;
    }
    // El primero es el principal. Los días de otro deporte que traiga la plantilla no son suyos: libres.
    await patchSettings({
      sportName: name,
      schedule: onlyMySports(settings?.schedule ?? program.weeklySchedule, []),
    });
    return undefined;
  };
}

function Tile({ sport, onClick }: { sport: Sport; onClick: () => void }) {
  return (
    <button
      type="button"
      className="flex min-h-[76px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl bg-raised text-sm font-semibold transition active:scale-[0.97]"
      onClick={onClick}
    >
      <Icon name={sport.icon} size={22} className="text-muted" />
      <span className="max-w-full truncate px-1 max-[360px]:text-xs">{sport.name}</span>
    </button>
  );
}

/** Elegir un deporte con un toque o escribiéndolo. Con `mine`, los tuyos salen primero. */
export function SportPicker({ mine, onPick }: { mine?: boolean; onPick: (s: Sport) => void }) {
  const sports = useSports();
  const [name, setName] = useState('');
  const others = COMMON.filter((x) => !sports.some((y) => sameSport(x, y.name)));
  const both = mine && sports.length > 0;
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const typed = name.trim();
        if (!typed) return;
        const known = sports.find((x) => sameSport(x.name, typed));
        if (known && !mine) return toast(`${known.name} ya está en tu lista`);
        setName('');
        onPick(known ?? newSport(typed));
      }}
    >
      {both && (
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="Tus deportes">
          {sports.map((x) => (
            <Tile key={x.name} sport={x} onClick={() => onPick(x)} />
          ))}
        </div>
      )}
      {both && <p className="metric-label pt-1">Otros deportes</p>}
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Deportes comunes">
        {others.map((x) => (
          <Tile key={x} sport={newSport(x)} onClick={() => onPick(newSport(x))} />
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
          {mine ? 'Elegir' : 'Agregar'}
        </button>
      </div>
    </form>
  );
}
