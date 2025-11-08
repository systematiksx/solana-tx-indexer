#!/bin/sh
# psql into the compose pg
exec docker compose exec postgres psql -U indexer indexer "$@"
