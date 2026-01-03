import { and, asc, eq, inArray } from 'drizzle-orm'
import { setTimeout as sleep } from 'node:timers/promises'
import { call } from './client.ts'
import { db } from './db/client.ts'
import { signatures, transactions } from './db/schema.ts'
import { log } from './log.ts'
import { PRIO } from './scheduler/scheduler.ts'
import { dropSig } from './store.ts'

type SigStatus = {
  slot: number
  confirmations: number | null
  err: unknown
  confirmationStatus: 'processed' | 'confirmed' | 'finalized' | null
}

// getSignatureStatuses takes at most 256 sigs
const BATCH = 256
// confirmed but unknown to the cluster after this long = its fork got dropped. basically
// never happens on mainnet (optimistic confirmation), but if it does those rows are lies
const DROP_AFTER_MS = 5 * 60_000

// confirmed -> finalized. ~32 slots behind confirmed, so a few seconds of lag normally
export async function finalizeOnce() {
  const rows = await db
    .select({ signature: signatures.signature, updatedAt: signatures.updatedAt })
    .from(signatures)
    .where(and(eq(signatures.commitment, 'confirmed'), eq(signatures.status, 'done')))
    .orderBy(asc(signatures.slot))
    .limit(BATCH)
  if (!rows.length) return 0
  const sigs = rows.map((r) => r.signature)
  const res = await call<{ value: (SigStatus | null)[] }>(PRIO.finalize, 'getSignatureStatuses', [
    sigs,
    { searchTransactionHistory: true },
  ])
  const fin = sigs.filter((_, i) => res.value[i]?.confirmationStatus === 'finalized')
  const now = Date.now()
  const gone = rows.filter((r, i) => res.value[i] == null && now - r.updatedAt.getTime() > DROP_AFTER_MS)
  for (const r of gone) {
    log.warn('dropping sig, cluster forgot it', { sig: r.signature })
    await db.transaction((t) => dropSig(t, r.signature))
  }
  if (fin.length) {
    await db.transaction(async (t) => {
      await t
        .update(signatures)
        .set({ commitment: 'finalized', updatedAt: new Date() })
        .where(inArray(signatures.signature, fin))
      await t.update(transactions).set({ commitment: 'finalized' }).where(inArray(transactions.signature, fin))
    })
  }
  log.info('finalized', { checked: sigs.length, promoted: fin.length, dropped: gone.length })
  return fin.length
}

export async function finalizerLoop(signal: AbortSignal, everyMs = 15_000) {
  while (!signal.aborted) {
    try {
      await finalizeOnce()
    } catch (e) {
      log.warn('finalizer failed', { err: (e as Error).message })
    }
    await sleep(everyMs, undefined, { signal }).catch(() => {})
  }
}
