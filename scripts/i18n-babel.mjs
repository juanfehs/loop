/**
 * Language at compile time. The source stays in Spanish; every text that has an entry in src/i18n/en becomes
 * a call to `t`, which returns the Spanish or the English one. A sentence with values or elements inside is
 * one entry ("Serie {0} de {1}"), so English can order it its own way.
 */
import path from 'node:path';

const SKIP_FILES = /[\\/](i18n|fixtures)[\\/]|\.test\.|anatomy\.ts$|body3d[\\/]engine\.ts$|demo\.ts$/;
/** Attributes that are never read by a person. */
const SKIP_ATTRS = new Set(
  'className id type role name to href htmlFor key src rel target icon palette inputMode autoComplete accept d viewBox fill stroke style'.split(
    ' ',
  ),
);
const SKIP_CALLS = new Set(
  'getItem setItem removeItem where equals querySelector getElementById addEventListener removeEventListener matchMedia startsWith endsWith includes indexOf split enum literal getPropertyValue getContext setAttribute'.split(
    ' ',
  ),
);

export const inScope = (file) => /[\\/]src[\\/]/.test(file) && !SKIP_FILES.test(file);

/** Stored or compared: equipment ("barra", "tu máquina") is translated when shown; `words` is what people type. */
const SKIP_PROPS = new Set(['equipment', 'words']);

/**
 * The entry for a text: the one for that file first (`dates.ts§may`), then the shared one. A single word in
 * lower case may be a value the code stores or compares ("barra", "aceptada", "foto"), so it is translated
 * only where the dictionary names the file. src/i18n/values.test.ts checks the rest with the types.
 */
export const lookupIn = (dict) => (key, file) => {
  const own = `${file}§${key}`;
  if (own in dict) return own;
  return key in dict && !/^\p{Ll}+$/u.test(key) ? key : undefined;
};

/** The text of JSX children, trimmed the way React does it. */
function clean(raw) {
  const lines = raw.split(/\r\n|\n|\r/);
  let last = 0;
  lines.forEach((l, i) => {
    if (/[^ \t]/.test(l)) last = i;
  });
  let out = '';
  lines.forEach((l, i) => {
    let x = l.replace(/\t/g, ' ');
    if (i !== 0) x = x.replace(/^ +/, '');
    if (i !== lines.length - 1) x = x.replace(/ +$/, '');
    if (x) out += i !== last ? `${x} ` : x;
  });
  return out;
}

/** `lookup(key, file)`: the dictionary entry to use, or undefined to leave the text as it is. */
export function i18nPlugin({ types: T }, { lookup, runtime, collect }) {
  const letters = /[A-Za-zÁÉÍÓÚÑáéíóúñ]/;
  const use = (state, name) => {
    state.used ??= {};
    return T.cloneNode((state.used[name] ??= state.prog.scope.generateUidIdentifier(name)));
  };
  /** Where a string is a value for the program, not a text. */
  const technical = (p) => {
    const { parent, parentPath, key, listKey } = p;
    if (
      T.isImportDeclaration(parent) ||
      T.isExportNamedDeclaration(parent) ||
      T.isExportAllDeclaration(parent)
    )
      return true;
    if (
      parent.type.startsWith('TS') &&
      !T.isTSAsExpression(parent) &&
      !T.isTSNonNullExpression(parent) &&
      !T.isTSSatisfiesExpression(parent)
    )
      return true;
    if ((T.isObjectProperty(parent) || T.isObjectMethod(parent)) && key === 'key' && !parent.computed)
      return true;
    if (T.isObjectProperty(parent) && T.isIdentifier(parent.key) && SKIP_PROPS.has(parent.key.name))
      return true;
    if (T.isMemberExpression(parent) || T.isOptionalMemberExpression(parent)) return key === 'property';
    if (T.isBinaryExpression(parent) && /^[!=]==?$|^in$/.test(parent.operator)) return true;
    if (T.isSwitchCase(parent) && key === 'test') return true;
    if (T.isJSXAttribute(parent))
      return SKIP_ATTRS.has(parent.name.name) || String(parent.name.name).startsWith('data-');
    if (T.isTaggedTemplateExpression(parent)) return true;
    if (listKey === 'arguments') {
      const c = parent.callee;
      const n = T.isIdentifier(c)
        ? c.name
        : T.isMemberExpression(c) && T.isIdentifier(c.property)
          ? c.property.name
          : '';
      return SKIP_CALLS.has(n) || T.isImport(c);
    }
    // `x ? 'tu máquina' : 'tu ejercicio'` is what its place is.
    if (
      T.isArrayExpression(parent) ||
      T.isLogicalExpression(parent) ||
      (T.isConditionalExpression(parent) && key !== 'test') ||
      (T.isJSXExpressionContainer(parent) && T.isJSXAttribute(parentPath.parent))
    )
      return technical(parentPath);
    return false;
  };
  const seen = (state, key, p, kind) =>
    collect?.({
      key,
      file: state.file.opts.filename,
      kind,
      technical: kind !== 'jsx' && technical(p),
      line: p.node.loc?.start.line,
    });

  const text = (p, state, key, values) => {
    if (!letters.test(key.replace(/\{\d+\}/g, ''))) return;
    if (p.node._i18n) return;
    seen(state, key, p, 'text');
    if (technical(p)) return;
    const id = lookup(key, path.basename(state.file.opts.filename));
    if (!id) return;
    const lit = T.stringLiteral(id);
    lit._i18n = true;
    const call = T.callExpression(use(state, 't'), [lit, ...values]);
    if (T.isJSXAttribute(p.parent)) p.replaceWith(T.jsxExpressionContainer(call));
    else p.replaceWith(call);
  };

  const children = (p, state) => {
    const { node } = p;
    if (node._i18n) return;
    node._i18n = true;
    let key = '';
    const values = [];
    let own = false;
    for (const c of node.children) {
      if (T.isJSXText(c)) {
        const x = clean(c.value);
        if (letters.test(x)) own = true;
        key += x;
      } else if (T.isJSXExpressionContainer(c)) {
        if (T.isJSXEmptyExpression(c.expression)) continue;
        if (T.isStringLiteral(c.expression) && !letters.test(c.expression.value)) key += c.expression.value;
        else {
          key += `{${values.length}}`;
          values.push(c.expression);
        }
      } else if (T.isJSXSpreadChild(c)) return;
      else {
        key += `{${values.length}}`;
        values.push(c);
      }
    }
    if (!own) return;
    seen(state, key, p, 'jsx');
    const id = lookup(key, path.basename(state.file.opts.filename));
    if (!id) return;
    const lit = T.stringLiteral(id);
    lit._i18n = true;
    node.children = [
      T.jsxExpressionContainer(T.callExpression(use(state, values.length ? 'tx' : 't'), [lit, ...values])),
    ];
    p.requeue();
  };

  return {
    name: 'loop-i18n',
    visitor: {
      Program: {
        enter(p, state) {
          state.off = !inScope(state.file.opts.filename ?? '');
          state.prog = p;
          if (state.off) return;
          // Before React turns JSX into calls.
          p.traverse({
            JSXElement: (q) => children(q, state),
            JSXFragment: (q) => children(q, state),
            StringLiteral: (q) => text(q, state, q.node.value, []),
            TemplateLiteral: (q) => {
              let key = '';
              q.node.quasis.forEach(
                (x, i) => (key += x.value.cooked + (i < q.node.expressions.length ? `{${i}}` : '')),
              );
              text(q, state, key, q.node.expressions);
            },
          });
          if (!state.used) return;
          p.unshiftContainer(
            'body',
            T.importDeclaration(
              Object.entries(state.used).map(([n, id]) =>
                T.importSpecifier(T.cloneNode(id), T.identifier(n)),
              ),
              T.stringLiteral(runtime),
            ),
          );
        },
      },
    },
  };
}
