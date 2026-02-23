import { decode } from './base58.ts'

try {
  process.loadEnvFile()
} catch {
  // no .env, fine
}

// typo in ACCOUNTS = helius says "Invalid param" on every single call. fail at startup instead
function pubkey(s: string) {
  let ok = false
  try {
    ok = decode(s).length === 32
  } catch {}
  if (!ok) throw new Error(`not a pubkey: ${s}`)
  return s
}

export const config = {
  rpcUrl: process.env.RPC_URL ?? 'https://api.mainnet-beta.solana.com',
  wsUrl: process.env.RPC_WS_URL ?? 'wss://api.mainnet-beta.solana.com',
  accounts: (process.env.ACCOUNTS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map(pubkey),
  backfillLimit: Number(process.env.BACKFILL_LIMIT ?? 100),
  catchUpMax: Number(process.env.CATCHUP_MAX ?? 1000),
  // helius free tier is ~10 rps, stay well under
  maxRps: Number(process.env.MAX_RPS ?? 5),
  initialConcurrency: Number(process.env.INITIAL_CONCURRENCY ?? 2),
  maxConcurrency: Number(process.env.MAX_CONCURRENCY ?? 8),
  finalizeEveryMs: Number(process.env.FINALIZE_EVERY_MS ?? 15_000),
  rpcTimeoutMs: Number(process.env.RPC_TIMEOUT_MS ?? 15_000),
  databaseUrl: process.env.DATABASE_URL ?? 'postgres://indexer:indexer@localhost:5434/indexer',
}
