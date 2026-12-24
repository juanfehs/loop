# Phase 1 design: cloud and accounts

Status: **proposal, waiting for the owner's approval.** No code has been written.

## Goal

A person can sign in, see the same data on every device, export it and delete it. Loop keeps working offline and without an account. Nothing already on a device is lost.

Not in this phase: the questionnaire (phase 2), AI (phase 3), feedback and metrics (phase 4), photo sync.

## Architecture

- **On the device:** IndexedDB (Dexie) stays the copy the app reads and writes. No screen waits for the network.
- **Sync module (new):** records every local change in an outbox, sends it when there is a connection, and brings changes from other devices.
- **Supabase (Free, US East):** sign-in, Postgres with row-level security (RLS), and a few database functions. No Edge Functions yet; they arrive with the AI.
- **Resend (Free):** sends the sign-in email.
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

**Proposal:** give Loop its own domain. Sign-in email needs one anyway, so it adds no cost.

- The same build is published at the new address, on a host that can send security headers (GitHub Pages cannot). Cloudflare Pages is the candidate; its limits must be checked first.
- Accounts are enabled **only** at the new address. The current one keeps working without accounts and shows a notice.
- A browser does not carry data between addresses. Today's users move with an export: save the file, open the new address, import it, and compare the counts on screen. The old app is not erased.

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

| Function            | What it does                                                                     |
| ------------------- | -------------------------------------------------------------------------------- |
| `sync_push`         | Applies a batch of changes in one transaction; sending it twice has no effect    |
| `sync_pull`         | Returns changes after a given `seq`, in pages                                    |
| `sync_digest`       | Counts per kind, to compare the device with the server                           |
| `set_consent`       | Records a decision; withdrawing health consent deletes that data from the server |
| `export_my_data`    | Everything stored about the person, as JSON                                      |
| `delete_my_account` | Deletes the account and, in cascade, every row above                             |

## Changes on the device (Dexie v4, only additions)

- New tables: `outbox` (pending changes), `syncState` (account, device, position) and `safetyCopies` (a full copy before the first upload).
- New optional `uid` field and index on the tables that use numeric ids.
- Nothing is rewritten when the app updates. Existing rows receive a `uid` only when the person creates an account.

**Capturing changes.** Fourteen files write to the database today. Instead of editing each one, a Dexie middleware records the change in the outbox within the same transaction: either both are saved or neither is.

**Identity.** Numeric ids repeat across devices, so they never leave the device. Existing rows get a `uid` computed from what does not change, so the same data restored on two devices does not appear twice:

| Data                     | Computed from                            |
| ------------------------ | ---------------------------------------- |
| Imported cycle 1 session | cycle, week, day                         |
| Other session            | cycle, start time                        |
| Set                      | session `uid`, row, set number, exercise |
| Meal                     | time                                     |
| Food                     | template id, or creation time and name   |
| Daily log, check-in      | date                                     |

A measurement with made-up data (69 sessions, 1,559 sets) gave no repeated keys. The set's own time cannot be used: moving the start of cycle 1 changes it.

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

1. **Email.** The message has a six-digit code and a link. On iPhone the link opens Safari, which does not share data with the installed app, so the app asks for the code. The link leads to a page with an "Entrar" button, because some mail filters open links and would use it up.
2. **Google.** By redirect, with no Google script in the app. Reports about installed iPhone apps disagree, so it must pass a test on a real iPhone. If it fails, the button is hidden there and the code remains.
3. **Apple.** Later. It needs a paid membership ($99 a year) and a key renewed every six months.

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
- **Privacy policy** in plain Spanish, inside the app and public: who is responsible and how to write to them, what is stored and why, who processes it (Supabase, Resend, Google if used), where, for how long, how to see, correct, export or delete it, and the legal reply times (10 business days for questions, 15 for claims).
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
- **Real iPhone, by the owner:** code sign-in, Google sign-in, airplane mode, second device.

## Cost

| Item                                                 | Per month                              |
| ---------------------------------------------------- | -------------------------------------- |
| Supabase Free, Resend Free, GitHub Actions           | $0                                     |
| Domain                                               | about $1 (estimate: $10 to $15 a year) |
| Optional: Supabase Pro (daily backups, never paused) | $25                                    |
| Optional: Apple sign-in                              | $99 a year                             |

Space: measured rows average 295 bytes per set and about 200 KB per program. With indexes, an active person needs roughly 4 MB a year (estimate), so 50 people use about 200 MB of the free 500 MB in the first year.

## Risks

| Risk                                            | What we do                                                                         |
| ----------------------------------------------- | ---------------------------------------------------------------------------------- |
| Losing or duplicating data on first upload      | Local copy first, computed identities, counts compared on screen, resumable upload |
| A mistake deletes data on every device          | Deletes only by explicit action, limit of 50, marks instead of absences            |
| One person sees another's data                  | RLS on every table, writes only through functions, a test per table                |
| Leak of health data                             | Optional authorization, own domain, no third-party scripts, daily copies encrypted |
| Free project pauses or fails                    | The app keeps working on the device; daily copy; Pro when it stops being a trial   |
| Google sign-in fails on installed iPhone apps   | Email code is the main path                                                        |
| Sign-in emails land in spam or exceed 100 a day | Own domain with SPF and DKIM; invitations in groups                                |

## Delivery

Three pull requests, each one safe to publish on its own:

1. **Device:** Dexie v4, outbox, identities, import by `uid`. No network and nothing new on screen.
2. **Server:** migrations, permissions, functions, their tests, backups. The app does not change.
3. **Accounts:** sign-in, authorizations, first upload, sync, devices, export, deletion, privacy policy, new address.

The phase is done when the owner signs in on the iPhone, sees equal counts on the device and in the account, and opens the same data on a second device.

## Decisions for the owner

1. Buy a domain and move Loop to it. **Recommended.**
2. Trial by invitation only. **Recommended.**
3. Three pull requests instead of one. **Recommended.**
4. Start on Supabase Free and move to Pro before inviting people outside the trial. **Recommended.**
5. Name and contact address to publish in the privacy policy.

The owner must create the Supabase, Resend and Google Cloud accounts and buy the domain. Keys go straight into GitHub secrets, never into a chat.

## Sources

- Supabase: [pricing](https://supabase.com/pricing), [email sign-in](https://supabase.com/docs/guides/auth/auth-email-passwordless), [email templates](https://supabase.com/docs/guides/auth/auth-email-templates), [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp), [auth hooks](https://supabase.com/docs/guides/auth/auth-hooks), [Apple sign-in](https://supabase.com/docs/guides/auth/social-login/auth-apple), [backups in GitHub Actions](https://supabase.com/docs/guides/deployment/ci/backups), [regions](https://supabase.com/docs/guides/platform/regions)
- [Resend pricing](https://resend.com/pricing), [Firebase pricing](https://firebase.google.com/pricing), [Cloudflare Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), [Dexie pricing](https://dexie.org/pricing), [Apple Developer Program](https://developer.apple.com/programs/whats-included/)
- Installed iPhone apps and sign-in: [email links](https://intercom.help/progressier/en/articles/10433517-can-you-use-magic-links-in-a-pwa), [Google](https://intercom.help/progressier/en/articles/9519381-google-oauth2-is-not-working-in-my-pwa-on-ios-why)
- Colombian law: [Ley 1581 de 2012](https://www.unidadvictimas.gov.co/wp-content/uploads/Documentos/ley/Ley_1581_2012.pdf), [Decreto 1377 de 2013](https://www.unidadvictimas.gov.co/wp-content/uploads/Documentos/decretos/DECRETO_1377_2013.pdf)
