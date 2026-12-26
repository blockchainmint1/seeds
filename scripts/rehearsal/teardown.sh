#!/usr/bin/env bash
# Stops the rehearsal and removes its containers and database. Leaves REHEARSAL_DIR for you to delete.
set -uo pipefail
: "${REHEARSAL_DIR:?Set REHEARSAL_DIR to the folder setup.sh made}"
R="$REHEARSAL_DIR"
for piece in app gateway sink; do
  [ -f "$R/$piece.pid" ] && kill "$(cat "$R/$piece.pid")" 2>/dev/null
  rm -f "$R/$piece.pid"
done
( source "$REHEARSAL_DIR/selfhost/bin/_lib.sh"; dc seeds down -v --remove-orphans ) 2>&1 | tail -1
echo "stopped. The folder $REHEARSAL_DIR still holds the logs, the dump and the database files."
