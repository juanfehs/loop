import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate } from 'react-router-dom';
import { useProgram, useSettings, useToday } from '../../app/context';
import { answersOf } from '../../builder/routine';
import { saveNextRoutine } from '../../builder/save';
import { currentBlock } from '../../data/block';
import { isOf, sportsOf } from '../../domain/sports';
import { toast } from '../../ui/ui';
import { CrearRutina } from './Crear';

/**
 * #/crear: another routine for someone who already uses Loop, whenever they want: the block ended, they
 * changed gyms or days. What they trained is filed as its own block (see `data/block.ts`).
 */
export default function CrearPage() {
  const today = useToday();
  const program = useProgram();
  const settings = useSettings();
  const nav = useNavigate();
  const block = useLiveQuery(currentBlock, []);
  if (!block) return null;
  if (block.open)
    return (
      <main className="pt-chrome-4 mx-auto max-w-xl space-y-3 px-6">
        <h1 className="h1">Tienes un entreno abierto</h1>
        <p className="text-muted">Termínalo o descártalo y vuelve: así ninguna serie se queda sin su plan.</p>
        <Link to="/" className="btn-primary w-full">
          Ir a Hoy
        </Link>
        <Link to="/ajustes" className="btn-ghost w-full">
          Volver a Ajustes
        </Link>
      </main>
    );
  return (
    <CrearRutina
      today={today}
      initial={answersOf(program) ?? undefined}
      about={{
        name: settings?.name ?? '',
        email: settings?.email ?? '',
        creatine: !settings?.noCreatine,
        sports: sportsOf(settings).map((x) => ({
          name: x.name,
          weekdays: (settings?.schedule ?? program.weeklySchedule)
            .filter((e) => e.type === 'kickboxing' && isOf(x, e.sport))
            .map((e) => e.weekday),
        })),
        motive: settings?.motive,
        machines: settings?.machines,
      }}
      workouts={block.workouts}
      onCancel={() => nav(-1)}
      onSave={async (r, a, about) => {
        try {
          await saveNextRoutine(r, a, about, program);
        } catch (e) {
          toast(`No se guardó: ${(e as Error).message}`);
          return;
        }
        toast('Tu rutina está lista');
        nav('/', { replace: true });
      }}
    />
  );
}
