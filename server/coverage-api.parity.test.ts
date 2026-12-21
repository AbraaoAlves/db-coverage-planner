import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { FastifyInstance } from 'fastify'
import postgres from 'postgres'
import { GenericContainer, type StartedTestContainer, Wait } from 'testcontainers'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildCoverage, populationWithin } from '../src/geo/coverage'
import { KM_PER_MILE } from '../src/geo/distance'
import { SITES } from '../src/geo/sites'
import { decodeTracts } from '../src/geo/tracts'
import { buildApp, prepareDatabase } from './coverage-api'

const bytes = readFileSync(join(import.meta.dirname, '../public/data/tracts.bin'))
const tracts = decodeTracts(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))

function browserShare(siteIds: string[], radiusMi: number): number {
  const coverage = buildCoverage(tracts, SITES.filter((site) => siteIds.includes(site.id)))
  return populationWithin(coverage, radiusMi * KM_PER_MILE) / coverage.totalPop
}

let container: StartedTestContainer
let sql: postgres.Sql
let app: FastifyInstance

beforeAll(async () => {
  container = await new GenericContainer('postgis/postgis:17-3.5')
    .withEnvironment({ POSTGRES_USER: 'coverage', POSTGRES_PASSWORD: 'coverage', POSTGRES_DB: 'coverage' })
    .withExposedPorts(5432)
    .withWaitStrategy(Wait.forLogMessage(/database system is ready to accept connections/, 2))
    .start()
  sql = postgres({
    host: container.getHost(),
    port: container.getMappedPort(5432),
    user: 'coverage',
    password: 'coverage',
    database: 'coverage',
  })
  await prepareDatabase(sql)
  app = buildApp(sql)
})

afterAll(async () => {
  await app?.close()
  await sql?.end()
  await container?.stop()
})

describe('the PostGIS coverage API agrees with the browser within 0.01 percentage points', () => {
  const usMetros = SITES.filter((site) => site.country === 'US').map((site) => site.id)

  it.each([
    { name: 'the 26 US metros', siteIds: usMetros, population: 187_445_344 },
    { name: 'Dallas alone', siteIds: ['dallas'], population: 9_086_915 },
  ])('$name at 100 miles', async ({ siteIds, population }) => {
    const response = await app.inject({ url: `/api/coverage?sites=${siteIds.join(',')}&radiusMi=100` })
    expect(response.statusCode).toBe(200)
    const body = response.json<{ population: number; share: number }>()
    expect(Math.abs(body.share - browserShare(siteIds, 100)) * 100).toBeLessThanOrEqual(0.01)
    expect(body.population).toBe(population)
  })
})

it('rejects an unknown metro by name instead of counting nobody', async () => {
  const response = await app.inject({ url: '/api/coverage?sites=dallas,atlantis&radiusMi=100' })
  expect(response.statusCode).toBe(400)
  expect(response.json<{ message: string }>().message).toBe('Unknown sites: atlantis')
})
