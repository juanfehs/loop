import { useState } from 'react';
import { Icon, Sheet } from '../ui/ui';

export function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function isIOS() {
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

/** iOS no muestra aviso de instalación: guía ilustrada en Safari fuera de modo standalone. */
export function InstallGuide() {
  const [dismissed, setDismissed] = useState(() => sessionStorage.getItem('loop-install-dismissed') === '1');
  const [open, setOpen] = useState(false);
  if (dismissed || isStandalone() || !isIOS()) return null;
  return (
    <>
      <div className="safe-top mx-auto max-w-xl px-4 pt-2">
        <div className="flex items-center gap-3 rounded-xl bg-raised p-3 text-sm ring-1 ring-b2">
          <span className="flex-1">Instala Loop en tu pantalla de inicio para usarla sin conexión.</span>
          <button className="btn-primary btn-sm" onClick={() => setOpen(true)}>
            Cómo
          </button>
          <button
            className="btn-ghost btn-sm"
            aria-label="Cerrar aviso"
            onClick={() => {
              sessionStorage.setItem('loop-install-dismissed', '1');
              setDismissed(true);
            }}
          >
            <Icon name="x" />
          </button>
        </div>
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} title="Instalar en iPhone">
        <ol className="space-y-4 text-sm">
          <li className="flex gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent font-bold text-accent-fg">
              1
            </span>
            <span>
              En Safari, toca <b>Compartir</b> <Icon name="share" size={18} className="inline" /> en la barra
              de abajo.
            </span>
          </li>
          <li className="flex gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent font-bold text-accent-fg">
              2
            </span>
            <span>
              Baja y toca <b>Agregar a pantalla de inicio</b>{' '}
              <Icon name="plus" size={18} className="inline" />.
            </span>
          </li>
          <li className="flex gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent font-bold text-accent-fg">
              3
            </span>
            <span>
              Toca <b>Agregar</b> y abre Loop desde el ícono.
            </span>
          </li>
        </ol>
        <p className="mt-4 rounded-xl bg-surface p-3 text-sm">
          <b>Importante:</b> los datos de la app instalada son distintos de los de Safari. Instálala primero y
          registra siempre desde el ícono.
        </p>
      </Sheet>
    </>
  );
}
