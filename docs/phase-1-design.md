# Phase 1 design: cloud and accounts

Status: **approved on 2026-12-24, with changes.** Part 1 of 3 (the device) was published in 0.17.0. Part 2 (the server) is built: see [server.md](server.md). Part 3 has no code yet.

What the owner decided:

- **No spending.** Free plans only: no domain and no Supabase Pro.
- **An address of its own, for free**, so Loop stops sharing one with other sites.
- **Google is the only way to sign in.** Codes by email need a domain (see Signing in).
- **Trial by invitation only**, in three pull requests.
- **A copy before anything that touches data.** This now includes updating the database.

## Goal

A person can sign in, see the same data on every device, export it and delete it. Loop keeps working offline and without an account. Nothing already on a device is lost.

Not in this phase: the questionnaire (phase 2), AI (phase 3), feedback and metrics (phase 4), photo sync.

## Architecture

- **On the device:** IndexedDB (Dexie) stays the copy the app reads and writes. No screen waits for the network.
- **Sync module (new):** records every local change in an outbox, sends it when there is a connection, and brings changes from other devices.
- **Supabase (Free, US East):** sign-in, Postgres with row-level security (RLS), and a few database functions. No Edge Functions yet; they arrive with the AI.
- **Cloudflare Pages (Free):** serves the app at an address of its own.
- **`loop-data` (private):** a daily encrypted copy of the server.

If the Supabase address is not set at build time, the app has no account screens and behaves as it does today. That is also the off switch.

### Why Supabase

| Option                  | Cost for 50 users                                  | What we would have to build                   | Verdict                                                                                     |
| ----------------------- | -------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------- |
| **Supabase**            | $0                                                 | Sync                                          | Sign-in, per-person permissions in the database, plain Postgres that can be moved elsewhere |
| Firebase                | $0, but functions need a card on file              | Sync rules and conflicts; reports without SQL | Works, harder to leave and to analyze in phases 3 and 4                                     |
| Cloudflare D1 + Workers | $0 to $5 a month                                   | Sign-in, permissions and sync                 | Cheapest to grow, most security code of our own                                             |
| Dexie Cloud             | Free for 3 users, then from $0.12 per user a month | Almost no sync code                           | Least work, but health data goes to a smaller provider, and phase 3 still needs a server    |

## Finding: Loop shares its address with other sites

`juanfehs.github.io/loop`, `/bruma-app` and `/CV` are one origin for the browser. A flaw in any of them could read Loop's data and, with accounts, the sign-in session. That is not acceptable for other people's health data.

**Decision:** publish the same build at a free `<name>.pages.dev` address on Cloudflare Pages.

- `pages.dev` is on the [Public Suffix List](https://publicsuffix.org/list/public_suffix_list.dat), so browsers treat each project as a separate site.
- It can send security headers, which GitHub Pages cannot.
- Free plan limits: 500 builds a month, 20,000 files per site and 25 MiB per file. Loop uses a few dozen files, and GitHub Actions builds it.
- Accounts are enabled **only** at the new address. The current one keeps working without accounts and shows a notice.
- A browser does not carry data between addresses. Today's users move with an export: save the file, open the new address, import it, and compare the counts on screen. The old app is not erased.
- The address belongs to Cloudflare. Moving to an own domain later means one more export and import.

## Tables on the server

Every table has RLS on. A person reaches only rows with their own `user_id`, and writes only through the functions below.

| Table      | Main columns                                                                                    | Purpose                                                    |
| ---------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `profiles` | `user_id`, `created_at`, `sync_seq`, `bytes_used`                                               | One per account; change counter and quota                  |
| `devices`  | `user_id`, `device_id`, `label`, `last_seen_at`                                                 | Lets the person see and remove devices                     |
| `records`  | `user_id`, `kind`, `uid`, `data` (jsonb), `updated_at`, `field_ts` (jsonb), `deleted_at`, `seq` | All synced data, one row per item                          |
| `consents` | `user_id`, `purpose`, `policy_version`, `granted`, `at`                                         | Proof of each authorization and withdrawal; only adds rows |
| `invites`  | `email`, `invited_at`, `used_at`                                                                | Who may create an account while it is a trial              |

**One `records` table instead of 14.** The device schema already changes with each version. With a generic table, a new optional field needs no server migration, and there is a single permission rule to get right. Phases 3 and 4 can read it through SQL views. The cost is that the server checks only size and kind; the Zod schemas on the device check the content before saving it.

| Function                           | What it does                                                                     |
| ---------------------------------- | -------------------------------------------------------------------------------- |
| `sync_push`                        | Applies a batch of changes in one transaction; sending it twice has no effect    |
| `sync_pull`                        | Returns changes after a given `seq`, in pages                                    |
| `sync_digest`                      | Counts per kind, to compare the device with the server                           |
| `register_device`, `remove_device` | Added while building: a removed device stops syncing and its session is closed   |
| `set_consent`                      | Records a decision; withdrawing health consent deletes that data from the server |
| `export_my_data`                   | Everything stored about the person, as JSON                                      |
| `delete_my_account`                | Deletes the account and, in cascade, every row above                             |

## Changes on the device (Dexie v4, only additions)

- New tables: `outbox` (pending changes) and `syncState` (account, device, position). Both stay empty without an account.
- New optional fields: `uid`, with an index, on the tables that use numeric ids, and `updatedAt`.
- **The update rewrites no row.** New rows get a `uid` when created, and old ones when they are edited. The rest receive theirs when the person creates an account.
- **Safety copies** live in a separate database, `loop-copias`. The proposal had them as a table, but the copy must exist before the new version opens the main database.

**When a copy is made:** before updating the database, importing, replacing, changing the program, importing or undoing cycle 1, loading or deleting demo data, and going back to another copy. Each copy is read back and counted. If it fails, the operation does not run. The copy from an update is never removed on its own; of the others, the last five stay.

**Capturing changes.** Fourteen files write to the database today. Instead of editing each one, a Dexie middleware records the change in the outbox within the same transaction: either both are saved or neither is.

**Identity.** Numeric ids repeat across devices, so they never leave the device. New rows get a random `uid`. Older rows, and the ones each device creates by itself, get one computed from what does not change:

| Data                     | Computed from                            |
| ------------------------ | ---------------------------------------- |
| Imported cycle 1 session | cycle, week, day                         |
| Other session            | cycle, start time                        |
| Set                      | session `uid`, row, set number, exercise |
| Meal                     | date, time, text                         |
| Food                     | template id, or creation time and name   |
| Daily log, check-in      | date                                     |

Two equal rows are told apart by their order.

## Conflicts

- **Different fields of the same item:** both stay. Weight typed on a tablet and sleep typed on the phone end up in the same day.
- **The same field:** the latest edit wins. A clock set in the future is corrected by the server.
- **Water:** each drink is its own entry, so two devices add up.
- **Deletes** travel as marks. A device with an empty database never deletes anything on the server.
- **Undo** brings the item back with the same `uid`.
- **Many deletes at once** (more than 50) stop and ask the person first.
- **Workouts** upload when finished. During a workout nothing received is applied.
- **Not synced:** photos, demo data, the GitHub token, backup settings.

Sync runs when the app opens, when it returns to the screen, when the connection comes back, and a few seconds after a change. An iPhone does not let a web app sync while closed, and the app will say so.

## Signing in

**Google only.** By redirect, with no Google script in the app. Loop asks for the name and email address, nothing else.

Why there are no codes by email without a domain:

- Supabase's own email service sends only to members of the project's team, two messages an hour.
- Resend without a domain sends only to the address of whoever created the account.

Limits of using only Google:

- Each person needs a Google account. Apple sign-in stays out: it needs a paid membership ($99 a year).
- Google's screen shows the Supabase address (`<project>.supabase.co`), not "Loop". Showing the name needs Google to verify the brand.
- Asking only for name and email, Google shows no warning screen and authorizations do not expire after seven days, even in testing mode.
- Reports about installed iPhone apps disagree: in some, Google opens Safari and never comes back. It must pass a test on a real iPhone before anything else in part 3 is built.

**If that test fails:** the person signs in with Google in Safari, and Loop shows a one-time code there to type in the installed app. It is free and needs no email, but it needs one Edge Function and is not tested yet.

New accounts need an invitation. A Supabase hook, available on the Free plan, rejects other addresses, so nobody can fill the free quota. Each account is limited to 20 MB.

## First sign-in on a device with data

1. Save a full copy on the device and offer to save it to Files.
2. Ask for the authorizations (next section).
3. Give existing rows their `uid`.
4. Download what the account already has and combine it.
5. Upload the rest in batches. An interruption resumes where it stopped.
6. Compare counts per kind and show them: "En este iPhone: … · En tu cuenta: …". If they differ, say so and keep the copy.

If the device holds data from another account, Loop does not mix them: it offers to export first or cancel. Signing out keeps the data on the device; erasing it is a separate button.

"Reemplazar" on import is unavailable while signed in, because it would delete data on every device. "Combinar" matches by `uid` instead of by numeric id, which today can overwrite rows from another device.

## Personal data (Ley 1581 de 2012)

Two separate authorizations, both unchecked by default:

| Authorization         | Covers                                                                                                                    | Without it                                     |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| **Account and sync**  | Email, program, sessions, sets, calendar, adjustments, second sport                                                       | No account; Loop works on the device           |
| **Health (optional)** | Weight, body fat, measurements, sleep, food, check-ins and discomfort, workout notes, profile and injuries in the program | Those data stay on the device and never upload |

- The screen says that nobody is obliged to authorize health data, and that the data is stored in the United States by Supabase.
- Adults only (18 or older).
- Withdrawing the health authorization deletes that data from the server at once. The device keeps it.
- **Export:** the current file plus what the server stores.
- **Delete account:** offers the export, asks for confirmation, and deletes at once. It cannot be undone on the server; the device keeps its copy. Encrypted backups expire after 30 days, and the policy says so.
- **Privacy policy** in plain Spanish, inside the app and public: who is responsible and how to write to them, what is stored and why, who processes it (Supabase, Google, Cloudflare), where, for how long, how to see, correct, export or delete it, and the legal reply times (10 business days for questions, 15 for claims).
- It also states that the owner of the project can technically read the database. End-to-end encryption would prevent that, but a forgotten passphrase would lose the data, and support would be impossible. Not proposed for this phase.
- A lawyer should review the text before strangers are invited.

## Backups and secrets

- Supabase Free has no backups. A daily job in `loop-data` dumps the database, encrypts it with the owner's age public key, and keeps it as an artifact for 30 days. It is not committed: git would keep deleted people's data forever.
- A monthly job restores the latest copy into an empty database and compares counts.
- The job also writes a timestamp, since Free projects pause after a week with little activity.
- The app contains only the public Supabase key, which RLS makes safe to publish.
- Database changes go through a GitHub environment that waits for the owner's approval. Pull requests never see a secret.

## Tests

- **Merge rules:** two simulated devices make random changes, offline and in any order, and must end up equal with nothing lost.
- **Permissions:** person A tries to read and write person B's data in every table and function. All must fail.
- **End to end (Playwright):** a local Supabase inside GitHub Actions, two browsers, one offline; first upload with an existing history; interrupted upload; export; deletion.
- **Update:** a 0.16.0 database opens in the new version with every row identical.
- **Real iPhone, by the owner:** Google sign-in in the installed app, airplane mode, second device.

## Cost

**$0 a month.** Supabase Free, Cloudflare Pages Free and GitHub Actions.

What the free plans do not give:

- **No backups in Supabase.** Loop makes its own every day (see Backups and secrets).
- **Pausing.** Supabase pauses a free project after a week with little activity. The daily job writes to the database to avoid it, but Supabase does not guarantee that it is enough. If it pauses, Loop keeps working on each device and the owner restores the project from the dashboard.
- **Space:** 500 MB of database and 5 GB of traffic a month.

Measured rows average 295 bytes per set and about 200 KB per program. With indexes, an active person needs roughly 4 MB a year (estimate), so 50 people use about 200 MB in the first year.

If the trial grows: Supabase Pro ($25 a month) and a domain ($10 to $15 a year, estimate).

## Risks

| Risk                                          | What we do                                                                          |
| --------------------------------------------- | ----------------------------------------------------------------------------------- |
| Losing or duplicating data on first upload    | Local copy first, computed identities, counts compared on screen, resumable upload  |
| A mistake deletes data on every device        | Deletes only by explicit action, limit of 50, marks instead of absences             |
| One person sees another's data                | RLS on every table, writes only through functions, a test per table                 |
| Leak of health data                           | Optional authorization, own address, no third-party scripts, daily copies encrypted |
| Free project pauses or fails                  | The app keeps working on the device; daily copy outside Supabase                    |
| Google sign-in fails on installed iPhone apps | Test it first on a real iPhone; code from Safari as plan B                          |

## Delivery

Three pull requests, each one safe to publish on its own:

1. **Device:** safety copies, Dexie v4, outbox, identities, combining by identity. No network. On screen: the list of copies and a preview before combining a file.
2. **Server:** migrations, permissions, functions, their tests, backups. The app does not change.
3. **Accounts:** sign-in, authorizations, first upload, sync, devices, export, deletion, privacy policy, new address.

The phase is done when the owner signs in on the iPhone, sees equal counts on the device and in the account, and opens the same data on a second device.

## What the owner has to do

Before part 2: create a free Supabase account and project. Before part 3: create free Cloudflare and Google Cloud accounts, and choose the name and contact address to publish in the privacy policy. Keys go straight into GitHub secrets, never into a chat.

## Sources

- Supabase: [pricing](https://supabase.com/pricing), [email sign-in](https://supabase.com/docs/guides/auth/auth-email-passwordless), [email templates](https://supabase.com/docs/guides/auth/auth-email-templates), [email limits](https://supabase.com/docs/guides/auth/auth-smtp), [project pausing](https://supabase.com/docs/guides/platform/free-project-pausing), [Google sign-in](https://supabase.com/docs/guides/auth/social-login/auth-google), [auth hooks](https://supabase.com/docs/guides/auth/auth-hooks), [Apple sign-in](https://supabase.com/docs/guides/auth/social-login/auth-apple), [backups in GitHub Actions](https://supabase.com/docs/guides/deployment/ci/backups), [regions](https://supabase.com/docs/guides/platform/regions)
- Google: [testing mode and its exceptions](https://support.google.com/cloud/answer/15549945)
- Cloudflare Pages: [limits](https://developers.cloudflare.com/pages/platform/limits/), [headers](https://developers.cloudflare.com/pages/configuration/headers/)
- [Resend errors](https://resend.com/docs/api-reference/errors), [Firebase pricing](https://firebase.google.com/pricing), [Cloudflare Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), [Dexie pricing](https://dexie.org/pricing), [Apple Developer Program](https://developer.apple.com/programs/whats-included/)
- Installed iPhone apps and sign-in: [email links](https://intercom.help/progressier/en/articles/10433517-can-you-use-magic-links-in-a-pwa), [Google](https://intercom.help/progressier/en/articles/9519381-google-oauth2-is-not-working-in-my-pwa-on-ios-why)
- Colombian law: [Ley 1581 de 2012](https://www.unidadvictimas.gov.co/wp-content/uploads/Documentos/ley/Ley_1581_2012.pdf), [Decreto 1377 de 2013](https://www.unidadvictimas.gov.co/wp-content/uploads/Documentos/decretos/DECRETO_1377_2013.pdf)
