import { isCongestion, retryable, retryAfterMs, rpc } from './rpc.ts'
import { db, pool } from './db/client.ts'
import { checkpoints, transactions } from './db/schema.ts'
import { eq } from 'drizzle-orm'
import { parseTx } from './parsers/index.ts'
import { saveRows } from './store.ts'
import { log } from './log.ts'
import { PRIO, Scheduler } from './scheduler/scheduler.ts'

const addr = process.argv[2]
const max = Number(process.argv[3] ?? 50)
if (!addr) {
  console.error('usage: node src/index.ts <address> [max]')
  process.exit(1)
}

const sched = new Scheduler({
  endpoints: { rpc: { concurrency: { initial: 2, min: 1, max: 8 }, rps: 5 } },
  retryable,
  retryAfterMs,
  isCongestion,
})

async function indexOne(s: any) {
  let tx
  try {
    tx = await sched.submit('rpc', PRIO.backfill, () =>
      rpc('getTransaction', [
        s.signature,
        { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 },
      ]),
    )
  } catch (e) {
    log.warn('skip', { sig: s.signature, err: (e as Error).message })
    return
  }
  const ixs = tx.transaction.message.instructions.map((ix: any) =>
    ix.parsed ? `${ix.program}.${ix.parsed.type}` : ix.programId,
  )
  log.debug('tx', { slot: s.slot, sig: s.signature, ixs })
  await db.insert(transactions).values({
    signature: s.signature,
    slot: tx.slot,
    blockTime: tx.blockTime ? new Date(tx.blockTime * 1000) : null,
    fee: tx.meta.fee,
    err: tx.meta.err,
    raw: tx,
  }).onConflictDoNothing()
  await saveRows(parseTx(tx, s.signature))
}

const [cp] = await db.select().from(checkpoints).where(eq(checkpoints.address, addr))
let before: string | undefined = cp?.oldestSig ?? undefined
if (before) log.info('resuming', { before })
let done = 0
while (done < max) {
  const page: any[] = await sched.submit('rpc', PRIO.backfill, () =>
    rpc('getSignaturesForAddress', [addr, { limit: Math.min(100, max - done), before }]),
  )
  if (page.length === 0) break
  log.info('page', { n: page.length })
  await Promise.all(page.map(indexOne))
  // only move the cursor once the whole page is in
  before = page[page.length - 1].signature
  done += page.length
  await db
    .insert(checkpoints)
    .values({ address: addr, oldestSig: before })
    .onConflictDoUpdate({
      target: checkpoints.address,
      set: { oldestSig: before, updatedAt: new Date() },
    })
}
log.info('done', { done, window: sched.endpoint('rpc').aimd.limit.toFixed(2) })

await pool.end()
