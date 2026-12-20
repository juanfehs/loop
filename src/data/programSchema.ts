import { z } from 'zod';

const dayId = z.enum(['A', 'B', 'C']);
const rirPair = z.tuple([z.number(), z.number()]);

export const loadSchema = z.object({
  type: z.enum(['kg', 'bw_plus', 'bodyweight', 'auto', 'test']),
  kg: z.number().optional(),
});

export const prescriptionSchema = z
  .object({
    exerciseId: z.string(),
    label: z.string(),
    role: z.enum(['straight', 'top', 'backoff']),
    raw: z.string(),
    sets: z.number().int().positive(),
    perSide: z.boolean().optional(),
    reps: z.string().optional(),
    repsMin: z.number().optional(),
    repsMax: z.number().optional(),
    durationSec: z.string().optional(),
    durationMin: z.number().optional(),
    durationMax: z.number().optional(),
    distanceM: z.string().optional(),
    distanceMin: z.number().optional(),
    distanceMax: z.number().optional(),
    load: loadSchema,
    rirTarget: rirPair.optional(),
    effortTarget: z.string().optional(),
    contrast: z.string().optional(),
    components: z.array(z.object({ sets: z.number(), reps: z.string(), perSide: z.boolean() })).optional(),
    modifier: z.string().optional(),
    variant: z.string().optional(),
    test: z.boolean().optional(),
    /** Solo historial (ciclo 1): nota y descanso propios de la fila. */
    note: z.string().optional(),
    rest: z.string().optional(),
    /** Superserie de la fila (programa sin equipo); si no está, la del ejercicio. */
    superset: z.string().optional(),
  })
  .strict();

export const exerciseSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    pattern: z.string(),
    category: z.enum(['potencia', 'salto', 'basico', 'accesorio', 'core']),
    equipment: z.string(),
    query: z.string(),
    rest: z.string(),
    note: z.string(),
    muscles: z.record(z.number()),
    main: z.boolean().optional(),
    e1rm: z.boolean().optional(),
    superset: z.string().optional(),
    bodyweightLoad: z.boolean().optional(),
    videoUrl: z.string().url(),
  })
  .strict();

const prSchema = z.object({
  exerciseId: z.string(),
  kg: z.number(),
  reps: z.string(),
  loadType: z.literal('bw_plus').optional(),
  source: z.string().optional(),
  week: z.number().optional(),
});

const dayTemplate = z.object({
  weekday: z.number(),
  weekdayName: z.string(),
  name: z.string(),
  warmup: z.enum(['A', 'B']),
  optionalCardio: z.boolean(),
  optionalNeck: z.boolean(),
});

const warmupSchema = z.object({ name: z.string(), durationMin: z.string(), steps: z.array(z.string()) });

export const programSchema = z
  .object({
    schema: z.literal('forja.program/1'),
    meta: z.object({
      title: z.string(),
      weeks: z.number().int(),
      daysPerWeek: z.number().int(),
      language: z.string(),
      defaultStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      startDateNote: z.string().optional(),
      weightUnit: z.literal('kg'),
      barKg: z.number(),
      loadIncrementKg: z.number(),
    }),
    athlete: z.object({
      age: z.number(),
      heightCm: z.number(),
      startWeightKg: z.number(),
      startBodyFatPct: z.number(),
      targetWeightKg: z.number(),
      sport: z.string(),
      gym: z.string(),
      history: z.array(z.string()),
    }),
    baselinePRs: z.array(prSchema),
    goals: z.array(prSchema),
    bodyweightCheckpoints: z.array(z.object({ week: z.number(), kg: z.number() })),
    blocks: z.array(
      z.object({
        block: z.number(),
        weeks: z.tuple([z.number(), z.number()]),
        name: z.string(),
        method: z.string(),
        summary: z.array(z.string()),
        checkpoint: z.string().optional(),
        testProtocol: z.string().optional(),
      }),
    ),
    dayTemplates: z.object({ A: dayTemplate, B: dayTemplate, C: dayTemplate }),
    weeklySchedule: z.array(
      z.object({
        weekday: z.number().int().min(1).max(7),
        type: z.enum(['gym', 'kickboxing', 'rest']),
        day: dayId.optional(),
      }),
    ),
    warmups: z.object({
      A: warmupSchema,
      B: warmupSchema,
      cooldown: warmupSchema,
      rampSets: z.array(
        z.object({ pct: z.number(), reps: z.union([z.number(), z.string()]), label: z.string().optional() }),
      ),
    }),
    optional: z.object({
      cardio: z.object({
        label: z.string(),
        prescription: z.string(),
        days: z.array(dayId),
        skipWeeks: z.array(z.number()),
      }),
      neck: z.object({ label: z.string(), prescription: z.string(), days: z.array(dayId) }),
    }),
    targets: z.object({
      proteinGPerKg: z.tuple([z.number(), z.number()]),
      proteinGDay: z.tuple([z.number(), z.number()]),
      surplusKcal: z.tuple([z.number(), z.number()]),
      waterLBase: z.number(),
      waterLGymBonus: z.number(),
      waterLKickboxingBonus: z.number(),
      waterLMax: z.number(),
      sleepH: z.tuple([z.number(), z.number()]),
      weightGainKgPerMonth: z.number(),
      creatineG: z.number(),
      wheyG: z.number(),
      weeklyHardSetsPerMuscle: z.tuple([z.number(), z.number()]),
    }),
    nutritionAdjustmentRule: z.object({
      weighIn: z.string(),
      noGainWeeks: z.number(),
      noGainAction: z.string(),
      tooFastKgPerWeek: z.number(),
      waistCmPerMonth: z.number(),
      tooFastAction: z.string(),
    }),
    mealTemplates: z.array(
      z.object({ id: z.string(), name: z.string(), items: z.string(), proteinG: z.number() }),
    ),
    progressionRules: z.array(z.object({ when: z.string(), then: z.string() })),
    exercises: z.record(exerciseSchema),
    weeks: z.array(
      z.object({
        week: z.number().int(),
        block: z.number().int(),
        name: z.string(),
        deload: z.boolean(),
        test: z.boolean(),
        /** Solo historial: nombre del día cuando cambia según la semana. */
        dayNames: z.object({ A: z.string(), B: z.string(), C: z.string() }).partial().optional(),
        days: z.object({
          A: z.array(prescriptionSchema),
          B: z.array(prescriptionSchema),
          C: z.array(prescriptionSchema),
        }),
      }),
    ),
  })
  .superRefine((p, ctx) => {
    for (const w of p.weeks)
      for (const [d, rows] of Object.entries(w.days))
        rows.forEach((r, i) => {
          if (!p.exercises[r.exerciseId])
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: `Ejercicio desconocido ${r.exerciseId} en S${w.week} ${d}#${i}`,
            });
        });
    if (p.weeks.length !== p.meta.weeks)
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'El número de semanas no coincide con meta.weeks',
      });
  });

export type Program = z.infer<typeof programSchema>;
export type Prescription = z.infer<typeof prescriptionSchema>;
export type Exercise = z.infer<typeof exerciseSchema>;
export type DayId = z.infer<typeof dayId>;
export type ProgramWeek = Program['weeks'][number];
export type Block = Program['blocks'][number];
