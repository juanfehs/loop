import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useBottleMl, useCreatineG, useToday } from '../../app/context';
import { useDay, useEnergy, useTargets } from '../../app/hooks';
import { db, type Food } from '../../data/db';
import { addWater, logFood, patchDaily, setFoodKcal, undoWater, uniqueFoods } from '../../data/repo';
import { parseNum, timeOf } from '../../domain/dates';
import { sleepHours } from '../../domain/body';
import { sRPE } from '../../domain/training';
import { ChipScale, Icon, NumberInput, Sheet, range, toast } from '../../ui/ui';

const Scanner = lazy(() => import('./Scanner'));

export type QuickKind =
  'agua' | 'comida' | 'peso' | 'grasa' | 'cintura' | 'brazo' | 'sueño' | 'creatina' | 'kickboxing';

const MENU: { k: QuickKind | 'checkin' | 'foto' | 'reloj'; icon: string; label: string }[] = [
  { k: 'agua', icon: 'drop', label: 'Agua' },
  { k: 'comida', icon: 'food', label: 'Comida' },
  { k: 'peso', icon: 'scale', label: 'Peso' },
  { k: 'sueño', icon: 'moon', label: 'Sueño' },
  { k: 'creatina', icon: 'pill', label: 'Creatina' },
  { k: 'kickboxing', icon: 'glove', label: 'Kickboxing' },
  { k: 'grasa', icon: 'heart', label: 'Grasa %' },
  { k: 'cintura', icon: 'ruler', label: 'Cintura' },
  { k: 'brazo', icon: 'ruler', label: 'Brazo' },
  { k: 'checkin', icon: 'bolt', label: 'Check-in' },
  { k: 'foto', icon: 'camera', label: 'Foto' },
  { k: 'reloj', icon: 'timer', label: 'Reloj' },
];

const TITLES: Record<QuickKind, string> = {
  agua: 'Agua',
  comida: 'Comida',
  peso: 'Peso en ayunas',
  grasa: 'Grasa corporal',
  cintura: 'Cintura',
  brazo: 'Brazo',
  sueño: 'Sueño de anoche',
  creatina: 'Creatina',
  kickboxing: 'Clase de kickboxing',
};

export function QuickSheet({
  open,
  initial,
  ml,
  onClose,
}: {
  open: boolean;
  initial?: QuickKind;
  ml?: number;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<QuickKind | undefined>(initial);
  const nav = useNavigate();
  const today = useToday();
  const handled = useRef<number | undefined>();
  useEffect(() => {
    if (open) setKind(initial);
  }, [open, initial]);
  useEffect(() => {
    if (open && initial === 'agua' && ml && handled.current !== ml) {
      handled.current = ml;
      void addWater(today, ml).then(() =>
        toast(`+${ml} ml de agua`, { label: 'Deshacer', run: () => void undoWater(today) }),
      );
    }
    if (!open) handled.current = undefined;
  }, [open, initial, ml, today]);

  return (
    <Sheet open={open} onClose={onClose} title={kind ? TITLES[kind] : 'Registrar'}>
      {!kind && (
        <div className="grid grid-cols-3 gap-3">
          {MENU.map((m) => (
            <button
              key={m.k}
              className="flex min-h-[84px] flex-col items-center justify-center gap-1 rounded-2xl bg-surface text-sm font-semibold"
              onClick={() => {
                if (m.k === 'checkin') {
                  onClose();
                  nav('/checkin');
                } else if (m.k === 'foto' || m.k === 'reloj') {
                  onClose();
                  nav(m.k === 'foto' ? '/fotos' : '/reloj');
                } else setKind(m.k);
              }}
            >
              <Icon name={m.icon} size={26} className="text-accent-text" />
              {m.label}
            </button>
          ))}
        </div>
      )}
      {kind && (
        <div className="space-y-3">
          {!initial && (
            <button className="text-sm text-accent-text" onClick={() => setKind(undefined)}>
              ← Otros registros
            </button>
          )}
          {kind === 'agua' && <Water />}
          {kind === 'comida' && <FoodPanel />}
          {kind === 'peso' && (
            <SimpleNumber field="weightKg" label="Peso" suffix="kg" min={30} max={250} onDone={onClose} />
          )}
          {kind === 'cintura' && (
            <SimpleNumber
              field="waistCm"
              label="Cintura al nivel del ombligo"
              suffix="cm"
              min={40}
              max={200}
              onDone={onClose}
            />
          )}
          {kind === 'brazo' && <ArmField onDone={onClose} />}
          {kind === 'grasa' && <Fat onDone={onClose} />}
          {kind === 'sueño' && <Sleep onDone={onClose} />}
          {kind === 'creatina' && <Creatine onDone={onClose} />}
          {kind === 'kickboxing' && <Kickboxing onDone={onClose} />}
        </div>
      )}
    </Sheet>
  );
}

function Water() {
  const today = useToday();
  const { water } = useDay(today);
  const { waterL } = useTargets(today);
  const bottle = useBottleMl();
  const [custom, setCustom] = useState('');
  const add = async (ml: number) => {
    await addWater(today, ml);
    toast(`+${ml} ml`, { label: 'Deshacer', run: () => void undoWater(today) });
  };
  return (
    <>
      <p className="num text-center text-3xl font-bold">
        {(water / 1000).toFixed(2)} <span className="text-base text-muted">/ {waterL} L</span>
      </p>
      <button className="btn-primary num w-full text-lg" onClick={() => add(bottle)}>
        <Icon name="drop" /> +{bottle} ml · termo
      </button>
      <div className="grid grid-cols-3 gap-2">
        {[250, 500, 750].map((ml) => (
          <button key={ml} className="btn-ghost num text-lg" onClick={() => add(ml)}>
            +{ml}
          </button>
        ))}
      </div>
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <NumberInput label="Otra cantidad" suffix="ml" value={custom} onChange={setCustom} />
        </div>
        <button
          className="btn-ghost"
          disabled={!(parseNum(custom) > 0)}
          onClick={() => {
            void add(Math.round(parseNum(custom)));
            setCustom('');
          }}
        >
          Agregar
        </button>
      </div>
      <button className="btn-ghost w-full" onClick={() => undoWater(today)}>
        <Icon name="undo" /> Deshacer el último
      </button>
    </>
  );
}

/** Brazo: siempre igual para que se pueda comparar. */
export function ArmField({ onDone }: { onDone: () => void }) {
  return (
    <>
      <p className="text-sm text-muted">
        Brazo derecho contraído (bíceps flexionado), en la parte más ancha, con la cinta sin apretar. Mídelo
        siempre igual: en la mañana y antes de entrenar, cada 2 semanas.
      </p>
      <SimpleNumber field="armCm" label="Brazo contraído" suffix="cm" min={20} max={70} onDone={onDone} />
    </>
  );
}

function SimpleNumber({
  field,
  label,
  suffix,
  min,
  max,
  onDone,
}: {
  field: 'weightKg' | 'waistCm' | 'armCm';
  label: string;
  suffix: string;
  min: number;
  max: number;
  onDone: () => void;
}) {
  const today = useToday();
  const { daily } = useDay(today);
  const [v, setV] = useState('');
  const save = async () => {
    const n = parseNum(v);
    if (!(n >= min && n <= max)) return toast('Valor no válido');
    await patchDaily(today, { [field]: n });
    toast(`${label}: ${n} ${suffix}`);
    onDone();
  };
  return (
    <>
      <NumberInput
        label={`${label}${daily?.[field] ? ` (hoy: ${daily[field]} ${suffix})` : ''}`}
        suffix={suffix}
        value={v}
        onChange={setV}
      />
      <button className="btn-primary w-full" onClick={save} disabled={!v}>
        Guardar
      </button>
    </>
  );
}

function Fat({ onDone }: { onDone: () => void }) {
  const today = useToday();
  const [v, setV] = useState('');
  const [method, setMethod] = useState<'espejo' | 'báscula' | 'pliegues'>('espejo');
  return (
    <>
      <NumberInput label="Grasa corporal estimada" suffix="%" value={v} onChange={setV} />
      <div role="group" aria-label="Método" className="flex gap-2">
        {(['espejo', 'báscula', 'pliegues'] as const).map((m) => (
          <button key={m} className="chip flex-1" aria-pressed={method === m} onClick={() => setMethod(m)}>
            {m}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted">Es una estimación: compara siempre con el mismo método.</p>
      <button
        className="btn-primary w-full"
        disabled={!v}
        onClick={async () => {
          const n = parseNum(v);
          if (!(n > 2 && n < 50)) return toast('Valor no válido');
          await patchDaily(today, { fatPct: n, fatMethod: method });
          toast(`Grasa ${n} %`);
          onDone();
        }}
      >
        Guardar
      </button>
    </>
  );
}

function Sleep({ onDone }: { onDone: () => void }) {
  const today = useToday();
  const { daily } = useDay(today);
  const [bed, setBed] = useState(daily?.bedTime ?? '23:00');
  const [wake, setWake] = useState(daily?.wakeTime ?? '06:30');
  const [hours, setHours] = useState('');
  const [q, setQ] = useState<number | null>(daily?.sleepQuality ?? null);
  const computed = hours ? parseNum(hours) : sleepHours(bed, wake);
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="bed" className="label">
            Me acosté
          </label>
          <input
            id="bed"
            type="time"
            className="field num"
            value={bed}
            onChange={(e) => setBed(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="wake" className="label">
            Me levanté
          </label>
          <input
            id="wake"
            type="time"
            className="field num"
            value={wake}
            onChange={(e) => setWake(e.target.value)}
          />
        </div>
      </div>
      <NumberInput label="O escribe las horas directo" suffix="h" value={hours} onChange={setHours} />
      <p className="num text-center text-2xl font-bold">
        {Number.isFinite(computed) ? computed.toFixed(1) : '–'} h
      </p>
      <p className="label">Calidad (1 = pésima, 5 = excelente)</p>
      <ChipScale label="Calidad del sueño" value={q} onChange={setQ} options={range(1, 5)} />
      <button
        className="btn-primary w-full"
        disabled={!Number.isFinite(computed) || computed <= 0 || computed > 16}
        onClick={async () => {
          await patchDaily(today, {
            sleepH: Math.round(computed * 100) / 100,
            sleepQuality: q ?? undefined,
            bedTime: hours ? undefined : bed,
            wakeTime: hours ? undefined : wake,
          });
          toast(`Sueño: ${computed.toFixed(1)} h`);
          onDone();
        }}
      >
        Guardar
      </button>
    </>
  );
}

function Creatine({ onDone }: { onDone: () => void }) {
  const today = useToday();
  const creatineG = useCreatineG();
  const { daily } = useDay(today);
  return (
    <button
      className="btn-primary w-full text-lg"
      onClick={async () => {
        await patchDaily(today, { creatine: !daily?.creatine });
        toast(daily?.creatine ? 'Creatina desmarcada' : 'Creatina registrada');
        onDone();
      }}
    >
      {daily?.creatine ? 'Desmarcar creatina de hoy' : `Tomé la creatina (${creatineG} g)`}
    </button>
  );
}

function Kickboxing({ onDone }: { onDone: () => void }) {
  const today = useToday();
  const [min, setMin] = useState('60');
  const [rpe, setRpe] = useState<number | null>(null);
  const [sparring, setSparring] = useState(false);
  const [hard, setHard] = useState(false);
  const [rounds, setRounds] = useState('');
  const [notes, setNotes] = useState('');
  return (
    <>
      <NumberInput label="Duración" suffix="min" value={min} onChange={setMin} />
      <p className="label">RPE de la clase</p>
      <ChipScale label="RPE" value={rpe} onChange={setRpe} options={range(1, 10)} />
      <div className="flex gap-2">
        <button className="chip flex-1" aria-pressed={sparring} onClick={() => setSparring((x) => !x)}>
          Hubo sparring
        </button>
        <button className="chip flex-1" aria-pressed={hard} onClick={() => setHard((x) => !x)}>
          Sparring fuerte
        </button>
      </div>
      <NumberInput label="Rondas (opcional)" value={rounds} onChange={setRounds} />
      <label htmlFor="kbn" className="label">
        Notas
      </label>
      <textarea
        id="kbn"
        className="field"
        rows={2}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
      />
      <p className="text-xs text-muted">Recuerda: +0.75 L de agua hoy.</p>
      <button
        className="btn-primary w-full"
        disabled={rpe === null || !(parseNum(min) > 0)}
        onClick={async () => {
          const m = parseNum(min);
          await db.kickboxing.add({
            date: today,
            minutes: m,
            rpe: rpe!,
            sparring: sparring || hard,
            hardSparring: hard,
            rounds: rounds ? parseNum(rounds) : undefined,
            notes: notes.trim() || undefined,
            srpe: sRPE(m, rpe!),
          });
          toast('Clase registrada');
          onDone();
        }}
      >
        Guardar clase
      </button>
    </>
  );
}

/* ---------- Comida ---------- */

function FoodPanel() {
  const today = useToday();
  const { entries, protein, daily } = useDay(today);
  const { protein: target } = useTargets(today);
  const energy = useEnergy(today);
  const kcal = entries.reduce((a, e) => a + (e.kcal ?? 0), 0);
  const noKcal = entries.filter((e) => e.kcal === undefined).length;
  const [tab, setTab] = useState<'rapido' | 'buscar' | 'crear' | 'escanear'>('rapido');
  const foods = useLiveQuery(async () => uniqueFoods(await db.foods.toArray()), []) ?? [];
  const recentIds =
    useLiveQuery(async () => {
      const e = await db.foodEntries.orderBy('ts').reverse().limit(60).toArray();
      return [...new Set(e.map((x) => x.foodId).filter((x): x is number => !!x))].slice(0, 8);
    }, []) ?? [];
  const templates = foods.filter((f) => f.source === 'plantilla');
  const favs = foods.filter((f) => f.favorite && f.source !== 'plantilla');
  const recents = recentIds
    .map((id) => foods.find((f) => f.id === id))
    .filter((f): f is Food => !!f && f.source !== 'plantilla');

  const add = async (f: Food) => {
    await logFood(today, f.id!);
    toast(`${f.name}: +${f.proteinG} g${f.kcal !== undefined ? ` · ${Math.round(f.kcal)} kcal` : ''}`, {
      label: 'Deshacer',
      run: async () => {
        const last = await db.foodEntries.where('date').equals(today).last();
        if (last?.id) await db.foodEntries.delete(last.id);
      },
    });
  };

  return (
    <>
      <p className="num text-center text-2xl font-bold">
        {Math.round(protein)}{' '}
        <span className="text-base text-muted">
          / {target[0]}-{target[1]} g de proteína
        </span>
      </p>
      <p className="num -mt-2 text-center text-sm text-muted">
        {Math.round(kcal)} kcal
        {energy && (
          <>
            {' '}
            de {energy.target[0]}-{energy.target[1]} (meta{' '}
            {energy.confidence === 'baja' ? 'aproximada' : 'aprendida'})
          </>
        )}
        {noKcal > 0 && ` · ${noKcal} sin kcal`}
      </p>
      <div role="tablist" className="segmented">
        {(
          [
            ['rapido', 'Rápido'],
            ['buscar', 'Biblioteca'],
            ['crear', 'Crear'],
            ['escanear', 'Escanear'],
          ] as const
        ).map(([k, l]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            className="min-h-[44px]"
            onClick={() => setTab(k)}
          >
            {l}
          </button>
        ))}
      </div>
      {tab === 'rapido' && (
        <div className="space-y-3">
          <FoodList title="Mis comidas" foods={templates} onAdd={add} />
          {favs.length > 0 && <FoodList title="Favoritos" foods={favs} onAdd={add} />}
          {recents.length > 0 && <FoodList title="Recientes" foods={recents} onAdd={add} />}
        </div>
      )}
      {tab === 'buscar' && <Library foods={foods} onAdd={add} />}
      {tab === 'crear' && <CreateFood onCreated={() => setTab('rapido')} />}
      {tab === 'escanear' && (
        <Suspense fallback={<p className="text-muted">Abriendo cámara…</p>}>
          <Scanner onDone={() => setTab('rapido')} />
        </Suspense>
      )}
      {entries.length > 0 && (
        <section>
          <h3 className="mb-1 text-sm font-bold uppercase text-muted">Hoy</h3>
          <ul className="divide-y divide-line">
            {entries.map((e) => (
              <li key={e.id} className="flex items-center gap-2 py-2 text-sm">
                <span className="num w-12 text-muted">{timeOf(e.ts)}</span>
                <span className="flex-1">
                  {e.text}
                  {e.qty !== 1 && ` ×${e.qty}`}
                </span>
                <span className="num text-right font-semibold">
                  {e.proteinG} g
                  <span className="block text-xs font-normal text-muted">
                    {e.kcal !== undefined ? `${e.kcal} kcal` : 'sin kcal'}
                  </span>
                </span>
                <button
                  className="btn-ghost btn-sm"
                  aria-label={`Borrar ${e.text}`}
                  onClick={() => db.foodEntries.delete(e.id!)}
                >
                  <Icon name="trash" size={16} />
                </button>
              </li>
            ))}
          </ul>
          <button
            className="mt-2 flex min-h-[48px] w-full items-center gap-3 rounded-2xl bg-surface px-3 text-left text-sm"
            aria-pressed={daily?.foodComplete === true}
            onClick={() =>
              patchDaily(today, { foodComplete: daily?.foodComplete === true ? undefined : true })
            }
          >
            <span
              aria-hidden
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${daily?.foodComplete ? 'border-ok bg-ok text-ink' : 'border-line'}`}
            >
              {daily?.foodComplete && <Icon name="check" size={14} />}
            </span>
            <span className="flex-1">
              <b>Ya registré todo lo de hoy</b>
              <span className="block text-xs text-muted">
                Los días completos (y con kcal) son los que le enseñan al modelo cuánto gastas.
              </span>
            </span>
          </button>
          {noKcal > 0 && (
            <p className="mt-2 text-xs text-warn">
              {noKcal === 1 ? 'Una comida no tiene kcal' : `${noKcal} comidas no tienen kcal`}: ponlas en
              Biblioteca (lápiz) y se completan también las que ya registraste.
            </p>
          )}
        </section>
      )}
    </>
  );
}

function FoodList({ title, foods, onAdd }: { title: string; foods: Food[]; onAdd: (f: Food) => void }) {
  return (
    <section>
      <h3 className="mb-1 text-sm font-bold uppercase text-muted">{title}</h3>
      <ul className="space-y-2">
        {foods.map((f) => (
          <li key={f.id}>
            <button
              className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl bg-surface px-3 text-left"
              onClick={() => onAdd(f)}
            >
              <span className="flex-1">
                <span className="block font-semibold">{f.name}</span>
                <span className="block text-xs text-muted">
                  {f.portion}
                  {f.kcal !== undefined ? ` · ${Math.round(f.kcal)} kcal` : ' · sin kcal'}
                </span>
              </span>
              <span className="num font-bold text-accent-text">+{f.proteinG} g</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Library({ foods, onAdd }: { foods: Food[]; onAdd: (f: Food) => void }) {
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<Food | null>(null);
  const [k, setK] = useState('');
  const list = foods
    .filter((f) => f.name.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name));
  return (
    <>
      <label htmlFor="fq" className="sr-only">
        Buscar alimento
      </label>
      <input
        id="fq"
        className="field"
        placeholder="Buscar en mi biblioteca"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <ul className="space-y-2">
        {list.map((f) => (
          <li key={f.id} className="flex items-center gap-2">
            <button
              className="flex min-h-[52px] flex-1 items-center gap-2 rounded-2xl bg-surface px-3 text-left"
              onClick={() => onAdd(f)}
            >
              <span className="flex-1">
                <span className="block font-semibold">{f.name}</span>
                <span className="block text-xs text-muted">
                  {f.portion}
                  {f.kcal !== undefined ? ` · ${Math.round(f.kcal)} kcal` : ' · sin kcal'}
                  {f.source === 'openfoodfacts' && ' · Open Food Facts'}
                  {f.pending && ' · pendiente de completar'}
                </span>
              </span>
              <span className="num font-bold">{f.proteinG} g</span>
            </button>
            <button
              className="btn-ghost btn-sm"
              aria-label={`kcal de ${f.name}`}
              onClick={() => {
                setEdit(f);
                setK(f.kcal !== undefined ? String(f.kcal) : '');
              }}
            >
              <Icon name="edit" size={18} />
            </button>
            <button
              className="btn-ghost btn-sm"
              aria-label={f.favorite ? `Quitar ${f.name} de favoritos` : `Marcar ${f.name} como favorito`}
              aria-pressed={!!f.favorite}
              onClick={() => db.foods.update(f.id!, { favorite: !f.favorite })}
            >
              <Icon name="star" size={18} className={f.favorite ? 'text-b4' : ''} />
            </button>
          </li>
        ))}
        {!list.length && (
          <li className="text-sm text-muted">Nada con ese nombre. Créalo en la pestaña Crear.</li>
        )}
      </ul>
      {edit && (
        <div
          className="space-y-2 rounded-2xl bg-surface p-3"
          role="group"
          aria-label={`kcal de ${edit.name}`}
        >
          <p className="text-sm">
            <b>{edit.name}</b> · {edit.portion}
          </p>
          <p className="text-xs text-muted">
            Usa la etiqueta del paquete o pesa la porción. La app no inventa valores.
          </p>
          <NumberInput label="kcal por porción" value={k} onChange={setK} />
          <div className="flex gap-2">
            <button className="btn-ghost flex-1" onClick={() => setEdit(null)}>
              Cancelar
            </button>
            <button
              className="btn-primary flex-1"
              disabled={!(parseNum(k) >= 0) || k === ''}
              onClick={async () => {
                const n = await setFoodKcal(edit.id!, parseNum(k));
                toast(n ? `Guardado · completé ${n} registros sin kcal` : 'Guardado');
                setEdit(null);
              }}
            >
              Guardar
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function CreateFood({ onCreated }: { onCreated: () => void }) {
  const [name, setName] = useState('');
  const [portion, setPortion] = useState('1 porción');
  const [p, setP] = useState('');
  const [k, setK] = useState('');
  const [fav, setFav] = useState(true);
  return (
    <div className="space-y-3">
      <div>
        <label htmlFor="fn" className="label">
          Nombre
        </label>
        <input id="fn" className="field" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div>
        <label htmlFor="fp" className="label">
          Porción
        </label>
        <input id="fp" className="field" value={portion} onChange={(e) => setPortion(e.target.value)} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <NumberInput label="Proteína" suffix="g" value={p} onChange={setP} />
        <NumberInput label="kcal (opcional)" value={k} onChange={setK} />
      </div>
      <label className="flex min-h-[44px] items-center gap-3">
        <input type="checkbox" className="h-6 w-6" checked={fav} onChange={(e) => setFav(e.target.checked)} />{' '}
        Favorito
      </label>
      <button
        className="btn-primary w-full"
        disabled={!name.trim() || !(parseNum(p) >= 0)}
        onClick={async () => {
          await db.foods.add({
            name: name.trim(),
            portion: portion.trim(),
            proteinG: parseNum(p),
            kcal: k ? parseNum(k) : undefined,
            source: 'propio',
            favorite: fav,
            createdAt: Date.now(),
          });
          toast('Alimento creado');
          onCreated();
        }}
      >
        Crear alimento
      </button>
    </div>
  );
}
