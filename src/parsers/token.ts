import type { Parser, ParsedRow } from './types.ts'

// plain Transfer has no mint in its accounts, look it up from the token balances
function mintOf(tx: any, tokenAccount: string): { mint: string; decimals: number } | null {
  const idx = tx.transaction.message.accountKeys.findIndex((k: any) => k.pubkey === tokenAccount)
  if (idx < 0) return null
  const bal = [...(tx.meta?.postTokenBalances ?? []), ...(tx.meta?.preTokenBalances ?? [])].find(
    (b: any) => b.accountIndex === idx,
  )
  return bal ? { mint: bal.mint, decimals: bal.uiTokenAmount.decimals } : null
}

export const tokenParser: Parser = {
  name: 'spl-token',
  programIds: [
    'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
    'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb', // token-2022, same base layout
  ],
  parse(ix, ctx) {
    const p = ix.parsed
    if (!p) return []
    const i = p.info
    const base = { kind: 'token_transfer' as const, signature: ctx.signature, ix: ctx.path, slot: ctx.slot, op: p.type }
    const out: ParsedRow[] = []
    switch (p.type) {
      case 'transfer': {
        const m = mintOf(ctx.tx, i.source) ?? mintOf(ctx.tx, i.destination)
        out.push({ ...base, mint: m?.mint ?? null, source: i.source, destination: i.destination, authority: i.authority ?? i.multisigAuthority, amount: i.amount, decimals: m?.decimals ?? null })
        break
      }
      case 'transferChecked':
        out.push({ ...base, mint: i.mint, source: i.source, destination: i.destination, authority: i.authority ?? i.multisigAuthority, amount: i.tokenAmount.amount, decimals: i.tokenAmount.decimals })
        break
      case 'mintTo':
      case 'mintToChecked':
        out.push({ ...base, mint: i.mint, source: null, destination: i.account, authority: i.mintAuthority, amount: i.amount ?? i.tokenAmount.amount, decimals: i.tokenAmount?.decimals ?? null })
        break
      case 'burn':
      case 'burnChecked':
        out.push({ ...base, mint: i.mint, source: i.account, destination: null, authority: i.authority, amount: i.amount ?? i.tokenAmount.amount, decimals: i.tokenAmount?.decimals ?? null })
        break
    }
    return out
  },
}
