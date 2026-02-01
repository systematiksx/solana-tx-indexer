import type { NormalizedTx, RawIx } from './normalize.ts'
import { Reader } from './reader.ts'
import type { Parser, ParsedRow, TokenTransferRow } from './types.ts'

// spl-token: u8 tag. token-2022 shares tags 0..25, extensions live above that
const TRANSFER = 3
const MINT_TO = 7
const BURN = 8
const TRANSFER_CHECKED = 12
const MINT_TO_CHECKED = 14
const BURN_CHECKED = 15
// token-2022 transfer-fee extension: [26, 1, amount u64, decimals u8, fee u64]
const TRANSFER_FEE_EXTENSION = 26
const TRANSFER_CHECKED_WITH_FEE = 1
const TOKEN_2022 = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'

// plain Transfer has no mint in its accounts, look it up from the token balances
function mintOf(tx: NormalizedTx, tokenAccount: string | undefined) {
  if (!tokenAccount) return null
  const idx = tx.accountKeys.indexOf(tokenAccount)
  if (idx < 0) return null
  const bal =
    tx.postTokenBalances.find((b) => b.accountIndex === idx) ??
    tx.preTokenBalances.find((b) => b.accountIndex === idx)
  return bal ? { mint: bal.mint, decimals: bal.uiTokenAmount.decimals } : null
}

export const tokenParser: Parser = {
  name: 'spl-token',
  programIds: [
    'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
    TOKEN_2022, // same base layout
  ],
  parse(ix: RawIx, tx: NormalizedTx): ParsedRow[] {
    const r = new Reader(ix.data)
    const tag = r.u8()
    const a = ix.accounts
    const row = (op: string, f: Omit<TokenTransferRow, 'kind' | 'signature' | 'ix' | 'slot' | 'op'>): ParsedRow[] => [
      { kind: 'token_transfer', signature: tx.signature, ix: ix.path, slot: tx.slot, op, ...f },
    ]
    switch (tag) {
      case TRANSFER: {
        const amount = r.u64()
        const m = mintOf(tx, a[0]) ?? mintOf(tx, a[1])
        return row('transfer', {
          mint: m?.mint ?? null,
          source: a[0] ?? null,
          destination: a[1] ?? null,
          authority: a[2] ?? null,
          amount: amount.toString(),
          decimals: m?.decimals ?? null,
        })
      }
      case TRANSFER_CHECKED: {
        const amount = r.u64()
        const decimals = r.u8()
        return row('transferChecked', {
          mint: a[1] ?? null,
          source: a[0] ?? null,
          destination: a[2] ?? null,
          authority: a[3] ?? null,
          amount: amount.toString(),
          decimals,
        })
      }
      case MINT_TO:
      case MINT_TO_CHECKED: {
        const amount = r.u64()
        const decimals = tag === MINT_TO_CHECKED ? r.u8() : (mintOf(tx, a[1])?.decimals ?? null)
        return row(tag === MINT_TO ? 'mintTo' : 'mintToChecked', {
          mint: a[0] ?? null,
          source: null,
          destination: a[1] ?? null,
          authority: a[2] ?? null,
          amount: amount.toString(),
          decimals,
        })
      }
      case BURN:
      case BURN_CHECKED: {
        const amount = r.u64()
        const decimals = tag === BURN_CHECKED ? r.u8() : (mintOf(tx, a[0])?.decimals ?? null)
        return row(tag === BURN ? 'burn' : 'burnChecked', {
          mint: a[1] ?? null,
          source: a[0] ?? null,
          destination: null,
          authority: a[2] ?? null,
          amount: amount.toString(),
          decimals,
        })
      }
      case TRANSFER_FEE_EXTENSION: {
        if (ix.programId !== TOKEN_2022 || r.u8() !== TRANSFER_CHECKED_WITH_FEE) return []
        const amount = r.u64()
        const decimals = r.u8()
        // fee is withheld in the destination account, amount is what left the source
        // TODO keep the fee somewhere
        r.u64()
        return row('transferCheckedWithFee', {
          mint: a[1] ?? null,
          source: a[0] ?? null,
          destination: a[2] ?? null,
          authority: a[3] ?? null,
          amount: amount.toString(),
          decimals,
        })
      }
      default:
        return []
    }
  },
}
