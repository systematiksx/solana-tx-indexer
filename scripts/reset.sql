-- wipe indexed data, keep schema. ./scripts/psql.sh -f - < scripts/reset.sql
truncate transactions, checkpoints, system_transfers, token_transfers, balance_changes;
