/**
 * Team reset of Seeds PINs and the notice that goes with it (pure, tested; no I/O).
 *
 * After the Dec 2026 server move the stored PINs could no longer be checked, so the team wipes
 * them (database function team_reset_approval_pins, migrations 0284 and 0293) and tells the members that
 * reset wiped to set a new one. The notice is sent from Admin → Communication → Email so the send
 * and every recipient are kept under Sent emails.
 */
import type { Draft, Person } from "@/lib/email-admin";

/**
 * The notice goes to one identified reset (a "batch"), never to "everyone with a PIN": the audience
 * key is pin_reset:<batch id>. The bare word is used only to render previews and tests.
 */
export const PIN_RESET_AUDIENCE = "pin_reset";
const BATCH_KEY = /^pin_reset:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
export const pinResetAudience = (batchId: string) => `${PIN_RESET_AUDIENCE}:${batchId}`;
/** The batch id inside an audience key, or null when the key isn't a reset batch. */
export function pinResetBatchOf(key: string): string | null { return BATCH_KEY.exec(key)?.[1] ?? null; }
export function pinResetAudienceLabel(resetAt: string): string {
  const day = new Date(resetAt).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return `Members whose Seeds PIN was reset on ${day}`;
}

/** One member wiped by a batch. `email` is null when the account has no real address. */
export type NoticeMember = { userId: string; email: string | null; name: string | null };
export type NoticePlan = {
  /** Members this batch wiped. */
  affected: number;
  /** Who a send now would reach. */
  recipients: Person[];
  /** Left out: already set a new PIN, so the notice would be wrong for them. */
  alreadySet: number;
  /** Left out: this batch's notice is already sent or waiting to send to them. */
  alreadySent: number;
  /** Left out: no real email address on the account. */
  noEmail: number;
};
/**
 * Who gets a batch's notice now. Only members the batch wiped are ever considered, so a member
 * from an earlier reset or one who set their first PIN afterwards can't be reached by it.
 * One reason per member, in this order: already set a new PIN, already sent, no email address.
 * A member whose earlier send failed is not "already sent" and is offered again.
 */
export function pinNoticePlan(members: readonly NoticeMember[], facts: { hasPinNow: ReadonlySet<string>; notified: ReadonlySet<string> }): NoticePlan {
  const plan: NoticePlan = { affected: 0, recipients: [], alreadySet: 0, alreadySent: 0, noEmail: 0 };
  const seen = new Set<string>();
  for (const m of members) {
    if (seen.has(m.userId)) continue;
    seen.add(m.userId);
    plan.affected++;
    if (facts.hasPinNow.has(m.userId)) plan.alreadySet++;
    else if (facts.notified.has(m.userId)) plan.alreadySent++;
    else if (!m.email) plan.noEmail++;
    else plan.recipients.push({ userId: m.userId, email: m.email, name: m.name });
  }
  plan.recipients.sort((a, b) => (a.userId ?? "").localeCompare(b.userId ?? ""));
  return plan;
}
/** One line per recipient in a fixed order. The server hashes this so "what I looked at" and "what is sent" can be compared. */
export function recipientSetText(people: readonly Person[]): string {
  return people.map((p) => `${p.userId ?? ""} ${p.email}`).sort().join("\n");
}
/** Message states that mean "this member has the notice or is about to get it". A failed or skipped line is not one. */
const NOTIFIED_STATES: readonly string[] = ["queued", "sending", "sent"];
export function notifiedMembers(messages: readonly { user_id: string | null; status: string }[]): Set<string> {
  return new Set(messages.filter((m) => m.user_id && NOTIFIED_STATES.includes(m.status)).map((m) => m.user_id as string));
}
/** Delivery so far, counted from the stored message lines (not from the reset count). */
export type NoticeDelivery = {
  sent: number; failed: number;
  /** Saved and not handed to the mail service yet. */
  waiting: number;
  /** Handed over, or being handed over, with no stored answer: being sent now, or outcome not known. */
  unsettled: number;
};
export function deliveryCounts(messages: readonly { status: string }[]): NoticeDelivery {
  const n = (state: string) => messages.filter((m) => m.status === state).length;
  return { sent: n("sent"), failed: n("failed"), waiting: n("queued"), unsettled: n("sending") };
}
const people = (n: number) => `${n} ${n === 1 ? "member" : "members"}`;
/** The lines the admin panel shows for one reset: affected, who a send reaches, who is left out and why, and delivery. */
export function noticeCountsText(r: { affected: number; toSend: number; alreadySet: number; alreadySent: number; noEmail: number; delivery: NoticeDelivery }): { affected: string; toSend: string; left: string[]; delivery: string } {
  const left: string[] = [];
  if (r.alreadySet) left.push(`Left out: ${people(r.alreadySet)} already set a new PIN.`);
  if (r.alreadySent) left.push(`Left out: ${people(r.alreadySent)} already sent this notice, or waiting in a send.`);
  if (r.noEmail) left.push(`Can't be reached: ${people(r.noEmail)} with no email address on the account.`);
  const d = r.delivery;
  return {
    affected: `This reset wiped the PIN of ${people(r.affected)}.`,
    toSend: r.toSend ? `A send now would go to ${people(r.toSend)}.` : "Nobody is left to send to.",
    left,
    delivery: d.sent || d.failed || d.waiting || d.unsettled
      ? `Emails so far: ${d.sent} sent, ${d.failed} failed, ${d.waiting} waiting${d.unsettled ? `, ${d.unsettled} not settled` : ""}. A failed one is offered again.`
        + (d.unsettled ? " One that is not settled is being sent now, or its outcome is not known: open the email under Sent emails. That member is in no new send until it is settled." : "")
      : "No notice has been sent for this reset yet.",
  };
}
/**
 * Why a notice that was approved and saved must not go out now, checked again before every batch
 * (audit SEEDS-015). The notice tells a member their PIN was wiped; it must not reach someone who
 * has already set a new one, or who already has this notice from another send. Only ever removes.
 */
export const NOTICE_SKIP = {
  hasPin: "Set a new PIN before this was sent, so the notice no longer applies.",
  notInReset: "Not part of this PIN reset.",
  inAnotherSend: "Already has this notice from another send.",
} as const;
export function noticeSkipReason(p: { inReset: boolean; hasPinNow: boolean; inAnotherSend: boolean }): string | null {
  if (!p.inReset) return NOTICE_SKIP.notInReset;
  if (p.hasPinNow) return NOTICE_SKIP.hasPin;
  if (p.inAnotherSend) return NOTICE_SKIP.inAnotherSend;
  return null;
}
/** Was send a started before send b? By time, then by id, so any two sends always have one order. */
export function sendIsEarlier(a: { id: string; created_at: string }, b: { id: string; created_at: string }): boolean {
  const [ta, tb] = [Date.parse(a.created_at), Date.parse(b.created_at)];
  return ta !== tb ? ta < tb : a.id < b.id;
}
export const PIN_NOTICE_CHANGED = "The list of members for this notice changed since you looked at it. Nothing was sent. Check the list above and send again.";

/** Typed by the admin before the wipe runs. */
export const PIN_RESET_CONFIRM_WORDS = "RESET PINS";
export const PIN_RESET_REASON_MIN = 10;
export const PIN_RESET_REASON_MAX = 200;
export const PIN_RESET_DEFAULT_REASON = "Server move: stored Seeds PINs can no longer be checked";

/**
 * When Seeds moved servers (UTC). A PIN last set before this can no longer be checked. One set
 * after it works, so a reset must leave it alone (migration 0293).
 */
export const PIN_RESET_DEFAULT_CUTOFF = "2026-12-25T19:10:00.000Z";
export const PIN_CUTOFF_FORMAT = "YYYY-MM-DD HH:MM";
/** The cut-off as the form shows it: "2026-12-25 19:10", always UTC. */
export function cutoffText(iso: string): string {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 16).replace("T", " ") : "";
}
/** The typed cut-off as an exact UTC time, or null when it isn't a real date and time. */
export function parseCutoff(text: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/.exec(text.trim());
  if (!m) return null;
  const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00.000Z`;
  const t = Date.parse(iso);
  // A date that doesn't exist (Feb 30, hour 25) is refused, not rolled over to another day.
  return Number.isFinite(t) && new Date(t).toISOString() === iso ? iso : null;
}
/** The one problem that is only a prompt: it is not shown until the admin starts typing the words. */
export const PIN_RESET_WORDS_PROBLEM = `Type ${PIN_RESET_CONFIRM_WORDS} to confirm.`;
export const PIN_CUTOFF_PROBLEM = {
  format: `Give the time as ${PIN_CUTOFF_FORMAT}, in UTC.`,
  future: "The time can't be in the future. A reset only reaches PINs that are already stored.",
  none: "No stored PIN was last set before that time, so there is nothing to reset.",
} as const;
/** What the reset would do, in the words the panel and the dialog show. */
export function pinCutoffCountsText(p: { cutoff: string; before: number; since: number }): { before: string; since: string } {
  const at = `${cutoffText(p.cutoff)} UTC`;
  return {
    before: p.before === 0
      ? `No stored PIN was last set before ${at}.`
      : p.before === 1
      ? `1 member has a PIN last set before ${at}. It would be reset.`
      : `${p.before} members have a PIN last set before ${at}. They would be reset.`,
    since: p.since === 0
      ? "No member has set a PIN since then."
      : p.since === 1
        ? "1 member has set a PIN since then. It is left alone and that member gets no notice."
        : `${p.since} members have set a PIN since then. They are left alone and get no notice.`,
  };
}

/**
 * Why the reset can't run, or null. `cutoff` is the typed text; `before` is how many stored PINs
 * are older than it, when that is known. The database repeats the reason and the time checks.
 */
export function pinResetProblem(p: { confirm: string; reason: string; cutoff: string; before: number | null; now: number }): string | null {
  const at = parseCutoff(p.cutoff);
  if (!at) return PIN_CUTOFF_PROBLEM.format;
  if (Date.parse(at) > p.now) return PIN_CUTOFF_PROBLEM.future;
  if (p.before === 0) return PIN_CUTOFF_PROBLEM.none;
  const r = p.reason.trim();
  if (r.length < PIN_RESET_REASON_MIN) return "Say why in a few words.";
  if (r.length > PIN_RESET_REASON_MAX) return `Keep the reason under ${PIN_RESET_REASON_MAX} characters.`;
  if (p.confirm.trim() !== PIN_RESET_CONFIRM_WORDS) return PIN_RESET_WORDS_PROBLEM;
  return null;
}
/** True when the form must say why the reset can't run: always for a wrong time or reason, and for the words once typing has started. */
export function pinResetProblemShown(problem: string | null, confirm: string): boolean {
  return problem !== null && (problem !== PIN_RESET_WORDS_PROBLEM || confirm.trim().length > 0);
}

/**
 * The notice, ready to load into the email form. Every step matches what the Security page asks
 * for today: a PIN can be set only within 15 minutes of linking the wallet (pinLinkFresh), and
 * sends fall back to the Telegram tap while no PIN is set (effectiveMethod).
 */
export const PIN_RESET_DRAFT: Draft = {
  subject: "Please set a new Seeds PIN",
  eyebrow: "Account notice",
  body: [
    "Hi {first},",
    "Seeds moved to new servers, and it is **much faster** now.",
    "One thing did not come across in the move: **your Seeds PIN was wiped**, so your old PIN no longer works. Your coins, your wallet and your balances were not touched.",
    "## Set a new PIN",
    [
      "- Sign in to Seeds and open **Account → Security**.",
      "- Link your trading wallet again. Linking moves no coins.",
      "- Set a new 6-digit PIN within 15 minutes of linking.",
    ].join("\n"),
    // A member can set a PIN in the seconds between the last check and their email going out (audit round 5).
    "If you have already set a new PIN since the move, you're done. You don't need to do anything else.",
    "> Until you set a new PIN, Seeds asks for your Approve tap in Telegram instead. If you approve with a PIN only and have not connected Telegram, you can't approve trades, swaps or withdrawals until your new PIN is set.",
    "Nobody from Seeds will ever ask for your PIN or your recovery phrase. If anything looks wrong, reply to this email.",
  ].join("\n\n"),
  buttonLabel: "Set my new PIN",
  buttonUrl: "https://seeds.honest.money/account/security",
};
