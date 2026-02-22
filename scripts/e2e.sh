#!/bin/sh
# clean db -> migrate -> `run` for N seconds -> status. needs ACCOUNTS + BACKFILL_LIMIT in .env
# keep BACKFILL_LIMIT small, every sig is a getTransaction
set -e
SECS=${1:-60}
docker compose down -v
docker compose up -d
sleep 5
node src/index.ts migrate
mkdir -p tmp
node src/index.ts run > tmp/run.log 2>&1 &
PID=$!
sleep "$SECS"
kill -TERM $PID
wait $PID || true
tail -n 20 tmp/run.log
node src/index.ts status
