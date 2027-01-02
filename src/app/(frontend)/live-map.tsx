'use client'

import { useEffect, useRef, useState } from 'react'
import { clampPointToIndia, DEFAULT_INDIA_CENTER, isPointInIndia, type Point } from '@/lib/local-market'

export type MapPin = {
  id: string
  label: string
  sublabel?: string
  point: Point
  kind: 'pickup' | 'dropoff' | 'partner' | 'available'
}

const INDIA_LEAFLET_BOUNDS: [[number, number], [number, number]] = [
  [6.4, 68.1],
  [37.6, 97.4],
]

export function LiveDeliveryMap({
  pickup,
  dropoff,
  partner,
  trail = [],
  pins = [],
  radiusKm,
  moving = false,
  heightClass = 'h-[340px] sm:h-[390px]',
}: {
  pickup?: Point | null
  dropoff?: Point | null
  partner?: Point | null
  trail?: Point[]
  pins?: MapPin[]
  radiusKm?: number
  moving?: boolean
  heightClass?: string
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<unknown>(null)
  const layerRef = useRef<unknown>(null)
  const [mapsKey, setMapsKey] = useState(process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '')
  const [mode, setMode] = useState<'osm' | 'google'>('osm')
  const [routeSummary, setRouteSummary] = useState<{ distanceKm: number; durationMin: number } | null>(null)

  useEffect(() => {
    let active = true
    fetch('/pricing', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data?.brand?.googleMapsApiKey) return
        setMapsKey(String(data.brand.googleMapsApiKey))
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  const safePickup = pickup ? clampPointToIndia(pickup) : null
  const safeDropoff = dropoff ? clampPointToIndia(dropoff) : null
  const safePartner = partner ? clampPointToIndia(partner) : null
  const safePins = pins
    .filter((pin) => isPointInIndia(pin.point))
    .map((pin) => ({ ...pin, point: clampPointToIndia(pin.point) }))

  const center: Point = safePartner ?? safePickup ?? safeDropoff ?? safePins[0]?.point ?? DEFAULT_INDIA_CENTER

  useEffect(() => {
    let cancelled = false
    const el = containerRef.current
    if (!el) return

    async function renderLeaflet() {
      const L = (await import('leaflet')).default
      if (cancelled || !el) return

      if (!mapRef.current) {
        const map = L.map(el, {
          center: [center.lat, center.lng],
          zoom: 13,
          minZoom: 5,
          maxZoom: 18,
          maxBounds: INDIA_LEAFLET_BOUNDS,
          maxBoundsViscosity: 1.0,
          zoomControl: true,
        })
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap India',
          minZoom: 5,
          maxZoom: 19,
        }).addTo(map)
        mapRef.current = map
        layerRef.current = L.layerGroup().addTo(map)
      }

      const map = mapRef.current as import('leaflet').Map
      const group = layerRef.current as import('leaflet').LayerGroup
      group.clearLayers()

      const boundsPoints: [number, number][] = []

      const makeIcon = (emoji: string, bg: string, ring: string, pulse = false) =>
        L.divIcon({
          className: 'zenvego-map-pin',
          html: `<div style="display:grid;place-items:center;width:36px;height:36px;border-radius:9999px;background:${bg};color:#fff;border:3px solid #fff;box-shadow:0 4px 12px rgba(10,54,49,.35);font-size:17px;${pulse ? `outline:4px solid ${ring};` : ''}">${emoji}</div>`,
          iconSize: [36, 36],
          iconAnchor: [18, 18],
        })

      if (radiusKm && safePartner) {
        L.circle([safePartner.lat, safePartner.lng], {
          radius: Math.min(radiusKm, 80) * 1000,
          color: '#005F56',
          weight: 2,
          dashArray: '6 6',
          fillColor: '#76B82A',
          fillOpacity: 0.08,
        }).addTo(group)
      }

      if (safePickup) {
        boundsPoints.push([safePickup.lat, safePickup.lng])
        L.marker([safePickup.lat, safePickup.lng], {
          icon: makeIcon('🌱', '#005F56', 'rgba(0,95,86,.25)'),
        })
          .bindPopup('<strong>Grower Selling Point</strong>')
          .addTo(group)
      }

      if (safeDropoff) {
        boundsPoints.push([safeDropoff.lat, safeDropoff.lng])
        L.marker([safeDropoff.lat, safeDropoff.lng], {
          icon: makeIcon('🏠', '#EA6E30', 'rgba(234,110,48,.25)'),
        })
          .bindPopup('<strong>Customer Drop-off</strong>')
          .addTo(group)
      }

      if (safePartner) {
        boundsPoints.push([safePartner.lat, safePartner.lng])
        L.marker([safePartner.lat, safePartner.lng], {
          icon: makeIcon('🛵', '#1F8A4C', 'rgba(118,184,42,.45)', moving),
        })
          .bindPopup('<strong>Delivery Partner (Live GPS)</strong>')
          .addTo(group)
      }

      const validTrail = trail.filter(isPointInIndia)
      if (validTrail.length > 1) {
        L.polyline(
          validTrail.map((p) => [p.lat, p.lng] as [number, number]),
          { color: '#EA6E30', weight: 4, opacity: 0.85 },
        ).addTo(group)
      }

      for (const pin of safePins) {
        boundsPoints.push([pin.point.lat, pin.point.lng])
        const color =
          pin.kind === 'partner'
            ? '#1F8A4C'
            : pin.kind === 'dropoff'
              ? '#EA6E30'
              : pin.kind === 'available'
                ? '#0A3631'
                : '#005F56'
        const emoji = pin.kind === 'partner' ? '🛵' : pin.kind === 'dropoff' ? '🏠' : '📦'
        L.marker([pin.point.lat, pin.point.lng], {
          icon: makeIcon(emoji, color, 'rgba(0,95,86,.2)'),
        })
          .bindPopup(`<strong>${pin.label}</strong>${pin.sublabel ? `<br/>${pin.sublabel}` : ''}`)
          .addTo(group)
      }

      if (safePickup && safeDropoff) {
        const guidePts: [number, number][] = [
          [safePickup.lat, safePickup.lng],
          [safeDropoff.lat, safeDropoff.lng],
        ]
        const fallbackLine = L.polyline(guidePts, {
          color: '#005F56',
          weight: 4,
          opacity: 0.6,
          dashArray: '6 6',
        }).addTo(group)

        try {
          const qs = new URLSearchParams({
            pickupLat: String(safePickup.lat),
            pickupLng: String(safePickup.lng),
            dropoffLat: String(safeDropoff.lat),
            dropoffLng: String(safeDropoff.lng),
            ...(safePartner
              ? { partnerLat: String(safePartner.lat), partnerLng: String(safePartner.lng) }
              : {}),
          })
          const routeRes = await fetch(`/route-geometry?${qs.toString()}`, { cache: 'no-store' })
          if (routeRes.ok && !cancelled) {
            const geom = (await routeRes.json()) as {
              route?: [number, number][]
              approachRoute?: [number, number][]
              distanceKm?: number
              durationMin?: number
            }
            if (geom.approachRoute && geom.approachRoute.length > 1) {
              L.polyline(geom.approachRoute, {
                color: '#76B82A',
                weight: 4,
                opacity: 0.9,
                dashArray: '7 7',
              }).addTo(group)
              geom.approachRoute.forEach((p) => boundsPoints.push(p))
            }
            if (geom.route && geom.route.length > 1) {
              group.removeLayer(fallbackLine)
              // Crisp white casing + solid teal route line so road geometry always stands out clearly
              L.polyline(geom.route, { color: '#ffffff', weight: 8, opacity: 0.85 }).addTo(group)
              L.polyline(geom.route, { color: '#005F56', weight: 5, opacity: 0.95 }).addTo(group)
              geom.route.forEach((p) => boundsPoints.push(p))
            }
            if (typeof geom.distanceKm === 'number' && typeof geom.durationMin === 'number') {
              setRouteSummary({ distanceKm: geom.distanceKm, durationMin: geom.durationMin })
            }
          }
        } catch {
          // Keep dashed fallback polyline if route fetch fails
        }
      } else {
        setRouteSummary(null)
      }

      if (boundsPoints.length > 1) {
        map.fitBounds(L.latLngBounds(boundsPoints), { padding: [38, 38], maxZoom: 15 })
      } else if (boundsPoints.length === 1) {
        map.setView(boundsPoints[0], radiusKm ? Math.max(9, Math.min(13, 14 - Math.round(radiusKm / 12))) : 14)
      } else {
        map.setView([center.lat, center.lng], 13)
      }

      setTimeout(() => {
        if (!cancelled) map.invalidateSize()
      }, 120)
      setMode(mapsKey ? 'google' : 'osm')
    }

    void renderLeaflet()

    return () => {
      cancelled = true
    }
  }, [
    safePickup?.lat,
    safePickup?.lng,
    safeDropoff?.lat,
    safeDropoff?.lng,
    safePartner?.lat,
    safePartner?.lng,
    moving,
    radiusKm,
    safePins.length,
    trail.length,
    mapsKey,
    center.lat,
    center.lng,
  ])

  useEffect(() => {
    return () => {
      const map = mapRef.current as { remove?: () => void } | null
      map?.remove?.()
      mapRef.current = null
      layerRef.current = null
    }
  }, [])

  const googleDirectionsUrl =
    safePickup && safeDropoff
      ? `https://www.google.com/maps/dir/?api=1&origin=${safePickup.lat},${safePickup.lng}&destination=${safeDropoff.lat},${safeDropoff.lng}&travelmode=two-wheeler`
      : `https://www.google.com/maps/search/?api=1&query=${center.lat},${center.lng}`

  return (
    <div className={`relative w-full overflow-hidden bg-[#eef1e8] ${heightClass}`}>
      <div ref={containerRef} className="z-0 h-full w-full" />
      <div className="pointer-events-none absolute top-3 right-3 z-[400] flex flex-wrap items-center gap-2">
        <span className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-forest/10 bg-white/95 px-3 py-1.5 text-xs font-extrabold text-forest shadow">
          <span className={`size-2 rounded-full ${moving ? 'animate-pulse bg-leaf' : 'bg-teal'}`} />
          {routeSummary
            ? `INDIA ROUTE · ${routeSummary.distanceKm} km · ~${routeSummary.durationMin} min`
            : moving
              ? 'LIVE INDIA GPS · IN TRANSIT'
              : mode === 'google'
                ? 'INDIA STREET MAP'
                : 'INDIA STREET MAP'}
        </span>
      </div>
      <div className="absolute right-3 bottom-3 z-[400]">
        <a
          href={googleDirectionsUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-forest/10 bg-white/95 px-3 py-1.5 text-xs font-bold text-teal shadow hover:bg-cream"
        >
          Directions ↗
        </a>
      </div>
    </div>
  )
}
