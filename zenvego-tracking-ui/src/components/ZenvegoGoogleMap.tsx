import { useEffect, useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import {
  getSessionDynamicMapLoadCount,
  loadGoogleMapsApi,
  mapsConfig,
  zenvegoMapStyles,
} from '../config/mapsConfig';
import { GeoPoint } from '../types/tracking';
import { EmbedMapFallback, MapFleetMarker } from './EmbedMapFallback';

interface ZenvegoGoogleMapProps {
  pickup?: GeoPoint & { label?: string };
  dropoff?: GeoPoint & { label?: string };
  rider?: (GeoPoint & { label?: string; heading?: number | null }) | null;
  trail?: GeoPoint[];
  fleetMarkers?: MapFleetMarker[];
  followRider?: boolean;
  className?: string;
}

/**
 * Build a rotating SVG data icon for the delivery partner scooter/arrow marker.
 * Uses zero external image assets and updates heading cleanly in real time.
 */
function buildScooterSvgIcon(headingDeg: number, active = true): google.maps.Symbol {
  return {
    path: 'M 0,-12 L 8,10 L 0,5 L -8,10 Z',
    fillColor: active ? '#15803d' : '#64748b',
    fillOpacity: 1,
    strokeColor: '#ffffff',
    strokeWeight: 2.5,
    scale: 1.4,
    rotation: headingDeg,
    anchor: new google.maps.Point(0, 0),
  };
}

/**
 * Reusable zero-cost Google Maps component:
 *  - Lazily loads Maps JS API ONCE per session ONLY when mounted on an active tracking view.
 *  - Draws live trail via FREE client-side `google.maps.Polyline` (0 Routes/Directions API calls).
 *  - Smoothly interpolates rotating scooter marker position between WebSocket GPS ticks.
 *  - Automatically falls back to `EmbedMapFallback` when `VITE_GOOGLE_MAPS_API_KEY` is blank.
 */
export function ZenvegoGoogleMap({
  pickup,
  dropoff,
  rider,
  trail = [],
  fleetMarkers = [],
  followRider = true,
  className = 'h-full w-full',
}: ZenvegoGoogleMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const pickupMarkerRef = useRef<google.maps.Marker | null>(null);
  const dropoffMarkerRef = useRef<google.maps.Marker | null>(null);
  const riderMarkerRef = useRef<google.maps.Marker | null>(null);
  const polylineRef = useRef<google.maps.Polyline | null>(null);
  const plannedLineRef = useRef<google.maps.Polyline | null>(null);
  const fleetMarkerMapRef = useRef<Map<string, google.maps.Marker>>(new Map());
  const animFrameRef = useRef<number | null>(null);
  const lastRiderPosRef = useRef<GeoPoint | null>(null);
  const hasFittedBoundsRef = useRef(false);

  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'fallback'>(() =>
    mapsConfig.hasApiKey && mapsConfig.enableDynamicJs ? 'loading' : 'fallback'
  );
  const [fallbackReason, setFallbackReason] = useState<string>(
    mapsConfig.hasApiKey ? 'Dynamic Maps Disabled' : 'No VITE_GOOGLE_MAPS_API_KEY Set'
  );

  // Lazy-load Google Maps JS API once
  useEffect(() => {
    if (!mapsConfig.hasApiKey || !mapsConfig.enableDynamicJs) {
      setLoadState('fallback');
      return;
    }

    let cancelled = false;
    loadGoogleMapsApi()
      .then((g) => {
        if (cancelled || !containerRef.current) return;
        if (!mapRef.current) {
          mapRef.current = new g.maps.Map(containerRef.current, {
            center: rider ?? pickup ?? mapsConfig.defaultCenter,
            zoom: 14,
            styles: zenvegoMapStyles,
            disableDefaultUI: true,
            zoomControl: true,
            fullscreenControl: false,
            streetViewControl: false,
            mapTypeControl: false,
            gestureHandling: 'greedy',
          });
        }
        setLoadState('ready');
      })
      .catch((err) => {
        if (cancelled) return;
        setFallbackReason(err instanceof Error ? err.message : 'Maps Load Failed');
        setLoadState('fallback');
      });

    return () => {
      cancelled = true;
      if (animFrameRef.current != null) cancelAnimationFrame(animFrameRef.current);
    };
  }, []);

  // Update pickup / dropoff markers and dashed planned corridor
  useEffect(() => {
    const map = mapRef.current;
    if (loadState !== 'ready' || !map) return;

    if (pickup) {
      if (!pickupMarkerRef.current) {
        pickupMarkerRef.current = new google.maps.Marker({
          position: pickup,
          map,
          title: pickup.label || 'Grower Pickup',
          label: { text: 'G', color: '#ffffff', fontWeight: '700', fontSize: '12px' },
          icon: {
            path: google.maps.SymbolPath.CIRCLE,
            scale: 12,
            fillColor: '#d97706',
            fillOpacity: 1,
            strokeColor: '#ffffff',
            strokeWeight: 2.5,
          },
        });
      } else {
        pickupMarkerRef.current.setPosition(pickup);
      }
    }

    if (dropoff) {
      if (!dropoffMarkerRef.current) {
        dropoffMarkerRef.current = new google.maps.Marker({
          position: dropoff,
          map,
          title: dropoff.label || 'Customer Dropoff',
          label: { text: 'C', color: '#ffffff', fontWeight: '700', fontSize: '12px' },
          icon: {
            path: google.maps.SymbolPath.CIRCLE,
            scale: 12,
            fillColor: '#1d4ed8',
            fillOpacity: 1,
            strokeColor: '#ffffff',
            strokeWeight: 2.5,
          },
        });
      } else {
        dropoffMarkerRef.current.setPosition(dropoff);
      }
    }

    if (pickup && dropoff) {
      if (!plannedLineRef.current) {
        plannedLineRef.current = new google.maps.Polyline({
          path: [pickup, dropoff],
          geodesic: true,
          strokeOpacity: 0,
          icons: [
            {
              icon: { path: 'M 0,-1 0,1', strokeOpacity: 0.55, strokeColor: '#64748b', scale: 2.5 },
              offset: '0',
              repeat: '14px',
            },
          ],
          map,
        });
      } else {
        plannedLineRef.current.setPath([pickup, dropoff]);
      }

      if (!hasFittedBoundsRef.current) {
        const bounds = new google.maps.LatLngBounds();
        bounds.extend(pickup);
        bounds.extend(dropoff);
        if (rider) bounds.extend(rider);
        map.fitBounds(bounds, 64);
        hasFittedBoundsRef.current = true;
      }
    }
  }, [loadState, pickup?.lat, pickup?.lng, dropoff?.lat, dropoff?.lng]);

  // Update FREE client-side Polyline breadcrumb trail
  useEffect(() => {
    const map = mapRef.current;
    if (loadState !== 'ready' || !map) return;

    if (!polylineRef.current) {
      polylineRef.current = new google.maps.Polyline({
        path: trail,
        geodesic: true,
        strokeColor: '#16a34a',
        strokeOpacity: 0.95,
        strokeWeight: 5,
        map,
      });
    } else {
      polylineRef.current.setPath(trail);
    }
  }, [loadState, trail]);

  // Smoothly animate rotating rider marker between GPS updates
  useEffect(() => {
    const map = mapRef.current;
    if (loadState !== 'ready' || !map || !rider) return;

    const targetPos = { lat: rider.lat, lng: rider.lng };
    const heading = rider.heading ?? 0;

    if (!riderMarkerRef.current) {
      riderMarkerRef.current = new google.maps.Marker({
        position: targetPos,
        map,
        title: rider.label || 'Delivery Partner',
        icon: buildScooterSvgIcon(heading, true),
        zIndex: 99,
      });
      lastRiderPosRef.current = targetPos;
      return;
    }

    riderMarkerRef.current.setIcon(buildScooterSvgIcon(heading, true));

    const startPos = lastRiderPosRef.current ?? targetPos;
    const durationMs = 700;
    const startTime = performance.now();

    if (animFrameRef.current != null) cancelAnimationFrame(animFrameRef.current);

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3); // easeOutCubic
      const lat = startPos.lat + (targetPos.lat - startPos.lat) * eased;
      const lng = startPos.lng + (targetPos.lng - startPos.lng) * eased;
      riderMarkerRef.current?.setPosition({ lat, lng });
      if (t < 1) {
        animFrameRef.current = requestAnimationFrame(step);
      } else {
        lastRiderPosRef.current = targetPos;
      }
    };

    animFrameRef.current = requestAnimationFrame(step);

    if (followRider) {
      map.panTo(targetPos);
    }
  }, [loadState, rider?.lat, rider?.lng, rider?.heading, followRider]);

  // Sync Admin Fleet multi-partner markers
  useEffect(() => {
    const map = mapRef.current;
    if (loadState !== 'ready' || !map) return;

    const activeIds = new Set(fleetMarkers.map((m) => m.id));
    for (const [id, marker] of fleetMarkerMapRef.current.entries()) {
      if (!activeIds.has(id)) {
        marker.setMap(null);
        fleetMarkerMapRef.current.delete(id);
      }
    }

    const bounds = new google.maps.LatLngBounds();
    fleetMarkers.forEach((m) => {
      const pos = { lat: m.lat, lng: m.lng };
      bounds.extend(pos);
      const existing = fleetMarkerMapRef.current.get(m.id);
      if (existing) {
        existing.setPosition(pos);
        existing.setIcon(buildScooterSvgIcon(m.heading ?? 0, m.active));
      } else {
        const marker = new google.maps.Marker({
          position: pos,
          map,
          title: `${m.label}${m.subtitle ? ` — ${m.subtitle}` : ''}`,
          icon: buildScooterSvgIcon(m.heading ?? 0, m.active),
        });
        fleetMarkerMapRef.current.set(m.id, marker);
      }
    });

    if (fleetMarkers.length > 0 && !hasFittedBoundsRef.current) {
      map.fitBounds(bounds, 70);
      hasFittedBoundsRef.current = true;
    }
  }, [loadState, fleetMarkers]);

  if (loadState === 'fallback') {
    return (
      <EmbedMapFallback
        pickup={pickup}
        dropoff={dropoff}
        rider={rider}
        trail={trail}
        fleetMarkers={fleetMarkers}
        reason={fallbackReason}
        className={className}
      />
    );
  }

  return (
    <div className={`relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 ${className}`}>
      <div ref={containerRef} className="h-full w-full" />
      {loadState === 'loading' && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-50/90 text-sm font-medium text-slate-600">
          Loading Google Maps (India Free Tier)…
        </div>
      )}
      <div className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-zenvego-200 bg-white/95 px-3 py-1 text-xs font-semibold text-zenvego-800 shadow-sm backdrop-blur">
        <ShieldCheck className="h-3.5 w-3.5 text-zenvego-600" />
        <span>Dynamic JS Map ({getSessionDynamicMapLoadCount()}/70k India free)</span>
        <span className="text-slate-400">•</span>
        <span>Routes API: 0</span>
      </div>
    </div>
  );
}
