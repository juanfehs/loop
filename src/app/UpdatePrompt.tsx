import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { registerSW } from 'virtual:pwa-register';
import { db } from '../data/db';

let updateFn: ((reload?: boolean) => Promise<void>) | null = null;

/** Aviso "Nueva versión disponible". Nunca recarga sola, y no deja actualizar durante un entreno. */
export function UpdatePrompt() {
  const [need, setNeed] = useState(false);
  const active = useLiveQuery(() => db.sessions.where('status').equals('active').count(), [], 0);
  useEffect(() => {
    if (updateFn || !('serviceWorker' in navigator) || import.meta.env.DEV) return;
    updateFn = registerSW({
      onNeedRefresh: () => setNeed(true),
      onRegisteredSW(_url, reg) {
        // Revisa actualizaciones al volver a la app (sin temporizadores)
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') void reg?.update();
        });
      },
    });
  }, []);
  if (!need) return null;
  return (
    <div className="safe-top fixed inset-x-0 top-0 z-40 flex justify-center px-3 pt-2">
      <div
        role="status"
        className="flex w-full max-w-xl items-center gap-3 rounded-xl bg-raised p-3 text-sm shadow-lg ring-1 ring-line"
      >
        <span className="flex-1">
          Nueva versión disponible.
          {active > 0 && (
            <span className="block text-muted">Termina o pausa el entreno para actualizar.</span>
          )}
        </span>
        <button className="btn-primary btn-sm" disabled={active > 0} onClick={() => updateFn?.(true)}>
          Actualizar
        </button>
        <button className="btn-ghost btn-sm" onClick={() => setNeed(false)}>
          Luego
        </button>
      </div>
    </div>
  );
}
