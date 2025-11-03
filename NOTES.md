# notes

idea: index a handful of accounts into postgres. backfill history + follow new txs live.
should survive being killed at any point and pick up where it left off.

- backfill: getSignaturesForAddress (newest -> oldest, `before` cursor) then getTransaction per sig
- live: logsSubscribe mentions=[addr] -> sig -> getTransaction
- rpc limits are the actual problem. public rpc gives 429 basically immediately
- parse into real tables (sol transfers, token transfers, ...) not just a blob of json

stack: ts + @solana/kit, postgres, drizzle. docker for pg.
