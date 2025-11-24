import { backfill, catchUp } from './backfill.ts'
import { pool } from './db/client.ts'
import { log } from './log.ts'
import { drain } from './worker.ts'

const addr = process.argv[2]
const max = Number(process.argv[3] ?? 50)
if (!addr) {
  console.error('usage: node src/index.ts <address> [max]')
  process.exit(1)
}

await catchUp(addr)
await backfill(addr, max)
const n = await drain()
log.info('done', { n })

await pool.end()
