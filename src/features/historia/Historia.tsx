import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ProgramScope, useProgram } from '../../app/context';
import { db, type Session } from '../../data/db';
import { isReal } from '../../data/sources';
import { formatDate } from '../../domain/dates';
import { dayName } from '../../domain/program';
import { Icon, Page, toast } from '../../ui/ui';
import { shareOrDownload } from '../entreno/prCard';
import { useSessionResult } from '../entreno/result';
import {
  bodyArt,
  drawStory,
  H,
  LAYOUTS,
  placed,
  readPhoto,
  W,
  type Box,
  type Framed,
  type Layout,
} from './draw';
import {
  availableParts,
  partName,
  sessionLevels,
  STORY_PARTS,
  storyModel,
  topMuscles,
  type StoryInput,
  type StoryPart,
} from './story';

const LAYOUT_NAMES: Record<Layout, string> = {
  cuerpo: 'Músculos',
  foto: 'Foto',
  marco: 'Marco',
  sticker: 'Sticker',
};
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** #/historia/:id: el resultado de un entreno como imagen para Instagram o WhatsApp. */
export default function Historia() {
  const sid = Number(useParams().id);
  const session = useLiveQuery(
    async () => (Number.isInteger(sid) ? db.sessions.get(sid) : undefined),
    [sid],
    null as Session | undefined | null,
  );
  if (session === null) return null;
  if (!session || session.status !== 'done' || !isReal(session))
    return (
      <main className="pt-chrome-4 px-6">
        <h1 className="h1">Aquí no hay un entreno terminado</h1>
        <Link to="/" className="btn-ghost mt-4">
          Volver a Hoy
        </Link>
      </main>
    );
  return (
    <ProgramScope cycleId={session.cycleId}>
      <Editor session={session} />
    </ProgramScope>
  );
}

function Editor({ session }: { session: Session }) {
  const program = useProgram();
  const nav = useNavigate();
  const r = useSessionResult(session);
  const [layout, setLayout] = useState<Layout>('cuerpo');
  const [photo, setPhoto] = useState<Framed>();
  const [body, setBody] = useState<HTMLCanvasElement[]>();
  const [show, setShow] = useState<StoryPart[]>([...STORY_PARTS]);
  const [phrase, setPhrase] = useState('');
  const [busy, setBusy] = useState(false);
  /** Sin fondo: necesita PNG, y la foto no participa. */
  const sticker = layout === 'sticker';
  const type = sticker ? 'image/png' : 'image/jpeg';
  const moving = !!photo && !sticker;
  const canvas = useRef<HTMLCanvasElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const box = useRef<Box>({ x: 0, y: 0, w: W, h: H });
  /** Plantilla que se eligió antes de tener foto. */
  const wanted = useRef<Layout>('foto');
  const blob = useRef<Promise<Blob>>();

  const input: StoryInput = {
    name: dayName(program, session.week, session.day),
    date: formatDate(session.date),
    minutes: session.durationMin,
    sets: r.sets.length,
    tonnage: r.tonnage,
    reps: r.totalReps,
    bodyweight: r.bodyweight,
    prs: r.prs,
    better: r.better,
    compared: r.compared.length,
    deload: r.deload,
  };
  const key = JSON.stringify(input);
  const model = useMemo(() => storyModel(JSON.parse(key) as StoryInput, show, phrase), [key, show, phrase]);
  const levelsKey = JSON.stringify(sessionLevels(r.sets, program.exercises));
  const levels = useMemo(() => JSON.parse(levelsKey) as Record<string, number>, [levelsKey]);

  useEffect(() => {
    if (!r.ready) return;
    let on = true;
    void bodyArt(levels).then((b) => on && setBody(b));
    return () => {
      on = false;
    };
  }, [levels, r.ready]);

  useEffect(() => {
    const c = canvas.current;
    if (!c || !r.ready || !body) return;
    let on = true;
    blob.current = undefined;
    const draw = () => {
      if (!on) return;
      delete c.dataset.ready;
      box.current = drawStory(c.getContext('2d')!, model, {
        layout,
        photo,
        body,
        muscles: topMuscles(levels),
      });
      c.dataset.ready = '1';
    };
    // La letra puede no haber llegado la primera vez.
    void document.fonts.load('500 40px "Inter Variable"').then(draw, draw);
    // Lista de antes: el iPhone solo abre el menú de compartir justo después del toque.
    const t = setTimeout(() => (blob.current = toBlob(c, type)), 300);
    return () => {
      on = false;
      clearTimeout(t);
    };
  }, [model, layout, type, photo, body, levels, r.ready]);

  const pick = (l: Layout) => {
    if (l === 'cuerpo' || l === 'sticker' || photo) return setLayout(l);
    wanted.current = l;
    file.current?.click();
  };
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const img = await readPhoto(f);
      setPhoto({ img, fx: 0.5, fy: 0.5, zoom: 1 });
      if (layout === 'cuerpo' || layout === 'sticker') setLayout(wanted.current);
    } catch {
      toast('No pude abrir esa foto. Prueba con otra.');
    }
  };
  const share = async () => {
    setBusy(true);
    try {
      const b = await (blob.current ?? toBlob(canvas.current!, type));
      const how = await shareOrDownload(b, `loop-${session.date}.${sticker ? 'png' : 'jpg'}`);
      if (how === 'saved') toast('Imagen descargada');
    } catch {
      toast('No se pudo crear la imagen.');
    } finally {
      setBusy(false);
    }
  };

  /** Copiado, se pega sobre la foto o el video que ya está en la historia. */
  const copy = async () => {
    try {
      const b = blob.current ?? toBlob(canvas.current!, type);
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': b })]);
      toast('Sticker copiado. Pégalo en tu historia.');
    } catch {
      toast('No se pudo copiar. Usa Compartir y guarda la imagen.');
    }
  };

  /* Mover la foto con un dedo y acercarla con dos. */
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const spread = () => {
    const [a, b] = [...fingers.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const shift = (dx: number, dy: number, by = 1) =>
    setPhoto((p) => {
      if (!p) return p;
      const zoom = clamp(p.zoom * by, 1, 4);
      const d = placed({ ...p, zoom }, p.img.width, p.img.height, box.current);
      const sx = d.w - box.current.w;
      const sy = d.h - box.current.h;
      return {
        ...p,
        zoom,
        fx: sx > 1 ? clamp(p.fx - dx / sx, 0, 1) : p.fx,
        fy: sy > 1 ? clamp(p.fy - dy / sy, 0, 1) : p.fy,
      };
    });
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const was = fingers.current.get(e.pointerId);
    if (!was || !photo) return;
    const before = spread();
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const k = W / e.currentTarget.clientWidth / fingers.current.size;
    shift((e.clientX - was.x) * k, (e.clientY - was.y) * k, before ? spread() / before : 1);
  };
  const lift = (e: PointerEvent) => void fingers.current.delete(e.pointerId);

  const parts = availableParts(input);
  return (
    <Page title="Compartir en historias" back={() => nav(-1)}>
      <div className="space-y-5">
        <canvas
          ref={canvas}
          width={W}
          height={H}
          role="img"
          aria-label={`Vista previa: ${[model.name, model.phrase, model.hero?.eyebrow, model.hero?.big, model.hero?.small, ...model.stats.map((s) => `${s.label} ${s.value}`)].filter(Boolean).join(', ')}`}
          className={`mx-auto block w-[min(68vw,270px)] rounded-[22px] border border-line object-contain ${sticker ? 'checker' : 'bg-ink'} ${moving ? 'cursor-grab touch-none active:cursor-grabbing' : ''}`}
          style={{ aspectRatio: '9 / 16' }}
          onPointerDown={(e) => {
            if (!moving) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          }}
          onPointerMove={onMove}
          onPointerUp={lift}
          onPointerCancel={lift}
        />
        <div className="segmented" role="radiogroup" aria-label="Plantilla">
          {LAYOUTS.map((l) => (
            <button key={l} role="radio" aria-checked={layout === l} onClick={() => pick(l)}>
              {LAYOUT_NAMES[l]}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          {sticker ? (
            <button
              className={canCopy ? 'btn-ghost' : 'btn-primary col-span-2'}
              disabled={busy || !body}
              onClick={share}
            >
              <Icon name="share" /> Compartir
            </button>
          ) : (
            <button className="btn-ghost" onClick={() => file.current?.click()}>
              <Icon name="photo" /> {photo ? 'Cambiar foto' : 'Agregar foto'}
            </button>
          )}
          {sticker ? (
            canCopy && (
              <button className="btn-primary" disabled={!body} onClick={copy}>
                <Icon name="copy" /> Copiar
              </button>
            )
          ) : (
            <button className="btn-primary" disabled={busy || !body} onClick={share}>
              <Icon name="share" /> Compartir
            </button>
          )}
        </div>
        {sticker && (
          <p className="text-sm text-muted">
            No tiene fondo: los cuadros marcan lo transparente. Abre tu historia con la foto o el video que
            quieras y pégalo encima.
          </p>
        )}
        <input
          ref={file}
          type="file"
          accept="image/*"
          className="hidden"
          aria-label="Foto para la historia"
          onChange={(e) => {
            void onFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        {photo && moving && (
          <div>
            <label htmlFor="hi-zoom" className="label">
              Acercar la foto
            </label>
            <input
              id="hi-zoom"
              type="range"
              min={1}
              max={4}
              step={0.05}
              value={photo.zoom}
              className="w-full accent-[rgb(var(--c-accent))]"
              onChange={(e) => setPhoto({ ...photo, zoom: Number(e.target.value) })}
            />
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-muted">Muévela con el dedo sobre la imagen.</p>
              <button
                className="text-link shrink-0"
                onClick={() => {
                  setPhoto(undefined);
                  setLayout('cuerpo');
                }}
              >
                Quitar foto
              </button>
            </div>
          </div>
        )}
        <div>
          <p className="label">Qué mostrar</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Qué mostrar">
            {parts
              .filter((p) => (sticker ? p !== 'fecha' : p !== 'cuerpo'))
              .map((p) => (
                <button
                  key={p}
                  className="chip"
                  aria-pressed={show.includes(p)}
                  onClick={() => setShow((xs) => (xs.includes(p) ? xs.filter((x) => x !== p) : [...xs, p]))}
                >
                  {partName(p, input)}
                </button>
              ))}
          </div>
        </div>
        <div>
          <label htmlFor="hi-phrase" className="label">
            Una frase (opcional)
          </label>
          <input
            id="hi-phrase"
            className="field"
            maxLength={70}
            value={phrase}
            onChange={(e) => setPhrase(e.target.value)}
          />
        </div>
        <p className="text-sm text-muted">
          {sticker
            ? 'Si Instagram no te deja pegarlo, compártelo y guarda la imagen.'
            : 'Al compartir, elige Instagram o WhatsApp, o guarda la imagen. La foto no se guarda en Loop.'}
        </p>
      </div>
    </Page>
  );
}

const canCopy = typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write;

const toBlob = (c: HTMLCanvasElement, type: string) =>
  new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('sin imagen'))), type, 0.93));
