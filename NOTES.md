# notes

## running it

```
cp .env.example .env          # helius key, ACCOUNTS, BACKFILL_LIMIT
docker compose up -d          # pg 17 on localhost:5434
npm ci
node src/index.ts migrate
node src/index.ts run         # tail + backfill + worker + finalizer, ctrl-c to stop
node src/index.ts status
```

other cmds: `backfill [addr] [limit]`, `work`, `tail [addr...]`, `reparse`.
`npm run check` = tsc + vitest (offline, fixtures only).

## todo (as of 2026-03-09)

- [x] backfill into a pg-backed queue, resumable (kill -9 safe)
- [x] live tail (logsSubscribe) + gap catch-up on every (re)subscribe
- [x] scheduler: priorities, aimd window, 429 / retry-after, rps cap, aging
- [x] parsers: system, spl-token, token-2022 (incl. transferCheckedWithFee)
- [x] confirmed -> finalized promotion, dropped-fork cleanup
- [ ] stake: authorize, set lockup, *Checked variants. half done, good enough
- [ ] catch-up gaps -> a table + a job that fills them (FIXME in backfill.ts)
- [ ] token-2022 transfer fee amount isn't stored anywhere
- [ ] drain's `tried` list grows with the queue -> huge notInArray on big backfills
- [ ] one socket per account (mentions takes a single address). fine for 2, not 200
- [ ] no ws ping, relying on reconnect + catch-up
- [ ] anything newer than v0 txs is skipped
- [ ] single process only. multiple workers would need SKIP LOCKED claiming
- [ ] metrics endpoint instead of log lines

idea: index a handful of accounts into postgres. backfill history + follow new txs live.
should survive being killed at any point and pick up where it left off.

- backfill: getSignaturesForAddress (newest -> oldest, `before` cursor) then getTransaction per sig
- live: logsSubscribe mentions=[addr] -> sig -> getTransaction
- rpc limits are the actual problem. public rpc gives 429 basically immediately
- parse into real tables (sol transfers, token transfers, ...) not just a blob of json

stack: ts + @solana/kit, postgres, drizzle. docker for pg.

## 2025-11-17
- public rpc: ~10 req/10s per ip then 429. moved to a free helius key (.env, not committed)
- helius rejects getSignaturesForAddress on native programs ("Address is not supported").
  fine, we index wallets/mints anyway, not programs
- sequential fetch with a sleep is slow as hell. need a real scheduler:
  - N in flight per endpoint, adaptive (aimd like tcp?)
  - live stuff jumps the queue, backfill fills whatever is left
  - on 429 back off the *endpoint*, not just the one request

## 2025-11-24
queue lives in pg now (`signatures`). backfill only enqueues, worker drains.
killed it with `docker kill` halfway through a drain: 5 left pending, restart picked them
up, transfer counts unchanged. upserts + (signature, ix) pks doing their job.

cursors per account:
- `oldest_sig` -> `before` for going further back
- `newest_sig` -> `until` for catching up whatever happened while we were down

## 2025-11-30
tried the pyusd mint (2b1kV6...) with limit 10, token-2022 transferChecked rows look right,
mint lookup for plain `transfer` via token balances works (usdc legs in a swap).

some txs come back with "Transaction version (N) is not supported" -> status=skipped.

todo
- [ ] live tail (logsSubscribe)
- [ ] confirmed -> finalized. right now everything is fetched at finalized (default), so
      the tail will be the first thing that sees confirmed-only txs
- [ ] jsonParsed is lazy. `info` is untyped and huge. decode raw ix data ourselves?
- [ ] stake program parser
- [ ] tests beyond the scheduler? meh

## 2025-12-20
tail works: logsSubscribe per account (mentions only takes ONE address, so one socket each),
sig -> queue as source=live -> worker picks live first. reconnects with backoff, and every
(re)subscribe walks back to newest_sig so the gap while disconnected gets filled.

tried processed commitment for the tail, reverted. getTransaction needs >= confirmed.

over xmas maybe:
- [ ] drop jsonParsed, decode raw instructions (system, token, stake)
- [ ] commitment column + promote confirmed -> finalized
- [ ] stake parser

## 2026-01-07
xmas sprint done-ish:
- raw decoding (base58 + LE reader), jsonParsed gone. v0 lookup-table keys come from
  meta.loadedAddresses (static ++ writable ++ readonly), forgot that at first and every swap died
- stake parser: initialize / delegate / split / withdraw / deactivate. rest later (or never)
- commitment per sig. tail = confirmed, backfill = finalized. finalizer every 15s asks
  getSignatureStatuses (256 per call) and promotes. upserts never downgrade
- sigs the cluster forgets after 5min confirmed -> dropped, rows deleted. never seen it happen

priorities in the scheduler: live > finalize > backfill

## 2026-02-08
- scheduler: aging (30s) so backfill isn't starved by a busy tail; window doesn't grow while
  app-limited (one live request at a time used to ratchet it to max, then backfill hit a wall)
- worker is a rolling window now, prefetch = 2x max concurrency
- `reparse` re-runs parsers over stored raw json, zero rpc. jsonParsed-era rows get skipped,
  scripts/requeue-jsonparsed.sql to refetch those
- catch-up is capped (CATCHUP_MAX), leaves a logged hole. should go in a table

away for a bit. next: one proper end-to-end run on a clean db, then cleanup

## 2026-02-22
first e2e on a clean db: vines1... + pyusd mint, BACKFILL_LIMIT=20, ~50s.
40 backfill sigs (6 skipped, unsupported version), 16 live (8 skipped), finalizer promoted
everything that was done before the 15s tick. sigterm -> exits by itself in <1s.
every token row has a mint + decimals. ~55 rpc calls total, window sat at 2-4.

## 2026-03-06
re-did the kill test on the current code: MAX_RPS=1 so the drain is slow, `docker kill` mid
drain -> 6 pending. restart: "backfill limit reached" (the persisted counter works), catch-up
n=0, drained 6, done. ctrl-c path: "stopping" -> socket closed -> process exits on its own.

CATCHUP_MAX=10 on the pyusd mint after ~20min down -> capped, gap logged. as intended, still
needs somewhere to live.

## 2026-03-15
parking it for a while. it does what I wanted: point it at a couple of accounts, kill it
whenever, it picks up where it was. the scheduler is the interesting part, the rest is plumbing.
if I come back: gaps table first, then maybe a second endpoint (fallback rpc) since the
scheduler already handles that.

## 2026-03-27
bumped pg + drizzle-orm, quick `run` on both accounts to make sure nothing broke: catch-up
capped at 10 on the mint (gap logged), live sigs flowing, finalizer promoted 15/15, window
settled at ~3.5, zero 429s. ctrl-c exits clean.
