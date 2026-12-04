import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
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
    <div role="status" className="glass-strong pop rounded-[22px] p-3 pl-4 text-sm">
      <div className="flex items-center gap-3">
        <span className="flex-1">
          <b>Nueva versión disponible.</b>
          <span className="block text-muted">
            {active > 0
              ? 'Termina o pausa el entreno para actualizar.'
              : 'Te recomiendo exportar un respaldo antes de actualizar.'}
          </span>
        </span>
        <button className="btn-ghost btn-sm" onClick={() => setNeed(false)}>
          Luego
        </button>
      </div>
      <div className="mt-2 flex gap-2">
        <Link to="/ajustes#exportar" className="btn-ghost btn-sm flex-1">
          Exportar respaldo
        </Link>
        <button className="btn-primary btn-sm flex-1" disabled={active > 0} onClick={() => updateFn?.(true)}>
          Actualizar
        </button>
      </div>
    </div>
  );
}
