#!/usr/bin/env bash
# Stops a migration if people have data and the last backup is older than a day.
# Usage: SUPABASE_DB_URL=... recent.sh
set -euo pipefail
sql() { psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -qAtc "$1"; }

if [ -z "$(sql "select to_regclass('public.profiles')")" ]; then
  echo "New project: no data yet."
elif [ "$(sql 'select count(*) from public.profiles')" = 0 ]; then
  echo "No accounts yet."
elif [ "$(sql "select exists (select 1 from private.backup_status where last_at > now() - interval '26 hours')")" = t ]; then
  echo "Last backup: $(sql 'select last_at from private.backup_status')"
else
  echo "There are accounts and no backup from the last day. Run Backup in loop-data first." >&2
  exit 1
fi
