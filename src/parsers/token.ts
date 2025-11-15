import type { Parser, ParsedRow } from './types.ts'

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
      case 'transfer':
        out.push({ ...base, mint: null, source: i.source, destination: i.destination, authority: i.authority ?? i.multisigAuthority, amount: i.amount, decimals: null })
        break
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
