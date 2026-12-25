import { useCycle1, useProgram } from './context';

/**
 * Cómo se llama el plan en los textos. "Ciclo 2" solo tiene sentido para quien tiene un ciclo 1; para los
 * demás es "tu rutina" (hecha en Loop) o "tu programa" (el de ejemplo o uno importado).
 */
export function usePlanName() {
  const c1 = useCycle1();
  const { builder } = useProgram();
  if (c1 && !builder) return { cycle: true, name: 'Ciclo 2', the: 'el Ciclo 2', of: 'del ciclo 2' };
  const w = builder ? 'rutina' : 'programa';
  return { cycle: false, name: `Tu ${w}`, the: `tu ${w}`, of: `de tu ${w}` };
}
