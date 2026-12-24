import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCalendar, useLoadAdjustments, useProgram, useSport, useToday } from '../../app/context';
import { useAllData } from '../../app/hooks';
import { reviewMarkdown, weeklyReview } from '../../data/analytics';
import { addDays, formatDateLong, mondayOf } from '../../domain/dates';
import { Empty, Page, Section, toast } from '../../ui/ui';

const f = (n: number | undefined, d = 1) => (n === undefined ? '–' : n.toFixed(d));

export default function Revision() {
  const program = useProgram();
  const cal = useCalendar();
  const adjs = useLoadAdjustments();
  const today = useToday();
  const sport = useSport();
  const data = useAllData();
  const nav = useNavigate();
  // Por defecto: la semana que acaba de terminar si hoy es lunes, si no la semana en curso.
  const [offset, setOffset] = useState(0);
  const monday = addDays(mondayOf(today), offset * 7);
  const r = useMemo(
    () => (cal && data ? weeklyReview(program, cal.cfg, adjs, data, monday, today) : null),
    [cal, data, program, adjs, monday, today],
  );

  async function copy() {
    if (!r) return;
    const md = reviewMarkdown(r, sport.name);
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
          {r?.week ? `Semana ${r.week} · ` : ''}desde {formatDateLong(monday)}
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
                    {s.text} <span className="text-muted">({s.status})</span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Ninguna.</Empty>
            )}
          </Section>
          <Section title="Cuerpo y hábitos">
            <ul className="num space-y-1 text-sm">
              <li>
                Peso promedio: <b>{f(r.weightAvg, 2)} kg</b>{' '}
                <span className="text-muted">(anterior {f(r.weightPrevAvg, 2)} kg)</span>
              </li>
              <li className={r.decision.action === 'mantener' ? '' : 'text-warn'}>
                Regla de nutrición: <b>{r.decision.text}</b>{' '}
                <span className="text-muted">{r.decision.reason}</span>
              </li>
              <li>Proteína promedio: {f(r.proteinAvg, 0)} g</li>
              <li>Agua promedio: {f(r.waterAvgL, 2)} L</li>
              <li>Sueño promedio: {f(r.sleepAvg, 1)} h</li>
              <li>Readiness promedio: {f(r.readinessAvg, 0)}</li>
              <li>
                {sport.on && `${sport.name}: ${r.kickClasses} clases · carga ${r.kickLoad} UA · `}ACWR{' '}
                {r.acwr === null ? '–' : r.acwr.toFixed(2)}
              </li>
            </ul>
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
