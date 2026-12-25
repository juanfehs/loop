import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useShowKcal } from '../../app/context';
import { db, type FoodEntry } from '../../data/db';
import { recentDescriptions, saveEstimatedFood } from '../../data/repo';
import { timeOf, type DayKey } from '../../domain/dates';
import {
  estimateText,
  proteinIdeas,
  qtyText,
  rebuildItems,
  searchFoods,
  summarize,
  type EstItem,
  type UserFood,
} from '../../domain/estimate';
import { SRC_LABEL } from '../../domain/foodref';
import { Icon, toast } from '../../ui/ui';

/** Tus alimentos propios (los de la Biblioteca que no son plantillas del programa). */
export function useUserFoods(): UserFood[] {
  const foods = useLiveQuery(() => db.foods.toArray(), []);
  return useMemo(
    () =>
      (foods ?? [])
        .filter((f) => f.source !== 'plantilla' && !f.pending && f.id !== undefined)
        .map((f) => ({ id: f.id!, name: f.name, portion: f.portion, proteinG: f.proteinG, kcal: f.kcal })),
    [foods],
  );
}

/**
 * Proteína del día, sin presión: cuánto llevas, si ya cubriste el mínimo y, si falta, ideas concretas.
 * Nunca un "te pasaste": comer más no es un error en un ciclo para crecer.
 */
export function ProteinStatus({
  protein,
  target,
  showIdeas,
  estimated,
}: {
  protein: number;
  /** null: sin tu peso no hay meta que mostrar. */
  target: [number, number] | null;
  showIdeas: boolean;
  estimated: boolean;
}) {
  const p = Math.round(protein);
  const covered = !!target && p >= target[0];
  const missing = target ? target[0] - p : 0;
  const ideas = target && showIdeas && !covered && p > 0 ? proteinIdeas(missing) : [];
  return (
    <div className="rounded-2xl bg-surface p-4" role="group" aria-label="Proteína del día">
      <p className="hud-label">Proteína</p>
      <p className="num mt-1 text-3xl font-bold">
        {estimated && p > 0 ? '≈ ' : ''}
        {p}{' '}
        <span className="text-base font-normal text-muted">
          {target ? `/ ${target[0]}-${target[1]} g` : 'g'}
        </span>
      </p>
      {target && (
        <span className="meter mt-2" aria-hidden>
          <span style={{ width: `${Math.min(100, (p / target[0]) * 100)}%` }} />
        </span>
      )}
      <p className="mt-2 text-sm text-muted">
        {covered ? (
          <span className="inline-flex items-center gap-1 text-fg">
            <Icon name="check" size={16} className="text-ok" /> Mínimo cubierto. Lo demás, come tranquilo.
          </span>
        ) : p === 0 ? (
          'Escribe lo que comes como lo dirías: la app estima la proteína.'
        ) : !target ? (
          'Para ver una meta, anota tu peso una vez. Es opcional.'
        ) : (
          <>Te faltan ≈ {missing} g para el mínimo.</>
        )}
      </p>
      {ideas.length > 0 && (
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Ideas: {ideas.map((i) => `${i.text} (≈ ${i.p} g)`).join(' · ')}.
        </p>
      )}
    </div>
  );
}

/** Escribe el plato como lo dirías y la app estima lo que aporta. Se corrige con − y +. */
export function DescribeFood({
  date,
  editing,
  initialText = '',
  onDone,
}: {
  date: DayKey;
  editing?: FoodEntry | null;
  /** Lo que ya escribiste en la barra de abajo. */
  initialText?: string;
  onDone?: () => void;
}) {
  const userFoods = useUserFoods();
  const showKcal = useShowKcal();
  const [text, setText] = useState(editing?.text ?? initialText);
  const [manual, setManual] = useState<EstItem[] | null>(null);
  const [q, setQ] = useState('');
  useEffect(() => {
    setText(editing?.text ?? initialText);
    setManual(editing?.items?.length ? rebuildItems(editing.items, userFoods) : null);
    // Solo al cambiar la comida que se corrige.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing?.id]);
  const auto = useMemo(() => estimateText(text, userFoods), [text, userFoods]);
  const est = manual ? summarize(manual, auto.unknown) : auto;
  const items = est.items;
  const setQty = (key: string, qty: number) =>
    setManual(
      items.map((x) => (x.key === key ? { ...x, qty: Math.max(0, Math.round(qty * 100) / 100) } : x)),
    );
  const found = q ? searchFoods(q, userFoods) : [];
  const live = items.filter((x) => x.qty > 0);

  const save = async () => {
    const before = editing ? { ...editing } : null;
    const id = await saveEstimatedFood(
      date,
      {
        text: text.trim() || live.map((x) => x.name).join(', '),
        proteinG: est.proteinG,
        kcal: est.kcalComplete ? est.kcal : undefined,
        items: live.map((x) => ({ key: x.key, qty: x.qty })),
        veg: est.veg,
      },
      editing?.id,
    );
    toast(`${editing ? 'Corregido' : 'Guardado'}: ≈ ${est.proteinG} g de proteína`, {
      label: 'Deshacer',
      run: () => void (before ? db.foodEntries.put(before) : db.foodEntries.delete(id)),
    });
    setText('');
    setManual(null);
    setQ('');
    onDone?.();
  };

  return (
    <div className="space-y-3">
      <div>
        <label htmlFor="desc-food" className="label">
          {editing ? 'Corrige lo que comiste' : '¿Qué comiste?'}
        </label>
        <textarea
          id="desc-food"
          className="field"
          rows={2}
          placeholder="Ej.: arroz con pollo, ensalada y un jugo"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setManual(null);
          }}
        />
        <p className="mt-1 text-xs text-muted">
          Sin pesar nada: «2 huevos con arepa», «almuerzo ejecutivo», «media bandeja paisa», «200 g de pollo».
        </p>
      </div>

      {text.trim().length > 2 && !items.length && (
        <p className="text-sm text-muted">
          No reconocí ningún alimento. Prueba con palabras simples (pollo, arroz, huevos…) o búscalo abajo.
        </p>
      )}

      {items.length > 0 && (
        <section className="rounded-2xl bg-surface p-4" aria-label="Estimación del plato">
          <div className="flex items-baseline justify-between gap-2">
            <p className="hud-label">Estimación</p>
            <p className="text-xs text-muted">
              probable {est.range[0]}-{est.range[1]} g
            </p>
          </div>
          <p className="num mt-1 text-3xl font-bold">
            ≈ {est.proteinG} <span className="text-base font-normal text-muted">g de proteína</span>
          </p>
          {showKcal && (
            <p className="num text-sm text-muted">
              ≈ {est.kcal.toLocaleString('es-CO')} kcal{!est.kcalComplete && ' (algo sin kcal)'}
            </p>
          )}
          <ul className="group-rows mt-3">
            {items.map((it) => (
              <li key={it.key} className={`flex items-center gap-2 py-2 ${it.qty === 0 ? 'opacity-50' : ''}`}>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{it.name}</span>
                  <span className="block text-xs text-muted">
                    {qtyText(it)} · {it.portion} · {it.src === 'tuyo' ? 'tuyo' : SRC_LABEL[it.src]}
                  </span>
                </span>
                <span className="num w-14 text-right text-sm font-semibold">
                  {Math.round(it.pUnit * it.qty)} g
                </span>
                <span
                  className="flex shrink-0 items-center"
                  role="group"
                  aria-label={`Cantidad de ${it.name}`}
                >
                  <button
                    className="btn-icon"
                    aria-label={`Menos ${it.name}`}
                    onClick={() => setQty(it.key, it.qty - 0.5)}
                  >
                    −
                  </button>
                  <button
                    className="btn-icon"
                    aria-label={`Más ${it.name}`}
                    onClick={() => setQty(it.key, it.qty + 0.5)}
                  >
                    +
                  </button>
                </span>
              </li>
            ))}
          </ul>
          {est.unknown.length > 0 && (
            <p className="mt-2 text-xs text-muted">
              No reconocí: {est.unknown.map((u) => `«${u}»`).join(', ')}. Si aporta proteína, búscalo abajo o
              créalo en Biblioteca.
            </p>
          )}
        </section>
      )}

      {(items.length > 0 || text.trim().length > 2) && (
        <div>
          <label htmlFor="add-food" className="sr-only">
            Agregar un alimento
          </label>
          <div className="flex items-center gap-2">
            <Icon name="search" size={18} className="text-muted" />
            <input
              id="add-food"
              className="field"
              placeholder="Agregar algo más (atún, kumis, mi batido…)"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          {found.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-2">
              {found.map((f) => (
                <li key={f.key}>
                  <button
                    className="chip"
                    onClick={() => {
                      const prev = items.find((x) => x.key === f.key);
                      setManual(
                        prev
                          ? items.map((x) => (x.key === f.key ? { ...x, qty: x.qty + 1 } : x))
                          : [...items, f],
                      );
                      setQ('');
                    }}
                  >
                    + {f.name} <span className="num text-muted">{Math.round(f.pUnit)} g</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {live.length > 0 && (
        <>
          <button className="btn-primary w-full" onClick={save}>
            {editing ? 'Guardar corrección' : 'Guardar'} · ≈ {est.proteinG} g
          </button>
          <p className="text-xs leading-relaxed text-muted">
            Es una estimación con valores de referencia (USDA y la tabla de preparaciones del ICBF) y
            porciones caseras típicas, no una medición. Para crecer basta con ir cerca de la meta la mayoría
            de los días.
          </p>
        </>
      )}
      {editing && (
        <button className="btn-ghost w-full" onClick={onDone}>
          Cancelar
        </button>
      )}
    </div>
  );
}

/** Lo que más repites, para registrarlo otra vez en un toque. */
export function RepeatMeals({ date }: { date: DayKey }) {
  const userFoods = useUserFoods();
  const recent =
    useLiveQuery(async () => {
      const last = await db.foodEntries.orderBy('ts').reverse().limit(120).toArray();
      return recentDescriptions(last);
    }, []) ?? [];
  if (!recent.length) return null;
  return (
    <section aria-label="Repetir">
      <h3 className="hud-label mb-2 px-1">Repetir</h3>
      <ul className="flex flex-wrap gap-2">
        {recent.map((r) => (
          <li key={r.text}>
            <button
              className="chip max-w-full text-left"
              onClick={async () => {
                const e = estimateText(r.text, userFoods);
                const id = await saveEstimatedFood(date, {
                  text: r.text,
                  proteinG: e.proteinG,
                  kcal: e.kcalComplete ? e.kcal : undefined,
                  items: e.items.filter((x) => x.qty > 0).map((x) => ({ key: x.key, qty: x.qty })),
                  veg: e.veg,
                });
                toast(`${r.text}: ≈ ${e.proteinG} g`, {
                  label: 'Deshacer',
                  run: () => void db.foodEntries.delete(id),
                });
              }}
            >
              <span className="truncate">{r.text}</span>
              <span className="num shrink-0 text-muted">≈ {r.proteinG} g</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Lo registrado en el día. Tocar un plato estimado lo abre para corregirlo. */
export function DayEntries({
  entries,
  title,
  onEdit,
}: {
  entries: FoodEntry[];
  title: string;
  onEdit: (e: FoodEntry) => void;
}) {
  const showKcal = useShowKcal();
  if (!entries.length) return null;
  return (
    <section aria-label={title}>
      <h3 className="hud-label mb-1 px-1">{title}</h3>
      <ul className="group-rows">
        {entries.map((e) => (
          <li key={e.id} className="flex items-center gap-2 py-2 text-sm">
            <span className="num w-12 shrink-0 text-muted">{timeOf(e.ts)}</span>
            {e.estimated ? (
              <button
                className="min-h-[44px] min-w-0 flex-1 text-left"
                aria-label={`Corregir ${e.text}`}
                onClick={() => onEdit(e)}
              >
                {e.text}
              </button>
            ) : (
              <span className="min-w-0 flex-1">
                {e.text}
                {e.qty !== 1 && ` ×${e.qty}`}
              </span>
            )}
            <span className="num shrink-0 text-right font-semibold">
              {e.estimated ? '≈ ' : ''}
              {e.proteinG} g
              {showKcal && (
                <span className="block text-xs font-normal text-muted">
                  {e.kcal !== undefined ? `${e.kcal} kcal` : 'sin kcal'}
                </span>
              )}
            </span>
            <button
              className="btn-ghost btn-sm shrink-0"
              aria-label={`Borrar ${e.text}`}
              onClick={async () => {
                const copy = { ...e };
                await db.foodEntries.delete(e.id!);
                toast('Comida borrada', { label: 'Deshacer', run: () => void db.foodEntries.put(copy) });
              }}
            >
              <Icon name="trash" size={16} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
