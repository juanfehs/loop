import { createElement, Fragment, type ReactNode } from 'react';

/**
 * Los dos idiomas de Loop.
 *
 * El código se escribe en español. Al compilar, `scripts/i18n-babel.mjs` cambia cada texto que tiene
 * traducción en `en.json` por una llamada a `t` (o a `tx`, si lleva elementos dentro). En español devuelven
 * el mismo texto; en inglés, su traducción. El diccionario se carga antes que la app (`lang.ts`).
 */
export type Lang = 'es' | 'en';
type Dict = Record<string, string>;

let lang: Lang = 'es';
let dict: Dict = {};
let loaded = false;

/** Entre el archivo y el texto, cuando una palabra se traduce distinto según dónde esté. */
const SCOPE = '§';
const source = (key: string) => key.slice(key.indexOf(SCOPE) + 1);

export const language = (): Lang => lang;
export const isEnglish = () => lang === 'en';

export function setDictionary(l: Lang, d: Dict) {
  lang = l;
  dict = d;
  loaded = Object.keys(d).length > 0;
  known = null;
  said.clear();
}

const template = (key: string) => (lang === 'en' ? (dict[key] ?? source(key)) : source(key));

export function t(key: string, ...values: unknown[]): string {
  const s = template(key);
  return values.length ? s.replace(/\{(\d+)\}/g, (_, i: string) => String(values[Number(i)])) : s;
}

/** Una frase con elementos dentro ("Sigue <b>así</b>"): cada idioma los pone en su orden. */
export function tx(key: string, ...values: ReactNode[]): ReactNode {
  const parts = template(key)
    .split(/\{(\d+)\}/)
    .map((p, i) => (i % 2 ? values[Number(p)] : p));
  return createElement(Fragment, null, ...parts);
}

/** Un nombre dentro de una frase: en inglés los días van con mayúscula. */
export const inSentence = (weekday: string) => (lang === 'en' ? weekday : weekday.toLowerCase());

/* ---------- Textos que ya están escritos en los datos ---------- */

interface Known {
  exact: Map<string, string>;
  /** Frases con valores ("Series de {0} repeticiones…"), para las rutinas que arma Loop. */
  shapes: { has: string; re: RegExp; to: string; order: number[] }[];
}
let known: Known | null = null;
const said = new Map<string, string>();

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function index(): Known {
  const exact = new Map<string, string>();
  const shapes: Known['shapes'] = [];
  for (const [key, en] of Object.entries(dict)) {
    if (key.includes(SCOPE)) continue;
    const [from, to] = lang === 'en' ? [key, en] : [en, key];
    if (!/\{\d+\}/.test(from)) {
      if (!exact.has(from)) exact.set(from, to);
      continue;
    }
    if (from.replace(/\{\d+\}/g, '').replace(/[^\p{L}]/gu, '').length < 8) continue;
    const parts = from.split(/\{(\d+)\}/);
    shapes.push({
      // Lo más largo que no cambia: descarta casi todas sin probar la expresión.
      has: parts.filter((_, i) => i % 2 === 0).sort((a, b) => b.length - a.length)[0],
      re: new RegExp(`^${parts.map((p, i) => (i % 2 ? '(.+?)' : escape(p))).join('')}$`, 's'),
      to,
      order: parts.filter((_, i) => i % 2).map(Number),
    });
  }
  // La frase más larga es la más precisa.
  shapes.sort((a, b) => b.re.source.length - a.re.source.length);
  return { exact, shapes };
}

/** Las palabras sueltas de una prescripción ("3×8/lado · peso corporal"). */
const WORDS: [string, string][] = [
  ['/lado', '/side'],
  ['carga por RIR', 'load by RIR'],
  ['peso corporal', 'bodyweight'],
  ['flexiones pliométricas', 'plyometric push-ups'],
  ['flexiones pliom.', 'plyo push-ups'],
  ['+lastre', '+weight'],
  ['máxima velocidad', 'max speed'],
  ['explosivo', 'explosive'],
  ['más pesado', 'heavier'],
  ['más lento', 'slower'],
  ['menos ayuda', 'less help'],
  ['rápido', 'fast'],
  ['lento', 'slow'],
];

/** Un texto de los datos (el programa, un ejercicio, una sugerencia guardada) en el idioma de la app. */
export function say(s: string): string {
  if (!s || !loaded) return s;
  const hit = said.get(s);
  if (hit !== undefined) return hit;
  known ??= index();
  let out = known.exact.get(s);
  if (out === undefined && /^\d+×/.test(s))
    out = WORDS.reduce((x, [es, en]) => (lang === 'en' ? x.replaceAll(es, en) : x.replaceAll(en, es)), s);
  if (out === undefined && /\p{L}{3}/u.test(s))
    for (const { has, re, to, order } of known.shapes) {
      const m = s.includes(has) && s.match(re);
      if (!m) continue;
      const v: string[] = [];
      order.forEach((n, i) => (v[n] = say(m[i + 1])));
      out = to.replace(/\{(\d+)\}/g, (_, n: string) => v[Number(n)] ?? '');
      break;
    }
  out ??= s;
  said.set(s, out);
  return out;
}
