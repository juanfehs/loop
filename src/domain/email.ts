/** Lo justo para notar un error al escribirlo: vacío también vale. */
export const validEmail = (x: string) => !x.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(x.trim());
