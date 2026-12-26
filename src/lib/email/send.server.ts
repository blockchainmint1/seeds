/**
 * Seeds email delivery through Amazon SES. Server-only and best-effort:
 * failures are logged and never break the action that triggered them.
 *
 * Who gets what:
 *   welcome            once per account (alert_log dedupe)
 *   trades category    only if profiles.email_trade_confirmations
 *   weekly             only if profiles.email_weekly_update; carries one-click unsubscribe
 *   security           always (account changes can't be opted out of)
 */
import { mailOutcome, REFUSED_NOTE, unknownNote } from "./mail-outcome";
import { SITE } from "./components";
import { makeUnsubToken } from "./links";
import { TEMPLATES, renderTemplate, type TemplateName, type TemplateProps } from "./registry";
import { sesConfigured, sesSend } from "./ses.server";
import { isPlaceholderEmail } from "../key-signin/rules";
import type { AccountNotice, ChangeThing } from "./notices";

/** honest.money is a verified SES identity; seeds.honest.money is a subdomain of it. */
export const EMAIL_FROM = "Seeds <no-reply@seeds.honest.money>";
export const EMAIL_REPLY_TO = "support@honest.money";

export type Recipient = { userId: string; email: string; name: string; timezone: string; tradeEmails: boolean; weeklyEmails: boolean };

export async function loadRecipient(userId: string): Promise<Recipient | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const [{ data: prof }, { data: u }] = await Promise.all([
    supabaseAdmin.from("profiles").select("display_name, timezone, email_trade_confirmations, email_weekly_update").eq("id", userId).maybeSingle(),
    supabaseAdmin.auth.admin.getUserById(userId),
  ]);
  const email = u?.user?.email;
  // Coin / outside-wallet accounts start with an address nobody owns until they confirm a real one.
  if (!email || isPlaceholderEmail(email)) return null;
  return {
    userId, email,
    name: (prof?.display_name || email.split("@")[0] || "there").slice(0, 40),
    timezone: prof?.timezone || "UTC",
    tradeEmails: prof?.email_trade_confirmations ?? true,
    weeklyEmails: prof?.email_weekly_update ?? true,
  };
}

export function unsubscribeUrl(userId: string): string {
  const secret = process.env.EMAIL_LINK_SECRET;
  if (!secret) throw new Error("EMAIL_LINK_SECRET missing");
  return `${SITE}/api/public/email/unsubscribe?t=${encodeURIComponent(makeUnsubToken(secret, "weekly", userId))}`;
}

export type DeliverOpts = { subjectPrefix?: string; /** Whose account this is about, when known (shows in their email history). */ userId?: string; /** The admin who pressed Send, for admin-written mail. */ sentBy?: string };

/**
 * One line in the email history (Admin → Communication) for every email Seeds sends.
 * Security emails are logged by their name only, because their subject can carry a code.
 * Best-effort: a history problem never stops or fails an email.
 */
async function logEmail(row: { to: string; template: TemplateName; subject: string; status: "sent" | "failed"; messageId?: string; note?: string; opts: DeliverOpts }) {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const def = TEMPLATES[row.template];
    const { error } = await supabaseAdmin.from("email_messages").insert({
      to_email: row.to.trim().toLowerCase(), template: row.template,
      subject: (def.category === "security" ? def.label : row.subject).slice(0, 200),
      status: row.status, user_id: row.opts.userId ?? null, sent_by: row.opts.sentBy ?? null,
      ses_message_id: row.messageId ?? null, note: row.note ?? null, sent_at: row.status === "sent" ? new Date().toISOString() : null,
    });
    if (error) console.error("[email] history not saved", row.template, error.message);
  } catch (e) {
    console.error("[email] history not saved", row.template, e instanceof Error ? e.message : e);
  }
}

/** Deliver one message to an address (used by previews/tests and by emailUser). */
export async function deliver<K extends TemplateName>(to: string, name: K, props: TemplateProps[K], opts: DeliverOpts = {}) {
  if (isPlaceholderEmail(to)) throw new Error("No deliverable email on this account");
  const r = await renderTemplate(name, props);
  const unsub = name === "weekly-update" ? (props as TemplateProps["weekly-update"]).unsubscribeUrl
    : name === "ignite-interest" ? (props as TemplateProps["ignite-interest"]).unsubscribeUrl
    : name === "announcement" ? (props as TemplateProps["announcement"]).unsubscribeUrl : undefined;
  const subject = `${opts.subjectPrefix ?? ""}${r.subject}`;
  try {
    const sent = await sesSend({ from: EMAIL_FROM, replyTo: EMAIL_REPLY_TO, to, subject, html: r.html, text: r.text, ...(unsub ? { unsubscribeUrl: unsub } : {}) });
    await logEmail({ to, template: name, subject, status: "sent", messageId: sent.messageId, opts });
    return sent;
  } catch (err) {
    // One-off emails are not offered again from this history, so the line stays "failed"; the note says which kind it was.
    const known = mailOutcome(err);
    await logEmail({ to, template: name, subject, status: "failed", note: known.outcome === "refused" ? REFUSED_NOTE : unknownNote(known.problem), opts });
    throw err;
  }
}

/**
 * Email a member. `build` receives their name/timezone so templates show local
 * times. `dedupe` makes the send at-most-once per (user, template, key).
 */
export async function emailUser<K extends TemplateName>(
  userId: string,
  name: K,
  build: (r: Recipient) => TemplateProps[K] | Promise<TemplateProps[K]>,
  opts: { dedupe?: string; to?: string } = {},
): Promise<"sent" | "skipped" | "failed"> {
  try {
    if (!sesConfigured()) return "skipped";
    const r = await loadRecipient(userId);
    if (!r) return "skipped";
    const cat = TEMPLATES[name].category;
    if (cat === "trades" && !r.tradeEmails) return "skipped";
    if (cat === "weekly" && !r.weeklyEmails) return "skipped";
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const kind = `email:${name}`;
    if (opts.dedupe) {
      const { data: claimed } = await supabaseAdmin.from("alert_log")
        .upsert({ user_id: userId, kind, subject: opts.dedupe }, { onConflict: "user_id,kind,subject", ignoreDuplicates: true })
        .select("user_id");
      if (!claimed?.length) return "skipped";
    }
    try {
      await deliver(opts.to || r.email, name, await build(r), { userId });
      return "sent";
    } catch (err) {
      // Free the claim so a later attempt can retry.
      if (opts.dedupe) await supabaseAdmin.from("alert_log").delete().eq("user_id", userId).eq("kind", kind).eq("subject", opts.dedupe);
      throw err;
    }
  } catch (err) {
    console.error(`[email] ${name} for ${userId} failed`, err);
    return "failed";
  }
}

/** Security confirmation for a setting the member changed themselves. The subject reads "You changed your {thing}", so `thing` must be one of CHANGE_THINGS; anything else is an account notice. */
export async function emailAccountChange(userId: string, thing: ChangeThing, changes: string[], ifNotYou?: string) {
  return emailUser(userId, "account-change", (r) => ({ name: r.name, thing, changes, at: new Date().toISOString(), timezone: r.timezone, ifNotYou }));
}

/** Security notice that something happened on the account (a withdrawal, a cancelled order, a security event, a change by the Seeds team). The headline is the subject. */
export async function emailAccountNotice(userId: string, n: AccountNotice) {
  return emailUser(userId, "account-notice", (r) => ({ name: r.name, at: new Date().toISOString(), timezone: r.timezone, ...n }));
}

/** Uses the existing security delivery policy, but describes a sent payment accurately. */
export async function emailSwapPaymentSent(userId: string, changes: string[], ifNotYou?: string) {
  return emailUser(userId, "account-change", (r) => ({ name: r.name, thing: "Swap payment sent", changes, at: new Date().toISOString(), timezone: r.timezone, ifNotYou, headline: "Your swap payment was sent", swapPaymentSent: true }));
}
