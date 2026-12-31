# Technical decisions

Log of decisions and deviations from the specification, with the reason for each. UI strings are quoted in Spanish, as they appear in the app.

## Name and repositories

- The app is called **Loop** (not Forja), at the user's request. Repository `juanfehs/loop`, base `/loop/`, URL https://juanfehs.github.io/loop/. The backup repository is called `loop-data` instead of `forja-data`.
- The JSON schema keeps its identifier `forja.program/1`: the program file was not modified.

## Stack

- **Vite 6 + React 18 + strict TypeScript + Tailwind 3**, HashRouter (GitHub Pages does not rewrite routes).
- **Dexie 4** on IndexedDB, **Zod 3** for the program and for imports, **date-fns** only where needed.
- **uPlot** instead of Recharts: ~45 KB versus ~150 KB, and time-series charts are its use case.
- **Inter** self-hosted with `@fontsource-variable/inter` (no third-party CDNs).
- **Vitest 3** (v2 shipped its own Vite 5 and clashed with Vite 6 types).
- npm 11 blocks install scripts: only `esbuild` and `sharp` were approved (`allowScripts`).
- Initial bundle ~128 KB gzip (< 250 KB). Screens and the barcode reader (`@zxing/browser`) load on demand.

## Dates

- Every local date is a `YYYY-MM-DD` key built with local getters (America/Bogota time zone). Never `toISOString()` for local dates; a test checks that 20:30 is still the same day.
- Colombian holidays are computed (Emiliani law + Easter), with no external service.

## Calendar

- Calendar adjustments: **pause** a week, **repeat** a week, **move** a session to another day and **bring the deload forward** (inserts week 8's content and shifts the rest). All reversible.
- A week with a holiday does not move by itself: it is flagged and the user decides (pause or move), because the gym does not always close.

## Progression

- Displayed loads are exactly those in the JSON; they only change if the user **accepts** a suggestion, and they are stored as an adjustment (delta or absolute per week range) that can be undone.
- The general rule "top set at RIR 3 or more → +2.5 kg" is **not** applied in week 1: it is a re-entry week with a target RIR of 3-4. Instead the manual's rule for incline and military press applies: if they end at RIR 4 or more in week 1, +2.5 kg is suggested for weeks 2 to 4.
- No suggestion changes the deload week, and the deload itself suggests nothing (v0.21.0). The rules of the program do not mention it, but "repeat this load" after week 7 put +20 kg in a week that is light on purpose, and an easy deload says nothing about the next load. What applied to week 8 applies to week 9. In week 7 the top set follows only its own rule (block 3).
- The length of a session leaves out more than an hour without sets at the end: the session was left open. The length multiplies the training load, so one forgotten night would distort it for four weeks.
- One-tap logging uses the first value of the target as RIR (`rirTarget[0]`).
- e1RM = load × (1 + (reps + RIR) / 30), only for 1 to 12 reps. For the weighted pull-up, body weight (trend) + added weight is used, and the equivalent added weight is shown.

## Readiness and insights

- Formula from the specification (sleep 30, soreness 20, stress 15, motivation 15, joints 20, sparring −10). Knee or lower back > 3/10 flags the affected exercises with a warning. No medical claims.
- Findings appear only with n ≥ 6 pairs and at least 3 in each group. Differences under 1 % are reported as "practically the same", with no direction, because with little data they are noise.

## Timer

- Based on timestamps stored in `localStorage`, refreshed with `requestAnimationFrame` and a single `setTimeout` at the end. No `setInterval` (the linter forbids it). Sound through Web Audio unlocked on the first tap, vibration where available and a screen flash (a silenced iPhone makes no sound).

## Backup and privacy

- AES-GCM 256, PBKDF2-SHA-256 with 600,000 iterations, 16-byte salt, 12-byte IV; file `{ v, kdf, salt, iv, ciphertext }` in base64. Uploaded to `backups/YYYY-MM-DD_HHmm.json.enc` and `backups/latest.json.enc`.
- The token lives only on the device. It can be stored encrypted with **the same backup passphrase** (one passphrase to remember). It never goes into exports or error messages.
- Photos are included only if "Incluir fotos" is on; the app shows how much space they take.
- **Merge** on import uses each record's keys: a record with the same key is updated. Restoring on the same device or a new one works without duplicates; merging data from two different devices can overwrite records with the same id. That is why **Replace** is the recommended option when switching iPhones.
- Replacing keeps the current device's GitHub connection.
- CSP in `index.html`: `connect-src 'self' https://api.github.com https://world.openfoodfacts.org`. Links to YouTube and Consensus are navigation, not connections.

## iPhone

- iOS offers no install prompt: a Safari guide is shown, with a warning that Safari's data and the icon's data are separate.
- **iOS Shortcuts:** iOS opens URLs in Safari, not in the installed app, so a shortcut with "Open URLs" would lead to different data. The Guide suggests a 6:30 automation with **Show notification** and opening Loop from the icon, where the check-in card appears at the top. Deep links (`#/checkin`, `#/registro/agua?ml=500`…) work inside the app and on other systems.
- No push notifications (they need a server): reminders come from the `.ics` (alarm 60 min before) and from Shortcuts.

## Accessibility and design

- Contrast: the brand orange `#C4622D` with white text gives 4.09:1 (fails AA), so the primary button uses `#A84F1F` (5.52:1) and orange text on a dark background uses `#E07A45` (5.81:1). The brand orange is decorative only.
- In the block diagram the name uses the text color with a colored dot, because orange or green text on its tinted background lacked contrast.
- Guide tables that scroll sideways are keyboard-focusable.
- axe reports no serious or critical violations on the 10 main screens (e2e test).

### Glass design (v0.6.0)

Replaced by the [redesign](#redesign-one-thing-per-screen).

- Material: translucent background + `backdrop-filter: blur() saturate()`, a light 1 px border and an inner highlight at the top, over a fixed ambient-light layer (`body::before`, not animated to save battery). Without `backdrop-filter` support the glass becomes opaque.
- Surfaces with critical text (tab bar, sheets, timer) use the "strong" glass (88-90 % opaque) so the content behind does not compete with the text.
- Primary button: gradient `#B4501C` → `#9C4519`; white text gives 5.12:1 on the lightest tone.
- Text contrast on glass: dark mode, orange `#FF9F5A` 7.92:1 and secondary `#98A2B3` 6.23:1; light mode, secondary `#6E6E73` 4.78:1, orange `#A84F1F` 5.21:1, ok `#1E7B3A` 5.02:1, warning `#A85A00` 4.80:1, error `#C4281C` 5.40:1. Selected chip (10 % tint): 4.62:1 light and 7.76:1 dark.
- Font: system stack (`-apple-system`, SF Pro) with Inter as a local fallback; no external font is downloaded.

### Future-date logging bug (v0.6.0)

- Cause: each screen queried settings with its own `useLiveQuery`, which starts at `null`; Today's preseason card read `settings.startDate` on that first render. Root fix: a `DataProvider` loads settings, calendar and load adjustments once and shows "Cargando…" until they are ready; every screen reads from it.

## Tests

- Unit: calendar (every case in 4.1), all 602 JSON rows render the same as `raw`, readiness, body, volume, ACWR, insights, progression, `.ics`, encryption, backup → restore round trip (deep test), wrong passphrase, CSV and demo.
- E2E (Playwright, iPhone 13): complete Monday's week-5 session offline and see it saved after reload; correct timer after 60 s in the background; log water in 2 taps; axe.
- In CI (Linux) the e2e tests run on **WebKit**. On the Windows dev machine Playwright's WebKit crashed on launch, so locally they run on Chromium emulating the iPhone 13 (`E2E_BROWSER=chromium`).
- In the session e2e, the first one-tap log is a real click; the remaining sets are marked with `dispatchEvent('click')` because the fixed timer bar covers the buttons at the bottom of the screen.

## What I found in the JSON (reported, not changed)

- **22 main-lift rows without `rirTarget` or `effortTarget`**: incline press and military press on day B in weeks 5-7 and 9-16 (for example, W5 B "Press inclinado 3×6 · 75 kg"). The app shows them as they are, one-tap logging stores them without RIR, and progression rules that depend on RIR do not fire on those rows. To give them a target RIR, add it in the JSON.
- The rule "Missed a session: do only the main lifts" is not modeled as an automatic adjustment; it is handled by moving the session in the Plan.

## v0.7.0: iPhone 17 Pro and cycle 1 history

### Data safety (rule number one)

- The database moves to **Dexie version 2, additions only**: a `cycles` table and `cycleId`/`source` indexes. The migration deletes and rewrites nothing: existing sessions and sets only get `cycleId = macrociclo-2` and `source = registrado` (their week and day refer to the cycle 2 program). A test with a sample v0.6.0 database compares everything before and after.
- Importing cycle 1 only adds, is idempotent (sessions by week+day, marks by session and exercise) and never touches a day with its own log. "Deshacer" deletes only what came from the history (including what was confirmed or corrected in review) and keeps what was logged in the app.
- The new-version notice recommends exporting before updating and disables "Actualizar" during a workout (it never reloads by itself).

### Safe areas

- Everything goes through `--sat/--sab/--sal/--sar` (= `env(safe-area-inset-*)`); the code never uses `env()` directly (except the Settings → Display diagnostic, which measures exactly that) and never hardcodes 62/34 px. A unit test fails if `env(safe-area…)` appears anywhere else or if a `pt-safe*`/`pb-safe*`/`pt-chrome*`/`pb-float` class is combined with padding on the same side.
- A single `TopChrome` owns the top of the screen; it publishes its height in `--chrome-h` and pages offset by it.
- `.btn-icon` buttons are exactly 44×44 and `.btn-sm` at least 44 px (previously 48 and 40: the 48 one sat 6 px from the safe area in the 60 px header).
- Fixed bars went from 55 % to 84 % opacity (status-bar strip 94 %): at 55 %, text passing under the island was readable.
- The simulator (`?sim=iphone17pro`) exists only in `vite dev` and in builds with `VITE_SIM=1`. CI builds with that variable for the e2e tests and **rebuilds without it** before publishing; a step checks that the published JS does not include it.
- iPhone 17 Pro screenshots are uploaded as a workflow artifact (`capturas-iphone17pro`) and are not versioned.

### iOS PWA limits

- Dynamic Island and Live Activities are not available to a website: one line in the Guide says so.
- **Vibration disabled**: Safari on iOS does not implement `navigator.vibrate`, and the `<input switch>` trick cannot be detected or verified reliably, so it is not used. The alert is the flashing screen.
- `registerSW.js` 404 (#10): the build no longer references it (`injectRegister: false` and registration through `virtual:pwa-register`). The 404 came from an old cached `index.html`; it goes away with this update.

### Cycle 1 history

- **Privacy**: the repository is public. `historial_macrociclo1.json` is included (the cycle 2 JSON already publishes the training profile), but without `reported.statements` or `reported.note` and without initials in the text. Loads, sets and reps were not touched.
- Derived start date: August 10, 2026 (week 14 on November 13). It can be moved in Settings, which shifts every date.
- Today (December 4) is Friday of week 17: sessions dated on or after the import are not created, and today's is logged for real (`registrado`). In preseason, if there is a cycle 1 session that day, Today shows it and says below how many days remain until cycle 2.
- Cycle 1 uses the same Plan session view and the same workout mode; it uses **cycle 2 warm-ups** because the history has none. Its sessions do not generate load suggestions for cycle 2.
- Ranges take the lower value; RIR = 10 − higher RPE; no RPE, no RIR. `auto`, `bodyweight` and `none` count toward volume but give no e1RM or records.
- To be confirmed: incline press weeks 10-17 and military press every week (except week 14's incline, which uses the reported mark).
- Marks without reps: shown as "kg (reps sin registrar)" with a button to complete them; once completed, the e1RM is computed with RIR 0. For the pull-up, the body weight closest to the date is used.
- **Findings, weekly review and adherence use cycle 2 data only.** This is stricter than the specification (which allowed reported and confirmed cycle 1 data): cycle 1 sessions have no real RPE or duration, and mixing them would give misleading findings. Records and charts do use reported and confirmed cycle 1 data.
- Found in the history (not changed): 3 of the 5 reported marks have no reps (squat 130 kg, pull-up +30 kg, hip thrust 150 kg, week 7); the December 3 measurement has no body fat; Day B of week 9 is optional and counts as one of the 51 sessions.

## v0.8.0: flexible week and energy model

Request (December 7): "I don't always train on the same days", "I went to the gym today and didn't know how to start the routine", kickboxing from next week, 3 g of creatine and a "really complex" model so calories are accurate.

### Flexible week

- **Why it couldn't start**: Today only offered "Empezar entreno" on the exact day of the template week (Monday, Wednesday, Friday), and never in preseason or the transition, which is where you were on December 7.
- **The week's 3 sessions can be done any day of that week**: a session counts as done if you logged that week and that day (A/B/C) on any date from Monday to Sunday. Today shows the first pending one in A → B → C order ("Te falta la del lunes · hazla hoy" or "¿Vas al gym hoy? Adelanta la del miércoles") and "Elegir otra sesión" to change it. Nothing carries over to the next week by itself: if a week came up short, "Repetir semana" and "Pausar" already exist.
- New route `#/entreno/hacer/:semana/:día` to start a session that is not today's; it validates week (1-16) and day (A/B/C).
- **"Empezar el Ciclo 2 esta semana"** in preseason and transition: with confirmation, moves the start date to this week's Monday (it only changes `startDate`, deletes nothing, and can be moved again in Settings). The cycle 2 program does not change.
- **Your week** (Settings): Gym / Kick / Free per day, exactly 3 gym days (they get A, B and C in order). It only changes suggestions, the Plan calendar and the .ics; if untouched, the program's week is used. Optional field `settings.schedule`.
- **Kickboxing from**: `settings.kickboxingFrom`. Before that date kickboxing days count as rest (rest-day water goal, no expenditure added to the energy model). Set in one tap from Today's kickboxing card ("Aún no empiezo") or in Settings.
- The weekly review's adherence already counted sessions by date within the week, so it still works with flexible days.

### Creatine

- `settings.creatineG` with **3 g by default** (what you actually take), even though the program says 5 g. This is a change at your request; the program JSON was not touched. Changed in Settings → Your week.

### Energy model (calories)

- **What it is**: a two-state Kalman filter (true weight and daily expenditure, TDEE) that learns your real expenditure from your data: each day it predicts weight from what you ate (7700 kcal ≈ 1 kg) and corrects it with your weigh-in. If you eat X and your weight does not move as it should, the model adjusts the expenditure. It also compensates if you consistently under-log: it learns expenditure "according to how you log".
- **Starting point**: Katch-McArdle with your body fat % (370 + 21.6 × lean mass) × 1.4 + training expenditure (≈300 kcal per gym session and ≈500 per kickboxing class, spread over the week), with ±300 kcal of uncertainty. The app calls it an "approximate target" while confidence is low.
- **Which days it uses**: only finished days with **all** meals carrying kcal and marked "Ya registré todo lo de hoy" (or, unmarked, with 3 or more meals and at least half the estimated expenditure). A day with one meal without kcal is not used: better not to learn than to learn wrong.
- **Target** = learned expenditure + the program's surplus (250-300 kcal), rounded to 50.
- With simulated data (true expenditure 2850, weigh-in noise 0.6 kg, logging error ±250 kcal) it converges to ±130 kcal in ~4 weeks of complete days and daily weigh-ins. The app shows the ± and the confidence (high < 120, medium < 220, low).
- **Why not photo AI or an LLM**: there is no server, no paid services, and the CSP only allows GitHub and Open Food Facts; photos also fail exactly on what matters most (portions and oil). Accuracy here comes from your own data, not from guessing.
- The program's meal templates have no kcal and **are not invented**: they are added with the pencil in Library (label or weighed portion). Adding kcal to a meal fills in only past logs of that meal that had none; a value you already had is never overwritten.
- `dailyLogs.foodComplete` is optional (no schema change). Nothing estimated from cycle 1 is used in the model.

### Fixed along the way

- The library could seed the meal templates twice if seeding ran twice at once (each meal appeared duplicated). It now runs in a transaction, and existing duplicates are hidden (not deleted, per the no-data-loss rule).

## v0.9.0: any session whenever you want, stimulus, recovery and clock

Request (December 7): be able to start any of the week's workouts whenever you want, quick-access 600 ml (your bottle), and let me decide what else helps: a rest clock, a body chart with the week's stimulus, and recommendations on rest and what to prioritize.

### Any session, any day

- Today's card is called **Tu entreno**: the day's recommendation on top and the **Día A / Día B / Día C** buttons below (with ✓ if done). Tap any and "Empezar entreno". The "Elegir otra sesión" sheet was removed: it took two taps and hid the options.
- In the **Plan**, each session of the current week has "Hacer esta sesión hoy" (or "Continuar esta sesión" / "Ya la hiciste esta semana"). Sessions from other weeks do not offer it: doing them would count toward the wrong week.
- **Two sessions on the same day are allowed**, but the recommendation says you already trained and the button becomes "Empezar el Día X de todas formas" (secondary). The decision is yours; the app only warns.
- Today's "Próximo: …" line is hidden while the cycle is active, because the card already says what is next.

### 600 ml bottle

- Optional `settings.bottleMl`, **600 by default**. Large "+600 ml · termo" button on Today (one tap, with undo) and in quick water logging (250/500/750 are still there, smaller). Changed in Settings → Your week → Your water bottle (100-3000 ml).

### Weekly stimulus (body map)

- **What it measures**: effective sets per muscle this week (RIR ≤ 4; direct muscle counts 1, indirect 0.5, same as the existing volume view) **against what the program plans for that week**. The color is the % of plan: none, low (< 1/3), half, almost (≥ 2/3), complete.
- **Why against the plan and not the 10-15 set band**: the program deliberately plans 3 sets for calves and adductors; with the band, those muscles would always be "red" even at 100 % program compliance. The 10-15 target remains in Progress → Volume.
- Power and jumps do not count (the program assigns them no muscles). Data imported from cycle 1 does not count (`isReal`).
- Custom SVG map (front and back), a single orange tone that darkens with stimulus in light mode and lightens in dark mode, always with a legend and numbers: tapping a muscle says "X of Y planned sets". Also available as an accessible list.
- Compact on Today; in Progress → Volume it shows the week being viewed.

### Recovery

- **A heuristic, not a measurement**: each effective set from the last 3 days adds its weight per muscle and halves every day (half-life 1 day). ≥ 4 = loaded, ≥ 1.5 = recovering, otherwise fresh. The card's ⓘ explains it, and it is not presented as physiological data.
- Used in the map's Recovery tab and to suggest another session if the chosen one loads muscles that are still loaded.

### Recommendation of the day (train / easy / rest)

- Simple rules, in this order, and each tip says where it comes from (**program**, **check-in** or **your data**):
  1. Open session → continue it.
  2. All 3 done → week complete.
  3. Already trained today → done (another session is still possible).
  4. Trained yesterday → **rest**, citing the program's rule "never do two gym days in a row"; if there are not enough days left for all 3, it says so instead of hiding it.
  5. Otherwise, **train** the first pending session, with: a warning if its main muscles are still loaded (and which other session loads them less), how many days remain for the pending ones, the "Missed a session" rule if last week came up short, the check-in traffic light (red → **easy**), the next day's sparring rule and whether you slept less than the program's target (7.5 h).
- No data, no advice: without a check-in or a sleep log, those points do not appear.

### Clock

- **Rest during the session**: floating bar with a ring, "Ahora: exercise · set · kg × reps" for what is next, −15/+15/Skip; tapping it opens it full screen. A clock button in the header for a manual rest (60 s to 4 min or other), without logging a set.
- **Clock page** (+ → Clock): Rest (same clock as the session, not duplicated) and **Rounds** for kickboxing: 3 × 3:00 with 1:00 rest by default, presets for short sparring and bag work, editable rounds/work/rest/prep, pause, tones on phase changes and 3-2-1. Today's kickboxing card links here.
- Counted with timestamps, not `setInterval`: if the screen turns off, it is correct on return. It keeps the screen on while running (Wake Lock).
- **iOS limits, stated in the app**: with the screen locked or the iPhone silenced there is no sound; vibration and Live Activities are not guaranteed.
- Full screen goes in a portal to `body`: inside a glass card, `backdrop-filter` trapped the `position: fixed`.

### Data

- Only one new optional field (`settings.bottleMl`); everything else is computed from what you already have. Nothing is deleted or rewritten. The cycle 2 program and cycle 1 loads were not touched.

## v0.9.1: starting a workout before cycle 2

Question (December 8): "but how do I start a workout?".

- **Cause**: the "Tu entreno" card (A/B/C and "Empezar entreno") only appeared with cycle 2 underway. Between the end of cycle 1 (December 6) and January 18, Today only showed "Ciclo 1 terminado · faltan N días" and a "Empezar el Ciclo 2 esta semana" button that did not say it was the way to train.
- **Now**: in preseason and transition Today shows the same "Tu entreno" card with Day A, B and C of week 1. Pick one, tap "Empezar entreno" and a sheet confirms that cycle 2 starts this Monday (same dates as before: only `startDate` changes, nothing is deleted). "Empezar el Día X ahora" opens the session directly. In the Plan, week 1 sessions have "Empezar el Ciclo 2 con esta sesión".
- The cycle starts on **this week's Monday** (the start date is always a Monday). If you start on a Saturday or Sunday, week 1 is short and the recommendation says so; if you prefer, change the date in Settings.
- The standalone "Empezar el Ciclo 2 esta semana" button was removed: the cycle now starts with the first workout. Moving the date without training is still in Settings.
- No free workouts outside the program: everything you log counts toward cycle 2.

## v0.10.0: cycle 1 week 17, muscles and arms

Request (December 8): log week 17 of cycle 1, see the body and muscles in Progress with metrics on how they are trained, focus on arms (biceps and triceps) and a thorough review of the science.

### Logging cycle 1 week 17

- The imported week 17 is **estimated** (`plan_importado`): it stays as it is and still does not count toward records, insights or adherence. What you log now is a new `registrado` session with its own sets; the cycle 1 Plan shows the logged one if it exists.
- **Two ways**: "La hago hoy" (session dated today) or "Ya la hice" + the date you did it (between the start of cycle 1 and today). Sets are saved with that date, so they count in the right week of the map and the charts.
- **Where**: on Today, the "Tu entreno" card between cycles has a "Ciclo 1 · S17" / "Ciclo 2 · S1" selector. It defaults to Cycle 1 while any W17 session is still unlogged; otherwise Cycle 2. In Plan → Cycle 1 → each session has "Registrar esta sesión" (or "Continuar el registro" / "Registrada el …").
- Logging cycle 1 does **not** start cycle 2 or change its date.

### Progress → Muscles (new tab, the first one)

- Front and back **map** in 3 modes: this week's sets, 4-week average and recovery (the v0.9.0 heuristic).
- **Fractional effective sets**: a set with RIR ≤ 4 counts 1 for the directly trained muscle and 0.5 for the indirect one (the Pelland et al. method). Estimated sets do not count.
- **4-week average**: the 4 **complete** weeks before the current one (the current week is half done and would pull the average down).
- **Frequency**: days per week with at least one direct effective set for the muscle, over those 4 weeks.
- **Close to failure**: mean RIR of direct sets with RIR recorded.
- **Color bands**: 0 / 1-4 / 5-9 / 10-19 / 20+ sets per week. The scientific reference is 10-20 (more sets add, but less and less); the program sets its own range per muscle, and the verdict compares against that range, not an invented one.
- **Muscle detail** (biceps by default): the 4 figures, a verdict in words, 8-week bars with the 10-20 band, last day trained, its 5 exercises with the e1RM change, and one line of science.
- **"Todos los músculos" table**: week, 4 weeks, days and RIR, readable without relying on color.
- The Cycle 1 / Cycle 2 / All selector only appears on the Strength tab: Muscles always shows your full real history.
- Cycle 1 exercises not in the cycle 2 program (front and goblet squat, lunges, farmer's walk, dead bug, landmine rotation, cable woodchop) now have muscles assigned (`C1_MUSCLES`) so they count on the map. It is a read-only map: it does not change loads or history.

### Arms

- **The program is already built for arms**: 6-9 direct sets per week for biceps and 6-9 for triceps, 13.5-14 counting the main lifts, spread over the 3 days, with overhead extension and arm-behind curls. That is why `programa_macrociclo2.json` was **not changed**.
- "Brazos" section in Muscles: biceps and triceps (4-week average) against what the plan calls for, your arm exercises with the latest best set, and the arm measurement.
- **Arm measurement**: new optional field `armCm` in the daily log (+ → Arm, or "Medir" in the section). Protocol in the app: flexed arm, widest point, same side, in the morning, every 2 weeks. If the waist rises at the same rate, it says so (it may be fat, not just muscle). The `armCm` column is added to the daily log CSV.

### Science review (Guide → Science applied to you)

- New chapter on volume, frequency, RIR, arms (direct work, overhead triceps, shoulder angle for biceps, range of motion, how to measure), rest, kickboxing and weights, and protein, energy and creatine. Each point states how solid the evidence is, what your plan does and what the app does, with linked references.
- **The only place the plan departs from the evidence**: 60 s rest on accessories. Singer et al. (2024) find somewhat better results with more than 60 s. The program is not changed; it stays as a tip: if you lose 2 or more reps from one set to the next, rest 90 s.

### Fix: duplicated sessions

- When starting a session, React strict mode runs the effect twice and two identical sessions appeared. `startSession` now runs in a Dexie transaction: two simultaneous calls return the same session. A test covers it (and fails with the old code).

### Data

- Only one new optional field (`armCm`). Nothing is deleted or rewritten; the cycle 2 program and cycle 1 loads were not touched.

## v0.11.0: extra sets, editing and deleting workouts

Request (December 8): "add the option of extra sets in the workout, and let me edit workouts too, because I haven't really done workout C".

### Extra sets

- Each exercise has **+ Serie extra** below its sets. It opens the same editor, prefilled with your last set of that exercise, and is marked as **extra** (new optional field `extra` on the set; also by position: beyond those the plan calls for).
- It counts as a real set: records, charts, tonnage and the muscle map.
- **It does not count toward progression rules** (load up/down, deload): the plan is evaluated with the sets it calls for. An extra set at RIR 0 does not lower next week's load. A test covers it (and fails if the filter is removed).
- Only extra sets of the session's exercises; no new exercises are added (to change one there is "Sustituir").

### Editing a finished session

- In the summary: **Lo que hiciste** (each exercise with its sets) and **Editar sesión**. Edit mode is the same workout screen without the rest clock: tap a set to correct or delete it, add extras, and at the bottom change **date, duration, RPE and notes**. It saves automatically; "Listo" returns to the summary.
- **Date**: cycle 1, between the start of cycle 1 and today; cycle 2, within that session's plan week (otherwise it would stop counting as done in its week). Sets move with the session; the plan week does not change.
- Duration can be corrected because with "Ya la hice" the measured duration is the time spent logging, not training.
- Editing does not re-evaluate progression rules: what was suggested at the end stays (you accept or ignore it in the summary).
- Deleting a set has **Deshacer**.

### Deleting or discarding a session

- In progress or paused: **No la hice: descartar**. Finished: **Borrar** in the summary or in edit mode. Confirmation stating what is deleted and how many sets, and **Deshacer** in the toast (restores everything with the same ids).
- The session, its sets and its **pending** suggestions are deleted. Suggestions you already accepted or ignored stay: they are your decisions and are undone in the Plan.
- A logged cycle 1 session is deleted and the estimated version from the history stays as it was (not counted); you can log it again.
- **Only what was logged in the app can be edited or deleted**. Data imported from cycle 1 (estimated or reported) is not touched, as before.
- **If you delete the workout that started cycle 2**: from now on, starting cycle 2 with a workout saves the previous start date (`prevStartDate`, new optional field). If you delete that session and no other cycle 2 session remains, returning to that date is offered (checked by default). If the cycle started before this version there is no saved date: the app says it still starts on the corresponding Monday and can be changed in Settings → Profile.

### Tests

- An end-to-end test sometimes failed on a loaded machine: "tap all sets" counted a pending set that disappeared before the click. The click now has a short timeout.

### Data

- Two new optional fields (`extra` on sets, `prevStartDate` in settings) and the `extra` column in the sets CSV. Nothing is deleted automatically: deleting is always your action, with confirmation and undo.

## v0.12.0: a clean Today, with readiness for gym and kickboxing

The structure and the look were replaced by the [redesign](#redesign-one-thing-per-screen). How readiness is computed has not changed.

Request (December 8): "a cleaner home tab… with the recommendation of the day, like a readiness percentage for gym or kickboxing… a summary of the day's things like water and creatine… and a quick-start workout section… futuristic… super clean… not overstimulating".

### Structure

Today has three parts, in this order, and the details open with one tap:

1. **Readiness** ("Hoy para ti"): two gauges, Gym and Kickboxing, with the % and the level in words (High, Medium, Low). Below, the day's recommendation in one line (verdict, title and first reason). "Por qué" (or tapping a gauge) opens **Tu día, explicado**: every reason with its source, what each % is made of and how it is computed.
2. **Quick workout**: the week's card in compact mode (A/B/C, name, duration, focus and the start button; without the exercise list or the repeated recommendation) and a kickboxing row (log the class and the rounds clock).
3. **Your day**: rows with a thin bar for water (with +600 ml in one tap), creatine (one tap), protein, calories, sleep and weight. Tapping a row opens its log.

At the bottom, discreet shortcuts (Muscles, Review, Photos, Clock) and the backup notice in one line.

### Readiness: how it is computed

- **No check-in, no number.** It shows "Sin check-in" and a button to do it (30 s). No % is invented from partial data.
- It starts from the **check-in score** (0-100, the same as always: sleep, soreness, stress, motivation, joints and yesterday's sparring).
- **Gym** subtracts: main muscles of today's session still loaded −15 (or recovering −5), per the v0.9 recovery heuristic; and gym yesterday −15 (program rule: no two days in a row).
- **Kickboxing** subtracts: knee or lower back > 3/10 −10 (kicks, spins and footwork load them) and legs loaded from the gym −10 (or −5 if recovering).
- Levels use the check-in cut-offs: **high** from 75 %, **medium** from 55 %, **low** below. The gym advice uses the program's check-in messages; the kickboxing advice is conservative (normal class / technique and bag, light sparring or none / light technique only).
- The points subtracted are my decision, deliberately simple and round, and are written in the app ("Cómo se calcula"). It is a self-regulation heuristic, not a measurement or a medical assessment, and the app says so.
- The "rest" level was removed from the %: with a red check-in the program does not prescribe rest, it prescribes training lighter. Whether to rest is said by the recommendation (program rules), not by the %.

### "Futuristic, but calm" design

- Small, spaced, uppercase gray labels; large numbers with tabular figures; a very soft glow at the top of the main card; separators that fade out.
- **Few colors**: green, amber or red only for the readiness level, always with the word next to it. The "Your day" bars all use the same tone (previously 4 rings in different colors). No animation except the fill, which respects "reduce motion".
- Removed from Today: the stimulus map (it is in Progress → Muscles), the weight field with keyboard (now a row that opens the log), the session's exercise list (shown when opening it) and repeated tips.
- Each gauge's accessible name is its visible text ("Gym 83 % Alta"), as WCAG 2.5.3 requires; the accessibility test checks it.

### Data

- No new fields: everything is computed from what you already have.

## v0.13.0: describing food, and the Analysis

Request: log meals by typing the name or description of the dish and get an estimate of what it provides; an "AI" that reviews the data and its trends, with an in-depth section and a forward training plan based on science; and knowing whether protein is met without weighing food, without dieting and without creating a toxic relationship with food.

### Interpretations

- **"I don't want to weigh"** was read as not weighing food on a scale. Weighing oneself remains optional: the Analysis accepts waist and arm as an alternative and says so.
- **"Whatever you think matters most"**: minimum protein (1.6 g/kg) is the only thing the app tracks closely. After that, eating enough (weight trend, or arm and waist), creatine and fruit or vegetables. Calories are hidden by default.
- **"Make an AI"**: a local analyst of rules and simple statistics, not a language model. Reasons: data never leaves the iPhone (no server or paid services, as the specification requires), it works offline and every tip is traceable to a rule and a reference. The app says so in "Cómo funciona" and in the Guide.

### Estimating a dish

- **No LLM or API**: a dictionary of ~90 foods and dishes with their Colombian Spanish aliases, a default home portion and a per-100 g value. Text is normalized (no accents), longer aliases are matched first ("arroz con pollo" before "arroz"), and quantities are read before ("2", "media", "un par de", "200 g de") and after ("x3", "(3)", "grande") each food. Unit words ("tajadas de queso") are not mistaken for foods ("tajadas" of plantain).
- **Sources**: USDA (SR Legacy) for foods; ICBF 2017 (18 traditional dishes) for ajiaco, bandeja paisa, lechona, tamal, mazamorra, arroz atollado and viudo. What is not in those tables (almuerzo ejecutivo, calentado, sancocho, arroz con pollo...) is a **typical recipe** built from USDA ingredients; the app labels it so. ICBF's sancocho valluno (16.4 g per 100 g) was not used as the value: "sancocho" can be chicken, beef or trifásico, and the recipe by parts (1 piece of meat, cassava, plantain, potato and broth) shows which portion the estimate assumes.
- **Always as an estimate**: "≈", a range (± 25 %, ± 35 % for mixed dishes, ± 10 % for your own meals), the source and assumed portion of each food, and the words it did not recognize. Corrected with − / + in half-portion steps, without typing grams.
- **Your meals win**: a name matching one of your meals uses your value.
- **Storage**: `FoodEntry` gains three optional fields: `estimated`, `items` (key and quantity, to reopen and correct) and `veg` (fruit or vegetable, for variety). Nothing is rewritten: earlier logs stay the same. A dish from yesterday is saved at 13:00 yesterday.
- **The calorie model does not learn from days with estimated dishes**: at ± 25 % the intake error would exceed the target surplus (+250-300 kcal).

### No toxic relationship with food

- New setting `nutritionMode`: **"Solo proteína" by default** and "Proteína y calorías" optional (Settings → Food). Estimated kcal are still stored, so nothing is lost if they are ever enabled.
- Language: never "you went over", no red, no limits. When the minimum is covered: "Mínimo cubierto. Lo demás, come tranquilo." If short, concrete ideas with ordinary food ("1 porción de pechuga ≈ 37 g").
- Reason: studies of calorie-counting app users find an association with eating disorder symptoms (Levinson 2017; Simpson and Mazzeo 2017; Linardon and Messer 2019). They are correlations, but gaining muscle does not require counting calories.

### The Analysis (/analisis)

- Areas: consistency, strength, power and kickboxing, muscles, arms, body, food, recovery and patterns (the earlier associations).
- Each finding: tone (going well, watch, adjust, info), confidence (high, medium, low), how much data it used and, where relevant, what to do and a link. "Lo más importante ahora" shows the 3 with the most weight (tone × confidence, with a small bonus for arms, muscles and food, the user's focus areas); "info" findings never go on top.
- **Thresholds to speak**: consistency with 3 overdue sessions; strength trend with 3 sessions in 14 days (stalled: 4 sessions in 21 days); muscles with 1 complete week; protein with 4 logged days; sleep with 5 nights; readiness with 5 check-ins. Below that, "Lo que aún no puedo ver" says what is missing.
- **Estimated data does not count**: only real sets (`isReal`), as everywhere else.
- **8-week trends** with one line per metric (a single tone, no dual axis). Sums (sets, kickboxing load) compare complete weeks; the current week is shown separately ("esta semana va en N"), so a Monday does not read as a drop.
- **Forward plan, without changing the program**: compares the sets the plan gives each muscle for the rest of cycle 2 with 10-20 per week (Pelland 2026). Covered from 12, borderline from 9.5, low below. For the low ones (calves and adductors, deliberately in the program; quads and chest hover around 9) it suggests "+ Serie extra" on a specific exercise and day, **only if recovery is going well** (sleep ≥ 7 h, readiness not dropping, no repeated pain > 3/10, reasonable acute load). Never in deloads or at the peak.
- **Next cycle**: a list of changes with references (volume 10-16 prioritizing muscles with fewer real sets, variations for stalled lifts, arm angles, plyometrics twice a week, kickboxing separate from weights, deloads).
- The Ojeda-Aravena 2023 finding was checked against the paper: improvement in maximal strength, jumping, change of direction and sport-specific performance (low to moderate certainty). Sprint speed was not meta-analyzed, so the app does not mention it.
- **"Nuevo" badge**: findings already seen are remembered in `localStorage` (`loop.analisis.vistos`), not in the database: if cleared, they just show as new again.
- On Today, a "Lo que veo" card with the main finding and an "Análisis" shortcut; in Progress, the patterns block becomes a link to the Analysis.

## v0.14.0: a more accurate check-in and plates in pounds

Request, after first use: make the check-in more accurate and sync it with the sleep already logged that day, and put the plate calculator in pounds because the gym uses pounds.

### Sleep and check-in in sync

- **Cause of the problem**: the check-in (and the sleep log) read the day's data only on the first render, before the database responded; the field stayed empty even when sleep had already been logged. Both forms now wait for the day's data before building.
- **Both ways**: the check-in brings in the logged sleep hours and quality (and says where they come from); saving the check-in saves the day's sleep (it already did); and logging or correcting sleep after the check-in updates that check-in and recomputes its score, color and recommendation, in the same transaction. It is a change you ask for by correcting sleep; no other data is touched.
- If sleep is logged in the check-in, the sleep log shows it when opened.

### More accurate

- **Scales anchored at every point** (1 Nada, 2 Leve, 3 Moderado, 4 Fuerte, 5 Mucho; and equivalents for sleep quality, stress and motivation), instead of only the extremes. Same 1 to 5 values: old check-ins stay comparable.
- **Sleep against the program's target** (`targets.sleepH[0]` = 7.5 h) instead of a fixed 8 h: sleeping what the program asks no longer subtracts. Without a target, the function keeps the original formula's 8 h.
- **Under 6 h of sleep caps the score at 74** (yellow). The number is capped, not just the color, so Today's readiness (which uses the number with the same cut-offs) agrees with the check-in. Reason: with the weighted formula (sleep 30 of 100), 5 h with everything else fine gave green.
- **"Lo que más restó"**: the 2 parts that took the most off the score (3 points or more).
- **Your normal**: with 7 or more check-ins in the last 4 weeks (excluding today's and demo ones), mean and deviation. Today is "far" when it is at least 8 points and at least one deviation away. It is informational: it does not change the number or the color (to avoid breaking the program's cut-offs), but the result says so.
- Saved check-ins are not recomputed with the new formula (except the one for the day whose sleep you correct).

### Plates in pounds

- New setting `plateUnit` (**pounds by default**, because your gym uses pounds), with `barLb` (45) and `platesLb` (45, 35, 25, 10, 5 and 2.5; also 55, 15 and 1.25 to choose from). The kg settings (`barKg`, `plates`) remain and are used if you choose kilos.
- **Loads stay in kg** (the program, progression rules and history are in kg and are not changed). The calculator converts the plan load to lb, builds **the closest load you can load** (on a tie, the lower one) and says how many kg it really is: "En la barra: 200 lb = 90,7 kg · el plan pide 90 kg ≈ 198,4 lb (+0,7 kg)".
- **Warm-up sets** in lb with the program's same ramp, rounded to loads you can build.
- **When logging a barbell set**, below the load: "En la barra: 200 lb = 90,7 kg" and a "Usar 90,7 kg" button to record what you actually lifted. For dumbbells, machines or cables it shows only the approximate lb equivalent.
- Logging in pounds was not added: the request was the calculator, and logging in lb would change how your loads compare with the plan. It remains a possible next step.

## v0.15.0: training without equipment in December and on vacation

Request: analyze progress and add a no-equipment routine option "for this December and vacation, that can be done anywhere so I don't stop".

### Design

- **A separate program ("Sin equipo", `cycleId: 'sin-equipo'`)**, built in code (`src/data/sinEquipo.ts`), not a change to cycle 2: `programa_macrociclo2.json` is not touched. It reuses the full workout mode (timer, supersets, substitute, extra sets, edit and discard) by giving `ProgramScope` this program when the session is a no-equipment one.
- **4 weeks, 3 days (A, B, C)**, because from December 21 to January 17 there are exactly 4 weeks before cycle 2. The week counts from the Monday of the first no-equipment session, capped at 4; if 21 or more days pass without one, the block returns to week 1.
- **Content**: each day combines push, pull, legs, arms and some power (jumps and shadowboxing at the start or end, never to failure, for kickboxing). Weekly volume in week 2: chest 9, back 10, biceps 10.5, triceps 13.5, quads 6, hamstrings 7.5, glutes 10.5 (more in weeks 3 and 4). Legs are the hardest to load without weights: unilateral work, Nordic curls, a backpack and RIR 1-2 (not to failure, to limit muscle soreness).
- **Progression through variations**: each exercise has a "(sin equipo)" pattern with 2 to 5 variations, so **Sustituir** (already existing) becomes the difficulty ladder.
- **Backpack**: exercises with "mochila" as equipment ask for optional kg; shown as "mochila X kg" or "PC" (body weight).
- **Supersets per row**: optional `superset` field in the prescription (the exercise-level one still works). This way the same exercise can be in a superset one day and alone another.
- **Duration**: 50-60 min estimated with 9 min of warm-up and cool-down. The estimator is conservative (cycle 2's Day A estimates 70). An express version is offered (only 3a/3b and 4a/4b, about 20-25 min), supported by Spiering 2021.
- **The minutes estimator** counts as work the maximum of 45 s and the prescribed duration (2 min of shadowboxing). In cycle 2 no row exceeds 45 s: its estimates do not change.

### What counts

- **Counts** for muscles, fatigue and stimulus (Progress → Muscles, recovery, Analysis), with the combined exercise dictionary (`withSinEquipo`; if an id exists in both, the cycle's wins).
- **Does not count** toward cycle 2 adherence or progression (load suggestions only read cycle 2 sessions), nor toward records or 1RM: no-equipment sets store `e1rm: null` because the kg is the backpack.
- **Analysis**: a "Sin equipo: N sesiones en 4 semanas" finding and, if 10 or more days pass without strength training (any real session done), "N días sin entrenar fuerza" with a shortcut to Today → Sin equipo.

### Today

- **"Dónde entrenas hoy" selector (Gimnasio / Sin equipo)**. It defaults to **Sin equipo** when the plan has no gym (preseason between cycles, paused week, finished cycle) and there is no cycle 1 session today; otherwise **Gimnasio**. The choice applies to that day only (`localStorage` `loop.donde`, with the date), so tomorrow the default returns.
- With Gimnasio on a day without a plan session, a notice leads to Sin equipo. With Sin equipo on a gym day, "Pausa la semana en Plan" appears in case it is the whole week.
- The transition, preseason and pause headlines mention the no-equipment option.
- No-equipment session summary: "Repeticiones" instead of "Tonelaje" (tonnage with a backpack means nothing).
- The exercise library (Guide → Exercises) includes the no-equipment ones, and their page links to Guide → Sin equipo.

### Fix found along the way

- **Editing a set removed its cycle and source** (`cycleId`, `source`): workout mode calls `saveSet` with an `id` and without `cycleId`, and `put` replaced the whole record. It predates this version, but with cycle 1 imported and now no-equipment sessions it matters. `saveSet` keeps the cycle and source of the previous set or, if there is none, uses the session's. Already affected sets are fixed **on read** (`useAllData` takes the cycle from its session), without writing to the database.

### Accessibility

- Each set's buttons had an `aria-label` that did not include the visible text (axe: `label-content-name-mismatch`). The accessible name is now screen-reader-only text followed by the visible text, and the visible set number is hidden from screen readers.

### Progress analysis

- The app cannot read the iPhone's data from here: the analysis in the delivery message uses what is in the repository (cycle 1 history and reported marks). The detail with your real logs is in Analysis and Progress on the iPhone.

## v0.16.0: Loop for other people

### No personal data on the site

- The repository and the site are public, so they only ship a template. The cycle 2 program held profile, injuries, gym and marks, and the cycle 1 history held weight, body fat and reported loads: both left `public/`. They remain in the git history before this version.
- The user's own program and history are stored in the `files` table (IndexedDB) and travel in the JSON export. Tests use a made-up history (`src/data/fixtures/historial_ejemplo.json`).

### Scaling the template

- e1RM ratio (Epley) between the person's mark and the template's reference, per exercise; if they did not give that exercise, the average of the ones they gave. Rounded to the program's increment (2.5 kg), and the `raw` text is rewritten so the session table shows the new load.
- With no marks at all, loads become `auto` (by RIR): the app already proposes the previous session's load.
- The weighted pull-up's added load scales with the average; with no marks, bodyweight.
- Goals and starting marks only for the exercises the person gave. Weight checkpoints on a straight line between their weight and their goal; protein per kg of their weight.

### Second sport

- `settings.sportName`: no value = "Kickboxing" (existing users see no change); empty = strength only, and its calendar days become rest. Internally the log is still called `kickboxing`, so no data migration.
- The check-in still asks about knee and lower back: they are common complaints and the readiness formula does not change.

## Cloud workflow and personal data (0.16.0)

- **Two repositories.** `loop` is public and holds code and made-up data. `loop-data` is private and holds the owner's program, history and app backups, always encrypted.
- **SOPS + age for files, in binary mode.** The whole file is one encrypted block: SOPS's JSON mode would leave the key names readable (profile, injuries). Two age keys open it, the owner's (password manager) and one for GitHub Actions (secret), so losing one is not fatal.
- **App backups keep their own encryption** (AES-GCM with a passphrase typed on the phone). SOPS does not run in the browser, and wrapping them again would break restoring from the app.
- **CI needs no secrets.** Public pull requests must never reach a key, so decrypting happens only in `loop-data`.
- **One CI definition** (`ci.yml`), called by `deploy.yml`: what is published passed the same checks as the pull request.
- **Cloud sessions use the preinstalled Chrome**, because Playwright's download hosts are not in the default network list. WebKit, closer to the iPhone, runs in CI.

## v0.17.0: the device, ready for accounts

The full design is in [docs/phase-1-design.md](docs/phase-1-design.md).

- **Copies in a separate database.** `loop-copias` is written before the new version opens `loop`, so an update that goes wrong cannot reach the copy. Photos are copied as bytes, not as references.
- **No copy, no change.** The person can free space and retry, or save a file and go on. Photos are the exception when updating: if they do not fit, the rest is copied and the list says so, because the update does not touch them. The same happens if reading them takes more than 30 seconds, so Loop never waits forever when it opens.
- **The copy from an update stays; of the others, five.** They live on the phone, so they do not replace a backup outside it.
- **Identity.** Random for new rows. Computed for older rows and for what every device creates by itself (cycle 1, meal templates), so the same history imported on two phones is not repeated.
- **When both sides changed, the latest edit wins.** Without a date, the device's stays: the person can see it. Nothing is deleted when combining, so what was deleted here and is still in the file comes back, and the screen says so.
- **A real weight always beats an approximate one**, and an imported program beats the template a new phone adjusts on the welcome screen.
- **Change capture in a Dexie middleware**, not in each screen: writes come from fourteen files, and one that was forgotten would be a silent loss. It uses Dexie promises because a native `await` leaves the transaction.
- **Going back to 0.16 works.** Dexie opens a newer database with an older version of the app; tested with data.

## Phase 1, part 2: the accounts server

How it works and how to run it is in [docs/server.md](docs/server.md). The app does not use it yet.

- **Permissions are closed twice.** Row-level security shows each person only their rows, and no role can write to a table: writes go through eight functions that work out who is asking. Not even the server's secret key can read a row, because Loop does not use it.
- **Health fields are separate items** (`sessions.health`, `sets.health`…). The design put whole tables on one side or the other, but notes, body weight in a set, or the profile inside a program are health data in ordinary rows. This way they can be refused, authorized and erased on their own, and the server rejects them in the wrong place.
- **Withdrawing the health authorization erases without deletion marks.** A mark would also delete the data on the person's devices.
- **Each person's writes run one at a time**, by locking their profile. Change numbers are then always visible in order, and no device can skip one.
- **A batch has an id, and repeating it returns the saved answer.** Comparing dates is not enough: a clock in the future is corrected to the time of arrival, so a repeated batch would look newer than another device's edit.
- **Deleted items keep only their mark**, without content. An item that comes back must be sent whole; a partial edit gets `need_full` instead of creating a row with holes.
- **Strangers are kept out twice:** by the sign-up hook, which is switched on by hand in the dashboard, and by a trigger, in case someone forgets.
- **Removing a device closes its session.** Otherwise it could register again with another id.
- **One secret instead of three.** Migrations and backups use only the database address. A personal access token would open the owner's whole Supabase account.
- **A migration stops if people have data and there is no backup from the last day.**
- **The tests run on two databases.** PGlite makes them part of `npm run check` anywhere, with no Docker or account; a real Supabase in GitHub Actions adds the real roles, sign-in and API.

## Redesign: one thing per screen

Request (December 24): easy to use, visually attractive, futuristic and "above all minimalist".

- **One main button per screen.** On a rest day it does not push: it becomes an outlined button. (Until 0.18.0 `nextStep.ts` chose it; now it is the one in the workout card.)
- **Flat instead of glass.** Black or white background, 1 px lines, numbers at 88 px. The accent color (`#ff6a3d` dark, `#c2370d` light) marks only what to do next or what is selected. Without blur there is less to draw, and contrast no longer depends on what is behind.
- **Nothing was removed.** What left the first screen is one tap away. The set list stays, because editing a past workout and jumping around are easier there.
- **"Bien" does not invent data.** It stores a fixed normal day (`NORMAL_DAY`), marked `quick`. If there is no sleep record it uses the target for the score and marks it `sleepAssumed`, which every sleep average leaves out. It never writes a sleep record.
- **The next set starts from the load you just used**, not from the plan. It is what you have on the bar. It is not a suggestion. (Since v0.22.0 Loop also proposes a load; see that section.)
- **"Empezar ya" ignores the first 0.7 s**, because it appears where "Hecho" was and a double tap would skip the rest.
- **The bottom field uses rules, not a language model.** It is free, works without a connection and sends nothing. That is why it says "Registra o busca algo" and not "Pregunta": it cannot answer questions.
- **No change to the database version.** The two new fields are optional, and going back to 0.17.1 ignores them.

## v0.18.0: training and data in plain view

Requests (December 24), after using the first redesign: a better design, "Sin equipo" back, and muscle groups and data shown in a more sophisticated way, inspired by WHOOP.

- **What people train with is never behind a text link.** The first redesign moved "Sin equipo", the A/B/C days and kickboxing into a sheet called "Otro entreno", and it felt as if they had been deleted. They are on Today again, and an end-to-end test requires it. The start button comes before the exercise list so that it fits on the first screen.
- **Two colors, one job each.** Orange is only for actions. Data is ice blue (`--c-data`), so a chart never looks like a button. Selected options are black or white.
- **Cards again, without borders or glass.** The flat version was hard to scan: nothing showed what belonged together or what could be tapped.
- **What was taken from WHOOP is the way of reading data**, not its brand: a few rings first, each number against your own usual value, reference ranges behind the data and the detail one tap away. No logo, name, text or graphic of theirs is used.
- **The rings do not invent a score.** Readiness is the average of your check-ins, sleep is against the target of your program, and load is the last 7 days against your 28-day average. Without records they show a dash.
- **Two periods are compared only with 3 or more records in each.** Weight and strength compare the latest value with the first of the period, and say its date.
- **The arrow is green or amber only when there is a better direction** (sleep, readiness, strength). In weight, water or protein it is neutral, so that eating less or weighing less never looks like a prize.
- **The anatomy drawings come from `react-native-body-highlighter`** (MIT). Only the paths were copied, into `src/ui/anatomy.ts` with the license, so there is no new dependency.
- **The map scale is one hue from dark to light**, checked for contrast and color blindness. Recovery uses green, amber and red, always with its name next to it.
- **The charts are SVG written here** (`src/ui/Trend.tsx`), with a table for screen readers. uPlot stays for the charts with several lines.
- **No change to the database.**

## v0.19.0: an analysis that knows what it does not know

Request (December 24): be self-critical, and make the data analysis as good as WHOOP's.

- **First, measure how wrong it was.** Thousands of simulated people without any real change or relation went through the published analysis. It found something in most of them. More charts on top of that would only have made the errors look better.
- **Every claim has a margin of error** (`src/domain/stats.ts`). Differences between groups use Welch's t-test and trends use the 90% interval of the slope. "Sube", "baja" and "sin subir" need the interval to agree; otherwise it says that it is not clear yet.
- **Many comparisons at once find coincidences**, so patterns go through Benjamini-Hochberg at 10%. 5 days with and 5 without are needed in 90 days, the same minimum that WHOOP publishes for its journal.
- **"Cómo amaneces" leaves out sleep and sparring.** The readiness score includes both, so comparing them with it would always find a relation. One-tap check-ins are left out too: their answers are those of a normal day.
- **Your range, not a general one.** It is where the average of a normal week falls 95% of the time, from the previous 42 days. With 8 measures, one will fall outside by chance now and then; the screen says that it is a signal to look, not a problem.
- **More protein, water or load is never shown as a prize**, and less is never a warning. Only sleep, readiness, soreness, stress and motivation have a better direction.
- **Missing sleep counts only recorded nights**, and nights with extra sleep make up for short ones. Regularity is shown without a verdict: experts agree that it matters (Sletten et al., 2023), but a systematic review found no threshold (Chaput et al., 2020).
- **The old comparison between protein and weight gain per week was removed**: it needed months of data to say anything.
- **What Loop cannot do**: it has no sensor. It does not measure heart rate, heart rate variability or sleep stages, and it does not pretend to. It works with what the person records.
- **No change to the database.**

## v0.20.0: the body in 3D

Request (December 24): muscles in 3D, very futuristic and clean, with a preview of the selected muscle.

- **Real anatomy, not a drawing with volume.** The meshes come from BodyParts3D, © The Database Center for Life Science. Its current license is CC BY 4.0, which asks for credit: it is in the information of the muscle map and in the README. The copy that was used is an older one and still carries the previous notice, CC BY-SA 2.1 Japan, so the adapted file `public/body3d.bin` is also offered under those terms. The code of the app is separate.
- **`scripts/body3d.mjs` builds the file** and can be run again (since v0.35.0, `scripts/body3d.py`). It smooths and simplifies the meshes, takes away what is never seen, works out the shade between muscles and stores only the right side. 300 MB become 342 KB.
- **No 3D library.** The app needs one figure, not an engine: a small WebGL 2 renderer does it without a new dependency.
- **One graphics context for all the figures.** Phones allow few of them. It draws off screen and copies to each canvas.
- **It only draws when something moves**, to save battery, and follows the reduced motion setting.
- **The selected muscle always stands out**, even without sets. Its number says the real value.
- **The skin has no groin detail**: the app shows muscles.

## v0.22.0: loads that adjust, suggestions that learn

Request (December 25): adjust the load between sets, and learn from accepted and rejected suggestions.

- **It proposes, the person decides.** Ignoring the proposal is enough: "Hecho" keeps the load they had.
- **A difference of one repetition does nothing.** People miss by about one when they say how many were left (Halperin et al., 2021; Refalo et al., 2024), and by more in long sets. A change needs missed repetitions, broken technique or a difference of 2.
- **One tap on "Hecho" stores the planned RIR**, which the person did not say. That value equals the plan, so it never triggers a proposal. With missed repetitions the stored RIR is ignored.
- **The size comes from the e1RM formula already used** (repetitions + RIR), with limits: 5% up and 10% down. Up rounds down. If the jump cannot be loaded within those limits, there is no proposal: with light dumbbells 2.5 kg is too much. With plates in lb, the proposal is a load that can be built.
- **One raise per exercise and workout.** Simulating thousands of exercises with people who misjudge their reserve showed the load going up and down in up to 77% of them with RIR 1. The cause was lowering with 0 left when the plan asks for 1, and raising again after a change. Without both it is under 7%. On a day 6% weaker than planned, failed sets go from nearly all to about 1 in 5 (RIR 1) or 1 in 20 (RIR 2-3).
- **"4+" does not say how many**, so with a target of up to 3 nothing goes up during the workout. The rule for the next week covers it.
- **It never goes up** in the deload, on a yellow or red day, with knee or back pain, after hard sparring or above 12 repetitions. It can always go down.
- **What to expect:** a meta-analysis found similar strength gains with adjusted and fixed loads (Hickmott et al., 2022). This is for not failing sets or wasting them, not a promise of more strength.
- **A suggestion worked** if more than half of the sets of the first workout with that load reached their repetitions, without broken technique or unplanned failure. With another load it is not judged, and without a later workout it says "Sin probar".
- **Only increases can be paused.** Repeating, lowering and deloading protect the person and are always offered.
- **No change to the database version.** `settings.raisesResumed` is optional; everything else is worked out from what was already stored.

## v0.23.0: routines built from your answers

Request (December 25): people start from zero, answer questions about their training and health, and get the routine and the exercises, with the science of why. The design is in [docs/phase-2-design.md](docs/phase-2-design.md).

- **Rules, not a language model.** The builder (`src/builder/`) is free, works offline, sends nothing and can be tested. The same answers always give the same plan.
- **Every number has a source** and every "Por qué" line is a fixed text tied to it (`reasons.ts`), so a claim cannot drift.
- **Volume is counted as fractional sets** (direct 1, indirect 0.5), as the rest of the app does. Targets: 8, 12 or 15 per muscle and week by experience, 2 fewer for strength, at most 8 for health, 6 in a gentle plan; core and calves half. A priority adds 4.
- **The minutes are a hard limit**, warm-up included. Optional exercises go first, then sets, never the first lift of the day. A property test runs 1,200 plans.
- **No more than 10 fractional sets of one muscle in one session**, where extra sets add little (Remmert et al., 2026).
- **Health answers make the plan gentle, they never block it**, because inactivity carries more risk than exercise for most people (Warburton et al., 2011). Three answers ask to see a doctor first. Loop does not diagnose, and the answers are not stored in the program.
- **Areas to look after only remove exercises.** It is not a treatment.
- **Eight weeks with the deload in week 8**, which is also the week an early deload repeats (`DELOAD_WEEK`).
- **First loads by effort.** Nobody has records on day one, so every load is chosen by reps in reserve and the double progression takes it from there.
- **Days D to F are optional in the schema.** Old programs, histories and backups stay valid, and going back to 0.22 only loses plans of more than 3 days.
- **A new routine only before the first workout of the current one**, so the weeks of two plans do not mix. The next block, built from what the person did, is part 2 of the phase.

## v0.24.0: equipment, blocks and new people

Request (December 25): test the app as new people, look at the databases, and build routines from the equipment and machines available.

- **Equipment is a list of pieces, not a "machines" box.** Two gyms rarely have the same ones. Answers saved by 0.23 are read as the machines of a full gym.
- **A loaded lift one level up beats an unused bar.** With a barbell and no easier option, a beginner gets the barbell lift, starting light. Pull-ups and dips are the exception: they move the whole body.
- **A new routine can start at any time**, which replaces "only before the first workout". What was trained is filed as its own block: the program goes to `files` as `program:<block>`, its sessions and sets get that block as `cycleId`, and the new plan starts at week 1. No kilo, repetition or date changes.
- **It needs no open workout**, so no set is left without its plan. A copy is taken first, and everything happens in one transaction.
- **Rows without an identity get one when filed.** A backup made before, merged after, finds the same workouts instead of adding them again.
- **Old load and calendar adjustments are kept and ignored** (`settings.blockStartedAt`): week 3 of the old block is not week 3 of the new one.
- **Between two of the person's own programs, a merge keeps the newest.** The template never replaces either.
- **No change to the database version.** The new fields are optional.
- **Goals the person did not set are not shown.** No weight goal, no protein number without a weight. Weight is optional and asked with its reason.
- **The next block uses the answers, not the results yet.** Adjusting it with what the person did is still part 2 of the phase, so the app does not promise it. Loads do carry over.
- **The warm-up belongs to the builder** (`warmup.ts`): 6 minutes without equipment or jumps. It is worked out when the program is read, so routines saved by 0.23 get it too.
- **The style shapes the days; the goal sets the dose.** Weights keep the split. Functional and gentle routines are always whole body. Calisthenics progresses by variant, so its range of repetitions is wide and the rule at the top is "next variant", not "2.5 kg more".
- **Calisthenics exercises are not picked for other styles**, but anyone can swap to them.
- **Loop does not treat injuries.** "Recuperar" asks if a professional saw the area. Without a yes there is no recovery exercise, and what trains the area directly goes to half the sets, 3 or more repetitions in reserve. With a yes, one or two easy exercises a day are added. Warning signs ask to see a doctor.
- **The new rules cite no studies**: "Criterio de Loop". The papers looked for could not be opened from here, and a source is only cited once read.
- **Areas are checked with rules** (`strains` in `catalog.ts`), not only a list on each exercise, so a new one is covered.
- **Their own machines live in the settings** (`machines`) and are hidden, never deleted. They go first for their movement, except when they work an area to look after: then the person chooses them.
- **Order is a layer over the plan** (`settings.order`). A set is stored by the position of its row, so rows never move; only what is shown first changes. Supersets, and a top set with its back-offs, move together. A new block starts without it.
- **The motive stays out of the program file**, which can be shared. It is in the settings and in backups. It never mentions streaks or guilt.
- **What must be true of any routine is written once** (`src/builder/people.ts`). Tests use a sample; `scripts/everyone.ts` runs over 75,000 combinations.
- **Loop still has no accounts.** Each person's data lives on their phone; the guide chapter says so and how to back up.

## v0.25.0: every exercise, muscle by muscle, and motion

Request (December 27): sophisticated motion, an easier way to see the progress of all exercises, and a fix for Músculos.

- **"Goes up" uses the same rule as the trends** (`trendSummary`): the change must clear the noise, with at least 4 workouts. The rest is "Sin cambio claro", not a failure.
- **Repetitions are only compared when the plan asked for the same.** Going from 15 to 10 because the block changed is not getting worse.
- **One measure per exercise**: estimated 1RM if there is one, else load, repetitions, time or distance.
- **Empty is explained, not filled with zeros.** Estimated data still never counts (`isReal`); the screen says so.
- **The muscle and exercise sheets live in the address** (`&m=`, `&e=`), so the back gesture closes them. Other sheets do not, because they hold forms.
- **Motion has to explain something**: where a thing comes from or what changed. Short, only `transform` and `opacity` outside the charts, no loops, nothing with reduced motion. Based on the motion guides of [Carbon](https://github.com/carbon-design-system/carbon-website/blob/main/src/pages/elements/motion/overview.mdx) and [Material](https://github.com/material-components/material-components-android/blob/master/docs/theming/Motion.md).
- **No animation library.** CSS and the browser's own animations are enough.
- **No change to the database.**

## v0.26.0: review of the whole app

Request (December 27): keep looking for what can be improved. Every screen was used with data, without data and before the cycle starts, plus a whole workout.

- **Settings are pages, not a long list.** Sections have an address (`/ajustes/datos`), and the old `#exportar` link still works.
- **The summary compares the best set of each exercise with the previous workout**, with the same measure as its sheet. Going down one day is shown in grey, never red, and points to the line of several weeks. Deload weeks are not compared.
- **One opinion about body weight.** Revisión used its own rule, which answered "on pace" when it lacked data. It now shows the finding of Análisis, or nothing.
- **What was not logged is not shown**, instead of a list of dashes.
- **No change to the database.**

## v0.27.0: weights and a class on the same day

Request (December 28): keep improving. That morning the owner asked if they should also ride the bike on a day with weights and kickboxing, and the app had no answer.

- **The person says it, the app does not guess.** "Hoy también voy" is stored as a date in the settings (`sportToday`), so it expires by itself.
- **The advice comes from the guide**: weights first, more than 3 hours apart (Schumann et al., 2021, already cited there), and no optional cardio with less than 6 hours of sleep. That a class replaces the optional cardio is a criterion of Loop.
- **It only speaks on a double day.** With one of the two things there is nothing to order.
- **Classes are edited in place** (same id); deleting offers "Deshacer".
- **No change to the database.**

## v0.28.0: a version for everybody

- **The email is stored, not sent.** There is no server yet, so asking for it cannot sign anyone up or tell the owner who uses Loop. The screen says so. It lives in the settings, travels in the backups and never goes in the program file. Real accounts are still part 3 of phase 1.
- **Age is three groups, not a birthday.** Only what changes the plan is asked. Without an answer the plan is the one for adults, the same as before.
- **13 to 17:** supervision and technique first, following the abstract of Faigenbaum et al., 2009. The margin of 2 repetitions and the 6-repetition minimum are Loop's criterion. No fat-loss goal, body weight, protein goal or creatine: Loop does not put numbers on the body of someone who is still growing.
- **65 or more:** balance goes first each day, with a support nearby, because exercise that challenges balance prevents more falls (Sherrington et al., 2016). No jumps or power, stable exercises first, and intervals are left out. That is conservative on purpose: Loop cannot see how the person moves.
- **"Bajar grasa" is strength plus cardio.** No diet, calories or target weight, as in the rest of the app.
- **Endurance and mobility may take 60 % of a session** instead of 40 %; otherwise the name of the goal would not match the work.
- **"Más" is not offered with a health answer**, and does not change a gentle plan.
- **`dayTemplates.B` is optional** so a one-day plan is valid. Older files are read the same.
- **The QR code is a file made once** for the public address, so no library ships with the app. Screenshots for the Android install dialog are not saved for offline use.

## v0.29.0: stories

- **An image, not a direct post.** A web app cannot publish to Instagram or open its story editor with a picture. The phone's share menu can, and the image also works in WhatsApp or saved to the gallery.
- **Drawn on a canvas, on the phone.** No service sees the photo. Drawing it again also drops its EXIF data, location included.
- **The photo is not stored.** It is not a progress photo: keeping it would fill backups with something the person did not ask to save.
- **One big figure.** The record that went up the most or, without a record, how many exercises improved. A deload never claims improvements, as in the summary.
- **Always dark, whatever the theme,** so the text reads over any photo. The top 250 px and bottom 280 px stay free for the buttons Instagram puts there.
- **No link on the image.** The person decides whether to promote the app.
- **The image is made before the tap.** iOS only opens the share menu right after a touch.

## v0.30.0: the workout and the body

- **The ring became two numbers.** The screen wrote the load three times (plan, ring and buttons). Now each number is next to the buttons that change it. The ring stays only for the rest, where it shows time.
- **A muscle, not a photo or video.** It is what the app already has, works offline and tells what to feel. Exercises without assigned muscles (power, jumps) show the plain torso instead of guessing.
- **The body is filled out in the shader** (until v0.35.0), not in the mesh: the file is the same 350 KB and touching a muscle still matches what you see.
- **The glow is only for dark mode** and comes from the muscles themselves, drawn small and blurred by scaling. Canvas filters do not work in older Safari.
- **The sticker is measured to its content** and has no background, as in Strava. It is copied because pasting is the way to put it over a photo or video already in a story.

## v0.31.0: Spanish and English

- **Spanish stays in the source, English comes at compile time.** A Babel plugin (`scripts/i18n-babel.mjs`) turns each text with an entry in `src/i18n/en.json` into a call. The screens stay readable, there is no list of keys to keep, and no library ships with the app. A sentence with values is one entry, so English can order it its own way.
- **The dictionary is a separate file** (about 90 KB compressed) that loads only in English, although it is saved for offline use.
- **Values never change with the language.** What the app stores or compares ("aceptada", "barra") stays in Spanish, so a backup means the same in both languages. A single lower-case word is translated only where the dictionary names the file, and `src/i18n/values.test.ts` checks the rest with the TypeScript types.
- **Two more guards:** a test fails when a Spanish text has no English, and a browser test walks the app in English looking for Spanish.
- **Programs are translated when they are read, not when they are saved.** Known texts and sentence shapes change; anything the person wrote stays.
- **Changing the language reopens the app.** Many texts are built once at the start; reopening is simpler and safer than rebuilding them. That is why it waits for an open workout to end.
- **The home screen name and install card stay in Spanish:** a web app has a single manifest.
- **Foods keep their Colombian names** (arepa, bandeja paisa) because they have no English one.

## v0.32.0: several sports, and the Muscles screen

- **The first sport is the main one and keeps no name in its logs and days**, as before. Additional sports carry theirs. Nothing saved had to change, and an older backup still means the same.
- **The kind of sport comes from its name** (combat, racket, other). It only decides the icon, the words and whether sparring is asked about. The load is always minutes × RPE.
- **Removing a sport hides it, never its logs.**
- **Colour carries the value, not a band.** Lightness changes steadily, so equal steps in sets look equal. In the dark theme more is lighter; in the light theme more is darker.
- **Progress uses violet and amber around grey**, checked for colour blindness, always next to a word or a number. Green, amber and red stay for recovery.
- **A muscle goes up when more of its direct exercises go up than down.** A change within the normal variation only tints the grey. Exercises that cannot be compared, such as after the plan asks for other repetitions, do not count as steady.
- **Feedback goes to the person who shared the app** because there is no server and the owner's address would be public. `FEEDBACK_EMAIL` still turns it into an email.

## v0.34.0: sports in the muscles

- **Two uses, two rules.** For recovery, sport and sets add up, because they tire the same muscle. For growth they stay apart: an hour of squash does not replace sets close to failure, so it never counts toward the 10-20 reference, the plan or "Progreso".
- **The weights are Loop's judgement, not a measurement** (`src/domain/sportLoad.ts`), and the app says so. The scale is anchored on one point: an hour at RPE 7 leaves the main muscle like 4 sets done today, which is "Cargado". It then halves each day, as sets do. One session has a cap.
- **The size comes from minutes × RPE**, which every log already has, so old logs count too and nothing saved changes.
- **A sport Loop does not know is not shared among muscles.** Guessing would paint the map with invented data. It still counts in the total load.
- **A weekly class must not shuffle the plan.** Sport changes the suggested workout only when a muscle ends up loaded; otherwise it is just a line of advice.

## v0.35.0: one body, and what each sport and exercise works

Request (December 30): a premium 3D body with a face that does not look odd and cleaner muscles; studies on the muscles each sport and exercise uses, with the impact in the app.

- **One surface instead of 119 loose meshes.** The scan's muscles leave gaps, sharp sheets and bones in view, and no shader hides that. `scripts/body3d.py` turns them into volumes, joins and smooths them, and marks each muscle on the resulting skin. Borders between muscles are cut into the mesh, so they stay sharp up close.
- **A head without features.** A real face, blurred or not, looks odd at this size and says nothing about muscles.
- **The script is Python** because the work is with volumes (numpy, scipy, scikit-image). It runs by hand, takes about 3 minutes and adds nothing to the app or its build.
- **Impact is separate from set counting.** Sets still count 1 for direct and 0.5 for helping muscles, so no past number changes. Impact also shows what holds the body, such as the lower back in a squat.
- **Studies give the order, Loop gives the numbers.** Most measure muscle activation with electrodes, each with its own scale and few trained people. Turning that into exact percentages would claim more than they say, so the app shows high, medium and low, with the study linked. Activation is not growth, and the app says it.
- **Abstracts were read, not always the full text.** Each sentence repeats what its abstract reports. Where no study was found (jumps, cleans, dance, CrossFit and others), it says "Criterio de Loop".
- **Sport weights changed where the studies pointed elsewhere:** more hamstrings in soccer, more legs in kickboxing and table tennis, more arms in swimming and climbing. That moves the sport part of "Series" and "Recuperación", also for old logs, because it is worked out from minutes × RPE.
