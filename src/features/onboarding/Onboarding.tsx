import { useRef, useState } from 'react';
import { useOwnProgram, useProgram, useToday } from '../../app/context';
import { CrearRutina } from '../crear/Crear';
import { saveFirstRoutine } from '../../builder/save';
import { db, defaultSettings } from '../../data/db';
import { importAll, parseExport } from '../../data/dataio';
import { BASE_LIFTS, personalize, readOwnFile, saveUserFile, type Mark } from '../../data/userProgram';
import {
  dayKey,
  formatDateLong,
  inRange,
  isoWeekday,
  isValidKey,
  mondayOf,
  parseNum,
  validStart,
} from '../../domain/dates';
import { Icon, NumberInput, toast } from '../../ui/ui';
import { LanguagePicker } from '../../ui/Language';

/** First screen: create a routine from scratch, or use the example program, or restore a backup. */
export function Onboarding() {
  const { own } = useOwnProgram();
  const today = useToday();
  const [mode, setMode] = useState<'inicio' | 'crear' | 'ejemplo'>('inicio');
  const fileRef = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState('');
  if (own || mode === 'ejemplo') return <ExampleSetup onBack={own ? undefined : () => setMode('inicio')} />;
  if (mode === 'crear')
    return (
      <CrearRutina
        today={today}
        onCancel={() => setMode('inicio')}
        onSave={async (r, a, about) => {
          await saveFirstRoutine(r, a, about);
          toast('Tu rutina está lista');
        }}
      />
    );
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const r = await readOwnFile(await f.text());
      if (r.kind === 'export') {
        await importAll(parseExport(r.json), 'replace');
        toast('Respaldo restaurado');
      } else toast(r.kind === 'program' ? 'Programa importado' : 'Historial importado');
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };
  return (
    <main className="pt-chrome mx-auto flex min-h-[100dvh] max-w-xl flex-col px-5 pb-10">
      <div className="flex flex-1 flex-col items-center justify-center pb-6 pt-10 text-center">
        <img
          src={`${import.meta.env.BASE_URL}icons/icon.svg`}
          alt=""
          className="mb-5 h-20 w-20 rounded-[22px]"
        />
        <h1 className="h1">Bienvenido a Loop</h1>
        <p className="mt-2 max-w-sm text-muted">
          Responde unas preguntas y Loop arma tu rutina con base en estudios, para tus días, tu tiempo y tu
          equipo.
        </p>
        <div className="mt-6 w-full max-w-[260px]">
          <LanguagePicker />
        </div>
      </div>
      <div className="space-y-2">
        <button className="btn-primary w-full text-lg" onClick={() => setMode('crear')}>
          Crear mi rutina
        </button>
        <button className="btn-ghost w-full" onClick={() => setMode('ejemplo')}>
          Usar el programa de ejemplo de 16 semanas
        </button>
        <button className="btn-ghost w-full text-sm" onClick={() => fileRef.current?.click()}>
          Ya uso Loop: restaurar un respaldo o importar mi programa
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          aria-label="Archivo de Loop"
          onChange={(e) => onFile(e.target.files?.[0])}
        />
        {err && (
          <p role="alert" className="text-bad">
            {err}
          </p>
        )}
      </div>
      <p className="mt-5 px-2 text-center text-xs text-muted">
        Loop no tiene analítica ni rastreadores. Tus datos viven en este dispositivo.
      </p>
    </main>
  );
}

/** The example program, adjusted to the person's marks (the welcome screen before 0.23.0). */
function ExampleSetup({ onBack }: { onBack?: () => void }) {
  const program = useProgram();
  const { own } = useOwnProgram();
  const [name, setName] = useState('');
  const [start, setStart] = useState(program.meta.defaultStartDate);
  // Con un programa propio importado se proponen sus datos; con la plantilla, la persona escribe los suyos.
  const [height, setHeight] = useState(own ? String(program.athlete.heightCm) : '');
  const [weight, setWeight] = useState(own ? String(program.athlete.startWeightKg) : '');
  const [target, setTarget] = useState(own ? String(program.athlete.targetWeightKg) : '');
  const [sport, setSport] = useState('');
  const [marks, setMarks] = useState<Record<string, { kg: string; reps: string }>>({});
  const [err, setErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const save = async () => {
    if (!validStart(start)) return setErr('La fecha de inicio no es válida. Revisa el año.');
    const h = parseNum(height);
    const w = parseNum(weight);
    const t = parseNum(target);
    if (!(h > 120 && h < 230)) return setErr('Revisa la estatura.');
    if (!own && !(w > 30 && w < 250)) return setErr('Escribe tu peso de hoy.');
    if (target.trim() && !inRange(t, 30, 250)) return setErr('Revisa el peso meta.');
    const goal = t > 0 ? t : own ? program.athlete.targetWeightKg : w;
    const startDate = isoWeekday(start) === 1 ? start : mondayOf(start);
    const s = defaultSettings(startDate, h, goal);
    s.name = name.trim() || undefined;
    s.sportName = sport.trim();
    s.onboarded = true;
    if (!own) {
      const m: Record<string, Mark> = {};
      for (const { id } of BASE_LIFTS) {
        const kg = parseNum(marks[id]?.kg ?? '');
        const reps = parseNum(marks[id]?.reps ?? '');
        if (kg > 500 || reps > 30) return setErr('Revisa tus cargas: hasta 500 kg y 30 repeticiones.');
        if (kg > 0 && reps >= 1) m[id] = { kg, reps: Math.round(reps) };
      }
      const mine = personalize(program, {
        weightKg: w,
        targetWeightKg: goal,
        heightCm: h,
        sport: s.sportName,
        marks: m,
      });
      await saveUserFile('program', mine, 'plantilla');
    }
    await db.settings.put(s);
    if (w > 30) {
      const today = dayKey();
      const cur = await db.dailyLogs.get(today);
      if (!cur?.weightKg) await db.dailyLogs.put({ ...(cur ?? { date: today }), weightKg: w });
    }
    try {
      await navigator.storage?.persist?.();
    } catch {
      /* sin soporte */
    }
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const r = await readOwnFile(await f.text());
      if (r.kind === 'export') {
        await importAll(parseExport(r.json), 'replace');
        toast('Respaldo restaurado');
      } else toast(r.kind === 'program' ? 'Programa importado' : 'Historial importado');
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const setMark = (id: string, k: 'kg' | 'reps', v: string) =>
    setMarks((cur) => ({ ...cur, [id]: { ...(cur[id] ?? { kg: '', reps: '' }), [k]: v } }));

  return (
    <main className="pt-chrome mx-auto min-h-[100dvh] max-w-xl px-5 pb-10">
      {onBack && (
        <div className="pt-4">
          <button className="btn-icon" aria-label="Atrás" onClick={onBack}>
            <Icon name="back" />
          </button>
        </div>
      )}
      <div className="flex flex-col items-center pb-6 pt-10 text-center">
        <img
          src={`${import.meta.env.BASE_URL}icons/icon.svg`}
          alt=""
          className="mb-5 h-20 w-20 rounded-[22px]"
        />
        <p className="eyebrow text-accent-text">{own ? 'Tu programa' : 'Programa de 16 semanas'}</p>
        <h1 className="h1 mt-1">Bienvenido a Loop</h1>
        <p className="mt-2 max-w-sm text-muted">
          {program.meta.title}. Configura lo básico; todo se guarda solo en este dispositivo.
        </p>
      </div>
      <div className="card space-y-5 p-5">
        <div>
          <label htmlFor="ob-name" className="label">
            Tu nombre (opcional)
          </label>
          <input
            id="ob-name"
            className="field"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="given-name"
          />
        </div>
        <div>
          <label htmlFor="ob-start" className="label">
            Fecha de inicio (lunes)
          </label>
          <input
            id="ob-start"
            type="date"
            className="field"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
          {isValidKey(start) && isoWeekday(start) !== 1 && (
            <p className="mt-1 text-sm text-warn">
              No es lunes: el ciclo arrancará el lunes {formatDateLong(mondayOf(start))}.
            </p>
          )}
          {program.meta.startDateNote && (
            <p className="mt-1 text-xs text-muted">{program.meta.startDateNote}</p>
          )}
        </div>
        <div className="grid grid-cols-3 gap-3">
          <NumberInput label="Estatura" suffix="cm" value={height} onChange={setHeight} />
          <NumberInput label="Peso hoy" suffix="kg" value={weight} onChange={setWeight} />
          <NumberInput label="Meta" suffix="kg" value={target} onChange={setTarget} />
        </div>
        <div>
          <label htmlFor="ob-sport" className="label">
            Otro deporte que practicas (opcional)
          </label>
          <input
            id="ob-sport"
            className="field"
            value={sport}
            placeholder="Ej.: squash, fútbol, kickboxing"
            onChange={(e) => setSport(e.target.value)}
          />
          <p className="mt-1 text-xs text-muted">
            Si lo dejas vacío, Loop no te muestra días ni registro de otro deporte.
          </p>
        </div>
        {!own && (
          <fieldset>
            <legend className="label">Tus cargas (opcional)</legend>
            <p className="mb-3 text-xs text-muted">
              Tu mejor serie reciente, por ejemplo 60 kg × 5. Con esto Loop ajusta todas las cargas del
              programa. Si no sabes, déjalo vacío: eliges la carga por esfuerzo (RIR) y Loop te propone la de
              la vez anterior.
            </p>
            <div className="space-y-3">
              {BASE_LIFTS.map((l) => (
                <div key={l.id} className="grid grid-cols-[1fr_5.5rem_4.5rem] items-center gap-2">
                  <span className="text-sm">{l.label}</span>
                  <NumberInput
                    label={`${l.label}, kg`}
                    hideLabel
                    placeholder="kg"
                    suffix="kg"
                    value={marks[l.id]?.kg ?? ''}
                    onChange={(v) => setMark(l.id, 'kg', v)}
                  />
                  <NumberInput
                    label={`${l.label}, repeticiones`}
                    hideLabel
                    placeholder="reps"
                    value={marks[l.id]?.reps ?? ''}
                    onChange={(v) => setMark(l.id, 'reps', v)}
                  />
                </div>
              ))}
            </div>
          </fieldset>
        )}
        {err && (
          <p role="alert" className="text-bad">
            {err}
          </p>
        )}
        <button className="btn-primary w-full text-lg" onClick={save}>
          Empezar
        </button>
      </div>
      <div className="mt-4 text-center">
        <button className="btn-ghost text-sm" onClick={() => fileRef.current?.click()}>
          Ya uso Loop: restaurar un respaldo o importar mi programa
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          aria-label="Archivo de Loop"
          onChange={(e) => onFile(e.target.files?.[0])}
        />
      </div>
      <p className="mt-5 px-2 text-center text-xs text-muted">
        Loop no tiene servidor, analítica ni rastreadores. Tus datos viven en este dispositivo; el respaldo en
        la nube es opcional y va cifrado.
      </p>
    </main>
  );
}
