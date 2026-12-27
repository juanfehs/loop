# Phase 2 design: a routine builder grounded in research

Status: **approved on 2026-12-25, with additions.** The owner asked for health questions and for the science behind short sessions by level. Part 1 (the builder) is in 0.23.0; starting the next block, with past workouts kept, is in 0.24.0. Adjusting that block with what the person did (part 2) has no code yet.

## Goal

A new person opens Loop, answers a few short questions and gets a full program that fits their goal, their week, their time and their equipment. Every choice in it has a one-line reason the person can read. After each block, Loop builds the next one from what the person actually did.

It has to stay minimal: one question per screen, no jargon, about a minute from start to plan.

## What "AI" means in this phase

The builder is an **expert system that runs on the phone**: explicit rules taken from meta-analyses, plus a search that picks exercises under constraints. It is not a language model.

Why this first:

- It costs nothing, works offline and sends no health data anywhere.
- Every output can be explained and tested. A language model can invent a rule or a dose, and Loop must not give made-up advice.
- It produces `forja.program/1` files that the rest of the app already knows how to run, log and progress.

A language model (Claude through a server function) can come later as an optional layer, for free-text answers ("I only have a kettlebell and a pull-up bar") and for explaining a plan in conversation. It needs the server from phase 1, an API key and a small paid budget, because the Claude API has no free tier. That is a separate decision for the owner (phase 3).

## The questions

One per screen, big buttons, a back arrow, and a default already selected where one is safe.

| #   | Question                        | Answers                                                                                                                                             |
| --- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | ¿Qué quieres lograr?            | Ganar músculo · Ganar fuerza · Ambas · Estar en forma y con salud · Rendir en mi deporte                                                            |
| 2   | ¿Cuánto llevas entrenando?      | Empiezo o volví hace poco · Entre 6 meses y 2 años · Más de 2 años                                                                                  |
| 3   | ¿Qué días puedes entrenar?      | Seven day chips; 2 to 6 days                                                                                                                        |
| 4   | ¿Cuánto tiempo tienes por día?  | 30 · 45 · 60 · 75+ minutos                                                                                                                          |
| 5   | ¿Dónde entrenas?                | Gimnasio completo · Gimnasio básico (barras, mancuernas, banco) · Casa con mancuernas · Sin equipo · Elegir                                         |
| 6   | ¿Haces otro deporte? (optional) | Free name and its days, as today                                                                                                                    |
| 6b  | Health (PAR-Q+ topics)          | Seven yes/no questions in Loop's words. Any yes → a gentle plan; chest pain, fainting or supervision → see a doctor first. Never stored in the plan |
| 7   | ¿Algo que evitar? (optional)    | Hombro · Rodilla · Zona lumbar · Muñeca · Nada. Only removes or swaps exercises; never a diagnosis or a cure                                        |
| 8   | ¿Algo que priorizar? (optional) | One muscle group, or none                                                                                                                           |

Then one screen, **Tu rutina**: the week at a glance, each day's exercises, and three or four "Por qué" lines. One button: **Empezar**. "Ajustar" goes back to any question.

Question 7 shows, once, the line "Si algo te duele, consulta a un profesional de la salud antes de entrenar." Nothing else about health.

## The rules

Each rule cites the source it comes from. Numbers are starting points that the next block corrects with real data.

1. **Weekly volume per muscle**, counted the way the app already counts it (direct sets 1, indirect 0.5, as in Pelland et al., 2025): beginners 8 to 10, 6 months to 2 years 10 to 14, more than 2 years 12 to 18. The prioritized muscle gets about 4 more and one other group gets fewer, so the time budget still holds. Volume shows a dose-response with diminishing returns, stronger for strength than for size (Schoenfeld et al., 2016; Pelland et al., 2025; Baz-Valle et al., 2022).
2. **Per-session cap**: no more than about 10 fractional sets for one muscle in a day; above that, extra sets show little added benefit (Remmert et al., 2026). So each muscle is trained at least twice a week whenever there are 2 or more days. Frequency matters little for size once volume is equal, but it helps strength (Pelland et al., 2025) and it keeps sessions short.
3. **Load and reps by goal.** Strength: main lifts at 3 to 6 reps and above about 80 % of 1RM, because heavy loads give the most strength (Schoenfeld et al., 2017; Currier et al., 2023). Muscle: 6 to 12 reps on compounds and 10 to 20 on accessories, since size is similar across a wide range of loads when sets are hard (Schoenfeld et al., 2017; López et al., 2020). Both: heavy main lift first, then hypertrophy work. Health: 2 to 3 full-body days, 8 to 15 reps.
4. **Effort.** Compounds at 1 to 3 reps in reserve, accessories at 0 to 2. Size improves as sets end closer to failure, strength much less so, and failure is not required (Robinson et al., 2024; Grgic et al., 2021; Refalo et al., 2022).
5. **Split by days**: 2 → full body A/B · 3 → full body A/B/C · 4 → upper/lower twice · 5 → upper/lower plus one full body · 6 → push/pull/legs twice. Hard sessions for the same muscle are at least one day apart when the calendar allows it.
6. **Order**: power or jumps first if the goal is sport, then the main compound, then other compounds, then single-joint work, then core.
7. **Time budget**: a set costs its work plus its rest (compound 2 to 3 minutes, accessory 1 to 1.5). The builder removes the lowest-priority sets until the day fits the minutes chosen, plus a 5-minute warm-up.
8. **Blocks and deloads**: 8 weeks. Weeks 1 to 7 add reps, then load (double progression, as the app already does). Week 8 is a deload with about half the sets and more reps in reserve, matching how coaches and athletes plan it, every 4 to 6 weeks for about a week (Bell et al., 2023; Rogerson et al., 2024). Week 8 also fits `DELOAD_WEEK = 8`, which the calendar already uses for an early deload.
9. **First loads**: a new person has no records, so week 1 uses `load: auto` ("elige un peso que te deje 3 repeticiones en reserva"), and the existing progression engine suggests loads from week 2. Someone who enters their marks at onboarding gets loads from them, as today with `personalize()`.
10. **Other sport**: on its days, no heavy lower-body session the day before or after when the calendar allows it, and one fewer hard set on legs that week.

## Styles, areas and motives (0.24)

- Style: weights and machines, calisthenics (with an optional skill), functional, or gentle with mobility.
- Areas: 14 joints and muscles, each to look after or to get back to. Getting back needs a yes to "a professional saw it".
- Extras at the end of the day: cardio, mobility. Together with the work for an area they take at most 40 % of the time; if something does not fit, "Por qué es así" says so.
- Motives: why they train, and what made them stop before. Both optional.
- These rules are Loop's own criteria and say so. They cite no studies.

## Choosing exercises

A catalog in code, `src/data/catalog.ts`, built from the template's 38 exercises and the no-equipment ones, plus common basics that are missing (goblet squat, leg press, dumbbell bench, dumbbell row, Romanian deadlift, push-up, lunges, machine chest press). Each entry adds:

- `needs`: the equipment set it requires (barra, rack, banco, mancuernas, polea, máquinas, barra fija, nada).
- `slot`: the movement it fills (sentadilla, bisagra, empuje horizontal, empuje vertical, jalón vertical, remo, una pierna, aislamiento por músculo, core).
- `avoidIf`: the areas from question 7 for which it is swapped out (for example zona lumbar → no barbell deadlift; hombro → no behind-the-neck or upright row, prefer neutral grips).
- `level`: the minimum experience for it to be the main lift.
- `substitutes`: ordered alternatives, which also feed the swap button during a workout.

For each day the builder fills the slots that the split asks for with the first exercise whose `needs`, `avoidIf` and `level` fit. The choice is deterministic: the same answers always give the same plan, which makes it testable.

## Adapting after each block (part 2)

At the end of week 8, Hoy shows **Crear el siguiente bloque**. It uses only real data (`isReal`):

- Attendance under 70 % → one fewer day or shorter sessions, and it says so.
- Reps in reserve regularly above target and loads rising → 2 more sets on the prioritized or lagging muscle, inside the caps.
- Loads falling or red check-ins two weeks in a row → about 20 % less volume and an earlier deload.
- An exercise skipped or swapped twice or more → its substitute becomes the default.

Each change is one line in "Por qué cambió". Feedback from the comments button stays a mail; it does not change plans automatically.

## Data and safety

- The generated program is a normal `forja.program/1` saved with `saveUserFile`, so export, backup and sync from phase 1 cover it.
- Replacing a program calls `takeCopy` first and needs a confirmation with undo. The owner's current program is never touched unless he chooses it.
- The schema widens from days A–C to A–F for 4 to 6 days. It only adds values, so old programs, histories and exports stay valid. Its test restores the owner's real export (outside the repository) and compares counts, as for 0.17.0.
- No new external service, no network call, no new data leaves the phone.

## Tests

- Unit tests for each rule.
- A property test over every combination of answers (5 goals × 3 levels × 5 day counts × 4 times × 5 equipment sets × avoid areas): every plan is valid against the schema, fits its minutes, lands each muscle inside its range, uses only available equipment, never includes an exercise marked for an area the person chose to avoid, and has a deload in week 8.
- Snapshot tests of a few fixed personas, reviewed by hand once.
- End-to-end: onboarding → questions → Tu rutina → first workout, in WebKit.

## Costs and risks

Cost: $0.

| Risk                                       | Mitigation                                                                           |
| ------------------------------------------ | ------------------------------------------------------------------------------------ |
| A plan is poor for someone                 | Conservative ranges, deload built in, property tests, "Ajustar", next block adapts   |
| Reads as medical advice                    | Areas only remove exercises; one fixed line pointing to a professional; no diagnoses |
| Widening days A–F breaks old data          | Additive enum, real-export restore test, safety copy on version change               |
| Too many screens                           | 5 required questions, 3 optional and skippable, defaults preselected                 |
| Claims in "Por qué" drift from the sources | Each line comes from a fixed list tied to the sources below; no generated text       |

## Delivery

Two pull requests, each safe to publish on its own:

1. **Builder:** catalog, rules, schema A–F, questions, Tu rutina, tests. A new person can create a plan; existing users can create one from Ajustes → Tu programa.
2. **Next block:** adaptation from real data and "Por qué cambió".

## What the owner has to do

Approve this design, or say what to change. Nothing to create or pay.

## Sources

- Pelland et al. (2025). The resistance training dose response: meta-regressions exploring the effects of weekly volume and frequency on muscle hypertrophy and strength gains. _Sports Medicine._
- Schoenfeld, Ogborn and Krieger (2016). Dose-response relationship between weekly resistance training volume and increases in muscle mass. _Journal of Sports Sciences._
- Baz-Valle et al. (2022). A systematic review of the effects of different resistance training volumes on muscle hypertrophy. _Journal of Human Kinetics._
- Remmert et al. (2026). Is there too much of a good thing? Meta-regressions of the effect of per-session volume on hypertrophy and strength. _Sports Medicine._
- Schoenfeld, Grgic, Ogborn and Krieger (2017). Strength and hypertrophy adaptations between low- vs. high-load resistance training. _Journal of Strength and Conditioning Research._
- López et al. (2020). Resistance training load effects on muscle hypertrophy and strength gain: systematic review and network meta-analysis. _Medicine & Science in Sports & Exercise._
- Currier et al. (2023). Resistance training prescription for muscle strength and hypertrophy in healthy adults: a systematic review and Bayesian network meta-analysis. _British Journal of Sports Medicine._
- Robinson et al. (2024). Exploring the dose-response relationship between estimated resistance training proximity to failure, strength gain, and muscle hypertrophy. _Sports Medicine._
- Grgic et al. (2021). Effects of resistance training performed to repetition failure or non-failure on muscular strength and hypertrophy. _Journal of Sport and Health Science._
- Refalo et al. (2022). Influence of resistance training proximity-to-failure on skeletal muscle hypertrophy. _Sports Medicine._
- Bell et al. (2023). Integrating deloading into strength and physique sports training programmes: an international Delphi consensus approach. _Sports Medicine – Open._
- Warburton et al. (2011). The Physical Activity Readiness Questionnaire for Everyone (PAR-Q+) and electronic Physical Activity Readiness Medical Examination (ePARmed-X+). _Health & Fitness Journal of Canada._
- Nuzzo et al. (2024). Resistance exercise minimal dose strategies for increasing muscle strength in the general population: an overview. _Sports Medicine._
- Behm et al. (2023). Minimalist training: is lower dosage or intensity resistance training effective to improve physical fitness? _Sports Medicine._
- Schoenfeld et al. (2019). Resistance training volume enhances muscle hypertrophy but not strength in trained men. _Medicine & Science in Sports & Exercise._
- Rogerson et al. (2024). Deloading practices in strength and physique sports: a cross-sectional survey. _Sports Medicine – Open._
