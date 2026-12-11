import { DataFilterExtension, PathStyleExtension, type PathStyleExtensionProps } from '@deck.gl/extensions'
import { PathLayer, ScatterplotLayer } from '@deck.gl/layers'
import { MapboxOverlay, type MapboxOverlayProps } from '@deck.gl/mapbox'
import 'maplibre-gl/dist/maplibre-gl.css'
import { Component, type ReactNode, useMemo, useState } from 'react'
import { Map as BaseMap, type MapLayerMouseEvent, useControl } from 'react-map-gl/maplibre'
import type { Coverage } from '../geo/coverage'
import { rttMsBetween } from '../geo/distance'
import type { Office } from '../geo/placement'
import { SITES } from '../geo/sites'

const MAP_STYLE = 'https://tiles.openfreemap.org/styles/positron'
const CONTIGUOUS_US = { longitude: -96, latitude: 38.5, zoom: 3.4 }
const TRACT_GREY: [number, number, number, number] = [110, 110, 110, 70]
const COVERED_BLUE: [number, number, number, number] = [0, 102, 204, 170]
const SITE_SELECTED: [number, number, number] = [230, 90, 0]
const SITE_IDLE: [number, number, number] = [255, 255, 255]
const MARKER_HIT_PIXELS = 8
const TOOLTIP_OFFSET_PIXELS = 12
const FILTER_BY_DISTANCE = [new DataFilterExtension({ filterSize: 1 })]
const OFFICE_FILL: [number, number, number] = [31, 41, 51]
type LinkStyle = { color: [number, number, number]; extensions: PathStyleExtension[] }
const PRIMARY_LINK: LinkStyle = { color: [200, 50, 30], extensions: [] }
const DR_LINK: LinkStyle = { color: [110, 70, 170], extensions: [new PathStyleExtension({ dash: true })] }

type Site = (typeof SITES)[number]
type LatLon = { lat: number; lon: number }
/** The part of a placement the map draws: where each office's links lead. */
type Links = { primary: { site: Site }; dr: { site: Site } | null } | null
type MapProps = {
  positions: Float32Array | undefined
  coverage: Coverage | undefined
  radiusKm: number
  selectedIds: readonly string[]
  onToggle: (id: string) => void
  offices: readonly Office[]
  onAddOffice: (at: LatLon) => void
  onRemoveOffice: (office: Office) => void
  placement: Links
}

const MAP_UNAVAILABLE = <p className="map-unavailable" role="status">The map needs WebGL2, which this browser does not provide.</p>

export function supportsWebGl2(): boolean {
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

function officeLayer(offices: readonly Office[]) {
  return new ScatterplotLayer<Office>({
    id: 'offices',
    data: offices,
    radiusUnits: 'pixels',
    getRadius: 4,
    stroked: true,
    lineWidthUnits: 'pixels',
    getLineWidth: 1.5,
    getLineColor: [255, 255, 255],
    getPosition: (office) => [office.lon, office.lat],
    getFillColor: OFFICE_FILL,
  })
}

function linkLayer(id: string, offices: readonly Office[], site: Site, style: LinkStyle) {
  return new PathLayer<Office, PathStyleExtensionProps<Office>>({
    id,
    data: offices,
    widthUnits: 'pixels',
    getWidth: 1.5,
    getColor: style.color,
    getPath: (office) => [
      [office.lon, office.lat],
      [site.lon, site.lat],
    ],
    extensions: style.extensions,
    getDashArray: [6, 4],
    updateTriggers: { getPath: [site.id] },
  })
}

/** A solid line from each office to the primary and a dashed one to the DR site. */
function linkLayers(offices: readonly Office[], placement: Links) {
  if (!placement) return []
  const layers = [linkLayer('primary-links', offices, placement.primary.site, PRIMARY_LINK)]
  if (placement.dr) layers.push(linkLayer('dr-links', offices, placement.dr.site, DR_LINK))
  return layers
}

/** Hit-tests markers on the CPU, so clicks need no GPU picking (whose pixel readback stalls the pipeline). */
function markerAt<T extends LatLon>(markers: readonly T[], { target: map, point }: MapLayerMouseEvent): T | undefined {
  return markers.find((marker) => {
    const onScreen = map.project([marker.lon, marker.lat])
    return Math.hypot(onScreen.x - point.x, onScreen.y - point.y) <= MARKER_HIT_PIXELS
  })
}

type Hover = { office: Office; x: number; y: number }

function rttLabel(office: Office, site: Site, suffix = ''): string {
  return `${rttMsBetween(office, site).toFixed(1)} ms to ${site.name}${suffix}`
}

function OfficeTooltip({ hover, placement }: { hover: Hover; placement: Links }) {
  const { office, x, y } = hover
  const parts = [office.name]
  if (placement) parts.push(rttLabel(office, placement.primary.site))
  if (placement?.dr) parts.push(rttLabel(office, placement.dr.site, ' (DR)'))
  return (
    <div className="office-tooltip" role="tooltip" style={{ left: x + TOOLTIP_OFFSET_PIXELS, top: y + TOOLTIP_OFFSET_PIXELS }}>
      {parts.join(' · ')}
    </div>
  )
}

/**
 * Every tract as a grey dot, the covered ones in blue, the metros as clickable
 * markers, and the customer's offices linked to the primary and DR sites.
 * A click removes the office under it, else toggles the metro under it, else
 * adds an office there. Hovering an office shows its latency to the primary and DR sites. The container gets data-map-ready once the map loads.
 */
export function CoverageMap(props: MapProps) {
  const { positions, coverage, radiusKm, selectedIds, onToggle, offices, onAddOffice, onRemoveOffice, placement } = props
  const [webGl2] = useState(supportsWebGl2)
  const [loaded, setLoaded] = useState(false)
  const [hover, setHover] = useState<Hover | null>(null)
  const tractLayers = useTractLayers(positions, coverage, radiusKm)
  if (!webGl2) return MAP_UNAVAILABLE

  function resolveClick(event: MapLayerMouseEvent) {
    const office = markerAt(offices, event)
    if (office) return onRemoveOffice(office)
    const site = markerAt(SITES, event)
    if (site) return onToggle(site.id)
    onAddOffice({ lat: event.lngLat.lat, lon: event.lngLat.lng })
  }

  function showOfficeUnderPointer(event: MapLayerMouseEvent) {
    const office = markerAt(offices, event)
    setHover((current) => (current?.office === office ? current : office ? { office, ...event.point } : null))
  }

  return (
    <MapErrorBoundary>
      <div className="map-view" data-map-ready={loaded}>
        <BaseMap
          initialViewState={CONTIGUOUS_US}
          mapStyle={MAP_STYLE}
          onLoad={() => setLoaded(true)}
          onClick={resolveClick}
          onMouseMove={showOfficeUnderPointer}
          onMouseOut={() => setHover(null)}
        >
          <DeckOverlay
            layers={[...tractLayers, ...linkLayers(offices, placement), siteLayer(selectedIds), officeLayer(offices)]}
          />
        </BaseMap>
        {hover && offices.includes(hover.office) && <OfficeTooltip hover={hover} placement={placement} />}
      </div>
    </MapErrorBoundary>
  )
}
