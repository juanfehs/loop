# Loop

Installable web app (PWA) for following a 16-week strength program (3 gym days plus an optional second sport) and logging training, food, water, weight, sleep, check-ins and photos. It works offline, keeps everything on the device, and has no server, analytics or trackers.

**URL:** https://juanfehs.github.io/loop/

> The app's interface is in Spanish and English.

## Install on Android

1. Open the URL in **Chrome**.
2. Tap **Instalar** in the banner, or the **⋮** menu → **Add to Home screen** / **Install app**.
3. Open Loop from the icon.

To share it, use the link or the QR code in Settings → Compartir Loop. Each person's data stays on their own phone.

## Install on iPhone

1. Open the URL in **Safari**.
2. Tap **Share** → **Add to Home Screen** → **Add**.
3. Always open Loop from the icon. Data in the icon and in Safari are kept separately.

After the first load it works in airplane mode. When a new version is available, a "Nueva versión disponible – Actualizar" banner appears; the app never reloads itself during a workout.

## Features

- **Today:** the day's card from the real calendar (Colombian holidays, pauses, repeated weeks, moved sessions), a one-tap or full readiness check-in, your week, the workout itself (at the gym or without equipment), water, protein and creatine at hand, and progression suggestions.
- **Guided workout:** one set at a time or the full list, warm-up checklist, one-tap sets, quick editor, timestamp-based rest timer (survives backgrounding), Wake Lock, warm-up sets, plate calculator, substitutions, and a summary with records and a shareable card.
- **Quick log (+), by tapping or writing:** water, food (templates, recents, favorites, library, custom, barcode lookup with Open Food Facts), weight, waist, body fat, sleep, creatine, kickboxing.
- **Plan:** blocks, a 16-week calendar, goals, session tables identical to the manual, and reversible calendar and load adjustments.
- **Progress:** three rings for the last 7 days, a body map with sets and recovery per muscle, trends for 7 days, 28 days or 6 months, real vs planned vs target e1RM, records, weight with trend and projection, body composition and FFMI, protein, water, sleep, readiness, sRPE and ACWR, volume per muscle, and an analysis that compares you with your own normal range, shows what helps or slows you down with its margin of error, and explains why a lift is not going up.
- **Weekly review** with a "Copy summary for Claude" button.
- **Offline guide:** manual chapters, exercise library, installation, iOS shortcuts and backup.
- **Your data:** JSON and CSV export/import, encrypted backup to GitHub, `.ics` calendar, photos with ghost overlay and comparison, demo data, and erase everything.

## Your program stays on your device

The app ships only a template with no one's data: [`public/programa_plantilla.json`](public/programa_plantilla.json) (schema `forja.program/1`, validated with Zod in [`src/data/programSchema.ts`](src/data/programSchema.ts)).

- **New users** answer a few questions (goal, age group, days, time, equipment, areas to look after) and Loop builds an 8-week routine with its reasons ([`src/builder`](src/builder)). Name and email are optional and stay on the device.
- **Example program:** they can also start from the 16-week one; they enter height, weight, goal, their other sport and, optionally, a recent best set for squat, bench and deadlift. Loop scales every load of the template to those marks ([`src/data/userProgram.ts`](src/data/userProgram.ts)) and saves the result in IndexedDB. Without marks, loads are chosen by effort (RIR).
- **Your own program:** a program JSON with your profile, injuries and loads, or a cycle 1 history (`loop.history/1`), is imported from Settings → Tu programa (or from the welcome screen). It lives only on the device and travels inside your backups. Never commit it to this repository.

To change the template, edit the JSON, run `npm run check` (it includes the test that compares all 48 sessions against the `raw` text) and push to `main`.

## Run locally

Requires Node 22 or later.

```powershell
npm ci
npm run dev
```

Open http://localhost:5173/loop/.

| Command         | What it does                                                                                  |
| --------------- | --------------------------------------------------------------------------------------------- |
| `npm run check` | Types (strict TS), lint and unit tests (Vitest + fake-indexeddb)                              |
| `npm run build` | Production build in `dist/` with a service worker                                             |
| `npm run e2e`   | E2E with Playwright on iPhone 13 (WebKit) + axe; on Windows use `$env:E2E_BROWSER='chromium'` |
| `npm run icons` | Regenerates the PNG icons from the SVGs                                                       |

## Test and deploy

Everything runs in GitHub Actions, so no personal computer is needed:

- [`ci.yml`](.github/workflows/ci.yml): on every pull request, `npm run check`, WebKit e2e and the clean build. It uses made-up data and no secrets.
- [`server.yml`](.github/workflows/server.yml): tests the accounts server (`supabase/`) and, on `main`, applies its migrations after the owner approves. The app does not use it yet. See [docs/server.md](docs/server.md).
- [`deploy.yml`](.github/workflows/deploy.yml): every push to `main` repeats CI and publishes to GitHub Pages. If anything fails, nothing is published.
- [`cloud-session.yml`](.github/workflows/cloud-session.yml): rehearses a Claude Code cloud session from a clean clone.

To work from the cloud, open the repository in [Claude Code on the web](https://claude.ai/code). [CLAUDE.md](CLAUDE.md) has the commands and the rules.

"Tu opinión" in Settings sends what the person writes, plus the version and the kind of phone, through the share menu to whoever invited them. If the repository variable `FEEDBACK_EMAIL` is set, it opens an email to that address instead; the address is then visible in the published app.

## Encrypted backup

Own programs and histories never go in this repository. The owner's are in the private `loop-data` repository, encrypted with SOPS and age.

Optional, to a **private** `loop-data` repository with a fine-grained token (only _Contents: Read and write_ on that repository). Data is encrypted on the device with AES-GCM 256 and PBKDF2-SHA-256 (600,000 iterations). Step-by-step instructions are in the app's Guide (chapter "Respaldo cifrado en GitHub").

## Documents

- [DECISIONS.md](DECISIONS.md): technical decisions and notes on the program JSON.
- [CHANGELOG.md](CHANGELOG.md): versions.

## Credits

- 3D body (`public/body3d.bin`): adapted from [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/), © The Database Center for Life Science, licensed under [CC Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). Changes: muscles merged into one smooth surface, head without features, simplified, shading and muscle borders added. See `scripts/body3d.py`.
