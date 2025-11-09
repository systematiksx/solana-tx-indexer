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

export type ParsedRow = SystemTransferRow

export interface Parser {
  name: string
  programIds: string[]
  parse(ix: any, ctx: IxCtx): ParsedRow[]
}
