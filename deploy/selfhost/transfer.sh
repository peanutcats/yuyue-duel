#!/usr/bin/env bash
# Run on a trusted host using libpq settings. Never source the game env as shell code.
set -euo pipefail
umask 077
export PGCLIENTENCODING=UTF8 PGCONNECT_TIMEOUT=10
if [[ $# != 2 ]]; then
  echo 'Usage: transfer.sh export|check-stage|apply-stage|check-prod|apply-prod DIRECTORY' >&2
  exit 2
fi
mode=$1
dir=$2
psql_cmd=(psql -X -qAt -v ON_ERROR_STOP=1 -v VERBOSITY=terse)
files=(accounts.csv matches.csv bookings.csv snapshots.csv counts)
if [[ $mode == export ]]; then
  schema=${PGACCOUNT_SCHEMA:-yuyue}
  [[ $schema =~ ^[a-z][a-z0-9_]{0,62}$ && $schema != public && $schema != pg_* ]] || exit 2
  mkdir -m 700 -- "$dir"
  cd -- "$dir"
  "${psql_cmd[@]}" -v schema="$schema" >counts <<'SQL'
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL search_path TO pg_catalog, :"schema";
SET LOCAL row_security = off;
SET LOCAL lock_timeout = '5s';
\copy (SELECT openid,data FROM yy_accounts ORDER BY openid COLLATE "C") TO 'accounts.csv' WITH (FORMAT csv)
\copy (SELECT game_id,winner,loser,season FROM yy_ranked_matches ORDER BY game_id COLLATE "C") TO 'matches.csv' WITH (FORMAT csv)
\copy (SELECT id,revision,expires,data FROM yy_bookings ORDER BY id COLLATE "C") TO 'bookings.csv' WITH (FORMAT csv)
\copy (SELECT name,data FROM yy_leaderboard_snapshot ORDER BY name COLLATE "C") TO 'snapshots.csv' WITH (FORMAT csv)
SELECT (SELECT count(*) FROM yy_accounts), (SELECT count(*) FROM yy_ranked_matches),
       (SELECT count(*) FROM yy_bookings), (SELECT count(*) FROM yy_leaderboard_snapshot);
COMMIT;
SQL
  shasum -a 256 "${files[@]}" > SHA256SUMS
  echo "accounts|matches|bookings|snapshots"
  cat counts
  exit 0
fi

case "$mode" in
  check-stage|apply-stage) db=yuyue_stage; role=yuyue_stage_app; instance=stage ;;
  check-prod|apply-prod) db=yuyue; role=yuyue_app; instance=prod ;;
  *) echo 'Unknown action' >&2; exit 2 ;;
esac
# Load just the local database values, without evaluating any shell expressions.
while IFS= read -r line; do
  case "$line" in
    PGHOST=*|PGPORT=*|PGDATABASE=*|PGUSER=*|PGPASSWORD=*|PGSSLMODE=*) export "$line" ;;
  esac
done < "/etc/yuyue/$instance.env"
unset PGSERVICE PGSERVICEFILE PGHOSTADDR PGOPTIONS
[[ $PGHOST == 127.0.0.1 && $PGPORT == 5432 && $PGDATABASE == "$db" && $PGUSER == "$role" ]] || exit 1
[[ $(systemctl show -p ActiveState --value "yuyue@$instance") == inactive ]] || {
  echo 'Stop the destination application first' >&2; exit 1;
}
cd -- "$dir"
diff -u SHA256SUMS <(shasum -a 256 "${files[@]}")
counts=$(cat counts)
[[ $counts =~ ^[0-9]+\|[0-9]+\|[0-9]+\|[0-9]+$ ]] || exit 2
commit=false
if [[ $mode == apply-* ]]; then commit=true; fi
"${psql_cmd[@]}" -v expected="$counts" -v db="$db" -v role="$role" -v apply="$commit" <<'SQL'
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL search_path TO pg_catalog, yuyue;
SELECT current_database() = :'db' AND current_user = :'role'
       AND inet_server_addr() = inet '127.0.0.1' AND inet_server_port() = 5432 AS local_target \gset
\if :local_target
\else
  DO $$ BEGIN RAISE EXCEPTION 'Wrong target'; END $$;
\endif
LOCK yy_accounts, yy_ranked_matches, yy_bookings, yy_leaderboard_snapshot, yy_sessions IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
  IF EXISTS (SELECT FROM yy_accounts) OR EXISTS (SELECT FROM yy_ranked_matches)
     OR EXISTS (SELECT FROM yy_bookings) OR EXISTS (SELECT FROM yy_leaderboard_snapshot)
     OR EXISTS (SELECT FROM yy_sessions) THEN RAISE EXCEPTION 'Target is not empty'; END IF;
END $$;
\copy yy_accounts(openid,data) FROM 'accounts.csv' WITH (FORMAT csv)
\copy yy_ranked_matches(game_id,winner,loser,season) FROM 'matches.csv' WITH (FORMAT csv)
\copy yy_bookings(id,revision,expires,data) FROM 'bookings.csv' WITH (FORMAT csv)
\copy yy_leaderboard_snapshot(name,data) FROM 'snapshots.csv' WITH (FORMAT csv)
DO $$ BEGIN
  IF EXISTS (SELECT FROM yy_accounts WHERE data::json->>'openid' IS DISTINCT FROM openid
       OR NULLIF(data::json->'user'->>'id','') IS NULL)
    OR EXISTS (SELECT FROM yy_bookings WHERE data::json->>'id' IS DISTINCT FROM id
       OR (data::json->>'revision')::int IS DISTINCT FROM revision
       OR (data::json->>'expires')::bigint IS DISTINCT FROM expires)
    OR EXISTS (SELECT FROM yy_leaderboard_snapshot WHERE json_typeof(data::json) IS DISTINCT FROM 'object')
  THEN RAISE EXCEPTION 'Invalid player, booking or ranking data'; END IF;
END $$;
SELECT concat_ws('|',(SELECT count(*) FROM yy_accounts),(SELECT count(*) FROM yy_ranked_matches),
       (SELECT count(*) FROM yy_bookings),(SELECT count(*) FROM yy_leaderboard_snapshot)) = :'expected' AS matched \gset
\if :matched
\else
  DO $$ BEGIN RAISE EXCEPTION 'Row count mismatch'; END $$;
\endif
\if :apply
  COMMIT;
  \echo COMMITTED :expected
\else
  ROLLBACK;
  \echo CHECKED_AND_ROLLED_BACK :expected
\endif
SQL
