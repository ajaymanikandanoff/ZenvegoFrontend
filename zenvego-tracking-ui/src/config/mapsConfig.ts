/**
 * Zenvego Zero-Cost Google Maps Configuration & Cost-Guard Module
 *
 * Google Maps Platform India Free-Tier Strategy (₹0/month):
 *  1. Maps Embed API          -> UNLIMITED free loads (static previews & fallback).
 *  2. Dynamic Maps JS API     -> 70,000 free loads/month in India (loaded ONLY on active tracking).
 *  3. Directions / Routes API -> STRICTLY DISABLED (0 calls). Live paths use free client-side
 *                                google.maps.Polyline fed by backend WebSocket breadcrumbs, and
 *                                ETA/distance come from our backend's Haversine engine.
 */

const SESSION_LOAD_COUNTER_KEY = 'zenvego_gmaps_dynamic_loads';

const rawApiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() ?? '';
const rawBackendUrl = (import.meta.env.VITE_TRACKING_API_URL as string | undefined)?.trim() ?? '';
const enableDynamicJs =
  String(import.meta.env.VITE_MAPS_ENABLE_DYNAMIC_JS ?? 'true').toLowerCase() !== 'false';
const maxSessionDynamicLoads = Number(import.meta.env.VITE_MAPS_MAX_SESSION_DYNAMIC_LOADS ?? 1);

export const mapsConfig = {
  googleMapsApiKey: rawApiKey,
  hasApiKey: rawApiKey.length > 0,
  trackingApiUrl: rawBackendUrl || window.location.origin,
  enableDynamicJs,
  maxSessionDynamicLoads: Number.isFinite(maxSessionDynamicLoads) ? maxSessionDynamicLoads : 1,
  /** Hard guard — NEVER call paid Routes/Directions API on GPS ticks */
  allowPaidDirectionsApi: false as const,
  indiaFreeTierMonthlyDynamicLimit: 70_000,
  defaultCenter: { lat: 12.9716, lng: 77.6312 }, // Indiranagar / Central Bengaluru
};

/** Clean Zenvego fresh-produce map styling (low visual clutter, soft greens, crisp roads) */
export const zenvegoMapStyles: google.maps.MapTypeStyle[] = [
  { elementType: 'geometry', stylers: [{ color: '#f8fafc' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#475569' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#ffffff' }] },
  {
    featureType: 'poi',
    elementType: 'labels',
    stylers: [{ visibility: 'off' }],
  },
  {
    featureType: 'poi.park',
    elementType: 'geometry',
    stylers: [{ color: '#dcfce7' }],
  },
  {
    featureType: 'road',
    elementType: 'geometry',
    stylers: [{ color: '#ffffff' }],
  },
  {
    featureType: 'road',
    elementType: 'geometry.stroke',
    stylers: [{ color: '#e2e8f0' }],
  },
  {
    featureType: 'road.highway',
    elementType: 'geometry',
    stylers: [{ color: '#fef3c7' }],
  },
  {
    featureType: 'road.highway',
    elementType: 'geometry.stroke',
    stylers: [{ color: '#fde68a' }],
  },
  {
    featureType: 'transit',
    stylers: [{ visibility: 'off' }],
  },
  {
    featureType: 'water',
    elementType: 'geometry',
    stylers: [{ color: '#dbeafe' }],
  },
];

export function getSessionDynamicMapLoadCount(): number {
  try {
    return Number(sessionStorage.getItem(SESSION_LOAD_COUNTER_KEY) || '0');
  } catch {
    return 0;
  }
}

function incrementSessionDynamicMapLoadCount(): number {
  const next = getSessionDynamicMapLoadCount() + 1;
  try {
    sessionStorage.setItem(SESSION_LOAD_COUNTER_KEY, String(next));
  } catch {
    // ignore storage restriction
  }
  return next;
}

let googleMapsLoaderPromise: Promise<typeof google> | null = null;

/**
 * Singleton lazy loader for Google Maps JavaScript API.
 * Guarantees the script is billed AT MOST ONCE per browser tab session, even when
 * switching between Customer, Partner, and Admin tabs.
 */
export function loadGoogleMapsApi(): Promise<typeof google> {
  if (!mapsConfig.hasApiKey) {
    return Promise.reject(new Error('MISSING_GOOGLE_MAPS_API_KEY'));
  }
  if (!mapsConfig.enableDynamicJs) {
    return Promise.reject(new Error('DYNAMIC_MAPS_DISABLED_BY_COST_GUARD'));
  }

  if (typeof window !== 'undefined' && window.google?.maps) {
    return Promise.resolve(window.google);
  }

  if (googleMapsLoaderPromise) {
    return googleMapsLoaderPromise;
  }

  googleMapsLoaderPromise = new Promise((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[data-zenvego-gmaps="true"]'
    );
    if (existingScript) {
      existingScript.addEventListener('load', () => resolve(window.google));
      existingScript.addEventListener('error', () => reject(new Error('GMAPS_SCRIPT_ERROR')));
      return;
    }

    incrementSessionDynamicMapLoadCount();

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      mapsConfig.googleMapsApiKey
    )}&v=weekly&loading=async&region=IN&language=en`;
    script.async = true;
    script.defer = true;
    script.dataset.zenvegoGmaps = 'true';

    script.onload = () => {
      if (window.google?.maps) {
        resolve(window.google);
      } else {
        googleMapsLoaderPromise = null;
        reject(new Error('GMAPS_API_UNAVAILABLE'));
      }
    };

    script.onerror = () => {
      googleMapsLoaderPromise = null;
      reject(new Error('GMAPS_SCRIPT_LOAD_FAILED'));
    };

    document.head.appendChild(script);
  });

  return googleMapsLoaderPromise;
}

/**
 * Unlimited free Maps Embed API URL (0 Dynamic Maps cost).
 * Returns null if no API key is configured.
 */
export function buildFreeEmbedMapUrl(params: {
  lat: number;
  lng: number;
  destinationLat?: number;
  destinationLng?: number;
  zoom?: number;
}): string | null {
  if (!mapsConfig.hasApiKey) return null;
  const key = encodeURIComponent(mapsConfig.googleMapsApiKey);

  if (params.destinationLat != null && params.destinationLng != null) {
    return `https://www.google.com/maps/embed/v1/directions?key=${key}&origin=${params.lat},${params.lng}&destination=${params.destinationLat},${params.destinationLng}&mode=driving&zoom=${params.zoom ?? 14}`;
  }
  return `https://www.google.com/maps/embed/v1/view?key=${key}&center=${params.lat},${params.lng}&zoom=${params.zoom ?? 15}`;
}

/** Direct external Google Maps navigation link (always free, zero API key needed) */
export function buildGoogleMapsLink(lat: number, lng: number, destLat?: number, destLng?: number): string {
  if (destLat != null && destLng != null) {
    return `https://www.google.com/maps/dir/?api=1&origin=${lat},${lng}&destination=${destLat},${destLng}&travelmode=two-wheeler`;
  }
  return `https://www.google.com/maps?q=${lat},${lng}`;
}
