import { type Coverage, buildCoverage } from '../geo/coverage'
import { SITES } from '../geo/sites'
import { type Tracts, decodeTracts } from '../geo/tracts'

export type CoverageRequest =
  | { kind: 'load'; url: string }
  | { kind: 'select'; requestId: number; siteIds: readonly string[] }

export type CoverageReply =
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
    tracts.catch(replyWithError)
  } else {
    computeCoverage(request).catch(replyWithError)
  }
})
