#!/bin/sh
# psql into the compose pg. pipe a file in: ./scripts/psql.sh < scripts/reset.sql
if [ -t 0 ]; then
  exec docker compose exec postgres psql -U indexer indexer "$@"
else
  exec docker compose exec -T postgres psql -U indexer indexer "$@"
fi
