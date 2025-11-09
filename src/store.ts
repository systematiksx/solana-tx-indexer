import { db } from './db/client.ts'
import { systemTransfers, tokenTransfers } from './db/schema.ts'
import type { ParsedRow, SystemTransferRow, TokenTransferRow } from './parsers/types.ts'

export async function saveRows(rows: ParsedRow[]) {
  const sys: SystemTransferRow[] = []
  const tok: TokenTransferRow[] = []
  for (const r of rows) {
    if (r.kind === 'system_transfer') sys.push(r)
    else if (r.kind === 'token_transfer') tok.push(r)
  }
  if (sys.length) await db.insert(systemTransfers).values(sys).onConflictDoNothing()
  if (tok.length) await db.insert(tokenTransfers).values(tok).onConflictDoNothing()
}
