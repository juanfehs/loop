import { describe, expect, it } from 'vitest';
import { estimateText } from './estimate';
import { commandLabel, parseCommand, type CommandContext } from './command';

const ctx: CommandContext = {
  bottleMl: 600,
  sports: ['Kickboxing', 'Squash'],
  exercises: [
    { id: 'back_squat', name: 'Sentadilla trasera' },
    { id: 'bench_press', name: 'Press banca' },
    { id: 'deadlift', name: 'Peso muerto' },
  ],
  isFood: (t) => estimateText(t).items.length > 0,
};
const p = (t: string) => parseCommand(t, ctx);

describe('la barra entiende lo que escribes', () => {
  it.each([
    ['600 ml de agua', 600],
    ['+600 ml', 600],
    ['Tomé 1,5 litros de agua', 1500],
    ['agua 500', 500],
    ['agua 2 l', 2000],
    ['un vaso de agua', 250],
    ['dos vasos de agua', 500],
    ['medio litro de agua', 500],
    ['me tomé un termo', 600],
    ['termo', 600],
    ['litro y medio de agua', 1500],
    ['1 litro y medio', 1500],
    ['un termo y medio', 900],
    ['cinco vasos de agua', 1250],
  ])('agua: %s', (t, ml) => expect(p(t)).toEqual({ do: 'agua', ml }));

  it.each(['30 g de proteína', '30g proteina', 'proteína 30', '30 gramos de proteína'])('proteína: %s', (t) =>
    expect(p(t)).toEqual({ do: 'proteina', g: 30 }),
  );

  it.each(['creatina', 'Ya tomé la creatina', '5 g de creatina', 'tomé mi creatina hoy'])(
    'creatina: %s',
    (t) => expect(p(t)).toEqual({ do: 'creatina' }),
  );

  it.each([
    ['peso 78,4', 78.4],
    ['pesé 78.4 kg', 78.4],
    ['78,4 kg', 78.4],
  ])('peso: %s', (t, kg) => expect(p(t)).toEqual({ do: 'peso', kg }));

  it.each([
    ['dormí 7 h', 7],
    ['dormí siete horas', 7],
    ['dormí 7 horas y media', 7.5],
    ['Dormí 7:30', 7.5],
    ['8 horas de sueño', 8],
    ['sueño 6,5', 6.5],
  ])('sueño: %s', (t, h) => expect(p(t)).toEqual({ do: 'sueño', h }));

  it('una palabra sola abre su registro', () => {
    expect(p('agua')).toEqual({ do: 'abrir', kind: 'agua' });
    expect(p('peso')).toEqual({ do: 'abrir', kind: 'peso' });
    expect(p('kickboxing 60 min')).toEqual({ do: 'abrir', kind: 'kickboxing' });
    expect(p('squash 45 min')).toEqual({ do: 'abrir', kind: 'kickboxing', sport: 'Squash' });
    expect(p('1 h de squash')).toEqual({ do: 'abrir', kind: 'kickboxing', sport: 'Squash' });
    expect(parseCommand('kickboxing', { ...ctx, sports: [] })).toBeNull();
  });

  it('encuentra pantallas y ejercicios', () => {
    expect(p('fotos')).toMatchObject({ do: 'ir', to: '/fotos' });
    expect(p('ver músculos')).toMatchObject({ to: '/progreso?tab=musculos' });
    expect(p('sentadilla')).toMatchObject({ to: '/guia/ejercicios/back_squat' });
    expect(p('peso muerto')).toMatchObject({ to: '/guia/ejercicios/deadlift' });
  });

  it('un plato va al estimador, con el texto como lo escribiste', () => {
    expect(p('3 huevos con arepa')).toEqual({ do: 'comida', text: '3 huevos con arepa' });
  });

  it('no anota a medias ni lo que niegas', () => {
    expect(p('no tomé la creatina')).toBeNull();
    expect(p('3 huevos y 500 ml de agua')).toMatchObject({ do: 'comida' });
    expect(p('asdf qwer')).toBeNull();
    expect(p('  ')).toBeNull();
  });

  it('un número imposible abre el formulario en vez de guardarse', () => {
    expect(p('agua 90 litros')).toEqual({ do: 'abrir', kind: 'agua' });
    expect(p('peso 7')).toEqual({ do: 'abrir', kind: 'peso' });
    expect(p('dormí 30 h')).toEqual({ do: 'abrir', kind: 'sueño' });
  });

  it('el botón dice lo que va a hacer', () => {
    expect(commandLabel({ do: 'peso', kg: 78.4 })).toBe('Anotar peso de 78,4 kg');
    expect(commandLabel({ do: 'ir', to: '/fotos', label: 'Fotos' })).toBe('Abrir Fotos');
  });

  it('medidas, deporte y entreno abren lo suyo; lo ambiguo no se anota', () => {
    expect(p('brazo 36')).toEqual({ do: 'abrir', kind: 'brazo' });
    expect(p('grasa 14%')).toEqual({ do: 'abrir', kind: 'grasa' });
    expect(p('fui a kickboxing')).toEqual({ do: 'abrir', kind: 'kickboxing' });
    expect(p('entrenar')).toMatchObject({ do: 'ir', to: '/' });
    expect(p('ayer dormí 7 h')).toBeNull();
    expect(p('litro y medio de leche')?.do).not.toBe('agua');
  });
});
