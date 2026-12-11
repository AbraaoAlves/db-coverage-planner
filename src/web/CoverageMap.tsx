import { DataFilterExtension } from '@deck.gl/extensions'
import { ScatterplotLayer } from '@deck.gl/layers'
import { MapboxOverlay, type MapboxOverlayProps } from '@deck.gl/mapbox'
import 'maplibre-gl/dist/maplibre-gl.css'
import { Component, type ReactNode, useMemo, useState } from 'react'
import { Map as BaseMap, type MapLayerMouseEvent, useControl } from 'react-map-gl/maplibre'
import type { Coverage } from '../geo/coverage'
import { SITES } from '../geo/sites'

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

const MAP_UNAVAILABLE = <p className="map-unavailable" role="status">The map needs WebGL2, which this browser does not provide.</p>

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

/** Every tract as a grey dot, the covered ones in blue, and the metros as clickable markers. */
export function CoverageMap({ positions, coverage, radiusKm, selectedIds, onToggle }: MapProps) {
  const [webGl2] = useState(supportsWebGl2)
  const tractLayers = useTractLayers(positions, coverage, radiusKm)
  if (!webGl2) return MAP_UNAVAILABLE
  return (
    <MapErrorBoundary>
      <BaseMap
        initialViewState={CONTIGUOUS_US}
        mapStyle={MAP_STYLE}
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
