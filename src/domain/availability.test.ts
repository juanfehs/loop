import { describe, expect, it } from 'vitest';
import { gymAvailability, kickAvailability, levelOf, PENALTY } from './availability';

const base = { fatigue: {}, sessionMuscles: ['pecho', 'hombros', 'triceps'], gymYesterday: false };
const ck = (score: number, knee = 0, lowBack = 0) => ({ score, knee, lowBack });

describe('disponibilidad', () => {
  it('sin check-in no hay número', () => {
    expect(gymAvailability(base)).toBeUndefined();
    expect(kickAvailability(base)).toBeUndefined();
  });

  it('sin nada en contra es el puntaje del check-in', () => {
    const g = gymAvailability({ ...base, checkin: ck(82) })!;
    expect(g.pct).toBe(82);
    expect(g.level).toBe('alta');
    expect(g.parts).toHaveLength(1);
    expect(kickAvailability({ ...base, checkin: ck(82) })!.pct).toBe(82);
  });

  it('mismos cortes que el check-in', () => {
    expect([levelOf(75), levelOf(74), levelOf(55), levelOf(54)]).toEqual(['alta', 'media', 'media', 'baja']);
  });

  it('gimnasio: resta músculos de la sesión cargados y gimnasio ayer', () => {
    const g = gymAvailability({
      ...base,
      checkin: ck(80),
      fatigue: { pecho: 5, cuadriceps: 6 },
      gymYesterday: true,
    })!;
    expect(g.pct).toBe(80 - PENALTY.sessionLoaded - PENALTY.gymYesterday);
    expect(g.parts.map((p) => p.text)).toEqual([
      'Tu check-in de hoy',
      'Pecho sigue cargado',
      'Entrenaste gimnasio ayer (el programa no junta dos días seguidos)',
    ]);
    expect(g.level).toBe('baja');
  });

  it('gimnasio: músculos que no son de la sesión no restan', () => {
    expect(gymAvailability({ ...base, checkin: ck(80), fatigue: { cuadriceps: 6 } })!.pct).toBe(80);
  });

  it('gimnasio: recuperándose resta menos que cargado', () => {
    const g = gymAvailability({ ...base, checkin: ck(80), fatigue: { triceps: 2, hombros: 2 } })!;
    expect(g.pct).toBe(80 - PENALTY.sessionRecovering);
    expect(g.parts[1].text).toBe('Hombros y tríceps aún se recuperan');
  });

  it('kickboxing: resta rodilla o lumbar con dolor y piernas cargadas', () => {
    const k = kickAvailability({ ...base, checkin: ck(78, 5, 2), fatigue: { cuadriceps: 6, pecho: 9 } })!;
    expect(k.pct).toBe(78 - PENALTY.joints - PENALTY.legsLoaded);
    expect(k.parts.map((p) => p.text)).toEqual([
      'Tu check-in de hoy',
      'Rodilla con dolor: patadas y giros la cargan',
      'Piernas cargadas por el gimnasio (cuádriceps)',
    ]);
  });

  it('nunca baja de 0', () => {
    expect(
      gymAvailability({ ...base, checkin: ck(10), fatigue: { pecho: 9 }, gymYesterday: true })!.pct,
    ).toBe(0);
  });
});
