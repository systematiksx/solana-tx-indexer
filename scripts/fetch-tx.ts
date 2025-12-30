// dump raw getTransaction (encoding json) for some sigs. node scripts/fetch-tx.ts <outdir> <sig...>
import { mkdirSync, writeFileSync } from 'node:fs'
import { rpc } from '../src/rpc.ts'

const [dir, ...sigs] = process.argv.slice(2)
if (!dir || !sigs.length) {
  console.error('usage: node scripts/fetch-tx.ts <outdir> <sig...>')
  process.exit(1)
}
mkdirSync(dir, { recursive: true })
for (const sig of sigs) {
  const tx = await rpc('getTransaction', [sig, { encoding: 'json', maxSupportedTransactionVersion: 0 }])
  writeFileSync(`${dir}/${sig}.json`, JSON.stringify(tx, null, 2) + '\n')
  console.log(sig, tx ? `v=${tx.version} slot=${tx.slot}` : 'null')
  await new Promise((r) => setTimeout(r, 250))
}
