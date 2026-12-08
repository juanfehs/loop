import { Link } from 'react-router-dom';
import { Icon } from '../../ui/ui';
import { ToneTag } from './ToneTag';
import { findingKey, seenFindings, useAnalysis } from './useAnalysis';

/** En Hoy, una sola línea del analista: lo más importante que ve ahora. */
export function AnalysisPeek() {
  const res = useAnalysis();
  const f = res?.analysis.top[0];
  if (!f) return null;
  const seen = seenFindings();
  const fresh = seen.size > 0 && !seen.has(findingKey(f));
  const more = (res?.analysis.findings.length ?? 1) - 1;
  return (
    <Link to="/analisis" className="card flex items-center gap-3">
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="hud-label">Lo que veo</span>
          <ToneTag tone={f.tone} />
          {fresh && <span className="chip !min-h-0 px-2 py-0.5 text-[11px]">Nuevo</span>}
        </span>
        <span className="mt-1 block font-semibold leading-snug">{f.title}</span>
        <span className="block text-xs text-muted">
          {more > 0
            ? `Análisis completo: ${more} hallazgos más, tendencias y tu plan`
            : 'Ver análisis completo'}
        </span>
      </span>
      <Icon name="next" size={18} className="shrink-0 text-muted" />
    </Link>
  );
}
