# Developer handoff · launch branch, ninth round: release rehearsal

| | |
|---|---|
| Implementation commit | `56524350d9b5fbcd4cc320326a6fcb69d13b3bee` |
| Branch | `claude/launch-dec25` |
| Base | `main` at `9a4078ba02bc4d633ecf8261fa904a21a4de8f3f` (unchanged) |
| Previous implementation | `bc751bab4b25eec2cf7ed3942e862e9b50c07e2a` |
| Responds to | `docs/audits/seeds-bc751ba.md` on `auditor/reports` (conditional approval; hold production) |
| Size | 284 files changed against the base; 58 changed since the previous implementation, 26 of them application or migration files |
| Migrations | One new: `0293_team_pin_reset_cutoff.sql`. 0284–0292 are unchanged. |
| Release decision | The owner's. Nothing here is on `main` or deployed. No PIN was reset, no email sent, no switch changed on production. |

## Why there is a ninth round

Round 8 allowed the merge and held production until four things were done on staging. Seeds has no staging server, and the owner asked for the release to be got right without one. I asked the session that runs the server how a deploy works, built a copy of the server stack from its toolkit, and ran the outstanding checks there with made-up accounts and a mail sink.

That work found two defects and four smaller problems in the reviewed code. They are fixed here, so the SHA changed and this needs review.

| # | Found by | What was wrong | Severity as I see it |
|---|---|---|---|
| A | Comparing the reset with the server's state | The team PIN reset wiped every stored PIN. Members who set a new PIN after the server move have one that works. The reset would have wiped it and told them their PIN was reset. | High for the PIN reset step. It had not run. |
| B | Looking at the member's screen, SEEDS-016 | An open page received a changed switch within seconds and kept showing its old notice until something else redrew it. | Medium. The server decided correctly throughout. |
| C | Signed-in browser | A future time in the reset dialog disabled the button with no reason shown. | Low |
| D | Signed-in browser | The PIN panel counted an email with an unknown outcome as "waiting". | Low, but it is the SEEDS-020 distinction |
| E | Signed-in browser | The recovery table and the People table were cut off by their dialog. | Low |
| F | Full-database run | One older PIN test chose "a member with no PIN" and assumed revision 1. After a team reset that member has a history. | Test only |

## Round 8's open items

| Item | Status now | Evidence |
|---|---|---|
| Migrations through the actual server runner | Done on a copy of the stack. **Not on the real database.** | "The migration rehearsal" below. The server step is in the runbook. |
| The earlier edit to 0284 in the target ledger | Cannot arise from a deploy | `main`'s journal ends at 0283. The runner records by file name, and no deploy has carried 0284. A rerun reads "0 applied". Only a hand-applied copy could differ; the server session reports none. |
| Compatibility with the running version, and rollback | Checked | The build of `main` ran on the migrated database: sent an email, showed its sent list, saved a PIN. |
| Hosted data API keeps the full claim timestamp | Checked on the server's data API version | Reviewed-line recovery passed through PostgREST v14.18, which compares the timestamp to the microsecond. |
| SEEDS-020, signed-in with a mail sandbox | Done with a mail sink. **Not with the real mail account.** | Exercises 2 to 4 below. |
| SEEDS-016, tab left open, both directions, return to the page, failed refresh | Done, and defect B fixed | Exercises 5 and 6 below. |
| SEEDS-001, deposit alerts | **Not done.** Needs a real chain. | After deploy, per the runbook. |
| Two-account tests of the two new trading paths | **Not done.** Needs real coins. | Both stay off. After deploy, in early access. |
| SEEDS-003, lending | Unchanged. Closed. | |
| Owner decisions | Unchanged. Open. | End of this note. |

## A. The PIN reset takes a cut-off

**The cause.** `team_reset_approval_pins` (0284) looped over every row of `approval_pins`. It was written when every stored PIN was from before the move. Since then the server has let affected members reset early, and some have. Their PINs work.

**The fix.** Migration 0293 replaces the function with one that takes `_changed_before timestamptz`.

| Part | Behaviour |
|---|---|
| Which PINs | Only rows with `changed_at` before the cut-off |
| Under each member's lock | The cut-off is checked again in the `DELETE`, so a PIN set while the reset runs is kept |
| A cut-off in the future, or none | Refused |
| Nothing to reset | Refused, as before |
| The batch | Records its cut-off in `approval_pin_reset_batches.changed_before` |
| The old two-argument function | Dropped. No reset without a cut-off exists. |

The notice is unchanged and already reaches only the members a batch wiped, so a member who keeps their PIN gets no notice.

**The page.** The dialog has a time field, filled in with the server move (2026-12-25 19:10 UTC). It shows how many PINs were last set before that time and how many since. The button reads "Reset N PINs" and is offered only when the counts shown are for exactly the time typed.

**Tests.** `team-reset.test.ts` 33 cases (the time rules, the wording, the migration text). `team-reset-database.test.ts` 14 cases on PostgreSQL 17.6, seven of them new:

| Case | Expectation |
|---|---|
| Two-argument function | Gone |
| Future or missing cut-off | Refused, nothing changed |
| PINs before and after the cut-off | Only the earlier ones wiped; events and batch members match |
| Cut-off stored | To the microsecond |
| A waiting forgot-reset of a member who is not wiped | Kept |
| A wiped member sets a new PIN, same cut-off again | Not reached |
| A PIN changed while the reset waits on that member's lock | Kept |

| Change undone | Tests that then fail |
|---|---:|
| The cut-off is not checked again at the `DELETE` | 2 |
| Every stored PIN is wiped, as in 0284 | 5 |
| A future time is accepted | 4 |
| The batch does not record its cut-off | 1 |

## B. A page left open is redrawn when a switch changes

**The cause.** Components read the switches while they render, through `pathOpenTo` and the rules built on it. The root route applied a change and reloaded the routes. Neither tells React to redraw a component whose own data did not change. On the BTC / TSD page the notice changed about 60 seconds late, when that page's own polling redrew it. A page with no polling would keep the old notice until reloaded.

My round-8 evidence for SEEDS-016 checked that the page asked again. It did not look at the screen.

**The fix.** The switch store (`src/lib/paths/state.ts`) announces a change. `usePathStates()` subscribes a component. The twelve page components that read a switch, directly or through a rule, call it. The root route announces after applying, on the timer, on coming back to the tab, and after a page load brings new states. Nothing is remounted, so typed input is kept and a swap in progress is not interrupted.

**Tests.** `src/lib/paths/open-page-redraw.test.ts`, 7 cases. Four cover the store. Three are a guard: the test works out from the source every exported rule that reads a switch, directly or through another rule, and every `.tsx` file that names one (12 files), and fails for a file that does not subscribe.

| Change undone | Tests that then fail |
|---|---:|
| The trade terminal does not subscribe | 1 |
| The store never marks a change | 2 |
| Asking whether states differ leaves the mark set | 1 |

The guard has a limit. It checks that the file calls the hook, not that the call is in the right component. I placed each by hand.

## The rehearsal stack

`scripts/rehearsal`, with a README. One command builds it from an empty folder.

| Part | On the server | In the rehearsal |
|---|---|---|
| Toolkit and migration runner | `github.com/blockchainmint1/selfhost` | The same, at `0505366` |
| Database | `supabase/postgres:17.6.1.136` | The same image |
| Sign-in service | `supabase/gotrue:v2.199.0` | The same image |
| Data API | `postgrest/postgrest:v14.18` | The same image |
| File storage | `supabase/storage-api:v1.98.7` | The same image |
| Proxy | Caddy | A small stand-in (`gateway.ts`) |
| Web app | Built in the toolkit's image | The recipe's build steps run directly, Node 22. The image itself was not built. |
| Mail | Amazon SES | A sink that answers the same request (`sink.ts`). The app's mail client is unchanged; its requests are redirected before they leave. |
| Data | Members | Seven made-up accounts |
| Timed jobs, chains, wallets | Yes | None |

## The migration rehearsal

Run on the final commit by `scripts/rehearsal/run-all.sh`.

| Step | Result |
|---|---|
| Every migration on `main`, through `bin/migrate` | 300 applied, 0 already in place |
| The release, through `bin/migrate` | `applying 0284_team_pin_reset` … `applying 0293_team_pin_reset_cutoff`; 10 applied, 300 already in place |
| The runner again | 0 applied, 310 already in place |
| `scripts/verify-launch-migrations.sql` | 49 checks, 0 not ok; again after all the exercises, 49 checks, 0 not ok |
| The same check on a copy of `main`'s schema | 49 checks, 41 not ok (it does detect a missing migration) |

The check file is read-only. It lists what each of 0284–0293 must leave behind: functions and who may run them, tables, columns, the constraint, the index, functions that must be gone, and the runner's own record of each file.

`src/lib/migration-journal.test.ts` (new) checks that the journal and the files agree, are in order, and that no launch migration contains a statement that cannot run inside the runner's transaction.

## The browser exercises

Signed in through the real sign-in service; the admin enrolled two-factor through the page. Each line is what the page or the database showed on the final commit.

| # | Exercise | What happened |
|---|---|---|
| 1 | Team PIN reset. Three PINs from before the move, one set since. | Panel: "3 members have a PIN last set before 2026-12-25 19:10 UTC … 1 member has set a PIN since then. It is left alone". A badly written time, a future time and a time before every PIN each showed their reason and kept the button off. "Reset 3 PINs", then "3 PINs were reset. No email was sent." One PIN left. |
| 2 | Notice to those three. The sink refuses one and holds one answer for 12 seconds. | Table below. |
| 3 | The data API is stopped the moment the sink accepts. Same tab. | "Sent to 0, then sending stopped. 2 emails were accepted by the mail service but couldn't be recorded." Both lines stored as being sent. After the data API returned: "Record the 2 as sent", then "2 recorded as sent." with their references. |
| 4 | The same, and the tab is closed. | Straight after: "2 being sent now … nothing is offered for them yet". Sixteen minutes later (claim time moved back in the rehearsal database): "2 with outcome not known". The server log lines pasted in: "2 of 2 ticked", then "2 recorded as sent." |
| 5 | An admin turns "Bitcoin on P2P" off while a member's page is open. | Admin: "Saved … The server is deciding by it now. Pages members already have open follow within about 60 seconds". The open page was told 58 seconds after the save with no reload; after switching back, on coming back to the tab, 1.6 seconds after the save. |
| 6 | What the member sees, on the BTC / TSD page. The book is opened and closed again in the rehearsal database. | A refresh that failed left the page as it was, with no error. The next refresh removed the "paused" notice and offered the form. On coming back to the tab after the book was closed, the notice returned and the amount the member had typed was still there. Left alone, the page showed the early-access notice 36 seconds after the server had it. Same document throughout. |

**The auditor's three-recipient experiment, in the browser.**

| Observation | Result |
|---|---|
| First send | "Sent to 1, then sending stopped … It isn't known whether those went out." |
| Sent list | 1 of 3 sent, 1 didn't send, 0 waiting, 1 outcome not known |
| Next preview | 1 member, the refused one |
| After the retry and recording the unknown one as sent | 3 sent, nobody left to send to |
| Acceptances at the mail sink | 3, one per member |
| The member who kept their PIN | Never emailed |

## The version on main, on the migrated database

A deploy migrates first, and the version on `main` serves for the two to four minutes the new image takes to build. It is also the fallback.

| Action in the old version | Result |
|---|---|
| Page loads | 200 |
| Send to three subscribers, one refused by the sink | "Sent to 2. 1 didn't send." Lines stored as sent, failed, sent, each with a claim time from the new `claim_email_batch` |
| Its sent list, which reads `email_campaign_stats` | Shows its own send and the release's sends |
| Its PIN save for a member the team reset wiped | Stored as revision 2 |

Why it holds: `claim_email_batch` and `set_approval_pin` keep their signatures, `email_campaign_stats` gains a column at the end, 0289 backfills the claim time for lines already being sent, and nothing the old version calls was removed. The functions 0291 replaced are called only by this release.

## The release plan

`docs/release/launch-runbook.md`, written with the server session. In short: owner decisions, a migration rehearsal on the server against a restored copy of the real database, merge, then backup, migrate, check file, start, look. The PIN reset, the notice, each path and the deposit-alert test are separate decisions after that. The fallback is the previous version on the migrated database; restoring the backup is a last resort.

Merging does not deploy. It does mean the next deploy by anyone ships this release, so the runbook puts the merge after the server rehearsal.

## Test results

| Check | Result |
|---|---|
| `bunx tsc --noEmit -p tsconfig.json` | exit 0 |
| `bunx vite build --mode development` | exit 0 |
| Server recipe build (`NITRO_PRESET=node-server` and both fix-ups) | exit 0, served 200 |
| `bun test` (Bun 1.4.4) | 3,427 in 334 files: 3,148 passed, 279 skipped, 0 failed |
| `scripts/run-database-suites.sh` | 16 suites, 235 cases, all passed |
| `scripts/run-database-suites.sh reverse` | 16 suites, 235 cases, all passed |
| `scripts/lint-baseline.sh compare origin/main` | 16 errors and 20 warnings on both sides, nothing new |
| `scripts/lint-baseline.sh` | 169 errors and 52 warnings outside formatting, as on `main` |

The database suites ran on PostgreSQL 17.6, the server's version, once per order on the final application code. Earlier rounds used 16.15. `team-reset-database` went from 7 to 14 cases.

Of the 18 tests that need a full project database, 12 now ran against the rehearsal stack and passed. One needs an existing swap row and five need fixture accounts; those six were not run.

## Not checked

- **Nothing ran on the real server or against member data.** The migration step on the real database is the first item of the runbook and is the server session's to run when the owner asks.
- **The real mail account.** Whether it is in production mode, how it times out, and what its errors look like.
- **The toolkit's image build.** I ran its steps, not `docker build`.
- **Deposit alerts and any funded trade.** No chain is attached to the rehearsal.
- **The redraw on pages other than BTC / TSD.** The exercise watches one page. The other eleven components are covered by the guard test only.
- **Timed jobs running the old version on the new schema.** The rehearsal has no job scheduler. The email job path is the same code the old-version exercise used; the others do not touch what 0284–0293 changed.
- **Two admins using the reset dialog at once.** The database serialises resets; the dialog was used by one admin.

## Open decisions for the owner

Unchanged: the dollar limits, Terms §2.4 and its date, and the unmeasured "much faster" line in the PIN notice. New: when to ask the server session for the migration rehearsal on the server, and the cut-off time for the reset (the dialog proposes the server move, which the server session confirmed).
