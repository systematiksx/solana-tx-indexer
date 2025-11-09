import type { Parser, ParsedRow } from './types.ts'

export const systemParser: Parser = {
  name: 'system',
  programIds: ['11111111111111111111111111111111'],
  parse(ix, ctx) {
    const p = ix.parsed
    if (!p) return []
    const out: ParsedRow[] = []
    switch (p.type) {
      case 'transfer':
      case 'transferWithSeed':
        out.push({
          kind: 'system_transfer',
          signature: ctx.signature,
          ix: ctx.path,
          slot: ctx.slot,
          op: p.type,
          source: p.info.source,
          destination: p.info.destination,
          lamports: BigInt(p.info.lamports),
        })
        break
      case 'createAccount':
        out.push({
          kind: 'system_transfer',
          signature: ctx.signature,
          ix: ctx.path,
          slot: ctx.slot,
          op: p.type,
          source: p.info.source,
          destination: p.info.newAccount,
          lamports: BigInt(p.info.lamports),
        })
        break
    }
    return out
  },
}
