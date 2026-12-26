# SEEDS launch review · Round 7

**Changes requested. Hold the merge and live PIN notice for SEEDS-020, criterion 4.** All three round 6 reproductions now pass. A separate test of the uncertain-delivery requirement still produced a duplicate. When the mail service accepted a message but its response arrived too late, Seeds called it a failure and offered the recipient again. An explicit retry produced four acceptances for three people.

| Reference | Verified revision |
|---|---|
| Reviewed implementation | [f38a83ce0076be328783e8c42db3c704bb6df84a](https://github.com/blockchainmint1/seeds/commit/f38a83ce0076be328783e8c42db3c704bb6df84a) on `claude/launch-dec25` |
| Handoff | [73cf62f1e5cdc6778cb7838102ed9b90ce688639](https://github.com/blockchainmint1/seeds/blob/73cf62f1e5cdc6778cb7838102ed9b90ce688639/docs/handoffs/2026-12-26-launch-audit-round-7.md) is the direct child and adds only the handoff |
| Main and merge base | [9a4078ba02bc4d633ecf8261fa904a21a4de8f3f](https://github.com/blockchainmint1/seeds/commit/9a4078ba02bc4d633ecf8261fa904a21a4de8f3f) · [Full comparison](https://github.com/blockchainmint1/seeds/compare/9a4078ba02bc4d633ecf8261fa904a21a4de8f3f...f38a83ce0076be328783e8c42db3c704bb6df84a) |
| Previous implementation | [f61ab1c414893570dce2209f72dd60923a40a75d](https://github.com/blockchainmint1/seeds/commit/f61ab1c414893570dce2209f72dd60923a40a75d) · [Incremental comparison](https://github.com/blockchainmint1/seeds/compare/f61ab1c414893570dce2209f72dd60923a40a75d...f38a83ce0076be328783e8c42db3c704bb6df84a) · [Round 6](seeds-f61ab1c.md) |
| Scope | 249 changed paths against main. The incremental diff contains 19 implementation, test and documentation paths plus the previous handoff. No package manifest or Bun lockfile changes. Migration 0291 is new. |

This verdict applies only to the reviewed implementation. I examined the incremental changes and related send, retry and archive behavior against the [four round 6 criteria](seeds-f61ab1c.md#acceptance-criteria-for-closing-seeds-020). Earlier findings carry forward from the [application-wide review](seeds-e51ec1b_r2.md) and subsequent reports.

## SEEDS-020 · Medium · Partial · A provider timeout still permits a duplicate

**What remains.** The [provider client](https://github.com/blockchainmint1/seeds/blob/f38a83ce0076be328783e8c42db3c704bb6df84a/src/lib/email/ses.server.ts#L49-L61) waits up to ten seconds. [The sender](https://github.com/blockchainmint1/seeds/blob/f38a83ce0076be328783e8c42db3c704bb6df84a/src/lib/email-admin.server.ts#L252-L267) puts a refusal and a missing answer into the same `failed` state. [The archive](https://github.com/blockchainmint1/seeds/blob/f38a83ce0076be328783e8c42db3c704bb6df84a/src/lib/email-admin.ts#L130-L142) counts that state under “Didn't send”. [The PIN planner](https://github.com/blockchainmint1/seeds/blob/f38a83ce0076be328783e8c42db3c704bb6df84a/src/lib/approval-pin/team-reset.ts#L64-L72) excludes queued, sending and sent rows, so a failed row makes the member eligible again. This behavior [predates round 7](https://github.com/blockchainmint1/seeds/blob/f61ab1c414893570dce2209f72dd60923a40a75d/src/lib/email-admin.server.ts#L255-L262). It matters here because criterion 4 requires an explicit decision on unknown outcomes.

**Independent experiment.** I used the actual campaign sender and SES request builder with a loopback-only mail sink, synthetic recipients, an in-memory data client and a healthy archive. The test redirected only the transport to the local sink and preserved the application's timeout signal. I varied the provider response for three members in one campaign.

| Provider behavior on first attempt | First sink acceptances | Seeds status | Offered again | Total acceptances after retry |
|---|---:|---|---|---:|
| Accepted immediately, held success response for 12 seconds | 1 | Failed | Yes | 2 |
| Explicitly refused before accepting | 0 | Failed | Yes | 1 |
| Accepted and returned success immediately | 1 | Sent | No | 1 |

The batch returned after about 10.2 seconds with one sent, two failed, no unconfirmed lines and no stop warning. The next preview offered two people. I explicitly started a second campaign for that preview with normal responses. The sink recorded four acceptances across three addresses. There was no automatic resend. This demonstrates a possible duplicate after an ordinary retry, without using the recovery controls or causing an archive outage.

**Impact.** An operator can follow the failure count and send the reset notice twice to a member. The new “Not settled” display works for records still marked sending, but this timeout never reaches it. The local experiment established acceptance by the test provider. It does not establish inbox delivery or how often a production provider times out.

**Acceptance criteria for the remaining case**

1. Keep a genuinely uncertain provider outcome separate from a definite refusal. If submission may have reached the provider, a timeout, connection loss or unreadable success response must leave a visible unresolved line. Keep it out of ordinary retry eligibility until the outcome is reconciled or an operator explicitly accepts the risk of resending.
2. Repeat the three-member experiment. The first result should show one confirmed success, one confirmed failure and one unresolved message. Only the refused member should appear in the next ordinary preview. After retrying that member and reconciling the delayed acceptance, expect three unique acceptances, three recorded successes across the campaigns and no remaining eligible members.
3. Also test an interruption before provider acceptance and a lost response after acceptance. Preserve the operator's ability to resolve uncertainty either way. Verify that the summary, detail, PIN preview and recovery list agree in a signed-in staging session with a mail sandbox. No production reset or mailing is needed.

## What passed in round 7

| Round 6 criterion | Disposition and independent evidence |
|---|---|
| 1 · Reviewed selection | **Passed in the tested cases.** The [page](https://github.com/blockchainmint1/seeds/blob/f38a83ce0076be328783e8c42db3c704bb6df84a/src/components/admin/email/CutOffRecovery.tsx#L24-L40) sends checked IDs and claim timestamps. The [server](https://github.com/blockchainmint1/seeds/blob/f38a83ce0076be328783e8c42db3c704bb6df84a/src/lib/email-admin.server.ts#L435-L461) passes them to [0291](https://github.com/blockchainmint1/seeds/blob/f38a83ce0076be328783e8c42db3c704bb6df84a/drizzle/migrations/0291_email_recovery_reviewed.sql#L12-L49). [PostgreSQL cases](https://github.com/blockchainmint1/seeds/blob/f38a83ce0076be328783e8c42db3c704bb6df84a/src/lib/email-campaign-database.test.ts#L279-L357) passed for the 2.2-second cutoff transition, equal-count substitution, changed pickup time and a partially stale selection. One reviewed row changed, and a mismatched selection changed none. |
| 2 · Late receipt | **Passed in the tested cases.** [Restoration](https://github.com/blockchainmint1/seeds/blob/f38a83ce0076be328783e8c42db3c704bb6df84a/drizzle/migrations/0291_email_recovery_reviewed.sql#L65-L122) and [confirmation](https://github.com/blockchainmint1/seeds/blob/f38a83ce0076be328783e8c42db3c704bb6df84a/src/lib/email-admin.server.ts#L361-L378) distinguish waiting, in-flight and already-sent replacements. I operated the receipt alert in isolated Chromium. It reported one original recorded and one replacement cancelled. Repeating the confirmation and trying the replacement left one acceptance, one sent row, one skipped row and nobody eligible. [Two-connection tests](https://github.com/blockchainmint1/seeds/blob/f38a83ce0076be328783e8c42db3c704bb6df84a/src/lib/email-campaign-database.test.ts#L385-L444) passed in both lock orders. |
| 3 · Closed tab | **Passed in the local mail sandbox.** Both the [recovery list](https://github.com/blockchainmint1/seeds/blob/f38a83ce0076be328783e8c42db3c704bb6df84a/src/components/admin/email/CutOffRecovery.tsx#L41-L76) and [message table](https://github.com/blockchainmint1/seeds/blob/f38a83ce0076be328783e8c42db3c704bb6df84a/src/components/admin/email/MessageTable.tsx#L25-L43) expose the line reference. The ten-person exercise below ended with ten unique acceptances. Hosted staging remains outstanding. |
| 4 · Labels and operator control | **Partial.** [The new summary](https://github.com/blockchainmint1/seeds/blob/f38a83ce0076be328783e8c42db3c704bb6df84a/drizzle/migrations/0291_email_recovery_reviewed.sql#L124-L144), [overview](https://github.com/blockchainmint1/seeds/blob/f38a83ce0076be328783e8c42db3c704bb6df84a/src/routes/_authenticated/admin.communication.email.tsx#L82-L97) and [detail](https://github.com/blockchainmint1/seeds/blob/f38a83ce0076be328783e8c42db3c704bb6df84a/src/routes/_authenticated/admin.communication.email.tsx#L292-L331) separate active and cut-off rows from stored failures. The [database count tests](https://github.com/blockchainmint1/seeds/blob/f38a83ce0076be328783e8c42db3c704bb6df84a/src/lib/email-campaign-database.test.ts#L478-L500) passed. A transport timeout is still stored as a failure, as reproduced above. |

### Closed-tab rehearsal

I exercised the actual campaign detail component, recovery list and message table in headless Chromium with an isolated test wrapper. The wrapper supplied local server calls and the repository's in-memory data client. The local sink captured the generated HTML and plain-text PIN notices for synthetic recipients. The setup ran without account sign-in, a hosted data API or external mail.

1. Ten messages were picked up in a different order from the alphabetical archive. Eight reached the sink. Simulated write failures prevented saving the results and returning the other two to waiting.
2. With receipts in the original tab, the alert was visible and only two rows were manually selectable. I closed the tab. In a fresh tab the list had ten checkboxes, all initially clear.
3. I pasted only the synthetic acceptance log entries. The page selected exactly the eight matching references. Dismissing the confirmation changed no rows. Confirming it recorded those eight. I marked only the other two as unsent.
4. The first archive showed eight sent and two failed. The new campaign reached only those two. The sink ended with ten acceptances for ten distinct recipients and the preview had zero left.

## Verification and remaining findings

The developer reports 3,119 passing and 268 skipped in the default suite, plus two runs in each database order on PostgreSQL 16.15. My checks used the exact implementation archive, Bun 1.5.0 and previously installed frozen dependencies from the unchanged lockfile. I did not repeat the full default suite, the developer's fix-removal experiments or the full-project database checks.

| Independent check | Result |
|---|---|
| TypeScript no-emit and production build | Both passed. |
| Eight targeted test files | 120 passed, zero failures, including the new recovery suite. The extra timeout experiment above is outside that suite. |
| PostgreSQL 18.7, [database runner](https://github.com/blockchainmint1/seeds/blob/f38a83ce0076be328783e8c42db3c704bb6df84a/scripts/run-database-suites.sh) | All 16 suites passed once in each order, 224 cases each, zero skips or failures. Each run included 41 campaign cases. Reverse order repeats the same cases. |
| [Changed TypeScript lint](https://github.com/blockchainmint1/seeds/blob/f38a83ce0076be328783e8c42db3c704bb6df84a/scripts/lint-baseline.sh) | 184 files on main, 222 on the reviewed commit. Each side had 16 non-formatting errors and 20 warnings. No new diagnostic combination. |
| Schema | The journal has 292 ordered entries through 0291. Migrations 0284–0290 are unchanged this round. Isolated PostgreSQL tests do not establish that the target migration runner or hosted timestamp serialization behaves identically. |

**17 closed, three partial and one open across 21 findings.** SEEDS-020 is the only merge hold in this review.

| Finding | Status | Reason and remaining check |
|---|---|---|
| SEEDS-001 | Partial · Medium | [Deposit watcher](https://github.com/blockchainmint1/seeds/blob/f38a83ce0076be328783e8c42db3c704bb6df84a/src/lib/alerts.server.ts#L350) unchanged. Verify both staging alerts below, at and above ten cents, including unchanged balances and repeats. |
| SEEDS-003 | Open · High for lending | [Lending stays disabled](https://github.com/blockchainmint1/seeds/blob/f38a83ce0076be328783e8c42db3c704bb6df84a/src/lib/loans/rules.ts#L16). Resolve the price freshness, source and observation requirements and demonstrate stale-data and outage behavior before enabling it. |
| SEEDS-016 | Partial · Medium | [Refresh behavior](https://github.com/blockchainmint1/seeds/blob/f38a83ce0076be328783e8c42db3c704bb6df84a/src/routes/__root.tsx#L175-L200) still needs signed-in staging evidence for a tab left open, switching both ways, returning to the page and recovering from a failed refresh. |
| SEEDS-013, 015, 017, 019, 021 | Closed · Retained | The lint comparison, PIN audience, timing, overlap and P2P release checks passed again. The uncertain-outcome issue remains under 020. |
| SEEDS-002, 004–012, 014, 018 | Closed · Retained | [Round 6](seeds-f61ab1c.md) and [round 5](seeds-5c31965.md) cover the prior fixes. The incremental diff leaves those behaviors unchanged. The billing, totals, TSD and mirror suites passed again. |

## Release order

1. Correct the provider-uncertainty case under SEEDS-020. Submit the regression results and a new implementation SHA for re-review before merge or live mail.
2. Obtain the owner's decisions on removing swap and withdrawal dollar limits at deployment, Terms section 2.4 and its date, and the unmeasured “much faster” claim. Verify the target PIN and email configuration before any reset.
3. Inspect the migration ledger, including the earlier revision of 0284, and rehearse 0284–0291 through the actual runner. **Apply and verify 0288–0291 before this version starts.** Migration 0291 removes two recovery functions and recreates the statistics function. Check compatibility with the version actually running during migration and rollback. Verify the hosted API preserves claim timestamp precision.
4. Repeat the receipt, closed-tab and timeout exercises through the signed-in application with staging mail capture. Verify deposit alerts, open-page refresh, and two-account BTC/TSD and P2P USDC transitions with pending work. Keep lending closed.
5. Deployment, reset and live communication remain separate owner decisions. No application branch, production record or real recipient was changed during this audit.

[Audit index](README.md) · [Round 6](seeds-f61ab1c.md) · [Round 5](seeds-5c31965.md) · [Round 4](seeds-9a9c39e.md) · [Round 3](seeds-0b96f7b.md) · [Round 2](seeds-511011d.md) · [Round 1](seeds-8623ff6.md)
