/**
 * Movimiento. Reglas de Loop: que explique algo (de dónde viene, qué cambió), que dure poco y que solo
 * mueva transform y opacity, que el teléfono dibuja sin esfuerzo. Con "Reducir movimiento" no hay nada.
 */
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const EASE = 'cubic-bezier(0.2, 0, 0, 1)';
const ON = ['aria-checked', 'aria-selected', 'aria-pressed'];

/**
 * En un control de opciones, la marca se desliza de la opción vieja a la nueva. Vale para todos los
 * `.segmented` sin tocarlos: mira qué opción dejó de estar elegida y cuál lo está ahora.
 */
export function slideThumbs(root: HTMLElement = document.body) {
  const o = new MutationObserver((ms) => {
    if (still()) return;
    const from = new Map<Element, Element>();
    const to = new Map<Element, Element>();
    for (const m of ms) {
      const el = m.target as HTMLElement;
      const box = el.parentElement;
      if (!box?.classList.contains('segmented')) continue;
      const on = el.getAttribute(m.attributeName!) === 'true';
      if (on) to.set(box, el);
      else if (m.oldValue === 'true') from.set(box, el);
    }
    for (const [box, el] of to) {
      const old = from.get(box);
      if (!old || old === el) continue;
      const a = old.getBoundingClientRect();
      const b = el.getBoundingClientRect();
      if (!b.width) continue;
      el.animate(
        [
          { transform: `translateX(${a.left - b.left}px) scaleX(${a.width / b.width})` },
          { transform: 'none' },
        ],
        { duration: 280, easing: EASE, pseudoElement: '::before' },
      );
    }
  });
  o.observe(root, { subtree: true, attributes: true, attributeFilter: ON, attributeOldValue: true });
  return () => o.disconnect();
}
