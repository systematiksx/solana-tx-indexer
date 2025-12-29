import { encode } from '../base58.ts'

// little-endian cursor over instruction data. throws RangeError if the data is short,
// parsers let that bubble and parseTx drops the ix
export class Reader {
  private view: DataView
  private bytes: Uint8Array
  off = 0

  constructor(bytes: Uint8Array) {
    this.bytes = bytes
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  }

  get remaining() {
    return this.bytes.length - this.off
  }

  u8() {
    const v = this.view.getUint8(this.off)
    this.off += 1
    return v
  }

  u32() {
    const v = this.view.getUint32(this.off, true)
    this.off += 4
    return v
  }

  u64() {
    const v = this.view.getBigUint64(this.off, true)
    this.off += 8
    return v
  }

  pubkey() {
    if (this.remaining < 32) throw new RangeError('short read: pubkey')
    const v = encode(this.bytes.subarray(this.off, this.off + 32))
    this.off += 32
    return v
  }

  // bincode string: u64 len + utf8
  str() {
    const len = Number(this.u64())
    if (this.remaining < len) throw new RangeError('short read: str')
    const v = new TextDecoder().decode(this.bytes.subarray(this.off, this.off + len))
    this.off += len
    return v
  }
}
