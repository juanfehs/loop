import { useLayoutEffect, useRef, type ReactNode } from 'react';

/**
 * Cromo superior único, montado una vez en el layout y dueño de la zona segura de arriba:
 * - franja de vidrio detrás de la barra de estado y la Dynamic Island (alto = --sat), siempre visible;
 * - avisos (sesión en curso, actualización, instalación) apilados justo debajo, nunca dentro.
 * Mide su alto total y lo publica en --chrome-h: las páginas se desplazan con esa variable y
 * ninguna vuelve a sumar --sat por su cuenta.
 */
export function TopChrome({ children }: { children?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    const set = () =>
      root.style.setProperty('--chrome-h', `${Math.round(el.getBoundingClientRect().height)}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty('--chrome-h');
    };
  }, []);
  return (
    <div ref={ref} data-chrome className="pointer-events-none fixed inset-x-0 top-0 z-40">
      <div aria-hidden data-status-strip className="glass-bar" style={{ height: 'var(--sat)' }} />
      <div className="pointer-events-auto mx-auto max-w-xl space-y-2 px-3 empty:hidden [&:not(:empty)]:py-2">
        {children}
      </div>
    </div>
  );
}
