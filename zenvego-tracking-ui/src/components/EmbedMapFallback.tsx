import { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import { ExternalLink, Navigation } from 'lucide-react';
import { buildGoogleMapsLink } from '../config/mapsConfig';
import { GeoPoint } from '../types/tracking';

export interface MapFleetMarker {
  id: string;
  label: string;
  lat: number;
  lng: number;
  heading?: number | null;
  active: boolean;
  subtitle?: string;
}

interface EmbedMapFallbackProps {
  pickup?: GeoPoint & { label?: string };
  dropoff?: GeoPoint & { label?: string };
  rider?: (GeoPoint & { label?: string; heading?: number | null }) | null;
  trail?: GeoPoint[];
  fleetMarkers?: MapFleetMarker[];
  reason?: string;
  className?: string;
}

export function EmbedMapFallback({
  pickup,
  dropoff,
  rider,
  trail = [],
  fleetMarkers = [],
  className = 'h-full w-full',
}: EmbedMapFallbackProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  const externalLink = useMemo(() => {
    if (pickup && dropoff) {
      return buildGoogleMapsLink(
        rider?.lat ?? pickup.lat,
        rider?.lng ?? pickup.lng,
        dropoff.lat,
        dropoff.lng
      );
    }
    const first = rider ?? fleetMarkers[0];
    if (first) return buildGoogleMapsLink(first.lat, first.lng);
    return 'https://www.google.com/maps?q=12.9716,77.6312';
  }, [pickup, dropoff, rider, fleetMarkers]);

  useEffect(() => {
    if (!containerRef.current) return;
    if (!mapRef.current) {
      const center = rider ?? pickup ?? dropoff ?? fleetMarkers[0] ?? { lat: 12.9716, lng: 77.6412 };
      const map = L.map(containerRef.current, {
        center: [center.lat, center.lng],
        zoom: 13,
        minZoom: 5,
        maxZoom: 18,
        maxBounds: [
          [6.4, 68.1],
          [37.6, 97.4],
        ],
        maxBoundsViscosity: 1.0,
        zoomControl: true,
      });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap India',
        minZoom: 5,
        maxZoom: 19,
      }).addTo(map);
      mapRef.current = map;
      layerRef.current = L.layerGroup().addTo(map);
    }
    return () => {
      mapRef.current?.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerRef.current;
    if (!map || !group) return;
    group.clearLayers();

    const bounds: [number, number][] = [];
    const pinIcon = (emoji: string, bg: string) =>
      L.divIcon({
        className: 'zv-leaflet-pin',
        html: `<div style="display:grid;place-items:center;width:34px;height:34px;border-radius:9999px;background:${bg};color:#fff;border:3px solid #fff;box-shadow:0 4px 10px rgba(0,0,0,.3);font-size:16px;">${emoji}</div>`,
        iconSize: [34, 34],
        iconAnchor: [17, 17],
      });

    if (pickup) {
      bounds.push([pickup.lat, pickup.lng]);
      L.marker([pickup.lat, pickup.lng], { icon: pinIcon('🌱', '#005F56') })
        .bindPopup(`<strong>Pickup</strong><br/>${pickup.label ?? ''}`)
        .addTo(group);
    }

    if (dropoff) {
      bounds.push([dropoff.lat, dropoff.lng]);
      L.marker([dropoff.lat, dropoff.lng], { icon: pinIcon('🏠', '#F37021') })
        .bindPopup(`<strong>Drop-off</strong><br/>${dropoff.label ?? ''}`)
        .addTo(group);
    }

    if (rider) {
      bounds.push([rider.lat, rider.lng]);
      L.marker([rider.lat, rider.lng], { icon: pinIcon('🛵', '#1F8A4C') })
        .bindPopup(`<strong>${rider.label ?? 'Delivery Partner'}</strong>`)
        .addTo(group);
    }

    if (trail.length > 1) {
      L.polyline(
        trail.map((p) => [p.lat, p.lng] as [number, number]),
        { color: '#1F8A4C', weight: 5, opacity: 0.9 }
      ).addTo(group);
    } else if (pickup && dropoff) {
      const straight = L.polyline(
        [
          [pickup.lat, pickup.lng],
          [dropoff.lat, dropoff.lng],
        ],
        { color: '#005F56', weight: 4, opacity: 0.65, dashArray: '6 6' }
      ).addTo(group);

      let cancelled = false;
      fetch(
        `https://router.project-osrm.org/route/v1/driving/${pickup.lng},${pickup.lat};${dropoff.lng},${dropoff.lat}?overview=full&geometries=geojson`
      )
        .then((res) => (res.ok ? res.json() : null))
        .then((json: { routes?: { geometry?: { coordinates?: [number, number][] } }[] } | null) => {
          if (cancelled || !mapRef.current) return;
          const coords = json?.routes?.[0]?.geometry?.coordinates;
          if (coords && coords.length > 1) {
            group.removeLayer(straight);
            const latLngs = coords.map(([lng, lat]) => [lat, lng] as [number, number]);
            L.polyline(latLngs, { color: '#ffffff', weight: 8, opacity: 0.85 }).addTo(group);
            L.polyline(latLngs, { color: '#005F56', weight: 5, opacity: 0.95 }).addTo(group);
          }
        })
        .catch(() => {});
      void cancelled;
    }

    for (const m of fleetMarkers) {
      bounds.push([m.lat, m.lng]);
      L.marker([m.lat, m.lng], {
        icon: pinIcon('🛵', m.active ? '#1F8A4C' : '#005F56'),
      })
        .bindPopup(`<strong>${m.label}</strong>${m.subtitle ? `<br/>${m.subtitle}` : ''}`)
        .addTo(group);
    }

    if (bounds.length > 1) {
      map.fitBounds(L.latLngBounds(bounds), { padding: [36, 36], maxZoom: 15 });
    } else if (bounds.length === 1) {
      map.setView(bounds[0], 14);
    }
  }, [pickup, dropoff, rider, trail, fleetMarkers]);

  return (
    <div className={`relative overflow-hidden bg-[#eef1e8] ${className}`}>
      <div ref={containerRef} className="h-full w-full z-0" />
      <div className="pointer-events-none absolute top-3 right-3 z-[400]">
        <span className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-xs font-bold text-[#0A3631] shadow">
          <Navigation className="h-3.5 w-3.5 text-[#005F56]" />
          India Street Map
        </span>
      </div>
      <div className="absolute right-3 bottom-3 z-[400]">
        <a
          href={externalLink}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-xs font-bold text-[#005F56] shadow hover:bg-[#F9F8F3]"
        >
          Open in Google Maps
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>
    </div>
  );
}
