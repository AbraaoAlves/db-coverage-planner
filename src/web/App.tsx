import { useId, useMemo, useState } from 'react'
import { type Coverage, populationWithin } from '../geo/coverage'
import { estimateRttMs, KM_PER_MILE, rttMsBetween } from '../geo/distance'
import { type Office, type Placement, recommendPlacement } from '../geo/placement'
import { SITES } from '../geo/sites'
import { CoverageMap, supportsWebGl2 } from './CoverageMap'
import { SAMPLE_CUSTOMER_OFFICES } from './sampleCustomer'
import './styles.css'
import { useCoverage } from './useCoverage'

const RTT_FORMULA =
  'RTT ≈ 2 × distance × 1.5 route factor ÷ 200 km/ms (light in fiber); excludes equipment, queuing and last mile.'

const US_SITE_IDS = SITES.filter((site) => site.country === 'US').map((site) => site.id)
const DR_MIN_SEPARATION_MI = 250
const DR_MIN_SEPARATION_KM = DR_MIN_SEPARATION_MI * KM_PER_MILE
const ADDED_OFFICE_WEIGHT = 100

type Site = (typeof SITES)[number]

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

type ReachProps = { coverage: Coverage | undefined; error: string | undefined; radiusMi: number }

function Reach({ coverage, error, radiusMi }: ReachProps) {
  if (error) {
    return (
      <p role="alert">
        Could not load the population data. Reload the page to try again. ({error})
      </p>
    )
  }
  if (!coverage) return <p>Loading population data…</p>
  return <ReachSummary coverage={coverage} radiusMi={radiusMi} />
}

function rttTo(office: Office, site: Site | undefined): string {
  return site ? `${rttMsBetween(office, site).toFixed(1)} ms` : '–'
}

function OfficesTable({ offices, placement }: { offices: readonly Office[]; placement: Placement<Site> | null }) {
  return (
    <table className="offices">
      <thead>
        <tr>
          <th>Office</th>
          <th>RTT to primary</th>
          <th>RTT to DR</th>
        </tr>
      </thead>
      <tbody>
        {offices.map((office) => (
          <tr key={`${office.lat},${office.lon}`}>
            <td>{office.name}</td>
            <td>{rttTo(office, placement?.primary.site)}</td>
            <td>{rttTo(office, placement?.dr?.site)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function DrSite({ dr }: { dr: Placement<Site>['dr'] }) {
  if (!dr) return <>no metro lies {DR_MIN_SEPARATION_MI} mi or more from the primary</>
  return (
    <>
      <strong>{dr.site.name}</strong>, {Math.round(dr.separationKm / KM_PER_MILE)} mi away ·{' '}
      {dr.meanRttMs.toFixed(1)} ms
    </>
  )
}

function PlacementSummary({ placement }: { placement: Placement<Site> }) {
  const { primary, dr } = placement
  return (
    <div
      className="placement"
      data-testid="placement"
      data-primary={primary.site.name}
      data-dr={dr?.site.name}
      data-dr-miles={dr && Math.round(dr.separationKm / KM_PER_MILE)}
    >
      <p>
        Primary: <strong>{primary.site.name}</strong> · {primary.meanRttMs.toFixed(1)} ms
      </p>
      <p>
        DR: <DrSite dr={dr} />
      </p>
      <p className="muted">
        Mean <span title={RTT_FORMULA}>RTT</span> weighted by headcount; the DR site is the best one at least{' '}
        {DR_MIN_SEPARATION_MI} mi from the primary.
      </p>
    </div>
  )
}

type CustomerOfficesProps = {
  offices: readonly Office[]
  placement: Placement<Site> | null
  mapAvailable: boolean
  onLoadSample: () => void
  onClear: () => void
}

function CustomerOffices({ offices, placement, mapAvailable, onLoadSample, onClear }: CustomerOfficesProps) {
  return (
    <section className="customer" data-testid="offices" data-office-count={offices.length}>
      <h2>Customer offices</h2>
      <div className="office-actions">
        <button type="button" onClick={onLoadSample}>
          Load sample customer
        </button>
        <button type="button" onClick={onClear}>
          Clear offices
        </button>
      </div>
      {mapAvailable && (
        <p className="muted">Click the map to add an office (weight {ADDED_OFFICE_WEIGHT}); click an office to remove it.</p>
      )}
      {placement && <PlacementSummary placement={placement} />}
      {offices.length > 0 && <OfficesTable offices={offices} placement={placement} />}
    </section>
  )
}

/** The customer's offices: loaded as a sample or added and removed by hand, each added one named "Office N". */
function useOffices() {
  const [offices, setOffices] = useState<readonly Office[]>([])
  const [addedCount, setAddedCount] = useState(0)
  return {
    offices,
    add({ lat, lon }: Pick<Office, 'lat' | 'lon'>) {
      const name = `Office ${addedCount + 1}`
      setAddedCount((curr) => curr + 1)
      setOffices((current) => [...current, { name, lat, lon, weight: ADDED_OFFICE_WEIGHT }])
    },
    remove(office: Office) {
      setOffices((current) => current.filter((other) => other !== office))
    },
    loadSample: () => setOffices(SAMPLE_CUSTOMER_OFFICES),
    clear: () => setOffices([]),
  }
}

export function App() {
  const [selectedIds, setSelectedIds] = useState<readonly string[]>(['dallas'])
  const [radiusMi, setRadiusMi] = useState(100)
  const { coverage, positions, error } = useCoverage(selectedIds)
  const customer = useOffices()
  const [mapAvailable] = useState(supportsWebGl2)
  const { offices } = customer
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
        <Reach coverage={coverage} error={error} radiusMi={radiusMi} />
        <CustomerOffices
          offices={offices}
          placement={placement}
          mapAvailable={mapAvailable}
          onLoadSample={customer.loadSample}
          onClear={customer.clear}
        />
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
          onAddOffice={customer.add}
          onRemoveOffice={customer.remove}
          placement={placement}
        />
      </div>
    </main>
  )
}
