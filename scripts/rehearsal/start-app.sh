#!/usr/bin/env bash
# Builds one checkout with the steps of the server's image recipe (toolkit web/Dockerfile: a
# production build for a Node server, then its two fix-up scripts) and runs it against the
# rehearsal stack, with a mail sink in place of Amazon SES. Stops a build started earlier.
#
#   REHEARSAL_DIR=... scripts/rehearsal/start-app.sh <checkout>
set -euo pipefail
: "${REHEARSAL_DIR:?Set REHEARSAL_DIR to the folder setup.sh made}"
R="$REHEARSAL_DIR"; SRC="$(cd "$1" && pwd)"; HERE="$(cd "$(dirname "$0")" && pwd)"
set -a; . "$R/selfhost/apps/seeds/.env"; set +a
started() { [ -f "$R/$1.pid" ] && kill -0 "$(cat "$R/$1.pid")" 2>/dev/null; }
stop() { if started "$1"; then kill "$(cat "$R/$1.pid")" 2>/dev/null || true; fi; rm -f "$R/$1.pid"; }
python3 - "$R" <<'PY'
import re, sys
r = sys.argv[1]
recipe = open(r + "/selfhost/web/Dockerfile").read()
for name in ("FILL_MISSING", "TRUST_PROXY"):
    open(f"{r}/{name.lower()}.mjs", "w").write(re.search(rf"<<'{name}'\n(.*?)\n{name}\n", recipe, re.S).group(1) + "\n")
PY
cd "$SRC"
[ -d node_modules ] || bun install --frozen-lockfile
VITE_SUPABASE_URL=http://127.0.0.1:8000 VITE_SUPABASE_PUBLISHABLE_KEY=$ANON_KEY VITE_SUPABASE_PROJECT_ID=seeds SUPABASE_URL=http://127.0.0.1:8000 SUPABASE_PUBLISHABLE_KEY=$ANON_KEY \
  NITRO_PRESET=node-server bunx vite build > "$R/build.log" 2>&1 || { tail -20 "$R/build.log"; exit 1; }
bun "$R/fill_missing.mjs" > /dev/null
bun "$R/trust_proxy.mjs"
stop app
started gateway || { (cd "$HERE" && exec nohup bun gateway.ts > "$R/gateway.log" 2>&1) & echo $! > "$R/gateway.pid"; }
started sink || { (cd "$HERE" && exec nohup bun sink.ts > "$R/sink.log" 2>&1) & echo $! > "$R/sink.pid"; }
sleep 1
# The settings below exist only here. The mail keys are not real: preload.mjs sends mail to the sink.
(
  export NODE_ENV=production PORT=3000 HOST=127.0.0.1 SUPABASE_URL=http://127.0.0.1:8000 SUPABASE_PUBLISHABLE_KEY=$ANON_KEY SUPABASE_SERVICE_ROLE_KEY=$SERVICE_ROLE_KEY
  export LOVABLE_CRON_SECRET=rehearsal-only-job-caller EMAIL_LINK_SECRET=rehearsal-only-link-secret-0000000000000000 AWS_SES_ACCESS_KEY_ID=rehearsal-only-not-a-key-id AWS_SES_SECRET_ACCESS_KEY=rehearsal-only-not-a-real-key AWS_SES_REGION=us-east-1
  unset HTTPS_PROXY https_proxy HTTP_PROXY http_proxy
  exec nohup node --import "$HERE/preload.mjs" .output/server/index.mjs > "$R/app.log" 2>&1
) &
echo $! > "$R/app.pid"
sleep 5
curl -s -o /dev/null -w "app answers: %{http_code} at http://127.0.0.1:8000/\n" http://127.0.0.1:8000/
