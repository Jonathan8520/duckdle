#!/usr/bin/env bash
# Applique les migrations sur une base Postgres jetable, puis lance tests/sql/test.sql.
# Usage : tests/sql/run.sh  (Postgres 14+ installé : initdb, pg_ctl, psql)
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../.." && pwd)"
bin="$(dirname "$(command -v pg_ctl 2>/dev/null || ls -d /usr/lib/postgresql/*/bin/pg_ctl | tail -1)")"
work="$(mktemp -d)"
port=$((54000 + RANDOM % 1000))
cleanup() { "$bin/pg_ctl" -D "$work/db" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$work"; }
trap cleanup EXIT
run() { if [ "$(id -u)" = 0 ]; then su postgres -s /bin/bash -c "$*"; else bash -c "$*"; fi; }
[ "$(id -u)" = 0 ] && chown postgres "$work"
run "'$bin/initdb' -D '$work/db' -A trust -U postgres >/dev/null"
run "'$bin/pg_ctl' -D '$work/db' -o '-p $port -k $work -c listen_addresses=' -l '$work/log' start -w >/dev/null"
psql=(psql -h "$work" -p "$port" -U postgres -v ON_ERROR_STOP=1 -q -X)
"${psql[@]}" -c "create database duckdle"
"${psql[@]}" -d duckdle -f "$here/stubs.sql"
for file in "$root"/supabase/migrations/*.sql; do
  # Avant la migration qui retire l'ancien jeu : des parties, un compte et sa progression.
  case "$file" in *_plays.sql) "${psql[@]}" -d duckdle -f "$here/before.sql" >/dev/null ;; esac
  "${psql[@]}" -d duckdle -1 -f "$file"
done
"${psql[@]}" -d duckdle -t -f "$here/test.sql"
