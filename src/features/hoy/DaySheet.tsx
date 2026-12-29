import { Link } from 'react-router-dom';
import {
  useBottleMl,
  useCreatineG,
  useProgram,
  useShowKcal,
  useSports,
  useTakesCreatine,
} from '../../app/context';
import { useDay, useEnergy, useTargets, useTrend } from '../../app/hooks';
import { addWater, patchDaily, undoWater } from '../../data/repo';
import { fmtKg, type DayKey } from '../../domain/dates';
import { sportsText } from '../../domain/sports';
import { Icon, Info, Sheet, toast } from '../../ui/ui';
import type { QuickKind } from '../registro/QuickSheet';
import { DayRow } from './Home';

/** Todo lo de hoy en una lista: agua, creatina, proteína, calorías, sueño y peso. */
export function DaySheet({
  open,
  onClose,
  today,
  onQuick: openQuick,
}: {
  open: boolean;
  onClose: () => void;
  today: DayKey;
  onQuick: (k: QuickKind) => void;
}) {
  const program = useProgram();
  const sports = useSports();
  const day = useDay(today);
  const targets = useTargets(today);
  const trend = useTrend(today);
  const bottleMl = useBottleMl();
  const creatineG = useCreatineG();
  const takesCreatine = useTakesCreatine();
  const showKcal = useShowKcal();
  const energyModel = useEnergy(today);
  const energy = showKcal ? energyModel : undefined;
  const kcalToday = Math.round(day.entries.reduce((a, e) => a + (e.kcal ?? 0), 0));
  const sleepH = day.daily?.sleepH;
  const weightKg = day.daily?.weightKg;
  const creatine = !!day.daily?.creatine;
  const onQuick = (k: QuickKind) => {
    onClose();
    openQuick(k);
  };
  return (
    <Sheet open={open} onClose={onClose} title="Todo tu día">
      <section aria-label="Tu día">
        <ul className="group-rows">
          <DayRow
            label="Agua"
            value={(day.water / 1000).toFixed(1)}
            of={`/ ${targets.waterL} L`}
            pct={day.water / 1000 / targets.waterL}
            aria={`Agua: ${(day.water / 1000).toFixed(1)} / ${targets.waterL} L`}
            onOpen={() => onQuick('agua')}
            openLabel="Registrar agua"
            action={
              <button
                className="chip num shrink-0"
                aria-label={`+${bottleMl} ml · termo`}
                onClick={async () => {
                  const ts = await addWater(today, bottleMl);
                  toast(`+${bottleMl} ml de agua`, {
                    label: 'Deshacer',
                    run: () => void undoWater(today, ts),
                  });
                }}
              >
                <Icon name="drop" size={16} /> +{bottleMl}
              </button>
            }
          />
          {takesCreatine && (
            <DayRow
              label="Creatina"
              value={creatine ? `${creatineG} g` : 'Pendiente'}
              aria={`Creatina: ${creatine ? 'tomada' : 'pendiente'}`}
              onOpen={() => onQuick('creatina')}
              openLabel="Registrar creatina"
              action={
                <button
                  className="chip shrink-0"
                  aria-pressed={creatine}
                  aria-label="Marcar creatina tomada"
                  onClick={async () => {
                    await patchDaily(today, { creatine: !creatine });
                    if (!creatine) toast('Creatina registrada');
                  }}
                >
                  <Icon name="check" size={18} />
                </button>
              }
            />
          )}
          <DayRow
            label="Proteína"
            value={`${day.entries.some((e) => e.estimated) ? '≈ ' : ''}${Math.round(day.protein)}`}
            of={targets.protein ? `/ ${targets.protein[0]} g` : 'g'}
            pct={targets.protein ? day.protein / targets.protein[0] : 0}
            aria={`Proteína: ${Math.round(day.protein)}${targets.protein ? ` / ${targets.protein[0]}` : ''} g`}
            onOpen={() => onQuick('comida')}
            openLabel="Registrar comida"
          />
          {energy && (
            <DayRow
              label="Calorías"
              value={kcalToday.toLocaleString('es-CO')}
              of={`/ ${energy.target[0].toLocaleString('es-CO')}-${energy.target[1].toLocaleString('es-CO')}`}
              pct={kcalToday / energy.target[0]}
              aria={`Calorías: ${kcalToday} de ${energy.target[0]}-${energy.target[1]} kcal`}
              onOpen={() => onQuick('comida')}
              openLabel="Registrar comida"
            />
          )}
          <DayRow
            label="Sueño"
            value={sleepH ? `${fmtKg(sleepH)} h` : '—'}
            of={`/ ${program.targets.sleepH[0]} h`}
            pct={(sleepH ?? 0) / program.targets.sleepH[0]}
            aria={`Sueño: ${sleepH ? `${fmtKg(sleepH)} h` : 'sin registrar'}`}
            onOpen={() => onQuick('sueño')}
            openLabel="Registrar sueño"
          />
          <DayRow
            label="Peso"
            value={weightKg ? `${fmtKg(weightKg)} kg` : trend.hasData ? `${fmtKg(trend.current)} kg` : '—'}
            of={weightKg ? 'hoy' : trend.hasData ? 'tendencia' : 'sin pesajes'}
            aria={`Peso: ${weightKg ? `${weightKg} kg hoy` : 'sin pesaje hoy'}`}
            onOpen={() => onQuick('peso')}
            openLabel="Registrar peso"
            action={
              !weightKg && (
                <button className="chip shrink-0" onClick={() => onQuick('peso')}>
                  Pesar
                </button>
              )
            }
          />
        </ul>

        <div className="mt-2 flex items-center justify-between">
          <Link to="/checkin" className="text-link" onClick={onClose}>
            {day.checkin ? 'Repetir check-in' : 'Check-in con detalle'}
          </Link>
          <Info label="Cómo se calculan las metas">
            <p>
              <b>Agua:</b> {program.targets.waterLBase} L base + {program.targets.waterLGymBonus} L en día de
              gimnasio
              {sports.length > 0 &&
                ` + ${program.targets.waterLKickboxingBonus} L en día de ${sportsText(sports).toLowerCase()}`}
              , con tope de {program.targets.waterLMax} L.
            </p>
            {targets.protein ? (
              <p>
                <b>Proteína:</b> {program.targets.proteinGPerKg[0]}-{program.targets.proteinGPerKg[1]} g por
                kg de tu peso de tendencia ({fmtKg(trend.current)} kg) = {targets.protein[0]}-
                {targets.protein[1]} g. La barra se llena con el mínimo.
              </p>
            ) : (
              <p>
                <b>Proteína:</b> anota tu peso una vez y Loop calcula tu meta. Si prefieres no pesarte, no
                hace falta: solo verás lo que comiste.
              </p>
            )}
            {energy && (
              <p>
                <b>Calorías:</b>{' '}
                {energy.confidence === 'baja'
                  ? 'meta aproximada; se ajusta sola con tus días completos y tus pesajes.'
                  : `gasto aprendido de ${energy.tdee.toLocaleString('es-CO')} ± ${energy.sd} kcal.`}
              </p>
            )}
            <p>
              <b>Sueño:</b> horas de anoche contra la meta del programa ({program.targets.sleepH[0]}-
              {program.targets.sleepH[1]} h).
            </p>
          </Info>
        </div>
      </section>
    </Sheet>
  );
}
