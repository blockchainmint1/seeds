import { coinEmailStatus } from "@/lib/coin-waitlist";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Eye, LayoutTemplate, Plus, Search, Send } from "lucide-react";
import { toast } from "sonner";
import {
  addEmailSubscribers, getEmailCampaign, getEmailHistory, getEmailOverview, getEmailSubscribers,
  confirmEmailsAccepted, previewEmail, recoverEmailCampaign, sendEmailBatch, sendEmailTest, setEmailSubscriber, startEmailCampaign,
} from "@/lib/email-admin.functions";
import { BODY_MAX, RESUBSCRIBE_REASON_MAX, SUBJECT_MAX, draftProblem, resubscribeReasonProblem, type Draft } from "@/lib/email-admin";
import { Card, Note, TabTitle, Toggle, fieldLabel, inputCls } from "@/components/account/ui";
import { Loading, Panel, Stat } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { fmtAgo } from "@/lib/format";
import { getCoinWaitlist, unsubscribeCoinWaitlist } from "@/lib/coin-waitlist.functions";
import { PinResetPanel } from "@/components/admin/PinResetPanel";
import { PIN_RESET_DRAFT } from "@/lib/approval-pin/team-reset";
import { INTERRUPTED_AFTER_MINUTES, confirmSummary, countsLine, isAccountAudience, unsettledLabel, type ReviewedLine } from "@/lib/email-admin";
import { MessageTable } from "@/components/admin/email/MessageTable";
import { when } from "@/components/admin/email/format";
import { CutOffRecovery } from "@/components/admin/email/CutOffRecovery";

const TABS = [["send", "Write an email"], ["sent", "Sent emails"], ["person", "Look up a person"], ["subscribers", "Subscribers"], ["coin", "Coin waitlist"]] as const;
type Tab = (typeof TABS)[number][0];

export const Route = createFileRoute("/_authenticated/admin/communication/email")({
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>): { tab?: Tab } => {
    const t = s["tab"];
    return TABS.some(([k]) => k === t) && t !== "send" ? { tab: t as Tab } : {};
  },
  head: () => ({
    meta: [
      { title: "Email — Seeds admin" },
      { name: "description", content: "Write and send Seeds emails, see everything sent to a person, link clicks, and who is subscribed." },
      { property: "og:title", content: "Email — Seeds admin" },
      { property: "og:description", content: "Seeds' built-in email: sends, history, link clicks and subscribers." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: EmailPage,
});

const th = "px-3 py-2 text-left font-normal";
const td = "px-3 py-2";
const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");

function EmailPage() {
  const { tab = "send" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const load = useServerFn(getEmailOverview);
  const q = useQuery({ queryKey: ["admin-email"], queryFn: () => load(), retry: false });
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <div className="space-y-5">
      <TabTitle title="Email" desc="Write to a class or to your subscribers, and see every email Seeds has sent to a person, what they clicked, and whether they're subscribed." />
      <Link to="/admin/communication/email/templates" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-primary hover:underline">
        <LayoutTemplate aria-hidden className="size-4" /> See every email template
      </Link>
      <div role="tablist" aria-label="Email sections" className="flex gap-1 overflow-x-auto border-b border-border">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" type="button" aria-selected={tab === k}
            onClick={() => void navigate({ to: ".", search: k === "send" ? {} : { tab: k } })}
            className={`whitespace-nowrap border-b-2 px-3 py-2 text-sm ${tab === k ? "border-primary font-semibold text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
            {label}
          </button>
        ))}
      </div>
      {q.isPending ? <Loading /> : q.error ? <p role="alert" className="text-sm text-destructive">{errText(q.error)}</p> : (
        <>
          {!q.data.ready ? <Note tone="warn">Email isn't set up on this copy of Seeds right now, so nothing can be sent from here.</Note> : null}
          {tab === "send" && q.data.accountNoticeProblem ? <p role="alert" className="mb-4 rounded-sm border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm">{q.data.accountNoticeProblem}</p> : null}
          {tab === "send" ? <Compose audiences={q.data.audiences} onSent={(id) => { setOpenId(id); void navigate({ to: ".", search: { tab: "sent" } }); }} /> : null}
          {tab === "sent" ? (
            <Panel title="Sent emails">
              <table className="w-full whitespace-nowrap text-sm">
                <thead className="label-caps text-muted-foreground"><tr className="border-b border-border">{["Subject", "To", "When", "Sent", "Didn't send", "Waiting", "Not settled", "Clicks", ""].map((h) => <th key={h} scope="col" className={th}>{h}</th>)}</tr></thead>
                <tbody>
                  {q.data.campaigns.map((c) => (
                    <tr key={c.id} className="border-b border-border/50 last:border-0">
                      <td className={`${td} max-w-[22rem] truncate font-medium`}>{c.subject}</td>
                      <td className={`${td} text-xs`}>{c.audienceLabel}</td>
                      <td className={`${td} text-xs text-muted-foreground`}>{when(c.createdAt)}</td>
                      <td className={td}>{c.sent} of {c.total}</td>
                      <td className={`${td} ${c.failed ? "text-destructive" : "text-muted-foreground"}`}>{c.failed}</td>
                      <td className={`${td} ${c.waiting ? "text-warn" : "text-muted-foreground"}`}>{c.waiting}</td>
                      <td className={`${td} text-xs ${c.interrupted ? "text-warn" : "text-muted-foreground"}`}>{unsettledLabel(c)}</td>
                      <td className={`${td} text-xs`}>{c.trackLinks ? `${c.clicks} from ${c.clickers} ${c.clickers === 1 ? "person" : "people"}` : "Not tracked"}</td>
                      <td className={td}><Button size="sm" variant="outline" onClick={() => setOpenId(c.id)}>Open</Button></td>
                    </tr>
                  ))}
                  {!q.data.campaigns.length ? <tr><td colSpan={9} className="px-3 py-6 text-muted-foreground">Nothing has been sent from here yet.</td></tr> : null}
                </tbody>
              </table>
            </Panel>
          ) : null}
          {tab === "person" ? <PersonLookup /> : null}
          {tab === "subscribers" ? <Subscribers subscribed={q.data.subscribed} unsubscribed={q.data.unsubscribed} /> : null}
          {tab === "coin" ? <CoinList /> : null}
        </>
      )}
      <Dialog open={openId !== null} onOpenChange={(o) => { if (!o) setOpenId(null); }}>
        <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">{openId ? <CampaignDetail id={openId} /> : null}</DialogContent>
      </Dialog>
    </div>
  );
}

const EMPTY: Draft = { subject: "", body: "", eyebrow: "", buttonLabel: "", buttonUrl: "" };

function Compose({ audiences, onSent }: { audiences: { key: string; label: string; count: number; kind: "class" | "news"; expect?: string }[]; onSent: (id: string) => void }) {
  const qc = useQueryClient();
  const preview = useServerFn(previewEmail);
  const test = useServerFn(sendEmailTest);
  const start = useServerFn(startEmailCampaign);
  const batch = useServerFn(sendEmailBatch);
  const [audience, setAudience] = useState(audiences[0]?.key ?? "");
  const [d, setD] = useState<Draft>(EMPTY);
  const [track, setTrack] = useState(true);
  const [html, setHtml] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const aud = audiences.find((a) => a.key === audience);
  const problem = draftProblem(d);
  const set = (k: keyof Draft) => (e: { target: { value: string } }) => setD((p) => ({ ...p, [k]: e.target.value }));

  async function run(name: string, fn: () => Promise<void>) {
    setBusy(name);
    try { await fn(); } catch (e) { toast.error(errText(e)); } finally { setBusy(null); }
  }
  async function sendAll() {
    if (!aud) return;
    setConfirm(false);
    await run("send", async () => {
      const c = await start({ data: { draft: d, audience: aud.key, trackLinks: track, expect: aud.expect } });
      let sent = 0, failed = 0, skipped = 0, left = c.total, unconfirmed = 0, stopped: string | null = null;
      // Each call sends a small batch; keep going until nobody is waiting.
      for (let i = 0; left > 0 && i < 500; i++) {
        setProgress(`Sending… ${sent} of ${c.total}`);
        const r = await batch({ data: { campaignId: c.id } });
        sent += r.sent; failed += r.failed; skipped += r.skipped; left = r.left;
        addUnconfirmed(c.id, r.unconfirmed); unconfirmed += r.unconfirmed.length;
        if (r.stopped) { stopped = r.stopped; break; }
        if (!r.sent && !r.failed && !r.skipped) break;
      }
      setProgress(null);
      const leftOut = skipped ? ` ${skipped} ${skipped === 1 ? "was" : "were"} left out because the email no longer applies to them; Sent emails shows why.` : "";
      if (stopped || unconfirmed) toast.error(`Sent to ${sent}, then sending stopped. ${unconfirmed ? `${unconfirmed} ${unconfirmed === 1 ? "email was" : "emails were"} accepted by the mail service but couldn't be recorded. ` : ""}${stopped ?? ""} Open the email under Sent emails to finish.`, { duration: 30_000 });
      else if (failed || left) toast.error(`Sent to ${sent}. ${failed} didn't send${left ? ` and ${left} are still waiting` : ""}. Open the email under Sent emails to see who${left ? ", and to send to or cancel the ones waiting" : ""}.${leftOut}`);
      else toast.success(`Sent to ${sent} ${sent === 1 ? "person" : "people"}.${leftOut}`);
      setD(EMPTY); setHtml(null);
      await Promise.all([qc.invalidateQueries({ queryKey: ["admin-email"] }), qc.invalidateQueries({ queryKey: ["admin-pin-reset"] })]);
      onSent(c.id);
    });
    setProgress(null);
  }

  const account = isAccountAudience(aud?.key ?? "");
  return (
    <>
    <PinResetPanel canSend={(key) => audiences.some((a) => a.key === key)} onUseDraft={(key) => { setAudience(key); setD(PIN_RESET_DRAFT); setHtml(null); }} />
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Card title="Write an email" desc="Plain words. A blank line starts a new paragraph.">
        <form className="space-y-4" onSubmit={(e: FormEvent) => { e.preventDefault(); if (!problem) setConfirm(true); }}>
          <label className="block">
            <span className={fieldLabel}>Who gets it</span>
            <select className={`${inputCls} mt-1`} value={audience} onChange={(e) => setAudience(e.target.value)}>
              {audiences.map((a) => <option key={a.key} value={a.key}>{a.label} ({a.count})</option>)}
            </select>
            <span className="mt-1 block text-xs text-muted-foreground">
              {account ? "Only the members that reset wiped who still need the notice: not anyone who already set a new PIN, already got it, or has no email address. An account notice has no unsubscribe link, so use it only for this. The send is refused if this list changed after the page loaded. The send and every recipient are kept under Sent emails." : aud?.key === "coin_waitlist" ? "Only confirmed addresses receive SEEDS coin pre-order updates. These people did not join general Seeds news. Every copy carries a coin-only unsubscribe link." : aud?.kind === "class" ? "Everyone with a paid seat in this class. Use it only for news about this class: it has no unsubscribe link. Anything else, such as another class or a product, goes to the subscriber list." : "Everyone on the subscriber list. Every copy carries a one-click unsubscribe link."}
            </span>
          </label>
          <label className="block">
            <span className={fieldLabel}>Subject</span>
            <input className={`${inputCls} mt-1`} maxLength={SUBJECT_MAX} value={d.subject} onChange={set("subject")} placeholder="Class reunion tomorrow at 6 PM Central" />
          </label>
          <label className="block">
            <span className={fieldLabel}>Small label above the title (optional)</span>
            <input className={`${inputCls} mt-1`} value={d.eyebrow} onChange={set("eyebrow")} placeholder={account ? "Account notice" : aud?.kind === "class" ? "To the Moon class" : "Seeds news"} />
          </label>
          <label className="block">
            <span className={fieldLabel}>Message</span>
            <textarea className={`${inputCls} mt-1 min-h-[16rem] font-mono text-[13px]`} maxLength={BODY_MAX} value={d.body} onChange={set("body")} placeholder={"Hi {first},\n\nWe have a lot to catch up on:\n\n- **Points:** let's talk them through.\n- **The vote:** where the money goes.\n\n> Thursday at 6 PM Central on Zoom.\n\nSee you there!"} />
            <span className="mt-1 block text-xs text-muted-foreground">
              <code>{"{first}"}</code> = their first name · <code>- item</code> = bullet · <code>**bold**</code> · <code>&gt; text</code> = highlighted box · <code>## Heading</code> · <code>[words](https://link)</code>
            </span>
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block"><span className={fieldLabel}>Button words (optional)</span><input className={`${inputCls} mt-1`} value={d.buttonLabel} onChange={set("buttonLabel")} placeholder="Open Seeds" /></label>
            <label className="block"><span className={fieldLabel}>Button link</span><input className={`${inputCls} mt-1`} value={d.buttonUrl} onChange={set("buttonUrl")} placeholder="https://seeds.honest.money/…" /></label>
          </div>
          <Toggle checked={track} onChange={setTrack} label="Count link clicks" hint="Links pass through Seeds so you can see who opened which link. No IP address or device is kept." />
          {problem && (d.subject || d.body) ? <Note tone="warn">{problem}</Note> : null}
          {progress ? <Note>{progress}</Note> : null}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" disabled={Boolean(problem) || busy !== null || !aud}
              onClick={() => void run("preview", async () => { setHtml((await preview({ data: { draft: d, kind: aud!.kind, coinUpdates: aud!.key === "coin_waitlist", account } })).html); })}><Eye /> Preview</Button>
            <Button type="button" variant="outline" size="sm" disabled={Boolean(problem) || busy !== null || !aud}
              onClick={() => void run("test", async () => { const r = await test({ data: { draft: d, kind: aud!.kind, coinUpdates: aud!.key === "coin_waitlist", account } }); toast.success(`Test sent to ${r.to}.`); })}>Send me a test</Button>
            <Button type="submit" size="sm" disabled={Boolean(problem) || busy !== null || !aud?.count}><Send /> {busy === "send" ? "Sending…" : `Send to ${aud?.count ?? 0}`}</Button>
          </div>
        </form>
      </Card>
      <Card title="Preview" desc="Exactly what arrives, with a sample first name.">
        {html ? <iframe title="Email preview" sandbox="" srcDoc={html} className="h-[42rem] w-full rounded-sm border border-border bg-white" /> : <p className="text-sm text-muted-foreground">Press Preview to see the finished email here.</p>}
      </Card>
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Send to {aud?.count} {aud?.count === 1 ? "person" : "people"}?</DialogTitle>
            <DialogDescription>"{d.subject.trim()}" goes to {aud?.label}. An email can't be taken back once it's sent.</DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setConfirm(false)}>Not yet</Button>
            <Button size="sm" onClick={() => void sendAll()}><Send /> Send now</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
    </>
  );
}

/**
 * Emails the mail service accepted but whose result Seeds could not save (audit SEEDS-020), by send.
 * Kept for this browser tab so the warning survives moving between Send and Sent emails. Each entry
 * carries the server's signed receipt, which is what lets them be recorded as sent later.
 */
type Unconfirmed = { id: string; receipt: string };
const unconfirmedKey = (campaignId: string) => `seeds-email-unconfirmed:${campaignId}`;
function readUnconfirmed(campaignId: string): Unconfirmed[] {
  try { const v: unknown = JSON.parse(window.sessionStorage.getItem(unconfirmedKey(campaignId)) ?? "[]"); return Array.isArray(v) ? (v as Unconfirmed[]) : []; } catch { return []; }
}
function writeUnconfirmed(campaignId: string, lines: Unconfirmed[]) {
  try {
    if (lines.length) window.sessionStorage.setItem(unconfirmedKey(campaignId), JSON.stringify(lines)); else window.sessionStorage.removeItem(unconfirmedKey(campaignId));
  } catch { /* the warning in the result message still stands */ }
}
function addUnconfirmed(campaignId: string, lines: Unconfirmed[]) {
  if (!lines.length) return;
  const have = readUnconfirmed(campaignId);
  writeUnconfirmed(campaignId, [...have, ...lines.filter((l) => !have.some((h) => h.id === l.id))]);
}

function CampaignDetail({ id }: { id: string }) {
  const load = useServerFn(getEmailCampaign);
  const batch = useServerFn(sendEmailBatch);
  const recover = useServerFn(recoverEmailCampaign);
  const confirm = useServerFn(confirmEmailsAccepted);
  const qc = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const q = useQuery({ queryKey: ["admin-email-campaign", id], queryFn: () => load({ data: { id } }), retry: false });
  if (q.isPending) return <Loading />;
  if (q.error) return <p role="alert" className="text-sm text-destructive">{errText(q.error)}</p>;
  const c = q.data;
  const refresh = () => Promise.all([q.refetch(), qc.invalidateQueries({ queryKey: ["admin-email"] }), qc.invalidateQueries({ queryKey: ["admin-pin-reset"] })]);
  const act = async (label: string, fn: () => Promise<string>) => {
    setBusy(label);
    try { toast.success(await fn()); } catch (e) { toast.error(errText(e)); } finally { setBusy(null); await refresh(); }
  };
  // Carries on with the lines that were saved but never sent. Each line is claimed in the database before it is sent, so nobody gets two.
  const sendWaiting = () => act("Sending…", async () => {
    let sent = 0, failed = 0, skipped = 0, left = c.recovery.waiting;
    for (let i = 0; left > 0 && i < 500; i++) {
      const r = await batch({ data: { campaignId: id } });
      sent += r.sent; failed += r.failed; skipped += r.skipped; left = r.left;
      addUnconfirmed(id, r.unconfirmed);
      if (r.stopped) throw new Error(`Sent to ${sent}, then sending stopped. ${r.stopped}`);
      if (!r.sent && !r.failed && !r.skipped) break;
    }
    return `Sent to ${sent}.${failed ? ` ${failed} didn't send.` : ""}${skipped ? ` ${skipped} left out because the email no longer applies to them.` : ""}${left ? ` ${left} are still waiting.` : ""}`;
  });
  const cancelWaiting = () => act("Cancelling…", async () => `${(await recover({ data: { campaignId: id, action: "cancel_waiting" } })).changed} cancelled. They can be included in a new email.`);
  // Emails this tab saw accepted by the mail service but not recorded. Lines whose result is saved by now drop out.
  const accepted = readUnconfirmed(id).filter((l) => c.people.some((p) => p.id === l.id && p.status !== "sent"));
  const recordAccepted = () => act("Recording…", async () => {
    const r = await confirm({ data: { campaignId: id, lines: accepted } });
    // A receipt is dropped only for an email now stored as sent.
    writeUnconfirmed(id, r.unconfirmed);
    const said = confirmSummary(r);
    if (said.unresolved) throw new Error(said.text);
    return said.text;
  });
  // Cut-off emails this tab holds no receipt for. The ones with a receipt are handled by the box above, never offered as "not sent".
  const cutOff = c.people.filter((p) => p.cutOff && p.claimedAt && !accepted.some((l) => l.id === p.id)).map((p) => ({ id: p.id, toEmail: p.toEmail, toName: p.toName, claimedAt: p.claimedAt as string, note: p.note, unanswered: p.unanswered }));
  const resolveCutOff = (action: "record_sent" | "mark_interrupted", lines: ReviewedLine[]) => {
    const what = action === "record_sent"
      ? `Record ${lines.length} ${lines.length === 1 ? "email" : "emails"} as sent? Do this only if you know ${lines.length === 1 ? "it" : "they"} went out.`
      : `Mark ${lines.length} ${lines.length === 1 ? "email" : "emails"} as not sent? Anyone whose email did go out would get a second copy from a new send.`;
    if (!window.confirm(what)) return;
    void act("Saving…", async () => `${(await recover({ data: { campaignId: id, action, lines } })).changed} ${action === "record_sent" ? "recorded as sent" : "marked as not sent"}.`);
  };
  return (
    <div className="min-w-0 space-y-4">
      <DialogHeader>
        <DialogTitle>{c.subject}</DialogTitle>
        <DialogDescription>To {c.audienceLabel} · {when(c.createdAt)} · {c.trackLinks ? "link clicks counted" : "link clicks not counted"}</DialogDescription>
      </DialogHeader>
      <p className="text-sm text-muted-foreground" data-testid="campaign-counts">
        {countsLine(c.counts, c.recovery)}
      </p>
      {accepted.length ? (
        <div role="alert" className="space-y-2 rounded-sm border border-destructive/50 bg-destructive/5 px-3 py-3 text-sm">
          <p className="font-medium">{accepted.length} {accepted.length === 1 ? "email was" : "emails were"} accepted by the mail service, but Seeds couldn't record that.</p>
          <p>{accepted.length === 1 ? "It went out, and isn't" : "They went out, and aren't"} recorded as sent below. Record {accepted.length === 1 ? "it" : "them"} as sent before doing anything else with this email. {accepted.length === 1 ? "It is" : "They are"} left out of the cut-off list below so {accepted.length === 1 ? "it" : "they"} can't be marked as not sent from this page.</p>
          <Button size="sm" disabled={busy !== null} onClick={recordAccepted}>{busy === "Recording…" ? busy : `Record the ${accepted.length} as sent`}</Button>
        </div>
      ) : null}
      {c.recovery.waiting || c.recovery.interrupted || c.recovery.inProgress ? (
        <div role="status" className="space-y-3 rounded-sm border border-warn/50 bg-warn/5 px-3 py-3 text-sm">
          <p className="font-medium">This email didn't finish sending.</p>
          {c.recovery.waiting ? (
            <div className="space-y-2">
              <p>{c.recovery.waiting} {c.recovery.waiting === 1 ? "person is" : "people are"} still waiting. While they wait, they are not offered in a new email, so choose one:</p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" disabled={busy !== null} onClick={sendWaiting}>{busy === "Sending…" ? busy : `Send to the ${c.recovery.waiting} waiting`}</Button>
                <Button size="sm" variant="outline" disabled={busy !== null} onClick={cancelWaiting}>{busy === "Cancelling…" ? busy : `Cancel the ${c.recovery.waiting} waiting`}</Button>
              </div>
              <p className="text-xs text-muted-foreground">Sending carries on with exactly these people; nobody already sent to gets a second copy. Cancelling sends nothing and frees them for a new email.</p>
            </div>
          ) : null}
          {cutOff.length ? <CutOffRecovery rows={cutOff} busy={busy !== null} onResolve={resolveCutOff} /> : null}
          {c.recovery.inProgress ? <p className="text-xs text-muted-foreground">{c.recovery.inProgress} {c.recovery.inProgress === 1 ? "was" : "were"} picked up for sending in the last {INTERRUPTED_AFTER_MINUTES} minutes and may still be going out, so nothing is offered for {c.recovery.inProgress === 1 ? "it" : "them"} yet. If {c.recovery.inProgress === 1 ? "it is" : "they are"} still here {INTERRUPTED_AFTER_MINUTES} minutes after that, open this email again to say what happened to {c.recovery.inProgress === 1 ? "it" : "them"}.</p> : null}
        </div>
      ) : null}
      <details className="rounded-sm border border-border px-3 py-2 text-sm">
        <summary className="cursor-pointer font-medium">What was written</summary>
        <pre className="mt-2 whitespace-pre-wrap font-sans text-sm text-muted-foreground">{c.body}</pre>
      </details>
      {c.links.length ? (
        <Panel title="Links clicked">
          <table className="w-full text-sm"><tbody>{c.links.map((l) => <tr key={l.url} className="border-b border-border/50 last:border-0"><td className={`${td} break-all`}>{l.url}</td><td className={`${td} text-right`}>{l.clicks}</td></tr>)}</tbody></table>
        </Panel>
      ) : null}
      <Panel title={`People (${c.people.length})`}><MessageTable rows={c.people} showWhat={false} /></Panel>
    </div>
  );
}

function PersonLookup() {
  const load = useServerFn(getEmailHistory);
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const r = useQuery({ queryKey: ["admin-email-history", q], queryFn: () => load({ data: { q } }), enabled: q.length >= 3, retry: false });
  return (
    <div className="space-y-4">
      <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); setQ(text.trim().toLowerCase()); }}>
        <label className="relative min-w-[14rem] flex-1 sm:max-w-sm">
          <span className="sr-only">Email address</span>
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input className={`${inputCls} pl-8`} placeholder="Email address, or part of one" value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <Button type="submit" size="sm" disabled={text.trim().length < 3}>Look up</Button>
      </form>
      {!q ? <p className="text-sm text-muted-foreground">Type an email address to see every email Seeds sent it, what was clicked, and its subscribe history. Emails sent before today's update appear only for To the Moon admin messages.</p>
        : r.isPending ? <Loading /> : r.error ? <p role="alert" className="text-sm text-destructive">{errText(r.error)}</p> : (
          <>
            {r.data.subscribers.length ? (
              <Panel title="Seeds news">
                <table className="w-full whitespace-nowrap text-sm"><tbody>
                  {r.data.subscribers.map((s) => <tr key={s.email} className="border-b border-border/50 last:border-0"><td className={td}>{s.email}</td><td className={`${td} ${s.status === "subscribed" ? "text-primary" : "text-muted-foreground"}`}>{s.status === "subscribed" ? "Subscribed" : "Unsubscribed"}</td><td className={`${td} text-xs text-muted-foreground`}>since {when(s.since)}</td></tr>)}
                </tbody></table>
              </Panel>
            ) : <Note>Not on the Seeds news list.</Note>}
            <Panel title={`Emails sent (${r.data.messages.length})`}><MessageTable rows={r.data.messages} showWhat /></Panel>
            {r.data.clicks.length ? (
              <Panel title="Links clicked">
                <table className="w-full text-sm"><tbody>{r.data.clicks.map((c, i) => <tr key={i} className="border-b border-border/50 last:border-0"><td className={`${td} break-all`}>{c.url}</td><td className={`${td} whitespace-nowrap text-xs text-muted-foreground`}>{when(c.at)}</td></tr>)}</tbody></table>
              </Panel>
            ) : null}
            {r.data.events.length ? (
              <Panel title="Subscribe history">
                <table className="w-full whitespace-nowrap text-sm"><tbody>{r.data.events.map((e, i) => <tr key={i} className="border-b border-border/50 last:border-0"><td className={td}>{e.email}</td><td className={td}>{e.action === "subscribed" ? "Subscribed" : "Unsubscribed"}</td><td className={`${td} text-xs`}>{SOURCE[e.source] ?? e.source}{e.reason ? <span className="block max-w-[28rem] whitespace-normal text-muted-foreground">Reason: {e.reason}</span> : null}</td><td className={`${td} text-xs text-muted-foreground`}>{when(e.at)}</td></tr>)}</tbody></table>
              </Panel>
            ) : null}
          </>
        )}
    </div>
  );
}

const SOURCE: Record<string, string> = { admin: "Changed by an admin", admin_list: "Added by an admin", unsubscribe_link: "Unsubscribe link in an email", admin_reason: "Switched back on by an admin", coin_waitlist: "SEEDS coin waitlist (coin updates only)" };

function CoinList() {
  const qc = useQueryClient();
  const load = useServerFn(getCoinWaitlist);
  const unsubscribe = useServerFn(unsubscribeCoinWaitlist);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const q = useQuery({ queryKey: ["admin-coin-waitlist", search, page], queryFn: () => load({ data: { q: search, page } }), placeholderData: keepPreviousData, retry: false });
  return <div className="space-y-4">
    <Note>These people asked for SEEDS coin pre-order emails only, not general news. Joining isn't an order or payment. Use Write an email → SEEDS coin waitlist to contact them; every copy includes an unsubscribe link. Joining sends one confirmation request, not a coin update. Only confirmed addresses can receive campaigns; existing unconfirmed entries must confirm from the homepage. Confirmation never reverses an unsubscribe.</Note>
    <Panel title={`SEEDS coin waitlist (${q.data?.total ?? 0})`} right={<input aria-label="Search coin waitlist" className={`${inputCls} w-48 py-1.5`} value={search} placeholder="Search email" onChange={(e) => { setSearch(e.target.value); setPage(0); }} />}>
      {q.isPending ? <Loading /> : q.error ? <p role="alert">{errText(q.error)}</p> : <div className="overflow-x-auto"><table className="w-full whitespace-nowrap text-sm">
        <thead><tr>{["Email", "Joined", "Status", ""].map((h) => <th key={h} className={th} scope="col">{h}</th>)}</tr></thead>
        <tbody>{q.data.rows.map((r) => <tr key={r.id} className="border-b border-border/50">
          <td className={td} title={r.consent_text}>{r.email}</td><td className={td}>{when(r.created_at)}</td><td className={td}>{coinEmailStatus(r)}</td>
          <td className={td}>{!r.unsubscribed_at ? <Button variant="outline" size="sm" disabled={busy} onClick={async () => {
            setBusy(true);
            try { await unsubscribe({ data: { id: r.id } }); await Promise.all([qc.invalidateQueries({ queryKey: ["admin-coin-waitlist"] }), qc.invalidateQueries({ queryKey: ["admin-email"] })]); }
            catch (e) { toast.error(errText(e)); } finally { setBusy(false); }
          }}>Unsubscribe</Button> : null}</td>
        </tr>)}{!q.data.rows.length ? <tr><td className={td} colSpan={4}>No one matches this list yet.</td></tr> : null}</tbody>
      </table></div>}
    </Panel>
    <div className="flex items-center gap-3"><Button variant="outline" size="sm" disabled={page === 0 || q.isFetching} onClick={() => setPage(page - 1)}>Previous</Button><span className="text-sm">Page {page + 1}</span><Button variant="outline" size="sm" disabled={q.isFetching || (page + 1) * 50 >= (q.data?.total ?? 0)} onClick={() => setPage(page + 1)}>Next</Button></div>
  </div>;
}

function Subscribers({ subscribed, unsubscribed }: { subscribed: number; unsubscribed: number }) {
  const qc = useQueryClient();
  const load = useServerFn(getEmailSubscribers);
  const add = useServerFn(addEmailSubscribers);
  const setOne = useServerFn(setEmailSubscriber);
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [again, setAgain] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const reasonProblem = resubscribeReasonProblem(reason);
  const q = useQuery({ queryKey: ["admin-email-subscribers", search], queryFn: () => load({ data: { q: search } }), placeholderData: keepPreviousData, retry: false });
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ["admin-email-subscribers"] }), qc.invalidateQueries({ queryKey: ["admin-email"] })]);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:max-w-md">
        <Stat label="Subscribed" value={String(subscribed)} tone="good" />
        <Stat label="Unsubscribed" value={String(unsubscribed)} />
      </div>
      <Note>Only add people who asked to hear from Seeds. Anyone who unsubscribes is never emailed news again, and pasting their address back in won't re-add them. Switching one person back on needs a typed reason, which is kept in their history.</Note>
      <Panel title="Seeds news list" right={
        <div className="flex flex-wrap items-center gap-2">
          <input aria-label="Search subscribers" className={`${inputCls} w-48 py-1.5`} placeholder="Search email" value={search} onChange={(e) => setSearch(e.target.value.trim().toLowerCase())} />
          <Button size="sm" variant="outline" onClick={() => setAdding(true)}><Plus /> Add people</Button>
        </div>}>
        {q.isPending ? <div className="p-4"><Loading /></div> : q.error ? <p role="alert" className="p-4 text-sm text-destructive">{errText(q.error)}</p> : (
          <table className="w-full whitespace-nowrap text-sm">
            <thead className="label-caps text-muted-foreground"><tr className="border-b border-border">{["Email", "Name", "Status", "How", "Since", ""].map((h) => <th key={h} scope="col" className={th}>{h}</th>)}</tr></thead>
            <tbody>
              {q.data.map((s) => (
                <tr key={s.email} className="border-b border-border/50 last:border-0">
                  <td className={td}>{s.email}</td>
                  <td className={td}>{s.name ?? "—"}</td>
                  <td className={`${td} ${s.status === "subscribed" ? "text-primary" : "text-muted-foreground"}`}>{s.status === "subscribed" ? "Subscribed" : "Unsubscribed"}</td>
                  <td className={`${td} text-xs`}>{SOURCE[s.source] ?? s.source}</td>
                  <td className={`${td} text-xs text-muted-foreground`}>{when(s.since)}</td>
                  <td className={td}>
                    {s.status === "subscribed" ? (
                      <Button size="sm" variant="outline" disabled={busy} onClick={async () => {
                        setBusy(true);
                        try { await setOne({ data: { email: s.email, subscribed: false } }); await refresh(); toast.success(`${s.email} unsubscribed.`); } catch (e) { toast.error(errText(e)); } finally { setBusy(false); }
                      }}>Unsubscribe</Button>
                    ) : (
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => { setReason(""); setAgain(s.email); }}>Subscribe again</Button>
                    )}
                  </td>
                </tr>
              ))}
              {!q.data.length ? <tr><td colSpan={6} className="px-3 py-6 text-muted-foreground">{search ? "No one matches." : "No subscribers yet."}</td></tr> : null}
            </tbody>
          </table>
        )}
      </Panel>
      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Add subscribers</DialogTitle>
            <DialogDescription>One per line: an email address, optionally followed by a comma and the name.</DialogDescription>
          </DialogHeader>
          <textarea className={`${inputCls} min-h-[10rem] font-mono text-[13px]`} value={text} onChange={(e) => setText(e.target.value)} placeholder={"ann@example.com, Ann Lee\nsam@example.com"} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setAdding(false)}>Cancel</Button>
            <Button size="sm" disabled={busy || !text.trim()} onClick={async () => {
              setBusy(true);
              try {
                const r = await add({ data: { text } });
                toast[r.bad.length ? "warning" : "success"](`Added ${r.added}.${r.unchanged ? ` ${r.unchanged} were already on the list and stay as they were.` : ""}${r.bad.length ? ` Couldn't read: ${r.bad.slice(0, 5).join(", ")}` : ""}`);
                setText(""); setAdding(false); await refresh();
              } catch (e) { toast.error(errText(e)); } finally { setBusy(false); }
            }}>Add</Button>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={again !== null} onOpenChange={(o) => { if (!o) setAgain(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Subscribe {again} again?</DialogTitle>
            <DialogDescription>This person is unsubscribed. Only switch them back on if they asked to hear from Seeds again. Your reason is saved in their history with your name.</DialogDescription>
          </DialogHeader>
          <label className="block">
            <span className={fieldLabel}>Reason</span>
            <textarea className={`${inputCls} mt-1 min-h-[6rem]`} maxLength={RESUBSCRIBE_REASON_MAX} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Asked by email on Dec 16 to get Seeds news again" />
          </label>
          {reason.trim() && reasonProblem ? <p role="alert" className="text-xs text-destructive">{reasonProblem}</p> : null}
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setAgain(null)}>Cancel</Button>
            <Button size="sm" disabled={busy || !!reasonProblem} onClick={async () => {
              if (!again) return;
              setBusy(true);
              try { await setOne({ data: { email: again, subscribed: true, reason: reason.trim() } }); await refresh(); toast.success(`${again} subscribed again.`); setAgain(null); } catch (e) { toast.error(errText(e)); } finally { setBusy(false); }
            }}>Subscribe again</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
