-- wipe indexed data, keep schema. ./scripts/psql.sh -f - < scripts/reset.sql
truncate transactions, checkpoints, signatures, account_signatures,
  system_transfers, token_transfers, balance_changes, stake_ops;
