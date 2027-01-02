'use client'
import 'leaflet/dist/leaflet.css'
import { useEffect, useRef, useState } from 'react'
import type { Map as LeafletMap, Marker } from 'leaflet'
import type { Point } from '@/lib/local-market'
import { inBounds, routePosition, type Trip, type Road } from '@/lib/trips'
import { Icon } from './market-ui'

export function useRoad(trip: Trip) {
  const [road, setRoad] = useState<Road & { id: number }>()
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const coords = [trip.pickup, trip.drop].map((p) => `${p.lng},${p.lat}`).join(';')
        const response = await fetch(
          `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`,
          { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(9000)]) },
        )
        if (!response.ok) throw Error()
        const route = (await response.json()).routes[0]
        const points: Point[] = route.geometry.coordinates.map(([lng, lat]: number[]) => ({
          lat,
          lng,
        }))
        if (
          points.length < 2 ||
          !points.every(inBounds) ||
          !(route.distance > 0 && route.duration > 0)
        )
          throw Error()
        if (!controller.signal.aborted)
          setRoad({
            id: trip.id,
            points,
            km: Math.round(route.distance) / 1000,
            minutes: Math.ceil(route.duration / 60),
            source: 'OSRM road route',
          })
      } catch {
        if (!controller.signal.aborted)
          setRoad({
            id: trip.id,
            points: [trip.pickup, trip.drop],
            km: trip.km,
            minutes: trip.minutes,
            source: 'Road route unavailable · illustrative line',
          })
      }
    }
    void load()
    return () => controller.abort()
  }, [trip])
  return road?.id === trip.id
    ? road
    : {
        points: [trip.pickup, trip.drop],
        km: trip.km,
        minutes: trip.minutes,
        source: 'Finding road route…',
      }
}
export function useClock(resetKey = '') {
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    setElapsed(0)
    const start = Date.now()
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 1000)
    return () => clearInterval(id)
  }, [resetKey])
  return elapsed
}
export type Pin = { point: Point; name: string; kind: 'Pickup' | 'Drop-off' | 'Rider' | 'GPS' }
const colors = { Pickup: '#005f56', 'Drop-off': '#ea6e30', Rider: '#0a3631', GPS: '#42811d' }
export function StreetMap({
  pins,
  road,
  caption,
  focus,
}: {
  pins: Pin[]
  road?: Road
  caption: string
  focus: string
}) {
  const node = useRef<HTMLDivElement>(null)
  const map = useRef<LeafletMap | null>(null),
    markers = useRef<Marker[]>([])
  const [failed, setFailed] = useState(false)
  const [ready, setReady] = useState(false)
  const latest = useRef(pins)
  useEffect(() => {
    latest.current = pins
    markers.current.forEach((marker, index) => {
      if (pins[index]) marker.setLatLng(pins[index].point)
    })
  }, [pins])
  const layout = focus + road?.source + pins.map((p) => p.name).join(',')
  useEffect(() => {
    let closed = false,
      observer: ResizeObserver | undefined
    setFailed(false)
    setReady(false)
    import('leaflet')
      .then((L) => {
        if (closed || !node.current) return
        const bounds = L.latLngBounds([6.4, 68], [37.6, 97.5])
        const m = L.map(node.current, {
          maxBounds: bounds,
          maxBoundsViscosity: 1,
          minZoom: 5,
          maxZoom: 18,
          scrollWheelZoom: false,
          attributionControl: false,
        })
        map.current = m
        L.control.attribution({ prefix: false }).addTo(m)
        const layer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          noWrap: true,
          bounds,
          attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        })
        let loaded = false
        layer
          .on('tileload', () => {
            loaded = true
            setFailed(false)
            setReady(true)
          })
          .on('load', () => {
            if (!loaded) setFailed(true)
          })
          .addTo(m)
        if (road)
          L.polyline(road.points, {
            color: '#005f56',
            weight: 5,
            opacity: 0.9,
            dashArray: road.source.startsWith('OSRM') ? undefined : '6 8',
          }).addTo(m)
        markers.current = latest.current.map(({ point, kind, name }, i) => {
          const el = document.createElement('span')
          el.className =
            'grid size-8 place-items-center rounded-full border-[3px] border-white text-sm font-bold text-white shadow-lg'
          el.style.backgroundColor = colors[kind]
          el.textContent =
            kind === 'GPS' ? '●' : kind === 'Rider' ? 'R' : kind === 'Pickup' ? 'P' : 'D'
          const tooltip = document.createElement('span')
          tooltip.textContent = name
          return L.marker(point, {
            icon: L.divIcon({ html: el, className: '', iconSize: [32, 32] }),
            title: name,
            alt: name,
            zIndexOffset: i * 10,
          })
            .addTo(m)
            .bindTooltip(tooltip)
        })
        const points = [...latest.current.map((p) => p.point), ...(road?.points ?? [])]
        if (points.length) m.fitBounds(L.latLngBounds(points), { padding: [38, 40], maxZoom: 14 })
        else m.setView([22, 79], 5)
        observer = new ResizeObserver(() => m.invalidateSize())
        observer.observe(node.current)
      })
      .catch(() => {
        if (!closed) setFailed(true)
      })
    return () => {
      closed = true
      observer?.disconnect()
      map.current?.remove()
      map.current = null
      markers.current = []
    }
  }, [layout])
  return (
    <figure className="min-w-0 overflow-hidden rounded-3xl border border-forest/10 bg-white">
      <div className="relative isolate">
        <div ref={node} aria-label={caption} className="h-[300px] w-full bg-leaf/10 sm:h-[385px]" />
        {!ready && (
          <p className="pointer-events-none absolute inset-x-4 top-4 z-[1000] mx-auto w-fit rounded-xl bg-cream px-3 py-2 text-xs font-semibold">
            {failed ? 'Street tiles unavailable' : 'Loading streets…'}
          </p>
        )}
      </div>
      <figcaption className="space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-bold">
          <span className="flex items-center gap-2">
            <Icon name="navigate" size={17} />
            {caption}
          </span>
          {road && <span>{road.km} km</span>}
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs font-semibold">
          {pins.map((pin) => (
            <span key={pin.name} className="inline-flex items-center gap-1.5">
              <span
                className="size-2.5 rounded-full"
                style={{ backgroundColor: colors[pin.kind] }}
              />
              {pin.kind} · {pin.name}
            </span>
          ))}
        </div>
        {road && <p className="text-xs text-forest/70">{road.source} · Chennai, India</p>}
      </figcaption>
    </figure>
  )
}
export function TripMap({ trip, road, fraction }: { trip: Trip; road: Road; fraction: number }) {
  return (
    <StreetMap
      focus={String(trip.id)}
      caption={`${trip.from} → ${trip.to}`}
      road={road}
      pins={[
        { point: trip.pickup, kind: 'Pickup', name: trip.from },
        { point: trip.drop, kind: 'Drop-off', name: trip.to },
        { point: routePosition(road.points, fraction), kind: 'Rider', name: trip.rider },
      ]}
    />
  )
}
