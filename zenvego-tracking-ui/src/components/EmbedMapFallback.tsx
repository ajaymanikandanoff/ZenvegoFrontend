import { useMemo, useState } from 'react';
import { ExternalLink, Layers, Navigation, ShieldCheck } from 'lucide-react';
import { buildFreeEmbedMapUrl, buildGoogleMapsLink } from '../config/mapsConfig';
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

/**
 * Zero-cost fallback map renderer:
 *  - When an API key is provided: supports toggling the UNLIMITED FREE Google Maps Embed API iframe.
 *  - When no API key is configured: renders a crisp, interactive Zenvego SVG coordinate canvas
 *    that draws real pickup/dropoff pins, live WebSocket Polyline trail, rotating scooter markers,
 *    and pan/zoom telemetry with ₹0 billing and zero console errors.
 */
export function EmbedMapFallback({
  pickup,
  dropoff,
  rider,
  trail = [],
  fleetMarkers = [],
  reason,
  className = 'h-full w-full',
}: EmbedMapFallbackProps) {
  const [viewMode, setViewMode] = useState<'canvas' | 'embed'>('canvas');
  const [selectedFleetId, setSelectedFleetId] = useState<string | null>(null);

  const embedUrl = useMemo(() => {
    if (pickup && dropoff) {
      return buildFreeEmbedMapUrl({
        lat: rider?.lat ?? pickup.lat,
        lng: rider?.lng ?? pickup.lng,
        destinationLat: dropoff.lat,
        destinationLng: dropoff.lng,
      });
    }
    const first = fleetMarkers[0] ?? rider ?? pickup ?? dropoff;
    if (first) {
      return buildFreeEmbedMapUrl({ lat: first.lat, lng: first.lng, zoom: 13 });
    }
    return null;
  }, [pickup, dropoff, rider, fleetMarkers]);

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

  // Project WGS-84 coordinates smoothly onto a 1000 x 620 SVG viewport
  const projection = useMemo(() => {
    const W = 1000;
    const H = 620;
    const PAD = 90;

    const allPoints: GeoPoint[] = [];
    if (pickup) allPoints.push(pickup);
    if (dropoff) allPoints.push(dropoff);
    if (rider) allPoints.push(rider);
    trail.forEach((p) => allPoints.push(p));
    fleetMarkers.forEach((m) => allPoints.push({ lat: m.lat, lng: m.lng }));

    if (allPoints.length === 0) {
      allPoints.push({ lat: 12.9784, lng: 77.6408 }, { lat: 12.9345, lng: 77.6101 });
    }

    let minLat = Math.min(...allPoints.map((p) => p.lat));
    let maxLat = Math.max(...allPoints.map((p) => p.lat));
    let minLng = Math.min(...allPoints.map((p) => p.lng));
    let maxLng = Math.max(...allPoints.map((p) => p.lng));

    const latSpan = Math.max(maxLat - minLat, 0.012);
    const lngSpan = Math.max(maxLng - minLng, 0.016);
    const midLat = (minLat + maxLat) / 2;
    const midLng = (minLng + maxLng) / 2;

    minLat = midLat - latSpan * 0.62;
    maxLat = midLat + latSpan * 0.62;
    minLng = midLng - lngSpan * 0.62;
    maxLng = midLng + lngSpan * 0.62;

    const toXY = (pt: GeoPoint) => {
      const x = PAD + ((pt.lng - minLng) / (maxLng - minLng)) * (W - PAD * 2);
      const y = H - PAD - ((pt.lat - minLat) / (maxLat - minLat)) * (H - PAD * 2);
      return { x, y };
    };

    return { W, H, toXY, minLat, maxLat, minLng, maxLng };
  }, [pickup, dropoff, rider, trail, fleetMarkers]);

  const trailPointsStr = useMemo(
    () =>
      trail
        .map((p) => {
          const { x, y } = projection.toXY(p);
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(' '),
    [trail, projection]
  );

  const activeFleetMarker = fleetMarkers.find((m) => m.id === selectedFleetId) ?? null;

  return (
    <div className={`relative overflow-hidden rounded-2xl border border-slate-200 bg-[#eef5ef] ${className}`}>
      {/* Top-left Zero-Cost Guard Badge */}
      <div className="absolute left-3 top-3 z-20 flex flex-wrap items-center gap-2">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-zenvego-200 bg-white/95 px-3 py-1 text-xs font-semibold text-zenvego-800 shadow-sm backdrop-blur">
          <ShieldCheck className="h-3.5 w-3.5 text-zenvego-600" />
          <span>₹0 Fallback Mode</span>
          <span className="text-slate-400">•</span>
          <span className="text-slate-600">{reason || 'No Billing Key Needed'}</span>
        </div>

        {embedUrl && (
          <button
            type="button"
            onClick={() => setViewMode((m) => (m === 'canvas' ? 'embed' : 'canvas'))}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
          >
            <Layers className="h-3.5 w-3.5" />
            {viewMode === 'canvas' ? 'Switch to Free Embed Iframe' : 'Switch to Live Canvas'}
          </button>
        )}
      </div>

      {/* Top-right external Google Maps navigation link (always free) */}
      <a
        href={externalLink}
        target="_blank"
        rel="noreferrer"
        className="absolute right-3 top-3 z-20 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
      >
        <ExternalLink className="h-3.5 w-3.5" />
        Open in Google Maps
      </a>

      {viewMode === 'embed' && embedUrl ? (
        <iframe
          title="Zenvego Free Google Maps Embed"
          src={embedUrl}
          className="h-full w-full border-0"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      ) : (
        <svg
          viewBox={`0 0 ${projection.W} ${projection.H}`}
          className="h-full w-full select-none"
          preserveAspectRatio="xMidYMid slice"
        >
          <defs>
            <pattern id="zv-grid" width="48" height="48" patternUnits="userSpaceOnUse">
              <path d="M 48 0 L 0 0 0 48" fill="none" stroke="#d5e4d8" strokeWidth="1" />
            </pattern>
            <filter id="zv-shadow" x="-30%" y="-30%" width="160%" height="160%">
              <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#0f172a" floodOpacity="0.22" />
            </filter>
          </defs>

          {/* Stylized hyperlocal Bengaluru street & park canvas */}
          <rect width={projection.W} height={projection.H} fill="#f1f7f2" />
          <rect width={projection.W} height={projection.H} fill="url(#zv-grid)" />
          <path d="M -20 190 Q 320 260 1040 160" fill="none" stroke="#ffffff" strokeWidth="16" strokeLinecap="round" />
          <path d="M 160 -20 Q 260 310 190 640" fill="none" stroke="#ffffff" strokeWidth="12" strokeLinecap="round" />
          <path d="M 650 -20 Q 610 310 730 640" fill="none" stroke="#ffffff" strokeWidth="14" strokeLinecap="round" />
          <path d="M -20 460 Q 480 390 1040 490" fill="none" stroke="#fef3c7" strokeWidth="10" strokeLinecap="round" />
          <circle cx="820" cy="180" r="68" fill="#dcfce7" opacity="0.7" />
          <circle cx="190" cy="460" r="54" fill="#dbeafe" opacity="0.7" />

          {/* Planned straight-line corridor (Pickup -> Dropoff) */}
          {pickup && dropoff && (() => {
            const p = projection.toXY(pickup);
            const d = projection.toXY(dropoff);
            return (
              <line
                x1={p.x}
                y1={p.y}
                x2={d.x}
                y2={d.y}
                stroke="#94a3b8"
                strokeWidth="3"
                strokeDasharray="8 8"
              />
            );
          })()}

          {/* Live WebSocket Polyline trail */}
          {trail.length > 1 && (
            <>
              <polyline
                points={trailPointsStr}
                fill="none"
                stroke="#bbf7d0"
                strokeWidth="12"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <polyline
                points={trailPointsStr}
                fill="none"
                stroke="#16a34a"
                strokeWidth="5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </>
          )}

          {/* Pickup Marker (Grower) */}
          {pickup && (() => {
            const { x, y } = projection.toXY(pickup);
            return (
              <g transform={`translate(${x}, ${y})`} filter="url(#zv-shadow)">
                <circle r="15" fill="#d97706" stroke="#ffffff" strokeWidth="3" />
                <text y="4" textAnchor="middle" fill="#fff" fontSize="11" fontWeight="700">G</text>
                <rect x="-54" y="20" width="108" height="22" rx="11" fill="#ffffff" stroke="#fde68a" />
                <text y="34" textAnchor="middle" fill="#92400e" fontSize="11" fontWeight="700">
                  {pickup.label || 'Grower Pickup'}
                </text>
              </g>
            );
          })()}

          {/* Dropoff Marker (Customer) */}
          {dropoff && (() => {
            const { x, y } = projection.toXY(dropoff);
            return (
              <g transform={`translate(${x}, ${y})`} filter="url(#zv-shadow)">
                <circle r="15" fill="#1d4ed8" stroke="#ffffff" strokeWidth="3" />
                <text y="4" textAnchor="middle" fill="#fff" fontSize="11" fontWeight="700">C</text>
                <rect x="-54" y="20" width="108" height="22" rx="11" fill="#ffffff" stroke="#bfdbfe" />
                <text y="34" textAnchor="middle" fill="#1e40af" fontSize="11" fontWeight="700">
                  {dropoff.label || 'Customer Dropoff'}
                </text>
              </g>
            );
          })()}

          {/* Single Active Rider Marker (rotating chevron/scooter) */}
          {rider && (() => {
            const { x, y } = projection.toXY(rider);
            const rot = rider.heading ?? 0;
            return (
              <g transform={`translate(${x}, ${y})`} style={{ transition: 'transform 0.8s ease-out' }}>
                <circle r="24" fill="#16a34a" opacity="0.22" className="zv-pulse-ring" />
                <g transform={`rotate(${rot})`} filter="url(#zv-shadow)">
                  <circle r="17" fill="#15803d" stroke="#ffffff" strokeWidth="3" />
                  <polygon points="0,-10 7,7 0,3 -7,7" fill="#ffffff" />
                </g>
                <rect x="-52" y="-44" width="104" height="22" rx="11" fill="#14532d" />
                <text y="-29" textAnchor="middle" fill="#ffffff" fontSize="11" fontWeight="700">
                  {rider.label || 'Delivery Partner'}
                </text>
              </g>
            );
          })()}

          {/* Admin Fleet Multi-Partner Markers */}
          {fleetMarkers.map((m) => {
            const { x, y } = projection.toXY({ lat: m.lat, lng: m.lng });
            const rot = m.heading ?? 0;
            return (
              <g
                key={m.id}
                transform={`translate(${x}, ${y})`}
                onClick={() => setSelectedFleetId(m.id === selectedFleetId ? null : m.id)}
                style={{ cursor: 'pointer', transition: 'transform 0.7s ease-out' }}
              >
                {m.active && <circle r="22" fill="#16a34a" opacity="0.22" className="zv-pulse-ring" />}
                <g transform={`rotate(${rot})`} filter="url(#zv-shadow)">
                  <circle r="15" fill={m.active ? '#15803d' : '#64748b'} stroke="#ffffff" strokeWidth="3" />
                  <polygon points="0,-8 6,6 0,2 -6,6" fill="#ffffff" />
                </g>
                <rect x="-46" y="19" width="92" height="20" rx="10" fill="#ffffff" stroke={m.active ? '#bbf7d0' : '#e2e8f0'} />
                <text y="33" textAnchor="middle" fill="#0f172a" fontSize="10" fontWeight="700">
                  {m.label}
                </text>
              </g>
            );
          })}
        </svg>
      )}

      {/* Interactive Fleet Selection Tooltip */}
      {activeFleetMarker && (
        <div className="absolute bottom-14 left-3 z-20 rounded-xl border border-slate-200 bg-white/95 px-3 py-2 text-xs shadow-md backdrop-blur">
          <div className="font-bold text-slate-900">{activeFleetMarker.label}</div>
          <div className="text-slate-600">{activeFleetMarker.subtitle || (activeFleetMarker.active ? 'Live Tracking ON' : 'Idle')}</div>
          <div className="mt-0.5 font-mono text-[10px] text-slate-400">
            {activeFleetMarker.lat.toFixed(5)}, {activeFleetMarker.lng.toFixed(5)}
          </div>
        </div>
      )}

      {/* Bottom Telemetry Strip */}
      <div className="absolute bottom-3 left-3 right-3 z-10 flex items-center justify-between gap-2 text-[11px] font-medium text-slate-600">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 shadow-sm backdrop-blur">
          <Navigation className="h-3 w-3 text-zenvego-600" />
          {rider
            ? `Live: ${rider.lat.toFixed(5)}, ${rider.lng.toFixed(5)}${rider.heading != null ? ` • ${Math.round(rider.heading)}°` : ''}`
            : fleetMarkers.length > 0
              ? `Showing ${fleetMarkers.length} fleet partner(s)`
              : 'Waiting for first GPS fix'}
        </div>
        <div className="hidden rounded-full bg-white/90 px-2.5 py-1 text-slate-500 shadow-sm backdrop-blur sm:block">
          Routes API Calls: <strong className="text-zenvego-700">0 (Polyline Only)</strong>
        </div>
      </div>
    </div>
  );
}
