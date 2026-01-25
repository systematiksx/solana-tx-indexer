import { sql } from 'drizzle-orm'
import { db } from './db/client.ts'
import { checkpoints } from './db/schema.ts'

export async function printStatus() {
  const cps = await db.select().from(checkpoints)
  for (const c of cps) {
    console.log(
      `${c.address}  oldest=${c.oldestSlot ?? '-'} newest=${c.newestSlot ?? '-'} backfilled=${c.backfilled}${c.backfillDone ? ' (done)' : ''}`,
    )
  }
  const q = await db.execute(
    sql`select status, source, count(*)::int as n from signatures group by 1, 2 order by 1, 2`,
  )
  console.log('\nqueue:')
  for (const r of q.rows) console.log(`  ${String(r.status).padEnd(8)} ${String(r.source).padEnd(9)} ${r.n}`)
  const t = await db.execute(sql`
    select
      (select count(*) from transactions)::int as txs,
      (select count(*) from system_transfers)::int as sys,
      (select count(*) from token_transfers)::int as tok,
      (select count(*) from balance_changes)::int as bal`)
  console.log('\nrows:', t.rows[0])
}
