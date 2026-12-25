#!/usr/bin/env bash
# Loads a copy made by dump.sh into a database that has the migrations and no people, and checks the counts.
# Usage: SUPABASE_DB_URL=... restore.sh COPY_DIR
set -euo pipefail
copy="$1"
sql() { docker run --rm -i --network host postgres:17-alpine psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -qAt "$@"; }

people="$(sql -c 'select count(*) from auth.users')"
[ "$people" = 0 ] || { echo "This database already has $people accounts: nothing was loaded." >&2; exit 1; }
# `replica` leaves the triggers out: these accounts already have their profile and invitation.
{ echo 'set session_replication_role = replica;'; cat "$copy/data.sql"; } | sql --single-transaction > /dev/null

while IFS=$'\t' read -r table n; do
  now="$(sql -c "select count(*) from $table" < /dev/null)"
  [ "$now" = "$n" ] || { echo "$table: the copy has $n rows and the database $now" >&2; exit 1; }
done < "$copy/counts.tsv"
# `replica` also skips foreign keys, so check that no row was left without its owner.
orphans="$(sql -c 'select count(*) from public.records r left join auth.users u on u.id = r.user_id where u.id is null')"
[ "$orphans" = 0 ] || { echo "$orphans records without an account" >&2; exit 1; }
echo "Restored: $(awk -F'\t' '{s+=$2} END {print s}' "$copy/counts.tsv") rows in $(wc -l < "$copy/counts.tsv") tables"
