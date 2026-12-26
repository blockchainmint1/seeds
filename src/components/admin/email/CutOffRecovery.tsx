/**
 * Emails whose outcome isn't known: cut off while sending, or handed to the mail service with no
 * clear answer. The admin decides, email by email (audit SEEDS-020).
 *
 * Nothing is chosen for them. Each cut-off email is listed with its line reference and when it was
 * picked up, and the two actions apply to the ticked emails only. The action carries each email's
 * id and the pick-up time shown here, so the server changes exactly what was reviewed, or nothing
 * if any of it has changed since. Pasting server log lines ticks the emails those lines name: that
 * is how the ones the mail service accepted are found after the page that held their receipts is
 * closed.
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { INTERRUPTED_AFTER_MINUTES, linesNamedIn, type ReviewedLine } from "@/lib/email-admin";
import { when } from "./format";

export type CutOffRow = { id: string; toEmail: string; toName: string | null; claimedAt: string; /** Why the outcome isn't known, when the sender recorded it. */ note?: string | null; unanswered?: boolean };

export function CutOffRecovery({ rows, busy, onResolve, initialSelected = [] }: {
  rows: CutOffRow[];
  busy: boolean;
  onResolve: (outcome: "record_sent" | "mark_interrupted", lines: ReviewedLine[]) => void;
  /** For tests and stories. In the app nothing starts ticked. */
  initialSelected?: string[];
}) {
  const [picked, setPicked] = useState<Set<string>>(() => new Set(initialSelected));
  const [pasted, setPasted] = useState("");
  const [matched, setMatched] = useState<number | null>(null);
  // Only emails still in the list can be acted on, whatever was ticked before the list refreshed.
  const chosen = rows.filter((r) => picked.has(r.id));
  const lines = chosen.map((r) => ({ id: r.id, claimedAt: r.claimedAt }));
  const toggle = (id: string) => setPicked((old) => { const next = new Set(old); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const selectNamed = () => {
    const named = linesNamedIn(pasted, rows.map((r) => r.id));
    setPicked(new Set(named));
    setMatched(named.length);
  };
  const n = chosen.length;
  return (
    <div className="space-y-3" data-testid="cut-off-recovery">
      <p>Seeds doesn't know whether {rows.length === 1 ? "this email" : `these ${rows.length} emails`} went out. Either the mail service gave no clear answer, or sending was cut off more than {INTERRUPTED_AFTER_MINUTES} minutes ago. Until you decide, {rows.length === 1 ? "this person is" : "these people are"} in no new email. Check with the mail service, tick the ones you have an answer for, then choose.</p>
      <div className="overflow-x-auto"><table className="w-full whitespace-nowrap text-sm">
        <thead className="label-caps text-muted-foreground"><tr className="border-b border-border">{["", "To", "What happened", "Line reference", "Picked up"].map((h) => <th key={h} scope="col" className="px-2 py-1 text-left font-normal">{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-border/50 last:border-0">
              <td className="px-2 py-1"><input type="checkbox" aria-label={`Choose the email to ${r.toEmail}`} checked={picked.has(r.id)} disabled={busy} onChange={() => toggle(r.id)} /></td>
              <td className="px-2 py-1">{r.toEmail}{r.toName ? <span className="ml-2 text-xs text-muted-foreground">{r.toName}</span> : null}</td>
              <td className="max-w-[16rem] whitespace-normal px-2 py-1 text-xs" data-testid="cut-off-reason">{r.unanswered && r.note ? r.note : "Cut off while sending."}</td>
              <td className="px-2 py-1 font-mono text-xs" data-testid="cut-off-reference">{r.id}</td>
              <td className="px-2 py-1 text-xs text-muted-foreground">{when(r.claimedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <button type="button" className="underline underline-offset-2" disabled={busy} onClick={() => { setPicked(new Set(rows.map((r) => r.id))); setMatched(null); }}>Tick all</button>
        <button type="button" className="underline underline-offset-2" disabled={busy} onClick={() => { setPicked(new Set()); setMatched(null); }}>Untick all</button>
        <span className="text-muted-foreground">{n} of {rows.length} ticked</span>
      </div>
      <details className="rounded-sm border border-border px-3 py-2">
        <summary className="cursor-pointer text-sm font-medium">Find the ones that went out, from the server log</summary>
        <div className="mt-2 space-y-2">
          <p className="text-xs text-muted-foreground">When the mail service accepts an email and Seeds can't record it, the server log has a line "ACCEPTED BY THE MAIL SERVICE BUT NOT RECORDED" with that email's line reference. Paste those log lines here. Only line references are read; nothing pasted is saved.</p>
          <textarea className="h-24 w-full rounded-sm border border-border bg-background p-2 font-mono text-xs" aria-label="Server log lines" value={pasted} disabled={busy} onChange={(e) => { setPasted(e.target.value); setMatched(null); }} />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="outline" disabled={busy || !pasted.trim()} onClick={selectNamed}>Tick the emails these lines name</Button>
            {matched !== null ? <span className="text-xs" role="status">{matched} of the {rows.length} cut-off emails are named there, and are now the only ones ticked.</span> : null}
          </div>
        </div>
      </details>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" disabled={busy || !n} onClick={() => onResolve("record_sent", lines)}>{`Record the ${n} ticked as sent`}</Button>
        <Button type="button" size="sm" variant="outline" disabled={busy || !n} onClick={() => onResolve("mark_interrupted", lines)}>{`Mark the ${n} ticked as not sent`}</Button>
      </div>
      <p className="text-xs text-muted-foreground">Record as sent only when you know it went out; that person is then in no new email. Mark as not sent when you know it didn't, or accept the risk: they can then go in a new email, and anyone whose email did go out would get a second copy. Only the ticked emails change, and only if they are still as shown here.</p>
    </div>
  );
}
