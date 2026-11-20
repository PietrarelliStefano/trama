#!/usr/bin/env bash
# Restores a copy made by `pnpm db:dump` into a throwaway local Postgres and checks it:
# migrations of the copy, data, row counts, then the migrations not yet applied on the project
# (so a db:push is tried on the real data before it touches the real database).
#   TRAMA_BACKUP_PASSPHRASE=... pnpm db:restore-check <copia>
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
file="${1:?Uso: pnpm db:restore-check <copia>}"
file="$(cd "$(dirname "$file")" && pwd)/$(basename "$file")"
bin="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
if [ -z "$bin" ] || [ ! -x "$bin/initdb" ]; then
  echo "Postgres non trovato: imposta PG_BIN con la cartella che contiene initdb" >&2
  exit 1
fi

applied="$(node "$root/scripts/db-backup-read.mjs" "$file" migrations)"
sql="$(mktemp)"
node "$root/scripts/db-backup-read.mjs" "$file" sql >"$sql"

data="$(mktemp -d)"
as=()
if [ "$(id -u)" = 0 ]; then
  user="${PG_USER:-postgres}"
  chown "$user" "$data"
  chmod 644 "$sql"
  as=(runuser -u "$user" --)
fi
cleanup() {
  "${as[@]}" "$bin/pg_ctl" -D "$data/db" -m immediate stop >/dev/null 2>&1 || true
  rm -rf -- "$data" "$sql"
}
trap cleanup EXIT

"${as[@]}" "$bin/initdb" -D "$data/db" -U postgres --auth=trust >/dev/null
"${as[@]}" "$bin/pg_ctl" -D "$data/db" -o "-k $data -c listen_addresses=''" -l "$data/log" -w start >/dev/null
run() { "$bin/psql" -h "$data" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X "$@"; }

run -f "$root/supabase/tests/stub_auth.sql"
for m in $applied; do
  echo "migrazione della copia: $m"
  run -f "$root/supabase/migrations/$m.sql"
done
echo "dati della copia"
run -f "$sql" 2>&1 | sed -n 's/^psql:[^ ]* NOTICE:  //p; s/^NOTICE:  //p; /ERROR/p'
[ "${PIPESTATUS[0]}" -eq 0 ] || exit 1
for m in "$root"/supabase/migrations/*.sql; do
  name="$(basename "$m" .sql)"
  if ! grep -qx "$name" <<<"$applied"; then
    echo "migrazione in attesa, provata sui dati: $name"
    run -f "$m"
  fi
done
echo "copia ripristinata e controllata"
