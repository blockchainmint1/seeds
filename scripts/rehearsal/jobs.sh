#!/usr/bin/env bash
# Calls every timed job the server schedules, once, on whichever version start-app.sh started.
# On the server these fire every minute, including during the minutes of a deploy when the
# version on main runs on the migrated database. The rehearsal has no chains, wallets or money
# keys, so a job finds nothing to do or cannot reach a chain. What this shows is whether a job's
# own database reads and writes still fit the schema: a missing table, column or function is
# reported by the database with one of the codes looked for below.
#
#   REHEARSAL_DIR=... scripts/rehearsal/jobs.sh
set -uo pipefail
: "${REHEARSAL_DIR:?Set REHEARSAL_DIR to the folder setup.sh made}"
R="$REHEARSAL_DIR"
before=$(wc -l < "$R/app.log")
# Every route under src/routes/api/public/jobs except loans, which the server does not schedule.
for job in deposits send-approvals tsd-routes monero balance-snapshot market-snapshot pulse-withdrawals txc-gifts ai-daily ai-daily-ingest ai-daily-check; do
  code=$(curl -s -o "$R/job-answer.txt" -w '%{http_code}' --max-time 170 -X POST -H "Authorization: Bearer rehearsal-only-job-caller" "http://127.0.0.1:8000/api/public/jobs/$job")
  printf '%-18s %s  %s\n' "$job" "$code" "$(head -c 150 "$R/job-answer.txt" | tr '\n' ' ')"
done
sleep 2
# 42P01 table, 42703 column, 42883 function missing; PGRST202/204/205 the data API's versions of the same.
found=$(tail -n +"$((before + 1))" "$R/app.log" | grep -cE '42P01|42703|42883|PGRST20[245]' || true)
echo "schema errors in the app log during these calls: $found"
[ "$found" = 0 ] || tail -n +"$((before + 1))" "$R/app.log" | grep -E '42P01|42703|42883|PGRST20[245]' | cut -c1-300 | head -20
