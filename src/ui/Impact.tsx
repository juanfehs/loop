import { useState } from 'react';
import { impactLevel, ranked, STUDIES, type Impact, type ImpactLevel } from '../domain/studies';
import { MUSCLE_NAMES } from '../domain/training';
import { levelColor } from './BodyMap';
import { Body3D } from './body3d/Body3D';
import { Icon, Info } from './ui';

const LEVEL: Record<ImpactLevel, string> = { alto: 'Alto', medio: 'Medio', bajo: 'Bajo' };

function About() {
  return (
    <Info label="De dónde sale el impacto">
      <p>
        <b>Impacto</b>: cuánto trabaja cada músculo. El orden sigue a los estudios que ves al pie; repartirlo
        en alto, medio y bajo es de Loop.
      </p>
      <p>
        La mayoría pone electrodos en la piel y mide cuánto se <b>activa</b> el músculo. Eso no dice cuánto
        crece, y casi siempre son pocas personas entrenadas.
      </p>
      <p>
        Cuando dice <b>criterio de Loop</b>, no encontramos un estudio que lo mida así. En los ejercicios, las
        series se siguen contando igual que antes.
      </p>
    </Info>
  );
}

/** El cuerpo con el impacto de un ejercicio o un deporte, la lista y de dónde sale. */
function Body({ impact }: { impact: Impact }) {
  const rows = ranked(impact.load);
  return (
    <>
      <Body3D
        levels={Object.fromEntries(rows.map(([m, w]) => [m, w * 4]))}
        palette="stim"
        label=""
        names={MUSCLE_NAMES}
        className="h-[264px] w-full"
      />
      <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
        {rows.map(([m, w]) => (
          <li key={m} className="text-sm">
            <span className="flex items-baseline justify-between gap-1">
              <span className="min-w-0 truncate tracking-tight">{MUSCLE_NAMES[m] ?? m}</span>{' '}
              <span className="text-xs text-muted">{LEVEL[impactLevel(w)]}</span>
            </span>
            <span className="mt-1.5 block h-1 rounded-full bg-raised" aria-hidden>
              <span
                className="block h-full rounded-full"
                style={{ width: `${w * 100}%`, background: levelColor('stim', w * 4) }}
              />
            </span>
          </li>
        ))}
      </ul>
      {impact.text && <p className="mt-4 text-[15px] leading-relaxed">{impact.text}</p>}
      {impact.studies.length ? (
        <p className="mt-1 flex flex-wrap items-center gap-x-4 text-sm text-muted">
          {impact.studies.map((id) => {
            const s = STUDIES[id];
            return (
              <a
                key={id}
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[44px] items-center underline decoration-line underline-offset-4"
              >
                {s.who}, {s.year}
              </a>
            );
          })}
        </p>
      ) : (
        <p className="mt-4 text-sm text-muted">Criterio de Loop: no encontramos un estudio que lo mida.</p>
      )}
    </>
  );
}

export function ImpactView({ impact, className = '' }: { impact: Impact | null; className?: string }) {
  if (!impact) return null;
  return (
    <section className={`card ${className}`} aria-label="Impacto por músculo">
      <div className="mb-1 flex items-center justify-between">
        <h2 className="metric-label">Impacto por músculo</h2>
        <span className="-mr-2 -mt-2">
          <About />
        </span>
      </div>
      <Body impact={impact} />
    </section>
  );
}

/** Lo mismo, plegado en una línea con los tres que más trabaja. El cuerpo solo se dibuja al abrirlo. */
export function ImpactFold({ impact }: { impact: Impact | null }) {
  const [open, setOpen] = useState(false);
  if (!impact) return null;
  const top = ranked(impact.load)
    .slice(0, 3)
    .map(([m]) => MUSCLE_NAMES[m] ?? m);
  return (
    <section className="rounded-2xl bg-raised px-4" aria-label="Impacto por músculo">
      <button
        className="flex min-h-[60px] w-full items-center gap-3 py-2.5 text-left"
        aria-expanded={open}
        onClick={() => setOpen((x) => !x)}
      >
        <span className="min-w-0 flex-1">
          <span className="block text-sm text-muted">Lo que más trabaja</span>{' '}
          <span className="block text-[17px] leading-snug">{top.join(', ')}</span>
        </span>
        <Icon
          name="next"
          size={18}
          className={`text-muted transition-transform ${open ? 'rotate-90' : ''}`}
        />
      </button>
      {open && (
        <div className="relative pb-4">
          <span className="absolute -right-2 top-0 z-10">
            <About />
          </span>
          <Body impact={impact} />
        </div>
      )}
    </section>
  );
}
