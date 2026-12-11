import { DataFilterExtension } from '@deck.gl/extensions'
import { ScatterplotLayer } from '@deck.gl/layers'
import { MapboxOverlay, type MapboxOverlayProps } from '@deck.gl/mapbox'
import 'maplibre-gl/dist/maplibre-gl.css'
import { Component, type ReactNode, useId, useMemo, useState } from 'react'
import { Map as BaseMap, type MapLayerMouseEvent, useControl } from 'react-map-gl/maplibre'
import { type Coverage, populationWithin } from '../geo/coverage'
import { estimateRttMs, KM_PER_MILE } from '../geo/distance'
import { SITES } from '../geo/sites'
import { useCoverage } from './useCoverage'

const RTT_FORMULA =
  'RTT ≈ 2 × distance × 1.5 route factor ÷ 200 km/ms (light in fiber); excludes equipment, queuing and last mile.'

const MAP_STYLE = 'https://tiles.openfreemap.org/styles/positron'
const CONTIGUOUS_US = { longitude: -96, latitude: 38.5, zoom: 3.4 }
const TRACT_GREY: [number, number, number, number] = [110, 110, 110, 70]
const COVERED_BLUE: [number, number, number, number] = [0, 102, 204, 170]
const SITE_SELECTED: [number, number, number] = [230, 90, 0]
const SITE_IDLE: [number, number, number] = [255, 255, 255]
const MARKER_HIT_PIXELS = 8
const FILTER_BY_DISTANCE = [new DataFilterExtension({ filterSize: 1 })]

type Site = (typeof SITES)[number]
type MapProps = {
  positions: Float32Array | undefined
  coverage: Coverage | undefined
  radiusKm: number
  selectedIds: readonly string[]
  onToggle: (id: string) => void
}

const MAP_UNAVAILABLE = <p role="status">The map needs WebGL2, which this browser does not provide.</p>

function supportsWebGl2(): boolean {
  return document.createElement('canvas').getContext('webgl2') !== null
}

/** Keeps a map failure from taking the site list and the reach summary down with it. */
class MapErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? MAP_UNAVAILABLE : this.props.children
  }
}

/**
 * deck.gl as a MapLibre control, overlaid rather than interleaved: the points
 * then redraw only when their layers change, not on every basemap frame (tile
 * loads, label fades), which keeps 170k points cheap even on software WebGL.
 */
function DeckOverlay(props: MapboxOverlayProps) {
  const overlay = useControl(() => new MapboxOverlay(props))
  overlay.setProps(props)
  return null
}

function useTractLayers(positions: Float32Array | undefined, coverage: Coverage | undefined, radiusKm: number) {
  const allTracts = useMemo(
    () => positions && { length: positions.length / 2, attributes: { getPosition: { value: positions, size: 2 } } },
    [positions],
  )
  const coveredTracts = useMemo(
    () =>
      allTracts &&
      coverage && {
        length: allTracts.length,
        attributes: { ...allTracts.attributes, getFilterValue: { value: coverage.nearestKm, size: 1 } },
      },
    [allTracts, coverage],
  )
  return [
    new ScatterplotLayer({
      id: 'tracts',
      data: allTracts,
      visible: allTracts !== undefined,
      radiusUnits: 'pixels',
      getRadius: 1.5,
      getFillColor: TRACT_GREY,
    }),
    new ScatterplotLayer({
      id: 'covered-tracts',
      data: coveredTracts,
      visible: coveredTracts !== undefined,
      radiusUnits: 'pixels',
      getRadius: 1.5,
      getFillColor: COVERED_BLUE,
      extensions: FILTER_BY_DISTANCE,
      filterRange: [0, radiusKm],
    }),
  ]
}

function siteLayer(selectedIds: readonly string[]) {
  return new ScatterplotLayer<Site>({
    id: 'sites',
    data: SITES,
    radiusUnits: 'pixels',
    getRadius: 6,
    stroked: true,
    lineWidthUnits: 'pixels',
    getLineWidth: 1.5,
    getLineColor: [40, 40, 40],
    getPosition: (site) => [site.lon, site.lat],
    getFillColor: (site) => (selectedIds.includes(site.id) ? SITE_SELECTED : SITE_IDLE),
    updateTriggers: { getFillColor: [selectedIds] },
  })
}

/** Hit-tests markers on the CPU, so clicks need no GPU picking (whose pixel readback stalls the pipeline). */
function siteAt({ target: map, point }: MapLayerMouseEvent): Site | undefined {
  return SITES.find((site) => {
    const marker = map.project([site.lon, site.lat])
    return Math.hypot(marker.x - point.x, marker.y - point.y) <= MARKER_HIT_PIXELS
  })
}

function CoverageMap({ positions, coverage, radiusKm, selectedIds, onToggle }: MapProps) {
  const [webGl2] = useState(supportsWebGl2)
  const tractLayers = useTractLayers(positions, coverage, radiusKm)
  if (!webGl2) return MAP_UNAVAILABLE
  return (
    <MapErrorBoundary>
      <BaseMap
        initialViewState={CONTIGUOUS_US}
        mapStyle={MAP_STYLE}
        style={{ width: '100%', height: '70vh' }}
        onClick={(event) => {
          const site = siteAt(event)
          if (site) onToggle(site.id)
        }}
      >
        <DeckOverlay layers={[...tractLayers, siteLayer(selectedIds)]} />
      </BaseMap>
    </MapErrorBoundary>
  )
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
  const { coverage, positions, error } = useCoverage(selectedIds)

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
      <CoverageMap
        positions={positions}
        coverage={coverage}
        radiusKm={radiusMi * KM_PER_MILE}
        selectedIds={selectedIds}
        onToggle={toggleSite}
      />
      <footer>
        Unofficial prototype. Data: U.S. Census Bureau 2020 centers of population; data center metros at metro level.
      </footer>
    </main>
  )
}
