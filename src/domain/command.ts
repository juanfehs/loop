import { commandInSpanish } from '../i18n/english';
import { isEnglish } from '../i18n/t';
import { norm } from './estimate';

/*
 * La barra de abajo: escribes "600 ml de agua", "dormí 7 h" o "sentadilla" y Loop sabe qué hacer.
 * Todo con reglas, en el teléfono. Una frase solo se anota si se entiende completa: lo que sobra
 * ("arroz y 500 ml de agua") nunca se pierde en silencio.
 */

/** Registros que abren su formulario. */
export type FormKind =
  'agua' | 'comida' | 'peso' | 'grasa' | 'cintura' | 'brazo' | 'sueño' | 'creatina' | 'kickboxing';

export type Command =
  | { do: 'agua'; ml: number }
  | { do: 'proteina'; g: number }
  | { do: 'creatina' }
  | { do: 'peso'; kg: number }
  | { do: 'sueño'; h: number }
  /** `sport`: a cuál, si no es el principal. */
  | { do: 'abrir'; kind: FormKind; sport?: string }
  | { do: 'comida'; text: string }
  | { do: 'ir'; to: string; label: string };

export interface CommandContext {
  bottleMl: number;
  /** Tus otros deportes, el principal primero (vacío si solo haces fuerza). */
  sports: string[];
  exercises: { id: string; name: string }[];
  /** ¿La frase describe comida? Lo responde el estimador de platos. */
  isFood: (text: string) => boolean;
}

const PLACES: { to: string; label: string; words: string[] }[] = [
  { to: '/', label: 'tu entreno', words: ['entrenar', 'entreno', 'sin equipo', 'gimnasio', 'gym'] },
  { to: '/checkin', label: 'Check-in', words: ['check-in', 'checkin', 'check in', 'como estoy'] },
  { to: '/progreso?tab=musculos', label: 'Músculos', words: ['musculos'] },
  { to: '/progreso?tab=fuerza', label: 'Fuerza', words: ['fuerza', 'records', 'marcas'] },
  { to: '/progreso', label: 'Progreso', words: ['progreso'] },
  { to: '/analisis', label: 'Análisis', words: ['analisis', 'sugerencias'] },
  { to: '/revision', label: 'Revisión de la semana', words: ['revision'] },
  { to: '/fotos', label: 'Fotos', words: ['fotos'] },
  { to: '/reloj', label: 'Reloj', words: ['reloj', 'cronometro', 'temporizador', 'rounds'] },
  { to: '/plan', label: 'Plan', words: ['plan', 'calendario', 'semana'] },
  { to: '/guia', label: 'Guía', words: ['guia', 'ayuda', 'ejercicios'] },
  { to: '/ajustes', label: 'Ajustes', words: ['ajustes', 'configuracion', 'respaldo', 'copias'] },
];

const FORMS: [FormKind, string[]][] = [
  ['agua', ['agua']],
  ['comida', ['comida', 'comi', 'proteina']],
  ['peso', ['peso', 'pesaje', 'pesarme']],
  ['sueño', ['sueno', 'dormi']],
  ['cintura', ['cintura']],
  ['brazo', ['brazo', 'brazos']],
  ['grasa', ['grasa', 'grasa corporal']],
];

const WORDS: Record<string, string> = {
  un: '1',
  una: '1',
  dos: '2',
  tres: '3',
  cuatro: '4',
  cinco: '5',
  seis: '6',
  siete: '7',
  ocho: '8',
  nueve: '9',
  diez: '10',
  medio: '0.5',
  media: '0.5',
};

const N = '(\\d+(?:\\.\\d+)?)';
const re = (s: string) => new RegExp(`^${s}$`);
const WATER = [
  re(`(?:agua )?${N} ?(ml|mililitros?|cc|l|lt|litros?|vasos?|termos?)(?: de agua| agua)?`),
  re(`agua ${N}()`),
];
const PROTEIN = [re(`${N} ?(?:g|gr|gramos?)?(?: de)? proteinas?`), re(`proteinas? ${N} ?(?:g|gr|gramos?)?`)];
const WEIGHT = [re(`(?:peso|pese|pesaje)(?: de)? ${N} ?(?:kg|kilos?)?`), re(`${N} ?(?:kg|kilos?)`)];
const SLEEP = [
  re(`(?:dormi|sueno)(?: de)? ${N} ?(?:h|horas?)?( y 0\\.5)?`),
  re(`${N} ?(?:h|horas?)( y 0\\.5)? de sueno`),
];
const SLEEP_CLOCK = /^(?:dormi|sueno) (\d{1,2}):([0-5]\d)(?: ?h)?$/;

function clean(text: string): string {
  let t = norm(text)
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/[¿?¡!]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  // Verbos y muletillas que no cambian lo que pides.
  for (let prev = ''; prev !== t;) {
    prev = t;
    t = t
      .replace(
        /^(?:\+ ?|(?:anotar?|registrar?|agregar?|sumar?|me|ya|hoy|tome|bebi|hice|fui a|ver|abrir|abre|ir a) )/,
        '',
      )
      .replace(/ (?:hoy|ya|anoche|por favor)$/, '')
      .trim();
  }
  return (
    t
      .split(' ')
      .map((w) => WORDS[w] ?? w)
      .join(' ')
      // "litro y medio" es un litro y medio; "1 termo y 0.5", 1.5 termos.
      .replace(/^(litro|vaso|termo)\b/, '1 $1')
      .replace(/^(\d+) (litros?|vasos?|termos?) y 0\.5\b/, '$1.5 $2')
  );
}

const between = (n: number, a: number, b: number) => n >= a && n <= b;

/** Qué quiere decir la frase, o null si no se entiende (nunca se adivina). */
export function parseCommand(text: string, ctx: CommandContext): Command | null {
  // En inglés se prueba primero con sus palabras; los ejercicios y la comida se buscan como se escribieron.
  if (isEnglish() && !/^(?:no|not)\b/i.test(text.trim())) {
    const c = parse(commandInSpanish(text), { ...ctx, exercises: [], isFood: () => false });
    if (c) return c;
  }
  return parse(text, ctx);
}

function parse(text: string, ctx: CommandContext): Command | null {
  const t = clean(text);
  if (!t || /^(?:no|aun no|todavia no)\b/.test(t)) return null;

  if (/^1 termo(?: de agua)?$|^(?:el |mi )?termo(?: de agua)?$/.test(t))
    return { do: 'agua', ml: ctx.bottleMl };
  for (const r of WATER) {
    const m = t.match(r);
    if (!m) continue;
    const n = Number(m[1]);
    const unit = m[2] || (n >= 50 ? 'ml' : 'l');
    // "2 vasos" sin decir de qué puede ser leche: solo cuenta si dice agua.
    if (unit.startsWith('vaso') && !/\bagua\b/.test(t)) continue;
    const ml = Math.round(
      n *
        (unit.startsWith('l')
          ? 1000
          : unit.startsWith('vaso')
            ? 250
            : unit.startsWith('termo')
              ? ctx.bottleMl
              : 1),
    );
    return between(ml, 1, 5000) ? { do: 'agua', ml } : { do: 'abrir', kind: 'agua' };
  }
  for (const r of PROTEIN) {
    const m = t.match(r);
    if (m) {
      const g = Math.round(Number(m[1]));
      return between(g, 1, 300) ? { do: 'proteina', g } : { do: 'abrir', kind: 'comida' };
    }
  }
  if (re(`(?:la |mi )?(?:${N} ?g (?:de )?)?creatina`).test(t)) return { do: 'creatina' };

  const w = WEIGHT.map((r) => t.match(r)).find(Boolean);
  if (w) {
    const kg = Number(w[1]);
    return between(kg, 30, 250) ? { do: 'peso', kg } : { do: 'abrir', kind: 'peso' };
  }
  const c = t.match(SLEEP_CLOCK);
  const s = SLEEP.map((r) => t.match(r)).find(Boolean);
  if (c || s) {
    const h = c ? Number(c[1]) + Number(c[2]) / 60 : Number(s![1]) + (s![2] ? 0.5 : 0);
    return h > 0 && h <= 16 ? { do: 'sueño', h: Math.round(h * 100) / 100 } : { do: 'abrir', kind: 'sueño' };
  }

  for (const [i, name] of ctx.sports.entries()) {
    const sport = norm(name);
    if (t === sport || t.startsWith(`${sport} `) || t.endsWith(` ${sport}`) || (!i && t === 'clase'))
      return { do: 'abrir', kind: 'kickboxing', ...(i ? { sport: name } : {}) };
  }
  for (const [kind, words] of FORMS)
    if (
      words.includes(t) ||
      (['cintura', 'brazo', 'grasa'].includes(kind) && re(`${kind} ${N} ?(?:cm|%)?`).test(t))
    )
      return { do: 'abrir', kind };

  const place = PLACES.find((p) => p.words.some((x) => x === t || (t.length >= 4 && x.startsWith(t))));
  if (place) return { do: 'ir', to: place.to, label: place.label };

  const parts = t.split(' ').filter((x) => x.length > 2);
  if (t.length >= 4 && parts.length) {
    const hit = ctx.exercises
      .filter((e) => parts.every((x) => norm(e.name).includes(x)))
      .sort((a, b) => a.name.length - b.name.length)[0];
    if (hit) return { do: 'ir', to: `/guia/ejercicios/${hit.id}`, label: hit.name };
  }

  return ctx.isFood(text) ? { do: 'comida', text: text.trim() } : null;
}

const FORM_LABEL: Record<FormKind, string> = {
  agua: 'el agua',
  comida: 'la comida',
  peso: 'el peso',
  grasa: 'la grasa corporal',
  cintura: 'la cintura',
  brazo: 'el brazo',
  sueño: 'el sueño',
  creatina: 'la creatina',
  kickboxing: 'la clase',
};

const es = (n: number) => (isEnglish() ? String(n) : String(n).replace('.', ','));

/** Lo que hará el botón, para que lo confirmes antes de guardar. */
export function commandLabel(c: Command): string {
  switch (c.do) {
    case 'agua':
      return `Anotar ${es(c.ml)} ml de agua`;
    case 'proteina':
      return `Anotar ${c.g} g de proteína`;
    case 'creatina':
      return 'Anotar la creatina de hoy';
    case 'peso':
      return `Anotar peso de ${es(c.kg)} kg`;
    case 'sueño':
      return `Anotar ${es(c.h)} h de sueño`;
    case 'abrir':
      return c.sport ? `Registrar ${c.sport.toLowerCase()}` : `Registrar ${FORM_LABEL[c.kind]}`;
    case 'comida':
      return 'Estimar este plato';
    case 'ir':
      return `Abrir ${c.label}`;
  }
}
