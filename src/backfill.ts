import { eq } from 'drizzle-orm'
import { call } from './client.ts'
import { config } from './config.ts'
import { db } from './db/client.ts'
import { accountSignatures, checkpoints, signatures } from './db/schema.ts'
import { log } from './log.ts'
import { PRIO } from './scheduler/scheduler.ts'
import { maxCommitment, type Db, type Tx } from './store.ts'
import { isStopping } from './worker.ts'

const PAGE = 100

export type SigInfo = {
  signature: string
  slot: number
  blockTime: number | null
  err: unknown
}

export async function enqueue(
  t: Db | Tx,
  address: string,
  page: SigInfo[],
  source: 'backfill' | 'live',
  commitment: 'confirmed' | 'finalized' = 'finalized',
) {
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
        commitment,
      })),
    )
    .onConflictDoUpdate({
      target: signatures.signature,
      set: { commitment: maxCommitment(signatures.commitment) },
    })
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
  let seen = cp?.backfilled ?? 0
  if (seen >= limit) {
    log.info('backfill limit reached', { address, seen, limit })
    return
  }
  while (seen < limit && !isStopping()) {
    const page = await call<SigInfo[]>(PRIO.backfill, 'getSignaturesForAddress', [
      address,
      { limit: Math.min(PAGE, limit - seen), before },
    ])
    const last = page.at(-1)
    await db.transaction(async (t) => {
      await enqueue(t, address, page, 'backfill')
      const set: Partial<typeof checkpoints.$inferInsert> = last
        ? {
            oldestSig: last.signature,
            oldestSlot: last.slot,
            backfilled: seen + page.length,
            updatedAt: new Date(),
          }
        : { backfillDone: true, updatedAt: new Date() }
      // very first page came from the head, so that's where catch-up should stop next time
      if (!before && !cp?.newestSig && page[0]) {
        set.newestSig = page[0].signature
        set.newestSlot = page[0].slot
      }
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

// a flapping socket can trigger a second catch-up while the first is still paging
const running = new Map<string, Promise<number>>()

// after a restart: everything newer than newest_sig that we missed while down
export function catchUp(address: string): Promise<number> {
  const cur = running.get(address)
  if (cur) return cur
  const p = catchUpInner(address).finally(() => running.delete(address))
  running.set(address, p)
  return p
}

async function catchUpInner(address: string) {
  const [cp] = await db.select().from(checkpoints).where(eq(checkpoints.address, address))
  if (!cp?.newestSig) return 0
  const until = cp.newestSig
  let before: string | undefined
  let top: SigInfo | undefined
  let n = 0
  while (n < config.catchUpMax) {
    const page = await call<SigInfo[]>(PRIO.live, 'getSignaturesForAddress', [
      address,
      { limit: Math.min(PAGE, config.catchUpMax - n), before, until, commitment: 'confirmed' },
    ])
    if (!page.length) break
    top ??= page[0]
    await enqueue(db, address, page, 'live', 'confirmed')
    n += page.length
    before = page.at(-1)!.signature
  }
  if (n >= config.catchUpMax) {
    // busy account + long downtime. don't spend the whole credit budget on it.
    // FIXME this leaves a hole between `before` and the old newest_sig, should be recorded somewhere
    log.warn('catch up capped, leaving a gap', { address, n, gapFrom: before, gapTo: until })
  }
  if (top) {
    await db
      .update(checkpoints)
      .set({ newestSig: top.signature, newestSlot: top.slot, updatedAt: new Date() })
      .where(eq(checkpoints.address, address))
  }
  log.info('caught up', { address, n })
  return n
}
