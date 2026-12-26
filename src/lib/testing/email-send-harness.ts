/**
 * Runs the real send code (email-admin.server.ts) and the real PIN notice reader in a separate bun
 * process against the in-memory data API, with synthetic recipients and a mail sender that only
 * counts. A separate process because module mocks leak between test files otherwise.
 *
 * The stand-ins for the database functions keep the rule each one has on PostgreSQL; those
 * rules themselves are tested on a real database in email-campaign-database.test.ts.
 */
import { spawnSync } from "node:child_process";

export type EmailCaseOptions = {
  /**
   * Use the real mail client (ses.server.ts: request builder, signing, its 10-second limit) against a
   * mail sink on this machine. Only the transport is redirected. In the script: sink.accepted (addresses
   * the sink took), sink.plan(address, "ok" | "refuse" | "accept-then-wait" | "wait" | "garbage" | "no-id" | "error-503"),
   * and sink.dropAnswerFor (addresses whose answer is lost on the way back, after the sink took the email).
   */
  realMail?: boolean;
};

const MOCK_MAIL = `
  mock.module("./src/lib/email/ses.server.ts", () => ({ sesConfigured: () => true, sesSend: async ({ to }) => {
    mail.inFlight++;
    if (mail.gate) await mail.gate;
    if (mail.sent.length >= mail.dieAfter) throw new Error("process stopped");
    if (mail.failFor.has(to)) throw new MailError("refused", "SES 400: refused");
    if (mail.deafFor.has(to)) throw new MailError("timeout", "SES didn't answer within 10 seconds");
    mail.sent.push(to);
    if (mail.lateFor.has(to)) throw new MailError("timeout", "SES didn't answer within 10 seconds");
    return { messageId: "ses-" + mail.sent.length };
  } }));
`;
/** The real client, with only the transport pointed at a sink on 127.0.0.1. The client's own time limit and error handling run unchanged. */
const REAL_MAIL = `
  process.env.AWS_SES_ACCESS_KEY_ID = "AKIATESTONLY"; process.env.AWS_SES_SECRET_ACCESS_KEY = "test-only"; process.env.AWS_SES_REGION = "us-east-1";
  const sink = { accepted: [], plans: new Map(), dropAnswerFor: new Set(), requests: 0, plan(address, what) { this.plans.set(address, what); } };
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, idleTimeout: 60, async fetch(req) {
    sink.requests++;
    const to = (await req.json()).Destination.ToAddresses[0];
    const what = sink.plans.get(to) ?? "ok";
    const ok = () => Response.json({ MessageId: "sink-" + sink.accepted.length });
    if (what === "refuse") return Response.json({ message: "Address is on the suppression list" }, { status: 400 });
    if (what === "error-503") return Response.json({ message: "Service unavailable" }, { status: 503 });
    if (what === "wait") { await new Promise((r) => setTimeout(r, 12_000)); return Response.json({ message: "too late" }, { status: 400 }); }
    sink.accepted.push(to);
    if (what === "accept-then-wait") { await new Promise((r) => setTimeout(r, 12_000)); return ok(); }
    if (what === "garbage") return new Response("<html>gateway</html>", { status: 200 });
    if (what === "no-id") return Response.json({});
    return ok();
  } });
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (!String(url).startsWith("https://email.us-east-1.amazonaws.com/")) return realFetch(url, init);
    const res = await realFetch("http://127.0.0.1:" + server.port + new URL(String(url)).pathname, init);
    const to = init && init.body ? JSON.parse(init.body).Destination?.ToAddresses?.[0] : null;
    if (sink.dropAnswerFor.has(to)) throw new TypeError("The socket connection was closed unexpectedly");
    return res;
  };
  mail.sent = sink.accepted;
`;
const SCRIPT = (body: string, options: EmailCaseOptions) => `
  import { mock } from "bun:test";
  const { fakeDb, fakeClient } = await import("./src/lib/testing/fake-data-api.ts");
  const BATCH = "00000000-0000-4000-8000-000000000001";
  const db = fakeDb({ approval_pin_reset_batches: [{ id: BATCH, created_at: "2026-12-26T10:00:00.000Z" }],
    approval_pin_reset_members: [], approval_pins: [], email_campaigns: [], email_messages: [], email_link_clicks: [], profiles: [] }, 1000);
  db.users = {};
  // The mail sender is a counter. hold(): every send waits until release() is called, as a slow mail service would.
  const { MailError } = await import("./src/lib/email/mail-outcome.ts");
  // failFor: refused by the mail service. lateFor: accepted, then no answer in time. deafFor: no answer, and never accepted.
  const mail = { sent: [], failFor: new Set(), lateFor: new Set(), deafFor: new Set(), dieAfter: Infinity, inFlight: 0, gate: null, open: null,
    hold() { this.gate = new Promise((r) => { this.open = r; }); }, release() { this.open?.(); this.gate = null; } };
  const MINUTE = 60_000;
  let saves = 0, failSave = null, restores = 0, failRestore = null, failMark = null;
  db.rpc = (name, args) => {
    if (name === "prepare_email_campaign") {
      saves++;
      // All or nothing: a failure part-way through the list leaves no campaign and no line.
      if (failSave && failSave(saves, args._people.length)) return { data: null, error: { message: "simulated write failure after the first 500 rows" } };
      const emails = args._people.map((p) => p.to_email);
      if (new Set(emails).size !== emails.length) return { data: null, error: { message: "duplicate key value violates unique constraint" } };
      // As migration 0290: one live line per member per account notice, across every send.
      const notice = String(args._campaign.audience).startsWith("pin_reset:") ? args._campaign.audience : null;
      const live = (m) => m.notice_key === notice && ["queued", "sending", "sent"].includes(m.status);
      if (notice && args._people.some((p) => db.tables.email_messages.some((m) => live(m) && m.user_id === p.user_id))) {
        return { data: null, error: { code: "23505", message: 'duplicate key value violates unique constraint "email_messages_one_live_notice"' } };
      }
      const id = "c" + String(db.tables.email_campaigns.length + 1).padStart(4, "0");
      db.tables.email_campaigns.push({ id, created_at: new Date().toISOString(), ...args._campaign });
      args._people.forEach((p, i) => db.tables.email_messages.push({ id: id + "-" + String(i).padStart(6, "0"), campaign_id: id, status: "queued", claimed_at: null, outcome_unknown_at: null, notice_key: notice, ses_message_id: null, template: "announcement", note: null, sent_at: null, click_count: 0, last_clicked_at: null, created_at: new Date().toISOString(), ...p }));
      return { data: id, error: null };
    }
    if (name === "claim_email_batch") {
      const rows = db.tables.email_messages.filter((m) => m.campaign_id === args._campaign && m.status === "queued").slice(0, Math.min(Math.max(args._n, 1), 100));
      for (const r of rows) { r.status = "sending"; r.claimed_at = new Date().toISOString(); }
      return { data: rows.map((r) => ({ ...r })), error: null };
    }
    if (name === "mark_email_outcome_unknown") {
      // As migration 0292.
      if (failMark && failMark()) return { data: null, error: { message: "simulated outage" } };
      const rows = db.tables.email_messages.filter((m) => m.id === args._line && m.status === "sending");
      for (const r of rows) { r.outcome_unknown_at = new Date().toISOString(); r.note = args._note; }
      return { data: rows.length, error: null };
    }
    if (name === "resolve_reviewed_email_sends") {
      // As migrations 0291 and 0292: exactly the reviewed lines, each still "sending" with the pick-up time the admin saw, and either 15 or more minutes old or left without a clear answer; all of them or none.
      const want = new Map(args._lines.map((l) => [l.id, l.claimed_at]));
      const rows = db.tables.email_messages.filter((m) => want.has(m.id) && m.campaign_id === args._campaign && m.status === "sending" && m.claimed_at === want.get(m.id) && (Date.parse(m.claimed_at) <= Date.now() - 15 * MINUTE || (m.outcome_unknown_at && Date.parse(m.outcome_unknown_at) >= Date.parse(m.claimed_at))));
      if (rows.length !== want.size) return { data: null, error: { message: "Reviewed emails changed: " + rows.length + " of " + want.size + " are still cut off as reviewed" } };
      for (const r of rows) { r.status = args._outcome; r.note = args._note; r.sent_at = args._outcome === "sent" ? r.claimed_at : null; }
      return { data: rows.length, error: null };
    }
    if (name === "restore_accepted_email") {
      restores++;
      if (failRestore && failRestore(restores)) return { data: null, error: { message: "simulated outage" } };
      // An outage of writes to the lines stops this too; "lost" applies the change and loses the answer.
      const outage = db.failWrite ? db.failWrite("email_messages", { status: "sent", note: null }, 0) : false;
      if (outage && outage !== "lost") return { data: null, error: { message: "simulated outage" } };
      const answer = (data) => outage === "lost" ? { data: null, error: { message: "simulated lost answer" } } : { data, error: null };
      // As migration 0291 (the function itself is tested on PostgreSQL, with the real index, in email-campaign-database.test.ts).
      const l = db.tables.email_messages.find((m) => m.id === args._line);
      const sent = (m, note, key) => { m.status = "sent"; m.ses_message_id = args._reference; m.sent_at = new Date().toISOString(); m.note = note; if (key === null) m.notice_key = null; };
      if (!l) return answer("conflict");
      if (l.status === "sent" && l.ses_message_id === args._reference) {
        if (l.note === args._duplicate_note) return answer("recorded_duplicate");
        const cancelled = l.notice_key && db.tables.email_messages.some((c) => c.notice_key === l.notice_key && c.user_id === l.user_id && c.id !== l.id && c.status === "skipped" && c.note === args._cancel_note);
        return answer(cancelled ? "recorded_replacement_cancelled" : "recorded");
      }
      if (l.status === "sent" && !l.ses_message_id) { l.ses_message_id = args._reference; return answer("recorded"); }
      if (l.status === "sending") { sent(l, null); return answer("recorded"); }
      if (!(l.status === "failed" && l.note === args._marked_note)) return answer("conflict");
      const o = l.notice_key && l.user_id ? db.tables.email_messages.find((m) => m.notice_key === l.notice_key && m.user_id === l.user_id && m.id !== l.id && ["queued", "sending", "sent"].includes(m.status)) : null;
      if (o && o.status === "queued") { o.status = "skipped"; o.note = args._cancel_note; sent(l, null); return answer("recorded_replacement_cancelled"); }
      if (o && o.status === "sending") return answer("newer_send_in_flight");
      if (o) { sent(l, args._duplicate_note, null); return answer("recorded_duplicate"); }
      sent(l, null);
      return answer("recorded");
    }
    throw new Error("unexpected rpc " + name);
  };
  mock.module("@/integrations/supabase/client.server", () => ({ supabaseAdmin: fakeClient(db) }));
${options.realMail ? REAL_MAIL : MOCK_MAIL}
  const { pinNoticeFor } = await import("./src/lib/approval-pin/team-reset.server.ts");
  process.env.EMAIL_LINK_SECRET = "test-only-secret";
  const { createCampaign, sendCampaignBatch, campaignDetail, recoverCampaign, confirmAccepted } = await import("./src/lib/email-admin.server.ts");
  const { PIN_RESET_DRAFT, pinResetAudience } = await import("./src/lib/approval-pin/team-reset.ts");
  const same = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(what + ": got " + JSON.stringify(a) + ", wanted " + JSON.stringify(b)); };
  const id = (i) => "m" + String(i).padStart(5, "0");
  const wipe = (n) => { for (let i = 0; i < n; i++) { db.tables.approval_pin_reset_members.push({ batch_id: BATCH, user_id: id(i) }); db.users[id(i)] = { email: id(i) + "@members.test" }; } };
  const eligible = async () => (await pinNoticeFor(BATCH)).plan.recipients.length;
  const start = async () => createCampaign({ ...PIN_RESET_DRAFT, audience: pinResetAudience(BATCH), trackLinks: false, expect: (await pinNoticeFor(BATCH)).setKey }, "admin");
  const sendAll = async (campaignId) => { for (let i = 0; i < 500; i++) { const r = await sendCampaignBatch(campaignId); if (r.stopped || !r.left || (!r.sent && !r.failed && !r.skipped)) return r; } };
  const accepted = (address) => mail.sent.filter((to) => to === address).length;
  const settled = async (promises) => (await Promise.allSettled(promises)).map((r) => r.status === "fulfilled" ? r.value : { refused: r.reason.message });
  const refused = async (fn, pattern) => { try { await fn(); } catch (e) { if (pattern.test(e.message)) return; throw new Error("wrong error: " + e.message); } throw new Error("should have been refused"); };
  const statuses = () => { const out = {}; for (const m of db.tables.email_messages) out[m.status] = (out[m.status] ?? 0) + 1; return out; };
  const pinOf = (i) => db.tables.approval_pins.push({ user_id: id(i) });
  const address = (i) => id(i) + "@members.test";
  const plan = async () => { const p = (await pinNoticeFor(BATCH)).plan; return { toSend: p.recipients.length, alreadySet: p.alreadySet, alreadySent: p.alreadySent }; };
  const until = async (what) => { for (let i = 0; i < 400; i++) { if (what()) return; await new Promise((r) => setTimeout(r, 5)); } throw new Error("timed out waiting"); };
  const once = () => { if (new Set(mail.sent).size !== mail.sent.length) throw new Error("someone was emailed twice"); };
  // What the admin sees: the emails the archive shows as cut off, each with the pick-up time shown. shown(): the same for chosen lines.
  const reviewed = async (campaignId) => (await campaignDetail(campaignId)).people.filter((p) => p.cutOff).map((p) => ({ id: p.id, claimedAt: p.claimedAt }));
  const shown = (...lines) => lines.map((m) => ({ id: m.id, claimedAt: m.claimed_at }));
  const stuck = () => shown(...db.tables.email_messages.filter((m) => m.status === "sending"));
  const age = (m, minutes) => { m.claimed_at = new Date(Date.now() - minutes * MINUTE).toISOString(); };
  // The server log, kept so a test can read it as an admin would.
  const logs = [];
  console.error = (...a) => { logs.push(a.map((x) => typeof x === "string" ? x : JSON.stringify(x)).join(" ")); }; console.info = () => {};
  ${body}
  ${options.realMail ? "server.stop(true);" : ""}
`;

export function runEmailCase(body: string, options: EmailCaseOptions = {}): { stderr: string; exitCode: number | null } {
  const r = spawnSync("bun", ["-e", SCRIPT(body, options)], { encoding: "utf8", timeout: 170_000 });
  return { stderr: r.stderr ?? "", exitCode: r.status };
}
/** Each case starts its own process, and the large ones take a few seconds on a busy machine. */
export const EMAIL_CASE_TIMEOUT = 180_000;
