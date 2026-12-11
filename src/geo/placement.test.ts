import { describe, expect, it } from 'vitest'
import { type Office, recommendPlacement } from './placement'

// Dense ranking logic over synthetic sites, where each case can be built to
// fail one way only; the sample customer's runner-up is already far from its
// primary, so the browser scenario cannot catch a missing separation filter.

function office(name: string, lon: number, weight: number): Office {
  return { name, lat: 35, lon, weight }
}

function site(name: string, lon: number) {
  return { name, lat: 35, lon }
}

describe('primary and DR placement', () => {
  it('skips a runner-up inside the minimum separation for a farther DR site', () => {
    const offices = [office('Only office', -90, 1)]
    const sites = [site('Far', -96), site('Next door', -91), site('Home', -90)]

    const placement = recommendPlacement(offices, sites, 400)

    expect(placement?.primary.site.name).toBe('Home')
    expect(placement?.dr?.site.name).toBe('Far')
  })

  it('moves the primary to wherever the weight is', () => {
    const sites = [site('West', -110), site('East', -80)]
    const westHeavy = [office('West office', -110, 300), office('East office', -80, 100)]
    const eastHeavy = [office('West office', -110, 100), office('East office', -80, 300)]

    expect(recommendPlacement(westHeavy, sites, 400)?.primary.site.name).toBe('West')
    expect(recommendPlacement(eastHeavy, sites, 400)?.primary.site.name).toBe('East')
  })
})
