import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { exportCopy, restoreCopy, saveExportFile } from '../../data/dataio';
import { activeSession } from '../../data/repo';
import { listCopies, type CopyInfo, type CopyReason } from '../../data/safety';
import { attempt, Section, Sheet, toast } from '../../ui/ui';
import { listOf } from './tableNames';

const REASON: Record<CopyReason, string> = {
  actualizar: 'Antes de actualizar Loop',
  importar: 'Antes de fusionar un archivo',
  reemplazar: 'Antes de reemplazar tus datos',
  programa: 'Antes de cambiar tu programa',
  ciclo1: 'Antes de cambiar el ciclo 1',
  demo: 'Antes de cambiar la demostración',
  recuperar: 'Antes de recuperar otra copia',
};

const when = (ms: number) =>
  new Date(ms).toLocaleString('es-CO', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });

/** Copies the app saves on its own before touching many rows: see them, take them out, go back to one. */
export function Copias() {
  const copies = useLiveQuery(listCopies, []) ?? [];
  const [chosen, setChosen] = useState<CopyInfo | null>(null);
  const [busy, setBusy] = useState(false);

  const restore = async (c: CopyInfo) => {
    if (await activeSession()) return toast('Termina el entreno en curso antes de recuperar una copia.');
    setBusy(true);
    await attempt(async () => {
      await restoreCopy(c);
      setChosen(null);
      toast('Copia recuperada. Lo que tenías quedó en otra copia.');
    });
    setBusy(false);
  };

  return (
    <Section title="Copias de seguridad en este dispositivo">
      <p className="text-sm text-muted">
        Loop guarda una copia completa antes de actualizar su base de datos, importar un archivo o cambiar
        muchos registros a la vez. Si borras la app o pierdes el teléfono, se van con él: el respaldo en
        Archivos sigue siendo necesario.
      </p>
      {copies.length === 0 && <p className="text-sm">Todavía no hay copias.</p>}
      <ul className="space-y-2">
        {copies.map((c) => (
          <li key={c.id} className="rounded-2xl bg-surface p-3 text-sm">
            <b className="block">{REASON[c.reason]}</b>
            <span className="block text-muted">
              {when(c.at)} · {listOf(c.counts, ['sessions', 'sets', 'dailyLogs']) || 'sin entrenos'}
              {c.photosLeftOut ? ' · sin fotos' : ''}
            </span>
            <span className="mt-2 grid grid-cols-2 gap-2">
              <button
                className="btn-ghost btn-sm"
                aria-label={`Guardar en Archivos la copia del ${when(c.at)}`}
                onClick={() =>
                  attempt(async () => {
                    await saveExportFile(await exportCopy(c), 'loop-copia');
                  })
                }
              >
                Guardar en Archivos
              </button>
              <button
                className="btn-ghost btn-sm"
                aria-label={`Recuperar la copia del ${when(c.at)}`}
                onClick={() => setChosen(c)}
              >
                Recuperar
              </button>
            </span>
          </li>
        ))}
      </ul>
      <Sheet open={!!chosen} onClose={() => setChosen(null)} title="Recuperar esta copia">
        {chosen && (
          <>
            <p className="mb-2 text-sm">
              Loop vuelve a como estaba el {when(chosen.at)}: {listOf(chosen.counts)}.
            </p>
            <p className="mb-4 text-sm text-muted">
              Lo que registraste después sale de la app, pero antes se guarda en otra copia, así que puedes
              devolverte.{chosen.photosLeftOut ? ' Tus fotos se quedan como están.' : ''}
            </p>
            <button className="btn-primary w-full" disabled={busy} onClick={() => restore(chosen)}>
              {busy ? 'Recuperando…' : 'Recuperar'}
            </button>
          </>
        )}
      </Sheet>
    </Section>
  );
}
