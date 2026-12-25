import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** El repositorio es público: ningún archivo versionado puede traer datos de una persona ni claves. */
const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);

const ALLOWED = new Set(['public/programa_plantilla.json', 'src/data/fixtures/historial_ejemplo.json']);
const PERSONAL = [
  /(^|\/)(programa|historial)_[^/]*\.json$/i,
  /(^|\/)loop-(programa|export|respaldo)[^/]*\.(json|csv)$/i,
  /\.(enc|sops|key)$/i,
  /age-key/i,
  /(^|\/)\.env(\.|$)/,
];
const SECRETS = [
  /AGE-SECRET-KEY-(PQ-)?1[A-Z0-9]{20}/,
  /\bgh[pousr]_[A-Za-z0-9]{30}/,
  /\bgithub_pat_[A-Za-z0-9_]{30}/,
  /\bsk-ant-[A-Za-z0-9_-]{20}/,
  /\bsb_secret_[A-Za-z0-9_-]{10}/,
  /\bsbp_[a-z0-9]{20}/,
  // La dirección de una base con su contraseña, salvo la de pruebas local.
  /postgres(ql)?:\/\/[^\s:/]+:(?!postgres@(127\.0\.0\.1|localhost))[^\s@[<$]+@/,
];
const TEXT = /\.(ts|tsx|js|mjs|cjs|json|md|yml|yaml|html|css|sh|txt|svg|sql|toml)$/;

describe('repositorio público', () => {
  it('no incluye programas, historiales, respaldos ni archivos de claves', () => {
    const bad = files.filter((f) => !ALLOWED.has(f) && PERSONAL.some((r) => r.test(f)));
    expect(bad).toEqual([]);
  });

  it('no contiene claves ni tokens', () => {
    const bad = files.filter((f) => {
      if (!TEXT.test(f)) return false;
      let text: string;
      try {
        text = readFileSync(f, 'utf8');
      } catch {
        return false; // borrado en el árbol de trabajo
      }
      return SECRETS.some((r) => r.test(text));
    });
    expect(bad).toEqual([]);
  });
});
