import {
  dayTemplateOf,
  type DayId,
  type Exercise,
  type Prescription,
  type Program,
} from '../data/programSchema';

export interface LoadAdjustment {
  id?: number;
  exerciseId: string;
  fromWeek: number;
  toWeek?: number;
  /** Delta en kg sobre la carga del plan (cargas kg y bw_plus). */
  deltaKg?: number;
  /** Para accesorios autorregulados: carga absoluta sugerida desde fromWeek. */
  absoluteKg?: number;
  role?: 'all' | 'top' | 'backoff' | 'straight';
  reason: string;
  createdAt: number;
  suggestionId?: number;
}

export interface EffectiveRow extends Prescription {
  index: number;
  plannedKg?: number;
  originalKg?: number;
  adjusted: boolean;
  exercise: Exercise;
}

export function adjustmentApplies(
  a: LoadAdjustment,
  exerciseId: string,
  week: number,
  role: Prescription['role'],
) {
  if (a.exerciseId !== exerciseId) return false;
  if (week < a.fromWeek) return false;
  if (a.toWeek !== undefined && week > a.toWeek) return false;
  if (a.role && a.role !== 'all' && a.role !== role) return false;
  return true;
}

export function effectiveRows(
  program: Program,
  week: number,
  day: DayId,
  adjustments: LoadAdjustment[] = [],
): EffectiveRow[] {
  const w = program.weeks.find((x) => x.week === week);
  if (!w) return [];
  return (w.days[day] ?? []).map((r, index) => {
    const ex = program.exercises[r.exerciseId];
    let planned = r.load.kg;
    let adjusted = false;
    if (r.load.type === 'kg' || r.load.type === 'bw_plus') {
      for (const a of adjustments)
        if (a.deltaKg && adjustmentApplies(a, r.exerciseId, week, r.role)) {
          planned = Math.max(r.load.type === 'kg' ? 20 : 0, (planned ?? 0) + a.deltaKg);
          adjusted = true;
        }
    }
    if (r.load.type === 'bodyweight' && ex.bodyweightLoad) {
      for (const a of adjustments)
        if (a.deltaKg && adjustmentApplies(a, r.exerciseId, week, r.role)) {
          planned = Math.max(0, (planned ?? 0) + a.deltaKg);
          adjusted = true;
        }
    }
    return { ...r, index, plannedKg: planned, originalKg: r.load.kg, adjusted, exercise: ex };
  });
}

/** Texto "series×reps" como en el manual. */
export function setsRepsText(r: Prescription): string {
  if (r.load.type === 'test') return '1×1';
  const head = r.raw.split(' · ')[0];
  return head;
}

/** Texto de carga para la columna Carga del manual. */
export function loadText(r: Prescription & { plannedKg?: number }): string {
  const kg = r.plannedKg ?? r.load.kg;
  switch (r.load.type) {
    case 'kg':
      return `${kg} kg`;
    case 'bw_plus':
      return `+${kg} kg`;
    case 'test':
      return 'test';
    case 'bodyweight':
      if (/peso corporal|bodyweight/.test(r.raw)) return 'peso corporal';
      return 'PC';
    case 'auto':
      if (/RIR/.test(r.raw)) return 'autorreg.';
      return equipmentWord(r.exerciseId);
  }
}

function equipmentWord(id: string): string {
  if (id === 'pallof_press' || id === 'cable_crunch') return 'cable';
  if (id === 'suitcase_carry') return 'KB';
  if (id === 'landmine_punch') return 'landmine';
  return 'autorreg.';
}

/**
 * Texto de la prescripción tal como está en el manual (`raw`). Si hay un ajuste aceptado,
 * se reemplaza solo el número de la carga.
 */
export function displayPrescription(r: EffectiveRow): string {
  if (!r.adjusted || r.originalKg === undefined || r.plannedKg === undefined) return r.raw;
  const sign = r.load.type === 'bw_plus' ? '+' : '';
  return r.raw.replace(`${sign}${r.originalKg} kg`, `${sign}${r.plannedKg} kg`);
}

export function rirText(r: Prescription): string | undefined {
  const m = r.raw.match(/RIR\s*[\d-]+/);
  if (m) return m[0];
  if (r.rirTarget)
    return r.rirTarget[0] === r.rirTarget[1]
      ? `RIR ${r.rirTarget[0]}`
      : `RIR ${r.rirTarget[0]}-${r.rirTarget[1]}`;
  return undefined;
}

/** Nota para la columna Notas del manual. */
export function noteText(r: Prescription, ex: Exercise): string {
  if (r.note) return r.note;
  if (r.test) return 'Sube hasta un single a RPE 9 (ref.: top sem 15 + 2.5 kg)';
  const parts: string[] = [];
  if (r.contrast) {
    const c = r.contrast.replace('flexiones pliom.', 'flexiones pliométricas');
    parts.push(`Contraste: ${c} a los 20-30 s`);
  } else if (r.role === 'top' || (ex.main && r.effortTarget)) {
    if (r.effortTarget) parts.push(r.effortTarget);
  } else if (r.load.type === 'auto' && /RIR/.test(r.raw)) {
    parts.push(rirText(r)!);
  }
  parts.push(ex.note);
  return parts.join(' – ');
}

/** Descanso de una fila: el propio (historial) o el del ejercicio. */
export function restOf(r: Prescription & { exercise: Exercise }): string {
  return r.rest ?? r.exercise.rest;
}

/** Nombre del día en una semana (el historial lo puede cambiar por semana). */
export function dayName(program: Program, week: number, day: DayId): string {
  return program.weeks.find((w) => w.week === week)?.dayNames?.[day] ?? dayTemplateOf(program, day).name;
}

/** Descanso en segundos para un rol. Toma el mayor número del rango. */
export function restSeconds(rest: string, role: Prescription['role'] = 'straight'): number {
  let s = rest;
  if (rest.includes('top') && rest.includes('backoff')) {
    const parts = rest.split('·').map((x) => x.trim());
    s =
      (role === 'backoff'
        ? parts.find((p) => p.includes('backoff'))
        : parts.find((p) => p.includes('top'))) ?? parts[0];
  }
  const m = s.match(/([\d.]+)(?:\s*-\s*([\d.]+))?\s*(min|s)/);
  if (!m) return 90;
  const v = Number(m[2] ?? m[1]);
  return Math.round(m[3] === 'min' ? v * 60 : v);
}

export function blockOf(program: Program, week: number) {
  return program.blocks.find((b) => week >= b.weeks[0] && week <= b.weeks[1]);
}

export function weekInfo(program: Program, week: number) {
  return program.weeks.find((w) => w.week === week);
}

export const BLOCK_COLORS: Record<number, string> = {
  1: '#3E5C76',
  2: '#C4622D',
  3: '#2F8F83',
  4: '#D4A72C',
};

export function supersetGroup(ss?: string): string | undefined {
  return ss?.match(/^\d+/)?.[0];
}

/** Etiqueta de superserie de una fila: la propia de la fila o la del ejercicio. */
export function supersetOf(r: { superset?: string; exercise: Exercise }): string | undefined {
  return r.superset ?? r.exercise.superset;
}

export interface SetSlot {
  rowIndex: number;
  setIndex: number;
  side?: 'izq' | 'der';
}

/**
 * Ordena según una lista de ids. Lo que no está en la lista sigue a lo que tenía antes, así una rutina
 * que cambió desde entonces conserva su forma.
 */
export function byOrder<T>(xs: T[], order: readonly string[], id: (x: T) => string): T[] {
  let last = -1;
  const rank = xs.map((x) => {
    const k = order.indexOf(id(x));
    if (k >= 0) last = k;
    return last;
  });
  return xs
    .map((x, i) => ({ x, i }))
    .sort((p, q) => rank[p.i] - rank[q.i] || p.i - q.i)
    .map((p) => p.x);
}

/**
 * Las filas en el orden que eligió la persona. Cada fila conserva su `index`: las series guardadas lo
 * usan, así que aquí nunca se cambia. Una superserie, o el top y sus backoff, se mueven juntos.
 */
export function inOrder(rows: EffectiveRow[], order?: readonly string[]): EffectiveRow[] {
  if (!order?.length) return rows;
  return byOrder(unitsOf(rows), order, (u) => u[0].exerciseId).flat();
}

/** Lo que se mueve junto al ordenar un día. */
export function unitsOf(rows: EffectiveRow[]): EffectiveRow[][] {
  const units: EffectiveRow[][] = [];
  for (const r of rows) {
    const last = units[units.length - 1];
    const g = supersetGroup(supersetOf(r));
    const prev = last?.[last.length - 1];
    if (prev && (g ? supersetGroup(supersetOf(prev)) === g : prev.exerciseId === r.exerciseId)) last.push(r);
    else units.push([r]);
  }
  return units;
}

/**
 * Orden de ejecución: las superseries (4a/4b, 6a/6b/6c) se alternan serie a serie.
 * Filas consecutivas del mismo ejercicio (top + backoff) se tratan como un solo miembro.
 */
export function executionOrder(
  rows: EffectiveRow[],
  order?: readonly string[],
): { group?: string; rows: number[]; slots: SetSlot[] }[] {
  const groups: { group?: string; members: number[][] }[] = [];
  for (const r of inOrder(rows, order)) {
    const g = supersetGroup(supersetOf(r));
    const last = groups[groups.length - 1];
    if (g && last && last.group === g) {
      const lastMember = last.members[last.members.length - 1];
      const lastRow = rows[lastMember[lastMember.length - 1]];
      if (lastRow.exerciseId === r.exerciseId) lastMember.push(r.index);
      else last.members.push([r.index]);
    } else if (
      !g &&
      last &&
      !last.group &&
      rows[last.members[0][last.members[0].length - 1]].exerciseId === r.exerciseId
    ) {
      last.members[0].push(r.index);
    } else {
      groups.push({ group: g, members: [[r.index]] });
    }
  }
  return groups.map((g) => {
    const queues = g.members.map((m) =>
      m.flatMap((ri) => Array.from({ length: rows[ri].sets }, (_, s) => ({ rowIndex: ri, setIndex: s }))),
    );
    const slots: SetSlot[] = [];
    const max = Math.max(...queues.map((q) => q.length));
    for (let i = 0; i < max; i++) for (const q of queues) if (q[i]) slots.push(q[i]);
    return { group: g.group, rows: g.members.flat(), slots };
  });
}

/** Duración estimada de una sesión, en minutos. */
export function estimateMinutes(rows: EffectiveRow[], overheadMin = 17): number {
  let sec = overheadMin * 60; // calentamiento + enfriamiento
  for (const r of rows) {
    const rest = restSeconds(restOf(r), r.role);
    const ss = supersetGroup(supersetOf(r)) ? 0.6 : 1;
    // Series largas por tiempo (rounds de shadowboxing): su duración en vez de los 45 s de una serie.
    const work = Math.max(45, r.durationMax ?? 0);
    sec += r.sets * (work + rest * ss) * (r.perSide ? 1.6 : 1);
  }
  return Math.round(sec / 60 / 5) * 5;
}

export function isMainLift(ex: Exercise) {
  return ex.main === true;
}
