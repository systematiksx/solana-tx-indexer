import { backfill, catchUp } from './backfill.ts'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { sched } from './client.ts'
import { config } from './config.ts'
import { db, pool } from './db/client.ts'
import { finalizerLoop } from './finalizer.ts'
import { log } from './log.ts'
import { reparse } from './reparse.ts'
import { printStatus } from './status.ts'
import { startTail } from './tail.ts'
import { drain, stop, workLoop } from './worker.ts'

const [cmd, ...args] = process.argv.slice(2)

// first ctrl-c: finish the in-flight batch and exit. second one: just die
let signals = 0
const shutdown = new AbortController()
const onSignal = () => {
  if (++signals > 1) process.exit(130)
  log.info('stopping, ctrl-c again to force')
  stop()
  shutdown.abort()
}
process.on('SIGINT', onSignal)
process.on('SIGTERM', onSignal)

// only when something moved, an idle tail was printing the same line every 10s
let lastStats = ''
setInterval(() => {
  const st = sched.stats()
  const key = JSON.stringify(st, (k, v) => (k === 'pausedMs' ? undefined : v))
  if (key !== lastStats) log.info('sched', st)
  lastStats = key
}, 10_000).unref()

const usage = `usage:
  node src/index.ts migrate
  node src/index.ts backfill [address] [limit]   (default: $ACCOUNTS, $BACKFILL_LIMIT)
  node src/index.ts work
  node src/index.ts tail [address...]
  node src/index.ts run
  node src/index.ts reparse   (re-run parsers on stored raw txs, no rpc)
  node src/index.ts status`

switch (cmd) {
  case 'migrate':
    await migrate(db, { migrationsFolder: './drizzle' })
    log.info('migrated')
    break
  case 'backfill': {
    const accounts = args[0] ? [args[0]] : config.accounts
    const limit = Number(args[1] ?? config.backfillLimit)
    if (!accounts.length) {
      console.error('no accounts (set ACCOUNTS or pass one)\n' + usage)
      process.exit(1)
    }
    for (const a of accounts) {
      await catchUp(a)
      await backfill(a, limit)
    }
    const n = await drain()
    log.info('done', { n })
    break
  }
  case 'work': {
    const n = await drain()
    log.info('done', { n })
    break
  }
  case 'tail': {
    const accounts = args.length ? args : config.accounts
    if (!accounts.length) {
      console.error('nothing to tail (set ACCOUNTS or pass addresses)')
      process.exit(1)
    }
    const tails = accounts.map(startTail)
    const fin = finalizerLoop(shutdown.signal, config.finalizeEveryMs)
    await workLoop()
    tails.forEach((t) => t.close())
    await fin
    break
  }
  // the real thing: tail + backfill + worker, all accounts
  case 'run': {
    const accounts = config.accounts
    if (!accounts.length) {
      console.error('set ACCOUNTS')
      process.exit(1)
    }
    const tails = accounts.map(startTail)
    const worker = workLoop()
    const fin = finalizerLoop(shutdown.signal, config.finalizeEveryMs)
    for (const a of accounts) await backfill(a, config.backfillLimit)
    await worker
    tails.forEach((t) => t.close())
    await fin
    break
  }
  case 'reparse':
    await reparse()
    break
  case 'status':
    await printStatus()
    break
  default:
    console.error(usage)
    process.exitCode = 1
}

await pool.end()
