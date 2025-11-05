const RPC = 'https://api.mainnet-beta.solana.com'

async function rpc(method: string, params: unknown[]) {
  const res = await fetch(RPC, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  })
  const body = await res.json()
  if (body.error) throw new Error(`${method}: ${body.error.message}`)
  return body.result
}

const addr = process.argv[2]
if (!addr) {
  console.error('usage: node src/index.ts <address>')
  process.exit(1)
}

const sigs = await rpc('getSignaturesForAddress', [addr, { limit: 20 }])
for (const s of sigs) {
  console.log(s.slot, s.signature, s.err ? 'ERR' : '')
}
