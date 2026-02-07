import { asc, eq, gt } from 'drizzle-orm'
import { db } from './db/client.ts'
import { balanceChanges, stakeOps, systemTransfers, tokenTransfers, transactions } from './db/schema.ts'
import { log } from './log.ts'
import { parseTx } from './parsers/index.ts'
import { normalize } from './parsers/normalize.ts'
import type { TxJson } from './rpc-types.ts'
import { saveRows } from './store.ts'

// re-run the parsers over the raw txs we already have. zero rpc calls, for after a parser change
export async function reparse(batch = 200) {
  let after = ''
  let n = 0
  let skipped = 0
  for (;;) {
    const txs = await db
      .select({ signature: transactions.signature, raw: transactions.raw })
      .from(transactions)
      .where(gt(transactions.signature, after))
      .orderBy(asc(transactions.signature))
      .limit(batch)
    if (!txs.length) break
    for (const { signature, raw } of txs) {
      // rows from the jsonParsed era have {pubkey, signer, ...} objects as keys. can't decode
      // those, they need a refetch (scripts/requeue-jsonparsed.sql)
      if (typeof (raw as TxJson).transaction.message.accountKeys[0] !== 'string') {
        skipped++
        continue
      }
      const rows = parseTx(normalize(raw as TxJson, signature))
      await db.transaction(async (t) => {
        for (const tbl of [systemTransfers, tokenTransfers, balanceChanges, stakeOps]) {
          await t.delete(tbl).where(eq(tbl.signature, signature))
        }
        await saveRows(t, rows)
      })
      n++
    }
    after = txs.at(-1)!.signature
    log.info('reparsed', { n, skipped })
  }
  return n
}
