// Admin → Launch readiness checklist. Static, display-only: it changes no switch.
// Keep it in step with roadmap.md when an item is finished or added.
export type Status = "done" | "doing" | "waiting" | "todo";
export type Item = { title: string; status: Status; note?: string };
export type Section = { id: string; title: string; why: string; items: Item[] };

export const STATUS_LABEL: Record<Status, string> = {
  done: "Done",
  doing: "In progress",
  waiting: "Waiting on Bobby / auditor",
  todo: "Not started",
};

export const SECTIONS: Section[] = [
  { id: "members", title: "Member system", why: "Plans, levels and profiles every other feature hangs off.", items: [
    { title: "Decide what “member system” covers (levels, profiles, perks, badges)", status: "waiting", note: "Needs Bobby's list." },
    { title: "Member levels stored on the server and checked on every paid feature", status: "todo" },
    { title: "Member profile page shows level, plan, renewal date and history", status: "todo" },
    { title: "Admin view to see and adjust a member's level, with a change log", status: "todo" },
  ]},
  { id: "billing", title: "Billing system (Seeds Free, Starter $9, Pro $99 monthly)", why: "Paid plans renewed with an approval, never a silent charge.", items: [
    { title: "Monthly billing, 3-day grace period, member picks TSD/TXC/USDT/USDC each bill", status: "done", note: "Rules agreed Dec 13." },
    { title: "Feature list for each plan", status: "waiting", note: "Bobby's list is on its way." },
    { title: "Seeds receiving addresses for renewal payments", status: "waiting", note: "Public addresses only." },
    { title: "Billing page: Seeds Free / Starter $9 / Pro $99 through NectarPay, a year = 13 months for the price of 12, reminders, payment history", status: "done", note: "Updated Dec 17; Pro open to everyone, Starter testers only. Awaiting auditor." },
    { title: "P2P offers need Seeds Pro; seller program page and payment-methods training", status: "done", note: "Built Dec 17, not published. Awaiting auditor and a real Pro payment test." },
    { title: "Starter bundles and next-class registration shown on Billing", status: "done", note: "Built Dec 17; bundles are display-only until price, delivery and audit are settled." },
    { title: "Admin view of subscribers and plan payments", status: "todo" },
    { title: "“Your $X is due — approve?” message with exact coin, amount and expiry", status: "todo" },
    { title: "Paid features switch on only after the payment confirms", status: "todo" },
    { title: "Auditor review plus small real renewal tests for every coin", status: "todo" },
  ]},
  { id: "subaccounts", title: "Sub-accounts", why: "Separate pockets or team members under one membership.", items: [
    { title: "Decide what sub-accounts are for (own pockets, team logins, or both)", status: "waiting", note: "Needs Bobby's direction." },
    { title: "Design how coins, approvals and limits work for each sub-account", status: "todo" },
    { title: "Build, test and send to the auditor", status: "todo" },
  ]},
  { id: "ai", title: "Improved AI baskets", why: "Seeds AI buying for every member, safely.", items: [
    { title: "AI baskets planned for all members and every swappable coin", status: "doing", note: "Dec 5 plan." },
    { title: "ISK/ZCU daily prices from Uniswap pools; new starter list", status: "done" },
    { title: "Plain-English explanation for every AI setting", status: "doing" },
    { title: "Real AI buying for non-testers (currently testers only)", status: "todo", note: "Needs funded tests and auditor clearance." },
    { title: "Better basket ideas: rebalancing, strategy reviews, subscriber AI tools", status: "todo" },
  ]},
  { id: "routes", title: "Additional routes & expert mode", why: "Backup paths when THORChain or Maya are down.", items: [
    { title: "Full A-to-B route review (2,756 combinations)", status: "done" },
    { title: "Direct TSD swaps open to all members", status: "done", note: "$250 per swap / $1,000 a day for non-testers." },
    { title: "Find every route candidate and label unavailable ones honestly", status: "todo" },
    { title: "TSD → USDC → Uniswap round trip (compound TSD routes)", status: "todo", note: "Still paused; needs review and funded test." },
    { title: "Base and BNB Chain pool routes; Relay and TON combinations", status: "todo" },
    { title: "TSD Bridge Base payouts (ask TSD Bridge team)", status: "waiting" },
    { title: "Circle CCTP Standard primary + LI.FI backup for Ethereum ↔ Base USDC", status: "waiting", note: "Both tester openings are live. LI.FI all-member candidate prepared separately; Circle remains tester-only. Needs auditor clearance and the LI.FI Base → Ethereum funded test before publication." },
    { title: "Across execution (today it is price preview only)", status: "todo" },
    { title: "Expert-mode backup routes for paying subscribers", status: "todo" },
  ]},
  { id: "restrictions", title: "Orderly removal of restrictions", why: "Open each feature on its own, never one big switch.", items: [
    { title: "Inventory of every launch limit and pause", status: "done", note: "Dec 13." },
    { title: "Owner switch for every money path (Admin → Trading → Paths)", status: "done", note: "Dec 25: each path is Off, early access only, or open, changed in the admin page with notes and a history. Deploying changes nothing: every path starts as production ran it before. Dec 26: a member page left open now redraws when a switch changes (it used to keep its old notice until something else redrew it). Checked in a signed-in browser on a copy of the server stack, both directions, after a failed refresh and on coming back to the tab. Not yet on the live server." },
    { title: "BTC / TSD book and P2P USDC payout: early-access stage", status: "done", note: "Dec 25: both can be opened to early-access accounts only. Both still start off and neither has had a funded test. A trade already under way finishes if the switch is turned off. While the Bitcoin book is in early access, other members' orders are off the book." },
    { title: "Emails: a send is saved whole or not at all, and an unfinished send can be finished or cancelled", status: "done", note: "Dec 26 (audit SEEDS-017): migrations 0288 to 0292, which must be applied before this version starts. An email being sent now can't be marked as not sent. Tried on screen with a mail sink on a copy of the server stack; not with the real mail account." },
    { title: "PIN notice: one send owns each member, and a send result is never reported before it is saved", status: "done", note: "Dec 26 (audits SEEDS-019, SEEDS-020): two overlapping sends can't skip everyone, and an email accepted by the mail service but not recorded is shown for the admin to record. Rehearsed with a mail sink on a copy of the server stack: the data API was taken away right after acceptance and the emails were recorded from the page." },
    { title: "Emails: recovery after an outage changes only what the admin ticked, and reports what is stored", status: "done", note: "Dec 26 (audit SEEDS-020, round 6): cut-off emails are settled one by one with the line reference from the server log; a late confirmation cancels a waiting replacement instead of claiming success; failures are counted apart from emails that aren't settled. Migration 0291. Tried in a signed-in browser on a copy of the server stack, with the tab closed and the lines settled from the server log." },
    { title: "Emails: no clear answer from the mail service is not a failure", status: "done", note: "Dec 26 (audit SEEDS-020, round 7): a timeout or lost answer leaves the email unresolved and out of any new send until an admin records it as sent or marks it as not sent. Migration 0292. Tried in a signed-in browser against a mail sink on a copy of the server stack." },
    { title: "PIN reset leaves alone every PIN set after the server move", status: "done", note: "Dec 26: the reset takes a cut-off time and wipes only PINs last set before it (migration 0293). Members who already set a new PIN keep it and get no notice. Tried in a signed-in browser on a copy of the server stack." },
    { title: "Deploy rehearsal without a staging server", status: "done", note: "Dec 26: scripts/rehearsal builds a throwaway copy of the server stack. The server's migration runner applied 0284 to 0293, and the version on main kept working on the migrated database. Still to do on the server itself: the same migration rehearsal on a restored copy of the real database. Steps in docs/release/launch-runbook.md." },
    { title: "PIN notice: checked again before every batch", status: "done", note: "Dec 26 (audit SEEDS-015): a member who set a new PIN after the list was saved is skipped. Not yet rehearsed in a mail sandbox." },
    { title: "Compound TSD routes, native sell-back, BTC / TSD book, P2P USDC mirror", status: "todo", note: "Off as shipped. Each needs its funded test (steps on the Paths page) and the independent audit before it is opened." },
    { title: "THORChain/Maya sends, pools, two-step, Relay, HYPE, wrapped buys, TRON USDT, Monero, Bitcoin on P2P, Circle, PIN approvals, token launches", status: "doing", note: "Early access only as shipped. Bobby tests each one and opens it on the Paths page when it works." },
    { title: "Member swap caps", status: "done", note: "Dec 25: switched off for every member (SWAP_CAPS_ON). Limits return with the paid plans." },
    { title: "Withdrawal dollar limits", status: "done", note: "Dec 25: switched off for every member (WITHDRAW_AMOUNT_LIMITS_ON). Each level's wait and two-factor rule stay. Limits return with the paid plans." },
    { title: "Limits by paid plan", status: "todo", note: "Next: swap and withdrawal limits set per plan." },
    { title: "Report paying subscriptions back to mineTXC", status: "todo", note: "Parked by Bobby, Dec 25. How and what to report is still to be decided." },
    { title: "Seeds Lend (off)", status: "todo", note: "Rules still to be worked out." },
    { title: "Welcome TXC gift (off)", status: "todo" },
    { title: "Remove beta banner and beta copy", status: "done", note: "Dec 25: banner, countdown and beta wording removed; the group is now called early access." },
    { title: "Keep forever: approvals, 2FA, withdrawal holds, fee caps, price floors, reservations", status: "done", note: "These are protections, not launch limits." },
  ]},
  { id: "classes", title: "Better cryptoU / To the Moon class integration", why: "Classes feed members straight into Seeds.", items: [
    { title: "Decide what integration means (single sign-in, seats, progress, perks)", status: "waiting", note: "Needs Bobby's direction." },
    { title: "Spark class Jan 16–17 2027 ready (seats, agenda, handouts)", status: "doing" },
    { title: "Past classes page and recordings", status: "doing" },
    { title: "Class attendees get a guided Seeds setup and starter perks", status: "todo" },
    { title: "Show class progress / certificates on the member's account", status: "todo" },
  ]},
  { id: "open", title: "Everything else on the list", why: "Open items still on the roadmap.", items: [
    { title: "Studio36 homepage and SEEDS coin waitlist", status: "waiting", note: "Review 80 cleared the homepage and original waitlist. CW1 email confirmation is now prepared: confirmed-only coin campaigns, single-use 48-hour link, 24-hour resend cooldown. Follow-up review required before publication." },
    { title: "Finish the 100 TSD order-book buy settlement (36.76 TSD unsent, disputed)", status: "doing" },
    { title: "Two order-book recovery fixes from the auditor", status: "todo" },
    { title: "One-tap anything → TXC/ISK/ZCU", status: "doing" },
    { title: "Trade approval choice: PIN, Telegram tap or both (approve-mode links blocked)", status: "doing" },
    { title: "Remaining coin withdrawals (Stellar, TON, Sui, TRON) and “Confirmed” status for every coin", status: "doing" },
    { title: "Monero on P2P and Bobby's personal Monero test", status: "waiting" },
    { title: "Real Bitcoin on P2P: audit, then one small funded sale watched to a Bitcoin block", status: "waiting", note: "All three TEXITcoin wraps are retired. Real Bitcoin P2P is testers-first; native BTC/TSD stays paused pending audit and funded testing." },
    { title: "Bitcoin audit 79: quieter withdrawal retries and fee check before key opening", status: "waiting", note: "Prepared for independent review. Known pending payments are not resent; the existing fee ceiling also applies to withdrawals. No Bitcoin stage changes." },
    { title: "Advertiser portal phase 1", status: "doing" },
    { title: "Coin listings: goal of 1,000 paid listings", status: "doing" },
    { title: "Whitepaper approval (still unlinked draft)", status: "waiting" },
    { title: "Phone experience (/mobile) approved before going site-wide", status: "waiting" },
    { title: "Scaling for 50,000+ members", status: "doing" },
    { title: "Fresh security scan and auditor sign-off before launch", status: "todo" },
  ]},
];

export function progress(items: Item[]) {
  const done = items.filter((i) => i.status === "done").length;
  return { done, total: items.length, pct: items.length ? Math.round((done / items.length) * 100) : 0 };
}
