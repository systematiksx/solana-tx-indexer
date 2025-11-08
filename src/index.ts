import { config } from './config.ts'
import { db, pool } from './db/client.ts'
import { transactions } from './db/schema.ts'

async function rpc(method: string, params: unknown[]) {
  const res = await fetch(config.rpcUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  })
  if (res.status === 429) throw new Error(`${method}: 429`)
  const body = await res.json()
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

const sigs: any[] = []
let before: string | undefined
while (sigs.length < max) {
  const page = await rpc('getSignaturesForAddress', [
    addr,
    { limit: Math.min(1000, max - sigs.length), before },
  ])
  if (page.length === 0) break
  sigs.push(...page)
  before = page[page.length - 1].signature
}
console.log(`${sigs.length} sigs`)

for (const s of sigs) {
  await sleep(300)
  let tx
  try {
    tx = await rpc('getTransaction', [
      s.signature,
      { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 },
    ])
  } catch (e) {
    console.warn('skip', s.signature, (e as Error).message)
    continue
  }
  const ixs = tx.transaction.message.instructions.map((ix: any) =>
    ix.parsed ? `${ix.program}.${ix.parsed.type}` : ix.programId,
  )
  console.log(s.slot, s.signature.slice(0, 16), tx.meta.fee, s.err ? 'ERR' : 'ok', ixs.join(' '))
  await db.insert(transactions).values({
    signature: s.signature,
    slot: tx.slot,
    blockTime: tx.blockTime ? new Date(tx.blockTime) : null,
    fee: tx.meta.fee,
    err: tx.meta.err,
    raw: tx,
  })
}

await pool.end()
