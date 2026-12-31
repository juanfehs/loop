# Changelog

Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions follow [SemVer](https://semver.org/). UI strings are quoted in Spanish, as they appear in the app.

## [Unreleased]

## [0.35.0] - 2026-12-30

A cleaner body, and what each sport and exercise works.

### Added

- **"Impacto por músculo" for every exercise that loads muscles**: the body in 3D, each muscle as "Alto", "Medio" or "Bajo", and what the studies saw, with their links. In the guide and in the exercise's progress.
- **The same for sports**, when logging a session and in the new "Deportes y músculos" of the guide, with 29 sports.
- Where no study was found, it says "Criterio de Loop".

### Fixed

- The list of an exercise's workouts can be scrolled with the keyboard.
- In English, the sport "Remo" is "Rowing", not "Row".

### Changed

- **New 3D body**: one continuous surface with clean muscles and sharp borders, closed joints, and a plain head instead of a face.
- **How sport is shared among muscles now follows the studies**: more hamstrings in soccer, more legs in kickboxing, more arms in swimming. The sport part of "Series" and "Recuperación" changes a little, also for past sessions. Sets do not change.

## [0.34.0] - 2026-12-29

Sports count in the muscles.

### Added

- **Sport loads the muscles it uses.** Minutes and effort are shared among them: squash goes mostly to quads, glutes and calves; swimming to back and shoulders; a long walk a little to the calves.
- **"Recuperación" counts sport like lifting**, on the muscle map and in the advice and availability of "Hoy". The workout order changes only if a sport leaves a muscle loaded.
- **"Series" shows sport next to the sets**, as "10 + 4" and a striped part of the bar. The "Deporte" button turns it off. The 10-20 reference still looks only at sets.
- Each muscle lists the sports that load it, and a logged sport says what it loaded most.
- "Elíptica", "Escaladora" and "Remo" among the common sports.

## [0.33.0] - 2026-12-29

A session of any sport, with the questions that fit it.

### Added

- **"Deporte" in the quick log and "Registrar otro deporte" in "Hoy"**: choose any sport when logging it, from yours, the common ones or typed. It joins "Tus deportes" when saved, with no need to add it first in "Perfil".
- **Each sport asks for its own details**: rounds and sparring in combat sports, games won and lost in racket sports, the score in team sports, and distance with pace or speed when running, cycling or swimming. All optional.
- Any past day can be chosen, not only today and yesterday, and a log saved under the wrong sport can be moved to another.

### Changed

- The form starts with the duration of the last session, shows effort in two rows with a word for it, and has a button to change the sport.
- The quick log has one "Deporte" button instead of one for each sport.

## [0.32.0] - 2026-12-29

Squash next to kickboxing, and a Muscles screen that tells one muscle from another.

### Added

- **Several sports at once.** "Ajustes" > "Perfil" > "Tus deportes" adds squash or any other sport. Each one has its icon, its days in the week, its log and its own part in the analysis. Two on the same day are two logs. The routine creator also takes several.
- Racket sports ask for games instead of rounds and sparring, and their knee and lower-back advice talks about lunges and matches.
- **"Progreso" in "Músculos"**: each muscle in violet, grey or amber depending on whether the exercises that train it directly go up, stay or go down, with the typical change. Without enough comparable workouts it says so.
- **Labels around the 3D body**, with a line to each muscle. They follow it as it turns, and a tap opens the muscle.
- **"Tu opinión" in "Ajustes"**: write it in the app and send it through the share menu to whoever invited you. Only the version and the kind of phone are added.

### Changed

- **The colour of a muscle is continuous**, from deep blue to ice. Before, 10 and 19 sets a week looked the same and the whole body was one flat blue.
- "Músculos" has three views, "Series", "Progreso" and "Recuperación". The four weeks or the current one are chosen inside "Series". The bars in the list use the colour of the body and say how far they are from the weeks before.

### Fixed

- A day in the week strip is ticked only when the sport planned for it is done.

## [0.31.0] - 2026-12-28

Loop in English.

### Added

- **Spanish or English**, chosen on the first screen and in "Ajustes" > "Apariencia y sonido". The whole app changes: screens, routines, exercises, the guide, exports and what screen readers say. A new person starts in the language of their phone; whoever already used Loop stays in Spanish until they change it.
- Changing the language does not touch the data. What you wrote stays as you wrote it, and it cannot be done with a workout open.
- **The bar understands English**: "2 eggs and rice", "slept 7 h", "weight 80".
- A program written in English (`meta.language: "en"`) stays in English, also with the app in Spanish.

### Fixed

- On narrow screens the rest clock no longer sits under its buttons.
- The guide chapter on injuries and scales had a paragraph of instructions and an incomplete table that did not belong there.

## [0.30.0] - 2026-12-28

A better looking workout, and a sticker for your own photo.

### Added

- **Transparent sticker** in "Compartir en historias", with or without the muscles. Copy it and paste it over your own photo or video.
- The exercise in front of you shows the muscles it works, lit on the 3D body. The camera travels from one muscle to the next when you change exercise.
- The end of a workout and its summary show the body with everything you trained that day.

### Changed

- **One set at a time**: load and reps are two large numbers with their buttons right below, instead of the same load written three times. The sets are a row of bars, and the progress on top has one segment per exercise.
- "Hecho" stays in view even when the content does not fit.
- **The 3D body**: fuller muscles and a wider back, no black gaps, studio lighting, deeper shadows and a soft glow around what you trained. The most trained muscle no longer turns white.
- The summary leads with the body and four large figures. Records lost their yellow frame.

## [0.29.0] - 2026-12-28

Your workout, ready for stories.

### Added

- **"Compartir en historias"**, in the summary of every finished workout: a 9:16 image for Instagram or WhatsApp with three templates. "Músculos" lights up what you trained on the 3D body, "Foto" puts the result over your photo, and "Marco" puts the photo in a card.
- The photo moves with one finger and zooms with two, or with a slider. A phrase is optional, and each figure can be hidden: record, improvements, duration, sets, kilos and date.
- The photo is not saved in Loop, and the shared image does not carry its location.

### Fixed

- Closing the share menu of a record downloaded the image anyway.

## [0.28.0] - 2026-12-28

A version for everybody: any age, more goals, and a way to share it on Android and iPhone.

### Added

- **"Empecemos por ti".** Name, email and age before the first question, all optional. The email stays in the profile on the phone and in the backups; nothing sends it.
- **Age.** From 13 to 17 and from 65 on: no maximal loads and at least 2 repetitions in reserve. Teenagers are told to train with an adult who knows, and get no fat-loss plan, protein goal or creatine. From 65 on there is balance work every day and no jumps.
- **Three goals:** "Bajar grasa" (strength and cardio, no diet), "Mejorar mi resistencia" and "Moverme mejor".
- **One day a week and 20-minute sessions.**
- **"Cuánto trabajo por semana":** less, recommended or more.
- **"Saltar lo que falta y ver mi rutina"** after the questions that keep the routine safe.
- **Installing on Android**, with one tap when the browser offers it and step by step when it does not. Inside Instagram or Facebook, where it cannot be installed, Loop says so and copies the link.
- **Ajustes → Compartir Loop:** a QR code, the link and how to install it on each phone. Only the link is shared.
- New exercises: balance, sitting and standing from a chair, and a row lying face down.

### Changed

- The app's name, description and link preview are for anyone, not about a macrocycle.

## [0.27.0] - 2026-12-28

Days with weights and another sport, and classes that can be corrected.

### Added

- **"Hoy también voy".** On a day with weights and a class, Hoy says what goes first, how long to leave between them and that extra cardio is not needed. The water target goes up from that moment. With the weights done, the class moves to the top.
- **Classes can be corrected and deleted**, with "Deshacer", and logged for yesterday. The last six are listed. Before, a mistake stayed in the training load forever.

### Changed

- The optional cardio of the program, inside the workout, says to skip it if there is a class that day or after sleeping less than 6 hours, as the guide already said.
- The icon for the other sport is a boxing glove, not a hand.

### Fixed

- A class marked the whole day as done in the week strip, even with the weights still pending.
- Hard sparring logged yesterday was only taken into account on Hoy after a check-in.
- The rest timer started after the last set of the workout.
- Going back with a sheet open left it on top of the other screen.

## [0.26.0] - 2026-12-27

A review of the whole app: settings you can find, and screens that say what happened.

### Added

- **The session summary compares with last time**: how many exercises went better, and the change of each one. In a deload week it does not compare, because lifting less is the plan.
- Records in Fuerza open the sheet of their exercise.

### Changed

- **Ajustes is a list of six sections** instead of one page eight screens long: Perfil, Tu programa, Gimnasio, Comida, Apariencia y sonido, Datos y copias. Nothing was removed.
- **Revisión semanal** shows only what you logged, in rows, and its comment about body weight is the same one Análisis gives.
- "Readiness" is now "Preparación", and "ACWR" is "contra tu mes", as a percentage. The explanation keeps the technical name.
- Before the cycle starts, Plan shows the first week.
- Dates in charts say "1 feb" instead of "1/2", and their legend is lighter.
- The phone no longer stores the Greek, Cyrillic and Vietnamese fonts.

### Fixed

- Messages at the bottom covered the main button and blocked it. Taps go through them now, only one shows at a time, and those with "Deshacer" last longer.
- Revisión said the weight was on pace without enough data, and could mention calories with calories hidden.
- `Plan → Ciclo 1` was blank without an imported cycle 1.
- The "Ciclo 1 / Ciclo 2 / Todo" filter was above the tabs it depends on.
- The demo numbered its weeks one behind the calendar.
- Volumen used a decimal point, and its empty week did not say so.

## [0.25.0] - 2026-12-27

Every exercise at a glance, Músculos fixed, and motion that explains what changed.

### Added

- **Progreso → Ejercicios.** Every exercise in one list, grouped by "Suben", "Sin cambio claro", "Bajan" and "Pocos entrenos todavía", each with its line, latest value and change in 6 months. Search by name or filter by muscle. Exercises without sets of your own are below, folded, with the cycle 1 estimate marked as such.
- **A sheet for each exercise**: estimated 1RM (or load, repetitions, time or distance, whichever fits), its line, best mark and every workout. It opens from Ejercicios, Progreso and each muscle.
- **From one muscle to the next** without closing: buttons at the top, or swipe over the body. The camera travels from one to the other.
- **Motion.** Numbers roll, lines draw themselves, bars grow, the selected option slides, and a sweep of light lights up the muscles. Sheets rise with a spring and close by dragging them down. With "Reducir movimiento" on, none of it moves.

### Changed

- The first screen of Progreso shows how many exercises go up, and three of them, instead of a single lift.
- A muscle lists every exercise you have done for it, not only five, and each one opens.
- The verdict of a muscle checks the range of the program first, then the general reference.
- "Qué dice la ciencia" only appears where there is a study. The rest says "Qué lo trabaja".

### Fixed

- **Músculos showed 0 everywhere, "Fresco" and an empty chart without saying why** when the only history was the cycle 1 estimate, or after weeks without training. It now says when the last real set was, that the estimate does not count, and how many sets the plan gives.
- **Going back with a muscle open left Músculos.** It now closes the sheet and the list stays where it was.
- The weekly average of someone who had just started was divided by 4 weeks. It now uses only the complete weeks since the first set.
- Sets by time or without weight said "sin carga". "1 días" is now "1 día".
- If the phone dropped the 3D body and did not give it back, figures stayed blank. They are drawn again.
- After weeks without training, "Lo más importante ahora" said every muscle was low.
- On 320 px screens some titles, options and rings overlapped.

## [0.24.0] - 2026-12-25

Loop for people who start from zero: routines for the equipment they have, block after block.

### Added

- **Four ways to train**: weights and machines, calisthenics, functional, or gentle with mobility. Calisthenics picks the variant for each level and can practise a skill (handstand, L-sit, front lever, muscle-up). About 80 more exercises.
- **Your own machines and exercises.** Add one when creating a routine, while changing an exercise, during a workout or in Ajustes: a name and what it does, in plain words. Taking it off the list keeps what was trained with it.
- **Order.** Move days and exercises with arrows before starting. In a routine already started, "Cambiar orden" is in each day of Plan and in the list of a workout, and Ajustes → Tu semana says which session goes first. Sets already logged stay with their exercise.
- **Getting back to an area.** 14 joints and muscles to look after or get back to. Loop adds easy work for an area only after the person says a professional saw it; until then the area only rests. They can add the exercises their professional gave them.
- **Why you train.** Two optional questions: the reason, also in their own words, and what made them stop before. The reason comes back after a week without training and when a block ends. What stopped them brings a tip each, and tiredness also fewer sets. Editable in Ajustes.
- **Cardio and mobility** at the end of each day, if wanted.
- **Machine by machine.** "Elijo lo que tengo" lists 21 pieces of equipment in three groups, with "Marcar todo". There are about 30 more exercises.
- **Change an exercise** before starting: tap it in "Tu rutina" and pick another one of the same movement. **"No hay …"** rebuilds the routine without that machine.
- **"Sustituir ejercicio" offers options** during a workout of a routine made in Loop, only with the equipment the person has. It was always empty.
- **The next routine.** When the block ends, Hoy offers "Crear mi siguiente rutina" with the previous answers filled in. It can also be done at any time from Ajustes. Past workouts, loads and records stay, and each past workout opens with its own exercises. Loop makes a copy first.
- **"Sobre ti"**, all optional: name, weight (only to work out protein) and whether you take creatine.
- A guide chapter for these routines: "Cómo funciona tu rutina".

### Changed

- Without a weight there is no protein goal, and people who do not take creatine no longer see it. Before, they saw the numbers of the example program.
- Legs are placed away from the days of the other sport when the week allows it. When it does not, "Por qué es así" says so.
- Beginners in a gym start with loaded exercises instead of push-ups when there is a machine or a weight for that movement.
- Texts say "Tu rutina" or "Tu programa" unless there is a cycle 1.

### Fixed

- Hoy counted more minutes for a day than the screen where the routine was made.
- Routines made in Loop used the warm-up of the example program, with bands, a pull-up bar and jumps, even without equipment or after a health "yes". They now have their own: 6 minutes, no equipment, no jumps, and adapted to the areas to look after.
- **Progreso → Fuerza crashed** with any routine made in Loop, and the other tabs stayed broken until leaving the screen.
- On small phones the bottom bar covered "Ver mi rutina" when creating a routine from Ajustes.
- The routine said it kept heavy legs away from the other sport without checking.

## [0.23.0] - 2026-12-25

A routine made for each person, from a few questions.

### Added

- **"Crear mi rutina"** on the welcome screen: goal, experience, days (2 to 6), minutes, where you train, health questions, areas to look after, another sport and a priority. One question per screen.
- **"Tu rutina"** shows the week, the minutes of each day and **"Por qué es así"**: one line per decision with its source.
- **Health questions** based on the topics of the PAR-Q+. A "yes" makes the plan gentle (10 to 15 reps, 3 or 4 in reserve, steady exercises, no jumps). Chest pain, fainting or medical supervision ask to talk to a doctor first, and "Empezar" waits for "Entiendo". The answers are not saved with the plan.
- **Plans of 4, 5 and 6 days** (torso y pierna, empuje y tirón). Programs can now have days D, E and F; "Tu semana" takes the number of days of the program.
- **Ajustes → Tu programa → "Crear una rutina nueva"**, before the first workout of the current program, and "Por qué tu rutina es así".

### Changed

- The welcome screen offers the example program of 16 weeks as a second option.
- The double progression of accessories also covers compound lifts without a fixed load, as in built routines.

## [0.22.0] - 2026-12-25

Loads that adjust during the workout, and suggestions that learn from what happened.

### Added

- **The load of the next set.** If a set was harder or easier than planned, the rest screen proposes a load for the next one and says why. It also works from the top set to the backoffs, and in the list. Nothing changes unless you tap "Usar".
- **"Lo que te sugerí"** in Análisis → Tu plan: which accepted suggestions worked, in the first workout with that load. The workout summary shows the ones you tried that day.
- **An accessory increase that did not work** proposes going back to the previous load.
- **Two "no" in a row** to raising an exercise stop that suggestion for 4 weeks. "Reactivar" brings it back.
- The Guide explains the rules, with sources.

### Fixed

- "Sigue:" during the rest showed the load of the plan even if you were using another one.
- Suggestions without an answer whose week had already passed kept showing up, and accepting them did nothing.

## [0.21.0] - 2026-12-24

A search for bugs: tests that try to break the app, every screen in four situations, and thousands of random taps.

### Fixed

- **After a very hard week 7, accepting the suggestion raised the deload**: up to +20 kg in the squat, in the week that should be light. No suggestion changes the deload week anymore; it moves to the week after.
- **Finishing the deload as planned suggested raising almost everything**, because it is easy on purpose. It suggests nothing now.
- An easy top set in week 7 gave two increases for the same exercise.
- **Accepting a suggestion with a double tap added the load twice.**
- **A workout left open counted the whole night**: 14 hours of training load. It now counts up to your last set.
- **Moving a session onto a day with another session made that one disappear from the plan**, and moving it twice left it on two days.
- **The home screen never showed your other sport as the plan of the day**, because of a condition that was always false.
- With an old paused workout, "Continuar" opened that one instead of the one in progress.
- The load proposed for an accessory could come from an estimated set, and an accepted increase was lost if there was a deload in between.
- The weight rate said "0" after weeks without weighing yourself. It now needs 4 weigh-ins and a recent one, and otherwise says that weigh-ins are missing.
- After a call or a locked screen, the rest timer could stay silent on iPhone.
- "Deshacer" for water and food removes exactly that entry.
- A link to a workout that does not exist left you without a way back.
- The example data reaches yesterday, so "Tu semana" is complete.

### Added

- Finishing a workout without any set offers to discard it.
- "Deshacer" after writing your weight, waist or arm.
- Moving a session warns when the day is taken or next to another gym day.
- The quick bar understands "litro y medio de agua", "dormí siete horas", "78,4 kg", "brazo 36" and "entrenar".

### Changed

- Typed values have sensible limits: a class of 99999 minutes or a cycle that starts in 1998 are not saved.
- Tabs and small links are 44 px tall, easier to touch.
- Texts use the name of your sport instead of always "Kickboxing".
- "no llegas" is now "sin fecha a este ritmo".

### Tests

- Each bug has a test that failed before the fix. Every week of the program is checked with four levels of effort: no suggestion touches the deload.

## [0.20.0] - 2026-12-24

The body is now in 3D.

### Added

- **A 3D body with real anatomy** in Músculos, Progreso, Hoy and the weekly stimulus: each muscle has its shape and its color, under glass-like skin. Turn it with a finger, or with the button to see the other side.
- **A preview of the muscle you touch**: it lights up under the finger and its number appears at the top. When you let go, the camera flies to it, and "Ver detalle" opens everything else.
- In the detail of a muscle, the camera goes from the whole body to that muscle.

### Changed

- The flat drawing stays as a fallback for phones that cannot show 3D.
- The body works offline: it is one file of 342 KB, saved with the app.

### Tests

- The file has all the muscles of the app, the size of a person and an angle for each muscle. In the browser: turning, touching a muscle, opening its detail, and the flat drawing without 3D.

## [0.19.0] - 2026-12-24

An analysis you can trust: it compares you with yourself, says how sure it is, and stays quiet when the data does not support an answer.

### Added

- **"Tu semana contra lo tuyo"**: sleep, readiness, soreness, stress, motivation, load, protein and water of the last 7 days against the range that is normal for you, worked out from your 6 previous weeks. What falls outside comes first. Progress shows the summary.
- **"Qué te ayuda y qué te frena"**: compares your days with and without enough sleep, your usual bedtime, kickboxing, hard sparring, protein and water, for your strength and for how you wake up. Each one shows its margin of error, and what is still missing.
- **Why a lift is not going up**: the analysis checks workouts, sleep, weight, protein, sets, effort and hard sparring for you, marks what is failing and suggests where to start.
- **Sleep you are missing** in the last 7 days, and how much your bedtime moves.

### Changed

- **Analysis has three views**: "Tu semana", "Patrones" and "Tu plan", instead of one very long page.
- What comes first depends on how much it matters: missing workouts, pain and sleep before creatine.
- A change is shown in color only when it is larger than your normal variation.
- Weight says its rate with a range, and says so when there are not enough weigh-ins to tell.

### Fixed

- **The analysis found patterns that were not there.** With simulated data without any relation, the old comparisons showed at least one "pattern" in 69-89% of cases; now it is 9%. With stable strength and 3 or 4 workouts, it said "subiendo" in about 35% of cases and "bajando" in about 20%; now each is about 6% or less. The price is waiting longer: at least 4 workouts of an exercise.
- **Workouts without equipment did not count in the training load.** They do now, and the analysis says when a workout has no effort recorded.
- In the first weeks the load ratio looked like a sudden increase. It now appears with 3 weeks of data.
- The load no longer seems to drop every morning before training.

### Tests

- The statistics are checked against published values, and simulations keep the rate of false findings low on every run.

## [0.18.0] - 2026-12-24

A new look, with your training and your data in plain view. Also phase 1, part 2 of 3, the server for accounts, which the app does not use yet.

### Added

- **A new body map**, with real anatomy from the front and the back. It shows 4 weeks, this week or recovery, and tapping a muscle opens its detail: sets per week, frequency, closeness to failure and exercises. The workout on Today lights up the muscles it trains.
- **Trends you can read**: sleep, readiness, protein, water, weight, strength and measurements each show their number, how much it changed and a chart for 7 days, 28 days or 6 months. Tap the chart to read one day or week. Days without records stay empty, never zero.
- **Progress opens with your last 7 days** in three rings (readiness, sleep and load), the muscle map, your strength, and your main numbers against your own 28-day average.
- **Your week on Today**: what you did, what is coming and today.
- **"La última vez"** in each set of the workout: the best set of your last session with that exercise. A bar at the top shows how far along you are.

- **One set at a time**: the workout shows the exercise, the load and one button, "Hecho". The same ring then counts the rest, and there you can say how many more reps you had left. "Lista" goes back to the full list, and Loop remembers which one you use.
- **One-tap check-in**: "Bien" saves a normal day, and can be undone. "Algo va mal" opens the check-in with a normal day filled in, to change only what is different. Hours of sleep that were assumed never count in your sleep averages.
- **"Registra o busca algo"**, inside the "+" button: write "un litro de agua", "dormí 7 h y media" or "sentadilla". It understands set phrases, on the device and without a connection. It always shows what it is going to save, and says so when it does not understand.
- **Accounts server** (`supabase/`): tables and permissions, sync with conflicts resolved field by field, authorizations, devices, export and account deletion. By invitation only.
- **Server** workflow: tests on a local Supabase in every pull request; on `main`, migrations wait for the owner's approval and for a recent backup.
- [docs/server.md](docs/server.md): setup, daily use and what the app can rely on.

### Changed

- **New look**: cards on a darker background, large thin numbers and larger small text. Two colors, one job each: orange for what you can do now, ice blue for your data.
- **Today shows the workout itself**: "Gimnasio" or "Sin equipo", day A, B or C, its first exercises and one button to start. Below, one tap each for water, protein and creatine; "Ver todo" opens the rest of the day.
- **Plan** opens with this week, day by day, and a bar with the weeks of the cycle. The calendar, blocks, goals and accepted adjustments open below.
- **Bottom bar with icons**: Hoy, Plan, "+", Progreso and Guía.

### Tests

- The commands of the text field, the order of the sets, the last session of an exercise, the one-tap check-in and the trends (periods, comparisons and empty days).
- End to end: a workout set by set, including double taps, the text field, "Sin equipo" in plain view on Today, the muscle map and the charts. The accessibility check now covers the workout, the rest, the sheets on Today, more tabs of Progress and the light theme.
- Permissions of every table and function, invitations, authorizations, conflicts, and three devices that edit at random and lose answers, 25 times.
- The check for secrets in this repository also looks for Supabase keys and database addresses.

## [0.17.1] - 2026-12-24

### Fixed

- **Two quick taps could save a set twice.** If the second tap arrived before the screen marked the set, Loop added another row, which counted twice in volume. Each set of a workout now has one row: tapping "como planeada" again changes nothing, and saving from the sheet corrects the set that is there. Sets that were already repeated are left as they are.

### Tests

- Unit and end-to-end tests for bursts of taps. The offline workout test now waits for each set and checks the exact number saved.

## [0.17.0] - 2026-12-24

Phase 1, part 1 of 3: the device gets ready for accounts. No network, and nothing changes for people without an account.

### Added

- **Safety copies**: before updating its database, importing, replacing, changing the program, or loading or deleting demo data, Loop saves a full copy on the device. If it cannot, it changes nothing and says so. **Copias de seguridad en este dispositivo** in Settings lists them, saves them to a file and goes back to one.
- **Preview before "Fusionar"**: how many workouts, sets and days are added, updated, already there or left as they are.
- "Guardar un respaldo primero" inside "Borrar todos mis datos".

### Fixed

- **"Fusionar" could overwrite workouts.** It matched rows by their internal number, so workout 12 of another phone replaced workout 12 here, even if they were different days. It now matches them by what they are, keeps the latest edit and repeats nothing.
- Accepting the same suggestion on two phones and combining them no longer raises the load twice.
- "Reemplazar" with a file without photos no longer deletes the photos.
- Closing the share sheet without saving no longer counts as an export.

### Changed

- Database v4: only adds an index and two empty tables. No existing row is rewritten.
- New and edited rows carry an identity that is the same on every device (`uid`) and the date of their last change (`updatedAt`).
- "Reemplazar" and "Recuperar" wait until the workout in progress is finished.

### Tests

- Unit: updating a 0.16 database, a failed or incomplete copy, going back to a copy, change capture in the same transaction, and 25 pairs of phones that drift apart at random and are combined.
- E2E: opening the app over a 0.16 database, and what the person sees when the copy fails.

## [0.16.0] - 2026-12-24

First version for other people to use Loop.

### Added

- **Welcome screen for anyone**: height, weight, goal, an optional second sport and, if they want, their best recent set for squat, bench press and deadlift. Loop scales every load in the template to those marks; without marks, loads are chosen by effort (RIR).
- **Tu programa** in Settings: import an own program or cycle 1 history (JSON), export it, and go back to the template. Program and history live only on the device and travel inside backups.
- **"Ya uso Loop"** on the welcome screen: restore a backup or import a program before starting.
- **Second sport with its own name**: kickboxing becomes whatever sport each person types. Empty means strength only, with no sport days or logging. Existing users keep Kickboxing.
- **Enviar comentarios** in Settings: opens an email with the version filled in (only when the repository variable `FEEDBACK_EMAIL` is set).

### Changed

- The site no longer publishes anyone's program or history: `programa_macrociclo2.json` and `historial_macrociclo1.json` are gone, replaced by `programa_plantilla.json`, with no profile, injuries or gym.
- The Guide builds the profile, goals and weight checkpoints from each person's data. Chapters no longer name specific injuries or body weights.
- "Exportar todo" is now "Guardar respaldo en Archivos" and explains how to save it to iCloud Drive.
- Database v3: only adds the `files` table. Replacing with an older export does not erase the saved program.
- The check-in asks about "Dolor de rodilla", without naming a side.

### Infrastructure

- CI on every pull request (check, WebKit e2e and clean build); publishing reuses it. Claude Code can work from the cloud with `CLAUDE.md` and a setup script.
- A test keeps personal files, backups and keys out of the repository.

### Tests

- Unit: the template carries no personal data; load scaling with and without marks; the person's weight and protein; the template is not modified. The test history is made up.
- The example history has invented loads; before, it still had the real cycle 1 loads.
- E2E: the welcome screen fills in height, weight, sport and the template's reference marks. Cycle 1 tests import the example history from Settings.

## [0.15.0] - 2026-12-20

### Added

- **No-equipment training**: a 4-week block with 3 sessions per week (push and quads; posterior chain and pull; athlete and arms) using the floor, a chair, a table and an optional backpack. It uses the usual workout mode: timer, supersets, substitution with easier or harder variations, and extra sets.
- On Today, **"Dónde entrenas hoy" (Gimnasio / Sin equipo)**. Between cycles and in paused weeks it defaults to Sin equipo; the choice applies to that day only.
- Express option: supersets only (20-25 min).
- No-equipment sets count in Muscles, recovery and Analysis ("Sin equipo: N sesiones en 4 semanas"; a notice after 10 days without strength training). They do not count as cycle 2 sessions or toward records.
- Guide → **Sin equipo**, and section 13 of "La ciencia aplicada a ti" with 5 new references.
- No-equipment exercises are in the exercise library.

### Changed

- A no-equipment session summary shows reps instead of tonnage.
- Today's headlines between cycles and during pauses mention the no-equipment option.

### Fixed

- Editing an already logged set removed its cycle and source. They are now kept, and affected sets read correctly without touching the database.
- Accessibility: the name of each set's buttons includes what is shown on screen.

### Tests

- Unit: valid no-equipment program without touching cycle 2, muscles and variations, volume per week, duration, RIR, block week and reset, sessions of the week, sets without 1RM, editing a set keeps its cycle, Analysis findings.
- E2E: a full no-equipment session from Today (backpack, substitute, summary, Today, Gym, Analysis); accessibility of no-equipment workout mode; between-cycle tests choose Gym.

## [0.14.0] - 2026-12-10

### Added

- **Plate calculator in pounds** (default): builds the lb load closest to the plan's and says how many kg it is ("En la barra: 200 lb = 90,7 kg"). Switch between lb and kg in the calculator itself or in Settings → Gym (bar and plates in lb).
- Warm-up sets in lb.
- When logging a barbell set: its lb equivalent and "Usar 90,7 kg" to record what you actually lifted.
- Check-in: every number on the scales has its word (1 Nada … 5 Mucho), "Lo que más restó" and, with 7 check-ins, how you compare with your normal.

### Changed

- **The check-in brings in the sleep you already logged** that day (hours and quality) and says where it comes from. Logging or correcting sleep afterwards updates the day's check-in and its score.
- Check-in sleep is measured against the program's target (7.5 h), and with under 6 h the day is never green (capped at 74).

### Fixed

- The check-in and the sleep log appeared empty even when the day already had data (they read before the database responded).

### Tests

- Unit: lb ↔ kg, closest buildable load (lb and kg), ramp in lb, sleep against the target, cap for short sleep, what subtracted, your normal, sleep → check-in sync.
- E2E: the check-in brings in sleep and updates when it is corrected; calculator in pounds; check-in accessibility.

## [0.13.0] - 2026-12-08

### Added

- **Describe your food**: in Log → Food, type what you ate ("arroz con pollo, ensalada y un jugo", "2 huevos con arepa", "almuerzo ejecutivo") and the app estimates the protein, with home portions, a range, the source (USDA, ICBF 2017 or typical recipe) and the words it did not recognize. No weighing; correct with − / + and reopen later. "Repetir" logs a dish again in one tap, and there is Today/Yesterday.
- **Analysis** (Today → Analysis): an on-device, offline analyst that reviews consistency, strength, power and kickboxing, muscles, arms, body, food and recovery. Each finding says what to do, with how much data and how confident it is; without enough data it says what is missing.
- **8-week trends** (sets, main lifts, weight, arm, protein, sleep, readiness, kickboxing).
- **Your forward plan**: the sets the plan gives each muscle versus 10-20 per week, concrete extra sets for the ones that fall short (only if you recover well, without changing the program) and a list for the next cycle, with references.
- "Lo que veo" on Today: the Analysis's main finding.
- Settings → Food: "Solo proteína" (default) or "Proteína y calorías".
- Guide: how to log without weighing, why protein only, and three new science sections (all muscles, athlete, what the Analysis is).

### Changed

- Food shows **protein only** by default, with "Mínimo cubierto. Lo demás, come tranquilo." Calories are still stored and can be enabled.
- Days with estimated dishes do not feed the calorie model.
- Progress: patterns move to the Analysis.

### Data

- New optional fields on meals (`estimated`, `items`, `veg`) and in settings (`nutritionMode`). Nothing existing is modified.

### Tests

- Estimator: connectors, compound dishes, grams and sizes, unknown words, priority of your own meals, reference values.
- Analysis: consistency, strength slope, per-muscle averages over complete weeks, protein without calories, pain and sleep hold back extras, forward plan, trends, no data means nothing invented.
- E2E: describe a dish and correct the portion; the Analysis opens without data; Analysis accessibility.

## [0.12.0] - 2026-12-08

### Added

- **Readiness** on Today: % for gym and for kickboxing (high, medium, low) from your check-in, the muscles still loaded and whether you did gym yesterday. No check-in, no number. "Por qué" shows what it is made of and how it is computed.
- **Quick workout**: the week's session in compact form and a kickboxing row (log a class and the rounds clock).
- **Your day**: water (+600 ml in one tap), creatine, protein, calories, sleep and weight in rows with a thin bar.

### Changed

- Today, redesigned: cleaner, few colors and details one tap away. The day's recommendation sits on top in one line.
- The stimulus map is no longer on Today (it remains in Progress → Muscles).

### Tests

- Readiness: no check-in means no number, cut-offs, gym deductions (session muscles, gym yesterday) and kickboxing deductions (joints, legs), and it never goes below 0.
- E2E: Today with a check-in (gauges, why, quick workout and creatine in one tap); gauge accessibility.

## [0.11.0] - 2026-12-08

### Added

- **Extra sets**: "+ Serie extra" on each exercise during a workout (and when editing). They count toward records, charts and muscles, but not toward progression rules.
- **Edit a finished session**: the summary shows what you did and "Editar sesión" (correct or delete sets, add extras, change date, duration, RPE and notes).
- **Delete or discard a session** you did not do ("No la hice: descartar" in progress, "Borrar" when finished), with confirmation and undo. If it was the workout that started cycle 2, it offers to return to the previous start date.
- Deleting a set has undo.

### Changed

- The workout header and summary say how many extra sets you did.
- `extra` column in the sets CSV.

### Tests

- Delete and undo (session, sets and pending suggestions; accepted ones stay), never delete or move imported data, changing the date, and extra sets excluded from progression rules.
- E2E: extra set, editing a finished session (delete a set with undo, change RPE), discarding cycle 1 W17 with undo, and discarding the workout that started cycle 2.
- More stable E2E when tapping all sets.

## [0.10.0] - 2026-12-08

### Added

- **Log cycle 1 week 17**: on Today, "Tu entreno" between cycles has "Ciclo 1 · S17" / "Ciclo 2 · S1". When starting you choose "La hago hoy" or "Ya la hice" and the date. Also from Plan → Cycle 1 → "Registrar esta sesión". Estimated data stays and still does not count; logged data counts.
- **Progress → Muscles** (first tab): body map in 3 modes (this week, 4-week average, recovery), per-muscle detail (sets, frequency, proximity to failure, 8 weeks, exercises and their progress, verdict) and a table of all muscles.
- **Arms**: biceps and triceps versus what the plan calls for, your arm exercises and the arm measurement with its trend.
- **Arm measurement**: + → Arm (cm, with a measuring protocol). New column in the daily log CSV.
- **Guide → La ciencia aplicada a ti**: a review of the evidence (volume, frequency, RIR, arms, rest, kickboxing and weights, nutrition) with references.

### Changed

- Progress opens on Muscles. The Cycle 1 / Cycle 2 / All selector only appears on Strength.
- Cycle 1 exercises not in cycle 2 count toward their muscles.

### Fixed

- Starting a session could create two identical sessions; it is now atomic.

### Tests

- Per-muscle metrics (fractional sets, average over complete weeks, frequency, RIR, per-exercise trend, plan range) and a single session with two simultaneous calls.
- E2E: logging Day C of W17 with a past date, and Progress → Muscles with the arm measurement.

## [0.9.1] - 2026-12-08

### Fixed

- Before cycle 2 (preseason and transition) there was no way to start a workout from Today. "Tu entreno" now shows Day A, B and C of week 1; starting one confirms that cycle 2 begins this week and opens the session. In the Plan, "Empezar el Ciclo 2 con esta sesión" in week 1.

### Tests

- E2E: before cycle 2, Day B is started from Today and Day C from the Plan.

## [0.9.0] - 2026-12-07

### Added

- **Any session of the week, whenever you want**: Day A / B / C buttons on Today and "Hacer esta sesión hoy" in the Plan.
- **600 ml bottle**: "+600 ml · termo" on Today and in quick logging (one tap, with undo); the size is changed in Settings → Your week.
- **Weekly stimulus**: body map (front and back) with each muscle's effective sets versus what the program plans that week; details when tapping a muscle. On Today and in Progress → Volume.
- **Recovery**: a map view with muscles fresh, recovering or loaded based on your sets from the last 3 days.
- **Recommendation of the day**: train, easy or rest, with the reason and its source (program, check-in or your data), and another session if the chosen one loads muscles that are still loaded.
- **Clock**: rest with a ring and full screen during the session, manual rest, and a Clock page with kickboxing rounds (presets, pause, tones and 3-2-1).

### Changed

- Today's workout card is now "Tu entreno" (recommendation + buttons); "Elegir otra sesión" was removed.
- The rest bar says what is next with load and reps.
- "Próximo" on Today only appears outside the active cycle.

### Tests

- Stimulus, recovery and recommendation (rest after training yesterday, suggest another session if muscles are loaded, red check-in, sparring, sleep), and the rounds clock (phases, pause, end).
- E2E: on a Saturday Day C is chosen and started, manual rest, a session from the Plan, the bottle in one tap, and the full-screen Clock without hitting the iPhone 17 Pro's island.

## [0.8.0] - 2026-12-07

### Added

- **Train on the days you can**: Today shows the week's missing session on any day ("Te falta la del lunes · hazla hoy", "¿Vas al gym hoy? Adelanta la del miércoles"), how many you have done ("Semana: 1/3 sesiones") and "Elegir otra sesión".
- **Start cycle 2 this week** from preseason or transition, with confirmation; it moves the start date without deleting anything.
- Settings → **Your week**: which days you go to the gym (3), to kickboxing or neither; the date you start kickboxing (before that it counts as rest) and the creatine dose. On Today's kickboxing card, "Aún no empiezo" sets it in one tap.
- **An energy model that learns your real expenditure** (a Kalman filter with your weigh-ins and your complete food days): expenditure ± uncertainty, confidence, a calorie target for gaining and a chart in Progress → Nutrition; a calorie bar on Today.
- Food: kcal on each log and in the library, a pencil to set a meal's kcal (it fills past logs that had none), "Ya registré todo lo de hoy" and a notice for meals without kcal.

### Changed

- Creatine: 3 g by default (what you take), configurable.

### Fixed

- Meal templates could appear duplicated in the library.
- The kickboxing date label in Settings no longer includes the button or the help text.

### Tests

- Flexible week (session done on another day, no reuse of sessions, custom template week, kickboxing from), energy model (converges, ignores incomplete days, compensates for under-logging), concurrent seeding without duplicates, and kcal that only fills what was missing.
- E2E: on a Saturday the missing session is done by choosing another one, and then "Continuar entreno" appears.

## [0.7.0] - 2026-12-04

### Added

- **Macrocycle 1 history**: "Importa tu Macrociclo 1" card on Today (17 weeks, 51 sessions, 3 measurements, 5 marks), one-tap import, idempotent and undoable from Settings. Sessions are stored as _estimated_ (ranges at the lower value, RIR = 10 − higher RPE), the marks you reported as _reported_, and week 14's incline press with your reported mark. Measurements only go into days without your own log and are marked as approximate.
- **Review your cycle 1** (Progress): week by week, "Así fue" or "Cambiar" (kg, reps, RIR) on key sets, with "Semanas revisadas: n/17". It can be left half done.
- Progress with a **Cycle 1 · Cycle 2 · All** selector: estimated e1RM (dotted), reported and confirmed (dots), logged (line), plan and W15 target, transition band and legend. Weight projection to the target. "Ciclo 1 en números" card and a records board with the source (baseline, reported, confirmed or logged) and "Completar reps" for marks without reps.
- Plan → **Cycles**: Macrocycle 1 read-only with the real days of the week.
- Today: the last cycle 1 session (Friday of week 17) is logged for real; between December 5 and the start of Cycle 2, a **Transition** card with the days left and the best of cycle 1.
- Settings → **Display**: measured safe areas, viewport, density, app mode and version. Settings → **Macrocycle 1**: move the start date, import or undo.
- Launch screens for iPhone 17 Pro and 17 Pro Max.

### Changed

- **Design for iPhone 17 Pro and the Dynamic Island**: a single top chrome (a strip behind the status bar + stacked notices below), large titles that compact on scroll, 44 px corner buttons 8 px from the safe area, sheets and timer above the home bar, corners concentric with the screen, `100dvh` and no bounce that reveals the background.
- The new-version notice recommends exporting a backup before updating (with a button) and does not allow updating during a workout.
- Plan sessions as cards on iPhone (the table was cut off), aligned check-in, water with 1 decimal and creatine as a checkbox.

### Fixed

- Safe-area classes no longer clash with padding (`pt-*`/`pb-*`); a test prevents it from now on.
- Empty states and notices that ended up under the island; double safe area with the session-in-progress notice.
- Overlapping block diagram labels, vibration text in Settings, inconsistent `theme-color` (now dark and light).

### Tests

- Migration of the v0.6.0 database to v0.7.0 with sample data: everything stays identical and only `cycleId` and `source` are added.
- History: exactly 51 sessions, loads equal to the JSON, no duplicates on re-import, undo keeps your data.
- "iPhone 17 Pro" E2E (WebKit, 402×874, DPR 3) with a simulated safe area: walks through every screen and state, at the top and scrolled, and fails if anything hits the island, the status bar or the home bar. Screenshots are kept as a workflow artifact.

## [0.6.0] - 2026-12-04

### Changed

- New Apple-inspired "glass" design: background with diffuse colored light, translucent blurred cards, a floating tab bar, glass sheets and notices, large titles, iOS-style grouped lists, segmented controls and the system font (SF Pro on iPhone). Works in dark and light themes.
- Rest timer as a floating glass bar; completed sets in green with a round check.
- Ring and chart colors from Apple's system palette.
- Each screen opens at the top instead of keeping the previous screen's scroll position.

### Fixed

- **The app crashed when finishing onboarding if the start date was in the future** (preseason): Today read the settings before they loaded (`Cannot read properties of null (reading 'startDate')`). Settings, calendar and load adjustments now load once for the whole app and no screen sees them empty.
- New E2E with 4 onboarding cases (preseason, cycle underway, start not on a Monday, finished cycle) that walks through every screen without errors.

## [0.5.0] - 2026-12-04

### Added

- Your data: Settings (profile, bar and plates, schedules, theme, sound), JSON export/import validated with Zod (merge or replace) and CSV of sessions, sets, days and meals.
- Encrypted backup to GitHub (AES-GCM 256, PBKDF2-SHA-256 600,000 iterations) with a backup list and restore; token optionally encrypted.
- `.ics` calendar with the 48 sessions and kickboxing, alarm 60 minutes before.
- Progress photos with ghost overlay, timer and before/after comparison.
- Demo data (6 weeks) that can be cleared with one tap.
- Persistent storage and usage; erase all data with double confirmation.
- Tests: encryption, backup → restore round trip, wrong passphrase, CSV, demo. E2E with Playwright (iPhone 13) and axe, also in CI.

### Fixed

- Today could crash on the first render (day plan not yet computed).
- Accessibility: names of Today's rings, block diagram contrast, focusable scrollable tables, ARIA attributes for tabs and radios.
- Error boundary: a failing screen no longer leaves the app blank.

## [0.4.0] - 2026-12-03

### Added

- Offline guide: manual chapters, installation, iOS shortcuts, backup and a searchable exercise library.

## [0.3.0] - 2026-12-03

### Added

- Progress: real vs plan vs target e1RM, records, weight with trend and projection, body composition and FFMI, protein, water, creatine, sleep, readiness, sRPE and ACWR, volume per muscle, findings.
- Weekly review with "Copiar resumen para Claude".

## [0.2.0] - 2026-12-03

### Added

- Daily log (+ sheet, water, food with templates and scanner, weight, body fat, waist, sleep, creatine, kickboxing) and check-in with readiness.
- Full guided workout and a progression engine with reversible suggestions.

## [0.1.0] - 2026-12-03

### Added

- Foundations: Vite + React + TS, installable offline PWA, icons, GitHub Pages deployment, onboarding.
- Plan: JSON validation, calendar engine with Colombian holidays, Plan and Today screens.
