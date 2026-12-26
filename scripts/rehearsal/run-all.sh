#!/usr/bin/env bash
# The whole rehearsal in one go, from an empty folder: the stack, the migration rehearsal, the
# release in a signed-in browser, then the version on main on the migrated database.
# Everything printed is also kept in $REHEARSAL_DIR/report.txt. About 20 minutes.
#
#   REHEARSAL_DIR=/an/empty/folder scripts/rehearsal/run-all.sh <toolkit checkout> <checkout of main> <checkout of the release>
set -euo pipefail
: "${REHEARSAL_DIR:?Set REHEARSAL_DIR to an empty folder for the rehearsal}"
[ $# -eq 3 ] || { echo "usage: REHEARSAL_DIR=... $0 <toolkit checkout> <checkout of main> <checkout of the release>" >&2; exit 1; }
HERE="$(cd "$(dirname "$0")" && pwd)"; MAIN="$(cd "$2" && pwd)"; RELEASE="$(cd "$3" && pwd)"
mkdir -p "$REHEARSAL_DIR"
exec > >(tee "$REHEARSAL_DIR/report.txt") 2>&1
step() { echo; echo "######## $*"; }
cd "$HERE"

step "release $(git -C "$RELEASE" rev-parse HEAD 2>/dev/null || echo "(not a git checkout)") on main $(git -C "$MAIN" rev-parse HEAD 2>/dev/null || echo "(not a git checkout)")"
./setup.sh "$1" "$MAIN" "$RELEASE"

step "the release, built with the server recipe's steps"
./start-app.sh "$RELEASE"
node enroll.mjs | tail -1 | cut -c1-160

step "PIN reset with a cut-off"
./seed.sh pins
node pin-reset.mjs go

step "three recipients: one late answer, one refusal"
node three-recipients.mjs

step "data API lost right after acceptance, same tab"
./seed.sh reset 5 6
node lost-data-api.mjs 5

step "data API lost right after acceptance, tab closed"
./seed.sh reset 1 2
node lost-data-api.mjs 1 close-tab
sleep 8
node closed-tab.mjs
./seed.sh age-claims
node closed-tab.mjs aged

step "an open page is told about a switch"
node open-page-switch.mjs

step "what the member sees on that open page"
node open-page-recovery.mjs

step "the release: every timed job, once"
./jobs.sh

step "the version on main, on the migrated database"
./seed.sh subscribers
./start-app.sh "$MAIN"
node old-version.mjs

step "the version on main, on the migrated database: every timed job, once"
./jobs.sh

step "the read-only check once more, after everything above"
docker exec -i seeds-db-1 psql -U supabase_admin -d postgres -At -F ' | ' < "$RELEASE/scripts/verify-launch-migrations.sql" | awk -F ' [|] ' '$2 != "t" { print; bad++ } END { print NR " checks, " bad + 0 " not ok" }'
echo
echo "finished. Screenshots are in $REHEARSAL_DIR/shots. Stop everything with scripts/rehearsal/teardown.sh"
