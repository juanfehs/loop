import { useMemo, useState } from 'react';
import { Link, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { sportOf, useProgram, useSettings } from '../../app/context';
import type { Settings } from '../../data/db';
import type { Program } from '../../data/programSchema';
import type { Exercise } from '../../data/programSchema';
import { SE_EXERCISES, withSinEquipo } from '../../data/sinEquipo';
import { MUSCLE_NAMES } from '../../domain/training';
import { exerciseImpact } from '../../domain/exerciseImpact';
import { ImpactView } from '../../ui/Impact';
import { Markdown } from '../../ui/Markdown';
import { Empty, Icon, Page } from '../../ui/ui';
import { Deporte, Deportes } from './Deportes';
import { dayIdsOf } from '../../data/programSchema';
import { isEnglish, say } from '../../i18n/t';

// Los mismos capítulos, con el mismo nombre de archivo, en cada idioma.
const files = (
  isEnglish()
    ? import.meta.glob('../../content/guide/*.md', { query: '?raw', import: 'default', eager: true })
    : import.meta.glob('../../content/guia/*.md', { query: '?raw', import: 'default', eager: true })
) as Record<string, string>;

export const CHAPTERS = Object.entries(files)
  .map(([path, text]) => {
    const slug = path.split('/').pop()!.replace(/\.md$/, '').replace(/^\d+-/, '');
    const title = text.match(/^# (.*)$/m)?.[1] ?? slug;
    return { slug, title, text, order: path };
  })
  .sort((a, b) => (a.order < b.order ? -1 : 1));

/** Lo que sirve a cualquiera. El resto cuenta el programa de ejemplo y no describe una rutina hecha en Loop. */
const FOR_BUILT = ['tu-rutina', 'sin-equipo', 'ciencia', 'fuentes', 'instalar', 'atajos', 'respaldo'];
export const chaptersFor = (p: Program) =>
  CHAPTERS.filter((c) => (p.builder ? FOR_BUILT.includes(c.slug) : c.slug !== 'tu-rutina'));

/** Quita de los capítulos compartidos lo que habla del programa de ejemplo. */
function forBuilt(text: string) {
  if (isEnglish()) return forBuiltEn(text);
  return text
    .split('\n')
    .filter((l) => !/^- \*\*(Tu plan|Energía|Músculos con poco volumen en el plan)\*\*/.test(l))
    .filter((l) => !l.startsWith('> - Tu ciclo 2 '))
    .join('\n')
    .replace(/> \*\*Fin del Macrociclo 2\*\*[\s\S]*$/, '')
    .replace(', qué hace tu plan y qué hace la app', ' y qué hace la app')
    .replaceAll('del ciclo 2', 'de tu rutina')
    .replaceAll('El ciclo 2', 'Tu rutina')
    .replace(' (el ciclo 1 reconstruido del plan)', '')
    .replaceAll('kickboxing', 'tu otro deporte')
    .replace(
      'con las 48 sesiones y las clases de tu otro deporte',
      'con tus sesiones y las de tu otro deporte',
    );
}

function forBuiltEn(text: string) {
  return text
    .split('\n')
    .filter((l) => !/^- \*\*(Your plan|Energy|Muscles with little volume in the plan)\*\*/.test(l))
    .filter((l) => !l.startsWith('> - Your cycle 2 '))
    .join('\n')
    .replace(/> \*\*End of Macrocycle 2\*\*[\s\S]*$/, '')
    .replace(', what your plan does and what the app does', ' and what the app does')
    .replace(
      'with the 48 workouts and the kickboxing classes',
      'with your workouts and the ones of your other sport',
    )
    .replaceAll('a cycle 2 workout', 'a workout of your routine')
    .replaceAll('cycle 2 workouts', 'workouts of your routine')
    .replaceAll('of cycle 2', 'of your routine')
    .replace(/\bCycle 2\b/g, 'Your routine')
    .replace(/\bcycle 2\b/g, 'your routine')
    .replace(' (cycle 1 rebuilt from the plan)', '')
    .replaceAll('Kickboxing', 'Your other sport')
    .replaceAll('kickboxing', 'your other sport');
}

const kg = (n: number) => `~${Number(n.toFixed(1))} kg`;

/** Perfil escrito a partir del programa de la persona (nada personal vive en el texto de la Guía). */
function profileMarkdown(p: Program, s: Settings | undefined) {
  const a = p.athlete;
  const target = s?.targetWeightKg ?? a.targetWeightKg;
  const sport = sportOf(s);
  const rows = [
    ['Estatura', `${s?.heightCm ?? a.heightCm} cm`],
    ['Peso al empezar', kg(a.startWeightKg)],
    ['Peso objetivo (fin del programa)', kg(target)],
    ['Deporte', sport.on ? `${sport.name} + fuerza` : 'Fuerza'],
    ...(a.gym ? [['Lugar', a.gym]] : []),
  ];
  const out = [
    '### Perfil',
    '',
    '| Campo | Valor |',
    '| --- | --- |',
    ...rows.map(([k, v]) => `| ${k} | ${v} |`),
    '',
  ];
  if (p.goals.length) {
    out.push('### Metas', '', '| Ejercicio | Al empezar | Meta (semana 15) |', '| --- | --- | --- |');
    for (const g of p.goals) {
      const b = p.baselinePRs.find((x) => x.exerciseId === g.exerciseId);
      const plus = g.loadType === 'bw_plus' ? '+' : '';
      out.push(
        `| ${p.exercises[g.exerciseId]?.name ?? g.exerciseId} | ${b ? `${plus}${b.kg} kg ×${b.reps}` : '—'} | ${plus}${g.kg} kg ×${g.reps} |`,
      );
    }
    out.push('');
  } else
    out.push(
      '### Metas',
      '',
      'Sin marcas iniciales: eliges cada carga por esfuerzo (RIR) y Loop te propone la de la vez anterior. Las metas aparecen cuando tengas registros.',
      '',
    );
  if (a.history.length) out.push('### Historial relevante', '', ...a.history.map((h) => `- ${h}`), '');
  out.push('_Esto sale de tu programa y tus ajustes, guardados solo en este dispositivo._');
  return out.join('\n');
}

function weightTable(p: Program, s: Settings | undefined) {
  const cps = p.bodyweightCheckpoints;
  if (!cps.length) return 'Tu peso objetivo está en Ajustes → Perfil.';
  return [
    '| Punto de control | Semana | Peso |',
    '| --- | --- | --- |',
    ...cps.map(
      (c, i) =>
        `| ${i === 0 ? 'Inicio' : i === cps.length - 1 ? 'Fin del programa' : `Fin bloque ${i}`} | ${c.week} | ${kg(i === cps.length - 1 && s ? s.targetWeightKg : c.kg)} |`,
    ),
  ].join('\n');
}

export function chapterText(text: string, p: Program, s: Settings | undefined) {
  return (p.builder ? forBuilt(text) : text)
    .replace('{{perfil}}', () => profileMarkdown(p, s))
    .replace('{{tablaPeso}}', () => weightTable(p, s))
    .replaceAll('{{pesoInicio}}', kg(p.athlete.startWeightKg))
    .replaceAll('{{pesoMeta}}', kg(s?.targetWeightKg ?? p.athlete.targetWeightKg));
}

const CATEGORY: Record<Exercise['category'], string> = {
  potencia: 'Potencia',
  salto: 'Saltos',
  basico: 'Básicos',
  accesorio: 'Accesorios',
  core: 'Core',
};

export default function Guia() {
  return (
    <Routes>
      <Route index element={<GuiaIndex />} />
      <Route path="ejercicios" element={<Library />} />
      <Route path="ejercicios/:id" element={<ExerciseDetail />} />
      <Route path="deportes" element={<Deportes />} />
      <Route path="deportes/:name" element={<Deporte />} />
      <Route path=":slug" element={<Chapter />} />
    </Routes>
  );
}

function GuiaIndex() {
  const program = useProgram();
  return (
    <Page title="Guía">
      <p className="mb-4 text-sm text-muted">
        {program.builder ? 'Cómo usar tu rutina' : 'El manual de tu programa'}, disponible sin internet.
      </p>
      <Link to="ejercicios" className="card mb-3 flex items-center justify-between p-4">
        <span>
          <b className="block">Biblioteca de ejercicios</b>
          <span className="text-sm text-muted">Qué músculos trabaja cada uno, técnica y video</span>
        </span>
        <Icon name="next" />
      </Link>
      <Link to="deportes" className="card mb-4 flex items-center justify-between p-4">
        <span>
          <b className="block">Deportes y músculos</b>
          <span className="text-sm text-muted">Qué carga cada deporte, según los estudios</span>
        </span>
        <Icon name="next" />
      </Link>
      <ol className="group-list">
        {chaptersFor(program).map((c, i) => (
          <li key={c.slug}>
            <Link
              to={c.slug}
              className="flex min-h-[52px] items-center gap-3 px-4 py-3 transition active:bg-[var(--raised)]"
            >
              <span className="num w-6 text-sm text-muted">{i + 1}</span>
              <span className="flex-1">{c.title}</span>
              <Icon name="next" size={18} />
            </Link>
          </li>
        ))}
      </ol>
      <p className="mt-6 px-1 text-xs text-muted">
        Límites del iPhone: una app web no puede usar la Dynamic Island ni Actividades en Vivo, ni vibrar, ni
        avisarte con la app cerrada. El descanso se ve en la barra del temporizador y la pantalla destella al
        terminar.
      </p>
    </Page>
  );
}

function Chapter() {
  const { slug } = useParams();
  const nav = useNavigate();
  const program = useProgram();
  const settings = useSettings();
  const chapters = chaptersFor(program);
  const idx = chapters.findIndex((c) => c.slug === slug);
  const c = chapters[idx];
  if (!c)
    return (
      <Page title="Guía" back={() => nav('/guia')}>
        <Empty>Capítulo no encontrado.</Empty>
      </Page>
    );
  const prev = chapters[idx - 1];
  const next = chapters[idx + 1];
  return (
    <Page title="Guía" back={() => nav('/guia')}>
      <Markdown source={chapterText(c.text, program, settings)} />
      <nav className="mt-6 flex justify-between gap-2 text-sm" aria-label="Capítulos">
        {prev ? (
          <Link className="btn-ghost btn-sm" to={`/guia/${prev.slug}`}>
            ← {prev.title}
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link className="btn-ghost btn-sm text-right" to={`/guia/${next.slug}`}>
            {next.title} →
          </Link>
        )}
      </nav>
    </Page>
  );
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

function Library() {
  const program = useProgram();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    // Incluye los de la rutina sin equipo (su patrón dice «sin equipo»).
    const all = Object.values(withSinEquipo(program.exercises)).sort((a, b) =>
      a.name.localeCompare(b.name, 'es'),
    );
    const nq = norm(q);
    return nq ? all.filter((e) => norm(`${e.name} ${e.pattern} ${say(e.equipment)}`).includes(nq)) : all;
  }, [program, q]);
  const groups = (Object.keys(CATEGORY) as Exercise['category'][])
    .map((c) => [c, list.filter((e) => e.category === c)] as const)
    .filter(([, l]) => l.length);
  return (
    <Page title="Ejercicios" back={() => nav('/guia')}>
      <label className="mb-4 block">
        <span className="sr-only">Buscar ejercicio</span>
        <input
          className="field w-full"
          type="search"
          placeholder="Buscar por nombre, patrón o equipo"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </label>
      {groups.length === 0 && <Empty>Sin resultados.</Empty>}
      {groups.map(([c, l]) => (
        <section key={c} className="mb-5">
          <h2 className="eyebrow mb-2 px-1 text-muted">{CATEGORY[c]}</h2>
          <ul className="group-list">
            {l.map((e) => (
              <li key={e.id}>
                <Link
                  to={e.id}
                  className="flex min-h-[52px] items-center justify-between px-4 py-3 transition active:bg-[var(--raised)]"
                >
                  <span>
                    <span className="block">{e.name}</span>
                    <span className="text-xs text-muted">{e.pattern}</span>
                  </span>
                  <Icon name="next" size={18} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Page>
  );
}

function ExerciseDetail() {
  const { id } = useParams();
  const program = useProgram();
  const nav = useNavigate();
  const e = id ? withSinEquipo(program.exercises)[id] : undefined;
  const away = !!id && !!SE_EXERCISES[id];
  const uses = useMemo(() => {
    if (!e) return [];
    const out: { week: number; day: string; raw: string }[] = [];
    for (const w of program.weeks)
      for (const d of dayIdsOf(program))
        for (const r of w.days[d] ?? [])
          if (r.exerciseId === e.id) out.push({ week: w.week, day: d, raw: r.raw });
    return out;
  }, [e, program]);
  if (!e)
    return (
      <Page title="Ejercicio" back={() => nav('/guia/ejercicios')}>
        <Empty>Ejercicio no encontrado.</Empty>
      </Page>
    );
  const muscles = Object.entries(e.muscles).sort((a, b) => b[1] - a[1]);
  const weeks = [...new Set(uses.map((u) => u.week))];
  return (
    <Page title={e.name} back={() => nav('/guia/ejercicios')}>
      <ImpactView impact={exerciseImpact(e)} className="mb-4" />
      <dl className="mb-4 grid grid-cols-2 gap-2 text-sm">
        <Field label="Patrón" value={e.pattern} />
        <Field label="Tipo" value={CATEGORY[e.category]} />
        <Field label="Equipo" value={say(e.equipment)} />
        <Field label="Descanso" value={e.rest} />
      </dl>
      <div className="card mb-4 p-4">
        <p className="mb-1 text-xs font-semibold text-muted">Nota técnica</p>
        <p>{e.note}</p>
      </div>
      {muscles.length > 0 && (
        <div className="mb-4">
          <p className="mb-2 text-xs font-semibold text-muted">Músculos (para el conteo de volumen)</p>
          <ul className="flex flex-wrap gap-2 text-sm">
            {muscles.map(([m, w]) => (
              <li key={m} className="chip">
                {MUSCLE_NAMES[m] ?? m} · {w === 1 ? 'directo' : `${w}`}
              </li>
            ))}
          </ul>
        </div>
      )}
      <a className="btn-primary mb-2 w-full" href={e.videoUrl} target="_blank" rel="noopener noreferrer">
        Buscar video en YouTube
      </a>
      <p className="mb-4 text-xs text-muted">
        Es una búsqueda general, no un video avalado: mira dos o tres resultados y quédate con los que
        coincidan con la nota técnica. Requiere internet.
      </p>
      {away && (
        <p className="mb-4 text-sm text-muted">
          Está en la rutina sin equipo.{' '}
          <Link to="/guia/sin-equipo" className="underline">
            Cómo funciona
          </Link>
        </p>
      )}
      {uses.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-semibold text-muted">En el programa ({weeks.length} semanas)</p>
          <ul
            className="num max-h-72 space-y-1 overflow-y-auto text-sm"
            tabIndex={0}
            aria-label={`En el programa (${weeks.length} semanas)`}
          >
            {uses.map((u, i) => (
              <li key={i} className="flex justify-between rounded-xl bg-surface px-3 py-1.5">
                <span className="text-muted">
                  S{u.week} · Día {u.day}
                </span>
                <span>{u.raw}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Page>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="glass rounded-2xl p-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
