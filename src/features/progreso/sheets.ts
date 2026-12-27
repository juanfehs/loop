import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

/**
 * Las fichas de Progreso viven en la dirección (`&m=pecho`, `&e=bench`): atrás cierra la ficha y te deja
 * donde estabas, en vez de sacarte de la pantalla. Una ficha puede abrirse sobre otra.
 */
export function useSheets() {
  const nav = useNavigate();
  const loc = useLocation();
  const params = new URLSearchParams(loc.search);
  const muscle = params.get('m');
  const exercise = params.get('e');
  // Dos toques seguidos en Cerrar no pueden dar dos pasos atrás.
  const leaving = useRef(false);
  useEffect(() => {
    leaving.current = false;
  }, [loc.key]);

  const go = (key: 'm' | 'e', id: string | null, replace: boolean, state: unknown) => {
    if (id) params.set(key, id);
    else params.delete(key);
    nav(`${loc.pathname}?${params}`, { replace, state });
  };
  return {
    muscle,
    exercise,
    openMuscle: (id: string) => go('m', id, false, { sheet: true }),
    /** De un músculo al de al lado: no suma pasos atrás. */
    turnMuscle: (id: string) => go('m', id, true, loc.state),
    openExercise: (id: string) => go('e', id, false, { sheet: true }),
    /** Cierra la de encima. */
    close: () => {
      if (leaving.current) return;
      leaving.current = true;
      if ((loc.state as { sheet?: boolean } | null)?.sheet) nav(-1);
      else go(exercise ? 'e' : 'm', null, true, null);
    },
  };
}
