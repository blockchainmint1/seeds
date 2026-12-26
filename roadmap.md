## Ninth round on the launch branch: release rehearsal (Dec 26)
- [x] The team PIN reset takes a cut-off (migration 0293). Only PINs last set before the server move are wiped. A member who already set a new PIN keeps it and gets no notice.
- [x] Deploy rehearsed on a copy of the server stack (`scripts/rehearsal`): the server's migration runner applies 0284 to 0293 on PostgreSQL 17.6, and the version on main keeps working on the migrated database.
- [x] Signed-in browser on that stack with a mail sink: PIN reset, late and refused mail answers, lost data API with and without the tab, an open page following a switch.
- [x] Found in the browser and fixed: a future time gave no reason, an unknown-outcome email was counted as waiting on the PIN panel, and two tables were cut off by the dialog.
- [x] SEEDS-016, found in the browser: an open page received a changed switch within seconds but kept its old notice until something else redrew it. Pages that read a switch now redraw on a change and keep what the member typed.
- [ ] Before going live: the migration rehearsal on the server with real data, the owner's three decisions, and the steps in `docs/release/launch-runbook.md`.

## Eighth audit round on the launch branch (Dec 26)
- [x] SEEDS-020, unclear answer from the mail service: a timeout, dropped connection, server error or unreadable answer is no longer stored as a failure. The email stays unresolved, is in no new send, and an admin records it as sent or marks it as not sent (migration 0292).
- [x] The auditor's three-member experiment passes on the real mail client against a local sink: one sent, one failed, one unresolved; three unique acceptances after the retry.
- [ ] Still staging only: the same exercise in a signed-in session with staging mail capture. Migrations 0288 to 0292 must be applied before this version starts.

## Seventh audit round on the launch branch (Dec 26)
- [x] SEEDS-020, recovery: an action changes only the emails the admin ticked, as they were shown (migration 0291). If any changed meanwhile, nothing changes.
- [x] SEEDS-020, late confirmation: the database reconciles the original and a newer send in one step, and the page reports what is actually stored.
- [x] SEEDS-020, closed tab: cut-off emails show the line reference the server log prints; pasted log lines tick the matching emails.
- [x] SEEDS-020, labels: "Didn't send" counts confirmed failures only. Emails being sent now and cut-off emails have their own column.
- [ ] Still staging only: the archive and recovery list in a signed-in browser, and the outage rehearsal in a mail sandbox.

## Sixth audit round on the launch branch (Dec 26)
- [x] SEEDS-019: one send owns each member of a PIN notice (migration 0290). A second overlapping send is refused before it exists, so two sends can't skip everyone.
- [x] SEEDS-020: an email counts as sent only once that is saved. A failed save is retried without resending; if it still can't be saved the page says so and offers "record as sent".
- [x] SEEDS-021: the P2P release race tests observe competing calls from launch. Cause reproduced; 90 runs under load pass.
- [x] The PIN notice tells a member who already set a new PIN that nothing more is needed.
- [ ] Still staging only: everything under the earlier rounds.
- [ ] Later: convert the other database race suites to the same "observe from launch" pattern.

## Fifth audit round on the launch branch (Dec 26)
- [x] SEEDS-015: the PIN notice is checked again before every batch. A member who set a new PIN after the list was saved is skipped, with the reason shown in Sent emails.
- [x] SEEDS-017: "cut off" is 15 minutes from each email's own pick-up (migration 0289). An email going out now can't be marked as not sent, and an accepted email is always recorded as sent.
- [x] SEEDS-013: the lint baseline is written down (docs/lint-baseline.md) with a script that reproduces it.
- [ ] Still staging only: the items under the third and fourth rounds. Migrations 0288 and 0289 must be applied before this version starts.

## Fourth audit round on the launch branch (Dec 26)
- [x] SEEDS-017: a send and its whole list are saved in one database transaction (migration 0288). The Sent emails view can send to, or cancel, anyone left waiting, and mark emails cut off mid-send as not sent.
- [x] SEEDS-018: while the BTC / TSD book is in early access, other members' orders are off the book: never matched, never shown, not cancelled. The Paths page says so.
- [x] The one new lint error is gone.
- [ ] Still staging only: everything listed under the third round, plus the recovery buttons on screen.

## Third audit round on the launch branch (Dec 25)
- [x] SEEDS-015: the PIN notice reads every list whole and checks the member list against a separate count; an incomplete read stops the preview and the send. Tested on the auditor's cases (1,000 unrelated holders, 1,001 members, archive past the first page, failed page, changed list).
- [x] Early-access stage for the BTC / TSD book and for P2P USDC payout. Both still start off.
- [x] A switch never strands a two-sided trade: a book trade whose first payment has left sends its second; an open USDC-payout trade can always be released. TSD Bridge's pause remains the stop for conversions.
- [x] Taking a listing as USDC now requires the seller's option on that listing (found while testing; unreachable before because the path was off).
- [x] A book that fails to load says so on the trade page instead of looking empty.
- [ ] Still staging only: deposit alerts, an open page across a switch change, the notice in a mail sandbox, the migration runner, and both sides of a Bitcoin book trade and a USDC-payout trade in early access.

## Second audit round on the launch branch (Dec 25)
- [x] SEEDS-014: each database fixture has one P2P trades table again; all 15 database suites pass on new databases in both orders (scripts/run-database-suites.sh).
- [x] SEEDS-015: the PIN notice is tied to one identified reset; preview and send use the same list (send refused if it changed); affected, to send, left out and delivery are counted separately.
- [x] SEEDS-016: the Paths page reports saved, server and open pages separately; open pages refresh every 60 seconds; "off" is described as it works (later steps of running work are refused too).
- [x] SEEDS-004/005/007: whole reads by key with a fixed window; a failed or over-long read is an error; admin totals are one database statement (migration 0287); the public market addresses answer JSON 503.
- [ ] Staging only, not possible from here: both deposit alert paths (SEEDS-001), a member page left open across a path change, the PIN notice in a mail sandbox, and the real migration runner applying 0284-0287 in order.
- [ ] Owner decisions: confirm removing swap and withdrawal dollar limits; Terms 2.4 title and date; the "much faster" line in the PIN notice.
- [x] BTC / TSD book and P2P USDC payout now have an early-access stage (third round).

## Launch paths, audit fixes, PIN reset, no caps (Bobby, Dec 25)
- [x] Paths: every money path is an owner switch (Off / early access / open) in Admin → Trading → Paths, with the funded test steps, notes and a history. Supersedes the two Dec 25 "opened" lines further down: nothing is opened by the code any more, and a deploy leaves every path as production ran it.
- [ ] Bobby: test each path on the Paths page and open it when it works (21 paths; 4 are off, 13 early access, 4 already open).
- [x] Audit fixes SEEDS-001, 002, 004-012 with the named regression cases. SEEDS-003 (lending stays closed) and SEEDS-013 (lint baseline) not done.
- [x] Seeds PIN reset: logged team reset (migration 0284), member notice, send kept under Sent emails.
- [x] Member swap caps and withdrawal dollar limits off for everyone; each level's wait and two-factor rule stay. Limits return per paid plan.
- [ ] Limits by paid plan.
- [ ] Parked: report paying subscriptions back to mineTXC (what and how still to be decided).

## Test-lock refund (Bobby, Dec 25)
- [x] Read the live operator test lock: 0.25 TSD, 0.04894540 TXC, one mature input, no other token balances. Matched the stored zero-user test descriptor; returned only this lock to the original operator test wallet via the member-only refund path.
- [x] Broadcast a7f02a78e0c2f83cfbba55f436f95ae2da846f3a7eeaec8c6c562f7fc8ae5e68 at 15:26 UTC: 0.25 TSD + 0.04794540 TXC returned, 0.001 TXC fee. Verified node receipt, Omni property/amount, original input unavailable including mempool, and immutable signed-payment evidence. Existing lock tests: 44 passed. No app publication or member-pocket send.
- [ ] Blockchain confirmation: zero confirmations at 15:26:16 UTC. Do not retry with a replacement transaction. Keep SEEDS_LOCK_MASTER: the original test wallet receiving the refund still depends on it.

## Secret cleanup and legacy lock check (Bobby, Dec 25)
- [x] Confirmed November 17 history records a test lock made before AWS lock signing was connected. At initial cleanup, live records contained one lock and two spend attempts (one broadcast, one refused), with no refund spend recorded. Kept SEEDS_LOCK_MASTER unchanged; subsequently checked and broadcast the owner-approved refund above.
- [x] Removed ten settings with no active environment readers: SWAPKIT_API_KEY, SWAPKIT_SECRET, SWAPKIT_WIDGET_ID, TXC_EXPLORER, TXC_MEMPOOL, ISK_EXPLORER, ISK_MEMPOOL, ZCU_EXPLORER, ZCU_MEMPOOL, ZCU_CHAIN_ID. ZCU history uses a local constant, not the deleted setting. Verified 51 saved secrets remain, including SEEDS_LOCK_MASTER. No app code, member data or provider credentials were changed; nothing published.

## Quiet likely spam deposit alerts (Bobby, Dec 24)
- [x] Filter USDC/USDT/TSD receipts below ten cents from both deposit-alert paths; preserve history, balances and native-coin/mining alerts.
- [x] Targeted regression checks: 21 passed, including the six 0.000012 USDC receipts, the ten-cent boundary, mixed batches and unchanged mining alerts. Build clean; auditor handoff prepared.
- [x] Cutoff confirmed by Bobby: below $0.10.
- [ ] Independent auditor review and publication approval.

## Report 28 follow-ups (Bobby, Dec 24)
- [x] RL1: the ordinary "release for / against the seller" buttons now say the seller still has to approve in Telegram and nothing is sent yet, instead of "Release the coins to the buyer".
- [x] TS1: the real-database emergency-release suite now installs every migration that redefines `force_p2p_release` (found by scanning `drizzle/migrations`, so it cannot fall behind again), builds the fixture trade with the mirrored-sale columns, and asserts the admin's ruling lands on the trade and the evidence row, that a missing ruling is refused, and that a retry cannot flip it.
- [x] `scripts/p2p-release-local-db.sh` starts the disposable local PostgreSQL and runs that suite: 12 pass, 0 fail. Full suite 2,882 pass / 0 fail.
- [ ] Independent auditor review of this batch before publication.

## Admin-page front door (Bobby, Dec 24)
- [x] Auditor AT1: Cloudflare rate limit, challenge or Access rule on `/admin/*`. Bobby decided Dec 24 to leave it alone. No data leaked — an anonymous visitor gets only the public page shell, and the issue data needs a signed-in admin session plus a fresh authenticator code. Also not reachable from here: honest.money's DNS is on AWS Route 53 pointing straight at our hosting, so there is no Cloudflare account of ours in front of the site. Closed; do not re-propose unless Bobby asks or the domain's DNS moves.

## Unlisted HIVE order book (Bobby, Dec 24)
- [x] Prepare `/trade/hive-tsd` as an unlisted, noindex preview matching the Seeds order-book layout. No sample prices, property number, active orders, wallet access or payment calls; do not add to PAIRS, navigation or market feeds.
- [ ] Independent auditor review before publication.
- [ ] Activate only after HIVE is created and its property number, precision and market settlement are verified. Waits on token creation and separate approval.

## Paid lookup protections (Bobby, Dec 23)
- [x] Require a verified member and an owned pocket address for the single-network EVM balance lookup; preserve existing portfolio/token protections.
- [x] Keep coin research public; count each paid CoinMarketCap call against the existing quote 40/min connection allowance, only inside cache loaders; refuse on unavailable/unreadable counters or missing connection identity (Bobby approved custom-counter trade-off Dec 23). Test denial before provider access and cached-read availability.
- [x] Wallet lookup checks: anonymous/foreign-address refusals, linked/saved/legacy own-address acceptance, unavailable evidence refusal and unchanged portfolio/token boundaries. Public Bitcoin research and actual anonymous wallet RPC denial verified in preview.
- [ ] Independent auditor review before publishing the wallet + research protection candidate. No publication or finding dismissal during preparation.

## Member-started miner month (Bobby, Dec 18)
- [x] Replace batch miner awards with member-requested activation in Billing; preserve the original 232 gifts.
- [x] Test eligibility, repeat clicks and access preservation.
- [ ] Independent auditor review before publication.

## Bug sweep (Bobby, Dec 18)
- [x] Page errors "reading 'component'" / "e[t??`default`]" (313 log entries, every browser): Seeds' own reload-for-a-new-version step cancelled the missing-file error, so the page loader failed for a moment before the reload. The reload is now marked; the error screen says "Updating Seeds…" and the log stays quiet for it. Takes effect for tabs opened after the next publication.
- [x] "Failed to connect to MetaMask" (46 entries) is the member's browser extension, not Seeds; no longer logged.
- [x] QA-0135: no Seeds transfer existed; the member sent ETH with Ethereum chosen on the sending side (same address on both networks). Deposit page and setup guide wording made plain; tester note added, ready for retest.
- [x] QA-0134: tester note added. The pocket holds 101.720087 USDC (one public server, 02:25 UTC); 101.71935233 is owed for trade d9b98833 and 30 is set aside for the waiting 30 TSD → BTC swap, so each blocks the other.
- [x] Trade d9b98833: stop the waiting 30 TSD → BTC swap (member's Stop button, or the private close with Bobby's approval), then Ask to finish from Admin → Team issues with an unlocked admin. Live records on Dec 18 15:50 UTC show the trade settled and no swap left waiting.
- [ ] Trade 04eb40aa / QA-0132: buyer's 20.1 USDC confirmed, seller's 20 TSD can never confirm (its input was spent by a later payment). Needs the signed-but-unresolved input reservation across TXC/TSD senders built and reviewed, then a guarded re-send. Not started.
- [ ] QA-0129: waits on Bobby's choice (a seat per class, or team adds repeat students by hand).
- [ ] React "#418" page mismatch (62 entries on /, /swap, /custody, /mobile, /to-the-moon): cause not traced yet.
- [ ] Independent auditor review of this sweep before publication.

## Seeds Pro P2P seller program (Bobby, Dec 17)
- [x] Three plans: Seeds Free, Starter $9, Pro $99; a year up front = pay 12 months, get 13 (migration 0258, applied).
- [x] Posting or showing a P2P sell/buy offer needs Seeds Pro; offers already up hide until their owner joins Pro; open trades finish; taking an offer stays free.
- [x] Pro on sale to everyone; Starter shows "Opens soon" (testers only) until its benefits work.
- [x] /p2p/sell seller program page and /p2p/payments payment-methods training (US, other countries, the law, sources).
- [ ] Independent security review before publication.
- [ ] One real Pro payment through NectarPay end to end (month and 13-month), then a real offer posted with it.
- [ ] Tell today's 5 sellers (9 offers) before publication that their offers hide until they join Pro. Waits on Bobby.
- [ ] Attorney review of the seller program wording and the US money-transmitter note. Waits on Bobby.
- [ ] Payment training: Venmo, Apple Cash, Western Union, Remitly and Revolut rules not yet read; country table lists what other marketplaces show, provider rules unread.

## Orders backed by an unfinished swap's coins (Bobby, Dec 17)
- [x] Root cause of trade d9b98833 (alert "coins are already committed to another payment"): Stephanie's 149.253 TSD buy was accepted against all 150 USDC in her pocket while 30 USDC belonged to her paused 30 TSD → BTC swap. Orders and the fill preflight now subtract an unfinished swap's coins; new cause label "Coins belonged to another payment".
- [ ] Independent auditor clearance before publishing this change.
- [x] Trade d9b98833 itself: jpiii65 paid 101.2132859 TSD (confirmed) and is still owed 101.71935233 USDC. It can finish once Stephanie stops her paused swap in My swaps (frees the 30 USDC) or the swap completes, then Ask to finish from Admin → Team issues. Nothing was changed on the live trade. Dec 18 15:50 UTC: live records show this trade settled and no swap left waiting.
- [ ] Not covered yet: the every-few-minutes order watch (order-cover) still ignores swap reservations on EVM coins; a member with USDC on two networks may be refused although the other network could pay.

## Homepage phone compatibility (Bobby, Dec 17)
- [x] Existing mark/coin stills on phones, touch devices and reduced-motion browsers; no 3D module download or scroll choreography. Simplified phone sections, readable market rows and reachable header menu at 320px. Chromium checks passed at 320, 390, 768 and 1280px, plus reduced motion and desktop-to-phone teardown; no runtime errors or horizontal overflow. Physical iPhone/Safari not checked.
- [ ] Independent auditor clearance before publishing this homepage-only change.

## New bug reports (Bobby, Dec 16)
- [x] QA-0130 / QA-0131: the records show two separate ZCU sell-order cancellations 1.6 seconds apart, not one bulk cancellation. Single-order Cancel now asks for confirmation with the exact side, remaining amount and price on both Trade and Activity; all Cancel buttons stay disabled until the refreshed orders return. Signed-in browser checks dismissed both dialogs and confirmed Bobby's real order stayed open. Tester notes added and QA-0130 is ready for retest; QA-0131 is linked as its correction.
- [x] QA-0128: the already-reviewed P2P reservation fix now has its tester note and ready-for-retest status; ordinary seller approval should be retested, not emergency release.
- [ ] QA-0129: an Ignite graduate opening Spark sees the old confirmed seat because the current registration model permits one class seat per HME login. Hold paid-registration changes until Bobby chooses separate seats, an existing-seat move, or admin-assisted only.
- [ ] QA-0132: root cause confirmed as utxo_signed_input_reused. The 20 TSD payment and a later confirmed 26.66 TSD payment signed different transactions spending the same change output; the later one confirmed first. Build a reviewed signed-but-unresolved outpoint reservation across UTXO senders, then use guarded admin recovery for this trade. No restart, release, status change or coin movement has been made.

## Stalled swap step recovery (Bobby, Dec 16)
- [x] SS1: a "preparing the payment" step abandoned 5+ minutes past its signing limit now closes itself (not sent when nothing was signed; held for review when anything was). Tested on the disposable database, including a late-payment race.
- [x] Members can stop a TSD swap that is waiting to start its payment and keep the USDC (or cancel a sell); refused once a payment step exists.
- [x] Stephanie's 120 TSD → BTC swap closed with Bobby's approval: ended "Stopped — USDC in your pocket", 120 USDC and fee holds released, no coins moved.
- [ ] Independent security review before publication. Until then the automatic close and the stop button are not live.
- [ ] Stephanie's second swap (30 TSD → BTC) is waiting because the swap networks report Ethereum trading paused; it holds 30 USDC until trading resumes or the stop button is published.

## Solana USDC and USDT (Bobby, Dec 16)
- [x] Add Circle USDC and Tether USDT on Solana to balances, deposits and protected Seeds withdrawals using their official six-decimal mints and the existing SOL pocket; no unsupported swap route.
- [x] Match Solana's official associated-token and TransferChecked layout, verify live read-only USDC/USDT simulations, and test account/swap behavior without keys or broadcasting.
- [x] Verify signed-in deposit and withdrawal screens for both tokens without entering an amount, address, code or approval. Balance rows show separate token balances and no wrong-network Swap link.
- [ ] Independent security review before publication; no funded token send without Bobby's approval.

## PYUSD on Ethereum (Bobby, Dec 16)
- [x] Add the official PayPal USD ERC-20 to balances, deposits, pool swaps and Seeds withdrawals, using its verified contract and six decimals; no unsupported cross-chain route or order-book pair.
- [x] Verify real read-only Ethereum pool quotes and account/swap behavior; no funded trade or withdrawal without Bobby's approval. USDC ↔ PYUSD returned real Uniswap v3 quotes; signed-in deposit and withdrawal screens passed without entering an amount, address, code or approval; 2,551 tests passed.
- [ ] Independent security review before publication.

## P2P outside-delivery audit follow-ups (Bobby, Dec 16)
- [x] Built all four approved points: neutral unsigned-link wording, outside-Seeds labels on the trade page and seller approval, server-required buyer confirmation with a stored timestamp, and an explicitly unverified app claim. Migration 0233 applied; 2,505 tests and typecheck pass; signed-out/signed-in preview checks passed without opening a trade, and ordinary pocket choice remains available.
- [ ] Independent auditor review before publication; no real trade or release is to be opened by the checks.

## QA bug-fix batch (Bobby, Dec 14)
- [x] QA-0123: a leg-specific slow-payment hold no longer blocks Ask to finish after that exact payment confirms; malformed, mismatched, vanished or other stopped evidence still fails closed.
- [x] QA-0100: AI retries only identified THORChain/Maya pauses, not Seeds' own bridge or route pauses.
- [x] QA-0113 prevention: a valid maker fill now cancels its below-minimum remainder while keeping its parent approval available for recovery under existing expiry rules; exact 15.00005 − 15 regression and real worker wiring tested.
- [x] QA-0121 / DP1: the independently reviewed parent-trade-fenced sender claims, capacity acquisition, atomic unsigned cancellation, existing-case private reconciliation and temporary contention retry were installed as migration 0231. All 44 disposable PostgreSQL races passed; the auditor closed DP1 and cleared e10bb58 for publication with Circle, bridge signing and LI.FI still off.
- [x] Run the private reconciliation once for the already-cancelled USDC blocker. It returned true and released only that trade's 26.7933 USDC principal plus its small network-fee reservation; both sides had exactly two legs, no live claim and no payment evidence. No status, approval or coin movement changed, and no identifier was added to the repository.
- [ ] Finish the remaining disputed USDC payment through Admin → Team issues. Its case file offers Ask to finish after the blocker release, but the agent's admin session requires Bobby's authenticator code; no new recovery attempt or payment has occurred. Keep the separate held-trade reviews guarded and unchanged.

## Ethereum ↔ Base: Circle CCTP + LI.FI (Bobby, Dec 13)
- [x] Dec 15: prepare LI.FI-only all-member admission/signing and change its card label to Beta; keep Circle member switches closed and ordinary $250-per-swap / combined $1,000-per-day limits unchanged.
- [x] Funded LI.FI return verified Dec 16: 33 USDC Base→Ethereum reached done at 01:49:56 UTC, with 32.904854 USDC paid out and no recorded error. Bobby also confirmed delivery; both directions now have successful owner-funded evidence.
- [ ] Publish the LI.FI all-member candidate with the waiting changes after independent auditor clearance of e031e73. The funded return condition is met; no publication or tester announcement yet.
- [x] LI.FI (Across) testers-only opening and LF1/CO2 cleared and published, followed by the independently cleared plan-step, source-fee and CO1 fixes. CT1 remains accepted: class students hold the tester role. Funded return condition is now met.
- [x] LI.FI fee-step checker and Across-only quotes were independently cleared at 83030ae and published. Bobby's 50 USDC Ethereum→Base LI.FI transfer reached done; the reverse funded test is also complete (Dec 16).
- [x] Bobby chose both independent rails: Circle's official CCTP Standard bridge is the primary route because Circle charges no transfer fee (network gas still applies; Fast Transfer has a fee), and LI.FI is the backup. Neither may be presented as though it were the other. LI.FI quoted 300 USDC on Ethereum → 299.25 USDC on Base live with no API key and returned a ready-to-sign Ethereum transaction with the member's pocket as both sender and recipient; Circle's CCTP is permissionless and needs no key at all.
- [x] Bobby added LIFI_KEY; the server uses it for LI.FI quotes without exposing it to the browser. Keyless Circle CCTP fee quotes need no credential.
- [x] Separate live Circle Standard and LI.FI price previews now work in both Ethereum↔Base directions for native USDC. Circle is primary with its zero transfer fee shown; LI.FI names the actual underlying rail and every returned fee. Both are preview-only: no provider transaction, attestation or transfer button reaches the browser. Focused safety tests and desktop browser checks passed in both directions.
- [ ] Build Circle CCTP first-class and LI.FI backup execution paths to the same standard as the Across gate: pinned provider terms, the member's own pocket as sender/payout/refund, capacity reservations, one owner approval bound to the exact quote, raw signed evidence before broadcast, and payout verification on the destination chain. Circle's durable worker, third-party mint recovery, My swaps history and safety rules are built but remain hard-disabled pending independent review; 33 disposable PostgreSQL races pass, including signer/claim, review-resume ownership and capacity fences. LI.FI has a separate hard stop: its current Across source-fee variant is unqualified, and destination fills must be bound to the exact origin deposit before activation. The disabled execution candidate was cleared at 0a8940a; activation is not cleared.
- [x] Inventory every existing and worthwhile additional bridge/swap service for Bobby, distinguishing actual bridges from aggregators and user interfaces; avoid counting two interfaces over the same rail as independent backups.
- [x] Review audit BX4/BX5 and investigate BX6: prepare a bounded review deadline for missing/mempool signed payments and durable retries for explicitly unavailable reads, with no automatic replacement, no released holds, and all signing/execution switches off. Legacy delegation records are empty and new inserts are blocked; the older signer is unchanged.
- [x] Auditor cleared e1b15f9 disabled; BX5/BX6 closed, BX4 narrowed to replacement support. Prepared BX7/BX8: missing/mempool-only deadline, continued mined/final evidence tracking, tagged evidence-checked resume, separate read counters, reset stage backoff and clean member messages. All bridge switches remain off; no live transfer records changed.
- [x] Auditor cleared b098db8 for publication with admission, signing and LI.FI execution still off; BX9 is closed with no new findings. The later QA batch at 9b5058f remains outside that clearance and unpublished pending its own review.
- [x] Tester-only Circle opening cleared by auditor at e695428, switched ON for testers, and live at cf75c3c (verified Dec 14 19:08 UTC: the Swap bundle served by seeds.honest.money carries the new "Send with Circle" box). Bobby's Ethereum→Base transfer succeeded Dec 14. Base→Ethereum return trip stopped at `attesting`: Circle's answer was a normal still-confirming reply (`status: "pending_confirmations"`, `attestation: "PENDING"`, `message: null`) but the worker's schema rejected it, so the wait was recorded as an error and retried. Announcement held per the activation condition; stop report with status/error/Iris response saved to /mnt/documents/Seeds-Circle-Return-Trip-Stop-Report-2026-12-14.md. Fix candidate: allow a null message and the PENDING sentinel in the attestation read, and require a hex attestation before the mint call (src/lib/circle/attestation-read.test.ts, 4 cases). Needs auditor clearance and publication; the transfer itself finishes on its own once Circle reaches finality. Auditor info item CT1 open (PIN prompt has no terms code; a tester losing the role before the burn stays ready instead of failed). Member activation needs separate clearance; LI.FI stays off.
- [x] Return trip confirmed: the same transfer reached `done` at 19:34 UTC with 23 USDC paid out on Ethereum, on the published code that still carries the misread — confirming the defect is misleading error noise during the wait, not a stranded transfer. Both directions are now proven with owner-funded transfers (Ethereum→Base 50 USDC, Base→Ethereum 23 USDC). The tester announcement may go out once the auditor clears the fix candidate at 251809f; the fix itself still needs clearance and publication before it is live.

## Independent native-Bitcoin rail: Chainflip (Bobby, Dec 14)
- [x] Investigate Chainflip as a protocol and liquidity venue independent of THORChain/Maya. Official documentation supports native BTC ↔ ETH and BTC ↔ Ethereum USDC/USDT, with deposit-channel and vault-swap integration options.
- [x] Check the public production service: quote and network-information endpoints returned maintenance responses, so executable prices, current limits and settlement availability are not yet verified.
- [ ] Build a read-only mainnet adapter for runtime capabilities, exact asset identities, quotes, limits, fees and expiries; no deposit channel or member funding until service availability is proven.
- [ ] Then implement independently verified channel registration, member-owned refund/destination addresses, durable swap/refund tracking and chain-verified payouts; review and tiny funded tests before activation.

## Across cross-chain execution (Bobby, Dec 13)
- [x] Confirmed Uniswap's one-click cross-chain swaps are powered by Across; Seeds' Across module already calls the correct v1 endpoints (capabilities + quotes) and is quote-only by design.
- [x] Verified the blocker: api.across.to returns 401 without a key, no ACROSS_API_KEY secret exists in the project, and Across keys are issued by the Across team through an access form rather than self-serve signup.
- [x] Confirmed no alternative Ethereum→Base USDC path today: THORChain/Maya are halted or have no USDC pool, and the TSD bridge pays out only on Ethereum (BRIDGE_CHAIN = "ethereum").
- [ ] Bobby requests an Across API key through the access form; the key goes in as ACROSS_API_KEY so the existing quote code activates unchanged.
- [ ] Build the execution path: quote → nextActions walked in order → approvals and sends bound to the exact quote → POST /v1/quotes/{orderId}/executions → GET /v1/transfers/{orderId} until settled, with capacity reservations, evidence before broadcast, and payout verification to the member's own pocket.
- [x] Execution safety core built and tested: checkAcrossExecution (src/lib/across/execution-rules.ts) verifies the pinned attestation signer against the recovered address, rejects unknown or off-origin steps, caps the approval at the signed amount, and requires the member's own pocket as sender, payout and refund target. 25 tests pass. The orchestration (reservations, approval binding, broadcast, evidence, transfer polling) still needs the key and the pinned signer issued during onboarding.
- [ ] Independent security review and owner-funded small Ethereum↔Base transfers before opening to members.

## Paid subscriptions and approval-based crypto renewals (Bobby, Dec 13)
- [x] Record the proposed $9 / $49 / $99 plan prices, subscriber-only expert-route direction and renewal payment choices of TSD, TXC, USDT or USDC. Final tier benefits await Bobby's separate list.
- [x] Inventory the existing approval, scheduled-job, live-price, capacity-reservation, transaction-evidence and server-side access controls that a renewal system can reuse. No subscription or billing tables exist yet.
- [ ] Confirm billing cadence, missed-renewal grace period and how the member chooses the payment coin; then agree the feature-to-tier mapping and dedicated Seeds receiving addresses (public addresses only, never revenue-wallet keys in Seeds).
- [x] Dec 17: /account/billing built (unpublished): Plus $9 and Pro $49 plans paid through NectarPay (monthly, or a year with two months free: $90 / $490), reminders instead of automatic charges, payment history, TSD top-up packs linking to P2P, next To the Moon class registration. Testers-only until Bobby supplies plan benefits and the auditor clears it.
- [x] Audit 83 deep audit (Bobby approved all four): HD1 live pages refuse framing (preview exempt); DB1 API secrets and signed escrow payment data no longer readable by browser roles, WL1 browsers cannot write wallets (migration 0257, applied live); WS1 unused Ethereum-signature sign-in removed; UB1 six public balance lookups capped at 240/min per connection (agent-chosen, roomier than the auditor's 40); KP1 example key labelled. Awaiting independent review before publication.
- [x] MP1 (audit 81, Bobby approved): ordinary Billing loads no longer ask NectarPay about waiting payments. Only a validated ?paid= return link re-checks that exact owned pending checkout; webhook and paid-in-full confirmation are unchanged. Isolated provider-call regression, full suite (2,648 pass / 111 skip) and signed-in ordinary/return browser checks passed; no checkout or payment created. Awaiting independent review before publication.
- [x] Dec 17: draft Plus/Pro benefit lists on Billing, labelled "planned" (Bobby to clean up).
- [ ] Bobby cleans up the benefit lists; then build/gate each listed feature with hasPlan, set BENEFITS_ARE_DRAFT false and open plans to everyone (planSaleStage).
- [x] Dec 17: Starter bundles shown on Billing and the setup guide (Starter $99 including $89 TSD and $10 of fee coins; Trader $399 for $399 of coins, including $64 TSD, + class + a month of Plus), not yet buyable.
- [x] Add greyed-out coming-soon Trader + $995 / 100 MH/s mining card and show Trader class-deposit inclusion (Bobby, Dec 17). Signed-in Billing checked at desktop and phone sizes; $399 Trader / $64 TSD shown, mining button disabled, no phone overflow.
- [x] Correct bundle copy and rules to P2P seller-funded delivery; Seeds only arranges the purchase, never supplies or sells the coins (Bobby, Dec 17). Signed-in Billing wording, disabled bundle orders and desktop/phone layout checked.
- [x] Bobby chose approved bundle sellers (Dec 17): traders apply from Account → P2P → My listings; unlocked admins approve, pause or decline in Admin → Bundles. Private application rows, append-only decisions and live-ad coverage checklist; approval never counts as funding proof. Migration 0256 applied.
- [ ] Starter bundle P2P matching and delivery: add network-aware native ETH on Ethereum/Base plus opt-in seller bundle offers, live funding checks for every coin, buyer-approved fixed quote/payment instructions, per-coin evidence and recovery, once-only class/Plus grants and auditor clearance. No Seeds-funded wallet. Trader covers the class deposit; mining remains deferred.
- [ ] P2P bundle orders remain disabled until seller matching and multi-coin fulfillment are reviewed and tested; today's listings settle only one coin.
- [ ] Admin view of plan subscribers and payments; hand tools for "extra" and part-paid plan payments.
- [ ] Build the plan catalog, member subscription/invoice history, server-enforced entitlements, admin controls and member renewal/cancellation screens without activating charges.
- [ ] Add idempotent renewal invoices and exact per-invoice approval: dollar price, coin/network, converted amount, receiving address, quote expiry and billing period bound together; spend once, record evidence before broadcast, and mark paid only after finality. Decline/expiry/insufficient funds never debit; no standing authorization or silent renewal debit.
- [ ] Independent security review and small owner-funded renewal tests for every accepted coin/network before activation. Paid access must never remove approvals, output floors, capacity checks, account freezes or other money-safety rules.

## Subscriber expert-mode backup routes (Bobby, Dec 13)
- [x] Scope backup families that can avoid THORChain/Maya: TSD Bridge + Ethereum pools, direct same-network pools, Relay ETH↔HYPE / ETH→TON, STON.fi TON→USD₮, wrapped ecosystem routes, and potential Seeds order-book compositions. Across execution and TSD Bridge Base payouts remain new integration work, not existing fallbacks.
- [ ] Complete candidate discovery and truthful route labels, then add server-enforced subscriber entitlements. A paid tier must never bypass a chain/provider halt or turn an unimplemented preview into an executable route.
- [ ] Bring each existing paused route family through independent review and funded tests before subscriber activation; then build Across execution, Base/BNB compositions and bounded multi-leg fallbacks in separate reviewed changes.

## Full-launch restriction inventory (Bobby, Dec 13)
- [x] Separate launch switches from permanent protections and read live withdrawal/AI settings. Current launch controls are deliberately independent, not one global money-opening switch.
- [x] Admin → Launch readiness checklist built (display-only; history and evidence links later). Original: Turn the inventory into an admin-visible launch readiness checklist with current gate, required funded evidence, independent clearance and change history; keep provider-controlled pauses clearly marked as outside Seeds' control.
- [x] Dec 25 (Bobby: "the beta program is ending now", "Open all paths too"): beta banner, countdown and beta wording removed site-wide; the group is now called early access. Opened to all members in one change: THORChain/Maya sends, pool swaps, two-step swaps, Relay/HYPE/TON chains, wrapped buys, Monero, USDT on TRON, Bitcoin on P2P, Circle admission and signing, PIN approvals and Omni token launches. Kept: member swap caps ($250 / $1,000 a day), withdrawal levels and wait, approvals, 2FA, fee caps, price floors, reservations; the early-access group keeps its no-limit exemptions until Bobby decides. Still off: Seeds Lend, welcome gift, retired wrapped books, and sale of the Starter plan (it has no live benefit yet); AI real buying for members stays an Admin → Seeds AI switch.
- [x] Dec 25 (Bobby: "open up this path and EVERY other path that we can possibly offer"), separate commit: QA-0118 compound TSD route pause lifted (TSD_ROUTE_APPROVAL_PAUSE = null), native TXC/ISK/ZCU sell-back enabled (WRAPPED_SELL_ENABLED), BTC / TSD order book opened (nativeBtcMarketStage), P2P USDC mirror opened (P2P_MIRROR_OPEN). None of the four had its independent audit or funded test; the TP1 line "before any TSD reopening" above was overridden by the owner. The pause tests still run whenever the pause is set again.
- [ ] One small owner-funded test of each of the four holds lifted on Dec 25: a compound TSD route (wrapped buy with TSD, pool swap with a TSD side, HYPE via TSD), a TXC sell-back, a BTC / TSD trade, a mirrored USDC sale (blocked: Bobby's funded tests; auditor review).
- [ ] Independent audit and a small member-side funded test of each family opened on Dec 25 (blocked: auditor; Bobby or a member account for the funded tests).
- [ ] (superseded by the Dec 25 line above) At full launch, retire the beta banner/copy and tester-only exemptions deliberately, then open each reviewed feature family separately. Do not automatically remove approvals, withdrawal holds, fee caps, reservations, price floors, spending limits or abuse controls at midnight.

## Funded order-book buy follow-up (Bobby, Dec 13)
- [x] Bobby's 100 TSD market buy filled completely for 1,302.75563557 TXC across two trades.
- [ ] Settlement is not yet complete: one 63.237825 TSD first side was sent; the other 36.762175 TSD first side remains unsigned and unsent. No manual retry or live-record change; verify the built-in stalled-start recovery and final settlement before calling the buy test passed.

## Funded TSD test: CP5 alias repair installed (Bobby, Dec 13)
- [x] Confirmed the live reconciliation function had a record/query-alias collision; prepared the auditor-cleared alias-only replacement in scripts/tsd-capacity-alias-repair.sql.
- [x] Bobby approved installation after both funded test swaps completed and every TSD/TXC route hold was released; no in-flight routes could resume. Migration 0224 applied the reviewed SQL byte-for-byte without changing swap records.
- [x] Live verification: repaired body present; anon/authenticated execution false and service-role execution true. Disposable PostgreSQL: all 23 database tests pass, including the exact original failure and repaired behavior; platform build OK.

## Full A-to-B routing review (Bobby, Dec 13)
- [x] Reviewed planner, quote dispatch, network/asset send support and all eight route families; checked TSD Bridge snapshot 436ac2b0.
- [x] Enumerated 2,756 directed combinations across 53 listed/special sides; delivered the matrix with explicit candidate-not-executable caveats and a prioritized auditor review. Existing focused route/safety tests: 61 pass, zero fail; two independent read-only reviews completed.
- [x] Identified route starvation from early returns/Across previews/listed-token normalization, stale Ethereum-only origin restriction, wrapped input-value display mismatch and missing Relay/TON compositions. No routing or money gates changed.
- [ ] Expansion implementation awaits a scoped follow-up: candidate completeness + truthful eligibility, then audited tester TSD/Uniswap round trip, Base/BSC pool origins, Relay compositions and bounded three-leg routing. New sending paths require independent review and owner-funded tests; never lift a halt or reuse consent on changed terms.

## Omni token launch studio (Bobby, Dec 13)
- [x] Studied TXC Tokens and Seeds' real Omni node; added /tokens fixed/managed builder, live preview, exact-term review, icon upload and launch history.
- [x] Added private launch records, token_launch approvals, node read-back before KMS unlock, fee-capped capacity claims, write-once signed evidence, same-byte recovery and minute-worker confirmations.
- [x] Desktop/phone and signed-in review checks passed without creating an approval or launch; fixed and managed unsigned read-back passed on the real node. Rule and safety tests added.
- [x] Independent security review cleared the token studio at e7f502f for beta-gated publication; OT1/OT2 follow-ups are included in the later cleared head. No funded launch or member token has been created.
- [ ] One small funded fixed and managed launch after clearance, with owner approval and confirmed property ids; managed mint/burn studio can follow as a separate feature.

## TSD reopening follow-ups after the cd83680 review (Bobby, Dec 12)
- [x] Evaluated the new auditor report with two independent read-only reviews; kept the TSD pause and made no publication decision from the upload alone.
- [x] SH1: unspecified-network EVM spends now fail closed when a matching promised-coin hold exists but the balance is unreadable; direct composition regressions added.
- [x] SG1: every THORChain/Maya EVM swap signature renews the same live signer token first; wrong/expired workers cannot renew, takeover or shorten ownership. Migrations 0205–0206 applied, including the initial-child correction and SQL regressions.
- [x] OP1: auditor accepted runbook closures A/B; added the exact artifact-free failed-child exit (legacy routes excluded) and service-role-only identifier-free closure functions in migrations 0207–0208, with legacy exclusion enforced in both worker and function. Signed, ambiguous or unreadable cases stay held.
- [x] OP1 hold-release fix closed by the auditor at 475e634: a closed artifact-free failed child releases every parent hold through capacity reconciliation; successful zero-evidence answers are distinct from failed/indeterminate reads, with a production-path regression and independent correction review. No live route was changed.
- [x] CS1/capacity P1 accepted by the auditor: durable per-member/asset/address reservations cover TSD routes, cross-chain sends, withdrawals, pool/Relay/TON swaps, exchange/P2P/loan settlement and legacy wrap paths; fenced balance observations include principal and network fees, with finality-only releases and independent child-signer renewal. Deployment retirement and all six privilege checks are complete.
- [x] Post-publish capacity retirement invoked and verified: all four old service-role interfaces and both client capacity entry points return privilege false.
- [x] Tester-only funded-test path cleared for publication at 475e634: direct TSD routes open only for server-verified beta/admin testers; every non-tester and compound/AI/DEX/wrapped/HYPE start remains paused. This is not general TSD reopening.
- [x] Funded two-same-coin test: the 66-TSD and 77-TSD tester buys both reached done, and every TSD principal and TXC fee hold was released at finality. No holds were edited by hand.
- [x] Funded tester sell passed Dec 13: 33 USDC became 33 TSD, the route reached done with both transaction IDs recorded, and its USDC principal and ETH fee holds were released at finality. Live verification found zero active TSD-route holds and no open TSD routes. No records were edited by hand.
- [x] Auditor package 48 closed CP5 and cleared 8066381 for publication with all existing pauses. The sell's stage-wise reconciliation is evidenced: the ETH fee hold retired one second after USDC finality, and the USDC input hold retired after route completion; no unacquired-hold refusal occurred and no hold was edited.
- [x] Explicit competing-balance evidence obtained Dec 13: while the 10 USDC → TSD sell route `068cdbfe…` still held its 10 USDC input reservation (active 12:52:55.254–12:56:46.808 UTC), a deliberate 1,166 USDC → TSD start was refused before any approval with "These coins are promised to your TSD swap. Use only the remaining available amount, or stop the unsent swap first." from the promised-coins check that sums route-derived and durable capacity-ledger holds. No second route row and no second approval were created. Auditor package 51 accepted this evidence and the completed LR1 reconciliation.
- [x] LR1 three legacy routes closed as kept-USDC by Bobby (Dec 13, migration 0223, private invocation).
- [x] LR1 remainder completed Dec 13 with Bobby's explicit approval: migration 0225 installed the auditor-cleared private function atomically, with anon/member execution false and service-role execution true. Immediately before invocation, all 24 cases still had zero active holds; 17 linked DEX legs and the one linked AI move were failed, and six cases were standalone. All 24 passed every function guard and received the review-complete note while remaining failed. Post-check: 24/24 reviewed, zero unreviewed, zero payment/finality artifacts, zero live worker leases and zero active holds; no coins, resends, refunds, approvals or balances changed. The separate AI plan remains live, but the historical linked move itself is failed and its later moves were skipped.
- [x] Independent review of the completed OP1 follow-ups and capacity change is complete; SH1/SG1 closed at dbd3cef and OP1 at 475e634.
- [x] RO1 direct-TSD reopening prepared after Bobby's approval: TSD_DIRECT_OPEN admits direct routes for testers and non-testers, the planner shows those routes to everyone, and non-testers keep the existing $250-per-swap/$1,000-daily server limits. Compound/AI/DEX/wrapped/HYPE routes and ordinary THORChain/Maya sends remain paused or beta-only; no database, consent, capacity or spend-lock change.
- [ ] RO1 awaits the auditor's promised clearance before publication; no live route or swap record was changed.

## AI baskets for all members and swap-wide coins (Bobby, Dec 5)
- [x] Add a coin from Swap (plan/test only) — Dec 5
- [ ] Activate member baskets (Bobby requested 01:34 UTC Dec 5); live switch checked and remains off because independent clearance for f56fc66 is not yet supplied. Existing beta/admin execution remains on; do not enable incomplete native/manual-coin adapters.
- [x] Prepared member execution switch, member site approval and UI controls using shared availability; preserved account limits and per-plan opt-in. Live member switch remains off pending independent audit.
- [x] Server-derived competition qualification: live basket with real buying on and at least 100 TSD committed; positions still use finished basket trades only.
- [x] Starter choices: PLS/HEX/PHEX/THOR/AAVE/BCH hidden for new picks (live plans keep them); TXC (CoinGecko) and ISK/ZCU (Uniswap pool prices) added, plan-and-test only.
- [ ] Add manual coin selection from Swap, using network/contract identities and verified available price history.
- [x] Prepared gated native TXC/ISK/ZCU → wrap → pool → TSD sell-back with immutable destination, recorded native payment and exact wrapped-token receipt. Real TXC price preview verified; sending stays disabled pending bridge verification/audit.
- [ ] Connect AI move approval/linkage/recovery to pool and wrapped swaps. DONE: route chooser, write-once swap links, progress reading (8b19a43+). NEXT: start pool/wrapped swaps from an approved basket move (approved-parent pass-through like wrapped_chain_id, atomic link), then lift paperOnlyCoin per coin after funded test + audit. NOT COMPLETE: only existing TSD-route basket execution works; broad coin choices cannot be honestly enabled yet.
- [x] Full suite 2,149 pass, six pre-existing skips; 115 focused tests after final shared-gate alignment pass; preview build OK. Real 200 TXC → TSD price preview = about 17.09 TSD; no native payment sent.
- [ ] Verify funded create → approval → swap completion → basket read-back for ordinary members/manual tokens after adapters and independent audit.
- [ ] Independent audit and authorized funded tests before public activation (blocked: third-party auditor and funded test authorization).

## Lance’s view-only swap warning (Bobby, Dec 5)
- [x] Distinguish no wallet, view-only link, missing sending access and missing addresses for wrapped-coin swaps; give the Account → Security next step. No wallet or money rules changed.
- [x] View-only request verified with isolated inputs: correct message, no swap/approval reads or writes. 12 focused tests and preview build pass; existing form/dialog display the returned error; auditor handoff prepared.
- [ ] Independent audit before publication (blocked: third-party auditor).

## Past To the Moon classes (Bobby, Dec 5)
- [x] List published finished classes separately, with links to the existing student area; preserve student-only chat and recordings and existing paid seats.
- [x] Desktop/phone Ignite link verified; signed-in existing classroom shows four recording embeds and Class chat; signed-out has no recording embeds. 58 focused tests and preview build pass; auditor handoff prepared.
- [ ] Independent audit before publication (blocked: third-party auditor).

## TSD / BTC quote refusal display (Bobby, Dec 5)
- [x] Retain each eligible network's price refusal for TSD buys and sells, and display them separately; no routing, minimum, approval or send changes.
- [x] Live 10 TSD → BTC check shows THORChain paused and Maya minimum about 13.91 USDC; 42 focused tests and preview build pass; auditor handoff prepared.
- [ ] Independent audit before publication (blocked: third-party auditor).

## Plain-English Seeds AI setting explanations (Bobby, Dec 4)
- [x] Add mouseover, keyboard and tap help to Rebalance band, Trading cost and Fresh-data slice, using concrete 5%, 0.25%/$1,000 and 70%/30% examples.
- [x] Verified all visible popups on the public plan builder, keyboard Enter/Escape, persistent phone tap/outside dismissal and no phone overflow or console errors; 43 plan/playbook tests pass and preview build OK. No plan rules, calculations, member records or coin movement changed.
- [ ] Independent audit before publication.

## Balances asset links to filtered Activity (Bobby, Dec 4)
- [x] Desktop/phone asset names open /activity with the existing coin filter; mouse/keyboard hint says Click to see activity. Hidden spam labels remain neutral until revealed.
- [x] URL filter persists across Activity sections, counts, CSVs, reload/back; matches sent/received coins and either side of order/trade pairs. Hide account-wide Cancel all while filtered.
- [x] Real linked-member desktop/phone flow checked, nine TXC trade-history rows verified; empty-asset result, Clear/back and no console errors. 2,135 full-suite tests passed, six skipped, zero failures; preview build OK.
- [ ] Independent audit before publication.

## Approved TQ1 Ethereum-minimum test correction (Bobby, Dec 4)
- [x] Correct Across preview test and matching guidance to the existing shared $3 rule: $2.99 refused, $3 accepted. No swap behavior or settled records changed.
- [x] Full suite: 2,132 passed, six skipped, zero failures; 2,138 tests across 203 files. Read shared guard usage in Swap, Across, direct pools, Relay, two-step, wrapped, HYPE-chain, xchain and TSD routes; no other stale minimum guidance found in app code. Gas-funding recommendations remain separate.
- [ ] Auditor confirmation of this correction before publication; funded missing-valuation and insufficient-fee retests remain outstanding.

## Wallet-link URL copy button (Bobby, Dec 4)
- [x] Add Copy beside the shared HME link/update/re-link manifest URL; show Copied only after clipboard success, reset after three seconds, and show manual-copy fallback on failure.
- [x] Actual shared panel tested in an isolated desktop/phone browser view: exact clipboard contents, success/reset, failure and no phone overflow. No live link created or coins moved.
- [ ] Independent audit before publication; real signed-in link-panel retest remains outstanding.

## Optional sticky Markets table header (Bobby, Dec 4)
- [x] Add unchecked Sticky header control at the far right of the desktop markets table headings; enabled table scrolls inside a 65vh region with pinned headings, off restores ordinary page scrolling. Phones get the same control above the table.
- [x] Desktop and phone browser checks: headings stayed pinned while the table scrolled 500px, off restored static headings, no horizontal overflow. Preview build OK; no coins, approvals or member records changed.
- [ ] Independent audit before publication.

## Sortable Balances headings (Bobby, Dec 4)
- [x] Add reversible Coin, Balance, In trades, Available and Value sorting with direction arrows; preserve sticky header, filters and row actions; sort all filtered rows before pagination.
- [x] 17 focused tests pass; real linked-member headings checked in both directions, mixed alphabetical order, sticky header and phone layout verified; preview build OK. Auditor handoff prepared; no coins, approvals or member records changed.
- [ ] Independent audit before publication (blocked: third-party auditor).

## Optional sticky Balances header (Bobby, Dec 4)
- [x] Add unchecked Sticky header control at the far right of the desktop table headings; enabled table scrolls inside a 65vh region with pinned headings, off restores ordinary page scrolling. Phone coin list unchanged.
- [x] Signed-in disposable-account isolated empty-address view: 400px table scroll leaves headings at the same position; off restores static headings; phone layout inspected. Preview build OK; no member balances or sends changed.
- [ ] Independent audit before publication; real linked-member balance read-back not exercised.

## Ethereum minimum and missing-dollar-value opt-in (Bobby, Dec 4)
- [x] Lower shared Ethereum input minimum to $3 and update boundary tests and form wording.
- [x] Add explicit missing-dollar-value checkbox for direct Ethereum pool quotes/requests; never bypass live quote, minimum received, approvals, fees or spending limits.
- [x] 30 focused tests and preview build pass; live XAUt quote verified signed-in; isolated missing-value checkbox checked/un-checked and amount-reset verified. No coins or approvals sent.
- [x] Auditor cleared b0ef1d5 on security grounds; approved TQ1 stale Across test/guidance correction and full-suite validation completed above.
- [ ] Auditor confirmation of TQ1 correction and funded approved-swap retest (blocked: auditor and authorized funded test); no publication.

## Find my orders in the book (Mark via Bobby, Dec 4)
- [x] "My orders" toggle in the Order book header lights up every row holding one of my resting orders (flash, then a steady ring + "you" tag), widens the book so none sit off-screen, and says so when an order isn't on the book; each open order in Your orders gets a "find" jump.
- [x] Pure helpers in src/lib/order-book-mine.ts with tests; preview build OK.

## Unified admin Trading section (Bobby, Dec 4)
- [x] Group Orders & trades, Team issues and Lessons under Trading with shared subnav; preserve existing page addresses.
- [x] Add read-only Resolved issues from the existing 90-day lessons records, separating completed, called-off and refunded trades; no settlement or permission changes.
- [x] Four outcome tests pass; preview build OK; actual tabs/filter/search controls verified with isolated examples on desktop and phone; auditor handoff prepared.
- [ ] Independent audit and real unlocked-admin resolved-record read-back (blocked: auditor and admin authenticator unlock); no publication.

## Approved TI3 simultaneous trade recovery fix (Bobby, Dec 4)
- [x] Guard Staff Ask to finish and Call off by one durable per-trade token; atomically fence cleanup/transitions; prevent fresh fallback replacing live approvals; atomically check member finish callbacks against staff cleanup. Approved terms and notices unchanged.
- [x] 74 focused tests and full suite (2,115 pass, six pre-existing skips) pass; rollback-only database guard/callback assertions and server-only grants verified; preview build OK. Auditor handoff and ready-for-retest instructions prepared; no real member records or coins changed.
- [ ] Independent audit and funded unlocked-admin concurrent recovery retest (blocked: auditor and an authorized funded test); no publication.

## Approved PV1 privacy and OA1 wallet-disconnect fixes (Bobby, Dec 4)
- [x] Remove identifying member notes from current order-approval source; end the member's live approvals across replaced links only after an active link is actually revoked. Keep stale Telegram revokes harmless and same-wallet re-link approvals valid.
- [x] 63 focused tests pass (four new isolated server-path regressions), preview build OK, identifying notes absent from current order-approval source; auditor handoff prepared. Ready for controlled retest; no real wallet or message changes.
- [ ] Independent audit and controlled real wallet-disconnect retest (blocked: auditor and an authorized disposable wallet); no publication or member wallet changes during preparation.

## Fee addresses from Team issues (Bobby, Dec 4)
- [x] Paying-member names open the existing private member-address popup with current trading-pocket addresses and copy controls; Accounts reuses the same popup. No send or settlement changes.
- [x] Desktop/phone popup copy and ZCU search verified with example data; 28 existing tests pass, preview build OK. Real admin page correctly requires authenticator unlock; auditor handoff prepared.
- [ ] Independent audit and real unlocked-admin address read-back (blocked: auditor and admin authenticator unlock).

## Paid trading welcome kit — deferred (Bobby, Dec 4)
- [ ] Plan a credit-card-paid kit supplying a few dollars of TXC, ISK, ZCU, ETH on Base and other trading necessities. Do not build or activate yet; contents, prices, payment provider and fulfillment rules await Bobby's later decisions. Separate from the existing TXC welcome gift.

## Approved TI2 cleanup and restart notices (Bobby, Dec 4)
- [x] Close unused derived approval on failed trade restart; neutral previous-request message; Telegram restart notice after success, without age or open-order restrictions.
- [x] 87 focused tests pass (including five new recovery cases), preview build OK; auditor handoff prepared. Ready for controlled retest; no coins or real messages sent.
- [ ] Independent audit and funded recovery/Telegram verification (blocked: auditor and unlocked-admin funded run); do not publish.

## Remaining real bugs (Bobby, Dec 4)
- [x] Reviewed #26, #34, #44, #54, #56, #59, #60, #62 and #64; feature requests untouched. Fixed #56 popup lifecycle; 91 focused tests pass and browser close/retry + callback reproduction verified.
- [x] Saved one tester-visible reply on all nine reports and checked read-back: #26/#34/#56/#62 ready for retest, #60 verified from tester confirmation; #44/#54/#59/#64 remain investigating with specific member follow-up. No coins moved or sign-in protections changed.
- [x] Prepared the auditor handoff; real HME reauthentication and the reported DuckDuckGo failure remain unverified. No publication.
- [ ] Independent audit and #56 tester's real HME/PIN-setup retest (blocked: auditor and tester); #44 re-link, #54 completed 2FA setup, #59 correct authenticator retry and #64 native ZCU display confirmation await those members. Other open money/AI/fee reports remain in the bug register for the next batch.

## Friday Zoom passcode (Bobby, Dec 4)
- [x] Change the existing private class-meeting record to Bobby's new passcode; keep the meeting URL unchanged and no credential in source.
- [x] Verify database read-back, no passcode in app source, no signed-out join panel, and the signed-in class panel displays the new code. Data-only change; no application code or access rule changed.

## ISK and ZCU P2P sales (Stephanie via Bobby, Dec 4)
- [x] Add ISK and ZCU to P2P listing and marketplace coin choices, with native-pocket settlement and Seeds' own TSD-market reference prices.
- [x] Reuse the UTXO fee reserve and live EVM gas preflight before a P2P trade opens; focused tests and signed-in desktop form/public filters verified (live ISK and ZCU prices shown). No listing saved, funded sale or coin movement.
- [ ] Independent audit before publication (blocked: third-party auditor).

## On-demand wallet balance scan and homepage total (Bobby, Dec 4)
- [x] Let the team force a full balance scan from Admin → Settings: every linked wallet with no reading today, batches of 25 under the existing lease, then publish the homepage figure immediately instead of waiting for the daily window after 00:30 UTC.
- [x] Verify the figure reaches the homepage tile (it now reads $36,900 from the 22 wallets read so far), the scan listing and publish rules, and 8 snapshot tests pass; the button itself was not pressed because the admin console needs the owner's authenticator code.
- [ ] Independent audit before publication (blocked: third-party auditor).

## Live beta banner and full launch (Bobby, Dec 4)
- [x] Replace the demo notice with Beta Mode, live trading and the January 1, 2027 00:00 UTC countdown; update Coming Soon and its metadata without changing trading access.
- [x] Verify countdown boundaries and desktop/phone banner, Coming Soon and navigation; update contradictory launch help. Auditor handoff prepared; no trading permissions changed.
- [ ] Independent review before publication (blocked: third-party auditor).

## Friendly P2P errors (Bobby, Dec 4)
- [x] Replace raw validation JSON with clear, styled P2P messages and an inline listing-form alert that preserves entries.
- [x] Cover the reported missing-payment-instructions case, shared P2P pop-ups, tests and signed-in desktop/phone verification; no matching QA report found. Auditor handoff prepared.
- [ ] Independent audit before publication (blocked: third-party auditor).

## Market-order price protection Off (Bobby, Dec 3)
- [x] Add Off to the Trade market-order ticket with 2% default, explicit warning and server-supported finite book-derived approval terms; preserve funding, fees and one-tap rules. Help guide updated; swaps unchanged.
- [x] Verify buy/sell, quote-budget conversion, approval caps and signed-in desktop/phone confirmation controls; no real order placed or coins moved. Auditor handoff prepared.
- [ ] Independent audit, funded Off-order execution and publication (blocked: auditor review and owner-approved funded test).

## Across Ethereum ↔ Base connection (Bobby, Dec 3)
- [x] Prepare current Across v1 capability discovery and read-only quote integration in the existing Swap form; preserve existing route choices. No send/start function added.
- [x] Verify missing-access errors and retry on desktop/phone, response validation and Ethereum minimum tests (48 focused tests pass); auditor handoff prepared. No authenticated Across quote or funded execution verified.
- [ ] Enable one-tap funded execution and delivery tracking (blocked: Across developer access/API key, live contract/action verification, independent audit and funded test). Never sign unverified provider instructions.

## Swap errors and Ethereum → Base (Bobby, Dec 3)
- [x] Reproduce missing failure output; Base trading is paused on THORChain and not offered on Maya; Seeds' Uniswap connection is same-network only.
- [x] Show every failed route's reason, pair/network context, safe retry and next action; no money routing or send permissions changed.
- [x] Verify real provider failure/retry on desktop and phone, no overflow; 30 tests pass; QA #55 has a team note and ready_for_retest. Auditor handoff prepared; no bridge or send changes.

## Admin issues and interrupted trade sends (Bobby, Dec 3)
- [x] Add /admin/issues with live held/delayed trades, payment evidence, reasons, member contact and permanent review notes; gated by unlocked admin.
- [x] Verify existing TXC/ISK/LTC placement/fill reserves; extend live EVM preflight to keep full signing gas budget on native coins and tokens.
- [x] Commit signed transaction evidence before broadcast across pocket and legacy exchange sends, fence stale claims, preserve cumulative caps and leave recovery to exact-byte confirmation/resend.
- [x] Assess five held trades; restore three missing payment records after chain/raw-hash checks, confirm 1,000 TXC and 10 TXC; 0.17 TSD carrier awaits Omni validity. All five remain disputed, unpaid approvals were voided. No coins sent.
- [x] QA-0058 tester note and ready_for_retest added; reported member currently has no disputed trades. Auditor handoff and regression tests prepared.
- [ ] Unlocked-admin UI payment-check/note/contact read-back (blocked: Bobby's authenticator unlock; signed-in check correctly reached unlock screen).
- [ ] Finish five held payments (blocked: fresh payer authorization; ISK fee money; TSD Omni validation). No old voided approval is reset.
- [ ] Independent audit before publication and funded interruption/recovery tests (blocked: auditor and member-funded test).

## New-member TXC fee gift (Bobby, Dec 3)
- [x] Prepare 1 TXC welcome gifts from a dedicated Seeds fee wallet, with admin funding/status view and an off-by-default audit gate. No schedule activated.
- [x] Enforce once-per-member, known HME identity and TXC address gifts, live linked-address validation, serialized funding-wallet spending and permanent transaction evidence; privacy grants verified.
- [x] Desktop/phone isolated controls and mock budget save/read-back verified; real signed-in admin page requires owner's authenticator (not bypassed). Unauthorized gift callback returns 401.
- [ ] Fund the dedicated wallet, independent audit and real gift verification before automatic payments (blocked: secure wallet provisioning and funding; auditor). No coins sent during preparation.

## Admin member popup and contact (Bobby, Dec 3)
- [x] Keep member details and addresses within the screen, with search and copy controls; isolated desktop/phone example verified.
- [x] Add admin-confirmed email / Telegram messages through existing SES/Telegram services; retain requireAdmin, saved-recipient selection, actor/target claims, duplicate prevention and uncertain-delivery handling; 56 focused tests pass.
- [x] Confirm reported error is stored in My swaps and triggers member Telegram when settlement alerts are on (this member has them on); read/delivery receipt unavailable. Preview build OK; auditor handoff prepared.
- [ ] Real unlocked-admin contact/send/read-back verification (blocked: owner's authenticator unlock and an approved test message); no member message sent during testing. Independent review required before publication.

## One tap for anything → TXC/ISK/ZCU (Bobby, Dec 3)
- [x] BTC, DASH, LTC, DOGE, BCH, BNB and other THORChain/Maya coins → TXC/ISK/ZCU in one tap (coin → ETH → wrapped coin → 0% unwrap); live quotes checked, no coins sent
- [x] Pairs Seeds can't do (HYPE, TON, Base coins, unsendable coins) say plainly what to do instead
- [x] My swaps marks the step a stopped one-tap swap stopped at
- [ ] Selling TXC/ISK/ZCU back (wrap at 0% → Uniswap → TSD or any coin) — next build
- [ ] HYPE → TXC in one tap (Relay HYPE → ETH first) — after sell-back
- [ ] First real BTC/DASH → TXC swap by a tester; independent audit and publication (blocked: auditor)

## Swap available balance (Bobby, Dec 3)
- [x] Subtract the signed-in account's trade/order/pending-send commitments from Swap's available amount and Max; unknown checks expose no Max.
- [x] Verify existing server TSD guard with isolated tests; 27 focused tests pass, build OK; owner's signed-in Swap shows 1,948 TSD and Max fills 1,948, no coins sent.
- [ ] Independent review and publication (blocked: auditor); the screenshot's separate liquidity account was inspected read-only, not impersonated.

## Ignite Friday Zoom (Bobby, Dec 2)
- [x] Add Friday Zoom Link as a video-style join panel with passcode beneath; meeting credentials returned to signed-in confirmed Ignite registrants and Seeds admins (admin access added at Bobby's request).
- [x] 28 class/access tests pass; build OK. Signed-in owner sees the correct Zoom panel and passcode; signed-out page contains no meeting URL. Joining Zoom still needs the member's check; no seat or account was altered.

## Class registrants wallet export (Bobby, Dec 2)
- [x] Replace payout sheet with separate TSD/ETH text downloads: wallet,amount only, no header or personal details; keep confirmed-seat and current-list filtering.
- [x] Verify focused export tests: 22 pass; preview build OK. Signed-in browser reached the admin authenticator unlock, so actual downloads require Bobby's unlock; no gate bypassed.

## Ignite Day 2 recording (Bobby, Dec 2)
- [x] Add supplied StreamTXC Day 2 embed beside Day 1, keeping confirmed-class-registrant/admin access; signed-in embeds and PDF verified, signed-out has no recording; 23 tests pass. StreamTXC playback not verified in sandbox; independent review required before publishing.

- [x] One-tap TSD → ISK and TSD → ZCU built, switched off (turn on per coin after its bridge is fixed + audit)
- [x] ZCU switched on for testers (Dec 2)
- [ ] Switch on ISK (blocked: wISK fixes awaiting audit/publish; wISK signature must cover nonce, method, path — IS1)
- [x] All 102 confirmed class students made beta testers (Dec 2)

## Trade approval choice: PIN, Telegram tap or both (Bobby, Dec 1)
- [x] Members pick PIN / Telegram tap / both in Account → Security (email + 2FA stay required; withdrawals keep Telegram); "confirm it's you" to change
- [x] PIN set/changed only within 15 minutes of a wallet link; forgotten PIN = link again; 5 wrong tries → 1-hour lock; change/lock alerts by email + Telegram
- [x] PIN approval box on every page; database refuses approval until required PIN/tap given; testers only
- [ ] First real PIN-approved trade by a tester (needs Bobby or a tester to set a PIN after relinking)
- [x] Audit PA1–PA3 fixes: PIN needed to leave the PIN, 24-hour held "forgot PIN" reset with cancel link, "both" default after a first PIN
- [ ] Re-audit of PA1–PA3 fixes
- [ ] Ask HME Wallet whether re-linking needs the wallet's own unlock or recovery phrase
- [ ] Independent audit and publication (blocked: auditor)

## Ethereum swap minimum (Bobby, Dec 1)
- [x] Enforce $10 input value for every newly requested Ethereum route, including wrapped tokens and multi-step routes; no tester exemption; existing approved child steps retain their safeguards without reapplying the whole-swap minimum
- [x] Show minimum refusals on the Swap page; real signed-in ten-wTXC quote refused, 200-wTXC quote eligible; desktop/phone checked, no coins moved; 1,917 tests passed, six existing skips, zero failed; auditor handoff prepared
- [ ] Independent review and publication (blocked: auditor)

## Seeds PIN setup alternative (Bobby, Dec 1)
- [x] Explain PIN protection against an unlocked phone versus independent factor categories; do not dismiss the value of a separate Seeds PIN
- [x] Add optional PIN enrollment when Telegram is skipped during setup; identity-confirmed creation/replacement and private hashed storage only
- [x] Verify signed-in desktop/phone form, disabled-save/no-storage checks, real database permissions, mocked save/read-back and unchanged money gates; 92 focused tests passed, one privileged writer test skipped; auditor handoff prepared
- [x] Full regression suite: 1,909 passed, 6 skipped, zero failed
- [ ] Genuine post-intent identity-confirmed save/read-back (blocked: real member confirmation; temporary session cannot supply it; no protection bypass)
- [ ] PIN-based final trade execution and publication (blocked: independent review of the alternative approval security model; no existing send gate is relaxed by enrollment)

## Approved WR2 / WR3 audit follow-ups (Bobby, Dec 1)
- [x] Prevent duplicate first-step swaps with a partial unique database index (0136 applied and verified; rollback-only duplicate/different-parent/null-parent assertions passed)
- [x] Check ETH for the pool steps plus the final wTXC transfer before requesting approval; recheck before the first step starts
- [x] Full suite: 1,900 passed, 5 unrelated existing skips, zero failures; full mocked request shortfall/unreadable-balance refusals create no swap or approval; preview build OK; auditor note prepared
- [ ] Independent review of WR2/WR3 changes and publication (blocked: auditor); funded TSD → TXC test still needs owner approval; WR1 bridge response signing remains bridge-team coordination

## Wrapped coin routing for CMC volume (Bobby, Dec 1)
- [x] Prepare wTXC caller for both required signatures at its fixed live host; preserve wZCU signing and disable redirect following
- [ ] wTXC connection verification (blocked: matching WTXC_SECRET confirmation and audited bridge publication); no orders or transfers created
- [x] Update Seeds signing for the wZCU five-line HMAC protocol and preserve hold/refund response fields; no transfers enabled
- [ ] wZCU no-amount-limit configuration (Bobby's decision; blocked: bridge project must support explicit unlimited settings, zero currently means closed)
- [x] Seeds vs Uniswap price card on TXC/ISK/ZCU trade pages (display only, tested rules)
- [ ] Partner route built in wTXC/wISK/wZCU bridge projects (blocked: Bobby pastes instructions in each bridge chat; shared secret added)
- [x] One-tap TSD → TXC on the Swap page (TSD Bridge → Uniswap wTXC → wTXC bridge unwrap at 0%), testers only, tested rules + live quote
- [ ] TXC → TSD (sell) one-tap route and Trade-page routing when the pool wins by ≥1%
- [ ] First funded TSD → TXC run by Bobby (covers the unwrap test)
- [x] Staff test wrap: 100 TXC → wTXC paid (order 31acb029, payout 0xc60ba724…)
- [ ] Staff test unwrap watched through the burn (via the first TSD → TXC swap)
- [ ] Independent audit and publication

## Concurrent swap limits (Bobby, Nov 30)
- [x] Raise the global top-level swap cap and existing TSD/two-step/chained database caps from five to ten; preserve first-send and shared-pocket safety checks
- [x] Verify tenth/eleventh boundaries and unchanged protections: 58 tests pass, preview build OK, all three database ceilings are ten with server-only access; prepare auditor handoff
- [ ] Independent audit and publication (blocked: auditor clearance); no funded ten-swap flow exercised and no coins moved

## Gaige's interrupted TSD → AAVE swap (Bobby, Nov 30)
- [x] Trace the stalled $225 swap and next-swap blocker; independently verify no THORChain USDC deposit was broadcast
- [x] Close only the unbroadcast child and parent records, then verify Gaige has no remaining open-swap blocker across all seven swap types; no coins moved

## BNB and USDT on BNB Chain routes (Bobby, Nov 29)
- [x] Connect native BNB and pinned BNB Chain USDT to chain-aware THORChain sending; preserve tester, vault, memo, price, own-pocket/outside-approval and reservation checks; retain curated picker results during search
- [x] Focused tests and signed-in quotes checked: both coins ↔ TSD, both → BTC, BNB → USDT with PancakeSwap comparison; desktop/mobile checked; independent auditor handoff prepared
- [ ] Independent audit and small funded BNB/USDT sends (blocked: auditor clearance, owner funding/approval); not published
- [x] Bobby reports XMR test deposit 645760bcc08fd5d238ef7b8ab88b3592d8bb92f9ecb8efb98c5feab13b525df8 appears in his balance; withdrawal/P2P tests still pending

# Advertiser portal — draft review

## Phase 1
- [x] Private campaign invitations, advertiser drafts, scoped artwork uploads and actual placement previews
- [x] Marketing review, revisions, permission evidence and immutable audit trail
- [x] 48 focused Bun tests; expiry/revocation/wrong-account/direct-write checks; all five desktop/mobile images loaded with no phone overflow; auditor handoff
- [x] Full invite → save → PNG/JPG/WebP upload → submit → change request → resubmit → approve, with genuine TOTP verification on separate example reviewer
- [ ] Independent audit and Bobby approval; do not publish or accept this draft

## Phase 2 — deferred
- [ ] Capacity/conflict scheduling into existing live placements, own-campaign aggregate reports
- [ ] Internal quote/currency/billing/payment confirmation, activation/pause/cancellation; no checkout
- [ ] Hosting-runtime image decoder verification after independent review (local preview verified; nothing published)

<details><summary>Earlier Seeds work (unchanged)</summary>

# Roadmap

## Banner upload error visibility (Bobby, Nov 29)
- [x] Show upload failures beside the uploader, separate from save errors; include filename and actual dimensions for size mismatches
- [x] Supplied JPG passes browser normalization (600 × 600 static PNG, 499,780 bytes); wrong-size file reports filename and actual size; 9 existing tests pass, preview build OK
- [ ] Signed-in uploader visual/read-back check (blocked: owner's fresh authenticator unlock)
- [x] Independent review of c5a6890: cleared to publish with the banner feature

## Public-read privacy audit PR1–PR3 (Bobby approved, Nov 29)
- [x] Restrict public seller profile columns: payment details and saved replies stay server-only
- [x] Block anonymous order/trade identity reads; signed-in members read only their own rows, preserve deployed public price queries
- [x] Verify live anonymous denials, own-row isolation (owner reads 14 orders/5 trades, other-member queries return zero), public book and member Activity/P2P/markets; prepare auditor handoff
- [x] Independent re-review of 6646e83: PR1–PR3 closed, all readers checked, cleared to publish

## Ad banner uploads and creator specifications (Bobby, Nov 29)
- [x] Add admin-only upload, replace/remove artwork and previews for all five existing placements; preserve text-only ads
- [x] Add shared exact dimensions, ratios, limits and downloadable creator brief in Admin → Marketing → Ads and /about/ads
- [x] Verify creator download, all five image renderers and image normalization, phone layout, locked-admin upload refusal and unattached-image 404; 19 focused tests pass; prepare auditor handoff
- [ ] Complete admin upload/save/read-back (blocked: Bobby's fresh authenticator unlock; protection not bypassed)
- [x] Independent review of 6e4ee44 and c5a6890: cleared to publish; AD1 unattached-file cleanup, AD2 metadata/CRC limits and AD3 30-second cache recorded as non-blocking Info items
- [x] Publishing requested for privacy fixes, banner uploads and upload errors after independent clearance and a refreshed security scan; deployment completion is not yet confirmed

## Monero on P2P (Bobby, Nov 28)
- [x] Add XMR to marketplace filters and listing forms with native-Monero receive addresses and reference pricing
- [x] Connect XMR reservations, set-asides, cold-signed payout and the existing seller Telegram approval
- [x] Run focused tests, typecheck and signed-in UI checks; 1,766 tests pass and XMR appears with its live reference price
- [x] Independent review (cleared) and publishing of the XMR P2P support
- [ ] Funded P2P XMR sale test (blocked: owner funds; tester-only gate is live)

## Balances page: no button that doesn't work (Bobby, Nov 28)
- [x] Remove the Monero row's Swap link (Seeds has no XMR swap route) and make a row's Swap link appear only when the swap form can plan that pair
- [x] Stop offering actions a row's own screen would refuse: Zcash loses Deposit (one-way) and Withdraw (no signer); Monero keeps Deposit/Withdraw, loses Swap; the revoke note no longer dangles a swap phrase for a coin that can't swap
- [x] Publish the Balances action fix (independently reviewed and published)

## Bobby's personal Monero test (Nov 28)
- [ ] Explain recovery checks for Bobby's old Monero wallet and verify whether Seeds has an XMR buying route (old wallet check blocked: Bobby identifies wallet; never take recovery words or private keys)
- [x] Verify both gateways connected after Bobby's confirmed /tmp and /var/tmp RAM checks; signed-in XMR deposit page shows watch wallet pending, no balance read yet
- [x] Reproduce wrong secp256k1 XMR ownership check before wallet creation, fix both shared-key callers with Monero's two-public-key address helper, run 1,753 tests; existing job creates Bobby's view-only wallet and his signed-in deposit address reads back
- [ ] Finish first historical scan and verify balance (blocked: ready wallet restore height 0, refresh timed out; no balance recorded and no deposit instructed)
- [x] Verify no Seeds XMR buying route exists in current swap integrations; ask Bobby which old wallet/device held his XMR, never accept secret recovery material
- [ ] Small owner-funded deposit and ten-block unlock (blocked: Bobby's outside XMR and transfer)
- [ ] Small withdrawal with normal email, 2FA and Telegram approvals (blocked: owner funds and destination; auditor has cleared the code)

## Approved MG1 / EG1 audit safeguards (Bobby, Nov 28)
- [x] Prepare corrected private RAM-only Monero proxy mounts for /tmp and /var/tmp with PrivateTmp=false; prior PrivateTmp=true masked both hosts' intended RAM mount with ext4 (Bobby's Nov 28 evidence); revised blocks require exact mount and writability checks
- [x] Require the full ten-minute Sui epoch-start margin before a missing expired send can fail; invalid epoch timing keeps waiting
- [x] Run focused regression tests and prepare auditor handoff; 1,750 Bun tests and 21 Python tooling tests pass, preview build OK
- [x] Bobby applied corrected commands on both hosts; both /tmp and /var/tmp verified private writable RAM, and both gateways answered authenticated get_version after restart (18:34 UTC)
- [x] Independent review and publishing of the MG1/EG1 safeguards
- [ ] Small Monero deposit/withdrawal test (blocked: owner-approved funds)

## QA-0018 AI basket start failure (Bobby, Nov 27)
- [x] Trace the approved five-buy basket to the interrupted-start fallback with no recorded swap; the exact request interruption was not retained in logs
- [x] Save swap + move link atomically, remove duplicated quote/balance work, retain explicit refusals, and add fresh-confirmation retry only for fully unstarted days; 1,744 tests, rollback-only database assertions and signed-in desktop/mobile retry read-back pass; temporary test basket removed; auditor handoff prepared
- [ ] Funded retry and publish (blocked: owner approval and independent review)

## Influencer and community page (Bobby, Nov 26)
- [x] Build /influencers with honest benefits/trade-offs, existing affiliate link access and individually agreed rewards
- [x] Clearly distinguish live AI/referral tools from planned competitions and cryptoU.ai teaching; propose welcome sessions, transparent strategy reviews, office hours and creator kits without invented payouts
- [x] Add navigation; signed-out desktop/mobile have no overflow or runtime errors; owner's real invite copied and referral results opened; 33 existing referral/return-path tests pass; auditor note prepared
- [ ] Publish influencer page (blocked: independent review)

## Completed TON payment still counted open (Bobby, Nov 26)
- [x] Trace the count to the 12 USDT TONAPI invoice; confirmed recipient jetton delivery, not a new withdrawal
- [x] Verify representation-independent signed-message proof for native TON and USD₮; 1,736 tests pass, build OK; exact already-paid row corrected and signed-in Activity shows Confirmed / zero in progress; auditor handoff prepared
- [ ] Publish confirmation correction (blocked: independent audit)

## Monero host addresses and secure connection (Bobby, Nov 26)
- [x] Bobby chose the addresses: EC2 watch node = node-xmr.honest.money (it runs monerod), DigitalOcean signer = sign-xmr.honest.money
- [x] Add certificate and install paste blocks to the emitter, syntax-tested with no stderr, carrying the real host names and certificate paths; 18 tooling tests pass
- [x] Bobby points both DNS names at the two hosts' public addresses and opens port 80 for certificate issuance (verified 21:31 UTC: node-xmr -> 54.156.195.149, sign-xmr -> 68.183.163.101; port 80 answers HTTP 200 on both; 18081/18088/18089 not publicly reachable; 443 still closed, which is expected before the install block)
- [x] Certificates (expire 2027-02-24, auto-renew) and install blocks done on both hosts; Bobby saved both URLs/tokens to secrets, MONERO_WALLET_FILE_SECRET generated; both hosts refuse calls without the token (403)
- [ ] Confirm EC2 sync finished, then verify both hosts with the saved tokens before any wallet key is loaded (blocked: EC2 sync)

## Monero paste-install correction (Bobby, Nov 26)
- [x] Bobby confirmed continue original EC2 watcher + separate DigitalOcean signer now (21:07 UTC); any shared Bridge signer integration deferred, no security architecture change
- [x] DigitalOcean signer binaries installed; no blockchain sync started there (Bobby confirmed 21:14 UTC)
- [ ] Confirm EC2 corrected installer/sync status (blocked: operator terminal result)
- [ ] Configure trusted HTTPS on both hosts and connect project secrets (blocked: actual host addresses/certificates and operator-generated credentials; never in chat)
- [x] Diagnose uploaded terminal transcript: outer closing delimiter joined the last command, so bash waited for more input; no installation started
- [x] Add shared paste-block emitter and parser regression tests for watch and signer without running installer commands
- [x] Check the other Monero paste flow, direct installers, saved bundle and scheduled watch job for the same problem; preserve existing records/settings and host protections
- [x] Deliver corrected v2 paste commands with Ctrl+C recovery instruction; all three displayed command blocks parse without warnings, 8 tooling tests pass; owner runs on EC2/DO

## TON and TRON deposit access (Bobby, Nov 26)
- [x] Allow USDT-TRON deposits for members already cleared by its existing authenticated sender; no public withdrawal/stage or protection changes
- [x] Check deposit eligibility per network rather than reuse the selected network's blocker; unknown checks stay closed
- [x] Verify signed-in TON/native TRX and both USDT networks; 1,730 tests pass, build OK, auditor note prepared
- [ ] Publish deposit change (blocked: independent review)

## Remaining coin withdrawals (Bobby, Nov 26)
- [x] Open XLM/TON/SUI and USD₮ on TON to eligible members in code after Bobby's live-test confirmation; existing approvals, fee checks and link protection remain
- [x] Add Ethereum wTXC/wISK/wZCU deposits/withdrawals with pinned contracts and protected ERC-20 sender; Balances Swap links keep the correct token prefilled
- [x] Prepare EC2 watch-sync and DigitalOcean offline-signer paste commands plus authenticated wallet deployment bundle; official v0.18.5.4 hash verified
- [ ] Monero live activation (blocked: Bobby provisions hosts, TLS and secrets; full sync, deployment audit and small owner-approved send)
- [ ] Zcash transparent withdrawals (blocked: no qualified current-format signer; BitGo ZIP-244 package isolated runtime probe does not start under current bundle/import setup, no Zcash RPC provider validated). No new dependency or ZEC money path activated
- [x] Verify changed paths and deliver auditor handoff: 1,726 Bun tests + 5 proxy tests; signed-in withdrawal forms and three Balances → Swap links checked
- [ ] Publish widened withdrawals and accept Monero deployments only after independent review (blocked: auditor)

## TON reference value (Bobby, Nov 25)
- [x] Correct TON identity in the shared reference price feed and verify the signed-in balance value (254.71915799 TON, $243.69 during verification)
- [x] Check all price consumers for the same mismatch without changing settled history, permissions or settings (coverage and source/deployed limitations in auditor note)
- [x] Correct the Swap form's missing native-TON dollar estimate and verify it on screen (50 TON ≈ $47.98 during verification)
- [x] Tests and auditor handoff (1,698 tests pass)
- [ ] Publish TON value correction (blocked: independent auditor review)

## Existing launch work

- [x] XLM/TON/SUI audit fixes ES1–ES6 + HF1: safe destinations, signed expiry evidence, fees, prices, keyed TON reads and exact confirmation evidence; enabled testers only (Bobby approved Nov 25); public-provider and TON first-deployment exceptions documented
- [ ] Funded XLM/TON/SUI live sends and public release (blocked: owner-approved funds/taps and auditor re-check)

- [x] HC1: reserve_swap_send verifies a chained leg's parent (exists, member's own, approved) in SQL + sendSwapFromPocketUnlocked (commit f5fa587, Nov 25)
- [x] HC2: own-pocket swaps stay tap-free (Bobby, Nov 25) — Swap page wording no longer promises a tap on every swap (commit f5fa587)
- [ ] Q1: HME sign-in ticket shared-secret HMAC → asymmetric signing needs Honest.Money to build their half (blocked: HME team; offer Bobby a handoff draft)

- [x] Auditor order-book review R1: trade Telegram tap shows buy/sell, price, what you get + far-from-market warning; approval locks the price (Bobby, Nov 22)
- [x] R2: 3 payer-fault failed matches in 24h pauses placing orders; admins can clear (Bobby, Nov 22)
- [x] R3: short cache on the Place-order balance check; fill-time check stays live (Bobby, Nov 22)
- [x] R4: trades print on the public price list only once the first payment is sent (Bobby, Nov 22)
- [x] Save the AWS alarm topic as SEEDS_ALARM_SNS_TOPIC_ARN (value only in settings) so key-unlock alarms reach Telegram (Bobby, Nov 22)
- [x] AWS alarm HTTPS subscription confirmed; test alarm + all-clear reached Seeds (Nov 22)
- [x] Auditor re-check of R1–R4: all correct (Nov 22)
- [x] R1 follow-up: trade tap compares to an outside price first (CoinMarketCap/CoinGecko, TSD = $1), Seeds book second; ISK/ZCU say "check this price yourself" (Bobby, Nov 22)
- [x] Alarm page: alarm topic out of the task list + per-connection limit on /api/public/aws-alarm (Bobby, Nov 22)
- [ ] Auditor review of the R1 follow-up + alarm limit (blocked: auditor)
- [ ] Seeds Lend review by the auditor before publishing (blocked: auditor)
- [x] No daily dollar limit on trades for members without two-factor (Bobby: "No limit", Nov 22)

- [x] Coins in open orders / trades / P2P sales show as "In trades" (Balances, Withdraw, order ticket) and can't be withdrawn, swapped, lent or promised twice; coins moved out another way auto-cancel the newest uncovered orders with a Telegram + email notice (Bobby, Nov 22)
- [ ] Auditor review of set-asides + the order watch — Bobby picked this as the next review (blocked: auditor)

- [x] Order book: Place order refuses members who can't pay; after a failed match only the side that couldn't pay loses its order; dead orders + 7 stuck old matches cleared; cancelled matches off the tape (Bobby, Nov 22)
- [x] Exchange trades need only the Telegram tap, not two-factor before the link (Bobby, Nov 22)
- [ ] First real exchange trade between Bobby's two ready accounts, small amount (blocked: Bobby funds the buying pocket with a little TSD and taps Approve)
- [ ] Auditor review of the order-book readiness change + trade 2FA rule (blocked: auditor)

- [x] "Use HME Vault" button on the sign-in page next to coin / other wallet, opening straight into the Vault sign-in (Bobby, Nov 22)
- [ ] Seeds Key page opens its Vault scan directly for ?kind=vault (blocked: paste the prompt into the Seeds Key project)

- [x] Seeds Lend (/loans, unlinked): P2P lending with lockbox-held collateral, offers + requests, back-and-forth terms, loan room, health watch, liquidation/default split; no Seeds cut, fee only on liquidation/default (Bobby, Nov 22)
- [ ] Limited beta access for /loans (blocked: Bobby sets it up later)
- [ ] Schedule the 5-minute loan watcher after publishing (blocked: publish + auditor)
- [ ] Auditor review of Seeds Lend before any real loan (blocked: auditor)
- [ ] First real loan between two beta testers, small amount (blocked: auditor review + two testers with TXC)
- [ ] Confirm the 3% liquidation/default fee and the 75% warning / 85% liquidation lines (blocked: Bobby; agent-chosen)

- [x] QA auditor Q1: screenshots auto-black-out codes, QR codes, addresses, balances (Bobby: yes, Nov 22)
- [x] QA auditor Q1b: no "Screenshot this page" on coin sign-in, Security, Withdraw (Bobby: yes, Nov 22)
- [x] QA auditor Q2: refuse uploads if the attachments storage ever turns public (Bobby: yes, Nov 22)
- [x] QA auditor Q3: hide assignee from testers (Bobby: yes, Nov 22)
- [x] Seeds' own error log for unreported browser errors: scrubbed, IP-capped, Telegram heads-up for new errors, tab in Admin → Bugs; no Sentry (Bobby: own log, Nov 22)
- [ ] Auditor review of the QA follow-ups + error log (blocked: auditor)
- [ ] Fix the page-mismatch error on /swap that the new error log caught (blocked: Bobby's go-ahead)

- [x] Activity page (/activity, /trades forwards): action-needed strip, tabs for open orders, order history, trades, swaps, P2P, deposits, withdrawals, Seeds AI, plus All activity with filters + CSV (Bobby, Nov 22)
- [x] Deposit history: record each new deposit from now on + fill in past deposits from TXC, ISK and Ethereum-style networks (Bobby: "Both", Nov 22)
- [x] One Swap page for every coin: THORChain/Maya, Uniswap/PancakeSwap/PulseX and TSD in one form, Seeds picks the best route; old Any-coin address forwards (Nov 22)
- [x] Two-step swaps done automatically under one Telegram tap (e.g. PEPE on Ethereum → Bitcoin, Bitcoin → a Base token); stops safely with the in-between coin in the pocket if the price moves (Nov 22)
- [x] Auditor review of two-step swaps (Nov 22): T1 fixed (sends tagged per swap), T4 fixed (only coins that arrived), T2 skipped + tester-only test; overlapping swaps stay allowed
- [ ] Auditor re-check of the T1/T4 fixes (blocked: auditor)
- [ ] First real two-step swap, small amount, by a beta tester (blocked: auditor review + a tester's Telegram tap)

- [x] /admin/marketing panel: one home for coin recruiting, ads and coin videos; old /admin/ads and /admin/videos addresses forward there (Nov 21)
- [x] Admin → Marketing → Coin recruiting: find coin teams on CoinMarketCap (mid-size, newest, MEXC/LBank/XT/Gate/BingX) or a pasted list (BitMart), score 0–100 with reasons, pipeline stages, AI-drafted outreach a person approves and sends, 1,000-paid-listings goal tracker (Nov 21)
- [ ] Paste the BitMart stranded-coin list into Admin → Recruiting (blocked: someone gathers the list)
- [ ] "Who sent you?" on /list + finder payouts for the 20% finder's fee (blocked: Bobby confirms the finder's-fee program)
- [x] Ad spots (ecosystem + Seeds-listed coins only): homepage spotlight, markets sponsored row, coin-page side card, sponsored news story, slim coin banner + Admin → Ads with view/click counts + /about/ads (Nov 21)
- [ ] First real ad booked in Admin → Ads, and ad prices per spot (blocked: Bobby's prices and advertisers)
- [x] Coin market pages, CoinMarketCap-style: recent THORChain trades, cost by trade size, my swaps & orders, global market data, links, other exchanges, news, team-picked videos (Admin → Coin videos) (Nov 20)
- [ ] Add the first expert videos in Admin → Coin videos (blocked: Bobby's team picks them)
- [x] Audit #3 follow-up 2: EVM double-check before freezing (two servers + receipt re-check), 5-min resend backoff, 1-min retry after a TXC/ISK index-check failure (Nov 20)
- [ ] Live test #4 before publishing: low-fee Base first payment dropped → watcher resends, no freeze (blocked: real funded test)
- [x] Homepage "Seeds Genesis" hero from Cory: video plays once then rests on the final tree, phones get the still, new headline/buttons (Nov 20)
- [x] Studio36 homepage concept rebuilt as the homepage with live numbers; previous homepage kept at /home2 (Dec 17; not published)
- [x] SEEDS coin waitlist on the homepage: explicit coin-only consent, private stored emails, paged Admin → Communication → Email list, coin-only sends and signed unsubscribe; no order or payment (Dec 17).
- [ ] Independent review and publication of the Studio36 homepage and SEEDS coin waitlist (auditor clearance required).
- [ ] Higher-resolution Genesis master for big screens (blocked: Cory's team supplies a 1920px+ export)
- [x] /admin/settings withdrawal levels: low limits for new members, automatic step-ups from history, per-member set level / pause with notes, logged (Nov 18)
- [ ] Confirm the starting withdrawal levels (blocked: Bobby's numbers)
- [x] Two-factor sign-in (authenticator app) in Account → Security; required for withdrawal levels 2+; code on every withdrawal; admin reset with own code + note (Nov 18)
- [x] Admins must use Seeds two-factor: console locked until set up, code every 12 hours, enforced on every admin action (Nov 18)
- [ ] Bobby to confirm the 12-hour admin unlock window (agent-chosen)
- [ ] Bobby to set up two-factor at /admin in the preview before publishing, so admins aren't locked out (blocked: needs Bobby's real sign-in + phone)
- [ ] Two-factor: first real setup on a real Honest.Money sign-in (blocked: Bobby tries it; test sign-ins can't enroll)

- [x] Cross-chain swaps: THORChain routes for BTC, ETH, LTC, DOGE, BCH, XRP, SOL, ZEC, BNB, TRX (+ USDC/USDT on Ethereum) — live quotes, safety checks, /swap page
- [x] Cross-chain swaps: every live THORChain + Maya pool (46 coins, 17 networks) quotable on /swap with per-protocol memo shortcodes
- [x] Cross-chain swaps: add Maya Protocol as second route with best-price comparison (send-ready since Nov 19 via Liquify's Maya server)
- [x] Multichain pockets: Seeds-side keys/addresses/balances/signing for DOGE, BCH, XRP, TRX, SOL (+ ZEC addresses/balances); HME link accepts optional pockets
- [ ] HME Wallet extra pocket keys: built and audited on HME's side, not published; members must re-link from Seeds to share them (blocked: HME publish)
- [ ] HME Wallet revoke: sweeps TXC before TSD/tokens, leaving TSD with no TXC for fees — ask HME to move tokens first (blocked: HME team)
- [x] DASH/ATOM/RUNE/ADA/XMR accepted in HME links (Nov 18, at HME's request): keys checked, addresses + balances (not XMR), deposits stay closed; ADA = Icarus, XMR = Trezor method, both pinned to outside vectors + HME's own code
- [ ] ATOM/RUNE signers, then open deposits/swaps (ATOM on THORChain) (blocked: not built); DASH and ADA signers, deposits, withdrawals and Maya swaps are built
- [ ] DASH status (checked Dec 23): addresses, balances, deposits, arriving note, Seeds withdrawals and Maya swaps built and test-covered; no real DASH swap or withdrawal has run yet. Maya itself has DASH trading and DASH payouts halted (pool suspended, last DASH swap there Dec 18), so no DASH swap can start until Maya reopens. Not built: DASH/TSD order-book market, DASH on P2P, DASH in Seeds AI plans, DASH in the signed-payment record (SI5). Bobby approved DASH/TSD after the payment fix (Dec 23); waits on payment repair clearance before changing settlement.
- [ ] Monero: no THORChain or Maya pool exists, and reading a balance needs a view-key scan server — keys are stored only (blocked: no swap route anywhere Seeds uses)
- [x] HME Wallet: re-link on the same pocket replaces the old record; revoking a stale record leaves the live pocket alone (HME confirmed + tested, Nov 18)
- [ ] Joint HME Wallet test: 5→16 coins on same pocket, one active link, old 5-coin build refused, wallet revoke hits the active link (blocked: HME publishes their update)
- [x] Warn members HME Wallet can't hold DOGE/BCH/ZEC/XRP/TRX/SOL: swap back to TSD before revoking (Profile, revoke dialog, swap page, Telegram, revoke email); TSD swaps never buy a coin Seeds can't sell back
- [ ] Zcash v5 (ZIP-244) signing
- [x] Per-coin "send out" for the new coins before taking deposits (HME Wallet can't move them) — Nov 20, Seeds withdrawals
- [x] Cross-chain swaps: Seeds fee — Bobby chose no fee for now (no THORName needed)
- [x] Cross-chain swaps: send step built for BTC, LTC, ETH + Ethereum tokens, DOGE, BCH, XRP, TRX, SOL (THORChain, instant-access pockets, admin-only pilot, $250/swap, $1,000/day)
- [ ] Swap pilot: first small real swap per coin (blocked: Bobby funds his pocket and presses Send)
- [x] Swap gas: Bobby keeps the current TSD route (TSD -> TSD Bridge -> USDC in own pocket -> THORChain) and funds ETH himself; no in-house Seeds USDC swap. /swap now shows the ETH the fee needs and won't start a swap the pocket can't pay for (Nov 19)
- [ ] Seeds shared gas wallet: needs its own AWS KMS key (SEEDS_GAS_KMS_KEY_ETH) before Seeds can pay members' Ethereum fees; until then every pocket pays its own fee, and Admin -> Settings shows why (blocked: KMS key not created)
- [ ] Swap pilot: open to members + confirm limits (blocked: Bobby's limits choice, attorney/auditor sign-off)
- [ ] DOGE/BCH/XRP/TRX/SOL sending: no member has linked those keys yet (needs a seed-based pocket or HME Wallet support)

- [x] Import the supplied 21-page brand guidelines faithfully at /brand, with original PDF access and desktop/mobile verification

- [x] Update HME SSO, profile sync and events to HME_ECOSYSTEM; confirmed all 11 existing UUIDs with HME, tested profile receiver, activity reporting and site restrictions
- [x] Back up all 9 pre-HME accounts; delete the 4 test accounts; email-confirmed merge for the 5 real ones on first HME sign-in
- [ ] Complete real HME SSO sign-in after publishing the credential cutover (requires Bobby's HME email-code sign-in; popup and ticket-validation tests passed)

- [x] Merge profile and wallet around required HME Wallet linking; consolidate settings and remove legacy vault onboarding from the account experience
- [ ] Activate linked-pocket exchange/P2P settlement and wallet-approval transactions before enabling HME-only live trading (separate settlement integration)
  - [x] Exchange + P2P read the member's HME pocket (instant-access link) instead of old authorizations (Nov 18)
  - [x] Every send from a pocket waits for the owner's Telegram tap (built as the safe default; Bobby to confirm vs. "only above a limit")
  - [x] Same two-factor rule as withdrawals: two-factor on before the wallet link (built as default; Bobby to confirm)
  - [x] Unanswered/declined approvals cancel the trade; nothing is sent (15-minute window, swept every minute)
  - [ ] First real pocket-paid P2P release and exchange trade, small amounts (blocked: Bobby turns on two-factor, re-links, then tries one)
  - [x] P2P release decision: seller approval remains normal; one-admin emergency release only after a recorded Seeds system error (Bobby, Dec 16; implementation below)
  - [ ] Approve-each-trade (HME Wallet) links: sending from HME Wallet itself (blocked: HME Wallet signing flow not built)

- [x] Admin console (/admin) — accounts, totals, open trades/orders
- [x] Grant admin role to operator accounts
- [x] Trim markets to TSD pairs only (dropped USDC_TXC, TXC_USDT)
- [x] BTC wrap/unwrap desk — Seeds client built; issuer live on TSD Swap side
- [x] Issuer launched wBTC #43 / wLTC #44 / wETH #45 on Omni — registered in chain registry
- [x] Generalize Omni settlement to any property (TSD + wrapped assets)
- [x] Add BTC/TSD and ETH/TSD markets (wrapped under the hood, shown as native)
- [x] Unwrap flow: send user's wrapped asset to issuer deposit address
- [x] Consolidate wallet balance rows — one row per asset across EVM networks
- [ ] Issuer-side go-live checklist (on TSD Swap): flip Live per asset, fund BTC/LTC vaults for unwrap liquidity
- [x] BTC listed in wallet balances with wrap-deposit flow (WRAP_ISSUER_API_KEY fixed by user)
- [x] Removed Withdraw column from spot balances (reads as custodial); withdrawal history panel retained
- [x] "Locked (trading)" column: balance sitting in the authorized trading branch per asset
- [x] Nav: dropped Admin link, ABOUT/PROOF uppercase
- [x] P2P marketplace (/p2p): seller profiles, verified-fund offers, trade room + chat, feedback, ranking, community jury + admin rulings
- [x] P2P: Telegram alerts (new buyer, paid, released, cancelled, expired, flagged, disputes, chat, uploads)
- [x] P2P: receipt / screenshot uploads in trade chat (private, 8 MB, images + PDF)
- [x] P2P: market-following prices (market ± margin, CMC feed, TSD = $1)
- [x] Exchange Telegram alerts: order fills, settlement failures, settled trades, sign-ins, deposits (wallet-page sweep), expiring authorizations
- [ ] Admin report/queue UI for P2P user reports (APIs exist, no page yet)
- [x] Authorization copy on /wallet + /account: branch 1106, HME Wallet link modes (verified in preview)
- [ ] /how-it-works + homepage still pitch only the capped/expiring vault model — add the HME Wallet link (instant-until-revoked / approve-every-trade)

- [x] Branded emails via AWS SES: welcome, trade confirmation, P2P order, "you changed X", weekly update; profile email switches; one-click unsubscribe
- [ ] Weekly email schedule (Mondays) — scheduling tool unavailable this session; set up after publish
- [ ] Email footer postal address (CAN-SPAM) — needs Bobby's business mailing address

- [x] /account rebuilt as exchange-style profile: tabs for overview, balances (spot/deposit/withdraw for every supported coin + network), profile, security, alerts, API keys, AI strategies (view/edit/pause/end), referrals; /api quick start, signing examples, recipes, troubleshooting
- [ ] Seeds-signed withdrawals to outside addresses for other coins — PulseChain only so far (Bobby chose it Nov 18); others still swap to TSD first (blocked: Bobby's decision + auditor review)
- [x] /ai: shares start even, editable in a popup (blank coins split what's left); THOR added (10 coins)
- [ ] /ai more coins: BNB, AVAX (needs BNB Chain/Avalanche sending), ATOM (Cosmos signer), ZEC (v5 signer), Maya coins ADA/DASH/RUNE (2nd Maya server = Liquify's public node; DASH halted on Maya Dec 23) (blocked: Bobby picks which to build)
- [ ] AI basket builder: AI writes a member-approved rulebook, fixed engine executes it (concept in docs/ai-basket-strategy-concept.md; blocked: Bobby's detailed spec + linked-pocket settlement)
- [x] /register Peer Pay: 7-day copy/email link, payer signs in with Honest.Money, registrant can cancel, no discount
- [ ] Peer Pay: full friend-pays test with a second Honest.Money account (blocked: Bobby picks a test account)

- [x] Ignite confirmation page after payment: thanks, seat reserved, HME referral link (existing members), seats left, check email, connection info coming
- [x] Ignite: find out why NectarPay never notified Seeds of Bobby's paid invoice; add a server-side payment re-check so a missed notice can't strand a paid seat
- [ ] Ignite: "connection info" email for confirmed seats (blocked: Bobby supplies the class link/details)
- [x] Ignite: "A letter from Bobby" at the bottom of /register (from Week 138 call) + class overview write-up
- [x] Site-wide rebrand to /brand guidelines (logo, colors, Manrope, buttons, favicon), /register first
- [ ] Brand: SVG logo masters + .ico/PWA icons (blocked: designer supplies vector files)
- [ ] Ignite letter: Bobby confirms $1,000/seat match + 10/10/10/20 split, contest rules/prizes, "free for miners", basket-builder timing (blocked: Bobby/counsel)
- [x] NectarPay: explained the missed notice (follow-up work cut off, never retried); they now save + retry; Seeds re-runs repeated confirmations
- [ ] NectarPay: confirm each retry is re-signed with a fresh timestamp (blocked: NectarPay team)

## TSD <-> THORChain route (one step for members)
- [x] Route model chosen: go through TSD Bridge (single issuer) for TSD<->USDC, Seeds runs the THORChain leg; coins pass only through the member's own pockets
- [x] Seeds' TSD Bridge key works with cash-out access; live: 0% fee both ways, 10–100,000 TSD per order
- [x] Built: "Pay with TSD" on /swap (buy any THORChain coin with TSD, sell back to TSD), resumable step engine, every-minute job, progress tracker, price-moved pause, tests
- [ ] Seeds gas wallet: Bobby creates one more AWS KMS key (SEEDS_GAS_KMS_KEY_ETH) and funds its address with a little ETH (blocked: Bobby) — until then members need ETH in their EVM pocket
- [ ] First real $10–50 test each way (blocked: Bobby, pilot admin-only)
- [ ] Ask TSD Bridge: pay USDC straight into THORChain (router deposit with our memo) and credit THORChain payouts to mint addresses — removes the gas step (blocked: TSD Bridge team)
- [ ] Auditor review of TSD routes before opening to members (blocked: auditor)
- [ ] View-only THORChain order book on market pages (waiting on Bobby's go-ahead)
- [x] Primary markets from THORChain (Nov 19): /markets with 12 coin/TSD markets (BTC, ETH first), /markets/{coin}-tsd candlestick charts (15m/1H/4H/1D/1W, TSD = $1), THORChain chart on BTC/ETH/LTC order books, homepage + header/footer point to /markets

## Locked trading balance (2-of-2 + 30-day refund, TXC/ISK)
- [x] Lock rules: script, address, Seeds key derivation, BIP143 signing, refund path, lock strength (src/lib/lock/, tested against live node)
- [x] Spec for HME Wallet + auditor (docs/locked-trading-balance-spec.md)
- [ ] HME Wallet: recognise/sign lock inputs, save lock description, offline "Recover locked funds" (blocked: HME team)
- [x] Auditor design review: all conditions encoded (P2SH default, deposit depth, never-sign-twice ledger, sweep-all, fee reserve, Omni decode, no RBF, pair settlement)
- [x] Real test on TXC: P2SH deposit + co-signed send + never-sign-twice all pass; P2WSH proven unusable for tokens (Omni ignores it) -> P2SH only
- [ ] Live test: member-only refund from the P2SH lock (waits for the 20-block test timer)
- [x] KMS signer code (src/lib/lock/kms.server.ts) + setup instructions for Bobby
- [ ] Connect AWS KMS keys and run kms-check (blocked: Bobby creates the two keys + signing user, then enters 5 settings)
- [x] HME Wallet hand-off doc for lock signing/recovery (P2SH only)
- [ ] HME Wallet: P2SH lock inputs need nonWitnessUtxo support in their signer (blocked: HME team)
- [x] Attorney briefing incl. trade-type comparison
- [ ] Legal answers on custody wording, licensing, P2P, Ignite deposit promise (blocked: counsel)
- [ ] Wire lock into settlement: lock/refresh/unlock flows, instant settle only while strong (blocked: HME Wallet + real test + auditor)

## Seeds AI (/ai) — absorbing Crypto Fortune Teller
- [x] Phase 1: price history (daily download) for coins Seeds can buy, 10 theory tests per coin, plan tester incl. fixed basket (e.g. BTC/ETH/LTC), /ai + /ai/coin/$id, /admin/ai (coin list, data health, refresh) on normal admin sign-in
- [x] Phase 2: "Lock it in" — plans saved to the member's account (TSD amount, coins, rules); daily server-side check + Telegram "Based on your plan we should… " message with a review link
- [ ] Phase 3: EXECUTE — member's TSD → USDC via TSD Bridge cash-out API (Seeds key already has cash-out access) → THORChain buys into the member's own pocket addresses; gas top-up design; one-tap Telegram confirm below an admin-set dollar limit, bigger moves open Seeds (blocked: build + real small test + auditor review)
- [ ] Phase 4: more coins — Ethereum tokens like SHIB need a DEX route (THORChain/Maya don't list them); DOGE/BCH/XRP/SOL/TRX buyable once members link those keys (HME handoff list)

- [x] HEX + PulseChain (Nov 18): PulseChain network (PLS, pHEX) and HEX on Ethereum in balances/deposits; PLS/TSD, HEX/TSD, pHEX/TSD markets; PLS/HEX/pHEX on P2P; Seeds AI tester (1 year of CoinGecko history); live prices from CoinGecko/DexScreener
- [x] Seeds-signed PulseChain withdrawals (HME Wallet can't send there): 24-hour cancelable hold, $250 each / $1,000 a day, email + Telegram on every step, admin-only pilot
- [ ] PulseChain withdrawal pilot: first small real PLS and pHEX withdrawal (blocked: Bobby funds his pocket with a little PLS/pHEX and asks for one)
- [ ] PulseChain withdrawals open to members + deposits open for them (blocked: pilot result, auditor sign-off)
- [ ] Seeds AI buying PLS/HEX/pHEX through their TSD markets depends on sellers on the book (blocked: AI execution not built; linked-pocket market settlement not connected)
- [x] Seeds AI "Find my playbook": tries 231 rule combos, ranks on older history only, fresh-data held-up/faded check, optional AI write-up (signed-in, 10/day)

- [x] Admin: /admin sub-nav (account-style) + /admin/users to give or remove admin access (HME members only, can't remove yourself or the last admin, history + email notice)
- [x] Admin: /admin/ignite — registrants per class, searchable + sortable table, email a registrant, re-send payment link
- [x] Homepage Ignite popup (flyer style) driving to /ignite; /register and /register/confirmed 301 to /ignite
- [x] New-member setup guide (/welcome): first account visit, skippable, resumes where left off, reopen from Account → Overview (Nov 18)
- [ ] Bobby to confirm existing unlinked members should see the setup guide once (agent-chosen)

## Uniswap / PancakeSwap / PulseX (Bobby, Nov 18: more coins; Ethereum, Base, BNB Chain, PulseChain; pools directly; any coin)
- [x] Live prices from the pools on /swap/tokens: coin search or pasted address, best of every pool, sell-back check, plain warnings
- [x] Swapping from the member's EVM pocket on all four networks: exact-amount pool permission, server re-quote, agreed minimum, test run before sending, Telegram Approve tap, pays back into the same pocket, beta testers only (Nov 20)
- [x] TSD as a coin on Ethereum: TSD → any token (TSD Bridge pays USDC into the pocket, then the pool) and any token → TSD; one Telegram tap covers the whole swap (Nov 20)
- [ ] First small real swap per network (blocked: Bobby publishes, funds his pocket's fee coin on that network, taps Approve)
- [ ] Open token swaps to every member (blocked: first real swaps + Bobby's limits choice)

## List on Seeds (Bobby, Nov 18)
- [x] /list page (footer link): why Seeds, stop getting rugged, 3 packages $1,000/$2,500/$5,000, comparison, signed-in application form, /admin/listings review + admin Telegram ping
- [ ] Bobby to confirm package contents, one-time vs yearly, payment method, and "sponsored" label on paid spotlights
- [ ] Build what packages promise that doesn't exist yet: "New" badge, homepage spotlight, how-to-buy guide pages, trading contests (after launch)


## Business plan follow-ups (from /admin/plan, Nov 19)
- [x] /admin/plan business plan page with live numbers and calculators
- [ ] Bobby: confirm 20% listing finder's fee and USD vs TSD payout (blocked: Bobby's call)
- [ ] Bobby: listings one-time or yearly; monthly marketing budget; March 31, 2027 targets (blocked: Bobby's call)
- [ ] Bobby: conference coin count/size/first event; badge-only vs TSD claim reward (blocked: Bobby's call; lawyer review before any reward)
- [ ] Build when approved: "Who sent you?" on /list + finder payouts; invite click/sign-up counts; coach badge + directory; conference claim codes (/c/{code}); Founding 1,000 badge

- [x] Maya swaps: send BTC/ETH/USDC/USDT through Maya from pockets, and TSD routes pick the better of THORChain/Maya with fallback (admin-only pilot, same caps) (Nov 19)
- [x] Maya second server: Bobby decided not to run our own box for now (Nov 19); use Liquify's independent public Maya server (api-maya.liquify.com) as the second check, counted only when its node id differs
- [ ] Maya pilot: first small real Maya swap (blocked: Bobby presses Send)

## Security audit #2 (Nov 19) — Bobby's choices: swaps to outside addresses = Telegram tap + 2FA code; new Telegram = code only, no wait; Honest.Money scripts on public pages only; no limit-order guard yet
- [x] H1 Telegram connect/disconnect needs a fresh 2FA code (when 2FA on); old chat told
- [x] H2 Swaps (THORChain, Maya, TSD routes) paying outside the member's own pocket need fresh 2FA code + Telegram tap
- [x] H3 Remove legacy instant-withdrawal functions and legacy-authorization auto-send
- [x] H4 Honest.Money scripts off Account/Admin/welcome/wallet pages
- [x] M1 Pilot swap/TSD/PulseChain paths use full admin check (12-hour code)
- [x] M3 Visit counter rate limit + scheduled prune
- [x] M5 Size caps on every list input (zod advisory)
- [x] L1 approval match includes sending address; L2 full address on P2P approvals; L3 rate-limit public quote lookups; L5 onboarding save = update; L6 privacy wording on country
- [x] Carry-overs: daily swap cap counts open TSD routes; gas top-up per-member cap; re-link keeps in-flight TSD routes; public quotes without Seeds' TSD Bridge key; no key on redirects; approve-mode re-link keeps extra-coin keys
- [ ] Auditor response file

- [x] AI-assistant connections (MCP) at seeds.honest.money/mcp: 7 read-only tools (markets, candles, my account/orders/trades/swaps/P2P listings), Honest.Money sign-in + approval screen, Connected apps + Disconnect in Account → Security (Nov 19)
- [ ] Publish so assistants can reach /mcp and the approval screen on the live site (blocked: Bobby publishes)
- [ ] Decide whether visitors should still be able to read P2P listings' verified balance and order/trade owner ids straight from the database (pre-existing; blocked: Bobby's call)
- [ ] Assistant write tools (place/cancel orders, etc.) — not built; would need Telegram approval like every pocket send (blocked: Bobby asks for them)

- [x] Help section at /help in the top menu: 38 guides in 9 topics, 33-question FAQ, instant search, footer links, sitemap (Nov 19)
- [x] Help pages send stuck members to help.honest.money (Bobby, Nov 19)
- [ ] Fix older pages that disagree with Help: /how-it-works and the homepage intro/step cards still describe the retired in-browser seed vault and email sign-up; /about/kyc says Seeds pays the Ethereum fee on TSD routes, but the shared gas wallet isn't set up (blocked: Bobby's go-ahead)
- [ ] Switch support@honest.money in emails and the Ignite payment page to help.honest.money? (blocked: Bobby's call)

## Seeds' own market history (Nov 19) — Bobby: "much more comprehensive local data than daily or hourly, every 5 minutes, use our own copy as often as possible, get MORE data than less"
- [x] 5-minute history: every THORChain market (price, liquidity, 24h volume/change, halt + mint-pause flags, pool balances, pending inbound, synth supply, Savers depth/units/fill, pool/LP units, RUNE price) + per-chain state (halt flags, gas rate, outbound fee, dust, vault router/address) + network state (planned-out queue, fee constants, hourly node counts) (Nov 19)
- [x] Hourly rollup (open/high/low/close, avg+min liquidity, avg volume) and automatic pruning: 5-minute detail 90 days, rollups 2 years (Nov 19)
- [x] Pages read Seeds' own copy first: the Markets list and homepage price table are served from the newest 5-minute slice when it is under 15 minutes old and covers every market; otherwise they fall back to THORChain. A slice that is stale, incomplete or unreadable is never shown as live (Nov 19)
- [x] History tables and the read function are server-only: no browser, visitor or member can reach them (row-level security with no public policy; function granted to the server role only) (Nov 19)
- [x] Scheduled every 5 minutes (market-snapshot-5min) (Nov 19)
- [ ] History starts filling once the app is published — the schedule calls the live site, so the route must be deployed first (blocked: Bobby publishes)
- [ ] After publishing: confirm rows are landing and the Markets page is being served from Seeds' own copy (blocked: publish)
- [ ] Charts still read candle history from THORChain; once Seeds has its own weeks of 5-minute data, build candles from it so charts survive a THORChain outage too (not built)
- [ ] Maya and DEX pools are still spot-checks only — no history recorded for them yet (not built)

- [x] Seeds AI real buying: beta testers' locked plans buy/sell through the TSD swap route after the owner's OK; members stay on paper (Nov 19)
- [ ] Seeds AI real buying: first real confirmed day with real coins (blocked: Bobby turns it on for his plan and confirms)
- [x] Beta tester group (Nov 19): all admins count as beta testers; admins switch other members on/off in Admin → Admin access
- [x] No limits for beta testers + admins: swap/TSD-swap caps, AI plan size/count caps, PulseChain withdrawal levels + 24h hold (Bobby chose "withdrawals too")
- [x] AI check message in Telegram = one message per check: "you're X, the rule says Y, what would you like to do" + option buttons that execute (within the one-tap limit)
- [x] One-tap Telegram limit: admin default + highest a member can set; members lower any time or raise with a 2FA code (Account → Alerts)
- [ ] Bobby to confirm the $1,000 highest one-tap limit a member can set (agent-chosen)
- [x] AI plans checked every 24 h at the time each was started (not all at 13:00 UTC)
- [ ] Switch the AI plan-check timer from once a day (13:00 UTC) to every minute — right after the next publish (blocked: publish; the live site still runs the old all-plans check)
- [x] AI daily override: when the rule says be in cash (sell to TSD, or stay in TSD), ask "override?" in Telegram and on Seeds; override = keep holding / buy now, clock resets
- [x] AI "Buy now anyway": warn when turning on real buying while the plan says wait in TSD; buy-in resets the clock (rules look forward from the buy day)
- [x] Push Seeds AI live: real buying for beta testers; going to cash leaves TSD unquarantined — a buy-back without enough TSD sends a "deposit more TSD" alert

## Scaling (Nov 19)
- [x] One shared copy of homepage/trade-page market data, TXC node status and reference prices (refreshed every 3–60 s)
- [x] Pocket balances: shared copy (1 min), last good value shown when a chain lookup fails, Refresh asks the chains again
- [x] ISK balances read mempool.iskandercoin.com's address index first (Seeds node as backup); sends still use our node
- [x] Paid THORChain access: Liquify THORNode (LIQUIFY_API_KEY) + Midgard (LIQUIFY_MIDGARD) wired in first
- [ ] Maya partner key (blocked: Bobby emails the Maya team)
- [ ] Launch-day queue for Telegram/email blasts; batch the visit counter
- [ ] Load test at 5k/20k/50k on a test copy (blocked: needs publish + a test copy)


## Withdrawals for every coin (Bobby, Nov 20 2026)
- [x] One rule set for all coins: 2FA + Telegram both on before the wallet link; each withdrawal needs email code + 2FA code + Telegram tap; level limits + cancelable hold
- [x] Seeds sends every coin it can sign (TSD, TXC, ISK, LTC, BTC, ETH, USDC, USDT, BNB, ZCU, HEX, PLS, pHEX, DOGE, BCH, XRP, TRX, SOL); ZEC later (no signer yet)
- [x] PulseChain moves onto the same rules
- [x] Tests, auditor note
- [ ] First small real withdrawal per coin (blocked: Bobby re-links after this publishes, then tries one)
- [x] Open withdrawals to all members (Bobby: everyone now, Nov 20)
- [x] Paste a ton://transfer invoice into Withdraw: fills coin, address, amount and payment note; note bound into email code, row, Telegram approval and sender; migration 0114 makes it immutable once set (Nov 25, a134e04)
- [x] Auditor sign-off on the payment-link batch (Nov 25, 9eca240..a134e04): cleared to publish, two Info notes only — native-TON comments stay deliberately unsupported, and the invoice destination/credit is the owner's to confirm
- [x] First small real payment to the TONAPI invoice: Bobby sent the USD₮ on TON withdrawal through Seeds and it credited; TON Console now shows the TON API **Lite** plan ($9.9/mo, 10 RPS) as Current (Nov 25, TP2 closed)

## Audit #3 (Nov 20) — built in preview, waiting on the auditor before publishing
- [x] A1 exchange trades: taker pays first, maker's side sent only after that payment is confirmed on its network; vanished/rejected payment → trade on hold + payer's trading frozen (admin lifts in Admin → Accounts); slow payments go to admin without blame
- [ ] A1 first real two-sided exchange trade with the wait (blocked: Bobby tries a small one after publish)
- [x] A2 AI assistants: approval screen + Connected apps say honestly what they can do (abilities unchanged)
- [x] A3/A5/D1/D2 quiet fixes (assistant sign-ins never count as a fresh code; AI tester check; swap approvals bind the coin bought; Peer Pay links only to Seeds; "already have it" network answers treated as maybe-sent, never failed)
- [x] A4 tester withdrawal hold — Bobby: keep no hold (each withdrawal still needs email + 2FA + Telegram)
- [x] A6 confirming an AI trade day on the site above the one-tap limit needs a fresh authenticator code
- [ ] A7 rate limiter rework (later, at load testing); A8 note only
- [x] Auditor follow-up: TXC/ISK servers have the full lookup index (checked live Nov 20)
- [x] Follow-up: resend a dropped payment once before calling it a double-spend (EVM: check if another payment used its slot)
- [x] Follow-up: a frozen trader can't release P2P sales, open P2P trades or swap to outside addresses
- [x] Follow-up: if a TXC/ISK server loses its lookup index, "not found" never blames anyone
- [x] A2 again — Bobby: keep as is (honest wording, abilities unchanged), Nov 20

## Coin & outside-wallet sign-up (Bobby, Nov 21 2026)
- [x] Seeds side: "Start with a coin" / "Use another wallet" sign-in, coin/wallet accounts, pocket-key intake (same format as HME Wallet)
- [x] Join Honest.Money later attaches the membership to the same account
- [x] Withdrawals for coin/wallet accounts need a confirmed email first
- [x] Admin → Users shows how each person signed up
- [x] Build guide + test vectors for the separate Seeds Key page; auditor note
- [ ] Build the Seeds Key page itself (blocked: separate project + its web address; guide provided)
- [x] Seeds Key address = key.seeds.honest.money (Bobby, Nov 21); point the subdomain at the Key page host once built

## Key sign-in auditor review (Nov 21) — built in preview, waiting on the auditor
- [x] K1 wallet-pocket message in the standard Sign-In with Ethereum/Solana layout (Bobby: no Seeds-held secret)
- [x] K2 match code on both screens + "is this your coin?" confirm
- [x] K3 2FA code + Telegram notice when adding an email (Bobby: no 24-hour wait)
- [x] K4 one-true-address wording on sign-in + Help center guide; verifiable-build rules in the Key page guide
- [x] K5 hourly clean-up of day-old sign-in requests; K6 admin alarm at 500 coin/wallet sign-ups an hour; K7 unbiased email code
- [x] K8 test accounts' pocket keys deleted and sign-in blocked
- [ ] Wallet warnings checked in real MetaMask / Rabby / Coinbase Wallet / Phantom (blocked: Seeds Key page must exist first)
- [x] Auditor follow-up (key sign-in): Fix A standard wallet sign-in message, Fix B held key change (auditor's version), burst alarm, Solana sign-in note
- [ ] Real-wallet test: MetaMask shows its look-alike-site warning on both Seeds Key messages (blocked: Key page built + a person with a real wallet)
- [x] TXC sends/settlement read Seeds' own TXC indexer (mempool.texitcoin.org) first when it has caught up with our node; node scan as fallback (no addressindex reindex needed)

## TXC coin-lookup auditor notes (Nov 21) — Bobby: do all four
- [x] Double-check every indexer coin with our own TXC server before it can be spent (size + owner); mismatch → slow full check
- [x] Hard fee cap per send: 0.01 TXC, 0.01 ISK, 0.002 LTC (Bobby, Nov 21; TXC/ISK raised from 0.0001)
- [x] Fast list comes up short → recheck the slow way before "not enough coins"
- [x] TSD sends use the fast checked coin list for their TXC fee coin
- [x] Auditor follow-up (Nov 21): TXC/ISK fee limit 0.0001 → 0.01 (Bobby: yes)
- [x] Auditor follow-up: slow-check coins through the same double-check + tidier batch-reply check (Bobby: yes)
- [ ] One real TXC send and one real TSD send with the new coin double-check before launch (needs a member's Telegram tap)

## Coin / wallet accounts (Bobby, Nov 21)
- [x] Coin/wallet members never forced to join Honest.Money; optional reminders on Overview, Security and Profile (Bobby, Nov 21)
- [x] Coin/wallet account pages: own sign-in check, email step, "Turn on withdrawals" steps, "Sign in again with your coin" instead of HME Wallet re-link (Security, Overview, Withdraw, setup guide, withdrawal messages) (Nov 21)
- [ ] First real coin member walks the withdrawal steps end to end (blocked: Seeds Key page catch-up + auditor + publish)
- [x] Always pocket 1106: HME Wallet links refuse other numbers; coin/wallet sign-ins reuse 1106 after a revoke; wording updated (Nov 22)
- [ ] Seeds Key site: copy the new rules.ts (pocketFor always 1106) (blocked: done in the Seeds Key project, then auditor)
- [ ] Setup guide asks for withdrawal checks (email / two-factor / Telegram) before the wallet step so nobody has to re-link (waiting on Bobby: how many checks, coin re-link approach)
- [x] Same phrase in HME Wallet and on a coin: a coin sign-in no longer opens a second account for a key that was ever another account's pocket; it says to sign in to that account (Nov 22, safety default — Bobby can change)
- [x] Feedback & QA Center (Cory, Nov 22): Feedback button for testers/admins, reports + screenshots/files/recordings, My reports, /admin/bugs triage, on/off switch
- [ ] Sentry error monitoring (blocked: Bobby's approval of the evaluation; nothing installed)
- [ ] Admin check of /admin/bugs actions with a fresh admin code (blocked: an admin's authenticator code)
- [x] HME Vault prerequisites from Seeds Key (Nov 22): signed Vault requests, public signing-key record, extra-password seeds
- [ ] Vault link go-live (blocked: Seeds Key + HME Vault pin the key, coordinated phone test, auditor review, publish)
- [ ] QA Center audit follow-ups Q1–Q3 + error-log choice (blocked: Bobby's answers)

- [x] Pocket 1106 keys: AWS KMS envelope locking code, one-way re-lock + Admin → Settings control
- [x] Pocket KMS key created, SEEDS_POCKET_KMS_KEY saved, real lock/unlock/re-lock/tamper test passed
- [x] Pocket keys under KMS: published and moved (16 keys, Nov 22)
- [x] KMS review M3/M5/M6 done; M4 retire check in Admin → Settings; M2 skipped (Bobby: keep one AWS login)
- [x] M4: all 16 stored keys moved to AWS KMS; SEEDS_DELEGATION_KEY deleted (Bobby, Nov 22)
- [x] M1 receiving page /api/public/aws-alarm + setup guide
- [x] M1: AWS alarms (3), email + Telegram group delivery set up and tested (Nov 22)

- [x] Honest.Money members can link a Cold Storage Coin, HME Vault or outside wallet as their trading pocket (Security: big HME Wallet tile + expandable tiles with pros/cons), held until their own screen confirms
- [ ] Link-a-key auditor review + publish (blocked: auditor)
- [ ] Real phone test of linking a coin / Vault / MetaMask on the live Seeds Key page (blocked: publish)

- [x] Coins-in-trades audit C1: order watch cancels only after two shortfall checks in a row; sent trade/P2P legs stop counting (Bobby, Nov 22)
- [x] C2: one spend check at a time per member (check + hold together) (Bobby, Nov 22)
- [x] C3: "Going out" set-aside for withdrawals/swaps waiting for approval (Bobby, Nov 22)
- [x] C5: clearer one-network message for USDC/USDT (Bobby, Nov 22)
- [x] Seeds Lend audit L1+L5: adopt the recorded send instead of assuming "nothing sent"; a send that never went out reopens by itself after 10 minutes, so no admin button is needed (Bobby, Nov 22)
- [x] L2: honest lockbox wording (Bobby, Nov 22)
- [ ] L2 alarm, L3 dust, L8 resend guard: build into the BTC/ETH lockbox (blocked: that rebuild; TXC lockbox retired)
- [x] L6: no account ids in the public loan list; L7 (tokens in a TXC lockbox) dropped with TXC (Bobby, Nov 22)
- [x] Turn Seeds Lend OFF everywhere (page, actions, watcher) until the rules are worked out (Bobby, Nov 22)
- [x] No TXC in Seeds Lend; borrowers will lock BTC or ETH (Bobby, Nov 22)
- [ ] Rebuild Seeds Lend lockboxes for BTC and ETH collateral (blocked: lending stays off; BTC needs a Seeds signing key in AWS KMS, ETH needs a 2-of-3 lockbox contract + its own audit)
- [x] L4 liquidation price: dropped with TXC (Bobby, Nov 22)
- [ ] C4: split the order watch across more runs once a few hundred members hold orders (later)
- [x] Auditor re-check of C1–C3, C5 and the Lend switch-off + L1/L5: all correct (Nov 23)
- [x] C2 follow-up: a balance check that outlives its 60-second hold is noted in Admin → Bugs → Errors (Nov 23)
- [ ] BTC/ETH Lend rebuild must carry: coin selection + dust floor for payouts, price from several sources, resend only when the node proves the payout missing, signing-key alarm, honest wording that Seeds holds pocket keys; ETH lockbox design reviewed before code (blocked: lending rebuild)

## Auditor bundle (Nov 22, late) — key-link, Vault, bug tracker
- [x] H1 second-channel approval for linking a coin/wallet to an HME account; auditor accepted our 24-hour version and prefers a fresh sign-in first (Bobby: all four, fresh sign-in first, Nov 23) — built: "Confirm it's you" panel; also gates Telegram unlink. Post-link Telegram now has a Revoke button; an email "This wasn't me" page is not built (email points to Security)
- [x] H1b: new 2FA apps / Telegram chats only count for approvals once confirmed with a fresh sign-in, an older 2FA/Telegram, or an email code; existing ones stay trusted, others show "Not confirmed yet" (Bobby: yes, Nov 23) — built; an unconfirmed chat can't approve sends or AI buys
- [x] H2 warn before a held key is applied (Telegram + email); H3 info only, no change (Nov 23)
- [x] Error log: max 60 new error types per hour; empty ones cleared after 90 days (Nov 23)
- [x] Bug group stays staff only: keep tester name + full text (Bobby, Nov 23)
- [x] V1 Vault request signing key into AWS KMS — live in preview (fingerprint 0556577f…37c86d4d), old seed deleted
- [ ] V2 pairing code in shared Vault rules file (HME Vault shows it); V3 extra-password wording on Seeds Key page (other projects)
- [x] QA group: staff only, full text kept; error-log new-group hourly cap done (Nov 23)
- [x] Auditor saw the Coins-in-trades/Lend fixes, Cancel all and Balances table: no issues (Nov 23)
- [ ] Auditor review of the Nov 23 step-up / factor-trust / Vault-KMS changes before publishing

## Auditor review Nov 23 — step-up + Vault KMS (waiting on Bobby's picks)
- [x] S1 fresh sign-in must come after the request; first 2FA/Telegram on an empty account trusted within 10 min of sign-in (Bobby: strict, spare new members)
- [x] S2 confirm/remove each 2FA app separately, show when added (Bobby: yes)
- [x] S3 confirm-it's-you before replacing a connected Telegram chat; first connect unchanged (Bobby: yes)
- [x] S4 AWS identifiers out of the public Vault record (Bobby: take them out)
- [ ] CloudTrail alarms for the Vault KMS key — script written (seeds-vault-key-alarms.sh); blocked: Bobby runs it in CloudShell
- [ ] Auditor review of S1–S4 fixes before publish (blocked: auditor)

## Listings: editable prices, promo codes, NectarPay (Nov 23)
- [x] Admin edits Seed/Sapling/Grove prices; /list, recruiting AI facts and goal math use the live prices
- [x] Promo codes (percent or $ off, packages, max uses, end date, pause) in Admin → Listings
- [x] Coin teams pay through NectarPay right after applying (Bobby: right after applying); declined coins refunded by hand
- [x] Auditor note + tests
- [ ] A real NectarPay test payment for a listing, and auditor review, before publishing (blocked: needs Bobby / auditor)

## Admin → Affiliates (Nov 23)
- [x] Record which invite code each new member joined with; count invite clicks; learn code owners
- [x] /admin/affiliates: totals, new members per day, per-code clicks/sign-ups/trading/swaps/TSD/Ignite seats, new members list with trading + TSD
- [ ] Auditor review before publishing (blocked: auditor)

## Ignite becomes regular classes (Bobby, Nov 23)
- [x] Classes stored per class (First Class + Spark Dec 5–6, 1–5 PM CT, 100 seats, $99 + $400 deposit); paid people grouped under First Class
- [x] Unpaid sign-ups → interest list (not tied to a class), emailable with one-click unsubscribe
- [x] /ignite overview with upcoming classes + seats; /ignite/<class> pages (agenda, benefits, instructor + photo, price); no inaugural wording; Ignite in About menu
- [x] Admin: class manager (instructor + photo, seats, fee, deposit, requirements, sessions), registrants by class, email a whole class, move a seat, miner marks, interest list
- [x] Miner discount rules: class fee waived (deposit kept) when the miner check says "miner"; admin mark wins; unknown = full fee
- [x] Honest.Money miner check live (POST /api/public/hme/members/mining, mining:read on for Seeds; verified live Nov 23 — miners, non-miners and unknowns all answer correctly; unsigned calls get 401)
- [x] Open Spark to the public — opened Nov 23; moved to Sat Dec 12 + Sun Dec 13, 1–5 PM CT (Bobby)
- [x] Spark moved again to Sat Jan 16 + Sun Jan 17 2027, 1–5 PM CT (Bobby, Dec 9)
- [ ] Spark instructor photo + final agenda/requirements (blocked: Bobby supplies)

- [x] Rename the class program to Flight School (/flight-school; old /ignite links forward); first class → Spark, Dec 5–6 class → Ignite; 20 standby class names saved (Bobby, Nov 23)
- [ ] Open the Dec 5–6 Ignite class (blocked: Honest.Money miner check + Bobby's go-ahead)

## To the Moon hero art (Bobby, Nov 23)
- [x] Rocket climbing toward the Moon in the empty right half of the hero, brand tokens only, phones skip it
- [x] Desktop rocket 50% larger (24rem at lg, 37.5rem at xl)
- [x] A few twinkling stars + distant pinpoints around the rocket
- [x] Miner check & classes audit: K1 (failure log + admin status), K3 (member handle removed), K4 (safe seat moves), softer non-miner note; K2 sent to Honest.Money; K5/K6 deferred

## Pocket change bug (Mati, Nov 23)
- [x] TXC/ISK: own change still confirming counts; TSD fee uses smallest coin
- [x] Same own-change rule for LTC/BTC/DOGE/BCH pockets
- [x] Learn coin-splitting from File Fingerprint / Passage (Bobby)
- [x] Small fee coins on TSD payments + node read-back check (Bobby: yes)

## Manual class seat (Bobby, Nov 24)
- [x] Add gdpolley to Ignite (paid TSD direct to the SEEDS wallet, tx 0fbc7c8f…); Ignite → 101 seats

- [x] Bobby BTC deposit to Vault pocket (bc1qlqhd…) not showing: still waiting for a block (1 sat/vB fee); shows once confirmed
- [x] Vault 27feb4ae already has full trading access (keys handed over)
- [ ] Vault 27feb4ae can place orders once it connects Telegram (needs 2FA first) (blocked: Bobby sets up 2FA + Telegram on that account)
- [ ] Beta tester (no limits) for Vault 27feb4ae (blocked: needs an Honest.Money membership, or Bobby asks to change that rule)

- [x] Balances show coins on their way as a grey "arriving" note (BTC, TXC, TSD, LTC, ISK, DOGE/BCH/ZEC/DASH); never counted or spendable (Bobby: yes, Nov 24)
- [ ] Auditor review of the arriving-coins reads (blocked: auditor)

- [ ] Build Hyperliquid (HYPE) support once Bobby picks a slice: 1 hold/deposit/withdraw on HyperEVM (~1 day), 2 trade HYPE/TSD (+1–2 days), 3 HyperCore sending (+2–3 days), 4 swap route (+2–3 days, not recommended). Scope note: seeds-hyperliquid-scope-2026-11-24.md (blocked: Bobby's slice choice)
- [x] Hyperliquid hold + send + trade: HYPE on HyperEVM — balances, deposits, Seeds-sent withdrawals, HYPE/TSD market (Bobby, Nov 24)
- [ ] Auditor review of Hyperliquid support before publishing (blocked: auditor)
- [ ] Monero (XMR): hold + send + trade — keys at 1106 already accepted; needs a Seeds-run Monero server for balances and sends (blocked: Bobby OK on the server)
- [x] Avalanche (AVAX on C-Chain): balances, deposits, Seeds-sent withdrawals, AVAX/TSD book (Bobby, Nov 24)
- [ ] Cardano (ADA): send signer + deposits + market (Bobby: yes, Nov 24)
- [ ] Stellar (XLM), TON, Sui: new 1106 key families (Seeds Key + HME Wallet handoff), re-link, signer, deposits, market (Bobby: yes, Nov 24)
- [x] Monero (Seeds side): watch wallets, balances, deposits, Seeds-sent withdrawals; switch-on checklist written (Bobby, Nov 24)
- [ ] Monero server live: add MONERO_WALLET_RPC_URL/TOKEN, schedule /api/public/jobs/monero, small real test (blocked: Bobby's team builds the server)
- [ ] XMR/TSD market (blocked: after the first real Monero send works)

- [x] Cardano (ADA): Seeds signs ADA sends (Koios), withdrawals + deposits open behind the same rules; tokens never spent (Bobby, Nov 24)
- [ ] First real ADA deposit + withdrawal, small amount (blocked: a tester with ADA)
- [x] Stellar, TON, Sui: new 1106 keys accepted; Bobby's refreshed link contains all 19 families
- [ ] Auditor review of Cardano signing (blocked: auditor)

- [x] Audit Z1/Z2: Monero cold-signing (key never on Monero server)
- [x] Audit X1: only spend unconfirmed change from Seeds-made parents
- [x] Z5: AVAX research link to /trade/avax-tsd
- [x] Z4: second Cardano data provider
- [x] Z3: view-key derivation once per member (accepted)

## Swap routes for new coins (Nov 24)
- [x] ADA swaps through Maya (built; needs audit + one small real test swap)
- [x] HYPE ⇄ ETH through Relay (built; needs audit + small real test swaps)
- [ ] Keep watching for routes: XMR, XLM, TON, SUI (none on THORChain/Maya today); Relay/deBridge may reach some

## Finish Stellar / TON / Sui sends (Bobby, Nov 25)
- [x] Native-coin senders with address ownership, exact amounts, fee/reserve checks and recorded transaction ids
- [x] Connect all three to the existing email + 2FA + Telegram withdrawal flow and deposit catalog
- [x] Tests and auditor handoff (1,514 tests; signed-in deposit/withdraw gates checked)
- [x] Activate audited tester sends in preview (Bobby approved Nov 25); regular members remain blocked
- [ ] Publish reviewed fixes, owner-funded tester sends, then wider deposits/withdrawals (blocked: auditor re-check, Telegram readiness + wallet re-link, owner-funded live tests)
- [ ] Every possible automatic swap path (earlier request): continue separately; provider routes and approved multi-leg flow required

- [x] TSD → TON one-tap route (TSD → ETH → Relay → TON) + ETH → TON, testers first (Bobby, Nov 25); needs audit + small funded test
- [x] USDT on TON: in-pocket TON → USDT swap + USDT (TON) withdrawals; first test = pay TONAPI Lite bill — Bobby paid the bill through Seeds' own withdrawal form and the invoice credited (Nov 25)

- [x] USD₮ on TON: balance on Balances, deposits + withdrawals (testers), TON → USD₮ swap on STON.fi in own pocket (testers) — awaiting audit + small funded test
- [x] First funded test: pay TONAPI refill — done through Seeds' withdrawal form, invoice credited (Nov 25). TSD → TON funded swap done; the full one-tap TSD → USD₮ on TON run still needs to finish end to end on screen

- [x] Balances Swap links open /swap already filled in on the pair that coin can actually do (sell what you hold to TSD, otherwise buy with TSD; USD₮ on TON opens TSD → USD₮ with a "Start with TSD → TON" tap) — src/lib/account/swap-link.ts tested, commit 056174c (Bobby, Nov 25)
- [ ] One-tap TSD → USD₮ on TON (Seeds runs TSD → TON, then TON → USD₮ itself) (blocked: Bobby's answer on whether to build it; needs its own audit)

- [x] One-tap TSD/coin → ETH → TON → USDT on TON (three steps, one tap) — built; needs audit before real money
- [ ] One tap for every remaining combo that still says "do X first" (ETH → USDT on TON, HYPE → TON, USDT on TON → anything, TON → TSD), always the fastest + cheapest route
- [x] Swap tile: expand for per-step log with txids + TSD Bridge order link
- [x] RL1: recognise equivalent HME Wallet public keys, preserve every coin/address, test refusals and prepare auditor handoff (Bobby approved Nov 25); not published, live re-link awaits owner test and independent review
- [x] TONAPI refill link: decode/pre-fill withdrawals, preserve USD₮ comment through approvals and send; 1,655 tests pass and signed-in paste verified, audit handoff prepared; funded payment done and credited (Nov 25) — not yet published
- [x] TONAPI plan: Lite ($9.9/mo, 10 RPS) purchased and Current (Nov 25). No code change needed — TON reads already retry on 429/5xx and move to the next server; nothing in the app assumed the free tier's 1 RPS

## USDT on TRON (Bobby, Nov 25)
- [x] Balances spam protection: hide unverified tokens by default, per-account browser hide/spam/remove/restore choices and a searchable hidden-token list; no coin movement or new token trading permissions
- [x] Independent review of spam-token display controls: cleared to publish (Nov 25); TS1 fixed — suspected-spam rows show a neutral label, the token's own text appears only after "show name"
- [x] Wire pinned TRC-20 USDT balances, safe sends, withdrawals and existing one-tap THORChain/TSD swaps; reuse TRX pocket keys and preserve all approvals (review-locked)
- [x] Regression tests, independent TronWeb byte/signature check, signed-in screen checks and shareable auditor handoff (1,695 tests)
- [ ] Enable deposits/sends after independent audit and a small owner-approved funded send/swap (blocked: auditor review and owner funds/taps)

- [x] TRON audit follow-up: testers stage, TR1 expiry closure, LN2b EVM withdrawal/trade lock, TR2/TR3 wording (docs/tron-audit-fixes-tr1-ln2b-2026-11-25.md) — needs auditor review
- [ ] Bobby: fund TRON pocket (USDT + ~30–50 TRX) and pay the address-only bill as first funded test

## Withdrawal status: Confirmed for every coin (Bobby, Nov 26)
- [x] QA-0013: TXC/ISK/LTC/TSD withdrawals now move from "Sent" to "Confirmed" (commit 0dcd5e8)
- [x] Same check added for BTC, DOGE, BCH, XRP, TRX, SOL, ADA and XMR; status only, no change to how or when coins move (commit 114bdd8, 1,713 tests)
- [x] Independent review of 64e977a..114bdd8: cleared to publish (Nov 26). A row is marked failed only on a final-ledger verdict that the coins did not move; every missing/unreachable/unclear answer keeps waiting. TS1 closed.
- [ ] WC1 (record, not a fix): an XRP transaction whose last-ledger deadline passed, or a Solana transaction whose blockhash expired, can never land but still has no terminal state — it just keeps waiting (safe direction, same as before). Closing it needs the deadline recorded at send time, as Stellar/TON/Sui/TRON do.
- [ ] Funded test sequences for TON and TRON remain open on the team's side (blocked: owner funds/taps)

## QA-0010 withdrawal guidance (Nov 27)
- [x] Compare HME Wallet's actual pocket controls and correct Seeds withdrawal page, metadata and help: Move back sweeps supported native coins to the main wallet; it is not an amount/address Send and excludes tokens. No withdrawal logic or HME Wallet changes.
- [ ] Tester confirmation after the reviewed update is published (blocked: independent review, release and tester).

## QA-0011 TSD deposit history (Nov 27)
- [x] Reproduced missing confirmed TSD receipts: Omni history batches lacked the required node-wallet path. Fixed scoped reads and recovery backfills; recovered the reported 1.2 TSD trade delivery and 1.3 TSD plain deposit through the normal history checker. 1,748 tests passed; signed-in desktop/mobile history checked. No balances or sends changed.
- [ ] Independent review and tester confirmation after release (blocked: auditor, release and tester).

## Monero stage gate (audit XM1/XM2, Bobby Nov 28)
- [x] Monero testers-only switch on deposits, withdrawals, P2P and the send itself
- [x] XMR price by CMC id 328
- [ ] Open Monero to members after Bobby's funded test (change moneroStage to "open") — waits on the test + audit

## Bugs page cleanup + closed bugs (Bobby, Nov 28)
- [x] Tidy /admin/bugs, add Closed section
- [x] QA-0020: auto-restart trades stopped before anything was sent

</details>

## Audit follow-ups CH3 / CA7 / CA8 (Dec 3)
- [x] Hash class-chat cursors so typing member IDs are not returned.
- [x] Block closed sessions and API callers, preserving the authenticated closure retry.
- [x] Refuse closed admins through the shared admin guard.
- [x] Run regression checks and prepare the auditor handoff; do not publish.

## Trades that gave up on a busy pocket (Bobby, Dec 4)
- [x] Second side retries every minute on passing "pocket busy" errors (up to 6 h) instead of going straight to the team; clear refusals still go to the team. Tested.
- [ ] Coin splitting for TXC/ISK (ZCU can't be split: it's account-based, so one-at-a-time retry is the fix there). Waiting on Bobby's go-ahead on the design; needs audit.
- [x] Called off the 400 ZCU trade (nothing moved).
- [x] Built case files, Ask to finish, Call off, cause labels and the Lessons page (Bobby chose all four). Rules tested.
- [ ] 8 held trades: team presses Ask to finish on each once the change is audited and live (blocked: audit/publish).
- [ ] Independent audit before publication.

## Bug list (Dec 6)
- DONE: withdraw amount refused as "8 decimals" (comma/leading dot/zero) — retest needed
- DONE: PIN box now says what it's for + destination (stuck 2 TXC report) — retest needed
- DONE: deposit Telegram alerts for pocket deposits (mining TXC/ISK/ZCU); clearable number boxes (AI "500"); Open orders / Order history split on Trade; Back to balances on Swap/P2P/Markets
- OPEN: held 4th TSD/USDC fill b5d0253b (nothing sent; admin can call off), member's stuck 2 TXC trade, Telegram connect/2FA code + missing buttons, AI buys on THORChain ETH pause / Base-BSC routes

## Unsigned held-trade restart (Bobby, Dec 9)
- [x] Verify six Dec 7–8 held trades: neither escrow funded/signed; both original order approvals live. Exclude older b6fda058, which has a TSD payment.
- [x] Fence abandoned unsigned claims, fail closed on evidence/read errors, and add team restart using both original approvals; preserve normal two-step settlement and old approval history.
- [x] Regression: 129 focused tests; full suite 2,218 passed, six existing skips, zero failures; preview build OK. Bobby's real admin page still requires authenticator unlock; live restart was not exercised. Interrupted approval derivation is safely retriable.
- [x] Prepare independent auditor handoff with full source patch and six-trade recovery checklist.
- [ ] Independent clearance before publication and live restart (blocked: third-party security audit).
- [ ] Finish and verify both confirmed payments for fb4bf539, 297ea777, 84528f00, 0a5fb909, 871f97a5, cc7c3708 (authorized by Bobby; blocked: cleared published restart).

## Seeds technical whitepaper working draft (Bobby, Dec 12)
- [x] Add an unlinked, noindex working draft at /whitepaper covering trading pockets, current key storage/signing controls, the planned TSD Bridge signing architecture, outside/hardware-wallet onboarding, settlement, recovery, limitations and verification.
- [x] Verify the draft against Seeds source and the TSD Bridge project (snapshot 86d8dcab); label live and planned behavior separately; never include credentials or sensitive operating details.
- [x] Check desktop/mobile rendering, noindex/sitemap exclusion, zero page errors and full suite (2,225 pass, six existing skips); prepare the independent auditor handoff.
- [ ] Independent technical/security/editorial review and revisions before version 1.0 or inbound links (blocked: third-party review and Bobby's approval).

## Conversation cabinet (Bobby, Dec 12)
- [x] Add private /admin/plan/brain Markdown/text uploads, streamed AI extraction, verified source quotes, task review and indexed meaning/word search.
- [x] Filed and analyzed December 12 meeting: 35 items (13 tasks, 8 improvements, 3 ideas, 2 discussion decisions, 3 questions, 6 risks); all 25 chunks embedded, original preserved, duplicate protection verified.
- [x] Full suite 2,234 passed, six existing skips, no failures; real source quotes/search/duplicate verified; isolated browser upload/stream/review/evidence/original/search/phone checks passed. Actual admin screen correctly requires Bobby’s authenticator unlock. Auditor handoff prepared.
- [ ] Independent audit before publishing (third-party auditor).

## Installed app opens the phone model (Bobby, Dec 12)
- [x] Point the install manifest at /mobile and add a standalone-mode guard so a home-screen launch never lands on the full homepage; normal browser tabs unchanged.
- [x] Verify with a stubbed installed-app browser: homepage → /mobile, /markets and /mobile unchanged, no page errors; manifest start_url/scope read back; sitemap and robots unchanged.
- [ ] Independent audit before publishing (third-party auditor).

## Priority QA bug fixes (Bobby, Dec 12)
- [x] Investigate QA-0112 through QA-0118 against live records; QA-0117 is the frozen-account impact of QA-0115.
- [x] QA-0118 containment: pause every new TSD route before locks/reservations/signing; verified no reserved unsent routes remain, while three already-started routes continue.
- [ ] Restore TSD routes only with a durable owner-approval lifecycle for the parent first send and inherited child authorization (blocked: safety implementation + independent audit).
- [x] QA-0112: canonicalize the exact eight-decimal Omni amount before payload creation and read-back; a real one-satoshi difference still refuses.
- [x] QA-0113: enforce published minimums on browser/API orders, fills and resting remainders; share self-excluding opposing-book lookup before 25-row cutoff.
- [x] QA-0114/0115 prevention: nonce evidence guard, fail-closed receipt reads, non-blaming dust/Seeds-collision review, and stopped-payment case guidance.
- [ ] Recover held trades 76701a15, 406b9c91, 996912dd and 0a10a808; review/lift the QA-0115/0117 freeze only through the admin process (blocked: independent review/publish + Bobby's authenticator).
- [x] QA-0116 published and activated: every-minute deposit schedule (deposits-1min) is live and catching the backlog up at about six pockets a minute, down from the two-hour cycle.
- [ ] Verify a real deposit reaches Activity and Telegram inside a minute or two of landing (blocked: a member's next actual deposit).
- [x] Full suite: 2,249 pass, six existing skips, zero failures; TSD pause verified in the browser; deposit route refuses unauthenticated callers; tester notes saved on QA-0112 through QA-0118.
- [ ] Independent auditor review of the published version; recover the four held trades and the QA-0115/0117 freeze through the admin process (blocked: auditor review + Bobby's authenticator).

## Security handoff received (Bobby, Dec 12 20:12 UTC)

- [x] Read the auditor's handoff: `45f6022` cleared to publish; TP1 contained; NG1 Low; DX1/PX1/BR1 Info.
- [x] Release step 1 — publish `45f6022`. Release step 2 — every-minute deposits schedule created and verified catching up.
- [x] BR1: confirmed the `brain-conversations` storage bucket is private; PDFs are stored as extracted text within the existing size cap.
- [x] NG1: the shared EVM sign lock now supplies a checked nonce to every signer and every step, covering dex, relay, withdrawals, cross-chain swaps and the TSD EVM leg as well as trade/P2P/loan sends.
- [x] PX1: the exact Seeds TSD owner-approval stop now fails an unstarted AI move immediately instead of retrying for 24 hours as a network pause.
- [x] DX1: pool, wrapped and chain options needing a new TSD leg are hidden during the pause; their server starters refuse before reservation, preventing an unrequested USDC result.
- [ ] Independent auditor review and publication of NG1/PX1/DX1; no funded send or live trade-recovery action performed.
- [x] Auditor cleared cf0ce74; TP1 remains explicitly not cleared to reopen. HC2 added to the required containment work.
- [x] TP1 foundation: standalone approval request, atomic consume/authorize, immutable terms/evidence, database sending-stage guard and approval-bearing TSD parent liveness; HC2 refusal before any HYPE chain lock.
- [x] Review hardening: reject retroactively added TSD approval metadata; lock consumption time; record historical USDC payouts into a review hold rather than attempt the next payment. Rollback-only database regressions passed.
- [x] Final checks for the contained foundation: 2,268 tests pass, six existing skips, zero failures; build OK; browser confirms TSD remains paused. No funded swap or Telegram/PIN end-to-end test was attempted; no third-party clearance for this new foundation.
- [x] TP1 code completion: direct, AI, DEX, wrapped and HYPE ancestry; one-child slots and serialized adoption; separate changed-price approvals; final pool/reset/approval hash adoption; AI shutoff stops new payments without blocking monitoring. Global pause stays on.
- [x] Rollback-only database suites cover valid/refused direct, AI, pool, wrapped and HYPE consent, revised-price completion, AI shutoff after broadcast, immutable evidence and quote boundaries. Independent internal review findings incorporated and second review requested.
- [ ] Independent audit and owner-approved funded test of the complete TP1 repair before any TSD reopening (blocked: third-party clearance + owner tap; legacy three-route reconciliation remains an admin recovery decision).
- [ ] Recover the four held trades through the admin process (blocked: Bobby's authenticator).

## Complete TSD reopening items (Bobby, Dec 12 21:36 UTC)
- [x] TA1/TA2: preserve used approval across operational errors; remove unusable legacy Continue action.
- [x] Execute all 51 predicate cases through privileged checks, plus consumed-error regressions.
- [x] Persist immutable direct TSD/USDC and swap-child signed bytes, separate reset/permission/deposit evidence, fence stale TSD workers and shared TSD/swap nonces; atomic swap approval/reservation.
- [x] Real two-connection PostgreSQL tests: duplicate/cancel/consume callbacks, crash-after-evidence adoption, stale lease, atomic reservation, immutable steps and both nonce-race orderings (isolated schema; not full production migration rehearsal).
- [x] Narrow hold projection: exact affected assets/networks and fee phases, no wallet-wide freeze, no pre-existing USDC held for future quotes (Bobby, 21:52 UTC). This is not yet atomic capacity accounting.
- [x] Preserve permission-only and missing-backlink evidence; owned signing deadlines; confirmed-failure requirement; cancellation CAS; one-time inherited fee initialization. Fourteen isolated PostgreSQL tests pass, including two cancellation interleavings and fee guards.
- [ ] Reopening blocker: shared exact-asset capacity acquisition across roots and competing signed/pending sends. Needs a reviewed capacity protocol plus real integration/race coverage; quantity checks and nonce uniqueness alone are insufficient. Keep TSD paused.
- [x] Read-only historical inventory: 163 legacy routes, no consent references; 133 marked done, 24 unsigned failed, three kept-USDC, one BTC needs_ok, two XRP swap_sent with signing/hashless children. No historical row was changed or retroactively authorized.
- [ ] Complete authoritative historical outcomes and decide the three legacy recoveries (blocked: owner/admin authenticator and recovery decision; inventory alone is not on-chain reconciliation).
- [ ] Final independent review and owner-approved funded tests before unpausing; no publishing without clearance.

## Omni token studio follow-ups (auditor OT1/OT2, Bobby yes Dec 13 01:33 UTC)
- [x] OT1: a finished launch releases its fee through the shared `release_asset_capacity` path (migration 0222), which also clears the fenced balance observation the raw update left behind.
- [x] OT2: a launch whose transaction the node has never seen is rebroadcast only inside `TOKEN_LAUNCH_LOST_TX_MS`, then closed `failed` under the live claim; a node that cannot answer keeps it open (src/lib/tokens/launch-rules.ts, tested).
- [ ] Independent auditor review of OT1/OT2 at `272158ec044a6f6c919212fb06c4d6a5be55fb9a` (full suite 2,339 pass, 30 skip, 0 fail); TSD stays paused and real launches stay beta-tester only.

- Auditor cleared `0b2999d` for publish (pause kept). Open before TSD reopen: OP1 hold-release fix; a tester-only exception to the TSD pause so Bobby can run the funded tests (awaiting Bobby).

- [x] BX3: combined $1,000/day for swaps, TSD routes and bridges — cleared by auditor at 60835d0, installed byte-for-byte as migration 0232 (Dec 14). Next: tester-only Circle opening → auditor review
- [x] BX4 owner acceptance written (/mnt/documents/Seeds-BX4-Owner-Acceptance-2026-12-14.md)

## P2P emergency release after a Seeds system error (Bobby, Dec 16)
- [x] Keep ordinary P2P releases seller-approved; add an emergency admin release only for a disputed trade with a recorded Seeds technical failure, using one admin's fresh authenticator code and the trade's exact saved amount and destination.
- [x] Make the emergency release single-flight with the ordinary approval path, preserve any transaction id before broadcast, log the admin and code time, tell both sides in chat and Telegram, and show who forced the release.
- [x] Update P2P terms/help and the owner-approval rules to describe this narrow emergency exception without calling ordinary releases admin-controlled.
- [x] Add regression tests for eligibility, fresh-code enforcement, exact terms and duplicate/uncertain-send refusal; eleven real two-connection database tests pass; browser-check both admin dispute screens without opening or releasing a real trade.
- [ ] Independent auditor clearance before publication; no live disputed trade may be used as a test send.

## Open P2P marketplace API for any app (Bobby, Dec 16)
- [x] Versioned public addresses `/api/public/v1/p2p/offers` and `/api/public/v1/p2p/info`; the first Cannabis Coins address keeps answering the same way.
- [x] Filters (coin, side, payment method, amount, online, limit), ready-made ad and seller links in each row, and a visitor limit of 60 a minute (closes audit PF1; value agent-chosen, to confirm).
- [x] P2P app API: each ad carries currency, pay window, first-time-buyer rules and the seller's record (feedback, completion, average release/response time, fund flags); filters for all of them; guide says what the list can't tell an app (Bobby, Dec 16; awaiting auditor)
- [x] Any app may put its own short key in the buy link; saved only as an unverified note, never shown.
- [x] Developer page section /api#p2p with the lessons from the Cannabis Coins work.
- [ ] Independent auditor clearance before publication.
- [ ] Signed, named partner links (audit OD2) — waits on Bobby's answer about partner registration.

## CoinMarketCap feed to spec (Bobby, Dec 16)
- [x] Checked against CoinMarketCap's spot-exchange requirements (their document dated 24 Oct 2026): numbered addresses /api/public/cmc/v1, no empty values, full order book by default, depth and levels as they define them, 24 hours of trades, whole-number trade ids, official coin numbers for listed coins.
- [ ] Independent auditor clearance before publication.
- [ ] After publication: confirm from outside that the live addresses answer a plain script without a browser check or region block.
- [ ] Bobby/CoinMarketCap: TSD, ISK and ZCU have no CoinMarketCap listing yet, and TSD prices 11 of the 12 markets; confirm how CoinMarketCap will treat TSD and the wrapped BTC/ETH markets.

## Public Seeds newsroom (Bobby, Dec 16)
- [x] Add /news with three linked announcement pages: Seeds trading competition December 31, 2026; CoinMarketCap integration coming soon; VolTrade 50K competition January 4, 2027.
- [x] Add News to the desktop/phone About menus and footer; give all four pages search metadata and sitemap entries.
- [ ] Bobby: supply final competition rules, entry details and rewards; confirm what VolTrade's “50K” denotes before adding those claims.
- [ ] Independent auditor clearance before publication (content-only package; no trading or money-path changes).

## Built-in email (Admin → Communication → Email) — Dec 16 2026
- [x] Email history: one line for every email Seeds sends (past To the Moon admin emails copied in); security emails logged by name only
- [x] Write and send announcements to a class or the Seeds news list, with preview, test copy, bullets/bold/highlight box and an optional button
- [x] Link-click counting through a signed Seeds address (no IP or device kept)
- [x] Subscriber list with unsubscribe link, admin add/unsubscribe and subscribe history
- [x] Look up a person: emails sent, links clicked, subscribe history
- [x] Auditor cleared `ee089f2` (review 78) and published Dec 16 21:00 UTC; tracked links and news unsubscribe are live
- [ ] Ignite Class Reunion email: styled draft ready, test sent to Bobby; held because Mel emailed the same 101 students at 20:17 UTC Dec 16 (waits on Bobby)
- [ ] Not built yet (waits on Bobby): public "subscribe" box for visitors with confirm-by-email; bounce and spam-complaint reports from Amazon; signed-in browser check of the new admin page

## Audit follow-ups from review 78 (Bobby picked all four, Dec 16)
- [x] RF1: every failed approved send alerts the admins' Telegram (one per purpose + error per 15 minutes)
- [x] SB1: an unsubscribed address goes back on the news list only with a typed reason kept in the history (migration 0246, applied)
- [x] EC1: class lists are for that class only; the email page and rules say so
- [x] RS1: race suite uses the real `p2p_trade` kind and installs 0234; P2P release suite installs 0235–0238 from the files
- [ ] Auditor review of this package, then publish
- [ ] Not built (auditor's "consider"): alert when an approval sits used with no transaction id for a few minutes

## P2P story: overview page, deck, PDFs and help (Bobby, Dec 16)
- [x] /p2p/overview: full write-up of how P2P works, linked from the P2P marketplace and Help
- [x] 12-slide P2P deck on /p2p/overview and /p2p/deck, in the existing deck style
- [x] Overview PDF (11 pages) and deck PDF (12 slides), regenerated by `python3 scripts/p2p-export.py`
- [x] Help: 6 new P2P guides (how it works, paying safely, scores, first-time buyers, outside delivery, apps) and 12 new answers
- [x] Every number tied to the P2P rules by tests (src/lib/p2p-guide.test.ts, help-content.test.ts)
- [ ] Auditor look (content only, no money path), then publish
- [ ] Waits on Bobby: real figures (trades done, sellers, volume) and member quotes if he wants them in the deck; none are shown today

## wBTC no longer exists (Bobby, Dec 16)
- [x] Found every place Seeds treated wBTC as live: P2P Bitcoin and the BTC/TSD order book (Ethereum "WBTC" in pool swaps is a different, real coin)
- [x] P2P Bitcoin sends real Bitcoin from the seller's BTC pocket (leg "btc", migration 0247 live, beta testers first, 0.0001 BTC fee limit); built, not published
- [x] BTC/TSD order book refuses new orders and shows a paused notice; the one open tester order is untouched
- [x] P2P overview, deck, both PDFs, write-up and help corrected
- [ ] Auditor review of real-Bitcoin P2P before publishing
- [ ] Funded test: one small real-Bitcoin P2P sale watched to a Bitcoin block, then open to all members (p2pBtcStage → "open")
- [ ] Bobby: confirm the 0.0001 BTC fee limit and testers-first opening
- [x] Bobby chose real Bitcoin for BTC/TSD (Dec 17); native settlement preparation is below, opening stays gated.
- [x] Bobby confirmed wBTC, wETH and wLTC on TEXITcoin are all retired (Dec 17).
- [ ] P2P Bitcoin trade shows "Completed" when the payment is broadcast, not when a block confirms it (same as other P2P coins); decide whether Bitcoin should wait for a block
- [x] Retired wrap desk is read-only history; no creation, deposit QR or unwrap form remains. Legacy /wallet still redirects to /account/balances.

## Retired TEXITcoin wraps and native BTC/TSD (Bobby, Dec 17)
- [x] Retire wBTC, wETH and wLTC across active coin lists, sender checks and old wrap requests; preserve history and unrelated Ethereum tokens.
- [x] Prepare BTC/TSD native Bitcoin settlement, balances, fee protection, two-block confirmation and same-byte recovery; keep opening gated pending audit and a funded test.
- [x] Fence legacy BTC/TSD orders and approvals from the new native market without altering historical trades (0248–0252 installed); exact signed-input fencing and request/tap identities covered.
- [x] Tests and preview checks, corrected overview/deck PDFs, and external-auditor handoff prepared with the saved commit.
- [ ] External auditor clearance and funded native BTC/TSD settlement/recovery test before opening; no publication in this batch.

## Bitcoin audit 79 follow-ups (Bobby, Dec 17)
- [x] NB2: replay a saved withdrawal only after an unknown lookup and more than twenty minutes since sent_at; known mempool payments are not resent.
- [x] NB3: shared fee check before key opening for P2P/exchange and withdrawals; retain signed fee/amount checks and the existing 0.0001 BTC ceiling.
- [x] Seven new regressions, including isolated actual pocket/withdrawal senders and the withdrawal sweep; 17 focused tests pass, full suite 2,622 pass / 87 skip / 0 fail. Build OK; auditor handoff prepared.
- [ ] Independent review before publication; no funded sends or stage changes. NB1 independent database transaction-id hashing and NB4 opening conditions remain separate.

## Audit 80 CW1 — coin waitlist confirmation (Bobby, Dec 17)
- [x] Add single-use email confirmation, private evidence and confirmed-only campaign selection/re-checks.
- [x] Test expiry, replay, unsubscribe preservation, duplicate requests and browser confirmation; prepare auditor handoff.
- [ ] Independent review before publication; no existing-list email blast.

## Seeds Pro audit follow-ups (Bobby, Dec 17)
- [x] PP1: P2P desk still loads when the plan lookup fails (9abb9b9).
- [x] MG1: a Miner gift press now walks the whole member list in groups of 300, so nobody past a fixed count is skipped.
- [ ] R1: one real Pro monthly payment from a tester account before announcing; waits on Bobby.
- [ ] Miner gift email to the 232: draft written, waits on Bobby's choice of when/how to send.
- [x] SW1: subtract paused-swap reservations from older-order cover checks (approved Dec 18).
- [x] Correct trade d9b98833 stored cause to coins_promised (approved Dec 18; no coins move).
- [x] GR2: cap free grants at 13 calendar months in app and SQL (approved Dec 18).
- [x] Add MetaMask/Ledger pocket visibility sentence to wallet link page and help (approved Dec 18).
- [x] Test approved follow-ups and deliver auditor review before publication.
- [ ] Independent auditor review of Dec 18 approved follow-ups before publication.

## P2P USDC mirror sales from one TSD pot (Bobby, Dec 18)
- [x] One Pro seller listing can show TSD and USDC choices; both draw on the same TSD reservation with a 3% conversion cushion.
- [x] Mirror sales have no ordinary $250 per-swap or $1,000/day Seeds cap; ordinary swap accounting and limits stay separate. Bridge minimums/maximums and network-fee rules still apply.
- [x] One exact owner approval covers maximum TSD input and exact USDC delivery; convert only at release and forward only the proved bridge payout. Generic swap stop/reprice actions cannot interrupt it.
- [x] Wait-only recovery: no TSD substitution, cancellation or replacement payment after conversion starts; preserve signed evidence and retry the original USDC delivery.
- [x] Mirror opening and execution are closed by P2P_MIRROR_OPEN; migrations 0263–0268 are applied, with no real mirror trade or payment.
- [ ] Independent auditor clearance, then a small funded test, before the gate can open.
- [x] Pure and five real-PostgreSQL tests, public desktop/phone browser checks, build/typecheck and full suite (2,711 pass, 0 fail) completed; signed-in desk and funded delivery remain untested.

## Spending access expiry with Telegram keep-alive (Bobby, Dec 18)
- [x] Optional, member-chosen end date in Account → Security (Never / 7 / 30 / 90 days); default stays Never.
- [x] At the end date Seeds erases its key and keeps the link as view-only; open orders cancelled, P2P listings off, AI buying paused; unfinished trades, swaps, P2P deals and withdrawals finish first.
- [x] Telegram keep-alive 48 hours and 6 hours before, with one-tap Extend 7 days / Extend 30 days / Let it expire; email when no trusted Telegram chat.
- [x] Migration 0270 applied; 28 rule tests, 8 real-PostgreSQL guard tests, full suite 2,741 pass / 0 fail.
- [ ] Independent auditor review before publication.
- [ ] Signed-in check of the Security card, a real Telegram extend tap and a real expiry (none exercised yet).
- [ ] Bobby to confirm agent-chosen details: 90-day option, 48h/6h reminder times.

## Auditor follow-ups approved by Bobby (Dec 18, second review)
- [x] MB1: marketplace list must not wait on the Honest.Money miner lookup.
- [x] SE2: one sentence in the spending-access text about switching listings back on after extending.
- [x] MM1: click limit on "Start my free Pro month".
- [x] MR4: mirror reserve asset and amount never change after insert (migration).
- [x] MR1: one supervised way out when the bridge refunds or fails a mirror conversion, plus a team alert when a mirror route is held.
- [x] MR5: a restart after a short bridge refund may send at most the approved maximum minus every refund shortfall; the refund amount is recorded (migration 0274). Mirror still closed.
- [x] SI1: coins used by a signed TXC/ISK/LTC payment are held for that payment alone until it is buried (6 confirmations) or proved dead by a confirmed conflicting spend; never freed on a timer (migration 0275, src/lib/utxo/signed-inputs*.ts, two-connection race test). Goes to the auditor before publishing.
- [x] OT2 (Bobby yes Dec 18): a seller asking again from the trade page replaces a lost 24-hour one-tap request with a fresh page request.
- [x] SI2 (Bobby yes Dec 18): the signed-coin sweep treats "unknown to the node" as proof only when the node's transaction index is synced.
- [x] SI3 (Bobby yes Dec 18): supervised release of coins held by a payment no node will accept (non-party admin, fresh code, node proof, permanent-reason list; never automatic, never rebroadcasts).
- [x] SI4 load (Bobby approved Dec 20): ran `bun run scripts/si4-load-older-payments.ts --apply` at 20:34 UTC. 746 saved, 664 buried, 79 already recorded, exactly 3 loaded; no unreadable evidence or refusals. Read-back confirmed records for 04eb40aa (TSD), 406b9c91 (TXC) and 996912dd (TXC). Nothing sent or closed.
- [x] SI4 final-outcome check (re-read Dec 24 01:50 UTC for auditor report 25): the 21:07 UTC Dec 20 sweep marked all three loaded payments dead by confirmed conflict (adee1bcb… 21:07:13, c7e22bfb… 21:07:18, e29351d0… 21:07:23; none confirmed). Trades now: 406b9c91 arbitrated (Close unpayable trade, 21:23 UTC), 996912dd settled (21:26 UTC), 04eb40aa still disputed and waiting for Replace dead payment. Note filed: Seeds-SI4-Final-Outcome-2026-12-24.md.
- [x] Auditor BL1 (Low, report 25; Bobby Dec 24: all three parts) BUILT, not published, waits for the auditor: balance copies never shown past 15 minutes (CACHE_TIMES.balance); TXC/TSD/LTC/ISK/BTC/EVM balance reads return `asOf` only for an older copy and Balances + the pocket table say "as of hh:mm"; TXC falls back to the node coin list when the explorer fails (txc-balance.server.ts, one read at a time per instance). Not covered: the extra coins (DOGE, SOL, …) and ERC-20 token rows carry no "as of"; Overview, Swap and /mobile show no note; signed-in page not seen in a browser; node-scan path not exercised (explorer was up). Tester note on QA-0141 held until live.
- [x] Auditor HY1 (Info, report 25; Bobby Dec 24: yes) BUILT, not published: error reports now carry the browser language and a "translated" marker inside the existing viewport line (errorContextLabel; no schema change).
- [ ] HY1 follow-up: after publish, re-read new #418 entries in Admin → Bugs → Errors; close if they cluster on translated pages, otherwise follow the component stack. Old entries cannot be re-read for this (they never recorded it).
- [x] SI6 (Bobby yes Dec 18): the supervised release refuses when a held coin's address is neither a member pocket nor a known Seeds-operated address.
- [ ] SI3 not yet exercised against a real refused payment or in a signed-in admin session with a code.
- [x] 04eb40aa (Bobby yes Dec 18): prepare the one-time re-send under the auditor's five conditions, including a trade-level guard that refuses another release while a non-dead release exists; auditor review before any re-send.
  - Scoped Dec 18, not built: the same fix is needed for 406b9c91 and 996912dd, so it must be a general "replace a dead payment" team action, not a one-off. Design for the auditor: (1) only for a held trade whose payment row in the fence is `dead`; (2) the admin names the conflicting transaction and Seeds' node must show it spends one of the old payment's coins with 6+ confirmations; (3) one database rule, admin not a party and fresh code, copies the old evidence into a permanent record (one replacement per trade side, ever) and clears it from the trade side, refusing while any non-dead payment exists for that side; (4) the existing Ask to finish then sends through the normal fenced path with the member's own approval; (5) open points to settle first: the old payment's capacity holds (finality-only release) and how the used approval and order cap are treated.

  - Built Dec 18 (auditor accepted the design in report 14): Admin → Team issues → "Replace dead payment" (migration 0277, src/lib/trade-issues/replace-dead*.ts). Archives the dead evidence once; the payment itself goes through Ask to finish with the member's fresh tap. Not usable until SI4 has loaded the three payments and the sweep has closed them as dead.
- [ ] Replace dead payment: auditor review before first use; then, after publish + SI4 load, use it on 04eb40aa (20 TSD) with a non-party admin.
- [ ] 996912dd (19.313 TXC owed): its old payment was refused as dust because of a 0.00000877 TXC change output; before asking the member to pay again, confirm the TXC sender no longer builds a dust change.
- [x] Auditor DN2 (Low, report 15; Bobby yes Dec 19): floor measured on Seeds' TXC and ISK nodes = 5,460 units (utxo/dust.ts); smaller change goes to the fee, amounts under the floor refused before signing, welcome-gift builder aligned, node acceptance check (assertNodeAccepts) before anything is recorded on pocket, withdrawal and exchange sends. Auditor closed it in report 16 (cleared head 7b1418a); 996912dd may be paid again only after publish, the SI4 load and the sweep.
- [x] Auditor DN1 (Low; Bobby yes Dec 19): order minimum 0.0001 (10,000 units) is above the measured 5,460 floor; dust.test.ts ties order-filters.ts to the floor so neither can change alone. Auditor closed it in report 16.
- [ ] Trade 406b9c91 (Bobby yes Dec 19; auditor design accepted, report 16): "Close unpayable trade" team action BUILT to the seven conditions (migration 0278, close-unpayable*.ts, Admin → Team issues). Auditor cleared it at `7b9b736` (report 17, replica-tested, `arbitrated` status confirmed). Remaining, in order: publish → SI4 load + sweep records the old payment dead → a non-party admin with a fresh code closes it, entering the conflicting transaction id and Bobby's approval text.
- [x] Auditor UC1 (Bobby yes Dec 19): built the shared network-floor check into Replace dead payment (0279). Native TXC/ISK debts below 5,460 units are refused before evidence is cleared; missing/mismatched native amounts fail closed. TSD-on-TXC is unchanged. Database boundary and close-after-refusal tests added.
- [x] UC1 first publication: auditor report 18 (Dec 19) closed UC1 and cleared `688fb3a` for publishing with no new findings; verified on his full-schema replica (5,452 refused and still closable, 5,460 replaceable, TSD-on-TXC replaceable, mismatched native amount refused). Order unchanged: Bobby publishes → SI4 load → sweep marks old payments dead → non-party admin repairs 04eb40aa and 996912dd, closes 406b9c91.
- [x] Auditor DN3 (Low, report 16; Bobby yes Dec 19): TXC unwrap minimum now the 5,460 floor imported from utxo/dust.ts (MIN_UNWRAP_UNITS and WRAPPED_NATIVES.TXC.minBridge); quote and start refuse an amount (or agreed minimum) the bridge can't pay out; a smaller step-1 receipt is kept in the pocket with its own message. Awaiting auditor review.
- [ ] SI1 follow-up: signed payments made before the fence that are still waiting are not in the record; decide with the auditor whether to load them from saved evidence.
  - Scoped Dec 18 (nothing built yet): every TXC/ISK/TSD spend reads coins through loadUtxosFor (utxo/io.server.ts) and sends through broadcastFor or omniSimpleSend, so the registry belongs at those three points. loadUtxosFor already drops coins spent in the node's waiting list, so the gap is a payment that was signed and saved but whose send never reached the node.
  - Open design question to settle first: when to release. Paths that re-sign after a refused send (gift, token launch, withdrawals) would lock themselves out unless a definite node refusal releases the coins, while paths that resend the same saved bytes (trade payments, TSD routes) must keep them held. Read src/lib/pocket-send/trade.server.ts and the confirmation worker before choosing.

## Local P2P cash search and postal codes (Bobby, Dec 18)
- [x] Add an optional public postal code immediately after Country in the trader profile and show it on seller locations.
- [x] Add marketplace country / region / postal-code matching, including international formats and postal prefixes, for use with Cash in person; the region filter is shareable in the URL.
- [x] Add the seller's postal code to the public P2P offers API and its human documentation, without exposing any new private profile fields.
- [x] Migration 0272 applied; 2,755 tests pass / 0 fail; signed-in profile (no save), marketplace search, API shape and docs checked in Chromium.
- [ ] Independent auditor review before publication; no real postal code was saved during the check, so a non-null live API value remains untested.

## One-tap P2P approval (Bobby, Dec 18)
- [x] Buyer marks paid → seller's Telegram alert is the Tap to Approve button (no sign-in)
- [x] Seller can reply with a payment screenshot; saved to the trade record
- [x] Seller switches one-tap on themselves in the P2P desk (Bobby, Dec 18); off by default, fresh code to switch on
- [ ] Bobby to confirm: 24-hour button life
- [ ] Auditor review before publishing; then one real trade end to end (tap + screenshot)

## Onramp manifesto (Bobby, Dec 19)
- [x] Create /onramp: "FINTECH HAS FAILED YOU", founder-reported Nectar Give first-purchase failure, documented rail restrictions, lawful-industry examples and P2P TSD integration pitch.
- [x] Keep current capability claims honest: seven supported payment categories, no guaranteed timing/finality of fiat, no-login connected-app access still pending; no money-flow changes.
- [x] Verify desktop/mobile presentation in dark/light, About navigation, expandable FAQ and /api#p2p integration link; auditor handoff supplied. Publication still requires independent review.

## Connected-app P2P buying (Bobby, Dec 18)
- [x] Confirm current flow: public offers need no login; opening a trade and its private room require a verified Seeds session. Bobby chose approved-app identity proof, not guest buying.
- [x] Check current Honest.Money API: approved requester/audience pairs can transfer one-use, purpose-bound member identity through remote handoff verification; this is explicitly not a sign-in session or spending authority.
- [x] First app: Cannabis Coins (Bobby), https://cannabiscoins.com, stable HME code cann. Inspected read-only snapshot b8b431e1: /get-tsd sends plain offer/to/app links through seeds-buy-link.ts, no identity proof; the page depends on an unlocked local wallet, not an HME session. HME-linked accounts separately have a server-verified permanent member identity.
- [x] Cannabis Coins returned sender contract v2 (their 5461fea, Dec 18): member UUID via HME handoff or full TSD address signature; Seeds reply with requested changes is in Files (Seeds-Reply-Cannabis-Coins-Buyer-Access-2026-12-18.md). Nothing built on Seeds.
- [x] Bobby confirmed wallet-only rules: every seller accepts verified wallet-only buyers (no seller opt-in); one open trade per wallet-only buyer, no extra size cap, seller listing minimum/maximum apply.
- [ ] Enforce the one-open-trade wallet-only rule atomically in the connected-app receiver and test concurrent starts; preserve seller listing limits.
- [ ] Integration prerequisites: HME approval of cann→seeds P2P purpose, partner credential, coordinated sender contract and auditor clearance.
- [ ] Coordinate Cannabis Coins sender changes in that project's chat (snapshot is read-only here), including wallet-only buyer proof and secure request state. Confirm approved cann→seeds handoff purpose and permissions in Honest.Money before using HME tickets. Do not repurpose receiving_setup as trade authorization or force wallet-only users to join HME.
- [ ] Implement the verified handoff and narrowly scoped buyer access without a separate Seeds login, preserving address confirmation, seller approval, private messages, buyer rules and dispute access. Waits on coordinated sender/proof contract and approved HME scope; preparation handoff is in Files (Seeds-Cannabis-Coins-P2P-Handoff-2026-12-18.md).
- [ ] Auditor BA1/BA2 (Dec 18, report 14), to build into the receiver: exact Origin + fetch-metadata checks, single-use challenge consumed on delivery, no cookie before the tap, __Host- cookie, full address on every screen, signed text 'Seeds P2P buyer access v1' that the HME link proof can never accept, a proven address never maps to a member account, sign-in-less buyer rows refused by every other P2P function, one-open-trade rule in the database. Bobby (Dec 18): at most 5 wallet-only buyers per seller at a time, enforced in the database; per-partner rate limit on challenges and pending requests.
- [ ] Exercise tampering, replay, wrong destination, identity conflicts and end-to-end private trade access; provide auditor handoff before publication. No real trade for testing without Bobby's approval.
- [x] Seeds: remove the remaining seller-page "offline right now" warning; available listings show ✓ Online only for recent desk activity and no status otherwise. Verified on Cory's available seller page.
- [ ] Cannabis Coins: its /get-tsd page still prints "Offline" whenever seller.online is false (read-only snapshot ad113db5). Change it in that project's chat to show ✓ Online only when true and no status otherwise; do not mark every seller online.

## Bug sweep (Bobby, Dec 19)
- [x] Dec 23 payment prevention: preserve an unsigned trade approval only on the capacity writer's explicit contention refusal; existing minute watcher retries until finality clears the competing hold. Never release pending coins or revive errored approvals. Regression tests cover contention, other assets, signed evidence, uncertainty and retry cutoff.
- [ ] Independent auditor review/publication of Dec 23 payment prevention. Conservative double-counting during pending withdrawals remains until finality; removing it safely needs separate accounting design, not early release. Trade 446053be remains disputed and needs guarded recovery with fresh approval; no recovery was attempted.
- [x] Pass 1 (Dec 19): QA-0139 fixed (every resting order always listed; my-orders.ts, tested) → ready for retest. QA-0124 message corrected (Call off puts limit orders back on the book) → investigating.
- [x] Crossed-book close-reason fix (Bobby approved live application Dec 20): migration 0280 allows `below_minimum` alongside all prior reasons. Live rule read back validated. Real disposable PostgreSQL regression reproduces the old rejection and exercises maker, taker and old-crumb writes after the exact migration; 8 focused tests pass. QA-0124/0125 ready for retest with visible notes; QA-0113 noted but older held trade remains open. Auditor review after application still required; no existing order or trade repaired.
- [ ] QA-0124/0125 crossed book: orders put back by Call off (restoreFills) or left resting are never re-matched (live example Dec 19: ISK_TSD bid c356fa1d 0.05 x 1 vs ask 1101fae9 0.05 x 5000). Trading-engine change: needs Bobby's decision + auditor.
- [ ] Not yet looked into (need data research, not code): QA-0141 (TXC not shown 3h after settle), QA-0137 (ZCU deposit 0x0724c3dc…), QA-0129 (Spark registration shows old class), QA-0083, QA-0089. Remaining open reports are support questions, feature requests or held trades already tracked above.
- [x] Answered Bobby (Dec 19): Project monitoring (finds, never auto-fixes) or a daily Automation; recommended display/wording fixes only, preview only, money paths wait for him. Not set up — waits on Bobby.
- [x] Auditor reports 19+20 (Dec 20): `e71553f` cleared, CB1 closed (0280 exactly the cleared fix). CB3 = auditor recommends cancel-and-re-place first, sweep only if crossed books keep appearing (six conditions in report 19).
- [x] Auditor CB4 + CB2 (built Dec 20, Bobby approved; migration 0281 comment-only, order-close-reason-drift.test.ts, orderStatusLabel, taker final-update error log): constraint comment listing all seven close reasons; file-reading drift test (every `cancel_reason` literal under src/ must be in the latest `orders_cancel_reason_known`); activity label for `below_minimum`; read + log the error on the matcher's final taker-order update.
- [x] CB2 stale-taker query run read-only Dec 20: auditor's status filter ('cancelled','failed') names values trades never hold; with called-off trades (timed_out/refunded) excluded on both maker and taker sides, no order under-records its fills. Its three hits (7cda1fe3, 1202c327, 851e4a0d) are called-off trades whose size went back to the book. Nothing to repair.
- [x] Separate, older oddity found by that check (Bobby Dec 20: leave it alone — 200 stays on sale, member can cancel and re-place): ZCU_TSD sell 4d99ad70 (Nov 23, 1,000 at 0.19) shows 800 filled but its only trade e2ee1717 was called off Nov 30 — 200 rests where 1,000 arguably should. Not CB2; untouched.
- [x] Pass 2 (Dec 24, prepared, not published): QA-0148 Swap offers the two open swaps through USDC when a one-tap TSD pool route is paused (swap/pause-detour.ts, tested); QA-0147 ZCU deposits read from the ZeroChill explorer's address history (zcuDeposits/readZcu; older ZCU balance-watch rows hidden at read time); QA-0144 seller score: a team release the seller asked for, or one forced after a recorded Seeds error, is not a lost dispute and its wait is not the seller's speed (p2p-score.ts, tested).
- [ ] Auditor review + publication of pass 2; after it is live, add the tester notes on QA-0144/0147/0148 and move them to ready for retest.
- [ ] Left open by pass 2: "nothing sent" stalled starts (auto cause worker_cut_off; Dec 23 trades 0815496c, 6bdd7bbb, b9755a4b; QA-0146's four TXC trades Dec 19–21 are the same pattern) — the one restart ran, nothing was sent and no error was recorded, so the cause needs live server logs from the moment it happens; QA-0142 restored crossed orders (Bobby's decision + auditor, see QA-0124/0125 line); held trade 446053be supervised recovery; recurring page error "can't access property component" (34 times, cause unconfirmed).
- [x] Auditor report 27 follow-ups (Dec 24, Bobby approved all four, prepared, not published): SC1 the seller score is now decided by the admin's recorded ruling — `p2p_trades.release_for_seller` (migration 0283) is set when the team closes a case, by the emergency-release function (migration 0282 adds the same statement to its evidence row) and by the dispute ruling, and p2p-score.ts reads it (tested); cases closed before the field fall back to the evidence on the trade, so QA-0144's seller is still not penalised. TF1 the TXC display balance claims one shared `shared_cache_claim` lease before scanning the node, so the whole deployment runs one scan at a time instead of one per instance (nodeScanAllowed, tested). ZD1 readZcu pages to the explorer's oldest deposit (40 pages / 30 s cap) and reports the backfill incomplete when it stops early, like the TXC and Alchemy readers. BL2 the balance note says "last read at hh:mm".
- [ ] Auditor review + publication of the report-27 follow-ups; after they are live, add the tester notes on QA-0144/0147/0148 and move them to ready for retest.
