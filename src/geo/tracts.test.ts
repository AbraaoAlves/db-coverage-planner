import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { decodeTracts } from './tracts'

function readCommittedFile(): ArrayBuffer {
  const bytes = readFileSync(join(import.meta.dirname, '../../public/data/tracts.bin'))
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
}

function extent(values: Float32Array): [number, number] {
  return [values.reduce((a, b) => Math.min(a, b)), values.reduce((a, b) => Math.max(a, b))]
}

describe('committed tract file', () => {
  it('holds every 2020 census tract of the 50 states and DC', () => {
    const tracts = decodeTracts(readCommittedFile())

    expect(tracts.pop.length).toBe(84_414)
    expect(tracts.pop.reduce((sum, people) => sum + people, 0)).toBe(331_449_281)

    const [westmost, eastmost] = extent(tracts.lon)
    const [southmost, northmost] = extent(tracts.lat)
    expect(westmost).toBeGreaterThanOrEqual(-180)
    expect(eastmost).toBeLessThanOrEqual(-66)
    expect(southmost).toBeGreaterThanOrEqual(18)
    expect(northmost).toBeLessThanOrEqual(72)
  })

  it('rejects a corrupted or truncated file', () => {
    const corrupted = new Uint8Array(readCommittedFile())
    corrupted[0] ^= 0xff
    expect(() => decodeTracts(corrupted.buffer)).toThrow(/not a tract file/)

    const truncated = readCommittedFile().slice(0, -4)
    expect(() => decodeTracts(truncated)).toThrow(/truncated/)
  })
})
