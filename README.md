# Loop

Installable web app (PWA) for following **Macrocycle 2** (16 weeks, 3 gym days plus kickboxing) and logging training, food, water, weight, sleep, check-ins and photos. It works offline, keeps everything on the device, and has no server, analytics or trackers.

**URL:** https://juanfehs.github.io/loop/

> The app's interface is in Spanish.

## Install on iPhone

1. Open the URL in **Safari**.
2. Tap **Share** → **Add to Home Screen** → **Add**.
3. Always open Loop from the icon. Data in the icon and in Safari are kept separately.

After the first load it works in airplane mode. When a new version is available, a "Nueva versión disponible – Actualizar" banner appears; the app never reloads itself during a workout.

## Features

- **Today:** the day's card from the real calendar (Colombian holidays, pauses, repeated weeks, moved sessions), a readiness check-in, rings for protein, water, sleep and creatine, and progression suggestions.
- **Guided workout:** warm-up checklist, one-tap sets, quick editor, timestamp-based rest timer (survives backgrounding), Wake Lock, warm-up sets, plate calculator, substitutions, and a summary with records and a shareable card.
- **Quick log (+):** water, food (templates, recents, favorites, library, custom, barcode lookup with Open Food Facts), weight, waist, body fat, sleep, creatine, kickboxing.
- **Plan:** blocks, a 16-week calendar, goals, session tables identical to the manual, and reversible calendar and load adjustments.
- **Progress:** real vs planned vs target e1RM, records, weight with trend and projection, body composition and FFMI, protein, water, sleep, readiness, sRPE and ACWR, volume per muscle, and findings with n ≥ 6.
- **Weekly review** with a "Copy summary for Claude" button.
- **Offline guide:** manual chapters, exercise library, installation, iOS shortcuts and backup.
- **Your data:** JSON and CSV export/import, encrypted backup to GitHub, `.ics` calendar, photos with ghost overlay and comparison, demo data, and erase everything.

## Updating the plan

The plan comes from [`public/programa_macrociclo2.json`](public/programa_macrociclo2.json) (schema `forja.program/1`), validated with Zod on load ([`src/data/programSchema.ts`](src/data/programSchema.ts)). To change it, edit the JSON, run `npm run check` (it includes the test that compares all 48 sessions against the `raw` text) and push to `main`.

## Run locally

Requires Node 22 or later.

```powershell
npm ci
npm run dev
```

Open http://localhost:5173/loop/.

| Command         | What it does                                                                                    |
| --------------- | ----------------------------------------------------------------------------------------------- |
| `npm run check` | Types (strict TS), lint and unit tests (Vitest + fake-indexeddb)                                |
| `npm run build` | Production build in `dist/` with a service worker                                               |
| `npm run e2e`   | E2E with Playwright on iPhone 13 (WebKit) + axe; on Windows use `$env:E2E_BROWSER='chromium'`   |
| `npm run icons` | Regenerates the PNG icons from the SVGs                                                         |

## Deploy

Every push to `main` runs [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml): `npm run check`, WebKit e2e, build and publish to GitHub Pages. If anything fails, nothing is published.

## Encrypted backup

Optional, to a **private** `loop-data` repository with a fine-grained token (only _Contents: Read and write_ on that repository). Data is encrypted on the device with AES-GCM 256 and PBKDF2-SHA-256 (600,000 iterations). Step-by-step instructions are in the app's Guide (chapter "Respaldo cifrado en GitHub").

## Documents

- [DECISIONES.md](DECISIONES.md): technical decisions and notes on the program JSON (in Spanish for now).
- [CHANGELOG.md](CHANGELOG.md): versions.
