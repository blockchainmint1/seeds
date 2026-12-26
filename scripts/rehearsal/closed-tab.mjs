// the tab that sent the email is gone. The lines are settled from the server log.
import { readFileSync } from "node:fs";
import { chromium, G, S, db } from "./lib.mjs";
const b = await chromium.launch();
const ctx = await b.newContext({ storageState: `${S}/admin-state.json`, viewport: { width: 1440, height: 1100 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
p.on("dialog", (d) => { console.log("browser prompt:", d.message().replace(/\s+/g, " ").slice(0, 400)); void d.accept(); });
const say = (k, v) => console.log(`${k}: ${String(v).replace(/\s+/g, " ").trim().slice(0, 1500)}`);
const toast = async () => (await p.locator("[data-sonner-toast]").allInnerTexts()).join(" || ");
const open = async () => { await p.goto(G + "/admin/communication/email?tab=sent", { waitUntil: "networkidle" }); await p.getByRole("button", { name: "Open" }).first().click(); await p.waitForTimeout(2500); return p.getByRole("dialog").innerText(); };
const text = await open();
say(process.argv[2] === "aged" ? "detail, 16 minutes later" : "detail, straight after", text.slice(0, text.indexOf("What was written")));
if (process.argv[2] === "aged") {
  const log = readFileSync(`${S}/app.log`, "utf8");
  await p.getByText("Find the ones that went out, from the server log").click();
  await p.getByLabel("Server log lines").fill(log);
  await p.waitForTimeout(500);
  const dialog = p.getByRole("dialog");
  say("after pasting the log", (await dialog.innerText()).match(/Find the ones[\s\S]{0,400}/)?.[0] ?? "");
  await dialog.getByRole("button", { name: /^Tick/ }).last().click().catch(async () => say("tick button", "not found"));
  await p.waitForTimeout(400);
  say("ticked", (await dialog.innerText()).match(/\d+ of \d+ ticked/)?.[0]);
  await p.screenshot({ path: `${S}/shots/c1-closed-tab-recovery.png`, fullPage: true });
  await dialog.getByRole("button", { name: /^Record the \d+ ticked as sent$/ }).click();
  await p.waitForTimeout(3500);
  say("result", await toast());
  const after = await db("email_messages?select=to_email,status,note,sent_at,claimed_at&order=created_at.desc&limit=2");
  say("stored after", JSON.stringify(after.map((l) => `${l.to_email}:${l.status}:sent_at=claimed_at ${l.sent_at === l.claimed_at}`)));
}
await b.close();
