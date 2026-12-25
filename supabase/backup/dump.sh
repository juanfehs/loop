#!/usr/bin/env bash
# Copies what people have stored, and how many rows there are of each table.
# Usage: SUPABASE_DB_URL=... dump.sh OUTPUT_DIR
# The output is NOT encrypted: whoever calls this encrypts it before it leaves the machine.
set -euo pipefail
out="$1"
mkdir -p "$out"
# Same major version as the server. Tables and permissions come from the migrations, not from the copy.
docker run --rm --network host -e SUPABASE_DB_URL postgres:17-alpine sh -c \
  'pg_dump "$SUPABASE_DB_URL" --data-only --no-owner --no-privileges \
     -t "public.*" -t auth.users -t auth.identities' > "$out/data.sql"
# Counted in the copy itself, which is a single snapshot of the database.
awk '/^COPY /{t=$2; n=0; on=1; next} on && /^\\\.$/{print t "\t" n; on=0; next} on{n++}' "$out/data.sql" |
  LC_ALL=C sort > "$out/counts.tsv"
# A copy without these tables is not a copy.
for t in auth.users public.profiles public.records public.consents public.invites; do
  grep -q "^$t	" "$out/counts.tsv" || { echo "The copy does not have $t" >&2; exit 1; }
done
