import { useId, useMemo, useState } from 'react'
import { type Coverage, populationWithin } from '../geo/coverage'
import { estimateRttMs, KM_PER_MILE } from '../geo/distance'
import { type Office, recommendPlacement } from '../geo/placement'
import { SITES } from '../geo/sites'
import { CoverageMap } from './CoverageMap'
import { SAMPLE_CUSTOMER_OFFICES } from './sampleCustomer'
import './styles.css'
import { useCoverage } from './useCoverage'

const RTT_FORMULA =
  'RTT ≈ 2 × distance × 1.5 route factor ÷ 200 km/ms (light in fiber); excludes equipment, queuing and last mile.'

const US_SITE_IDS = SITES.filter((site) => site.country === 'US').map((site) => site.id)
const DR_MIN_SEPARATION_KM = 250 * KM_PER_MILE

type SiteListProps = {
  selectedIds: readonly string[]
  onToggle: (id: string) => void
  onSelectAllUs: () => void
  onClear: () => void
}

function SiteList({ selectedIds, onToggle, onSelectAllUs, onClear }: SiteListProps) {
  return (
    <fieldset className="sites">
      <legend>Data center metros</legend>
      <div className="site-actions">
        <button type="button" onClick={onSelectAllUs}>
          All US
        </button>
        <button type="button" onClick={onClear}>
          Clear
        </button>
      </div>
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
    <div className="radius">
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
      <p className="reach" data-testid="reach-summary" data-population={people}>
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
  const { coverage, positions, error } = useCoverage(selectedIds)
  const [offices, setOffices] = useState<readonly Office[]>([])
  const placement = useMemo(() => recommendPlacement(offices, SITES, DR_MIN_SEPARATION_KM), [offices])

  function toggleSite(id: string) {
    setSelectedIds((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]))
  }

  return (
    <main className="planner" data-ready={coverage !== undefined}>
      <aside className="panel">
        <h1>Coverage Planner</h1>
        <SiteList
          selectedIds={selectedIds}
          onToggle={toggleSite}
          onSelectAllUs={() => setSelectedIds(US_SITE_IDS)}
          onClear={() => setSelectedIds([])}
        />
        <RadiusSlider radiusMi={radiusMi} onChange={setRadiusMi} />
        {error && <p role="alert">{error}</p>}
        {coverage ? <ReachSummary coverage={coverage} radiusMi={radiusMi} /> : <p>Loading population data…</p>}
        <section className="customer">
          <h2>Customer offices</h2>
          <button type="button" onClick={() => setOffices(SAMPLE_CUSTOMER_OFFICES)}>
            Load sample customer
          </button>
        </section>
        <footer>
          Unofficial prototype. Data: U.S. Census Bureau 2020 centers of population; data center metros at metro
          level.
        </footer>
      </aside>
      <div className="map">
        <CoverageMap
          positions={positions}
          coverage={coverage}
          radiusKm={radiusMi * KM_PER_MILE}
          selectedIds={selectedIds}
          onToggle={toggleSite}
          offices={offices}
          placement={placement}
        />
      </div>
    </main>
  )
}
