import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { transformSync } from '@babel/core';
import { describe, expect, it } from 'vitest';
import { i18nPlugin, inScope, lookupIn } from '../../scripts/i18n-babel.mjs';
import dictionary from './en.json';

const en = dictionary as Record<string, string>;
const src = path.resolve(__dirname, '..');
const files = (readdirSync(src, { recursive: true }) as string[])
  .filter((f) => /\.tsx?$/.test(f))
  .map((f) => path.join(src, f))
  .filter(inScope);

interface Found {
  key: string;
  file: string;
  line?: number;
  technical: boolean;
}
const found: Found[] = [];
for (const filename of files)
  transformSync(readFileSync(filename, 'utf8'), {
    filename,
    babelrc: false,
    configFile: false,
    code: false,
    parserOpts: { plugins: ['typescript', ...(filename.endsWith('x') ? (['jsx'] as const) : [])] },
    plugins: [[i18nPlugin, { lookup: () => undefined, runtime: 'x', collect: (x: Found) => found.push(x) }]],
  });

const SPANISH =
  /[áéíóúñ¿¡«]|(?:^|[^\p{L}\d.#/-])(?:de|la|el|los|las|con|para|por|una?|tus?|que|sin|en|del|al|se|es|son|tu|ya|si|lo|sobre|más|entre|desde|hasta|cada|hoy|ayer)(?![\p{L}\d-])/iu;
/** Palabras que la app compara o reconoce, no textos. */
const VALUES = new Set([
  'command.ts',
  'estimate.ts',
  'foodref.ts',
  'people.ts',
  'changes.ts',
  'Language.tsx',
]);
const ID = /^[a-z]+(?:_[a-z0-9]+)+$|^https:|et al\., \d{4}$/;
const ALLOWED = new Set(['tus datos', 'sin datos', 'óptima', 'sueño', 'báscula', 'hoy', 'desde', 'es']);

const base = (f: string) => path.basename(f);

describe('todo lo que se lee está en los dos idiomas', () => {
  it('encuentra los textos', () => expect(found.length).toBeGreaterThan(3000));

  it('cada texto en español tiene su inglés', () => {
    const missing = found
      .filter(
        (x) =>
          !x.technical &&
          SPANISH.test(x.key) &&
          !VALUES.has(base(x.file)) &&
          !ALLOWED.has(x.key) &&
          !ID.test(x.key),
      )
      .filter((x) => !lookupIn(en)(x.key, base(x.file)))
      .map((x) => `${base(x.file)}:${x.line} ${x.key}`);
    expect(missing).toEqual([]);
  });

  it('el inglés conserva los valores de cada frase', () => {
    const slots = (s: string) => (s.match(/\{\d+\}/g) ?? []).sort().join();
    expect(Object.entries(en).filter(([k, v]) => slots(k) !== slots(v))).toEqual([]);
  });
});
