import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import Fastify, { type FastifyInstance } from 'fastify'
import postgres from 'postgres'
import { KM_PER_MILE } from '../src/geo/distance'
import { SITES } from '../src/geo/sites'
import { decodeTracts } from '../src/geo/tracts'

type Sql = postgres.Sql
type CoverageQuery = { sites: string; radiusMi: number }

const TRACTS_FILE = join(import.meta.dirname, '../public/data/tracts.bin')
const METRES_PER_MILE = KM_PER_MILE * 1000

/** Creates the schema and loads every tract and metro, each table in one round trip. */
export async function prepareDatabase(sql: Sql): Promise<void> {
  const bytes = await readFile(TRACTS_FILE)
  const tracts = decodeTracts(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
  await sql.unsafe(`
    SET client_min_messages = warning;
    CREATE EXTENSION IF NOT EXISTS postgis;
    DROP TABLE IF EXISTS tracts, sites;
    CREATE TABLE tracts (id int PRIMARY KEY, pop int NOT NULL, geog geography(Point, 4326) NOT NULL);
    CREATE TABLE sites (id text PRIMARY KEY, name text NOT NULL, geog geography(Point, 4326) NOT NULL);
  `)
  await sql`
    INSERT INTO tracts (id, pop, geog)
    SELECT row - 1, pop, ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography
    FROM unnest(${Array.from(tracts.pop)}::int[], ${Array.from(tracts.lon)}::float8[], ${Array.from(tracts.lat)}::float8[])
      WITH ORDINALITY AS t(pop, lon, lat, row)
  `
  await sql`
    INSERT INTO sites (id, name, geog)
    SELECT id, name, ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography
    FROM unnest(${SITES.map((s) => s.id)}::text[], ${SITES.map((s) => s.name)}::text[],
      ${SITES.map((s) => s.lon)}::float8[], ${SITES.map((s) => s.lat)}::float8[]) AS s(id, name, lon, lat)
  `
  await sql.unsafe('CREATE INDEX tracts_geog ON tracts USING gist (geog); ANALYZE tracts; ANALYZE sites;')
}

/**
 * Population whose tract centroid lies within the radius of any selected metro, on a sphere like the browser's haversine.
 * The join drives the GiST index once per metro; the same filter written as EXISTS is planned as a sequential scan.
 */
async function coverage(sql: Sql, siteIds: string[], radiusMi: number) {
  const [row] = await sql<{ population: number; total: number }[]>`
    SELECT
      (SELECT coalesce(sum(pop), 0) FROM tracts WHERE id IN (
        SELECT t.id FROM sites s JOIN tracts t ON ST_DWithin(t.geog, s.geog, ${radiusMi * METRES_PER_MILE}, false)
        WHERE s.id = ANY(${siteIds}::text[])
      ))::float8 AS population,
      (SELECT sum(pop) FROM tracts)::float8 AS total
  `
  return { population: row.population, share: row.population / row.total }
}

const coverageSchema = {
  querystring: {
    type: 'object',
    required: ['sites', 'radiusMi'],
    properties: {
      sites: { type: 'string', pattern: '^[a-z-]+(,[a-z-]+)*$' },
      radiusMi: { type: 'number', minimum: 0, maximum: 300 },
    },
  },
} as const

/** An unknown metro would match no rows and read as a real answer of 0 people. */
function rejectUnknownSites(siteIds: string[]) {
  const unknown = siteIds.filter((id) => !SITES.some((site) => site.id === id))
  if (unknown.length > 0) throw Object.assign(new Error(`Unknown sites: ${unknown.join(', ')}`), { statusCode: 400 })
}

export function buildApp(sql: Sql): FastifyInstance {
  const app = Fastify()
  app.get<{ Querystring: CoverageQuery }>('/api/coverage', { schema: coverageSchema }, async (request) => {
    const siteIds = request.query.sites.split(',')
    rejectUnknownSites(siteIds)
    return coverage(sql, siteIds, request.query.radiusMi)
  })
  return app
}

if (import.meta.main) {
  const sql = postgres(process.env.DATABASE_URL ?? 'postgres://coverage:coverage@localhost:5433/coverage')
  await prepareDatabase(sql)
  await buildApp(sql).listen({ port: Number(process.env.PORT ?? 3000) })
}
