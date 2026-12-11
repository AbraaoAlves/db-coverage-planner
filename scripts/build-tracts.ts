import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { decodeTracts, encodeTracts } from '../src/geo/tracts'

const SOURCE_URL = 'https://www2.census.gov/geo/docs/reference/cenpop2020/tract/CenPop2020_Mean_TR.txt'
const SOURCE_SHA256 = '137d5b7bc8139a385c2022f54a9aca00ea56bc5ad81c936cf8134e977d50d2c5'
const EXPECTED_HEADER = 'STATEFP,COUNTYFP,TRACTCE,POPULATION,LATITUDE,LONGITUDE'
const LAST_STATE_FIPS = 56 // Wyoming; higher codes are territories such as Puerto Rico (72)

const cachePath = join(tmpdir(), 'cenpop2020-tracts', 'CenPop2020_Mean_TR.txt')
const outputDir = join(import.meta.dirname, '..', 'public', 'data')

function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex')
}

async function download(): Promise<Uint8Array> {
  const response = await fetch(SOURCE_URL)
  if (!response.ok) {
    throw new Error(`Download failed: ${response.status} ${response.statusText} for ${SOURCE_URL}`)
  }
  return new Uint8Array(await response.arrayBuffer())
}

function verified(bytes: Uint8Array, origin: string): Uint8Array {
  const actual = sha256(bytes)
  if (actual !== SOURCE_SHA256) {
    throw new Error(`Checksum mismatch for ${origin}: expected ${SOURCE_SHA256}, got ${actual}`)
  }
  return bytes
}

async function loadSource(): Promise<Uint8Array> {
  const cached = await readFile(cachePath).catch(() => undefined)
  if (cached) return verified(cached, `cached file ${cachePath}`)
  const bytes = verified(await download(), SOURCE_URL)
  await mkdir(dirname(cachePath), { recursive: true })
  await writeFile(cachePath, bytes)
  return bytes
}

function parseNumber(text: string, line: number): number {
  const value = Number(text)
  if (!Number.isFinite(value)) {
    throw new Error(`Line ${line}: "${text}" is not a number`)
  }
  return value
}

function parseStateTracts(bytes: Uint8Array) {
  const lines = new TextDecoder('utf-8').decode(bytes).split(/\r?\n/)
  if (lines[0] !== EXPECTED_HEADER) {
    throw new Error(`Unexpected header: "${lines[0]}"`)
  }
  const lon: number[] = []
  const lat: number[] = []
  const pop: number[] = []
  lines.slice(1).forEach((row, index) => {
    if (row === '') return
    const line = index + 2
    const fields = row.split(',')
    if (fields.length !== 6) {
      throw new Error(`Line ${line}: expected 6 fields, got ${fields.length}`)
    }
    const [stateFips, , , population, latitude, longitude] = fields
    if (parseNumber(stateFips, line) > LAST_STATE_FIPS) return
    pop.push(parseNumber(population, line))
    lat.push(parseNumber(latitude, line))
    lon.push(parseNumber(longitude, line))
  })
  return { lon: Float32Array.from(lon), lat: Float32Array.from(lat), pop: Uint32Array.from(pop) }
}

const tracts = parseStateTracts(await loadSource())
const encoded = encodeTracts(tracts)
const rows = decodeTracts(encoded).pop.length
const totalPopulation = tracts.pop.reduce((sum, people) => sum + people, 0)

await mkdir(outputDir, { recursive: true })
await writeFile(join(outputDir, 'tracts.bin'), new Uint8Array(encoded))
const manifest = { source: SOURCE_URL, sha256: SOURCE_SHA256, rows, totalPopulation }
await writeFile(join(outputDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)

process.stdout.write(`Wrote ${rows} tracts, ${totalPopulation} people, to public/data\n`)
