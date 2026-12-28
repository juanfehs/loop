import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { transformSync } from '@babel/core';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { i18nPlugin, inScope, lookupIn } from '../../scripts/i18n-babel.mjs';
import dictionary from './en.json';

/**
 * Un valor que la app guarda o compara ("aceptada", "barra", "foto") nunca cambia con el idioma: con la app en
 * inglés se guardaría otra cosa y no se reconocería después. Lo dicen los tipos: donde se espera un valor de una
 * lista cerrada, no hay un texto.
 */
const root = path.resolve(__dirname, '../..');
const src = path.join(root, 'src');
const lookup = lookupIn(dictionary as Record<string, string>);
const at = (file: string, line: number | undefined, key: string) => `${path.basename(file)}:${line} ${key}`;

/** Lo que de verdad se traduce al compilar. */
const translated = new Set<string>();
for (const f of (readdirSync(src, { recursive: true }) as string[]).filter((x) => /\.tsx?$/.test(x))) {
  const filename = path.join(src, f);
  if (!inScope(filename)) continue;
  transformSync(readFileSync(filename, 'utf8'), {
    filename,
    babelrc: false,
    configFile: false,
    code: false,
    parserOpts: { plugins: ['typescript', ...(f.endsWith('x') ? (['jsx'] as const) : [])] },
    plugins: [
      [
        i18nPlugin,
        {
          lookup: () => undefined,
          runtime: 'x',
          collect: (x: { key: string; file: string; technical: boolean; line?: number }) => {
            if (!x.technical && lookup(x.key, path.basename(x.file)))
              translated.add(at(x.file, x.line, x.key));
          },
        },
      ],
    ],
  });
}

const config = ts.parseJsonConfigFileContent(
  ts.readConfigFile(path.join(root, 'tsconfig.json'), ts.sys.readFile).config,
  ts.sys,
  root,
);
const program = ts.createProgram(config.fileNames, { ...config.options, noEmit: true });
const checker = program.getTypeChecker();

/** Una lista cerrada de valores: 'a' | 'b', sin `string`. */
function closed(type: ts.Type | undefined) {
  if (!type) return false;
  const all = type.isUnion() ? type.types : [type];
  return all.some((t) => t.isStringLiteral()) && !all.some((t) => t.flags & ts.TypeFlags.String);
}

const values: string[] = [];
const compared = new Set<string>();
const shared: { where: string; key: string }[] = [];
for (const file of program.getSourceFiles()) {
  if (!inScope(file.fileName)) continue;
  const visit = (n: ts.Node) => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) {
      const p = n.parent;
      if (
        ts.isLiteralTypeNode(p) ||
        ts.isCaseClause(p) ||
        (ts.isBinaryExpression(p) && /^[!=]==?$/.test(p.operatorToken.getText()))
      )
        compared.add(n.text);
      const where = at(file.fileName, file.getLineAndCharacterOfPosition(n.getStart()).line + 1, n.text);
      if (translated.has(where)) {
        if (closed(checker.getContextualType(n))) values.push(where);
        // Una entrada con el nombre del archivo ya dice que ahí es un texto.
        if (!lookup(n.text, path.basename(file.fileName))?.includes('§')) shared.push({ where, key: n.text });
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(file);
}

describe('lo que la app guarda o compara no cambia con el idioma', () => {
  it('encuentra los textos', () => expect(translated.size).toBeGreaterThan(2500));
  it('no traduce un valor de una lista cerrada', () => expect(values).toEqual([]));
  it('no traduce algo que se compara en otra parte', () =>
    expect(shared.filter((x) => compared.has(x.key)).map((x) => x.where)).toEqual([]));
});
