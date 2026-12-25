#!/usr/bin/env bash
# Local PostgreSQL recovery point. Keep an independent off-host copy before cutover.
set -euo pipefail
umask 077
case "${1:-}" in
  stage) database=yuyue_stage ;;
  prod) database=yuyue ;;
  *) echo 'Usage: backup.sh stage|prod' >&2; exit 2 ;;
esac
cd /var/backups/yuyue
dir=$(mktemp -d "$1-$(date -u +%Y%m%dT%H%M%SZ)-XXXXXX")
cd "$dir"
runuser -u postgres -- pg_dump --format=custom --schema=yuyue --strict-names \
  --exclude-table-data=yuyue.yy_sessions --lock-wait-timeout=5s --dbname="$database" >pg.dump.partial
pg_restore --list pg.dump.partial >contents
for table in yy_accounts yy_ranked_matches yy_bookings yy_leaderboard_snapshot; do
  grep -q " TABLE DATA yuyue $table " contents
done
mv pg.dump.partial pg.dump
sha256sum pg.dump >SHA256SUMS
echo "$PWD"
