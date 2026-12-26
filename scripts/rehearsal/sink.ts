// A stand-in for the mail service. It accepts the same request the app sends to Amazon SES v2
// and answers the way it is told to for each address. Nothing leaves this machine.
type Plan = "accept-then-cut-api" | "accept-once-api-is-cut" | "ok" | "refuse" | "accept-then-wait" | "wait" | "garbage" | "error-503";
const plans = new Map<string, Plan>();
const accepted: { to: string; subject: string; id: string; at: string }[] = [];
const attempts: { to: string; plan: Plan; at: string }[] = [];
let n = 0;
let apiCut = false;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
Bun.serve({
  hostname: "127.0.0.1", port: 8025, idleTimeout: 60,
  async fetch(req) {
    const u = new URL(req.url);
    if (u.pathname === "/_plan") { const b = await req.json(); plans.set(b.address, b.plan); return Response.json({ ok: true }); }
    if (u.pathname === "/_reset") { plans.clear(); accepted.length = 0; attempts.length = 0; apiCut = false; return Response.json({ ok: true }); }
    if (u.pathname === "/_state") return Response.json({ accepted, attempts, plans: [...plans] });
    if (req.method === "POST" && u.pathname === "/v2/email/outbound-emails") {
      const b = await req.json();
      const to: string = b?.Destination?.ToAddresses?.[0] ?? "";
      const plan = plans.get(to) ?? "ok";
      attempts.push({ to, plan, at: new Date().toISOString() });
      const accept = () => { const id = `sink-${++n}-${Date.now()}`; accepted.push({ to, subject: b?.Content?.Simple?.Subject?.Data ?? "", id, at: new Date().toISOString() }); return id; };
      if (plan === "refuse") return Response.json({ message: "Email address is not verified." }, { status: 400 });
      if (plan === "error-503") return new Response("Service Unavailable", { status: 503 });
      if (plan === "wait") { await sleep(12_000); return Response.json({ MessageId: "never-accepted" }); }
      if (plan === "accept-then-wait") { const id = accept(); await sleep(12_000); return Response.json({ MessageId: id }); }
      // Accepted, and at that moment the app's data API goes away, so the app cannot store the answer.
      if (plan === "accept-then-cut-api") { const id = accept(); Bun.spawnSync(["docker", "kill", "seeds-rest-1"]); apiCut = true; return Response.json({ MessageId: id }); }
      // Answers only once the data API is gone, so that this email's result cannot be stored either
      // (without this, whether it is stored depends on which answer happens to arrive first).
      if (plan === "accept-once-api-is-cut") { for (let i = 0; i < 160 && !apiCut; i++) await sleep(50); return Response.json({ MessageId: accept() }); }
      if (plan === "garbage") { accept(); return new Response("<html>not json", { status: 200 }); }
      return Response.json({ MessageId: accept() });
    }
    if (u.pathname === "/v2/email/account") return Response.json({ ProductionAccessEnabled: false, SendQuota: { Max24HourSend: 200, MaxSendRate: 1, SentLast24Hours: 0 } });
    return Response.json({ message: "not handled by the sink: " + u.pathname }, { status: 404 });
  },
});
console.log("mail sink on 127.0.0.1:8025");
