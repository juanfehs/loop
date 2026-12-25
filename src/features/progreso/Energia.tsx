import { useMemo } from 'react';
import { useProgram, useToday } from '../../app/context';
import { useEnergy } from '../../app/hooks';
import { LineChart, ts, type ChartSeries } from '../../ui/Chart';
import { Info, Section } from '../../ui/ui';

const CONF_TEXT = {
  alta: 'confianza alta',
  media: 'confianza media',
  baja: 'aún aprendiendo',
};

/** Gasto energético aprendido de tu peso y tu comida (filtro de Kalman en el dispositivo). */
export function EnergySection() {
  const today = useToday();
  const program = useProgram();
  const m = useEnergy(today);
  const chart = useMemo(() => {
    if (!m || m.series.length < 2) return null;
    const s = m.series;
    const series: ChartSeries[] = [
      {
        label: 'Gasto aprendido',
        color: 'rgb(var(--c-data))',
        values: s.map((p) => Math.round(p.tdee)),
        width: 3,
      },
      {
        label: '+1 desv.',
        color: '#94A3B8',
        values: s.map((p) => Math.round(p.tdee + p.sd)),
        dash: [4, 4],
        width: 1,
      },
      {
        label: '−1 desv.',
        color: '#94A3B8',
        values: s.map((p) => Math.round(p.tdee - p.sd)),
        dash: [4, 4],
        width: 1,
      },
      {
        label: 'Comiste (días completos)',
        color: 'rgb(var(--c-fg))',
        values: s.map((p) => p.intakeKcal ?? null),
        points: true,
        line: false,
      },
    ];
    return { x: s.map((p) => ts(p.date)), series };
  }, [m]);
  if (!m) return null;
  const [lo, hi] = program.targets.surplusKcal;
  return (
    <Section
      title="Gasto energético (aprendido)"
      right={
        <Info>
          <p>
            Un filtro de Kalman en tu iPhone (nada sale del teléfono) estima cada día tu peso real y tu gasto
            total: si comiste X kcal y la tendencia de la báscula subió o bajó, la diferencia (≈ 7700 kcal por
            kg) dice cuánto gastaste. Separa el ruido de agua y digestión del cambio real.
          </p>
          <p>
            Arranca con una estimación (Katch-McArdle con tu masa magra × 1.4 + tus entrenos, ±300 kcal) y la
            corrige con cada día completo. Con 3-4 semanas de comida completa y pesajes suele quedar en ±130
            kcal.
          </p>
          <p>
            Si registras de menos siempre igual, el gasto aprendido baja igual y la meta sigue funcionando. Lo
            que más ayuda: pesarte en ayunas a diario y marcar "ya registré todo" solo cuando sea verdad.
          </p>
          <p>
            Meta = gasto + {lo}-{hi} kcal (superávit del programa). Es una estimación, no una indicación
            médica.
          </p>
        </Info>
      }
    >
      <div className="num grid grid-cols-2 gap-2 text-center text-sm">
        <div className="rounded-2xl bg-surface p-2">
          <p className="text-xs text-muted">Gastas al día</p>
          <p className="text-lg font-bold">
            {m.tdee.toLocaleString('es-CO')} <span className="text-sm font-normal text-muted">± {m.sd}</span>
          </p>
          <p className="text-xs text-muted">{CONF_TEXT[m.confidence]}</p>
        </div>
        <div className="rounded-2xl bg-surface p-2">
          <p className="text-xs text-muted">Come para subir</p>
          <p className="text-lg font-bold">
            {m.target[0].toLocaleString('es-CO')}-{m.target[1].toLocaleString('es-CO')}
          </p>
          <p className="text-xs text-muted">kcal/día</p>
        </div>
      </div>
      <p className="text-sm text-muted">
        Aprendió de <b className="num text-fg">{m.intakeDays}</b> días de comida completos y{' '}
        <b className="num text-fg">{m.weighIns}</b> pesajes (últimos 120 días).
        {m.intakeDays < 14 &&
          ' Con menos de 2 semanas de días completos, la meta es casi la estimación inicial: tómala como punto de partida.'}
      </p>
      {chart && <LineChart x={chart.x} series={chart.series} height={200} />}
    </Section>
  );
}
