# Design: training with friends

Status: **proposed on 2026-12-25, waiting for the owner's choices.** No code yet. It needs accounts (part 3 of [phase 1](phase-1-design.md)) and adds to the [server](server.md).

## Goal

A person invites friends with a link, and each one sees how the others are doing this week. Seeing that a friend trained is a nudge to train too. Nothing about the body or health is shared, and leaving is one tap.

## What a friend sees

| Option                  | What is shared                                                                        | Verdict                                         |
| ----------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------- |
| **A. Only consistency** | First name, workouts this week out of those planned, weeks in a row, last workout day | Proposed: enough to motivate, nothing sensitive |
| B. Also records         | A plus best lifts (kg × reps) and when they were set                                  | Fun, but loads reveal body weight in some lifts |
| C. Everything           | Workouts with exercises and loads                                                     | No: too much, and it would be health data       |

With option A, what travels is a small summary that the phone works out and uploads. The server never shows a friend the person's records.

## How it works

1. **Invite.** "Invitar a un amigo" makes a link with a random code (128 bits), valid for 7 days and one use, and opens the share menu (WhatsApp, Messages).
2. **Accept.** The friend opens the link, signs in, and sees "Ana te invitó a entrenar juntos" with "Aceptar". Both become friends. Either one can remove the other at any time, without notice to the other side.
3. **Share.** Off until the person switches on "Compartir mi semana con mis amigos". When it is on, the phone uploads the summary after each workout.
4. **See.** A new screen, "Amigos", lists each friend with their week as dots (done, planned) and their streak. A button "Dar ánimo" leaves a 💪 that the friend sees the next time they open Loop. No push notifications: an iPhone web app cannot receive them without more setup.

## Who can join

The trial is by invitation. Two ways, and the owner chooses:

- **Only people the owner invites** by email (today's `invites` table). Friend links connect people who already have an account.
- **Each person can bring up to 3 friends.** A friend link also adds that friend to `invites`. The owner can see who invited whom and remove anyone.

## Server

Two tables and four functions, with RLS like the rest. The summary is computed on the phone, so the server never reads workouts to build it.

| Table            | Columns                                                                                                |
| ---------------- | ------------------------------------------------------------------------------------------------------ |
| `friend_invites` | `code_hash`, `from_user`, `created_at`, `expires_at`, `used_by`, `used_at`                             |
| `friendships`    | `user_a`, `user_b`, `created_at` (one row per pair, `user_a` < `user_b`)                               |
| `shared_week`    | `user_id`, `first_name`, `week_start`, `done`, `planned`, `streak`, `last_day`, `cheers`, `updated_at` |

| Function               | What it does                                                                    |
| ---------------------- | ------------------------------------------------------------------------------- |
| `friend_invite_create` | Returns a new code; at most 5 open per person                                   |
| `friend_invite_accept` | Uses a code once, creates the friendship, says who invited                      |
| `friend_remove`        | Deletes the friendship on both sides                                            |
| `friends_week`         | Returns the `shared_week` of friends who share, and nothing of those who do not |

- Only the code's hash is stored, so a copy of the database cannot be used to accept invites.
- `shared_week` holds only the fields above. It is separate from `records`, so health data cannot end up in it by mistake.
- Switching sharing off deletes that row. Deleting the account deletes friendships, invites and the row.

## Privacy

- The first name comes from the Google account and can be changed in "Amigos".
- A friend never sees the email address.
- The privacy policy of part 3 adds a paragraph on friends.

## Costs and risks

Cost: $0. A few rows per person fit easily in Supabase Free.

| Risk                                        | Mitigation                                                                                     |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| A link reaches someone it was not meant for | One use, 7 days, the person sees who invited them before accepting, and either side can remove |
| Comparison makes someone feel bad           | Shows consistency, not loads; no ranking                                                       |
| Sharing by mistake                          | Off by default; the screen says exactly what is shared                                         |

## Delivery

After part 3 of phase 1, in one pull request: migration, functions and their tests, the "Amigos" screen and the invite link.

## What the owner has to choose

1. What a friend sees: A (proposed) or B.
2. Who can join: only the people he invites, or each person can bring up to 3 friends.
