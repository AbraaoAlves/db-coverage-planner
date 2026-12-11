import { haversineKm, rttMsBetween } from './distance'

type LatLon = { lat: number; lon: number }

/** A customer office; weight is how much its latency counts, such as its headcount. */
export type Office = LatLon & { name: string; weight: number }

type Ranked<S> = { site: S; meanRttMs: number }

/** The primary and, when a site lies far enough from it, the disaster-recovery site. */
export type Placement<S> = {
  primary: Ranked<S>
  dr: (Ranked<S> & { separationKm: number }) | null
}

function weightedMeanRttMs(offices: readonly Office[], site: LatLon, totalWeight: number): number {
  return offices.reduce((sum, office) => sum + office.weight * rttMsBetween(office, site), 0) / totalWeight
}

/**
 * Ranks sites by weighted mean RTT to the offices: the best is the primary, and
 * the best of those at least minSeparationKm from it is the DR site. Null when
 * there are no offices (or no weight) to place for.
 */
export function recommendPlacement<S extends LatLon>(
  offices: readonly Office[],
  sites: readonly S[],
  minSeparationKm: number,
): Placement<S> | null {
  const totalWeight = offices.reduce((sum, office) => sum + office.weight, 0)
  if (totalWeight <= 0) return null
  const [primary, ...others] = sites
    .map((site) => ({ site, meanRttMs: weightedMeanRttMs(offices, site, totalWeight) }))
    .sort((a, b) => a.meanRttMs - b.meanRttMs)
  if (!primary) return null
  const dr = others
    .map((candidate) => ({ ...candidate, separationKm: haversineKm(candidate.site, primary.site) }))
    .find((candidate) => candidate.separationKm >= minSeparationKm)
  return { primary, dr: dr ?? null }
}
