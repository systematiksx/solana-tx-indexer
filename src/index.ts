import { config } from './config.ts'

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
if (!addr) {
  console.error('usage: node src/index.ts <address>')
  process.exit(1)
}

const sigs = await rpc('getSignaturesForAddress', [addr, { limit: 20 }])
for (const s of sigs) {
  await sleep(300)
  const tx = await rpc('getTransaction', [
    s.signature,
    { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 },
  ])
  const ixs = tx.transaction.message.instructions.map((ix: any) =>
    ix.parsed ? `${ix.program}.${ix.parsed.type}` : ix.programId,
  )
  console.log(s.slot, s.signature.slice(0, 16), tx.meta.fee, s.err ? 'ERR' : 'ok', ixs.join(' '))
}
