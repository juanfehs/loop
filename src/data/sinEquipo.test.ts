import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { programSchema, type DayId } from './programSchema';
import { db } from './db';
import {
  buildSinEquipoProgram,
  SE_EXERCISES,
  sinEquipoSlots,
  sinEquipoWeek,
  takesBackpack,
  withSinEquipo,
} from './sinEquipo';
import { C2, SE } from './sources';
import { saveSet, startSession } from './repo';
import { effectiveRows, estimateMinutes, executionOrder } from '../domain/program';
import { MUSCLES, plannedVolume } from '../domain/training';
import { jointWarnings } from '../domain/readiness';

const raw = readFileSync(new URL('../../public/programa_plantilla.json', import.meta.url), 'utf8');
const c2 = programSchema.parse(JSON.parse(raw));
const se = buildSinEquipoProgram(c2);
const DAYS: DayId[] = ['A', 'B', 'C'];

const weekVolume = (week: number) =>
  plannedVolume(
    DAYS.flatMap((d) => effectiveRows(se, week, d).map((r) => ({ exerciseId: r.exerciseId, sets: r.sets }))),
    se.exercises,
  );

describe('programa sin equipo', () => {
  it('es un programa válido de 4 semanas y no toca el del ciclo 2', () => {
    const parsed = programSchema.safeParse(se);
    expect(parsed.success ? 'ok' : parsed.error.issues.slice(0, 3)).toBe('ok');
    expect(se.weeks).toHaveLength(4);
    expect(JSON.stringify(c2)).toBe(JSON.stringify(programSchema.parse(JSON.parse(raw))));
  });

  it('solo usa músculos conocidos y los ids compartidos son los mismos ejercicios del ciclo 2', () => {
    for (const e of Object.values(SE_EXERCISES))
      for (const m of Object.keys(e.muscles)) expect(MUSCLES).toContain(m);
    for (const id of ['nordic_curl', 'broad_jump', 'plyo_pushup']) {
      expect(SE_EXERCISES[id].name).toBe(c2.exercises[id].name);
      expect(SE_EXERCISES[id].muscles).toEqual(c2.exercises[id].muscles);
    }
    // Al juntar diccionarios manda el del ciclo.
    expect(withSinEquipo(c2.exercises).nordic_curl).toBe(c2.exercises.nordic_curl);
    expect(withSinEquipo(c2.exercises).se_pushup).toBe(SE_EXERCISES.se_pushup);
  });

  it('cada ejercicio de las sesiones tiene al menos una variante para cambiarlo, salvo los únicos', () => {
    const used = new Set(
      se.weeks.flatMap((w) => DAYS.flatMap((d) => (w.days[d] ?? []).map((r) => r.exerciseId))),
    );
    const single = new Set([
      'se_calf',
      'se_prone_yt',
      'se_copenhagen',
      'se_hollow',
      'plyo_pushup',
      'se_shadowbox',
    ]);
    for (const id of used) {
      const alts = Object.values(se.exercises).filter(
        (e) => e.pattern === se.exercises[id].pattern && e.id !== id,
      );
      if (!single.has(id)) expect(alts.length, id).toBeGreaterThan(0);
    }
  });

  it('cubre todo el cuerpo con énfasis en brazos, y sube el volumen en las semanas 3-4', () => {
    const w2 = weekVolume(2);
    for (const m of ['pecho', 'espalda', 'hombros', 'gluteos']) expect(w2[m], m).toBeGreaterThanOrEqual(8);
    for (const m of ['cuadriceps', 'isquios']) expect(w2[m], m).toBeGreaterThanOrEqual(6);
    expect(w2.biceps).toBeGreaterThanOrEqual(9);
    expect(w2.triceps).toBeGreaterThanOrEqual(12);
    const w3 = weekVolume(3);
    expect(w3.pecho).toBeGreaterThan(w2.pecho);
    expect(w3.cuadriceps).toBeGreaterThan(w2.cuadriceps);
  });

  it('cada sesión dura 30-60 minutos (estimado conservador) y alterna las superseries', () => {
    for (const w of [1, 4])
      for (const d of DAYS) {
        const rows = effectiveRows(se, w, d);
        const min = estimateMinutes(rows, 9);
        expect(min, `S${w} ${d}`).toBeGreaterThanOrEqual(30);
        expect(min, `S${w} ${d}`).toBeLessThanOrEqual(w === 1 ? 55 : 60);
      }
    const a = executionOrder(effectiveRows(se, 1, 'A'));
    const ss = a.find((g) => g.group === '3')!;
    expect(ss.rows.map((ri) => effectiveRows(se, 1, 'A')[ri].exerciseId)).toEqual([
      'se_pushup',
      'se_inverted_row',
    ]);
    expect(ss.slots.slice(0, 2).map((s) => s.rowIndex)).toEqual([2, 3]);
  });

  it('cerca del fallo: RIR 2-3 la primera semana y 0-1 en tren superior desde la 3', () => {
    const push = (w: number) => effectiveRows(se, w, 'A').find((r) => r.exerciseId === 'se_pushup')!;
    expect(push(1).rirTarget).toEqual([2, 3]);
    expect(push(3).rirTarget).toEqual([0, 1]);
    const bulg = effectiveRows(se, 4, 'A').find((r) => r.exerciseId === 'se_bulgarian')!;
    expect(bulg.rirTarget).toEqual([1, 2]);
    expect(bulg.raw).toBe('4×8-15/lado · RIR 1-2');
    const shadow = effectiveRows(se, 1, 'C').find((r) => r.exerciseId === 'se_shadowbox')!;
    expect(shadow.raw).toBe('3×2 min');
  });

  it('la mochila es opcional donde suma carga y la rodilla avisa en piernas y saltos', () => {
    expect(takesBackpack(SE_EXERCISES.se_bulgarian)).toBe(true);
    expect(takesBackpack(SE_EXERCISES.se_backpack_curl)).toBe(true);
    expect(takesBackpack(SE_EXERCISES.se_pike_pushup)).toBe(false);
    expect(jointWarnings('se_bulgarian', true, false)).toHaveLength(1);
    expect(jointWarnings('se_skater', true, false)).toHaveLength(1);
    expect(jointWarnings('se_pushup', true, true)).toHaveLength(0);
  });
});

describe('semana del bloque sin equipo', () => {
  const s = (date: string, day: DayId = 'A', status = 'done', cycleId = SE) => ({
    date,
    day,
    status,
    cycleId,
  });

  it('sin sesiones es la semana 1, y cuenta semanas desde el lunes de la primera', () => {
    expect(sinEquipoWeek([], '2026-12-20').week).toBe(1);
    const first = [s('2026-12-22')]; // martes
    expect(sinEquipoWeek(first, '2026-12-27').week).toBe(1);
    expect(sinEquipoWeek(first, '2026-12-28').week).toBe(2);
    expect(sinEquipoWeek([...first, s('2027-01-05')], '2027-01-11').week).toBe(4);
    // Después de la 4 se queda en la 4.
    expect(sinEquipoWeek([...first, s('2027-01-05'), s('2027-01-12')], '2027-01-19').week).toBe(4);
  });

  it('después de 21 días sin entrenos sin equipo empieza de nuevo', () => {
    const old = [s('2026-07-01'), s('2026-07-08')];
    expect(sinEquipoWeek(old, '2026-12-21').week).toBe(1);
    expect(sinEquipoWeek([...old, s('2026-12-21')], '2026-12-29').week).toBe(2);
  });

  it('las sesiones del ciclo no cuentan para el bloque', () => {
    expect(sinEquipoWeek([s('2026-12-01', 'A', 'done', C2)], '2026-12-20').week).toBe(1);
  });

  it('marca hechas y empezadas solo en la semana actual', () => {
    const list = [
      { ...s('2026-12-21', 'A'), id: 1 },
      { ...s('2026-12-23', 'B', 'active'), id: 2 },
      { ...s('2026-12-16', 'C'), id: 3 }, // semana anterior
    ];
    const slots = sinEquipoSlots(list, '2026-12-24');
    expect(slots.map((x) => [x.day, x.doneId ?? null, x.openId ?? null])).toEqual([
      ['A', 1, null],
      ['B', null, 2],
      ['C', null, null],
    ]);
    expect(slots[0].week).toBe(2);
  });
});

describe('series sin equipo', () => {
  beforeEach(async () => {
    await db.sessions.clear();
    await db.sets.clear();
  });

  it('se guardan en su propio ciclo y sin 1RM estimado (el kg es la mochila)', async () => {
    const id = await startSession('2026-12-21', 1, 'A', SE);
    const again = await startSession('2026-12-21', 1, 'A', SE);
    expect(again).toBe(id);
    const sid = await saveSet({
      sessionId: id,
      date: '2026-12-21',
      week: 1,
      exerciseId: 'se_pushup',
      rowIndex: 2,
      setIndex: 0,
      role: 'straight',
      reps: 15,
      kg: 6,
      rir: 1,
      ts: Date.now(),
    });
    const set = await db.sets.get(sid);
    expect(set?.cycleId).toBe(SE);
    expect(set?.e1rm).toBeNull();
    // Una sesión del ciclo 2 el mismo día es otra sesión.
    expect(await startSession('2026-12-21', 1, 'A', C2)).not.toBe(id);
  });
});

describe('corregir una serie', () => {
  beforeEach(async () => {
    await db.sessions.clear();
    await db.sets.clear();
  });

  it('conserva su ciclo y su origen (no pasa al ciclo 2)', async () => {
    const id = await startSession('2026-12-21', 1, 'B', SE);
    const base = {
      sessionId: id,
      date: '2026-12-21',
      week: 1,
      exerciseId: 'se_chin_row',
      rowIndex: 4,
      setIndex: 0,
      role: 'straight' as const,
      reps: 8,
      rir: 2,
      ts: 1,
    };
    const sid = await saveSet(base);
    // El modo entreno manda la serie corregida sin cycleId ni source.
    await saveSet({ ...base, id: sid, reps: 10 });
    const set = await db.sets.get(sid);
    expect(set).toMatchObject({ reps: 10, cycleId: SE, source: 'registrado', e1rm: null });
  });
});
