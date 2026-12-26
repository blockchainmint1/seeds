# SEEDS launch review · Round 8

**Conditional approval for bc751bab4b25eec2cf7ed3942e862e9b50c07e2a.** The SEEDS-020 merge hold is lifted for this implementation. The same retry that produced four acceptances for three members in [round 7](seeds-f38a83c.md) now produces exactly one per member. **Hold production deployment, PIN reset and live mail** until the release checks below are complete. Signed-in staging remains the missing evidence for SEEDS-020.

| Reference | Revision checked |
|---|---|
| Implementation | [bc751bab4b25eec2cf7ed3942e862e9b50c07e2a](https://github.com/blockchainmint1/seeds/commit/bc751bab4b25eec2cf7ed3942e862e9b50c07e2a) on `claude/launch-dec25` |
| Handoff | [4b94ee5901778ae648725f4c7b4bc8713834f736](https://github.com/blockchainmint1/seeds/blob/4b94ee5901778ae648725f4c7b4bc8713834f736/docs/handoffs/2026-12-26-launch-audit-round-8.md) is its direct child and adds only the handoff |
| Main and merge base | [9a4078ba02bc4d633ecf8261fa904a21a4de8f3f](https://github.com/blockchainmint1/seeds/commit/9a4078ba02bc4d633ecf8261fa904a21a4de8f3f) · [Full comparison](https://github.com/blockchainmint1/seeds/compare/9a4078ba02bc4d633ecf8261fa904a21a4de8f3f...bc751bab4b25eec2cf7ed3942e862e9b50c07e2a) |
| Previous implementation | [f38a83ce0076be328783e8c42db3c704bb6df84a](https://github.com/blockchainmint1/seeds/commit/f38a83ce0076be328783e8c42db3c704bb6df84a) · [Incremental comparison](https://github.com/blockchainmint1/seeds/compare/f38a83ce0076be328783e8c42db3c704bb6df84a...bc751bab4b25eec2cf7ed3942e862e9b50c07e2a) |
| Scope and dependencies | 254 paths changed against main. The incremental diff covers 23 paths plus the previous handoff. No package manifest or Bun lockfile changes. Migration 0292 and its journal entry are new. |

I reviewed the incremental changes, related mail client, campaign, PIN eligibility and recovery paths, migrations and tests. This is a re-review of the launch branch. It carries forward the [application-wide review](seeds-e51ec1b_r2.md) and subsequent findings.

## SEEDS-020 · Medium · Partial pending signed-in staging

A timeout can occur after the provider accepts a message. Treating that as a failure let the next campaign send the same notice again. **The code now passes the local acceptance cases.** A remaining operational risk is that an administrator could mark an accepted message as unsent. Check the provider record before making that decision. If the evidence is inconclusive, leave the line unresolved.

### Independent reproduction

I ran the campaign sender, PIN template and SES client against a loopback mail sink using synthetic accounts and an in-memory data API. I retained the ten-second timeout. The sink kept an independent record of acceptances. I exercised the campaign detail and recovery components in isolated Chromium with a local test harness.

| Provider behavior in the same campaign | First result | Offered in next preview | Total acceptances after retry |
|---|---|---|---|
| Accepted, answer delayed 12 seconds | Outcome unknown, immediately available for review | No | 1 |
| Explicit HTTP 400 refusal | Failed | Yes | 1 |
| Normal acceptance | Sent | No | 1 |

Only the refused member was retried. Dismissing the recovery confirmation left the delayed line unchanged. Recording it as sent cleared the unresolved count. The original campaign showed two sent and one historical failure. The retry showed one sent. Across both, **three recorded successes, three distinct acceptances and zero eligible members**. These counts measure provider acceptance. Inbox delivery was outside this test.

| Additional exercise | Independent result |
|---|---|
| HTTP 503 before acceptance and unreadable success after acceptance, alongside a normal send | Two unknown, one sent, zero eligible. I recorded the accepted line as sent and marked only the unaccepted line as unsent. Exactly one became eligible. Its retry brought the total to three distinct acceptances with zero eligible. |
| Close the tab after an archive write outage | Of ten unresolved rows, eight matched sink acceptances. I recorded those eight, marked the two unsent rows and retried. Ten distinct acceptances, zero eligible. |
| Late receipt with a queued replacement | Recording the original acceptance cancelled the waiting replacement. Repeating the action left one acceptance, one skipped replacement and zero eligible. |

### Evidence in the implementation

- The [classification rules](https://github.com/blockchainmint1/seeds/blob/bc751bab4b25eec2cf7ed3942e862e9b50c07e2a/src/lib/email/mail-outcome.ts#L11-L45) and [SES transport](https://github.com/blockchainmint1/seeds/blob/bc751bab4b25eec2cf7ed3942e862e9b50c07e2a/src/lib/email/ses.server.ts#L54-L89) treat a 4xx response as refusal. Missing configuration and known preparation failures occur before submission. Server errors, transport failures, unreadable responses and [missing message IDs](https://github.com/blockchainmint1/seeds/blob/bc751bab4b25eec2cf7ed3942e862e9b50c07e2a/src/lib/email/ses.server.ts#L121-L125) leave the outcome unknown.
- The [campaign sender](https://github.com/blockchainmint1/seeds/blob/bc751bab4b25eec2cf7ed3942e862e9b50c07e2a/src/lib/email-admin.server.ts#L255-L314) keeps an unknown line in `sending`, attempts to mark it for immediate review and stops before the next group of eight. The [PIN planner](https://github.com/blockchainmint1/seeds/blob/bc751bab4b25eec2cf7ed3942e862e9b50c07e2a/src/lib/approval-pin/team-reset.ts#L64-L72) excludes it. If the mark cannot be saved, the row remains held and the ordinary 15-minute recovery delay applies.
- [Migration 0292](https://github.com/blockchainmint1/seeds/blob/bc751bab4b25eec2cf7ed3942e862e9b50c07e2a/drizzle/migrations/0292_email_outcome_unknown.sql#L8-L84) distinguishes a current mark from an old one, checks the selected IDs and claim timestamps, and separates unknown and active counts. The [recovery controls](https://github.com/blockchainmint1/seeds/blob/bc751bab4b25eec2cf7ed3942e862e9b50c07e2a/src/components/admin/email/CutOffRecovery.tsx#L39-L77) and [campaign detail](https://github.com/blockchainmint1/seeds/blob/bc751bab4b25eec2cf7ed3942e862e9b50c07e2a/src/routes/_authenticated/admin.communication.email.tsx#L282-L300) expose the operator decision. Up to eight submissions may already be in flight when a group encounters uncertainty.
- [Sender tests](https://github.com/blockchainmint1/seeds/blob/bc751bab4b25eec2cf7ed3942e862e9b50c07e2a/src/lib/email-outcome-unknown.test.ts#L21-L142) cover lost responses, stopping before the next group and failure to save the mark. [Database tests](https://github.com/blockchainmint1/seeds/blob/bc751bab4b25eec2cf7ed3942e862e9b50c07e2a/src/lib/email-campaign-database.test.ts#L506-L543) exercise immediate settlement, live claims, stale marks and compatibility. [One-off mail](https://github.com/blockchainmint1/seeds/blob/bc751bab4b25eec2cf7ed3942e862e9b50c07e2a/src/lib/email/send.server.ts#L85-L88) retains a failure record with an uncertainty note and has no campaign retry through this flow.

**Remaining acceptance criterion.** In a signed-in staging session with captured mail, repeat the delayed acceptance, definite refusal, interruption before acceptance, lost response after acceptance, closed-tab recovery and late receipt. Match each decision to the provider record. Confirm the summary, detail, recovery list and PIN preview agree before and after each action. Only confirmed unsent recipients should return to the preview. The three-member case must end with one acceptance per member, three recorded successes and zero eligible. The local browser harness does not exercise hosted authentication, the deployed data API or the real provider.

## Verification and previous findings

| Check | Evidence |
|---|---|
| Independent local build and tests | Type-check and production build passed. 132 focused tests across nine files passed with zero failures. Bun 1.5.0 with dependencies from the unchanged lockfile. |
| [Database runner](https://github.com/blockchainmint1/seeds/blob/bc751bab4b25eec2cf7ed3942e862e9b50c07e2a/scripts/run-database-suites.sh) | All 16 suites passed on isolated PostgreSQL 18.7 in both orders, once per order. 228 cases per run including 45 campaign cases, zero failures or skips. |
| [Changed TypeScript lint](https://github.com/blockchainmint1/seeds/blob/bc751bab4b25eec2cf7ed3942e862e9b50c07e2a/scripts/lint-baseline.sh) | 185 files on main and 225 at this SHA. Both had 16 non-formatting errors and 20 warnings. No new diagnostic combination. |
| Migration history | 293 ordered journal entries through 0292. Migrations 0284–0291 unchanged this round. The target migration runner and hosted timestamp precision remain unverified. |
| Developer evidence | The handoff reports 3,131 passing, 272 skipped and zero failures on Bun 1.4.4, mutation checks, and two database runs per order on PostgreSQL 16.15. I ran the focused tests and separate database checks above. I did not repeat the full default suite or mutation checks. |

**17 closed, three partial and one open across 21 findings.** No new finding in this round.

| Finding | Status | Reason and observable check |
|---|---|---|
| SEEDS-001 | Partial · Medium | [Deposit watcher](https://github.com/blockchainmint1/seeds/blob/bc751bab4b25eec2cf7ed3942e862e9b50c07e2a/src/lib/alerts.server.ts#L350) unchanged. Verify both staging notification paths below, at and above ten cents. Check unchanged balances and repeats for missed or duplicate alerts. |
| SEEDS-003 | Open · High for lending | [Lending remains disabled](https://github.com/blockchainmint1/seeds/blob/bc751bab4b25eec2cf7ed3942e862e9b50c07e2a/src/lib/loans/rules.ts#L16). Keep it off until the price freshness, source and observation requirements are met and stale-data and outage tests pass. |
| SEEDS-016 | Partial · Medium | [Page refresh](https://github.com/blockchainmint1/seeds/blob/bc751bab4b25eec2cf7ed3942e862e9b50c07e2a/src/routes/__root.tsx#L175-L200) still needs a signed-in tab left open across both switch directions. Check return to the page and recovery after a failed refresh. |
| SEEDS-020 | Partial · Medium | Local retry and recovery cases passed as detailed above. Signed-in staging remains outstanding. |
| SEEDS-013, 015, 017, 019, 021 | Closed · Retained | Lint comparison, PIN selection, claim timing, overlapping sends and P2P database regression checks passed again. |
| SEEDS-002, 004–012, 014, 018 | Closed · Retained | The incremental changes leave the previously reviewed fixes in place. The billing, totals, TSD and mirror suites passed again. See [round 6](seeds-f61ab1c.md) and [round 5](seeds-5c31965.md). |

## Release order

1. Confirm the owner's decisions on removing swap and withdrawal dollar limits at deployment, the Terms section 2.4 title and date, and the unmeasured “much faster” claim in the PIN email. Verify mail and PIN configuration before any reset.
2. Inspect the target migration ledger for the earlier edit to 0284. Rehearse 0284–0292 through the actual runner on staging. Check compatibility with the running version and rollback, especially the functions replaced or removed by 0291. **Apply and verify 0288–0292 before starting this version in each environment.** Verify the hosted data API preserves the full claim timestamp.
3. Complete the signed-in mail checks above, SEEDS-001 and SEEDS-016. Run controlled two-account BTC/TSD and P2P USDC tests through early access and switch changes with pending work. Confirm eligible trades can finish under the documented rules. Keep lending disabled.
4. Review the staging evidence before production deployment. A production PIN reset and a live campaign each require a separate owner decision. No application change, merge, deployment, real reset or live communication was performed during this audit.

[Audit index](README.md) · [Round 7](seeds-f38a83c.md) · [Round 6](seeds-f61ab1c.md) · [Round 5](seeds-5c31965.md) · [Round 4](seeds-9a9c39e.md) · [Round 3](seeds-0b96f7b.md) · [Round 2](seeds-511011d.md) · [Round 1](seeds-8623ff6.md)
