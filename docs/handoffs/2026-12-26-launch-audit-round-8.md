# Developer handoff · launch branch, eighth audit round

| | |
|---|---|
| Implementation commit | `bc751bab4b25eec2cf7ed3942e862e9b50c07e2a` |
| Branch | `claude/launch-dec25` |
| Base | `main` at `9a4078ba02bc4d633ecf8261fa904a21a4de8f3f` (unchanged) |
| Previous implementation | `f38a83ce0076be328783e8c42db3c704bb6df84a` |
| Responds to | `docs/audits/seeds-f38a83c.md` on `auditor/reports` |
| Size | 254 files changed against the base; 23 implementation files changed since the previous implementation |
| Migrations | One new: `0292_email_outcome_unknown.sql`. 0284–0291 are unchanged. |
| Release decision | The owner's. Nothing here is on `main` or deployed. No PIN was reset, no email sent, no switch changed. |

## Responses by criterion (SEEDS-020, remaining case)

| # | Criterion | Status | Evidence |
|---|---|---|---|
| 1 | Keep an uncertain provider outcome apart from a refusal, visible, and out of ordinary retry | Fixed in code | `email-outcome-unknown.test.ts` (new, 12 tests), 4 new PostgreSQL cases |
| 2 | Repeat the three-member experiment | Done on the real mail client against a local sink | First test in that file. Table below. |
| 3 | Interruption before acceptance, lost response after acceptance, operator can settle either way | Done locally. **Signed-in staging with a mail sandbox is not done.** | Second test in that file |

The finding was correct. The behaviour predates round 7, as the report says; I had not examined it.

## The cause

The mail client stops waiting after 10 seconds. The sender had one `catch` around preparing and handing over the email, and stored every error as `failed`. A failed line makes its member eligible for a new send.

## The fix

**Three answers instead of two.** New file `src/lib/email/mail-outcome.ts`. The client (`ses.server.ts`) now throws a `MailError` that says which kind of failure it saw:

| What the client saw | Outcome |
|---|---|
| A 2xx answer with a message id | Accepted |
| A 4xx answer | Refused |
| Not configured, or an error before the request left | Refused |
| No answer in 10 seconds | Unknown |
| The connection failed, at any point | Unknown |
| A 5xx answer, or any other status | Unknown |
| A 2xx answer that can't be read, or has no message id | Unknown |
| Any error nobody classified | Unknown |

The 10-second limit is unchanged.

**The sender.** Preparing the email and handing it over are now separate steps.

| Step fails | Stored as |
|---|---|
| Preparing (nothing was sent) | `failed` |
| Hand-over, refused | `failed`, note "The mail service refused it." |
| Hand-over, unknown | stays `sending`, marked, with a note saying what was seen |

An unknown outcome also stops the step before the next group of eight. Lines not yet tried go back to waiting. The step returns `unanswered` and a warning.

**The database.** Migration 0292:

| Part | Change |
|---|---|
| `email_messages.outcome_unknown_at` | When the sender got no clear answer. It counts only for the current pick-up. |
| `mark_email_outcome_unknown` | Sets it on a line being sent, by the database clock. |
| `resolve_reviewed_email_sends` | A marked line can be settled at once. Otherwise as in 0291. |
| `email_campaign_stats` | A marked line counts under `interrupted` at once, never under `failed` or `in_progress`. Same columns. |

Because the line stays `sending`, it keeps its member under the 0290 index and the PIN planner leaves that member out.

**The page.** A marked line reads "No clear answer: outcome not known". It appears in the recovery list immediately, with a "What happened" column, and the admin can record it as sent or mark it as not sent. Both keep their confirmation.

## The auditor's experiment on the new code

Real campaign sender, real `ses.server.ts` (request builder, signing and its own time limit), a mail sink on 127.0.0.1, three synthetic members in one send. Only the transport is redirected.

| Provider behaviour | Sink acceptances | Seeds status, round 7 | Seeds status, now | Offered again, now |
|---|---:|---|---|---|
| Accepted, answer held 12 seconds | 1 | Failed | Outcome not known | No |
| Refused | 0 | Failed | Failed | Yes |
| Accepted, answered at once | 1 | Sent | Sent | No |

| Observation | Round 7 | Now |
|---|---:|---:|
| Step result: sent / failed / unanswered | 1 / 2 / — | 1 / 1 / 1 |
| Stop warning | none | yes |
| Members in the next preview | 2 | 1 (the refused one) |
| Acceptances after the ordinary retry | 4 | 3 |
| After recording the delayed one as sent: recorded successes | — | 3 |
| Members still eligible | — | 0 |

The step returned after about 10 seconds, as in the report.

## Other cases tested

- **Before acceptance and after it** (real client, two members): the sink never takes one email; it takes the other and the answer is lost on the way back. Both are unresolved, with different notes. Nobody is offered again. The admin records one as sent and marks the other as not sent; the next send reaches that one member. Two members, two acceptances.
- **503, an unreadable 200, a 200 with no id** (real client): all unresolved. A 400 beside them is a failure.
- **The client alone**, 20 stubbed answers: each status and error maps as in the table above. With no region set, no request is made.
- **Twenty members, one unclear answer in the first group**: 7 sent, 1 unresolved, 12 back to waiting, 8 acceptances. Carrying on reaches the 12 once each. Twenty members, twenty acceptances.
- **The mark can't be saved**: the line is still not a failure. It shows as cut off after 15 minutes, as before.
- **PostgreSQL**: the mark and its clock; settling a marked line at once, each way; a line with no mark still refused before 15 minutes; a line picked up again after an old mark; summary counts.

The PostgreSQL cases caught an error in my first version of the summary query: a line with no mark fell out of the in-progress count, because a comparison with an empty value is neither true nor false. It is fixed, and the comparison is now written so that it cannot be empty.

## Limits that remain

- **Seeds cannot ask the mail service whether an email went out.** The admin checks the mail service's own record and then decides. Marking as not sent without checking accepts the risk of a second copy; the confirmation says so.
- **A 5xx counts as unknown.** If the mail service is down and answers 503 to everything, the first group of up to eight becomes unresolved and the step stops. An admin then has to mark them. I chose this over guessing.
- **Every failed connection counts as unknown**, including one that never reached the mail service.
- **One-off emails** (`deliver`, used for single emails to one member) still store a failure on a timeout, now with an accurate note. Nothing offers those again from that history, and `emailUser` sends at most once per key. I did not change that flow.
- The limits in the earlier handoffs still apply.

## Test results

| Check | Result |
|---|---|
| `bunx tsc --noEmit -p tsconfig.json` | exit 0 |
| `bunx vite build --mode development` | exit 0 |
| `bun test` (Bun 1.4.4) | 3,403 in 332 files: 3,131 passed, 272 skipped, 0 failed |
| `scripts/run-database-suites.sh`, twice | 16 suites, 228 cases, all passed both times |
| `scripts/run-database-suites.sh reverse`, twice | 16 suites, 228 cases, all passed both times |
| `scripts/lint-baseline.sh compare origin/main` | 16 errors and 20 warnings on both sides, nothing new |
| `scripts/lint-baseline.sh` | 169 errors and 52 warnings outside formatting, as on `main` |

PostgreSQL 16.15, each suite on a database created for that run. `email-campaign-database` went from 41 to 45 cases. The skips are the 16 database suites and 12 tests in four files that need a full project database; those 12 were not run.

**Each part of the fix removed in turn:**

| Change undone | Tests that then fail |
|---|---:|
| An unknown outcome is stored as failed (round 7 behaviour) | 7 of 12 |
| The client calls a timeout a refusal | 7 of 12 |
| The step carries on after an unclear answer | 2 of 12 |
| The database ignores the mark | 2 of 45 |

## Not checked

- **No signed-in staging session and no hosted mail sandbox.** The experiment ran against a sink on this machine and the in-memory data API. Criterion 3's last sentence is outstanding.
- The "No clear answer" row and the new column were rendered to static HTML in a test. They were not operated in a browser.
- Real mail-service behaviour: how often it times out, and what its errors look like in practice.
- Migrations 0288–0292 ran only on scratch databases. All five must be applied before this version starts. 0292 adds one column and one function and replaces two functions from 0291 without changing their signatures.
- The earlier open items: data-API timestamp precision, the migration runner, and the version running now against 0291.

## Open decisions for the owner

Unchanged: the dollar limits, Terms §2.4 and its date, and the unmeasured "much faster" line in the PIN notice.
