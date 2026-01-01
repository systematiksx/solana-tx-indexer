import { log } from '../log.ts'
import type { NormalizedTx } from './normalize.ts'
import { stakeParser } from './stake.ts'
import { systemParser } from './system.ts'
import { tokenParser } from './token.ts'
import type { ParsedRow, Parser } from './types.ts'

const parsers: Parser[] = [systemParser, tokenParser, stakeParser]

const byProgram = new Map<string, Parser>()
for (const p of parsers) for (const id of p.programIds) byProgram.set(id, p)

export function parseTx(tx: NormalizedTx): ParsedRow[] {
  const rows: ParsedRow[] = []
  // a failed tx still pays the fee but none of its instructions happened
  if (!tx.err) {
    for (const ix of tx.instructions) {
      const parser = byProgram.get(ix.programId)
      if (!parser) continue
      try {
        rows.push(...parser.parse(ix, tx))
      } catch (e) {
        // malformed/short data shouldn't take the whole tx down
        log.warn('parse failed', { parser: parser.name, sig: tx.signature, ix: ix.path, err: (e as Error).message })
      }
    }
  }
  rows.push(...balanceDiffs(tx))
  return rows
}

function balanceDiffs(tx: NormalizedTx): ParsedRow[] {
  const out: ParsedRow[] = []
  for (let i = 0; i < tx.accountKeys.length; i++) {
    const a = tx.preBalances[i]
    const b = tx.postBalances[i]
    if (a === undefined || b === undefined || a === b) continue
    out.push({
      kind: 'balance_change',
      signature: tx.signature,
      address: tx.accountKeys[i]!,
      slot: tx.slot,
      pre: BigInt(a),
      post: BigInt(b),
      delta: BigInt(b) - BigInt(a),
    })
  }
  return out
}
