import { Link } from 'react-router-dom';
import { Icon } from '../../ui/ui';
import { useAnalysis } from './useAnalysis';

/** En Hoy, una sola línea del analista: lo más importante que ve ahora. */
export function AnalysisPeek() {
  const a = useAnalysis()?.analysis;
  const f = a?.top[0];
  // Sin ninguna serie todavía no hay nada útil que decir aquí.
  if (!f || !a.counts.sets) return null;
  return (
    <Link to="/analisis" className="foot-link">
      <span className="line-clamp-2 min-w-0 flex-1">{f.title}</span>
      <Icon name="next" size={18} className="shrink-0 text-muted" />
    </Link>
  );
}
