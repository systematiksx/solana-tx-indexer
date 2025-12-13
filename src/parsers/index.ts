import { systemParser } from './system.ts'
import { tokenParser } from './token.ts'
import type { IxCtx, ParsedRow, Parser } from './types.ts'

const parsers: Parser[] = [systemParser, tokenParser]

const byProgram = new Map<string, Parser>()
for (const p of parsers) for (const id of p.programIds) byProgram.set(id, p)

export function parseTx(tx: any, signature: string): ParsedRow[] {
  const rows: ParsedRow[] = []
  const slot = tx.slot
  const run = (ix: any, path: string) => {
    const parser = byProgram.get(ix.programId)
    if (!parser) return
    const ctx: IxCtx = { signature, slot, path, tx }
    rows.push(...parser.parse(ix, ctx))
  }
  // a failed tx still pays the fee but none of its instructions happened
  if (!tx.meta?.err) {
    tx.transaction.message.instructions.forEach((ix: any, i: number) => run(ix, `${i}`))
    for (const group of tx.meta?.innerInstructions ?? []) {
      group.instructions.forEach((ix: any, j: number) => run(ix, `${group.index}.${j}`))
    }
  }
  rows.push(...balanceDiffs(tx, signature))
  return rows
}

function balanceDiffs(tx: any, signature: string): ParsedRow[] {
  const pre: number[] = tx.meta?.preBalances ?? []
  const post: number[] = tx.meta?.postBalances ?? []
  const keys = tx.transaction.message.accountKeys
  const out: ParsedRow[] = []
  for (let i = 0; i < keys.length; i++) {
    const a = pre[i]
    const b = post[i]
    if (a === undefined || b === undefined || a === b) continue
    out.push({
      kind: 'balance_change',
      signature,
      address: keys[i].pubkey,
      slot: tx.slot,
      pre: BigInt(a),
      post: BigInt(b),
      delta: BigInt(b) - BigInt(a),
    })
  }
  return out
}
