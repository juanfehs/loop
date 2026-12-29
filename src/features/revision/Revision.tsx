import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCalendar, useLoadAdjustments, useProgram, useSports, useToday } from '../../app/context';
import { useAllData } from '../../app/hooks';
import { reviewMarkdown, weeklyReview } from '../../data/analytics';
import { addDays, formatDayMonth, mondayOf } from '../../domain/dates';
import { isOf, sportsText } from '../../domain/sports';
import { useAnalysis } from '../analisis/useAnalysis';
import { Empty, Page, Section, toast } from '../../ui/ui';
import { say } from '../../i18n/t';

const f = (n: number | undefined, d = 1) => (n === undefined ? '–' : n.toFixed(d));

export default function Revision() {
  const program = useProgram();
  const cal = useCalendar();
  const adjs = useLoadAdjustments();
  const today = useToday();
  const sports = useSports();
  const data = useAllData();
  const nav = useNavigate();
  // Por defecto: la semana que acaba de terminar si hoy es lunes, si no la semana en curso.
  const [offset, setOffset] = useState(0);
  const monday = addDays(mondayOf(today), offset * 7);
  const r = useMemo(
    () => (cal && data ? weeklyReview(program, cal.cfg, adjs, data, monday, today) : null),
    [cal, data, program, adjs, monday, today],
  );

  // La misma lectura que Análisis. Es de hoy: en semanas pasadas no se muestra.
  const analysis = useAnalysis()?.analysis;
  const weight = offset === 0 ? analysis?.findings.find((x) => x.id === 'peso') : undefined;
  /** Solo lo que registraste: una lista de guiones no dice nada. */
  const facts: [string, string][] = [];
  if (r) {
    if (r.weightAvg !== undefined)
      facts.push([
        'Peso promedio',
        `${f(r.weightAvg)} kg${r.weightPrevAvg === undefined ? '' : ` · antes ${f(r.weightPrevAvg)}`}`,
      ]);
    if (r.proteinAvg !== undefined) facts.push(['Proteína al día', `${f(r.proteinAvg, 0)} g`]);
    if (r.waterAvgL !== undefined) facts.push(['Agua al día', `${f(r.waterAvgL)} L`]);
    if (r.sleepAvg !== undefined) facts.push(['Sueño por noche', `${f(r.sleepAvg)} h`]);
    if (r.readinessAvg !== undefined) facts.push(['Preparación', `${f(r.readinessAvg, 0)} de 100`]);
    for (const s of sports) {
      const n = data!.kick.filter(
        (k) => k.date >= monday && k.date <= addDays(monday, 6) && isOf(s, k.sport),
      ).length;
      if (n) facts.push([s.name, n === 1 ? '1 vez' : `${n} veces`]);
    }
    if (r.acwr !== null) facts.push(['Carga contra tu mes', `${Math.round(r.acwr * 100)} %`]);
  }

  async function copy() {
    if (!r) return;
    const md = reviewMarkdown(
      r,
      sportsText(sports) || 'Otro deporte',
      weight && [weight.title, weight.detail].join('. '),
    );
    try {
      await navigator.clipboard.writeText(md);
      toast('Resumen copiado. Pégalo en tu chat con Claude.');
    } catch {
      toast('No se pudo copiar. Mantén presionado el texto para copiarlo.');
    }
  }

  return (
    <Page title="Revisión semanal" back={() => nav(-1)}>
      <div className="mb-4 flex items-center justify-between">
        <button
          className="btn-ghost btn-sm"
          onClick={() => setOffset((o) => o - 1)}
          aria-label="Semana anterior"
        >
          ←
        </button>
        <span className="text-sm">
          {r?.week ? `Semana ${r.week} · ` : ''}
          {formatDayMonth(monday)} a {formatDayMonth(addDays(monday, 6))}
        </span>
        <button
          className="btn-ghost btn-sm"
          onClick={() => setOffset((o) => Math.min(0, o + 1))}
          disabled={offset >= 0}
          aria-label="Semana siguiente"
        >
          →
        </button>
      </div>
      {!r ? (
        <p className="text-muted">Cargando…</p>
      ) : (
        <div className="space-y-6">
          <Section title="Entreno">
            <p>
              Sesiones{' '}
              <b className="num">
                {r.sessionsDone}/{r.sessionsPlanned}
              </b>{' '}
              · Series{' '}
              <b className="num">
                {r.setsDone}/{r.setsPlanned}
              </b>
            </p>
            {r.tops.length ? (
              <table className="w-full text-sm">
                <thead>
                  <tr className="thead-glass text-left">
                    <th className="p-2">Básico</th>
                    <th className="p-2">Plan</th>
                    <th className="p-2">Hecho</th>
                  </tr>
                </thead>
                <tbody className="num">
                  {r.tops.map((t) => (
                    <tr key={t.name} className="border-b border-line">
                      <td className="p-2">{t.name}</td>
                      <td className="p-2 text-muted">{t.plan}</td>
                      <td className="p-2">
                        {t.done}
                        {t.rir !== undefined && t.rir !== null && (
                          <span className="text-muted"> @ RIR {t.rir}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Empty>
                {r.sessionsPlanned
                  ? 'Aún no terminas sesiones esta semana.'
                  : 'No hay sesiones de gimnasio planeadas esta semana.'}
              </Empty>
            )}
            {r.prs.length > 0 && (
              <p className="text-sm text-ok">
                Récords: {r.prs.map((p) => `${p.name} ${p.text}`).join(' · ')}
              </p>
            )}
          </Section>
          <Section title="Sugerencias de la semana">
            {r.suggestions.length ? (
              <ul className="space-y-1 text-sm">
                {r.suggestions.map((s) => (
                  <li key={s.id} className="rounded-xl bg-surface px-3 py-2">
                    {say(s.text)} <span className="text-muted">({say(s.status)})</span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Ninguna.</Empty>
            )}
          </Section>
          <Section title="Cuerpo y hábitos">
            {facts.length ? (
              <dl className="num -my-1 divide-y divide-line">
                {facts.map(([k, v]) => (
                  <div key={k} className="flex items-baseline justify-between gap-4 py-2.5">
                    <dt className="text-sm text-muted">{k}</dt>
                    <dd className="text-right">{v}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <Empty>Sin registros esta semana.</Empty>
            )}
            {weight && (
              <Link to="/analisis" className="mt-3 block text-sm">
                <b className="font-semibold">{weight.title}.</b>{' '}
                <span className="text-muted">{weight.action ?? weight.detail}</span>
              </Link>
            )}
          </Section>
          {r.nextWeek && (
            <Section title={`Próxima semana · S${r.nextWeek.week}`}>
              <ul className="space-y-2 text-sm">
                {r.nextWeek.days.map((d) => (
                  <li key={d.day} className="rounded-xl bg-surface px-3 py-2">
                    <b>
                      Día {d.day} · {d.name}
                    </b>
                    <span className="block text-muted">{d.mains.join(' · ')}</span>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          <button className="btn-primary w-full" onClick={copy}>
            Copiar resumen para Claude
          </button>
        </div>
      )}
    </Page>
  );
}
