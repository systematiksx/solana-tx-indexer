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
  tx.transaction.message.instructions.forEach((ix: any, i: number) => run(ix, `${i}`))
  for (const group of tx.meta?.innerInstructions ?? []) {
    group.instructions.forEach((ix: any, j: number) => run(ix, `${group.index}.${j}`))
  }
  return rows
}
