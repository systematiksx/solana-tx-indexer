try {
  process.loadEnvFile()
} catch {
  // no .env, fine
}

export const config = {
  rpcUrl: process.env.RPC_URL ?? 'https://api.mainnet-beta.solana.com',
  wsUrl: process.env.RPC_WS_URL ?? 'wss://api.mainnet-beta.solana.com',
  accounts: (process.env.ACCOUNTS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  backfillLimit: Number(process.env.BACKFILL_LIMIT ?? 100),
  catchUpMax: Number(process.env.CATCHUP_MAX ?? 1000),
  rpcTimeoutMs: Number(process.env.RPC_TIMEOUT_MS ?? 15_000),
  databaseUrl: process.env.DATABASE_URL ?? 'postgres://indexer:indexer@localhost:5434/indexer',
}
