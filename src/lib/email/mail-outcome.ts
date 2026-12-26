/**
 * What is known after handing one email to the mail service (audit SEEDS-020, round 7).
 *
 * There are three answers, not two. "refused": the mail service said no, or the request never left
 * this server, so the email did not go out. "unknown": the request may have reached the mail
 * service and no clear answer came back (a timeout, a dropped connection, a server error, an
 * answer that can't be read). An unknown outcome is never stored as a failure: a failure makes the
 * person eligible for a new email, and they may already have this one.
 */
export type MailOutcome = "refused" | "unknown";
export type MailProblem = "not_configured" | "refused" | "timeout" | "connection" | "server_error" | "unreadable";

export class MailError extends Error {
  readonly outcome: MailOutcome;
  readonly problem: MailProblem;
  constructor(problem: MailProblem, message: string) {
    super(message);
    this.name = "MailError";
    this.problem = problem;
    this.outcome = problem === "refused" || problem === "not_configured" ? "refused" : "unknown";
  }
}

/** Anything that isn't a known refusal is unknown: an unexpected error is not proof that nothing was sent. */
export function mailOutcome(error: unknown): { outcome: MailOutcome; problem: MailProblem } {
  return error instanceof MailError ? { outcome: error.outcome, problem: error.problem } : { outcome: "unknown", problem: "connection" };
}

/** How an HTTP status from the mail service is read. Only a 4xx is a refusal. */
export function statusProblem(status: number): MailProblem | null {
  if (status >= 200 && status < 300) return null;
  return status >= 400 && status < 500 ? "refused" : "server_error";
}

export const REFUSED_NOTE = "The mail service refused it.";
/** Kept on a line whose outcome isn't known, so the archive says what happened. */
export const UNKNOWN_NOTES: Record<Exclude<MailProblem, "refused" | "not_configured">, string> = {
  timeout: "The mail service didn't answer in time. It may have gone out.",
  connection: "The connection to the mail service failed part-way. It may have gone out.",
  server_error: "The mail service answered with an error of its own. It may have gone out.",
  unreadable: "The mail service's answer couldn't be read. It may have gone out.",
};
export function unknownNote(problem: MailProblem): string {
  return problem in UNKNOWN_NOTES ? UNKNOWN_NOTES[problem as keyof typeof UNKNOWN_NOTES] : UNKNOWN_NOTES.connection;
}
