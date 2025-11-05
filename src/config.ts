try {
  process.loadEnvFile()
} catch {
  // no .env, fine
}

export const config = {
  rpcUrl: process.env.RPC_URL ?? 'https://api.mainnet-beta.solana.com',
  wsUrl: process.env.RPC_WS_URL ?? 'wss://api.mainnet-beta.solana.com',
}
