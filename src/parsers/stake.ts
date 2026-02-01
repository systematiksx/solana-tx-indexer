import type { NormalizedTx, RawIx } from './normalize.ts'
import { Reader } from './reader.ts'
import type { Parser, ParsedRow, StakeOpRow } from './types.ts'

// u32 tag like the system program
const INITIALIZE = 0
const DELEGATE = 2
const SPLIT = 3
const WITHDRAW = 4
const DEACTIVATE = 5
const MERGE = 7
// TODO authorize (1), set lockup (6), the *WithSeed / *Checked variants, redelegate...
// half done is fine for now, nothing I watch does those

export const stakeParser: Parser = {
  name: 'stake',
  programIds: ['Stake11111111111111111111111111111111111111'],
  parse(ix: RawIx, tx: NormalizedTx): ParsedRow[] {
    const r = new Reader(ix.data)
    const tag = r.u32()
    const a = ix.accounts
    const row = (op: string, f: Partial<Omit<StakeOpRow, 'kind'>>): ParsedRow[] => [
      {
        kind: 'stake_op',
        signature: tx.signature,
        ix: ix.path,
        slot: tx.slot,
        op,
        stakeAccount: a[0]!,
        voteAccount: null,
        authority: null,
        destination: null,
        lamports: null,
        ...f,
      },
    ]
    switch (tag) {
      case INITIALIZE: {
        const staker = r.pubkey()
        r.pubkey() // withdrawer
        return row('initialize', { authority: staker })
      }
      case DELEGATE:
        // stake, vote, clock, stake history, config, authority
        return row('delegate', { voteAccount: a[1] ?? null, authority: a[5] ?? null })
      case SPLIT:
        return row('split', { lamports: r.u64(), destination: a[1] ?? null, authority: a[2] ?? null })
      case WITHDRAW:
        // stake, to, clock, stake history, withdraw authority
        return row('withdraw', { lamports: r.u64(), destination: a[1] ?? null, authority: a[4] ?? null })
      case DEACTIVATE:
        return row('deactivate', { authority: a[2] ?? null })
      case MERGE:
        // destination, source, clock, stake history, authority. source gets drained into destination
        return row('merge', { stakeAccount: a[1]!, destination: a[0] ?? null, authority: a[4] ?? null })
      // case 1: {
      //   const newAuth = r.pubkey()
      //   const which = r.u32() // 0 staker, 1 withdrawer
      //   return row(which ? 'authorizeWithdrawer' : 'authorizeStaker', { authority: newAuth })
      // }
      default:
        return []
    }
  },
}
