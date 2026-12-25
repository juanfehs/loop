import { Fragment, type ReactNode } from 'react';

/**
 * Renderizador mínimo de markdown para la guía: títulos, párrafos, listas,
 * tablas, citas (cajas), negrita, cursiva, código y enlaces. Produce elementos
 * React (nunca innerHTML), así que no hay riesgo de inyección.
 */
export function inline(text: string, key = 'i'): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*([^*]+)\*\*|\*([^*]+)\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let n = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const k = `${key}-${n++}`;
    if (m[2] !== undefined) out.push(<strong key={k}>{inline(m[2], k)}</strong>);
    else if (m[3] !== undefined) out.push(<em key={k}>{inline(m[3], k)}</em>);
    else if (m[4] !== undefined) out.push(<code key={k}>{m[4]}</code>);
    else if (m[5] !== undefined) {
      const href = m[6];
      const safe = /^(https:|#)/.test(href);
      out.push(
        safe ? (
          <a
            key={k}
            href={href}
            target={href.startsWith('#') ? undefined : '_blank'}
            rel="noopener noreferrer"
          >
            {inline(m[5], k)}
          </a>
        ) : (
          <Fragment key={k}>{m[5]}</Fragment>
        ),
      );
    }
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const cells = (row: string) =>
  row
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => c.trim());

export function blocks(md: string): ReactNode[] {
  const lines = md.replace(/\r/g, '').split('\n');
  const out: ReactNode[] = [];
  let i = 0;
  let k = 0;
  while (i < lines.length) {
    const l = lines[i];
    const key = `b${k++}`;
    if (!l.trim()) {
      i++;
      continue;
    }
    const h = l.match(/^(#{1,3}) (.*)$/);
    if (h) {
      // La página ya tiene su h1: el título del texto es un h2 que se ve igual de grande.
      const Tag = h[1].length === 3 ? 'h3' : 'h2';
      out.push(
        <Tag key={key} className={h[1].length === 1 ? 'guide-title' : undefined}>
          {inline(h[2], key)}
        </Tag>,
      );
      i++;
      continue;
    }
    if (l.startsWith('>')) {
      const inner: string[] = [];
      while (i < lines.length && lines[i].startsWith('>')) inner.push(lines[i++].replace(/^> ?/, ''));
      out.push(<blockquote key={key}>{blocks(inner.join('\n'))}</blockquote>);
      continue;
    }
    if (l.startsWith('|')) {
      const rows: string[] = [];
      while (i < lines.length && lines[i].startsWith('|')) rows.push(lines[i++]);
      const head = cells(rows[0]);
      const body = rows.slice(rows[1] && /^\|?\s*-/.test(rows[1]) ? 2 : 1).map(cells);
      out.push(
        <div
          key={key}
          className="-mx-4 overflow-x-auto px-4"
          tabIndex={0}
          role="region"
          aria-label="Tabla (desliza para ver más)"
        >
          <table>
            <thead>
              <tr>
                {head.map((c, j) => (
                  <th key={j}>{inline(c, `${key}h${j}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {body.map((r, ri) => (
                <tr key={ri}>
                  {r.map((c, j) => (
                    <td key={j}>{inline(c, `${key}r${ri}c${j}`)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (/^(- |\d+\. )/.test(l)) {
      const ordered = /^\d+\. /.test(l);
      const items: string[] = [];
      while (i < lines.length && /^(- |\d+\. )/.test(lines[i]))
        items.push(lines[i++].replace(/^(- |\d+\. )/, ''));
      const List = ordered ? 'ol' : 'ul';
      out.push(
        <List key={key}>
          {items.map((it, j) => (
            <li key={j}>{inline(it, `${key}l${j}`)}</li>
          ))}
        </List>,
      );
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,3} |>|\||- |\d+\. )/.test(lines[i]))
      para.push(lines[i++]);
    out.push(<p key={key}>{inline(para.join(' '), key)}</p>);
  }
  return out;
}

export function Markdown({ source }: { source: string }) {
  return <div className="prose-guide">{blocks(source)}</div>;
}
