import { useState, type ReactNode } from 'react';
import { Icon, Sheet, toast } from '../ui/ui';
import {
  APP_URL,
  copyLink,
  isAndroid,
  isInApp,
  isIOS,
  isStandalone,
  promptInstall,
  useInstall,
} from './install';

function Steps({ children }: { children: ReactNode[] }) {
  return (
    <ol className="space-y-4 text-sm">
      {children.map((c, i) => (
        <li key={i} className="flex gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent font-bold text-accent-fg">
            {i + 1}
          </span>
          <span className="self-center">{c}</span>
        </li>
      ))}
    </ol>
  );
}

export function IosSteps() {
  return (
    <Steps>
      <>
        Abre Loop en <b>Safari</b> y toca <b>Compartir</b> <Icon name="share" size={18} className="inline" />.
      </>
      <>
        Baja y toca <b>Agregar a pantalla de inicio</b> <Icon name="plus" size={18} className="inline" />.
      </>
      <>
        Toca <b>Agregar</b> y abre Loop desde el ícono.
      </>
    </Steps>
  );
}

export function AndroidSteps() {
  return (
    <Steps>
      <>
        Abre Loop en <b>Chrome</b> y toca el menú <b>⋮</b>.
      </>
      <>
        Toca <b>Agregar a la pantalla principal</b> o <b>Instalar app</b>.
      </>
      <>
        Toca <b>Instalar</b> y abre Loop desde el ícono.
      </>
    </Steps>
  );
}

const note = 'mt-4 rounded-2xl bg-surface p-3 text-sm';

/** Fuera de la app instalada, cómo instalarla: con un toque donde Android deja, o paso a paso. */
export function InstallGuide() {
  const [dismissed, setDismissed] = useState(() => sessionStorage.getItem('loop-install-dismissed') === '1');
  const [open, setOpen] = useState(false);
  const install = useInstall();
  const ios = isIOS();
  if (dismissed || isStandalone() || install === 'installed' || !(ios || isAndroid())) return null;
  const inApp = isInApp();
  const oneTap = install === 'ready' && !inApp;
  return (
    <>
      <div>
        <div className="glass-strong flex items-center gap-3 rounded-[22px] p-3 pl-4 text-sm">
          <span className="flex-1">Instala Loop en tu pantalla de inicio para usarla sin conexión.</span>
          <button className="btn-primary btn-sm" onClick={() => (oneTap ? promptInstall() : setOpen(true))}>
            {oneTap ? 'Instalar' : 'Cómo'}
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
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={ios ? 'Instalar en iPhone' : 'Instalar en Android'}
      >
        {inApp && (
          <div className="mb-4 space-y-3">
            <p className="text-sm">
              Abriste Loop dentro de otra app y desde aquí no se puede instalar. Copia el enlace y pégalo en{' '}
              {ios ? 'Safari' : 'Chrome'}.
            </p>
            <button
              className="btn-primary w-full"
              onClick={async () =>
                toast((await copyLink()) ? 'Enlace copiado' : `Cópialo a mano: ${APP_URL}`)
              }
            >
              Copiar enlace
            </button>
          </div>
        )}
        {ios ? <IosSteps /> : <AndroidSteps />}
        {ios ? (
          <p className={note}>
            <b>Importante:</b> los datos de la app instalada son distintos de los de Safari. Instálala primero
            y registra siempre desde el ícono.
          </p>
        ) : (
          <p className={note}>
            <b>Importante:</b> tus datos quedan en el navegador con el que la instalas. Si borras los datos de
            ese navegador, se borran los de Loop.
          </p>
        )}
      </Sheet>
    </>
  );
}
