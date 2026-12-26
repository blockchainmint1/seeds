import { useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { KeyRound } from "lucide-react";
import { toast } from "sonner";
import { getPinResetStatus, resetSeedsPinsBefore } from "@/lib/approval-pin/team-reset.functions";
import { PIN_CUTOFF_FORMAT, PIN_RESET_CONFIRM_WORDS, PIN_RESET_DEFAULT_CUTOFF, PIN_RESET_DEFAULT_REASON, PIN_RESET_REASON_MAX, cutoffText, noticeCountsText, parseCutoff, pinCutoffCountsText, pinResetProblem, pinResetProblemShown } from "@/lib/approval-pin/team-reset";
import { Note, fieldLabel, inputCls } from "@/components/account/ui";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const day = (iso: string) => new Date(iso).toLocaleString("en-US", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "UTC" }) + " UTC";

/**
 * Admin → Communication → Email: the two steps of the Seeds PIN reset. Step 1 wipes, as one logged
 * reset, the stored PINs last set before a cut-off time (the server move unless the admin types
 * another); a PIN set since then is kept. Step 2 loads the notice for that reset into the form,
 * where it is previewed, sent and kept under Sent emails. The notice can only reach members that
 * reset wiped.
 */
export function PinResetPanel({ onUseDraft, canSend }: { onUseDraft: (audience: string) => void; canSend: (audience: string) => boolean }) {
  const qc = useQueryClient();
  const load = useServerFn(getPinResetStatus);
  const reset = useServerFn(resetSeedsPinsBefore);
  const [cutoff, setCutoff] = useState(cutoffText(PIN_RESET_DEFAULT_CUTOFF));
  // The counts always belong to one exact cut-off. While the typed text isn't a time, the last good one stays on screen.
  const at = parseCutoff(cutoff);
  const [asked, setAsked] = useState(PIN_RESET_DEFAULT_CUTOFF);
  const q = useQuery({ queryKey: ["admin-pin-reset", asked], queryFn: () => load({ data: { cutoff: asked } }), retry: false, placeholderData: keepPreviousData });
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [reason, setReason] = useState(PIN_RESET_DEFAULT_REASON);
  const [busy, setBusy] = useState(false);
  if (q.isPending) return null;
  if (q.error || !q.data) return <Note tone="warn">The Seeds PIN reset status couldn't be loaded. Don't send a PIN notice until it loads.</Note>;
  const { withPin, before, since, resets } = q.data;
  // Counts for another cut-off than the one typed are never used to allow the reset.
  const counted = !q.isPlaceholderData && q.data.cutoff === at;
  const problem = pinResetProblem({ confirm, reason, cutoff, before: counted ? before : null, now: Date.now() });
  const counts = pinCutoffCountsText({ cutoff: q.data.cutoff, before, since });
  const future = at !== null && Date.parse(at) > Date.now();
  if (!withPin && !resets.length) return null;

  async function run() {
    setBusy(true);
    try {
      const r = await reset({ data: { confirm, reason, cutoff } });
      toast.success(`${r.wiped} ${r.wiped === 1 ? "PIN was" : "PINs were"} reset. No email was sent.`);
      setOpen(false); setConfirm("");
      await Promise.all([qc.invalidateQueries({ queryKey: ["admin-pin-reset"] }), qc.invalidateQueries({ queryKey: ["admin-email"] })]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't reset the PINs.");
    } finally { setBusy(false); }
  }

  return (
    <div className="mb-5 rounded-sm border border-border bg-surface p-4">
      <p className="flex items-center gap-2 text-sm font-semibold"><KeyRound className="h-4 w-4 text-primary" /> Seeds PIN reset</p>
      <p className="mt-1 text-sm text-muted-foreground">
        {withPin} {withPin === 1 ? "member has" : "members have"} a stored PIN now. {counts.before} {counts.since}{" "}
        Until a member sets a new PIN after a reset, their sends ask for the Telegram tap instead.
      </p>
      <div className="mt-3">
        <Button type="button" variant="outline" size="sm" disabled={!withPin} onClick={() => setOpen(true)}>1 · Reset the PINs from before a time</Button>
      </div>
      {resets.map((r) => {
        const c = noticeCountsText(r);
        return (
          <div key={r.batchId} className="mt-4 border-t border-border pt-3 text-sm">
            <p className="font-medium">Reset of {day(r.resetAt)}</p>
            <ul className="mt-1 space-y-0.5 text-muted-foreground">
              <li>{c.affected}</li>
              <li>{c.toSend}</li>
              {c.left.map((line) => <li key={line}>{line}</li>)}
              <li>{c.delivery}</li>
            </ul>
            {r.recipients.length ? (
              <details className="mt-2">
                <summary className="cursor-pointer text-xs text-muted-foreground">Show who a send now would reach</summary>
                <ul className="mt-1 max-h-48 overflow-y-auto text-xs text-muted-foreground">
                  {r.recipients.map((p) => <li key={p.email} className="break-all">{p.name ? `${p.name} · ` : ""}{p.email}</li>)}
                </ul>
              </details>
            ) : null}
            <div className="mt-2">
              <Button type="button" variant="outline" size="sm" disabled={!r.toSend || !canSend(r.audience)} onClick={() => onUseDraft(r.audience)}>2 · Load the notice for this reset</Button>
            </div>
          </div>
        );
      })}
      <Dialog open={open} onOpenChange={(o) => { if (!busy) setOpen(o); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset the Seeds PINs from before a time?</DialogTitle>
            <DialogDescription>
              Every stored Seeds PIN last set before the time below is wiped and can't be brought back. A PIN set at or after it is kept. Each member's wipe is
              logged with your name and the reason. Approval choices don't change: until a member sets a new PIN, their sends ask for the Telegram tap, and a
              member with no Telegram can't approve until the new PIN is set. This sends no email.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <label className="block">
              <span className={fieldLabel}>Reset PINs last set before ({PIN_CUTOFF_FORMAT}, UTC)</span>
              <input className={`${inputCls} mt-1 font-mono`} value={cutoff} onChange={(e) => { setCutoff(e.target.value); const next = parseCutoff(e.target.value); if (next) setAsked(next); }} autoComplete="off" />
            </label>
            {!at || future ? null : counted ? (before ? <Note tone="info">{counts.before} {counts.since}</Note> : null) : <Note tone="info">Counting…</Note>}
            <label className="block">
              <span className={fieldLabel}>Reason (kept in the log)</span>
              <input className={`${inputCls} mt-1`} maxLength={PIN_RESET_REASON_MAX} value={reason} onChange={(e) => setReason(e.target.value)} />
            </label>
            <label className="block">
              <span className={fieldLabel}>Type {PIN_RESET_CONFIRM_WORDS} to confirm</span>
              <input className={`${inputCls} mt-1`} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
            </label>
            {pinResetProblemShown(problem, confirm) ? <Note tone="warn">{problem}</Note> : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="button" variant="destructive" size="sm" disabled={busy || Boolean(problem) || !counted} onClick={() => void run()}>{busy ? "Resetting…" : counted ? `Reset ${before} ${before === 1 ? "PIN" : "PINs"}` : "Reset the PINs"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
