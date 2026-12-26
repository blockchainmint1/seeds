# Deploy rehearsal on a throwaway copy of the server stack

Seeds has no staging server. This folder stands up the next best thing on any machine that can
run containers: the server's own toolkit (github.com/blockchainmint1/selfhost), the same database,
sign-in and data API images, and its migration runner, with made-up accounts and a mail sink in
place of Amazon SES. Nothing in it touches the real server, real members or real mail.

It answers three questions before a release:

1. Do the release's migrations apply, in order, through the server's runner, on the schema `main` has?
2. Does the release work in a signed-in browser on that stack, including the cases that are hard
   to produce by hand (the mail service answers late, the data API goes away, the tab is closed)?
3. Does the version on `main` keep working on the migrated database? It runs there for the minutes
   a deploy spends building, and it is the fallback if the release has to be taken back.

What it cannot answer: anything that depends on real member data, real chains, the real mail
account or the server's own settings. Those need the rehearsal on the server (see
`docs/release/launch-runbook.md`).

## Run it

All of it, from an empty folder, in about 20 minutes:

```bash
REHEARSAL_DIR=/tmp/seeds-rehearsal scripts/rehearsal/run-all.sh <toolkit checkout> <checkout of main> <checkout of the release>
```

The output is kept in `$REHEARSAL_DIR/report.txt`. Or step by step:

```bash
export REHEARSAL_DIR=/tmp/seeds-rehearsal
scripts/rehearsal/setup.sh <toolkit checkout> <checkout of main> <checkout of the release>
scripts/rehearsal/start-app.sh <checkout of the release>
cd scripts/rehearsal
node enroll.mjs                       # the made-up admin turns on two-factor through the page
```

`setup.sh` prints the migration rehearsal: every migration on `main`, a dump, the release's
migrations, a second run that must apply nothing, and the read-only check
(`scripts/verify-launch-migrations.sql`), where every row must be `t`.

The exercises, in the order they were run for the launch release:

| Step | Command | What must happen |
|---|---|---|
| PINs from before and after the move | `./seed.sh pins` | 3 from before the move, 1 set since |
| Team PIN reset with a cut-off | `node pin-reset.mjs go` | bad, future and too-early times are refused with a reason; 3 PINs reset; the PIN set since is kept |
| Three recipients: one late answer, one refusal | `node three-recipients.mjs` | first send: 1 sent, 1 failed, 1 outcome not known, and sending stops; next send offers 1; at the end 3 acceptances, 3 sent, nobody left |
| Data API lost after acceptance, same tab | `./seed.sh reset 5 6` then `node lost-data-api.mjs 5` | 2 accepted but not recorded; recorded from the receipts the tab kept |
| The same, and the tab is closed | `./seed.sh reset 1 2`, `node lost-data-api.mjs 1 close-tab`, `node closed-tab.mjs`, `./seed.sh age-claims`, `node closed-tab.mjs aged` | nothing offered for 15 minutes; then both settled from the server log |
| An open page follows a switch | `node open-page-switch.mjs` | the member's page learns the change within about 60 seconds with no reload, and at once on coming back to the tab |
| What the member sees on that open page | `node open-page-recovery.mjs` | the notice on the BTC / TSD page changes in both directions with no reload, a failed refresh leaves the page as it was and the next one catches up, and typed input is kept |
| Every timed job, on the release | `./jobs.sh` | no schema error in the app log |
| The version on main, on the migrated database | `./seed.sh subscribers`, `./start-app.sh <checkout of main>`, `node old-version.mjs` | the old version sends an email, shows its sent list and saves a PIN |
| Every timed job, on the version on main | `./jobs.sh` | no schema error in the app log |

`./teardown.sh` stops everything and removes the containers.

## The pieces

- `gateway.ts` stands in for the server's proxy: one address for the app and the backend paths.
- `sink.ts` stands in for the mail service. It answers the request the app sends to Amazon SES
  and can be told, per address, to accept, refuse, accept and answer late, never answer, answer
  with something unreadable, or accept and take the data API away.
- `preload.mjs` is loaded before the app in the rehearsal only and sends its mail requests to the
  sink. The app's code is unchanged.
- `seed.sh` moves the clock or the accounts for one exercise. It writes only to the rehearsal database.
