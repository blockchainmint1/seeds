/**
 * Pure rules for Admin → Communication → Email (no I/O, tested): what an
 * announcement may contain, who an audience is, and how pasted subscriber
 * lists are read.
 */
export const SUBJECT_MAX = 120;
export const BODY_MAX = 6000;
export const EYEBROW_MAX = 60;
export const BUTTON_LABEL_MAX = 40;
/** Emails sent per server call; the page keeps calling until none are waiting. */
export const BATCH_SIZE = 40;
/** Most people one send may reach. */
export const MAX_RECIPIENTS = 5000;
export const PASTE_MAX = 2000;
export const RESUBSCRIBE_REASON_MIN = 10;
export const RESUBSCRIBE_REASON_MAX = 500;

/** Audit SB1: an unsubscribed address goes back on the list only with a typed reason (the database enforces the same lengths). */
export function resubscribeReasonProblem(reason: string | null | undefined): string | null {
  const r = (reason ?? "").trim();
  if (r.length < RESUBSCRIBE_REASON_MIN) return `Say why this person should get Seeds news again (at least ${RESUBSCRIBE_REASON_MIN} characters), such as when and how they asked.`;
  if (r.length > RESUBSCRIBE_REASON_MAX) return `Keep the reason under ${RESUBSCRIBE_REASON_MAX} characters.`;
  return null;
}

const EMAIL_RE = /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[^@\s,;<>"]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function cleanEmail(v: string | null | undefined): string | null {
  const e = (v ?? "").trim().toLowerCase();
  return e.length <= 254 && EMAIL_RE.test(e) ? e : null;
}

export type Draft = { subject: string; body: string; eyebrow: string; buttonLabel: string; buttonUrl: string };

/** Why this announcement can't be sent, or null when it can. */
export function draftProblem(d: Draft): string | null {
  const s = d.subject.trim(), b = d.body.trim(), bl = d.buttonLabel.trim(), bu = d.buttonUrl.trim();
  if (s.length < 3) return "Add a subject.";
  if (s.length > SUBJECT_MAX) return `Keep the subject under ${SUBJECT_MAX} characters.`;
  if (/[\r\n]/.test(s)) return "The subject must be one line.";
  if (b.length < 10) return "Write a short message.";
  if (b.length > BODY_MAX) return `Keep the message under ${BODY_MAX.toLocaleString("en-US")} characters.`;
  if (d.eyebrow.trim().length > EYEBROW_MAX) return `Keep the small label under ${EYEBROW_MAX} characters.`;
  if (Boolean(bl) !== Boolean(bu)) return "A button needs both its words and its link.";
  if (bl.length > BUTTON_LABEL_MAX) return `Keep the button words under ${BUTTON_LABEL_MAX} characters.`;
  if (bu && !/^https:\/\/[^\s"<>]+$/.test(bu)) return "The button link must start with https://";
  return null;
}

/**
 * Account notices go to members about their own account (today: the Seeds PIN reset). They are not an
 * opt-in list and carry the security footer instead of an unsubscribe link.
 */
/** Account notices (no unsubscribe link). "pin_reset" renders previews; "pin_reset:<batch id>" is one reset's members. */
export function isAccountAudience(key: string): boolean { return key === "pin_reset" || /^pin_reset:[0-9a-f-]{36}$/.test(key); }

/**
 * class = sent to everyone in the group with no unsubscribe link (a class's paid seats, or an account
 * notice; email_campaigns.kind only allows these two values); news = the subscriber list.
 */
export type AudienceKind = "class" | "news";
export function audienceKind(key: string): { kind: AudienceKind; classId?: string } | null {
  if (key === "subscribers" || key === "coin_waitlist") return { kind: "news" };
  if (isAccountAudience(key)) return { kind: "class" };
  const m = /^class:(.+)$/.exec(key);
  if (m?.[1] && UUID_RE.test(m[1])) return { kind: "class", classId: m[1] };
  return null;
}

export type Person = { email: string; name: string | null; userId: string | null };

/**
 * How long after it was picked up a line may sit in "sending" before the archive treats it as cut off.
 * Counted per line from its own pick-up time (claimed_at), never from the age of the send: a line
 * picked up a moment ago from an old send is live work. A healthy batch takes under a minute.
 */
export const INTERRUPTED_AFTER_MINUTES = 15;
export type CampaignCounts = { total: number; waiting: number; sending: number; sent: number; failed: number; skipped: number };
export function campaignCounts(rows: readonly { status: string }[]): CampaignCounts {
  const n = (s: string) => rows.filter((r) => r.status === s).length;
  return { total: rows.length, waiting: n("queued"), sending: n("sending"), sent: n("sent"), failed: n("failed"), skipped: n("skipped") };
}
export type CampaignRecovery = {
  /** Lines that were saved but never sent: they can be sent now, or cancelled. */
  waiting: number;
  /** Lines cut off mid-send long enough ago to be treated as stuck. Whether they went out is not known. */
  interrupted: number;
  /** Lines still inside the window in which a send may be running. Nothing is offered for these yet. */
  inProgress: number;
};
/** Was this "sending" line picked up long enough ago to be called cut off? A line with no pick-up time never is. */
export function claimIsStale(claimedAt: string | null, now: number = Date.now()): boolean {
  const at = claimedAt ? Date.parse(claimedAt) : NaN;
  return Number.isFinite(at) && now - at >= INTERRUPTED_AFTER_MINUTES * 60_000;
}
type Unsettled = { status: string; claimed_at: string | null; outcome_unknown_at?: string | null };
/** The mail service gave no clear answer for this pick-up (migration 0292). A mark older than the pick-up belongs to an earlier one. */
export function outcomeUnknown(r: { claimed_at: string | null; outcome_unknown_at?: string | null }): boolean {
  const [marked, claimed] = [r.outcome_unknown_at ? Date.parse(r.outcome_unknown_at) : NaN, r.claimed_at ? Date.parse(r.claimed_at) : NaN];
  return Number.isFinite(marked) && Number.isFinite(claimed) && marked >= claimed;
}
/** A line whose outcome isn't known and that nothing is still working on: cut off 15 minutes ago, or left without a clear answer. */
export function outcomeNotKnown(r: Unsettled, now: number = Date.now()): boolean {
  return r.status === "sending" && (claimIsStale(r.claimed_at, now) || outcomeUnknown(r));
}
/** What the archive offers for a send that didn't finish (audit SEEDS-017). Pure. */
export function campaignRecovery(rows: readonly Unsettled[], now: number = Date.now()): CampaignRecovery {
  const sending = rows.filter((r) => r.status === "sending");
  const interrupted = sending.filter((r) => outcomeNotKnown(r, now)).length;
  return { waiting: rows.filter((r) => r.status === "queued").length, interrupted, inProgress: sending.length - interrupted };
}
export const RECOVERY_ACTIONS = ["cancel_waiting", "mark_interrupted", "record_sent"] as const;
export type RecoveryAction = (typeof RECOVERY_ACTIONS)[number];
/** The note kept on each line a recovery action changes, so the archive shows why. */
export const RECOVERY_NOTES: Record<RecoveryAction, string> = {
  cancel_waiting: "Cancelled by an admin before it was sent.",
  mark_interrupted: "Cut off while sending. Marked as not sent by an admin; it may have gone out.",
  record_sent: "Cut off while sending. Recorded as sent by an admin.",
};
/** Kept on the lines a late confirmation changes (migration 0291). */
export const REPLACEMENT_CANCELLED_NOTE = "Cancelled: this member's email from an earlier send was confirmed as delivered.";
export const DUPLICATE_NOTE = "Delivered. A later send also emailed this member, so they have two copies.";
/** One cut-off line as the admin saw it: its id and the pick-up time shown. A recovery action changes exactly these (audit SEEDS-020). */
export type ReviewedLine = { id: string; claimedAt: string };
export const REVIEWED_CHANGED = "Those emails are no longer all cut off as this list showed: one finished, was picked up again, or was picked up less than 15 minutes ago. Nothing was changed. Check the list again.";
/** The ids from `ids` that appear, whole, in a pasted piece of text such as server log lines. Case and surrounding text don't matter. */
export function linesNamedIn(text: string, ids: readonly string[]): string[] {
  const hay = text.toLowerCase();
  const part = /[0-9a-z-]/;
  return ids.filter((id) => {
    const needle = id.toLowerCase();
    for (let at = hay.indexOf(needle); needle && at !== -1; at = hay.indexOf(needle, at + 1)) {
      // Whole references only: not the middle of a longer one.
      if (!part.test(hay[at - 1] ?? "") && !part.test(hay[at + needle.length] ?? "")) return true;
    }
    return false;
  });
}
/** The one-line account of a send. A confirmed failure, an email being sent now and a cut-off email are three different things. */
export function countsLine(c: CampaignCounts, r: CampaignRecovery): string {
  const parts = [`${c.sent} sent`, `${c.failed} didn't send`, `${c.skipped} left out or cancelled`, `${c.waiting} waiting`];
  if (r.inProgress) parts.push(`${r.inProgress} being sent now`);
  if (r.interrupted) parts.push(`${r.interrupted} with outcome not known`);
  return `${c.total} on this email: ${parts.join(", ")}.`;
}
/** The "not settled" cell of the list of sends: emails being sent now and emails cut off, never mixed with failures. */
export function unsettledLabel(c: { interrupted: number; inProgress: number }): string {
  const parts: string[] = [];
  if (c.inProgress) parts.push(`${c.inProgress} being sent now`);
  if (c.interrupted) parts.push(`${c.interrupted} outcome not known`);
  return parts.join(" · ") || "—";
}
/**
 * One step of a send, as the page gets it back (audits SEEDS-017, SEEDS-020).
 * `sent` counts only emails whose result is saved. An email the mail service accepted but whose result
 * could not be saved is in `unconfirmed`, with a receipt the server signed; it is never counted as sent
 * and never sent again. `stopped` says why the step ended early, when it did.
 */
/** `unanswered`: emails handed to the mail service that got no clear answer. They are not failures and not successes (audit SEEDS-020, round 7). */
export type BatchResult = { sent: number; failed: number; skipped: number; left: number; unconfirmed: { id: string; receipt: string }[]; unanswered: number; stopped: string | null };
export const SEND_UNANSWERED = "The mail service gave no clear answer for some emails, so sending stopped. It isn't known whether those went out. They are listed under this email as \"outcome not known\": check with the mail service, then record them as sent or mark them as not sent. Nobody else was emailed after that; the rest are still waiting.";
/**
 * What recording accepted emails did (audit SEEDS-020). `recorded` lines are stored as sent.
 * `replacementsCancelled`: of those, how many had a newer send waiting for the same member; that waiting
 * email was cancelled. `duplicates`: of those, how many members a newer send had already emailed, so
 * they have two copies and both are shown as sent. `unconfirmed` are still not stored as sent.
 */
export type ConfirmResult = { recorded: number; replacementsCancelled: number; duplicates: number; inFlight: number; unconfirmed: { id: string; receipt: string }[] };
/** How one result ended up. `stored: false` is never reported as sent. `inFlight`: a newer send is emailing that member right now. */
export type SaveResult = { stored: true; how: "saved" | "replacement_cancelled" | "duplicate" } | { stored: false; why: "unavailable" | "in_flight" | "unexplained" };
/** What the database said after putting an accepted email back (restore_accepted_email, migration 0291). Anything unknown is not a saved success. */
export function restoreAnswer(answer: unknown): SaveResult {
  if (answer === "recorded") return { stored: true, how: "saved" };
  if (answer === "recorded_replacement_cancelled") return { stored: true, how: "replacement_cancelled" };
  if (answer === "recorded_duplicate") return { stored: true, how: "duplicate" };
  if (answer === "newer_send_in_flight") return { stored: false, why: "in_flight" };
  return { stored: false, why: "unexplained" };
}
/** What the page says after recording accepted emails. Never "recorded" for an email that isn't stored as sent. */
export function confirmSummary(r: ConfirmResult): { text: string; unresolved: boolean } {
  const n = r.unconfirmed.length;
  const parts = [
    `${r.recorded} recorded as sent.`,
    r.replacementsCancelled ? `${r.replacementsCancelled} of those ${r.replacementsCancelled === 1 ? "was" : "were"} also waiting in a newer send; that waiting email was cancelled, so nobody gets a second copy.` : "",
    r.duplicates ? `${r.duplicates} of those had already been emailed again by a newer send, so ${r.duplicates === 1 ? "that person has" : "those people have"} two copies. Both are shown as sent.` : "",
    n ? `${n} still ${n === 1 ? "isn't" : "aren't"} recorded as sent and ${n === 1 ? "stays" : "stay"} listed here.` : "",
    r.inFlight ? `For ${r.inFlight} of them a newer send is emailing the same person right now; try again when it has finished.` : "",
    n && n > r.inFlight ? "Try again in a minute." : "",
  ];
  return { text: parts.filter(Boolean).join(" "), unresolved: n > 0 };
}
export const SEND_STOPPED = "Seeds couldn't save the results of this step, so sending stopped. Nothing is sent twice by carrying on later from Sent emails.";
export const NOTICE_OVERLAP = "Another send of this notice already covers some of these members. Nothing was saved and nothing was sent. Open that send under Sent emails, or check the list again.";
/** What the data API reports when the one-live-line-per-member rule (migration 0290) refuses a save. */
export function isNoticeOverlap(error: { code?: string | null; message?: string | null } | null | undefined): boolean {
  return !!error && (error.code === "23505" || /duplicate key/i.test(error.message ?? "")) && /email_messages_one_live_notice/.test(error.message ?? "");
}
/** After a write whose answer is missing or matched nothing: what the stored line says about it. Pure. */
export type Outcome = { status: "sent" | "failed" | "skipped"; note?: string; ses_message_id?: string };
export function outcomeStored(want: Outcome, stored: { status: string; note: string | null; ses_message_id: string | null } | null): "saved" | "retry" | "restore" | "moved_on" {
  if (!stored) return "retry";
  if (stored.status === want.status && (want.status === "sent" ? stored.ses_message_id === want.ses_message_id : (stored.note ?? "") === (want.note ?? ""))) return "saved";
  if (stored.status === "sending") return "retry";
  // An admin recorded this cut-off line as sent, without the mail service's reference: the reference is added.
  if (want.status === "sent" && stored.status === "sent" && !stored.ses_message_id) return "restore";
  // Marked as not sent while the mail service was accepting it: the known success is put back.
  if (want.status === "sent" && stored.status === "failed" && stored.note === RECOVERY_NOTES.mark_interrupted) return "restore";
  return "moved_on";
}

/** One email per address: lower-cased, bad or placeholder addresses dropped, first name seen kept. */
export function uniquePeople(rows: { email: string | null; name?: string | null; userId?: string | null }[], isPlaceholder: (e: string) => boolean = () => false): Person[] {
  const seen = new Map<string, Person>();
  for (const r of rows) {
    const email = cleanEmail(r.email);
    if (!email || isPlaceholder(email) || seen.has(email)) continue;
    seen.set(email, { email, name: r.name?.trim() || null, userId: r.userId ?? null });
  }
  return [...seen.values()];
}

/** Reads pasted lines like "ann@example.com" or "ann@example.com, Ann Lee" or "Ann Lee <ann@example.com>". */
export function parseSubscriberLines(text: string): { ok: { email: string; name: string | null }[]; bad: string[] } {
  const ok = new Map<string, { email: string; name: string | null }>();
  const bad: string[] = [];
  for (const raw of text.split(/\r?\n/).slice(0, PASTE_MAX)) {
    const line = raw.trim();
    if (!line) continue;
    const angle = /^(.*)<([^>]+)>\s*$/.exec(line);
    const parts = angle ? [angle[2] ?? "", angle[1] ?? ""] : line.split(/[,;\t]/);
    const email = cleanEmail(parts[0]);
    if (!email) { bad.push(line.slice(0, 60)); continue; }
    const name = (parts[1] ?? "").trim().replace(/^"|"$/g, "").slice(0, 80) || null;
    if (!ok.has(email)) ok.set(email, { email, name });
  }
  return { ok: [...ok.values()], bad };
}

/** Search text an admin may look people up by: part of an email address. */
export function cleanSearch(q: string): string | null {
  const s = q.trim().toLowerCase();
  return s.length >= 3 && s.length <= 100 && /^[a-z0-9@._+\-]+$/.test(s) ? s : null;
}

export const STATUS_LABEL: Record<string, string> = {
  sent: "Sent", failed: "Didn't send", queued: "Waiting", sending: "Being sent now", skipped: "Skipped",
};
/** A line picked up 15 or more minutes ago that never finished. It is not a failure: nobody knows yet whether it went out. */
export const CUT_OFF_LABEL = "Cut off: outcome not known";
/** A line the mail service gave no clear answer for. Not a failure either. */
export const UNANSWERED_LABEL = "No clear answer: outcome not known";

export const TEMPLATE_LABEL_FALLBACK = "Email from Seeds";

/** Who gets each kind of email and whether a member can turn it off (Admin → Communication → Email → Templates). Keys are the registry's categories. */
export const TEMPLATE_AUDIENCE: Record<string, { group: string; who: string }> = {
  security: { group: "Security and account", who: "Always sent. Members can't turn these off." },
  trades: { group: "Trading", who: "Sent unless the member turned off trade emails in Account → Alerts." },
  weekly: { group: "Weekly update", who: "Sent unless the member unsubscribed from the weekly update." },
  welcome: { group: "Welcome", who: "Sent once per account." },
  receipt: { group: "Payments and messages", who: "Always sent: receipts, plan reminders and messages from the team." },
  invite: { group: "To someone outside Seeds", who: "Sent to an address a person typed in. It may not belong to a member." },
  ignite: { group: "To the Moon classes", who: "Sent by an admin to class registrants or the interest list." },
  announcement: { group: "Announcements", who: "Sent by an admin to a class or the news list. News always carries an unsubscribe link." },
};
/** Fixed order of the groups on the Templates page. */
export const TEMPLATE_GROUP_ORDER = ["security", "trades", "receipt", "welcome", "weekly", "announcement", "ignite", "invite"] as const;

export type TemplateRow = { name: string; label: string; sentWhen: string; category: string; group: string; who: string; subject: string };
/** The Templates list: every template once, grouped in a fixed order, then by label. */
export function templateRows(defs: Array<{ name: string; label: string; sentWhen: string; category: string; subject: string }>): TemplateRow[] {
  const rank = (c: string) => { const i = (TEMPLATE_GROUP_ORDER as readonly string[]).indexOf(c); return i < 0 ? TEMPLATE_GROUP_ORDER.length : i; };
  return defs
    .map((d) => ({ ...d, group: TEMPLATE_AUDIENCE[d.category]?.group ?? "Other", who: TEMPLATE_AUDIENCE[d.category]?.who ?? "" }))
    .sort((a, b) => rank(a.category) - rank(b.category) || a.label.localeCompare(b.label));
}
