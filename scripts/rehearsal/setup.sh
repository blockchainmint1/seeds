#!/usr/bin/env bash
# Builds a throwaway copy of the server stack on this machine and rehearses the migration step of
# a deploy on it: the server's own toolkit, database image and migration runner, made-up accounts,
# no member data, nothing reachable from outside.
#
#   REHEARSAL_DIR=/an/empty/folder scripts/rehearsal/setup.sh <toolkit checkout> <checkout of main> <checkout of the release>
#
# The toolkit is github.com/blockchainmint1/selfhost. Needs docker with compose, bun, node and curl.
set -euo pipefail
: "${REHEARSAL_DIR:?Set REHEARSAL_DIR to an empty folder for the rehearsal}"
[ $# -eq 3 ] || { echo "usage: REHEARSAL_DIR=... $0 <toolkit checkout> <checkout of main> <checkout of the release>" >&2; exit 1; }
R="$REHEARSAL_DIR"; TOOLKIT="$(cd "$1" && pwd)"; MAIN="$(cd "$2" && pwd)"; RELEASE="$(cd "$3" && pwd)"
HERE="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$R/shots"
started() { [ -f "$R/$1.pid" ] && kill -0 "$(cat "$R/$1.pid")" 2>/dev/null; }
stop() { if started "$1"; then kill "$(cat "$R/$1.pid")" 2>/dev/null || true; fi; rm -f "$R/$1.pid"; }
[ -e "$R/selfhost" ] && { echo "$R/selfhost already exists: use a new folder, or run teardown.sh first" >&2; exit 1; }
cp -r "$TOOLKIT" "$R/selfhost"
cd "$R/selfhost"
bin/new-app seeds seeds.localhost --storage >/dev/null
docker network inspect edge >/dev/null 2>&1 || docker network create edge >/dev/null
dc() { ( source "$R/selfhost/bin/_lib.sh"; dc seeds "$@" ); }
echo "== starting the database, sign-in, data API and file storage containers"
dc up -d --wait db auth rest storage 2>&1 | tail -1
sleep 10 # file storage creates its own tables on first start; main's migrations need them

echo "== 1. the schema the server has today: every migration on main, applied by the server's runner"
bin/migrate seeds "$MAIN" | tail -1
echo "== 2. the backup a deploy takes first"
docker exec seeds-db-1 pg_dump -U supabase_admin -d postgres -Fc > "$R/before-release.dump"
echo "   $(du -h "$R/before-release.dump" | cut -f1) in $R/before-release.dump"
echo "== 3. the release's migrations, applied by the server's runner"
bin/migrate seeds "$RELEASE" | grep -E "^(applying|done|error)"
echo "== 4. the runner again: nothing may be applied twice"
bin/migrate seeds "$RELEASE" | tail -1
echo "== 5. the read-only check from the release (every row must be t)"
docker exec -i seeds-db-1 psql -U supabase_admin -d postgres -At -F ' | ' < "$RELEASE/scripts/verify-launch-migrations.sql" > "$R/verify.txt"
awk -F ' \\| ' '{ n[$2]++ } $2 != "t" { print "   NOT OK: " $0 } END { for (k in n) print "   ok = " k ": " n[k] " rows" }' "$R/verify.txt"

echo "== made-up accounts, through the real sign-in service"
set -a; . "$R/selfhost/apps/seeds/.env"; set +a
started gateway || { (cd "$HERE" && exec nohup bun gateway.ts > "$R/gateway.log" 2>&1) & echo $! > "$R/gateway.pid"; }
sleep 3
: > "$R/users.txt"
for u in admin member1 member2 member3 member4 member5 member6; do
  id=$(curl -s -X POST "http://127.0.0.1:8000/auth/v1/admin/users" -H "apikey: $SERVICE_ROLE_KEY" -H "Authorization: Bearer $SERVICE_ROLE_KEY" -H "content-type: application/json" \
    -d "{\"email\":\"$u@rehearsal.test\",\"password\":\"Rehearsal-pass-1\",\"email_confirm\":true}" | python3 -c "import sys,json; print(json.load(sys.stdin)['id'])")
  echo "$u $id" >> "$R/users.txt"
done
admin=$(grep '^admin ' "$R/users.txt" | cut -d' ' -f2)
docker exec -i seeds-db-1 psql -U supabase_admin -d postgres -q -c "insert into public.user_roles(user_id, role) values ('$admin','admin')"
echo "   $(wc -l < "$R/users.txt") accounts; the first is an admin"
echo "next: scripts/rehearsal/start-app.sh <checkout to run>   then   node scripts/rehearsal/enroll.mjs"
