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
    <Link to="/analisis" className="text-link max-w-full gap-1">
      <span className="truncate">{f.title}</span>
      <Icon name="next" size={16} className="shrink-0" />
    </Link>
  );
}
