import { clampPointToIndia, distanceKm, type Point } from '@/lib/local-market'

type RouteGeometryResponse = {
  route: [number, number][]
  approachRoute: [number, number][]
  distanceKm: number
  durationMin: number
  source: 'osrm' | 'curve'
}

function buildCurvedFallback(start: Point, end: Point): [number, number][] {
  const steps = 16
  const dLat = end.lat - start.lat
  const dLng = end.lng - start.lng
  // Gentle orthogonal curve so urban deliveries visually follow street grid arcs if offline
  const bendLat = -dLng * 0.14
  const bendLng = dLat * 0.14
  const points: [number, number][] = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const arc = Math.sin(t * Math.PI)
    points.push([
      Number((start.lat + dLat * t + bendLat * arc).toFixed(6)),
      Number((start.lng + dLng * t + bendLng * arc).toFixed(6)),
    ])
  }
  return points
}

async function fetchOsrmLeg(from: Point, to: Point): Promise<{
  coords: [number, number][]
  distanceKm: number
  durationMin: number
  source: 'osrm' | 'curve'
}> {
  const straightKm = Math.max(0.4, distanceKm(from, to))
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`
    const res = await fetch(url, { signal: AbortSignal.timeout(3500), cache: 'no-store' })
    if (res.ok) {
      const json = (await res.json()) as {
        routes?: {
          distance?: number
          duration?: number
          geometry?: { coordinates?: [number, number][] }
        }[]
      }
      const route = json.routes?.[0]
      const raw = route?.geometry?.coordinates
      if (raw && raw.length > 1) {
        const km = Number(((route.distance ?? straightKm * 1000) / 1000).toFixed(1))
        const mins = Math.max(4, Math.round((route.duration ?? km * 180) / 60))
        return {
          coords: raw.map(([lng, lat]) => [lat, lng]),
          distanceKm: Math.max(0.4, km),
          durationMin: mins,
          source: 'osrm',
        }
      }
    }
  } catch {
    // Fall back cleanly if offline or OSRM rate-limited
  }

  return {
    coords: buildCurvedFallback(from, to),
    distanceKm: Number((straightKm * 1.25).toFixed(1)),
    durationMin: Math.max(6, Math.round(straightKm * 3.8 + 4)),
    source: 'curve',
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const pickupLat = Number(searchParams.get('pickupLat'))
  const pickupLng = Number(searchParams.get('pickupLng'))
  const dropoffLat = Number(searchParams.get('dropoffLat'))
  const dropoffLng = Number(searchParams.get('dropoffLng'))
  const partnerLatRaw = searchParams.get('partnerLat')
  const partnerLngRaw = searchParams.get('partnerLng')

  if (
    !Number.isFinite(pickupLat) ||
    !Number.isFinite(pickupLng) ||
    !Number.isFinite(dropoffLat) ||
    !Number.isFinite(dropoffLng)
  ) {
    return Response.json({ error: 'Valid pickup and dropoff coordinates required.' }, { status: 400 })
  }

  const pickup = clampPointToIndia({ lat: pickupLat, lng: pickupLng })
  const dropoff = clampPointToIndia({ lat: dropoffLat, lng: dropoffLng })

  const partner =
    partnerLatRaw !== null &&
    partnerLngRaw !== null &&
    Number.isFinite(Number(partnerLatRaw)) &&
    Number.isFinite(Number(partnerLngRaw))
      ? clampPointToIndia({ lat: Number(partnerLatRaw), lng: Number(partnerLngRaw) })
      : null

  const [mainLeg, approachLeg] = await Promise.all([
    fetchOsrmLeg(pickup, dropoff),
    partner && distanceKm(partner, pickup) >= 0.08 ? fetchOsrmLeg(partner, pickup) : Promise.resolve(null),
  ])

  const body: RouteGeometryResponse = {
    route: mainLeg.coords,
    approachRoute: approachLeg?.coords ?? [],
    distanceKm: mainLeg.distanceKm,
    durationMin: mainLeg.durationMin,
    source: mainLeg.source,
  }

  return Response.json(body, { headers: { 'Cache-Control': 'private, no-store' } })
}
