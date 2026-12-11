import type { Office } from '../geo/placement'

/** Offices of Acme Freight, a fictional customer, each weighted by its headcount. */
export const SAMPLE_CUSTOMER_OFFICES: readonly Office[] = [
  { name: 'Phoenix', lat: 33.4484, lon: -112.074, weight: 120 },
  { name: 'Portland', lat: 45.5152, lon: -122.6784, weight: 60 },
  { name: 'St. Louis', lat: 38.627, lon: -90.1994, weight: 90 },
  { name: 'Nashville', lat: 36.1627, lon: -86.7816, weight: 150 },
  { name: 'Charlotte', lat: 35.2271, lon: -80.8431, weight: 110 },
  { name: 'Detroit', lat: 42.3314, lon: -83.0458, weight: 70 },
  { name: 'Orlando', lat: 28.5383, lon: -81.3792, weight: 80 },
  { name: 'New Orleans', lat: 29.9511, lon: -90.0715, weight: 50 },
  { name: 'Columbus', lat: 39.9612, lon: -82.9988, weight: 100 },
  { name: 'Albuquerque', lat: 35.0844, lon: -106.6504, weight: 40 },
  { name: 'Oklahoma City', lat: 35.4676, lon: -97.5164, weight: 90 },
  { name: 'Raleigh', lat: 35.7796, lon: -78.6382, weight: 130 },
]
