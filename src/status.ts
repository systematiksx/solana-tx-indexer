import { sql } from 'drizzle-orm'
import { db } from './db/client.ts'
import { checkpoints } from './db/schema.ts'

export async function printStatus() {
  const cps = await db.select().from(checkpoints)
  if (!cps.length) console.log('no accounts yet, run `backfill` or `run`')
  const per = await db.execute(sql`
    select a.address, count(*)::int as sigs, max(s.block_time) as last_seen
    from account_signatures a join signatures s using (signature)
    group by 1`)
  const by = new Map(per.rows.map((r) => [String(r.address), r]))
  for (const c of cps) {
    const p = by.get(c.address)
    console.log(
      `${c.address}  oldest=${c.oldestSlot ?? '-'} newest=${c.newestSlot ?? '-'} backfilled=${c.backfilled}${c.backfillDone ? ' (done)' : ''}`,
    )
    if (p) console.log(`  sigs=${p.sigs} last_seen=${p.last_seen ? new Date(String(p.last_seen)).toISOString() : '-'}`)
  }
  const q = await db.execute(
    sql`select status, source, commitment, count(*)::int as n from signatures group by 1, 2, 3 order by 1, 2, 3`,
  )
  console.log('\nqueue:')
  for (const r of q.rows)
    console.log(`  ${String(r.status).padEnd(8)} ${String(r.source).padEnd(9)} ${String(r.commitment).padEnd(10)} ${r.n}`)
  const t = await db.execute(sql`
    select
      (select count(*) from transactions)::int as txs,
      (select count(*) from system_transfers)::int as sys,
      (select count(*) from token_transfers)::int as tok,
      (select count(*) from balance_changes)::int as bal,
      (select count(*) from stake_ops)::int as stake`)
  console.log('\nrows:', t.rows[0])
}
