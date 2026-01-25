// just the bits of the json-rpc responses we actually read. encoding: 'json'

export type CompiledIx = {
  programIdIndex: number
  accounts: number[]
  data: string // base58
  stackHeight?: number | null
}

export type TokenBalance = {
  accountIndex: number
  mint: string
  owner?: string
  programId?: string
  uiTokenAmount: { amount: string; decimals: number }
}

export type TxMeta = {
  err: unknown
  fee: number
  // string when > 2^53, see keepBigInts in rpc.ts
  preBalances: (number | string)[]
  postBalances: (number | string)[]
  preTokenBalances?: TokenBalance[]
  postTokenBalances?: TokenBalance[]
  innerInstructions?: { index: number; instructions: CompiledIx[] }[] | null
  loadedAddresses?: { writable: string[]; readonly: string[] }
  logMessages?: string[] | null
  computeUnitsConsumed?: number
}

export type TxJson = {
  slot: number
  blockTime: number | null
  version?: 'legacy' | 0
  meta: TxMeta | null
  transaction: {
    signatures: string[]
    message: {
      accountKeys: string[]
      header: {
        numRequiredSignatures: number
        numReadonlySignedAccounts: number
        numReadonlyUnsignedAccounts: number
      }
      instructions: CompiledIx[]
      recentBlockhash: string
      addressTableLookups?: unknown[]
    }
  }
}
