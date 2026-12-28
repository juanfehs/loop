import * as en from '../i18n/english';
import { isEnglish } from '../i18n/t';
import { FOOD_REFS, perUnit, type FoodKind, type FoodRef, type FoodSrc } from './foodref';

/**
 * Estima un plato escrito con palabras ("arroz con pollo, ensalada y un jugo", "3 huevos con arepa").
 * Todo en el dispositivo: reconoce alimentos y platos conocidos, las cantidades ("2", "media", "un par de",
 * "200 g") y el tamaño ("grande", "pequeño"), y devuelve la proteína con un rango honesto.
 */

export const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function tokenize(s: string): string[] {
  return norm(s).match(/\d+(?:[.,]\d+)?(?:\/\d+)?|[a-z]+|[,;+\n.()]/g) ?? [];
}

const SEPARATORS = new Set([
  ',',
  ';',
  '+',
  '\n',
  '.',
  '(',
  ')',
  'y',
  'e',
  'o',
  'con',
  'mas',
  'tambien',
  'ademas',
  'luego',
  'despues',
  'sin',
]);
const NUMBER_WORDS: Record<string, number> = {
  un: 1,
  una: 1,
  uno: 1,
  medio: 0.5,
  media: 0.5,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  nueve: 9,
  diez: 10,
  doce: 12,
  par: 2,
};
const SIZE_WORDS: Record<string, number> = {
  grande: 1.5,
  grandes: 1.5,
  gigante: 2,
  doble: 2,
  pequeno: 0.6,
  pequena: 0.6,
  pequenos: 0.6,
  pequenas: 0.6,
  chiquito: 0.6,
  chiquita: 0.6,
  mini: 0.5,
  poquito: 0.5,
  poquita: 0.5,
  poco: 0.6,
  poca: 0.6,
  mediano: 1,
  mediana: 1,
  normal: 1,
  mucho: 1.5,
  mucha: 1.5,
  buen: 1.3,
  buena: 1.3,
};
const UNIT_WORDS = new Set([
  'taza',
  'tazas',
  'vaso',
  'vasos',
  'plato',
  'platos',
  'porcion',
  'porciones',
  'presa',
  'presas',
  'lata',
  'latas',
  'scoop',
  'scoops',
  'medida',
  'medidas',
  'cucharada',
  'cucharadas',
  'cucharon',
  'cucharones',
  'tajada',
  'tajadas',
  'rebanada',
  'rebanadas',
  'unidad',
  'unidades',
  'pedazo',
  'pedazos',
  'trozo',
  'trozos',
  'punado',
  'punados',
  'filete',
  'filetes',
  'bowl',
  'bola',
  'bolas',
  'pote',
  'potes',
  'botella',
  'botellas',
]);
const GRAM_WORDS = new Set(['g', 'gr', 'grs', 'gramos', 'gramo']);
/** Palabras que no son comida ni hay que avisar (conectores, comidas del día, formas de cocinar, sazón). */
const QUIET = new Set([
  'de',
  'del',
  'la',
  'las',
  'el',
  'los',
  'unos',
  'unas',
  'a',
  'al',
  'en',
  'mi',
  'me',
  'para',
  'por',
  'muy',
  'algo',
  'otro',
  'otra',
  'otros',
  'otras',
  'su',
  'que',
  'lo',
  'le',
  'como',
  'tipo',
  'casi',
  'solo',
  'sola',
  'x',
  'comi',
  'tome',
  'almorce',
  'desayune',
  'cene',
  'meriende',
  'hoy',
  'ayer',
  'manana',
  'tarde',
  'noche',
  'desayuno',
  'almuerzo',
  'cena',
  'comida',
  'onces',
  'medias',
  'nueves',
  'merienda',
  'snack',
  'postre',
  'entrada',
  'asado',
  'asada',
  'asados',
  'asadas',
  'frito',
  'frita',
  'fritos',
  'fritas',
  'cocido',
  'cocida',
  'cocidos',
  'cocidas',
  'plancha',
  'horneado',
  'horneada',
  'sudado',
  'sudada',
  'guisado',
  'guisada',
  'apanada',
  'natural',
  'casero',
  'casera',
  'integral',
  'light',
  'blanco',
  'blanca',
  'caliente',
  'frio',
  'fria',
  'salteado',
  'salteada',
  'hervido',
  'hervida',
  'vapor',
  'desmechada',
  'bien',
  'rico',
  'rica',
  'sal',
  'pimienta',
  'ajo',
  'cebolla',
  'cilantro',
  'perejil',
  'limon',
  'salsa',
  'salsas',
  'hogao',
  'aji',
  'condimentos',
  'aderezo',
  'vinagreta',
  'mayonesa',
  'ketchup',
  'mostaza',
  'agua',
  'hielo',
  'azucar',
  'panela',
  'stevia',
  'endulzante',
]);

if (isEnglish()) {
  for (const w of en.SEPARATOR_WORDS) SEPARATORS.add(w);
  for (const w of en.MEASURES) UNIT_WORDS.add(w);
  for (const w of en.GRAMS) GRAM_WORDS.add(w);
  for (const w of en.QUIET_WORDS) QUIET.add(w);
  Object.assign(NUMBER_WORDS, en.NUMBERS);
  Object.assign(SIZE_WORDS, en.SIZES);
}
const wordsOf = (f: FoodRef) => (isEnglish() ? [...f.words, ...(en.FOOD_WORDS[f.id] ?? [])] : f.words);
const unitName = (u: string) => (isEnglish() ? (en.UNITS[u] ?? u) : u);
/** "de", y también "of" en inglés. */
const isOf = (w: string | undefined) => w === 'de' || (w === 'of' && isEnglish());

export interface UserFood {
  id: number;
  name: string;
  portion: string;
  proteinG: number;
  kcal?: number;
}

export interface EstItem {
  /** Id de referencia (`ref:pechuga`) o alimento propio (`tuyo:12`). */
  key: string;
  name: string;
  portion: string;
  unit: [string, string];
  qty: number;
  pUnit: number;
  kcalUnit?: number;
  src: FoodSrc | 'tuyo';
  kind: FoodKind;
  veg: boolean;
  mixed: boolean;
}

export interface Estimate {
  items: EstItem[];
  /** Frases que no reconocí. */
  unknown: string[];
  proteinG: number;
  kcal: number;
  /** Todos los alimentos tienen kcal. */
  kcalComplete: boolean;
  /** Rango probable de proteína (las porciones caseras varían). */
  range: [number, number];
  veg: boolean;
}

interface Alias {
  tokens: string[];
  target: { ref: FoodRef } | { user: UserFood };
}

const plural = (w: string) =>
  isEnglish() && !/[aeiou]$/.test(w)
    ? w.endsWith('y')
      ? `${w.slice(0, -1)}ies`
      : `${w}s`
    : /[aeiou]$/.test(w)
      ? `${w}s`
      : w.endsWith('z')
        ? `${w.slice(0, -1)}ces`
        : `${w}es`;

function variants(tokens: string[]): string[][] {
  const out = [tokens];
  const last = tokens[tokens.length - 1];
  if (!last.endsWith('s') && /[a-z]$/.test(last)) out.push([...tokens.slice(0, -1), plural(last)]);
  if (tokens.length > 1 && !tokens[0].endsWith('s') && /[a-z]$/.test(tokens[0]))
    out.push([plural(tokens[0]), ...tokens.slice(1)]);
  return out;
}

function buildIndex(userFoods: UserFood[]) {
  const index = new Map<string, Alias[]>();
  const add = (tokens: string[], target: Alias['target']) => {
    if (!tokens.length) return;
    for (const v of variants(tokens)) {
      const list = index.get(v[0]) ?? [];
      list.push({ tokens: v, target });
      index.set(v[0], list);
    }
  };
  for (const ref of FOOD_REFS) for (const w of wordsOf(ref)) add(tokenize(w), { ref });
  for (const u of userFoods) {
    const t = tokenize(u.name).filter((x) => !SEPARATORS.has(x) || /^(con|y|with|and)$/.test(x));
    if (t.join(' ').length >= 3) add(t, { user: u });
  }
  // Más largo primero; a igual largo, lo tuyo gana.
  for (const list of index.values())
    list.sort(
      (a, b) =>
        b.tokens.length - a.tokens.length || ('user' in b.target ? 1 : 0) - ('user' in a.target ? 1 : 0),
    );
  return index;
}

function parseNumber(t: string): number | undefined {
  if (/^\d+\/\d+$/.test(t)) {
    const [a, b] = t.split('/').map(Number);
    return b ? a / b : undefined;
  }
  if (/^\d+(?:[.,]\d+)?$/.test(t)) return Number(t.replace(',', '.'));
  return NUMBER_WORDS[t];
}

function itemOf(target: Alias['target'], qty: number): EstItem {
  if ('user' in target) {
    const u = target.user;
    return {
      key: `tuyo:${u.id}`,
      name: u.name,
      portion: u.portion,
      unit: ['porción', 'porciones'],
      qty,
      pUnit: u.proteinG,
      kcalUnit: u.kcal,
      src: 'tuyo',
      kind: 'proteina',
      veg: false,
      mixed: false,
    };
  }
  const f = target.ref;
  const v = perUnit(f);
  return {
    key: `ref:${f.id}`,
    name: f.name,
    portion: f.portion,
    unit: [unitName(f.unit[0]), unitName(f.unit[1])],
    qty,
    pUnit: v.p,
    kcalUnit: v.kcal,
    src: f.src,
    kind: f.kind,
    veg: !!f.veg,
    mixed: !!f.mixed,
  };
}

const gramsOf = (target: Alias['target']) => ('ref' in target ? target.ref.g : 0);

export function estimateText(text: string, userFoods: UserFood[] = []): Estimate {
  const tokens = tokenize(text);
  const index = buildIndex(userFoods);
  const used = new Array<boolean>(tokens.length).fill(false);
  const found: EstItem[] = [];

  let i = 0;
  while (i < tokens.length) {
    const t = tokens[i];
    const cands = index.get(t);
    const hit = cands?.find(
      (a) =>
        a.tokens.every((x, k) => tokens[i + k] === x) &&
        // "2 tajadas de queso": "tajadas" es la medida, no el plátano.
        !(a.tokens.length === 1 && UNIT_WORDS.has(t) && isOf(tokens[i + 1])),
    );
    if (!hit) {
      i++;
      continue;
    }
    const end = i + hit.tokens.length;
    for (let k = i; k < end; k++) used[k] = true;

    // Cantidad hacia atrás: "2 tazas de", "media", "un par de", "1/2".
    let num: number | undefined;
    let size = 1;
    let grams: number | undefined;
    for (let k = i - 1, steps = 0; k >= 0 && steps < 4; k--, steps++) {
      const w = tokens[k];
      if (used[k] || SEPARATORS.has(w)) break;
      const n = parseNumber(w);
      if (n !== undefined) {
        if (GRAM_WORDS.has(tokens[k + 1] ?? '')) grams = n;
        else num = num === undefined ? n : num * n;
        used[k] = true;
        continue;
      }
      if (SIZE_WORDS[w] !== undefined) {
        size *= SIZE_WORDS[w];
        used[k] = true;
        continue;
      }
      if (UNIT_WORDS.has(w) || GRAM_WORDS.has(w) || isOf(w) || w === 'del') {
        used[k] = true;
        continue;
      }
      break;
    }
    // Hacia adelante: "grande", "200 g", "x3", "(3)".
    let k = end;
    for (let steps = 0; k < tokens.length && steps < 3; steps++) {
      const w = tokens[k];
      if (SIZE_WORDS[w] !== undefined) {
        size *= SIZE_WORDS[w];
        used[k++] = true;
        continue;
      }
      if (isOf(w) && parseNumber(tokens[k + 1] ?? '') !== undefined && GRAM_WORDS.has(tokens[k + 2] ?? '')) {
        grams = parseNumber(tokens[k + 1]);
        used[k] = used[k + 1] = used[k + 2] = true;
        k += 3;
        continue;
      }
      const n = parseNumber(w);
      if (n !== undefined && GRAM_WORDS.has(tokens[k + 1] ?? '')) {
        grams = n;
        used[k] = used[k + 1] = true;
        k += 2;
        continue;
      }
      if (w === 'x' && parseNumber(tokens[k + 1] ?? '') !== undefined) {
        num = parseNumber(tokens[k + 1]);
        used[k] = used[k + 1] = true;
        k += 2;
        continue;
      }
      if (w === '(' && parseNumber(tokens[k + 1] ?? '') !== undefined && tokens[k + 2] === ')') {
        num = parseNumber(tokens[k + 1]);
        used[k] = used[k + 1] = used[k + 2] = true;
        k += 3;
        continue;
      }
      break;
    }
    const g = gramsOf(hit.target);
    let qty = (num ?? 1) * size;
    if (grams !== undefined && g > 0) qty = (grams / g) * size;
    found.push(itemOf(hit.target, Math.round(qty * 100) / 100));
    i = Math.max(end, k);
  }

  // Lo que no reconocí, agrupado por tramos.
  const unknown: string[] = [];
  let cur: string[] = [];
  const flush = () => {
    if (cur.length) unknown.push(cur.join(' '));
    cur = [];
  };
  tokens.forEach((t, k) => {
    const quiet =
      used[k] ||
      SEPARATORS.has(t) ||
      QUIET.has(t) ||
      UNIT_WORDS.has(t) ||
      GRAM_WORDS.has(t) ||
      SIZE_WORDS[t] !== undefined ||
      parseNumber(t) !== undefined;
    if (quiet) flush();
    else cur.push(t);
  });
  flush();

  // Mismo alimento dos veces: se suma.
  const items: EstItem[] = [];
  for (const it of found) {
    const prev = items.find((x) => x.key === it.key);
    if (prev) prev.qty = Math.round((prev.qty + it.qty) * 100) / 100;
    else items.push(it);
  }
  return summarize(items, unknown);
}

/** Recalcula totales y rango (después de cambiar cantidades a mano). */
export function summarize(items: EstItem[], unknown: string[] = []): Estimate {
  const live = items.filter((x) => x.qty > 0);
  const proteinG = live.reduce((a, x) => a + x.pUnit * x.qty, 0);
  const kcal = live.reduce((a, x) => a + (x.kcalUnit ?? 0) * x.qty, 0);
  const spread = (x: EstItem) => (x.src === 'tuyo' ? 0.1 : x.mixed ? 0.35 : 0.25);
  const lo = live.reduce((a, x) => a + x.pUnit * x.qty * (1 - spread(x)), 0);
  const hi = live.reduce((a, x) => a + x.pUnit * x.qty * (1 + spread(x)), 0);
  return {
    items,
    unknown,
    proteinG: Math.round(proteinG),
    kcal: Math.round(kcal),
    kcalComplete: live.every((x) => x.kcalUnit !== undefined),
    range: [Math.round(lo), Math.round(hi)],
    veg: live.some((x) => x.veg),
  };
}

/** Busca alimentos de referencia o propios por nombre (para agregar uno a mano). */
export function searchFoods(q: string, userFoods: UserFood[] = [], limit = 8): EstItem[] {
  const nq = norm(q).trim();
  if (nq.length < 2) return [];
  const out: EstItem[] = [];
  for (const u of userFoods) if (norm(u.name).includes(nq)) out.push(itemOf({ user: u }, 1));
  for (const f of FOOD_REFS)
    if (norm(f.name).includes(nq) || wordsOf(f).some((w) => w.includes(nq))) out.push(itemOf({ ref: f }, 1));
  return out.slice(0, limit);
}

/** Texto de cantidad: "2 huevos", "½ taza", "1.5 porciones". */
export function qtyText(it: Pick<EstItem, 'qty' | 'unit'>): string {
  const q = it.qty;
  const whole = Math.floor(q);
  const frac = Math.round((q - whole) * 100) / 100;
  const n =
    frac === 0.5 || frac === 0.25
      ? `${whole || ''}${frac === 0.5 ? '½' : '¼'}`
      : q.toLocaleString('es-CO', { maximumFractionDigits: 2 });
  return `${n} ${q > 1 ? it.unit[1] : it.unit[0]}`;
}

/** Ideas para completar la proteína del día con alimentos comunes (valores de las mismas referencias). */
export function proteinIdeas(missing: number, max = 3): { text: string; p: number }[] {
  if (!(missing > 5)) return [];
  const ref = (id: string) => FOOD_REFS.find((f) => f.id === id)!;
  const p = (id: string, q = 1) => perUnit(ref(id)).p * q;
  const combos: { text: string; p: number }[] = [
    { text: '1 vaso de yogur griego', p: p('griego') },
    { text: '1 lata de atún', p: p('atun') },
    { text: '1 batido de proteína con 1 vaso de leche', p: p('whey') + p('leche') },
    { text: '3 huevos', p: p('huevo', 3) },
    { text: '1 vaso de leche y 2 tajadas de queso', p: p('leche') + p('queso', 2) },
    { text: '1 porción de pechuga', p: p('pechuga') },
    { text: '1 taza de lentejas o fríjoles', p: p('lenteja') },
    { text: '1 vaso de leche', p: p('leche') },
    { text: '2 huevos', p: p('huevo', 2) },
  ];
  return combos
    .map((c) => ({ text: c.text, p: Math.round(c.p) }))
    .filter((c) => c.p >= Math.min(missing, 40) * 0.7)
    .sort((a, b) => Math.abs(a.p - missing) - Math.abs(b.p - missing))
    .slice(0, max);
}

/** Rearma los alimentos guardados de un plato (para corregirlo después). */
export function rebuildItems(saved: { key: string; qty: number }[], userFoods: UserFood[] = []): EstItem[] {
  const out: EstItem[] = [];
  for (const s of saved) {
    const [kind, id] = s.key.split(':');
    if (kind === 'ref') {
      const ref = FOOD_REFS.find((f) => f.id === id);
      if (ref) out.push(itemOf({ ref }, s.qty));
    } else if (kind === 'tuyo') {
      const u = userFoods.find((f) => String(f.id) === id);
      if (u) out.push(itemOf({ user: u }, s.qty));
    }
  }
  return out;
}
