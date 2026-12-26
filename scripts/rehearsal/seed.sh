#!/usr/bin/env bash
# Puts the made-up accounts into the state one exercise needs. Rehearsal database only.
#
#   REHEARSAL_DIR=... scripts/rehearsal/seed.sh <pins | reset 5 6 | age-claims | subscribers | switch p2p_btc testers>
set -euo pipefail
: "${REHEARSAL_DIR:?Set REHEARSAL_DIR to the folder setup.sh made}"
R="$REHEARSAL_DIR"
id() { grep "^$1 " "$R/users.txt" | cut -d' ' -f2; }
sql() { docker exec -i seeds-db-1 psql -U supabase_admin -d postgres -At -v ON_ERROR_STOP=1 "$@"; }
pin() { sql -q -c "select public.set_approval_pin('$(id "member$1")', 0, repeat('a$1',32), repeat('b$1',32), 'pbkdf2-sha256-hmac-v1')" > /dev/null; }
MOVE="2026-12-25 19:10+00"
case "${1:-}" in
  pins) # members 1 to 3 have a PIN from before the server move, member 4 set one after it
    for n in 1 2 3 4; do pin "$n"; done
    sql -q -c "update public.approval_pins set changed_at = '2026-12-20 10:00+00' where user_id in ('$(id member1)','$(id member2)','$(id member3)')"
    sql -c "select count(*) filter (where changed_at < '$MOVE') || ' from before the move, ' || count(*) filter (where changed_at >= '$MOVE') || ' set since' from public.approval_pins" ;;
  reset) # a further team reset for the named members, through the database function itself
    shift; for n in "$@"; do pin "$n"; sql -q -c "update public.approval_pins set changed_at = '2026-12-21 10:00+00' where user_id = '$(id "member$n")'"; done
    sql -c "select 'reset batch ' || left(public.team_reset_approval_pins('$(id admin)', 'Rehearsal: a further reset for an exercise', '$MOVE')::text, 8)" ;;
  age-claims) # sixteen minutes pass for every email still being sent
    sql -c "update public.email_messages set claimed_at = claimed_at - interval '16 minutes' where status = 'sending'" ;;
  subscribers)
    sql -c "insert into public.email_subscribers(email, name, source) values ('reader1@rehearsal.test','Reader One','admin'),('reader2@rehearsal.test','Reader Two','admin'),('reader3@rehearsal.test','Reader Three','admin')" ;;
  switch)
    sql -c "select 'saved: ' || (public.set_launch_path('$(id admin)', '$2', '$3', 'Rehearsal: set from seed.sh.', false) is not null)" ;;
  *) echo "usage: $0 <pins | reset <member numbers> | age-claims | subscribers | switch <path> <off|testers|open>>" >&2; exit 1 ;;
esac
