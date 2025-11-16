export type IxCtx = {
  signature: string
  slot: number
  // "3" for outer ix 3, "3.1" for the second inner ix under it
  path: string
  tx: any
}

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

export type ParsedRow = SystemTransferRow | TokenTransferRow | BalanceChangeRow

export interface Parser {
  name: string
  programIds: string[]
  parse(ix: any, ctx: IxCtx): ParsedRow[]
}
