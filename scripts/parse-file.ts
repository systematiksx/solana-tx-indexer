// run normalize + parsers over a dumped tx, print rows. node scripts/parse-file.ts tmp/x.json
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { parseTx } from '../src/parsers/index.ts'
import { normalize } from '../src/parsers/normalize.ts'

for (const f of process.argv.slice(2)) {
  const raw = JSON.parse(readFileSync(f, 'utf8'))
  const tx = normalize(raw, basename(f, '.json'))
  console.log(`== ${tx.signature.slice(0, 12)} v=${tx.version} ixs=${tx.instructions.length} err=${JSON.stringify(tx.err)}`)
  for (const r of parseTx(tx)) {
    if (r.kind === 'balance_change') continue
    console.log(' ', JSON.stringify(r, (_, v) => (typeof v === 'bigint' ? v.toString() : v)))
  }
}
