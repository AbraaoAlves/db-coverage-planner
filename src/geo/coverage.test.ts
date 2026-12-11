import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildCoverage, populationWithin } from './coverage'
import { SITES } from './sites'
import { decodeTracts } from './tracts'

const KM_PER_MILE = 1.609344
const bytes = readFileSync(join(import.meta.dirname, '../../public/data/tracts.bin'))
const tracts = decodeTracts(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
const usMetros = SITES.filter((site) => site.country === 'US')
const dallas = SITES.filter((site) => site.id === 'dallas')

function reachInMiles(sites: typeof SITES, miles: number[]): number[] {
  const coverage = buildCoverage(tracts, sites)
  return miles.map((mi) => populationWithin(coverage, mi * KM_PER_MILE))
}

describe('population within reach of the nearest selected metro', () => {
  it('matches an independent count for the 26 US metros', () => {
    expect(usMetros).toHaveLength(26)
    expect(reachInMiles(usMetros, [50, 100, 150])).toEqual([138_682_751, 187_445_344, 230_208_119])
  })

  it('matches an independent count for Dallas alone', () => {
    expect(reachInMiles(dallas, [50, 100, 150])).toEqual([7_519_615, 9_086_915, 10_802_633])
  })

  it('reaches nobody when no metro is selected', () => {
    const coverage = buildCoverage(tracts, [])
    expect(coverage.totalPop).toBe(331_449_281)
    expect(populationWithin(coverage, 300 * KM_PER_MILE)).toBe(0)
  })
})
