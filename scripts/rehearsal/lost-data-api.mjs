// the data API goes away right after the mail service accepted an email. Same tab: receipts.
import { execSync } from "node:child_process";
import { chromium, G, S, sink, db } from "./lib.mjs";
const b = await chromium.launch();
const ctx = await b.newContext({ storageState: `${S}/admin-state.json`, viewport: { width: 1440, height: 1100 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
p.on("dialog", (d) => { console.log("browser prompt:", d.message().replace(/\s+/g, " ").slice(0, 400)); void d.accept(); });
const say = (k, v) => console.log(`${k}: ${String(v).replace(/\s+/g, " ").trim().slice(0, 1200)}`);
const toast = async () => (await p.locator("[data-sonner-toast]").allInnerTexts()).join(" || ");
await sink("/_reset", {});
// Usage: node lost-data-api.mjs <member number> [close-tab]
const who = `member${process.argv[2] ?? "5"}@rehearsal.test`;
await sink("/_plan", { address: who, plan: "accept-then-cut-api" });
// Everyone else in the same send is accepted only after the data API has gone.
for (let n = 1; n <= 6; n++) if (`member${n}@rehearsal.test` !== who) await sink("/_plan", { address: `member${n}@rehearsal.test`, plan: "accept-once-api-is-cut" });
await p.goto(G + "/admin/communication/email", { waitUntil: "networkidle" });
await p.getByRole("button", { name: /Load the notice for this reset/ }).first().click();
const send = p.getByRole("button", { name: /^Send to \d+/ });
await send.waitFor(); await p.waitForTimeout(1500);
say("send button", await send.innerText());
await send.click();
await p.getByRole("button", { name: "Send now" }).click();
const asked = Date.now();
// A data API that refuses is reported in seconds. One that hangs on an open connection is
// reported when the connection gives up, which took about two minutes in one run.
await p.locator("[data-sonner-toast]").first().waitFor({ timeout: 330000 });
await p.waitForTimeout(1500);
say("result with the data API down", `after ${Math.round((Date.now() - asked) / 1000)} s: ${await toast()}`);
say("receipts kept in this tab", await p.evaluate(() => Object.keys(sessionStorage).filter((k) => /email|receipt|accept/i.test(k)).map((k) => `${k} (${sessionStorage.getItem(k).length} chars)`).join(", ") || "(none found)"));
await p.screenshot({ path: `${S}/shots/d1-api-down.png` });
if (process.argv[3] === "close-tab") {
  // Exercise C: the tab is closed here; whatever it kept is gone.
  await b.close();
  execSync("docker start seeds-rest-1"); await new Promise((r) => setTimeout(r, 6000));
  console.log("tab closed, data API back");
  process.exit(0);
}
execSync("docker start seeds-rest-1"); await new Promise((r) => setTimeout(r, 6000));
say("data API", "started again");
const before = await db("email_messages?select=to_email,status,ses_message_id&order=created_at.desc&limit=2");
say("stored before reconciling", JSON.stringify(before.map((l) => `${l.to_email}:${l.status}${l.ses_message_id ? ":ref" : ""}`)));
await p.goto(G + "/admin/communication/email?tab=sent", { waitUntil: "networkidle" });
await p.getByRole("button", { name: "Open" }).first().click();
await p.waitForTimeout(2500);
const rec = p.getByRole("dialog").getByRole("button", { name: /^Record the \d+ as sent$/ });
say("detail", (await p.getByRole("dialog").innerText()).split("What was written")[0]);
say("offer", await rec.first().innerText().catch(() => "(no receipt button)"));
await p.screenshot({ path: `${S}/shots/d2-receipts.png`, fullPage: true });
await rec.first().click();
await p.waitForTimeout(3500);
say("reconcile result", await toast());
const after = await db("email_messages?select=to_email,status,ses_message_id&order=created_at.desc&limit=2");
say("stored after", JSON.stringify(after.map((l) => `${l.to_email}:${l.status}${l.ses_message_id ? ":ref" : ""}`)));
say("mail service accepted", JSON.stringify((await sink("/_state")).accepted.map((a) => `${a.to}=${a.id.slice(0, 8)}`)));
await ctx.storageState({ path: `${S}/admin-state.json` });
await b.close();
