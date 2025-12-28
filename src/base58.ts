// no deps on purpose. classic bitcoin-style base58: treat the input as a big number and
// convert base, digit by digit. O(n^2) but n is 32-64 bytes for keys/sigs, and ix data
// is rarely more than a few hundred.
const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
const INDEX = new Int8Array(128).fill(-1)
for (let i = 0; i < ALPHABET.length; i++) INDEX[ALPHABET.charCodeAt(i)] = i

export function decode(s: string): Uint8Array {
  let zeros = 0
  while (zeros < s.length && s[zeros] === '1') zeros++
  // each base58 digit is log(58)/log(256) ~= 0.732 bytes
  const size = (((s.length - zeros) * 733) / 1000 + 1) >>> 0
  const b256 = new Uint8Array(size)
  let length = 0
  for (let i = zeros; i < s.length; i++) {
    const c = s.charCodeAt(i)
    let carry = c < 128 ? INDEX[c]! : -1
    if (carry < 0) throw new Error(`invalid base58 char '${s[i]}'`)
    let j = 0
    for (let k = size - 1; (carry !== 0 || j < length) && k >= 0; k--, j++) {
      carry += 58 * b256[k]!
      b256[k] = carry & 0xff
      carry >>= 8
    }
    length = j
  }
  let start = size - length
  while (start < size && b256[start] === 0) start++
  const out = new Uint8Array(zeros + size - start)
  out.set(b256.subarray(start), zeros)
  return out
}

export function encode(bytes: Uint8Array): string {
  let zeros = 0
  while (zeros < bytes.length && bytes[zeros] === 0) zeros++
  // log(256)/log(58) ~= 1.366
  const size = (((bytes.length - zeros) * 138) / 100 + 1) >>> 0
  const b58 = new Uint8Array(size)
  let length = 0
  for (let i = zeros; i < bytes.length; i++) {
    let carry = bytes[i]!
    let j = 0
    for (let k = size - 1; (carry !== 0 || j < length) && k >= 0; k--, j++) {
      carry += 256 * b58[k]!
      b58[k] = carry % 58
      carry = (carry / 58) | 0
    }
    length = j
  }
  let start = size - length
  while (start < size && b58[start] === 0) start++
  let out = '1'.repeat(zeros)
  for (let i = start; i < size; i++) out += ALPHABET[b58[i]!]
  return out
}
