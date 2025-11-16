import { config } from './config.ts'
import { db, pool } from './db/client.ts'
import { checkpoints, transactions } from './db/schema.ts'
import { eq } from 'drizzle-orm'
import { parseTx } from './parsers/index.ts'
import { saveRows } from './store.ts'
import { log } from './log.ts'

async function rpc(method: string, params: unknown[]) {
  const res = await fetch(config.rpcUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  })
  if (res.status === 429) throw new Error(`${method}: 429`)
  const body = (await res.json()) as any
  if (body.error) throw new Error(`${method}: ${body.error.message}`)
  return body.result
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const addr = process.argv[2]
const max = Number(process.argv[3] ?? 50)
if (!addr) {
  console.error('usage: node src/index.ts <address> [max]')
  process.exit(1)
}

const [cp] = await db.select().from(checkpoints).where(eq(checkpoints.address, addr))
const sigs: any[] = []
let before: string | undefined = cp?.oldestSig ?? undefined
if (before) log.info('resuming', { before })
while (sigs.length < max) {
  const page = await rpc('getSignaturesForAddress', [
    addr,
    { limit: Math.min(1000, max - sigs.length), before },
  ])
  if (page.length === 0) break
  sigs.push(...page)
  before = page[page.length - 1].signature
}
log.info('got sigs', { n: sigs.length })

for (const s of sigs) {
  await sleep(300)
  let tx
  try {
    tx = await rpc('getTransaction', [
      s.signature,
      { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 },
    ])
  } catch (e) {
    log.warn('skip', { sig: s.signature, err: (e as Error).message })
    continue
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
  const rows = parseTx(tx, s.signature)
  await saveRows(rows)
  await db
    .insert(checkpoints)
    .values({ address: addr, oldestSig: s.signature })
    .onConflictDoUpdate({
      target: checkpoints.address,
      set: { oldestSig: s.signature, updatedAt: new Date() },
    })
}

await pool.end()
