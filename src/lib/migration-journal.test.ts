import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";

// The server's migration runner applies drizzle/migrations in journal order and stops the deploy
// when the journal names a file that is not there. A file the journal does not name is never
// applied at all. Both mistakes are silent in every other test, so they are checked here.
describe("the migration journal and the migration files agree", () => {
  const dir = "drizzle/migrations";
  const entries = JSON.parse(readFileSync(`${dir}/meta/_journal.json`, "utf8")).entries as { idx: number; tag: string }[];
  const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).map((f) => f.slice(0, -4)).sort();

  test("every journal entry has its file and every file has its entry", () => {
    const tags = entries.map((e) => e.tag);
    expect(tags.filter((t) => !files.includes(t))).toEqual([]);
    expect(files.filter((f) => !tags.includes(f))).toEqual([]);
    expect(new Set(tags).size).toBe(tags.length);
  });

  test("entries are in the order the runner applies them, and each number matches its file name", () => {
    for (let i = 1; i < entries.length; i++) expect(entries[i]!.idx).toBeGreaterThan(entries[i - 1]!.idx);
    expect(entries.filter((e) => Number(e.tag.slice(0, 4)) !== e.idx).map((e) => e.tag)).toEqual([]);
  });

  test("no migration needs to run outside a transaction: the runner wraps each file in one", () => {
    const outside = /\b(CREATE|DROP|REINDEX)\s+(UNIQUE\s+)?INDEX\s+CONCURRENTLY\b|^\s*VACUUM\b|\bALTER\s+SYSTEM\b|^\s*(BEGIN|COMMIT|ROLLBACK)\s*;/im;
    const strip = (sql: string) => sql.replace(/--.*$/gm, "");
    expect(files.filter((f) => Number(f.slice(0, 4)) >= 284 && outside.test(strip(readFileSync(`${dir}/${f}.sql`, "utf8"))))).toEqual([]);
  });
});
