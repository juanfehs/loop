#!/usr/bin/env bash
# Notes in the database that a copy made by dump.sh is already stored somewhere safe.
# Usage: SUPABASE_DB_URL=... mark.sh COPY_DIR
set -euo pipefail
counts="$(awk -F'\t' '{printf "%s\"%s\": %d", (NR > 1 ? ", " : ""), $1, $2}' "$1/counts.tsv")"
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -q -v counts="{$counts}" <<'SQL'
insert into private.backup_status (last_at, counts) values (now(), :'counts')
on conflict (only_row) do update set last_at = excluded.last_at, counts = excluded.counts;
SQL
