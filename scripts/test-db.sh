#!/usr/bin/env bash
# Applies supabase/migrations to a throwaway local Postgres with a stand-in for Supabase's auth
# schema, then runs supabase/tests. No Supabase account or Docker needed.
#   pnpm test:db            (PG_BIN=/path/to/postgres/bin to pick a version)
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
bin="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
if [ -z "$bin" ] || [ ! -x "$bin/initdb" ]; then
  echo "Postgres non trovato: imposta PG_BIN con la cartella che contiene initdb" >&2
  exit 1
fi

data="$(mktemp -d)"
# Postgres refuses to run as root: in a root shell (containers) run it as an unprivileged user.
as=()
if [ "$(id -u)" = 0 ]; then
  user="${PG_USER:-postgres}"
  chown "$user" "$data"
  as=(runuser -u "$user" --)
fi
cleanup() {
  "${as[@]}" "$bin/pg_ctl" -D "$data/db" -m immediate stop >/dev/null 2>&1 || true
  if [ -n "$data" ] && [ -d "$data" ]; then rm -r -- "$data"; fi
}
trap cleanup EXIT

"${as[@]}" "$bin/initdb" -D "$data/db" -U postgres --auth=trust >/dev/null
"${as[@]}" "$bin/pg_ctl" -D "$data/db" -o "-k $data -c listen_addresses=''" -l "$data/log" -w start >/dev/null

run() { "$bin/psql" -h "$data" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X "$@"; }

run -f "$root/supabase/tests/stub_auth.sql"
for m in "$root"/supabase/migrations/*.sql; do
  echo "migrazione $(basename "$m")"
  run -f "$m"
done
for t in "$root"/supabase/tests/*.sql; do
  [ "$(basename "$t")" = "stub_auth.sql" ] && continue
  echo "test $(basename "$t")"
  run -f "$t" 2>&1 | sed -n 's/^psql:[^ ]* NOTICE:  //p; s/^NOTICE:  //p; /ERROR/p'
  [ "${PIPESTATUS[0]}" -eq 0 ] || exit 1
done
echo "database: tutti i test superati"
