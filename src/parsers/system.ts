import type { NormalizedTx, RawIx } from './normalize.ts'
import { Reader } from './reader.ts'
import type { Parser, ParsedRow } from './types.ts'

// system program ixs are bincode enums: u32 LE tag, then fields
const CREATE_ACCOUNT = 0
const TRANSFER = 2
const CREATE_ACCOUNT_WITH_SEED = 3
const TRANSFER_WITH_SEED = 11

export const systemParser: Parser = {
  name: 'system',
  programIds: ['11111111111111111111111111111111'],
  parse(ix: RawIx, tx: NormalizedTx) {
    const r = new Reader(ix.data)
    const tag = r.u32()
    const row = (op: string, source: string, destination: string, lamports: bigint): ParsedRow[] => [
      { kind: 'system_transfer', signature: tx.signature, ix: ix.path, slot: tx.slot, op, source, destination, lamports },
    ]
    const [a0, a1, a2] = ix.accounts
    switch (tag) {
      case CREATE_ACCOUNT:
        // lamports, space, owner
        return row('createAccount', a0!, a1!, r.u64())
      case TRANSFER:
        return row('transfer', a0!, a1!, r.u64())
      case CREATE_ACCOUNT_WITH_SEED: {
        r.pubkey() // base
        r.str() // seed
        return row('createAccountWithSeed', a0!, a1!, r.u64())
      }
      case TRANSFER_WITH_SEED:
        // accounts: from (derived), base, to
        return row('transferWithSeed', a0!, a2!, r.u64())
      default:
        return []
    }
  },
}
