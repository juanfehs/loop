import { useState, type ReactNode } from 'react';
import type { Root } from 'react-dom/client';
import { exportAsIs, saveExportFile } from '../data/dataio';
import { prepareDatabase, SafetyCopyError } from '../data/safety';

/**
 * Opens the app once the data is safe: if this version changes the database, a full copy is saved
 * first. If it cannot be saved, nothing is updated and the person decides, with a file in hand.
 */
export async function start(root: Root, app: ReactNode) {
  try {
    await prepareDatabase(() =>
      root.render(
        <Screen title="Preparando la actualización">
          <p role="status" className="text-muted">
            Guardando una copia de tus datos. No cierres Loop.
          </p>
        </Screen>,
      ),
    );
    root.render(app);
  } catch (e) {
    root.render(
      <CopyFailed
        error={e as Error}
        onRetry={() => void start(root, app)}
        onContinue={() => root.render(app)}
      />,
    );
  }
}

function Screen({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="pt-chrome-4 mx-auto min-h-[100dvh] max-w-xl space-y-4 px-6 pb-10">
      <h1 className="text-xl font-bold">{title}</h1>
      {children}
    </main>
  );
}

export function CopyFailed({
  error,
  onRetry,
  onContinue,
}: {
  error: Error;
  onRetry: () => void;
  onContinue: () => void;
}) {
  const [saved, setSaved] = useState(false);
  const [problem, setProblem] = useState('');
  const save = async () => {
    setProblem('');
    try {
      const file = await exportAsIs();
      if (!file) throw new Error('no encontré datos en este dispositivo');
      if (await saveExportFile(file)) setSaved(true);
    } catch (e) {
      setProblem(`No se pudo guardar el archivo: ${(e as Error).message}`);
    }
  };
  return (
    <Screen title="Loop no se actualizó">
      <p>
        {error instanceof SafetyCopyError
          ? 'Antes de actualizar tu base de datos, Loop guarda una copia completa, y esta vez no pudo. Tus datos siguen como estaban.'
          : 'No se pudo leer tu base de datos. No se cambió nada.'}
      </p>
      <pre className="overflow-x-auto whitespace-pre-wrap rounded-2xl bg-surface p-3 text-xs">
        {error.message}
      </pre>
      <p className="text-sm text-muted">
        Suele pasar cuando el teléfono está sin espacio. Libera un poco e intenta de nuevo, o guarda tus datos
        en un archivo para poder seguir.
      </p>
      <button className="btn-primary w-full" onClick={onRetry}>
        Intentar de nuevo
      </button>
      <button className="btn-ghost w-full" onClick={save}>
        Guardar mis datos en un archivo
      </button>
      {problem && (
        <p role="alert" className="text-sm text-bad">
          {problem}
        </p>
      )}
      {saved && (
        <button className="btn-ghost w-full" onClick={onContinue}>
          Ya guardé el archivo: actualizar
        </button>
      )}
    </Screen>
  );
}
