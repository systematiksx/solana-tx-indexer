import type { NormalizedTx, RawIx } from './normalize.ts'

export type SystemTransferRow = {
  kind: 'system_transfer'
  signature: string
  ix: string
  slot: number
  op: string
  source: string
  destination: string
  lamports: bigint
}

export type TokenTransferRow = {
  kind: 'token_transfer'
  signature: string
  ix: string
  slot: number
  op: string
  mint: string | null
  source: string | null
  destination: string | null
  authority: string | null
  amount: string
  decimals: number | null
}

export type BalanceChangeRow = {
  kind: 'balance_change'
  signature: string
  address: string
  slot: number
  pre: bigint
  post: bigint
  delta: bigint
}

export type StakeOpRow = {
  kind: 'stake_op'
  signature: string
  ix: string
  slot: number
  op: string
  stakeAccount: string
  voteAccount: string | null
  authority: string | null
  destination: string | null
  lamports: bigint | null
}

export type ParsedRow = SystemTransferRow | TokenTransferRow | BalanceChangeRow | StakeOpRow

export interface Parser {
  name: string
  programIds: string[]
  parse(ix: RawIx, tx: NormalizedTx): ParsedRow[]
}
