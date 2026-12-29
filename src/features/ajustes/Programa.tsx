import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Program } from '../../data/programSchema';
import { useLiveQuery } from 'dexie-react-hooks';
import { useOwnProgram, useProgram } from '../../app/context';
import { db } from '../../data/db';
import { shareOrDownload, stamp } from '../../data/dataio';
import { clearUserFile, readOwnFile } from '../../data/userProgram';
import { attempt, Section, Sheet, toast } from '../../ui/ui';

/** Qué programa usa este dispositivo: la plantilla ajustada en la bienvenida o un archivo propio. */
export function TuPrograma() {
  const program = useProgram();
  const { error } = useOwnProgram();
  const files = useLiveQuery(() => db.files.toArray(), []) ?? [];
  const prog = files.find((f) => f.id === 'program');
  const hist = files.find((f) => f.id === 'history');
  const [ask, setAsk] = useState(false);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const r = await readOwnFile(await f.text());
      if (r.kind === 'export')
        return toast('Es una exportación completa: impórtala en Ajustes → Datos y copias.');
      toast(r.kind === 'program' ? 'Programa importado' : 'Historial del ciclo 1 importado');
    } catch (e) {
      toast((e as Error).message);
    }
  };

  return (
    <Section title="Tu programa">
      <p className="text-sm">
        <b>{program.meta.title}</b>
        <span className="block text-xs text-muted">
          {prog?.origin === 'importado'
            ? 'Importado desde tu archivo.'
            : prog?.origin === 'creador'
              ? 'Creado por Loop con tus respuestas.'
              : prog
                ? 'La plantilla de Loop, ajustada a tus datos al empezar.'
                : 'La plantilla de Loop, sin ajustar.'}{' '}
          Vive solo en este dispositivo y viaja en tus respaldos.
        </span>
      </p>
      {error && (
        <p role="alert" className="text-sm text-bad">
          Tu programa guardado no se pudo abrir y se está usando la plantilla. {error}
        </p>
      )}
      {program.builder && <PorQue program={program} />}
      <Link to="/crear" className="btn-primary w-full">
        Crear una rutina nueva
      </Link>
      <label className="btn-ghost w-full cursor-pointer">
        Importar programa o historial (JSON)
        <input
          type="file"
          accept=".json,application/json"
          className="sr-only"
          onChange={(e) => onFile(e.target.files?.[0]).finally(() => (e.target.value = ''))}
        />
      </label>
      <button
        className="btn-ghost w-full"
        onClick={() =>
          shareOrDownload(
            `loop-programa-${stamp()}.json`,
            JSON.stringify(program, null, 1),
            'application/json',
          )
        }
      >
        Exportar mi programa (JSON)
      </button>
      {prog && (
        <button className="btn-ghost w-full" onClick={() => setAsk(true)}>
          Volver a la plantilla
        </button>
      )}
      {hist && (
        <button
          className="btn-ghost w-full"
          onClick={() =>
            attempt(async () => {
              await clearUserFile('history');
              toast('Historial quitado de este dispositivo');
            })
          }
        >
          Quitar el historial del ciclo 1
        </button>
      )}
      <Sheet open={ask} onClose={() => setAsk(false)} title="Volver a la plantilla">
        <p className="mb-4 text-sm">
          Se borra tu programa de este dispositivo y Loop usa la plantilla sin ajustar. Tus entrenos y
          registros se quedan. Si quieres conservarlo, expórtalo antes.
        </p>
        <button
          className="btn-primary w-full"
          onClick={() =>
            attempt(async () => {
              await clearUserFile('program');
              setAsk(false);
              toast('Usando la plantilla');
            })
          }
        >
          Volver a la plantilla
        </button>
      </Sheet>
    </Section>
  );
}

/** The reasons of a routine made by Loop, folded. */
function PorQue({ program }: { program: Program }) {
  const reasons = program.builder?.reasons ?? [];
  return (
    <details className="rounded-2xl bg-fg/5 p-3">
      <summary className="cursor-pointer text-sm font-semibold">Por qué tu rutina es así</summary>
      <ul className="mt-2 space-y-2">
        {reasons.map((x) => (
          <li key={x.id} className="text-sm">
            <b>{x.title}.</b> {x.text} <span className="text-xs text-muted">{x.source}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Dirección para comentarios, puesta al publicar (variable FEEDBACK_EMAIL del repositorio). */
const FEEDBACK = (import.meta.env.VITE_FEEDBACK_EMAIL as string | undefined)?.trim();

/** Lo justo para entender un fallo: la versión y qué teléfono es. */
const device = () => {
  const ua = navigator.userAgent;
  const phone = /iPhone|iPad/.exec(ua)?.[0] ?? (/Android/.test(ua) ? 'Android' : 'computador');
  return `Loop v${__APP_VERSION__} · ${phone}`;
};

/**
 * Opinar sin cuenta ni servidor: se escribe aquí y sale por donde la persona quiera (WhatsApp, correo…),
 * hacia quien le pasó la app. Si al publicar se puso una dirección, se abre un correo a ella.
 */
export function Comentarios() {
  const [text, setText] = useState('');
  const send = async () => {
    const body = ['Mi opinión de Loop:', text.trim(), '', `— ${device()}`].join('\n');
    if (FEEDBACK) {
      window.location.href = `mailto:${FEEDBACK}?subject=${encodeURIComponent('Loop')}&body=${encodeURIComponent(body)}`;
      return;
    }
    if (navigator.share) {
      try {
        await navigator.share({ text: body });
        setText('');
        return toast('Gracias por contarlo');
      } catch (e) {
        // Cerrar el menú no es un error, y lo escrito se queda.
        if ((e as Error).name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(body);
      toast('Copiado: pégalo en un mensaje');
    } catch {
      toast('No se pudo enviar. Cópialo a mano.');
    }
  };
  return (
    <Section title="Tu opinión">
      <p className="text-sm text-muted">
        {FEEDBACK
          ? 'Loop está en prueba. Se abre un correo con lo que escribas.'
          : 'Loop está en prueba. Escríbelo aquí y envíaselo a quien te pasó la app.'}
      </p>
      <textarea
        className="field min-h-[96px] py-3"
        aria-label="Tu opinión"
        placeholder="Qué te gustó, qué te costó, qué le falta"
        value={text}
        maxLength={2000}
        onChange={(e) => setText(e.target.value)}
      />
      <button className="btn-primary w-full" disabled={!text.trim()} onClick={send}>
        Enviar
      </button>
      <p className="text-center text-xs text-muted">Solo se agrega: {device()}</p>
    </Section>
  );
}
