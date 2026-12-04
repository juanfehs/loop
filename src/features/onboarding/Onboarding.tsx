import { useState } from 'react';
import { useProgram } from '../../app/context';
import { db, defaultSettings } from '../../data/db';
import { dayKey, isoWeekday, isValidKey, mondayOf, parseNum, formatDateLong } from '../../domain/dates';
import { NumberInput } from '../../ui/ui';

export function Onboarding() {
  const program = useProgram();
  const [name, setName] = useState('');
  const [start, setStart] = useState(program.meta.defaultStartDate);
  const [height, setHeight] = useState(String(program.athlete.heightCm));
  const [weight, setWeight] = useState(String(program.athlete.startWeightKg));
  const [target, setTarget] = useState(String(program.athlete.targetWeightKg));
  const [err, setErr] = useState('');

  const save = async () => {
    if (!isValidKey(start)) return setErr('La fecha de inicio no es válida.');
    const h = parseNum(height);
    const w = parseNum(weight);
    const t = parseNum(target);
    if (!(h > 120 && h < 230)) return setErr('Revisa la estatura.');
    const startDate = isoWeekday(start) === 1 ? start : mondayOf(start);
    const s = defaultSettings(startDate, h, t > 0 ? t : program.athlete.targetWeightKg);
    s.name = name.trim() || undefined;
    s.onboarded = true;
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

  return (
    <main className="safe-top mx-auto max-w-xl space-y-5 p-5">
      <div>
        <p className="text-sm font-semibold uppercase tracking-widest text-accent-text">Macrociclo 2</p>
        <h1 className="text-3xl font-bold">Bienvenido a Loop</h1>
        <p className="mt-1 text-muted">
          {program.meta.title}. Configura lo básico; todo se guarda solo en este dispositivo.
        </p>
      </div>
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
      {err && (
        <p role="alert" className="text-bad">
          {err}
        </p>
      )}
      <button className="btn-primary w-full text-lg" onClick={save}>
        Empezar
      </button>
      <p className="text-xs text-muted">
        Loop no tiene servidor, analítica ni rastreadores. Tus datos viven en este dispositivo; el respaldo en
        la nube es opcional y va cifrado.
      </p>
    </main>
  );
}
