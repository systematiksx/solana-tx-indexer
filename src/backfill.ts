import { eq } from 'drizzle-orm'
import { call } from './client.ts'
import { db } from './db/client.ts'
import { accountSignatures, checkpoints, signatures } from './db/schema.ts'
import { log } from './log.ts'
import { PRIO } from './scheduler/scheduler.ts'

const PAGE = 100

export type SigInfo = {
  signature: string
  slot: number
  blockTime: number | null
  err: unknown
}

type Db = typeof db
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

export async function enqueue(t: Db | Tx, address: string, page: SigInfo[], source: string) {
  if (!page.length) return
  await t
    .insert(signatures)
    .values(
      page.map((s) => ({
        signature: s.signature,
        slot: s.slot,
        blockTime: s.blockTime ? new Date(s.blockTime * 1000) : null,
        failed: s.err != null,
        source,
      })),
    )
    .onConflictDoNothing()
  await t
    .insert(accountSignatures)
    .values(page.map((s) => ({ address, signature: s.signature, slot: s.slot })))
    .onConflictDoNothing()
}

// walk history backwards from the oldest sig we have, enqueue sigs only.
// the worker does the getTransaction part
export async function backfill(address: string, limit: number) {
  const [cp] = await db.select().from(checkpoints).where(eq(checkpoints.address, address))
  if (cp?.backfillDone) {
    log.info('backfill already done', { address })
    return
  }
  let before = cp?.oldestSig ?? undefined
  let seen = 0
  while (seen < limit) {
    const page = await call<SigInfo[]>(PRIO.backfill, 'getSignaturesForAddress', [
      address,
      { limit: Math.min(PAGE, limit - seen), before },
    ])
    const last = page.at(-1)
    await db.transaction(async (t) => {
      await enqueue(t, address, page, 'backfill')
      const set = last
        ? { oldestSig: last.signature, oldestSlot: last.slot, updatedAt: new Date() }
        : { backfillDone: true, updatedAt: new Date() }
      await t
        .insert(checkpoints)
        .values({ address, ...set })
        .onConflictDoUpdate({ target: checkpoints.address, set })
    })
    if (!last) {
      log.info('reached the beginning', { address })
      break
    }
    log.info('enqueued page', { address, n: page.length, slot: last.slot })
    before = last.signature
    seen += page.length
  }
}
