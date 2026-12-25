import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate } from 'react-router-dom';
import { useToday } from '../../app/context';
import { saveBuiltRoutine } from '../../builder/save';
import { db } from '../../data/db';
import { cycleOf, C2 } from '../../data/sources';
import { toast } from '../../ui/ui';
import { CrearRutina } from './Crear';

/**
 * #/crear: a new routine for someone who already uses Loop. Only before the first workout of the
 * current program, because the weeks of a new plan would mix with the ones already trained. After
 * that, the next block comes from Hoy when the current one ends.
 */
export default function CrearPage() {
  const today = useToday();
  const nav = useNavigate();
  const trained = useLiveQuery(
    async () => (await db.sessions.toArray()).some((s) => cycleOf(s) === C2 && !s.demo),
    [],
  );
  if (trained === undefined) return null;
  if (trained)
    return (
      <main className="pt-chrome-4 mx-auto max-w-xl space-y-3 px-6">
        <h1 className="h1">Ya entrenaste con este programa</h1>
        <p className="text-muted">
          Para no mezclar semanas, la rutina nueva se crea al terminar tu bloque. Tus entrenos se quedan como
          están.
        </p>
        <Link to="/ajustes" className="btn-ghost w-full">
          Volver a Ajustes
        </Link>
      </main>
    );
  return (
    <CrearRutina
      today={today}
      onCancel={() => nav(-1)}
      onSave={async (r, a) => {
        await saveBuiltRoutine(r, a, false);
        toast('Tu rutina está lista');
        nav('/', { replace: true });
      }}
    />
  );
}
