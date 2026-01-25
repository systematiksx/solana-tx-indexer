import { decode } from '../base58.ts'
import type { CompiledIx, TokenBalance, TxJson } from '../rpc-types.ts'

export type RawIx = {
  // "3" = outer ix 3, "3.1" = second inner ix of outer ix 3
  path: string
  programId: string
  accounts: string[]
  data: Uint8Array
}

export type NormalizedTx = {
  signature: string
  slot: number
  blockTime: number | null
  version: 'legacy' | 0
  err: unknown
  fee: number
  accountKeys: string[]
  // outer + inner, flattened in execution order
  instructions: RawIx[]
  preBalances: (number | string)[]
  postBalances: (number | string)[]
  preTokenBalances: TokenBalance[]
  postTokenBalances: TokenBalance[]
  computeUnits: number | null
}

export function normalize(raw: TxJson, signature: string): NormalizedTx {
  const msg = raw.transaction.message
  const meta = raw.meta
  // v0: indexes past the static keys point into the lookup tables. the rpc resolves them
  // for us in meta.loadedAddresses, order is static ++ writable ++ readonly
  const loaded = meta?.loadedAddresses
  const keys = loaded ? [...msg.accountKeys, ...loaded.writable, ...loaded.readonly] : msg.accountKeys

  const key = (i: number) => {
    const k = keys[i]
    if (k === undefined) throw new Error(`account index ${i} out of range (${keys.length} keys)`)
    return k
  }
  const toIx = (ix: CompiledIx, path: string): RawIx => ({
    path,
    programId: key(ix.programIdIndex),
    accounts: ix.accounts.map(key),
    data: decode(ix.data),
  })

  const inner = new Map<number, CompiledIx[]>()
  for (const g of meta?.innerInstructions ?? []) inner.set(g.index, g.instructions)

  const instructions: RawIx[] = []
  msg.instructions.forEach((ix, i) => {
    instructions.push(toIx(ix, `${i}`))
    inner.get(i)?.forEach((iix, j) => instructions.push(toIx(iix, `${i}.${j}`)))
  })

  return {
    signature,
    slot: raw.slot,
    blockTime: raw.blockTime,
    version: raw.version ?? 'legacy',
    err: meta?.err ?? null,
    fee: meta?.fee ?? 0,
    accountKeys: keys,
    instructions,
    preBalances: meta?.preBalances ?? [],
    postBalances: meta?.postBalances ?? [],
    preTokenBalances: meta?.preTokenBalances ?? [],
    postTokenBalances: meta?.postTokenBalances ?? [],
    computeUnits: meta?.computeUnitsConsumed ?? null,
  }
}
