type LatLon = { lat: number; lon: number }

const EARTH_RADIUS_KM = 6371.0088
const RADIANS_PER_DEGREE = Math.PI / 180

/** Great-circle distance on a spherical Earth with the IUGG mean radius. */
export function haversineKm(a: LatLon, b: LatLon): number {
  const dLat = (b.lat - a.lat) * RADIANS_PER_DEGREE
  const dLon = (b.lon - a.lon) * RADIANS_PER_DEGREE
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * RADIANS_PER_DEGREE) * Math.cos(b.lat * RADIANS_PER_DEGREE) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)))
}

export const KM_PER_MILE = 1.609344

const ROUTE_FACTOR = 1.5 // fibre paths run longer than the great circle
const FIBRE_KM_PER_MS = 200 // light in glass travels at about two thirds of c

/** Round-trip time over fibre for a great-circle distance; excludes equipment, queuing and the last mile. */
export function estimateRttMs(km: number): number {
  return (2 * km * ROUTE_FACTOR) / FIBRE_KM_PER_MS
}

/** Estimated round-trip time between two points over fibre. */
export function rttMsBetween(a: LatLon, b: LatLon): number {
  return estimateRttMs(haversineKm(a, b))
}
