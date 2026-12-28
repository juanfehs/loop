# Loop

Training PWA for iPhone (React 18, TypeScript, Vite, Dexie, Tailwind), offline first, published on GitHub Pages at https://juanfehs.github.io/loop/. Read [README.md](README.md), [DECISIONS.md](DECISIONS.md) and [CHANGELOG.md](CHANGELOG.md) before proposing changes.

## Commands

| Task                    | Command                                         |
| ----------------------- | ----------------------------------------------- |
| Install                 | `npm ci` (Node 22 or later)                     |
| Develop                 | `npm run dev`, then http://localhost:5173/loop/ |
| Types, lint, unit tests | `npm run check`                                 |
| End-to-end tests        | `npm run e2e`                                   |
| Production build        | `npm run build`                                 |

- **Claude Code in the cloud:** `scripts/cloud-setup.sh` runs `npm ci` when the session starts, and `npm run e2e` uses the preinstalled Chrome. If `node_modules` is missing, run `npm ci`. WebKit, the iPhone engine, runs in GitHub Actions on every pull request.
- **Windows:** WebKit is unstable there. Use `E2E_BROWSER=chromium npx playwright test --workers=1`, with port 4173 free.
- No task here needs a key, a token or real data. If one seems to, stop and ask.

## Publish

1. Work on a branch and open a pull request to `main`. **CI** runs `check`, `e2e` (WebKit) and the clean `site` build.
2. Wait for the owner's approval. Merging to `main` publishes, so never merge, push to `main` or run **Deploy** without it.
3. After the merge, **Deploy** repeats CI and publishes. Confirm that the run is green and that Ajustes shows the new version.

`gh pr` does not work in cloud sessions (no GraphQL): use the built-in GitHub tools or `gh api`.

## Accounts server

In `supabase/`; read [docs/server.md](docs/server.md) first. Its tests run inside `npm run check`, without Docker or an account.

- Migrations only add files. Never edit a published one, never run one by hand on the real project, never `supabase config push`.
- A new table on the device needs its row in `private.kinds`. Health data goes in a health kind; if a field is health data in an ordinary table, add it to `blocked`.
- A new table or function grants only what it needs, and `permissions.test.ts` lists it.

## Personal data

This repository is public.

- Never commit profiles, injuries, body weights, histories, backups or keys. Use made-up data in tests: `src/data/fixtures/historial_ejemplo.json` and `public/programa_plantilla.json`. `src/data/privacy.test.ts` guards this.
- The owner's program and history live encrypted (SOPS + age) in the private repository `juanfehs/loop-data`. Do not open or decrypt it to work on Loop.
- Keys live only in GitHub secrets and in the owner's password manager.

## How to work

- Work in phases. Start each one with a design (architecture, tables, costs, risks) and wait for approval before writing code. One branch and one pull request per phase.
- Code, commits, pull requests and docs in English. The interface is written in Spanish, with its English in `src/i18n/en.json` (a test fails if one is missing); messages to the owner in Spanish.
- Do not add Claude as a co-author of commits.
- Update CHANGELOG.md, and DECISIONS.md when a decision changes.

## Rules that protect people's data and trust

- Dexie changes only add. Never delete, overwrite or reset what is on a device; deleting is always a user action with confirmation and undo.
- Anything that touches many rows calls `takeCopy` (`src/data/safety.ts`) first and stops if it fails. Raising `DB_VERSION` makes a copy on its own.
- Match rows from another device by identity (`src/data/identity.ts`), never by numeric id. Restores and imports use `writeVerbatim`.
- Estimated data (`plan_importado`) never counts for records, findings or adherence: use `isReal`.
- Safe areas come from `env()` through `--sat` and `--sab`, never fixed pixels.
- Local dates never go through `toISOString()`. Timers use timestamps, not `setInterval` counts. Never reload the app during a workout.
- Plates are in lb, everything else in kg.
- No medical advice, no invented nutrition values, no findings without enough data. Verify a scientific claim before citing it.
- Do not promise what an iOS PWA cannot do (Live Activities, notifications without a server, guaranteed vibration).
- No third-party trackers or CDNs. A new external service needs approval and its origin in the CSP of `index.html`.
