/**
 * One row per email in Admin → Communication → Email. Presentational only, so it can be rendered
 * in tests with synthetic rows.
 *
 * An email that is being sent now, or was cut off, shows its line reference. That is the same id the
 * server log prints for an email the mail service accepted but Seeds could not record, so an admin
 * can match the two after the page that held the receipts is gone (audit SEEDS-020).
 */
import { MousePointerClick } from "lucide-react";
import { fmtAgo } from "@/lib/format";
import { statusText, when } from "./format";

export type Msg = {
  cutOff?: boolean; unanswered?: boolean; claimedAt?: string | null;
  id: string; toEmail: string; toName: string | null; what: string; subject: string; status: string; note: string | null; at: string; clicks: number; lastClickedAt: string | null;
};

const th = "px-3 py-2 text-left font-normal";
const td = "px-3 py-2";

const statusTone = (m: Msg) => m.status === "sent" ? "text-primary" : m.status === "failed" ? "text-destructive" : m.status === "sending" ? "text-warn" : "text-muted-foreground";

export function MessageTable({ rows, showWhat }: { rows: Msg[]; showWhat: boolean }) {
  return (
    <div className="overflow-x-auto"><table className="w-full whitespace-nowrap text-sm">
      <thead className="label-caps text-muted-foreground"><tr className="border-b border-border">{["To", ...(showWhat ? ["Email"] : []), "Subject", "Status", "When", "Clicks"].map((h) => <th key={h} scope="col" className={th}>{h}</th>)}</tr></thead>
      <tbody>
        {rows.map((m) => (
          <tr key={m.id} className="border-b border-border/50 last:border-0">
            <td className={td}>{m.toEmail}{m.toName ? <span className="ml-2 text-xs text-muted-foreground">{m.toName}</span> : null}</td>
            {showWhat ? <td className={`${td} text-xs`}>{m.what}</td> : null}
            <td className={`${td} max-w-[20rem] truncate`}>{m.subject}</td>
            <td className={`${td} text-xs ${statusTone(m)}`} title={m.note ?? undefined}>
              {statusText(m)}
              {m.status === "sending" ? <span className="block font-mono text-[11px] text-muted-foreground" data-testid="line-reference">Ref {m.id}</span> : null}
            </td>
            <td className={`${td} text-xs text-muted-foreground`}>{when(m.at)}</td>
            <td className={`${td} text-xs`}>{m.clicks ? <span className="inline-flex items-center gap-1"><MousePointerClick className="h-3 w-3" /> {m.clicks}{m.lastClickedAt ? ` · ${fmtAgo(m.lastClickedAt)}` : ""}</span> : "—"}</td>
          </tr>
        ))}
        {!rows.length ? <tr><td colSpan={showWhat ? 6 : 5} className="px-3 py-6 text-muted-foreground">No emails here.</td></tr> : null}
      </tbody>
    </table></div>
  );
}
