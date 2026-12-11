import { type Coverage, buildCoverage } from '../geo/coverage'
import { SITES } from '../geo/sites'
import { type Tracts, decodeTracts } from '../geo/tracts'

export type CoverageRequest =
  | { kind: 'load'; url: string }
  | { kind: 'select'; requestId: number; siteIds: readonly string[] }

export type CoverageReply =
  | { kind: 'positions'; positions: Float32Array<ArrayBuffer> }
  | { kind: 'coverage'; requestId: number; coverage: Coverage; buildMs: number }
  | { kind: 'error'; message: string }

let tracts: Promise<Tracts> | undefined

async function loadTracts(url: string): Promise<Tracts> {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`Could not load population data from ${url} (HTTP ${response.status})`)
  }
  return decodeTracts(await response.arrayBuffer())
}

/** Interleaved [lon, lat, lon, lat, …], the layout the map's point layers read. */
function replyWithPositions({ lon, lat }: Tracts) {
  const positions = new Float32Array(lon.length * 2)
  lon.forEach((longitude, i) => {
    positions[2 * i] = longitude
    positions[2 * i + 1] = lat[i]
  })
  const reply: CoverageReply = { kind: 'positions', positions }
  self.postMessage(reply, { transfer: [positions.buffer] })
}

async function computeCoverage({ requestId, siteIds }: { requestId: number; siteIds: readonly string[] }) {
  if (!tracts) throw new Error('Coverage was requested before the population data')
  const loaded = await tracts
  const sites = SITES.filter((site) => siteIds.includes(site.id))
  const started = performance.now()
  const coverage = buildCoverage(loaded, sites)
  const buildMs = performance.now() - started
  const reply: CoverageReply = { kind: 'coverage', requestId, coverage, buildMs }
  self.postMessage(reply, {
    transfer: [coverage.nearestKm.buffer, coverage.sortedKm.buffer, coverage.cumPop.buffer],
  })
}

function replyWithError(error: unknown) {
  const reply: CoverageReply = { kind: 'error', message: error instanceof Error ? error.message : String(error) }
  self.postMessage(reply)
}

self.addEventListener('message', (event: MessageEvent<CoverageRequest>) => {
  const request = event.data
  if (request.kind === 'load') {
    tracts = loadTracts(request.url)
    tracts.then(replyWithPositions, replyWithError)
  } else {
    computeCoverage(request).catch(replyWithError)
  }
})
