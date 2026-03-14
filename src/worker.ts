import { and, eq, notInArray, sql } from 'drizzle-orm'
import { call } from './client.ts'
import { config } from './config.ts'
import { db } from './db/client.ts'
import { signatures, transactions } from './db/schema.ts'
import { log } from './log.ts'
import { parseTx } from './parsers/index.ts'
import { normalize } from './parsers/normalize.ts'
import type { TxJson } from './rpc-types.ts'
import { RpcError } from './rpc.ts'
import { PRIO } from './scheduler/scheduler.ts'
import { maxCommitment, saveRows } from './store.ts'

type SigRow = typeof signatures.$inferSelect

// the scheduler already retried this a few times. this is retries across runs
const MAX_ATTEMPTS = 5

// "Transaction version (N) is not supported by the requesting client". retrying won't help
const UNSUPPORTED_VERSION = -32015

async function processSig(s: SigRow) {
  const prio = s.source === 'live' ? PRIO.live : PRIO.backfill
  try {
    const raw = await call<TxJson | null>(prio, 'getTransaction', [
      s.signature,
      {
        encoding: 'json',
        maxSupportedTransactionVersion: 0,
        // live sigs come from a confirmed subscription, finalized would just return null for ~15s.
        // the finalizer promotes them later
        commitment: s.commitment,
      },
    ])
    // null = node doesn't have it (yet). happens for very fresh sigs
    if (!raw) throw new Error('tx not found')
    const tx = normalize(raw, s.signature)
    const rows = parseTx(tx)
    // all or nothing, so a kill between writes can't leave a 'pending' sig with half its rows
    await db.transaction(async (t) => {
      await t
        .insert(transactions)
        .values({
          signature: s.signature,
          slot: tx.slot,
          blockTime: tx.blockTime ? new Date(tx.blockTime * 1000) : null,
          fee: tx.fee,
          feePayer: tx.accountKeys[0] ?? null,
          computeUnits: tx.computeUnits,
          version: String(tx.version),
          err: tx.err,
          commitment: s.commitment,
          raw,
        })
        .onConflictDoUpdate({
          target: transactions.signature,
          // refetch = take the new payload (e.g. old jsonParsed rows), but never downgrade commitment
          set: {
            raw: sql`excluded.raw`,
            feePayer: sql`excluded.fee_payer`,
            computeUnits: sql`excluded.compute_units`,
            version: sql`excluded.version`,
            commitment: maxCommitment(transactions.commitment),
          },
        })
      await saveRows(t, rows)
      // live sigs come in from the socket without a block time, fill it from the tx
      await t
        .update(signatures)
        .set({
          status: 'done',
          slot: tx.slot,
          blockTime: tx.blockTime ? new Date(tx.blockTime * 1000) : null,
          updatedAt: new Date(),
        })
        .where(eq(signatures.signature, s.signature))
    })
  } catch (e) {
    if (e instanceof RpcError && e.code === UNSUPPORTED_VERSION) {
      log.info('skip, unsupported tx version', { sig: s.signature })
      await db
        .update(signatures)
        .set({ status: 'skipped', lastError: e.message, updatedAt: new Date() })
        .where(eq(signatures.signature, s.signature))
      return
    }
    const attempts = s.attempts + 1
    const msg = (e as Error).message
    // a live sig is often "not found" for a beat after the notification, that's not news
    const quiet = s.source === 'live' && msg === 'tx not found' && attempts < 3
    ;(quiet ? log.debug : log.warn)('failed', { sig: s.signature, source: s.source, attempts, err: msg })
    await db
      .update(signatures)
      .set({
        status: attempts >= MAX_ATTEMPTS ? 'failed' : 'pending',
        attempts: sql`${signatures.attempts} + 1`,
        lastError: msg,
        updatedAt: new Date(),
      })
      .where(eq(signatures.signature, s.signature))
  }
}

let stopping = false
export function stop() {
  stopping = true
  wake?.()
}
export const isStopping = () => stopping

// rolling window: keep `prefetch` sigs in flight and refill as they finish. the old
// batch + Promise.all stalled the whole batch on its slowest tx
export async function drain(prefetch = config.maxConcurrency * 2) {
  let n = 0
  // a sig that failed goes back to pending; don't hammer it again in the same run.
  // also covers the ones currently in flight
  const tried: string[] = []
  const inflight = new Set<Promise<void>>()
  while (!stopping) {
    const room = prefetch - inflight.size
    const rows =
      room > 0
        ? await db
            .select()
            .from(signatures)
            .where(
              and(
                eq(signatures.status, 'pending'),
                tried.length ? notInArray(signatures.signature, tried) : undefined,
              ),
            )
            .orderBy(sql`${signatures.source} = 'live' desc`, sql`${signatures.slot} desc`)
            .limit(room)
        : []
    for (const r of rows) {
      tried.push(r.signature)
      const p: Promise<void> = processSig(r).finally(() => {
        inflight.delete(p)
        if (++n % 50 === 0) log.info('drained', { n })
      })
      inflight.add(p)
    }
    if (!inflight.size) break
    if (!rows.length || inflight.size >= prefetch) await Promise.race(inflight)
  }
  await Promise.all(inflight)
  if (n) log.info('drained', { n })
  return n
}

let wake: (() => void) | undefined
export function nudge() {
  wake?.()
}

// drain forever. sleeps when the queue is empty until nudged (new live sig) or 2s pass
export async function workLoop() {
  while (!stopping) {
    await drain()
    if (stopping) break
    await new Promise<void>((resolve) => {
      const t = setTimeout(resolve, 2000)
      wake = () => {
        clearTimeout(t)
        resolve()
      }
    })
    wake = undefined
  }
}
