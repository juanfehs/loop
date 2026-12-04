import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Regla de zonas seguras: una clase `pt-safe*`/`pt-chrome*` no puede ir junto a `pt-*`/`py-*`/`p-*`
 * en el mismo elemento (la última gana y se pierde la zona segura), y lo mismo abajo con `pb-safe*`/`pb-float`.
 * Además, el código nunca usa env(safe-area-*) directo ni fija 62/34 px: todo pasa por --sat/--sab.
 */
const ROOT = fileURLToPath(new URL('.', import.meta.url));

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(tsx|ts)$/.test(f) && !/\.test\.ts$/.test(f) ? [p] : [];
  });
}

const CLASS_ATTR = /className=(?:"([^"]*)"|\{`([^`]*)`\}|\{'([^']*)'\})/g;

export function conflicts(cls: string): string[] {
  const t = cls.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  const top = t.some((c) => /^(pt-safe|pt-chrome)/.test(c));
  const bottom = t.some((c) => /^(pb-safe|pb-float)/.test(c));
  if (top) out.push(...t.filter((c) => /^(pt|py|p)-(?!safe|chrome)/.test(c)));
  if (bottom) out.push(...t.filter((c) => /^(pb|py|p)-(?!safe|float)/.test(c)));
  return out;
}

describe('zonas seguras', () => {
  it('detecta los conflictos de la regla', () => {
    expect(conflicts('pt-safe pt-4')).toEqual(['pt-4']);
    expect(conflicts('pb-safe-4 py-2')).toEqual(['py-2']);
    expect(conflicts('pt-chrome px-4 pb-10')).toEqual([]);
    expect(conflicts('pb-float px-3')).toEqual([]);
  });

  it('ningún elemento mezcla una clase de zona segura con padding del mismo lado', () => {
    const bad: string[] = [];
    for (const f of files(ROOT)) {
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(CLASS_ATTR)) {
        const c = conflicts((m[1] ?? m[2] ?? m[3]).replace(/\$\{[^}]*\}/g, ' '));
        if (c.length) bad.push(`${f.slice(ROOT.length)}: ${c.join(' ')} en "${m[0]}"`);
      }
    }
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('el código usa --sat/--sab, nunca env(safe-area) directo ni 62/34 px fijos', () => {
    const bad: string[] = [];
    for (const f of files(ROOT)) {
      if (/sim\.ts$/.test(f)) continue; // el simulador (solo dev/pruebas) define las medidas
      const src = readFileSync(f, 'utf8');
      if (/env\(safe-area/.test(src) && !/Extras\.tsx$/.test(f)) bad.push(`${f}: env(safe-area-…) directo`);
    }
    const css = readFileSync(join(ROOT, 'index.css'), 'utf8');
    const envUses = css.match(/env\(safe-area-inset-[a-z]+/g) ?? [];
    expect(envUses).toHaveLength(4); // solo en la definición de --sat/--sab/--sal/--sar
    const fixed = css.replace(/html\.sim-iphone17pro\s*\{[^}]*\}/g, '').match(/--sa[tb]:\s*(62|34)px/g);
    expect(fixed).toBeNull();
    expect(bad, bad.join('\n')).toEqual([]);
  });
});
