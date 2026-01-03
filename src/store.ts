import { eq, sql, type Column } from 'drizzle-orm'
import { db } from './db/client.ts'
import {
  balanceChanges,
  signatures,
  stakeOps,
  systemTransfers,
  tokenTransfers,
  transactions,
} from './db/schema.ts'
import type {
  BalanceChangeRow,
  ParsedRow,
  StakeOpRow,
  SystemTransferRow,
  TokenTransferRow,
} from './parsers/types.ts'

export type Db = typeof db
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

export async function saveRows(t: Db | Tx, rows: ParsedRow[]) {
  const sys: SystemTransferRow[] = []
  const tok: TokenTransferRow[] = []
  const bal: BalanceChangeRow[] = []
  const stake: StakeOpRow[] = []
  for (const r of rows) {
    if (r.kind === 'system_transfer') sys.push(r)
    else if (r.kind === 'token_transfer') tok.push(r)
    else if (r.kind === 'balance_change') bal.push(r)
    else if (r.kind === 'stake_op') stake.push(r)
  }
  if (sys.length) await t.insert(systemTransfers).values(sys).onConflictDoNothing()
  if (tok.length) await t.insert(tokenTransfers).values(tok).onConflictDoNothing()
  if (bal.length) await t.insert(balanceChanges).values(bal).onConflictDoNothing()
  if (stake.length) await t.insert(stakeOps).values(stake).onConflictDoNothing()
}

// for upserts: finalized wins, never go back to confirmed
export const maxCommitment = (col: Column) =>
  sql`case when ${col} = 'finalized' or excluded.commitment = 'finalized' then 'finalized' else 'confirmed' end`

export async function dropSig(t: Db | Tx, sig: string) {
  for (const tbl of [systemTransfers, tokenTransfers, balanceChanges, stakeOps]) {
    await t.delete(tbl).where(eq(tbl.signature, sig))
  }
  await t.delete(transactions).where(eq(transactions.signature, sig))
  await t
    .update(signatures)
    .set({ status: 'dropped', updatedAt: new Date() })
    .where(eq(signatures.signature, sig))
}
