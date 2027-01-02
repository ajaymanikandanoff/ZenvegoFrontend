import type { Point } from './local-market'

export const trips = [
  {
    id: 1042,
    from: 'T. Nagar',
    to: 'Chennai Central',
    rider: 'Arun Kumar',
    pickup: { lat: 13.0418, lng: 80.2245 },
    drop: { lat: 13.0827, lng: 80.2707 },
    km: 8.9,
    minutes: 11,
  },
  {
    id: 1043,
    from: 'Anna Nagar',
    to: 'Tambaram',
    rider: 'Priya Devi',
    pickup: { lat: 13.085, lng: 80.2101 },
    drop: { lat: 12.925, lng: 80.118 },
    km: 26,
    minutes: 55,
  },
  {
    id: 1044,
    from: 'Chengalpattu',
    to: 'Guindy',
    rider: 'Karthik Raj',
    pickup: { lat: 12.694, lng: 79.98 },
    drop: { lat: 13.006, lng: 80.22 },
    km: 48,
    minutes: 80,
  },
]
export type Trip = (typeof trips)[number]
export type Road = { points: Point[]; km: number; minutes: number; source: string }
export const defaultRates = { short: 25, medium: 40, long: 55, extra: 6 }
export type Rates = typeof defaultRates
export function deliveryFee(km: number, rates: Rates) {
  const fixed = km <= 5 ? rates.short : km <= 10 ? rates.medium : rates.long
  const extra = Math.round(Math.max(0, km - 15) * rates.extra * 100) / 100
  return { fixed, extra, total: Math.round((fixed + extra) * 100) / 100 }
}
export function inBounds({ lat, lng }: Point) {
  return lat >= 6.4 && lat <= 37.6 && lng >= 68 && lng <= 97.5
}
export function routePosition(points: Point[], fraction: number) {
  const index = Math.min(points.length - 1, Math.max(0, fraction * (points.length - 1)))
  const a = points[Math.floor(index)],
    b = points[Math.ceil(index)],
    t = index % 1
  return { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t }
}
