import { TONE_LABEL, type Tone } from '../../domain/analysis';

const TONE_CLS: Record<Tone, string> = {
  bien: 'text-ok',
  atento: 'text-warn',
  ajuste: 'text-accent-text',
  dato: 'text-muted',
};

/** Tono de un hallazgo: siempre con palabra, el color solo acompaña. */
export function ToneTag({ tone }: { tone: Tone }) {
  return (
    <span
      className={`inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider ${TONE_CLS[tone]}`}
    >
      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />
      {TONE_LABEL[tone]}
    </span>
  );
}
