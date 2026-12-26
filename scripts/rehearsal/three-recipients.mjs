// the auditor's three-recipient experiment in a signed-in admin browser, on the mail sink.
import { chromium, G, S, sink, db, users } from "./lib.mjs";
const b = await chromium.launch();
const ctx = await b.newContext({ storageState: `${S}/admin-state.json`, viewport: { width: 1440, height: 1100 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
p.on("dialog", (d) => { console.log("browser prompt:", d.message().replace(/\s+/g, " ").slice(0, 400)); void d.accept(); });
const say = (k, v) => console.log(`${k}: ${String(v).replace(/\s+/g, " ").trim().slice(0, 1100)}`);
const toast = async () => (await p.locator("[data-sonner-toast]").allInnerTexts()).join(" || ");
const addr = (n) => `member${n}@rehearsal.test`;
const panelText = async () => { await p.goto(G + "/admin/communication/email", { waitUntil: "networkidle" }); const el = p.locator("div", { has: p.getByText("Seeds PIN reset", { exact: true }) }).last(); await el.waitFor(); return el.innerText(); };
const sendNotice = async (label) => {
  await p.getByRole("button", { name: /Load the notice for this reset/ }).first().click();
  const send = p.getByRole("button", { name: /^Send to \d+/ });
  await send.waitFor(); await p.waitForTimeout(1500);
  say(`${label} send button`, await send.innerText());
  const t0 = Date.now();
  await send.click();
  await p.getByRole("button", { name: "Send now" }).click();
  await p.locator("[data-sonner-toast]").first().waitFor({ timeout: 60000 });
  await p.waitForTimeout(1200);
  say(`${label} result after ${Math.round((Date.now() - t0) / 1000)} s`, await toast());
};
const openNewest = async (n = 0) => {
  await p.goto(G + "/admin/communication/email?tab=sent", { waitUntil: "networkidle" });
  await p.getByRole("button", { name: "Open" }).nth(n).click();
  await p.waitForTimeout(2500);
};

await sink("/_reset", {});
await sink("/_plan", { address: addr(1), plan: "accept-then-wait" });
await sink("/_plan", { address: addr(2), plan: "refuse" });
say("panel before", await panelText());
await sendNotice("first");
await p.screenshot({ path: `${S}/shots/b1-first-result.png` });
await p.goto(G + "/admin/communication/email?tab=sent", { waitUntil: "networkidle" });
say("sent list", await p.locator("table").first().innerText());
await openNewest();
say("detail", await p.locator("main").innerText().then((t) => t.slice(t.indexOf("Sent emails"))));
await p.screenshot({ path: `${S}/shots/b2-detail-unknown.png`, fullPage: true });
say("panel after first", await panelText());

await sink("/_plan", { address: addr(2), plan: "ok" });
await sendNotice("retry");
say("panel after retry", await panelText());

await openNewest(1);
const box = p.getByRole("checkbox").first();
await box.check();
await p.screenshot({ path: `${S}/shots/b3-recovery-ticked.png`, fullPage: true });
await p.getByRole("button", { name: /Record the 1 ticked as sent/ }).click();
await p.waitForTimeout(3000);
say("reconcile result", await toast());
say("panel at the end", await panelText());
await p.screenshot({ path: `${S}/shots/b4-end.png`, fullPage: true });

const state = await sink("/_state");
say("mail service accepted", JSON.stringify(state.accepted.map((a) => a.to)));
say("mail service attempts", JSON.stringify(state.attempts.map((a) => `${a.to}:${a.plan}`)));
const lines = await db("email_messages?select=to_email,status,note,ses_message_id,campaign_id&order=created_at");
say("stored lines", JSON.stringify(lines.map((l) => `${l.to_email}:${l.status}${l.ses_message_id ? ":ref" : ""}`)));
say("member4 emailed", lines.some((l) => l.to_email === addr(4)) || state.attempts.some((a) => a.to === addr(4)));
await ctx.storageState({ path: `${S}/admin-state.json` });
await b.close();
