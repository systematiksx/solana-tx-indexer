import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { decode, encode } from '../src/base58.ts'
import { parseTx } from '../src/parsers/index.ts'
import { normalize } from '../src/parsers/normalize.ts'
import type { TokenTransferRow } from '../src/parsers/types.ts'

const load = (name: string, sig: string) =>
  normalize(JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8')), sig)

const tokenRows = (rows: ReturnType<typeof parseTx>) =>
  rows.filter((r): r is TokenTransferRow => r.kind === 'token_transfer')

const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const PYUSD = '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo'

describe('token parser', () => {
  it('legacy transferChecked', () => {
    const tx = load('transfer-checked-legacy', 'legacy')
    const rows = tokenRows(parseTx(tx))
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ op: 'transferChecked', mint: PYUSD, amount: '36830000', decimals: 6, ix: '4' })
  })

  // v0 with lookup tables, plain `transfer` legs need the mint from token balances
  it('v0 swap with inner transfers', () => {
    const tx = load('swap-v0', 'swap')
    const rows = tokenRows(parseTx(tx))
    expect(rows.map((r) => [r.ix, r.op, r.mint, r.amount])).toEqual([
      ['2.1', 'transfer', USDC, '46320141'],
      ['2.2', 'transferChecked', PYUSD, '46316466'],
    ])
    expect(rows.every((r) => r.decimals === 6)).toBe(true)
  })
})

describe('base58', () => {
  it('roundtrips keys and leading zeros', () => {
    for (const k of [USDC, PYUSD, '11111111111111111111111111111111', '1112']) {
      expect(encode(decode(k))).toBe(k)
    }
    expect(decode('11111111111111111111111111111111')).toEqual(new Uint8Array(32))
  })
})
