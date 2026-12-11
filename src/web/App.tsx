import { useEffect, useId, useRef, useState } from 'react'
import { type Coverage, populationWithin } from '../geo/coverage'
import { estimateRttMs, KM_PER_MILE } from '../geo/distance'
import { SITES } from '../geo/sites'
import type { CoverageReply, CoverageRequest } from './coverage.worker'

const TRACTS_URL = `${import.meta.env.BASE_URL}data/tracts.bin`
const RTT_FORMULA =
  'RTT ≈ 2 × distance × 1.5 route factor ÷ 200 km/ms (light in fiber); excludes equipment, queuing and last mile.'

function useCoverage(siteIds: readonly string[]) {
  const [coverage, setCoverage] = useState<Coverage>()
  const [error, setError] = useState<string>()
  const worker = useRef<Worker>(undefined)
  const latestRequest = useRef(0)

  useEffect(() => {
    const coverageWorker = new Worker(new URL('./coverage.worker.ts', import.meta.url), { type: 'module' })
    coverageWorker.addEventListener('message', ({ data }: MessageEvent<CoverageReply>) => {
      if (data.kind === 'error') setError(data.message)
      else if (data.requestId === latestRequest.current) setCoverage(data.coverage)
    })
    const load: CoverageRequest = { kind: 'load', url: TRACTS_URL }
    coverageWorker.postMessage(load)
    worker.current = coverageWorker
    return () => coverageWorker.terminate()
  }, [])

  useEffect(() => {
    latestRequest.current += 1
    const select: CoverageRequest = { kind: 'select', requestId: latestRequest.current, siteIds }
    worker.current?.postMessage(select)
  }, [siteIds])

  return { coverage, error }
}

function SiteList({ selectedIds, onToggle }: { selectedIds: readonly string[]; onToggle: (id: string) => void }) {
  return (
    <fieldset>
      <legend>Data center metros</legend>
      {SITES.map((site) => (
        <label key={site.id}>
          <input type="checkbox" checked={selectedIds.includes(site.id)} onChange={() => onToggle(site.id)} />
          {site.name}
        </label>
      ))}
    </fieldset>
  )
}

function RadiusSlider({ radiusMi, onChange }: { radiusMi: number; onChange: (miles: number) => void }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id}>Radius (miles)</label>
      <input
        id={id}
        type="range"
        min={25}
        max={300}
        step={5}
        value={radiusMi}
        onChange={(event) => onChange(event.target.valueAsNumber)}
      />
    </div>
  )
}

function ReachSummary({ coverage, radiusMi }: { coverage: Coverage; radiusMi: number }) {
  const radiusKm = radiusMi * KM_PER_MILE
  const people = populationWithin(coverage, radiusKm)
  const share = ((100 * people) / coverage.totalPop).toFixed(1)
  return (
    <section>
      <p data-testid="reach-summary" data-population={people}>
        {people.toLocaleString('en-US')} people ({share}%) within {radiusMi} mi ≈{' '}
        <span title={RTT_FORMULA}>{estimateRttMs(radiusKm).toFixed(1)} ms RTT</span>
      </p>
      <p className="muted">Metro centroids, not facility addresses, so facility-level coverage is higher.</p>
    </section>
  )
}

export function App() {
  const [selectedIds, setSelectedIds] = useState<readonly string[]>(['dallas'])
  const [radiusMi, setRadiusMi] = useState(100)
  const { coverage, error } = useCoverage(selectedIds)

  function toggleSite(id: string) {
    setSelectedIds((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]))
  }

  return (
    <main data-ready={coverage !== undefined}>
      <h1>Coverage Planner</h1>
      <SiteList selectedIds={selectedIds} onToggle={toggleSite} />
      <RadiusSlider radiusMi={radiusMi} onChange={setRadiusMi} />
      {error && <p role="alert">{error}</p>}
      {coverage ? <ReachSummary coverage={coverage} radiusMi={radiusMi} /> : <p>Loading population data…</p>}
    </main>
  )
}
