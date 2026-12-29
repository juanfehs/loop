/**
 * Identity of a row across devices.
 *
 * The numeric `id` is only valid on one device: session 12 on the phone and session 12 on a tablet are
 * different workouts. New rows get a random `uid` when created. Rows from before that, and the ones every
 * device can create on its own (cycle 1 import, meal templates), get theirs from what does not change.
 */

type Row = Record<string, unknown>;

export function newUid(): string {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

const C2 = 'macrociclo-2';
const C1 = 'macrociclo-1';
const str = (v: unknown) => (v === undefined || v === null ? '' : String(v));

export const cycle1SessionUid = (week: number, day: string) => `session:${C1}:w${week}${day}`;
export const setUid = (sessionUid: string, s: { rowIndex: number; setIndex: number; exerciseId: string }) =>
  `set:${sessionUid}:${s.rowIndex}.${s.setIndex}:${s.exerciseId}`;
export const templateUid = (templateId: string) => `food:template:${templateId}`;

/** Identity computed from the row alone. Sets need their session: see `identify`. */
export function naturalKey(table: string, r: Row): string | undefined {
  switch (table) {
    case 'sessions': {
      const cycle = str(r.cycleId) || C2;
      // Imported sessions share an invented time (noon) that moves with the cycle's start.
      if (cycle === C1 && r.source && r.source !== 'registrado')
        return cycle1SessionUid(Number(r.week), str(r.day));
      return `session:${cycle}:${r.startedAt === undefined ? `${str(r.date)}${str(r.day)}` : str(r.startedAt)}`;
    }
    case 'foods':
      return r.templateId ? templateUid(str(r.templateId)) : `food:${str(r.createdAt)}:${str(r.name)}`;
    case 'foodEntries':
      return `meal:${str(r.date)}:${str(r.ts)}:${str(r.text)}`;
    case 'kickboxing':
      // The main sport keeps the identity it always had.
      return `sport:${str(r.date)}${r.sport ? `:${str(r.sport).toLowerCase()}` : ''}`;
    case 'calendarAdjustments':
      return `calendar:${str(r.createdAt)}:${str(r.kind)}`;
    case 'loadAdjustments':
      return `load:${str(r.createdAt)}:${str(r.exerciseId)}`;
    case 'suggestions':
      return `suggestion:${str(r.createdAt)}:${str(r.kind)}:${str(r.exerciseId)}:${str(r.week)}`;
    default:
      return undefined;
  }
}

/**
 * Identity of every row of a table, by numeric id. Rows that would share one (two equal meals at the same
 * time) are told apart by their order, which is the same on every device that has them.
 */
export function identify(
  table: string,
  rows: readonly Row[],
  sessionUids?: ReadonlyMap<number, string>,
): Map<number, string> {
  const out = new Map<number, string>();
  const taken = new Set<string>();
  for (const r of rows)
    if (typeof r.uid === 'string') {
      out.set(r.id as number, r.uid);
      taken.add(r.uid);
    }
  const pending = rows.filter((r) => typeof r.uid !== 'string');
  for (const r of [...pending].sort((a, b) => (a.id as number) - (b.id as number))) {
    const base =
      table === 'sets'
        ? setUid(sessionUids?.get(r.sessionId as number) ?? `lost-${str(r.sessionId)}`, r as never)
        : naturalKey(table, r);
    if (!base) continue;
    let uid = base;
    for (let n = 2; taken.has(uid); n++) uid = `${base}#${n}`;
    taken.add(uid);
    out.set(r.id as number, uid);
  }
  return out;
}
