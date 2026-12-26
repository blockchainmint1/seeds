/**
 * Team reset of Seeds PINs (server-only). Callers have already been checked as unlocked admins
 * (team-reset.functions.ts); the database function checks the admin role again and logs every wipe.
 *
 * Each reset is a batch with its own member list (migration 0284). The notice is worked out per
 * batch here, in one place, so the admin panel, the audience list and the send all see the same
 * people; the send is refused when that set changed after the admin looked at it.
 */
import { createHash } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { isPlaceholderEmail } from "@/lib/key-signin/rules";
import { collectByKey } from "@/lib/market-stats";
import type { Person } from "@/lib/email-admin";
import { type NoticeDelivery, PIN_CUTOFF_PROBLEM, PIN_RESET_DEFAULT_CUTOFF, deliveryCounts, noticeSkipReason, notifiedMembers, parseCutoff, pinNoticePlan, sendIsEarlier, pinResetAudience, pinResetAudienceLabel, pinResetProblem, recipientSetText, type NoticeMember, type NoticePlan } from "./team-reset";

function fail(what: string): never { throw new Error(`Couldn't read ${what}. No notice can be sent until this works.`); }

type Page<T> = PromiseLike<{ data: T[] | null; error: unknown }>;
/** A whole result by key, or an error. A capped or failed response never becomes a shorter list (SEEDS-015). */
async function whole<T>(what: string, read: (after: string | null, limit: number) => Page<T>, keyOf: (row: T) => string): Promise<T[]> {
  const got = await collectByKey<T>(async (after, limit) => { const page = await read(after, limit); return page.error ? null : (page.data ?? []); }, keyOf);
  if (!got.ok) fail(what);
  return got.rows;
}
/** Ids are asked for in small groups so a request never grows with the size of a reset. */
const groups = <T,>(ids: T[], size = 100): T[][] => Array.from({ length: Math.ceil(ids.length / size) }, (_, i) => ids.slice(i * size, (i + 1) * size));

export type PinNotice = {
  batchId: string;
  audience: string;
  label: string;
  resetAt: string;
  plan: NoticePlan;
  /** Fingerprint of the exact recipients a send now would reach. */
  setKey: string;
  /** What has happened to this batch's notice so far. */
  delivery: NoticeDelivery;
};

/**
 * The notice for one reset batch, or null when the batch doesn't exist. Every list is read whole,
 * and the member list must match a separate count in the database; anything else throws, so
 * neither the preview nor the send can work from part of the data.
 */
export async function pinNoticeFor(batchId: string): Promise<PinNotice | null> {
  const db = supabaseAdmin;
  const { data: batch, error } = await db.from("approval_pin_reset_batches").select("id, created_at").eq("id", batchId).maybeSingle();
  if (error) fail("the PIN reset");
  if (!batch) return null;
  const audience = pinResetAudience(batch.id);

  const members = await whole("the PIN reset list", (after, limit) => {
    const q = db.from("approval_pin_reset_members").select("user_id").eq("batch_id", batch.id).order("user_id").limit(limit);
    return after ? q.gt("user_id", after) : q;
  }, (r) => r.user_id);
  const counted = await db.from("approval_pin_reset_members").select("user_id", { count: "exact", head: true }).eq("batch_id", batch.id);
  if (counted.error || counted.count == null) fail("the size of the PIN reset");
  if (counted.count !== members.length) {
    console.error("[pin-reset] member list does not match its count", { batch: batch.id, listed: members.length, counted: counted.count });
    fail(`the whole PIN reset list (${members.length} of ${counted.count} members came back)`);
  }
  const ids = members.map((r) => r.user_id);

  // Who has a PIN again: asked only about this batch's members, a group at a time.
  const hasPinNow = new Set<string>();
  for (const group of groups(ids)) {
    const rows = await whole("who has set a new PIN", (after, limit) => {
      const q = db.from("approval_pins").select("user_id").in("user_id", group).order("user_id").limit(limit);
      return after ? q.gt("user_id", after) : q;
    }, (r) => r.user_id);
    for (const r of rows) hasPinNow.add(r.user_id);
  }

  // Every send of this batch's notice, and every message line of those sends.
  const camps = await whole("the sends of this notice", (after, limit) => {
    const q = db.from("email_campaigns").select("id").eq("audience", audience).order("id").limit(limit);
    return after ? q.gt("id", after) : q;
  }, (r) => r.id);
  const sent: { id: string; user_id: string | null; status: string }[] = [];
  for (const group of groups(camps.map((c) => c.id), 50)) {
    sent.push(...await whole("the sent notices", (after, limit) => {
      const q = db.from("email_messages").select("id, user_id, status").in("campaign_id", group).order("id").limit(limit);
      return after ? q.gt("id", after) : q;
    }, (r) => r.id));
  }

  const names = new Map<string, string | null>();
  for (const group of groups(ids)) {
    const rows = await whole("the member names", (after, limit) => {
      const q = db.from("profiles").select("id, display_name").in("id", group).order("id").limit(limit);
      return after ? q.gt("id", after) : q;
    }, (r) => r.id);
    for (const p of rows) names.set(p.id, p.display_name);
  }
  const list: NoticeMember[] = [];
  for (const id of ids) {
    const { data, error: e } = await db.auth.admin.getUserById(id);
    // A deleted account has no address; any other failure must not shrink the list silently.
    if (e && e.status !== 404) fail("a member's email address");
    const email = data?.user?.email?.trim().toLowerCase() ?? null;
    list.push({ userId: id, email: email && !isPlaceholderEmail(email) ? email : null, name: names.get(id) ?? null });
  }
  const plan = pinNoticePlan(list, { hasPinNow, notified: notifiedMembers(sent) });
  return {
    batchId: batch.id, audience, label: pinResetAudienceLabel(batch.created_at), resetAt: batch.created_at, plan,
    setKey: createHash("sha256").update(recipientSetText(plan.recipients)).digest("hex").slice(0, 32),
    delivery: deliveryCounts(sent),
  };
}

/**
 * Asked again before every batch of a notice, including a batch resumed from the archive (audit
 * SEEDS-015): which of these saved lines must not go out now, by line id, with the reason.
 *
 * It only ever removes people from a batch; nobody is added to what the admin approved. A member is
 * left out when they have set a PIN again, are not in this reset, or already have this notice from
 * ANOTHER send: sent by any other send, or held (waiting, sending or sent) by an earlier one. The
 * send's own lines are not counted against it. Of two sends holding the same member the earlier one
 * owns them and only the later one gives way, whatever the timing, so two lines can never skip each
 * other and never both go out (audit SEEDS-019). The database refuses the second line when it is
 * saved (migration 0290); this rule covers lines saved before that.
 * Every read is whole or it throws, and then the caller sends nothing from the batch.
 */
export async function pinNoticeSkips(batchId: string | null, campaignId: string, lines: readonly { id: string; user_id: string | null }[]): Promise<Map<string, string>> {
  const db = supabaseAdmin;
  const out = new Map<string, string>();
  const ids = [...new Set(lines.map((l) => l.user_id).filter((id): id is string => !!id))];
  const inReset = new Set<string>(), hasPinNow = new Set<string>(), elsewhere = new Set<string>();
  if (batchId && ids.length) {
    for (const group of groups(ids)) {
      for (const r of await whole("the PIN reset list", (after, limit) => {
        const q = db.from("approval_pin_reset_members").select("user_id").eq("batch_id", batchId).in("user_id", group).order("user_id").limit(limit);
        return after ? q.gt("user_id", after) : q;
      }, (r) => r.user_id)) inReset.add(r.user_id);
      for (const r of await whole("who has set a new PIN", (after, limit) => {
        const q = db.from("approval_pins").select("user_id").in("user_id", group).order("user_id").limit(limit);
        return after ? q.gt("user_id", after) : q;
      }, (r) => r.user_id)) hasPinNow.add(r.user_id);
    }
    const sends = await whole("the sends of this notice", (after, limit) => {
      const q = db.from("email_campaigns").select("id, created_at").eq("audience", pinResetAudience(batchId)).order("id").limit(limit);
      return after ? q.gt("id", after) : q;
    }, (r) => r.id);
    const mine = sends.find((c) => c.id === campaignId);
    if (!mine) fail("this send");
    const others = sends.filter((c) => c.id !== campaignId);
    const earlier = new Set(others.filter((c) => sendIsEarlier(c, mine)).map((c) => c.id));
    for (const camps of groups(others.map((c) => c.id), 50)) for (const group of groups(ids)) {
      for (const m of await whole("the sent notices", (after, limit) => {
        const q = db.from("email_messages").select("id, user_id, status, campaign_id").in("campaign_id", camps).in("user_id", group).in("status", ["queued", "sending", "sent"]).order("id").limit(limit);
        return after ? q.gt("id", after) : q;
      }, (r) => r.id)) if (m.user_id && (m.status === "sent" || (m.campaign_id && earlier.has(m.campaign_id)))) elsewhere.add(m.user_id);
    }
  }
  for (const l of lines) {
    const why = noticeSkipReason({ inReset: !!l.user_id && inReset.has(l.user_id), hasPinNow: !!l.user_id && hasPinNow.has(l.user_id), inAnotherSend: !!l.user_id && elsewhere.has(l.user_id) });
    if (why) out.set(l.id, why);
  }
  return out;
}

/** The newest reset batches, each with its notice. */
export async function pinNotices(limit = 5): Promise<PinNotice[]> {
  const { data, error } = await supabaseAdmin.from("approval_pin_reset_batches").select("id").order("created_at", { ascending: false }).limit(limit);
  if (error) fail("the PIN resets");
  const out: PinNotice[] = [];
  for (const b of data ?? []) { const n = await pinNoticeFor(b.id); if (n) out.push(n); }
  return out;
}

export type PinResetRow = Omit<PinNotice, "plan"> & { affected: number; toSend: number; alreadySet: number; alreadySent: number; noEmail: number; recipients: Person[] };
export type PinResetStatus = {
  /** Members with a stored PIN right now. */
  withPin: number;
  /** The cut-off these two counts were taken for (exact UTC time). */
  cutoff: string;
  /** Stored PINs last set before the cut-off: what a reset with it would wipe. */
  before: number;
  /** Stored PINs set at or after the cut-off: a reset leaves them alone. */
  since: number;
  /** Newest first. */
  resets: PinResetRow[];
};
/** `cutoff` is an exact UTC time; without one the server move is used. A count that fails throws: no number is guessed. */
export async function pinResetStatus(cutoff: string = PIN_RESET_DEFAULT_CUTOFF): Promise<PinResetStatus> {
  if (!Number.isFinite(Date.parse(cutoff))) throw new Error(PIN_CUTOFF_PROBLEM.format);
  const [pins, older, notices] = await Promise.all([
    supabaseAdmin.from("approval_pins").select("user_id", { count: "exact", head: true }),
    supabaseAdmin.from("approval_pins").select("user_id", { count: "exact", head: true }).lt("changed_at", cutoff),
    pinNotices(),
  ]);
  if (pins.error || pins.count == null || older.error || older.count == null) fail("the PIN list");
  return {
    withPin: pins.count, cutoff, before: older.count, since: Math.max(0, pins.count - older.count),
    resets: notices.map(({ plan, ...n }) => ({
      ...n, affected: plan.affected, toSend: plan.recipients.length, alreadySet: plan.alreadySet, alreadySent: plan.alreadySent, noEmail: plan.noEmail,
      recipients: plan.recipients,
    })),
  };
}

/**
 * Wipes, as one batch, the stored PINs last set before the cut-off (typed as "YYYY-MM-DD HH:MM",
 * UTC). A PIN set at or after it is never touched. Returns the batch and how many members it wiped.
 */
export async function resetPinsBefore(adminId: string, input: { confirm: string; reason: string; cutoff: string }): Promise<{ batchId: string; wiped: number }> {
  const problem = pinResetProblem({ ...input, before: null, now: Date.now() });
  const before = parseCutoff(input.cutoff);
  if (problem || !before) throw new Error(problem ?? PIN_CUTOFF_PROBLEM.format);
  const { data, error } = await supabaseAdmin.rpc("team_reset_approval_pins", { _actor: adminId, _reason: input.reason.trim(), _changed_before: before });
  if (error || !data) {
    console.error("[pin-reset] team reset failed", error?.message);
    throw new Error(error?.message?.includes("No stored PIN") ? PIN_CUTOFF_PROBLEM.none : error?.message?.includes("time in the past") ? PIN_CUTOFF_PROBLEM.future : "Couldn't reset the PINs. Nothing was changed.");
  }
  const { count } = await supabaseAdmin.from("approval_pin_reset_members").select("user_id", { count: "exact", head: true }).eq("batch_id", data);
  console.info("[pin-reset] team reset", { by: adminId, batch: data, before, wiped: count });
  return { batchId: data, wiped: count ?? 0 };
}
