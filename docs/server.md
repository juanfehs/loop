# The accounts server

A Supabase project (Free plan, US East) with the data of people who create an account. The app does not use it yet: that is part 3 of [phase 1](phase-1-design.md). Everything about it is in [`supabase/`](../supabase); nothing is changed by hand in the dashboard except the settings below.

| Path                   | What it is                                                                                          |
| ---------------------- | --------------------------------------------------------------------------------------------------- |
| `migrations/`          | Tables, permissions and functions. Only add files; never edit one that has been published           |
| `tests/`               | Run inside `npm run check` on a Postgres in Node (PGlite), and in GitHub Actions on a real Supabase |
| `backup/`              | Copy, restore, and the check that stops a migration without a recent copy                           |
| `config.toml`          | The local Supabase of the tests. **Never** `supabase config push`                                   |
| `.github/…/server.yml` | Tests on every pull request; on `main`, applies new migrations after the owner approves             |

## Set up the project (once)

The owner does this. No key goes through a chat, a file or a pull request.

1. **Project:** a Free organization, project `loop`, region East US (North Virginia), and a generated database password saved in the password manager. "Automatically expose new tables" off. The migrations close permissions either way.
2. **Database address:** in the project, **Connect → Session pooler**. Copy the address and replace `[YOUR-PASSWORD]` with the password. GitHub cannot reach the direct address, because it is IPv6 only.
3. **Secret in `loop`:** Settings → Environments → `supabase`. Check that it has **Required reviewers** with the owner and allows only the `main` branch; then Environment secrets → `SUPABASE_DB_URL`. Never as a repository secret: other jobs could read it without approval.
4. **Secret in `loop-data`:** Settings → Secrets and variables → Actions → `SUPABASE_DB_URL`, with the same address.
5. **Variable in `loop`:** Settings → Secrets and variables → Actions → Variables → `SUPABASE_PROJECT_ID`, the code in the dashboard's address. It is public; it switches on the migration job.
6. **Run it:** Actions → Server → Run workflow on `main`, and approve it.
7. **Sign-in settings**, once the tables exist: Authentication → Hooks → Before User Created → Postgres function `hook_before_user_created`; Sign In / Providers → Email off. Google is set up in part 3.

If the database password changes, both secrets change with it.

## Day to day

- **Invite someone:** Table Editor → `invites` → Insert row → their Google address. Removing the row does not close an account that already exists.
- **Change the database:** a new file in `migrations/`, with its tests, in a pull request. After merging, approve the job.
- **Backups:** every day, in the private repository `loop-data`, encrypted, for 30 days. A monthly job restores the latest one.
- **Restore into a new project:** apply the migrations, decrypt the copy and run `backup/restore.sh`. It refuses a database that already has accounts. People sign in again.

## What the app can rely on

The app calls eight functions with the person's session. Errors are short codes in `message`; the app translates them.

| Function            | Arguments                                                               | Answer                                          |
| ------------------- | ----------------------------------------------------------------------- | ----------------------------------------------- |
| `register_device`   | `p_device` (uuid), `p_label`                                            | Nothing. First call after signing in            |
| `remove_device`     | `p_device`                                                              | Nothing. Also closes the session of that device |
| `set_consent`       | `p_purpose` (`account` or `health`), `p_granted`, `p_policy_version`    | Both authorizations as they are now             |
| `sync_push`         | `p_device`, `p_batch` (uuid), `p_changes` (up to 500), `p_many_deletes` | `seq`, `now`, `issues`                          |
| `sync_pull`         | `p_device`, `p_after`, `p_limit` (up to 500)                            | `changes`, `next`, `more`, `consents`           |
| `sync_digest`       | None                                                                    | `counts` per kind, `bytes`, `maxBytes`, `seq`   |
| `export_my_data`    | None                                                                    | Everything stored about the person              |
| `delete_my_account` | None                                                                    | Nothing. There is no undo                       |

**A change** is `{kind, uid, op, at, set, unset, full}`. `kind` is the table on the device. `at` is when it was edited, in ms.

- An edit sends only the fields that changed (`set`) or were removed (`unset`).
- A new item, or one brought back after deleting it, sends every field with `full: true`.
- Send one batch at a time. If the answer does not arrive, send **the same batch with the same `p_batch`**.

**`issues`** lists only what was not applied as sent:

| Status          | Meaning                                              | What the app does                                   |
| --------------- | ---------------------------------------------------- | --------------------------------------------------- |
| `stale`         | Something newer is stored                            | Keeps `current`, except fields it still has to send |
| `need_full`     | The item is not on the server, or was deleted        | Sends it again whole, with `full: true`             |
| `no_consent`    | Health data without the health authorization         | Stops sending it; the data stays on the device      |
| `blocked_field` | A health field or a device setting in the wrong kind | A bug in the app: report it                         |
| `too_big`       | More than 2 MB                                       | Tells the person                                    |
| `invalid`       | Badly formed                                         | A bug in the app: report it                         |

**Health data travels apart.** The health fields of a row go in a second item with the same `uid` and the kind `X.health`. The server refuses them in the ordinary kind (the list is in `private.kinds`), so a mistake in the app cannot upload them without permission. What the server cannot check, and the app must handle:

- Text cannot contain the NUL character (`\u0000`): Postgres refuses the whole batch. The app must remove it.
- `e1rm` of a set that uses body weight reveals that weight: it goes in `sets.health`.
- Each drink is an item of kind `water`, not a list inside `dailyLogs`.

**After withdrawing the health authorization** the server erases that data without deletion marks, so devices keep theirs. If the person authorizes it again, the device uploads it again whole.
