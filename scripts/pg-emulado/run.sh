#!/bin/bash
# Recria um Postgres que imita o Supabase (papéis, auth.uid(), privilégios padrão),
# aplica migrações + seed e roda os testes pgTAP. Uso quando não há Docker:
#   sudo ./scripts/pg-emulado/run.sh
# Requer: postgresql-16, postgresql-16-pgtap e pg_prove (Ubuntu/Debian).
set -e
PGBIN=/usr/lib/postgresql/16/bin
DATA=/tmp/pgdata-labmanager
PORT=5499
DIR=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$DIR/../.." && pwd)
if [ ! -d "$DATA" ]; then
  mkdir -p "$DATA" && chown postgres "$DATA"
  su postgres -c "$PGBIN/initdb -D $DATA -A trust -U postgres" >/dev/null
fi
su postgres -c "$PGBIN/pg_ctl -D $DATA -o '-p $PORT -k /tmp' status" >/dev/null 2>&1 \
  || su postgres -c "$PGBIN/pg_ctl -D $DATA -o '-p $PORT -k /tmp' -l /tmp/pg-labmanager.log start -w" >/dev/null
P="psql -h /tmp -p $PORT -U postgres -v ON_ERROR_STOP=1 -q"
$P -d postgres -c "drop database if exists lab" -c "create database lab"
$P -d lab -f "$DIR/bootstrap.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do echo "aplicando $(basename "$f")"; $P -d lab -f "$f"; done
echo "aplicando seed.sql"; $P -d lab -f "$ROOT/supabase/seed.sql"
pg_prove -h /tmp -p $PORT -U postgres -d lab "$ROOT"/supabase/tests/*.test.sql
