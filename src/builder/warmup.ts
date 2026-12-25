import type { Program } from '../data/programSchema';
import type { Area } from './catalog';

type Warmups = Program['warmups'];

/**
 * The warm-up of a built routine: about 6 minutes (the time the builder counts), with no equipment and
 * no jumps, so it fits any place, level and health answer. Each move has a version for the areas the
 * person looks after. The ramp-up sets of the first lift come after, in the app.
 */
export function warmupsFor(avoid: readonly Area[], rampSets: Warmups['rampSets']): Warmups {
  const has = (...xs: Area[]) => xs.some((x) => avoid.includes(x));
  const move = has('tobillo', 'pantorrilla')
    ? '3 min de bici o de marcha suave'
    : '3 min de marcha rápida, bici o cinta';
  const back = has('muneca', 'hombro', 'codo', 'cuello')
    ? 'Rotación de espalda acostado de lado 6/lado'
    : 'Rotación de espalda en cuadrupedia 6/lado';
  return {
    A: {
      name: 'Calentamiento de cuerpo completo',
      durationMin: '6',
      steps: [
        move,
        has('rodilla', 'cadera', 'cuadriceps', 'aductores')
          ? 'Puente de glúteo 10'
          : 'Sentadilla sin peso 8, lenta',
        has('lumbar', 'isquios')
          ? has('hombro')
            ? 'Dead bug 6/lado'
            : 'Plancha de lado con rodillas 15 s/lado'
          : 'Bisagra de cadera sin peso 8',
        back,
      ],
    },
    B: {
      name: 'Calentamiento de torso',
      durationMin: '6',
      steps: [
        move,
        has('hombro') ? 'Junta y suelta los omóplatos 10' : 'Círculos de brazos 8/lado',
        back,
        has('muneca', 'hombro', 'codo', 'pecho') ? 'Puente de glúteo 10' : 'Flexiones en la pared 8',
      ],
    },
    cooldown: {
      name: 'Enfriamiento',
      durationMin: '5',
      steps: ['2 min caminando suave', 'Estira lo que entrenaste, 30 s cada músculo'],
    },
    rampSets,
  };
}
