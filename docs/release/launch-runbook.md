# Launch release: how it goes live

Seeds has no staging server. This is the plan for putting the launch branch on the live server
without one. It was written with the session that runs the server (the selfhost toolkit,
github.com/blockchainmint1/selfhost). That session owns every command run on the server; the
commands below are the ones it described and the ones rehearsed in `scripts/rehearsal`. The owner
runs them. A release decision remains with the owner.

## How a deploy works

- The server deploys from `main`. Nothing deploys by itself: no timer, webhook or restart pulls
  code. A new version starts only when someone runs the deploy.
- One line, in this order: database backup, `git pull`, migrations, build and swap the web
  container, status. The steps are chained, so a failed migration stops the line before the new
  version is built.
- Migrations are applied by `bin/migrate`: each file once, in journal order, one transaction per
  file, as the role `postgres`. What has been applied is recorded by file name in
  `supabase_migrations.schema_migrations`. The data API's schema cache is reloaded at the end.
- While the new image builds (2 to 4 minutes), the version on `main` keeps serving and its timed
  jobs keep running, on the already migrated database. A release's migrations must therefore be
  safe for the version before it.
- Merging to `main` does not deploy. It does mean the next deploy, by anyone, for any reason,
  ships this release. So the merge waits until the steps under "Before the day" are done.

## What changes for members the moment this version starts

- **Money paths: nothing.** Every path starts as production ran it on Dec 25: 4 open, 13 early
  access only, 4 off. Lending stays closed. The BTC / TSD book and the P2P USDC payout start off.
  A path changes only when the owner changes its switch in Admin, Trading, Paths.
- **Dollar limits on swaps and withdrawals are gone.** Owner decision 1 below.
- **Terms section 2.4** has a new title and date. Owner decision 2 below.
- Smaller things: the feedback button moved and both floating buttons can be closed, the
  withdrawal form shows the approval, beta wording is gone, and email templates were corrected.
- **PINs: nothing.** The PIN reset and its notice are separate actions an admin takes later.

## Before the day

1. Owner decisions, each a yes or a change request:
   1. Removing the swap and withdrawal dollar limits at this deploy.
   2. The Terms section 2.4 title and date.
   3. The "much faster" line in the PIN email. Nobody has measured it.
2. Settings on the server, answered yes or no without showing a value: is `EMAIL_LINK_SECRET` set
   for Seeds, and is the Amazon SES account in production mode. This release reads no new setting.
3. Rehearsal on the server with real data, run by the server session: a fresh backup restored into
   a throwaway database container with no app, no mail and no jobs; `bin/migrate` with a checkout
   of the release; `scripts/verify-launch-migrations.sql`; then the container is removed. Every
   check row must say `t`. This is the one step that proves the migrations apply to the real
   database. The rehearsal in `scripts/rehearsal` proves it only for the schema `main` describes.
4. The independent auditor has reviewed the final commit.
5. Merge to `main`.

## The deploy

Pick a quiet hour, away from 03:15 UTC when the nightly backup runs. Each step is run by the
owner; stop at the first thing that is not as written. Have the commands for steps 3 and 4 ready
before starting step 2: between the migration and the new version, the old version and its
timed jobs (they fire every minute) run on the new database. That was rehearsed, and it should
still be minutes, not longer.

1. Write down what is running now. This is the commit to go back to. Stay in the same terminal
   for the next step, which uses it:

   ```bash
   BEFORE=$(git -C ~/src/seeds rev-parse HEAD); echo "running now: $BEFORE"
   ```

2. Backup, pull and migrate, then stop:

   ```bash
   cd ~/selfhost && bin/backup seeds && cd ~/src/seeds && git pull && git log --oneline "$BEFORE"..HEAD && cd ~/selfhost && bin/migrate seeds ~/src/seeds
   ```

   The pull takes whatever is on `main` at that moment, and other work is pushed to `main` too.
   The `git log` line lists what arrived: it must be the launch release and nothing unexpected.
   Then expect ten lines `applying 0284_…` to `applying 0293_…` and `done: 10 applied`. If a
   migration fails, nothing from that file is kept, the line stops, and the old version keeps
   running. Do not start the new version; send the error to the developer.

3. The read-only check, before the new version starts:

   ```bash
   docker exec -i seeds-db-1 psql -U supabase_admin -d postgres -At -F ' | ' < ~/src/seeds/scripts/verify-launch-migrations.sql | awk -F ' [|] ' '$2 != "t" { print; bad++ } END { print NR " checks, " bad + 0 " not ok" }'
   ```

   Expect exactly `49 checks, 0 not ok`. Anything else is a stop, including a smaller number of
   checks, which means the check itself failed part-way. Do not start the new version, and send
   the output to the developer.

4. Start the new version, then look at the timed jobs:

   ```bash
   cd ~/selfhost && bin/up seeds && sleep 30 && bin/status
   ```

   ```bash
   tail -20 ~/selfhost/apps/seeds/jobs.log
   ```

   The site answers 502 for a few seconds while the container is swapped. `bin/status` only says
   the site answers; the job log must show 200 for the entries after the restart.

5. Look, signed in as an admin:
   - Admin, Trading, Paths: the "Server check" line shows a time from the last minute, and the
     counts read 4 open, 13 early access, 4 off.
   - Admin, Communication, Email: the page loads, and the Seeds PIN reset panel shows how many
     PINs are from before the move and how many were set since. Do not press anything there yet.
   - "Send me a test" on the email form arrives in the admin's inbox.
   - A member page loads, and a sign-in works.

## If it has to be taken back

The fallback is the previous version on the migrated database. No data is restored.

```bash
cd ~/src/seeds && git checkout <the commit written down in step 1> && cd ~/selfhost && bin/up seeds
```

This was rehearsed: the version on `main`, running on a database with all ten migrations, sent an
email, showed its sent list and saved a PIN. Restoring the backup is a last resort. It loses
every trade, deposit and sign-up made after the backup, and it has never been used on the live
database as a rollback. Do not restore without the developer and the server session agreeing.

After a rollback, `~/src/seeds` is not on `main`, and a `git pull` there fails instead of
deploying something by accident. The way back, before the next deploy:

```bash
cd ~/src/seeds && git checkout main && git pull
```

Rolling the code back does not undo the migrations. The next deploy's `bin/migrate` sees the ten
as already applied and applies nothing.

## After it is live, each one a separate decision

1. **PIN reset.** In Admin, Communication, Email: "Reset the PINs from before a time". The time
   is filled in as the server move, 2026-12-25 19:10 UTC. The panel says how many PINs are from
   before it and how many were set since; take both numbers from the panel on the day (the
   owner counted 24 from before the move on Dec 26). Only the first group is reset. Then tell the server session, which removes its temporary fast-reset rule.
2. **PIN notice.** "Load the notice for this reset", preview, send. It reaches only the members
   that reset wiped. If the result says an outcome is not known, open the email under Sent emails
   and settle those lines there before sending anything else.
3. **Paths.** One at a time, in early access first, with a funded test and notes on the Paths
   page. The two new trading paths need two accounts each.
4. **Deposit alerts.** A real deposit to a test account, and the alert arrives.

## What was rehearsed, and what was not

Rehearsed on a throwaway copy of the server stack (`scripts/rehearsal`): the same database image
(PostgreSQL 17.6), sign-in service and data API versions, the server's migration runner, the
server recipe's build steps, made-up accounts, a mail sink.

- The ten migrations through the runner on `main`'s full schema; a second run applies nothing;
  the check file passes.
- In a signed-in admin browser: the PIN reset with a cut-off; a send where one answer is late and
  one is a refusal; the data API lost right after acceptance, settled from the same tab and after
  the tab was closed; a member's open page following a switch change.
- The version on `main` running on the migrated database.

Not rehearsed, because it needs the real thing: the migrations on the real database (step 3 of
"Before the day"), the real mail account, deposit alerts, any funded trade, and the two new
trading paths with two accounts.
