type LatLon = { lat: number; lon: number }
type TractCentroids = { lon: Float32Array; lat: Float32Array; pop: Uint32Array }

type Coverage = {
  /** Distance from each tract centroid to its nearest selected site; Infinity when none is selected. */
  nearestKm: Float32Array
  /** nearestKm in ascending order. */
  sortedKm: Float32Array
  /** cumPop[k] is the population of the k nearest tracts, so cumPop[0] is 0. */
  cumPop: Float64Array
  totalPop: number
}

const EARTH_RADIUS_KM = 6371.0088
const RADIANS_PER_DEGREE = Math.PI / 180

function haversineKm(a: LatLon, b: LatLon): number {
  const dLat = (b.lat - a.lat) * RADIANS_PER_DEGREE
  const dLon = (b.lon - a.lon) * RADIANS_PER_DEGREE
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * RADIANS_PER_DEGREE) * Math.cos(b.lat * RADIANS_PER_DEGREE) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)))
}

function nearestSiteKm(tracts: TractCentroids, sites: readonly LatLon[]): Float32Array {
  const nearestKm = new Float32Array(tracts.pop.length)
  for (let i = 0; i < nearestKm.length; i++) {
    const tract = { lat: tracts.lat[i], lon: tracts.lon[i] }
    let nearest = Infinity
    for (const site of sites) nearest = Math.min(nearest, haversineKm(tract, site))
    nearestKm[i] = nearest
  }
  return nearestKm
}

export function buildCoverage(tracts: TractCentroids, sites: readonly LatLon[]): Coverage {
  const nearestKm = nearestSiteKm(tracts, sites)
  const order = Uint32Array.from(nearestKm.keys()).sort((a, b) => nearestKm[a] - nearestKm[b])
  const sortedKm = new Float32Array(order.length)
  const cumPop = new Float64Array(order.length + 1)
  order.forEach((tract, rank) => {
    sortedKm[rank] = nearestKm[tract]
    cumPop[rank + 1] = cumPop[rank] + tracts.pop[tract]
  })
  return { nearestKm, sortedKm, cumPop, totalPop: cumPop[order.length] }
}

/** Population of the tracts whose nearest selected site is at most radiusKm away. */
export function populationWithin(coverage: Coverage, radiusKm: number): number {
  let low = 0
  let high = coverage.sortedKm.length
  while (low < high) {
    const middle = (low + high) >>> 1
    if (coverage.sortedKm[middle] <= radiusKm) low = middle + 1
    else high = middle
  }
  return coverage.cumPop[low]
}
