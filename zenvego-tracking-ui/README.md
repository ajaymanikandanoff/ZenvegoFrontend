# Zenvego Zero-Cost Google Maps Tracking UI (Phase 2)

Vite + React + TypeScript + Tailwind CSS frontend integrated with the Phase 1 `zenvego-tracking-module` backend (`/api/v1/tracking/*`, `/api/v1/webhooks/*`, Socket.IO).

## India Free-Tier Cost Guards (₹0 Monthly Bill)

- **Maps Embed API**: Unlimited free loads via `EmbedMapFallback.tsx` (`buildFreeEmbedMapUrl()`).
- **Dynamic Maps JS API**: Loaded lazily **at most once per browser session** via `loadGoogleMapsApi()` in `src/config/mapsConfig.ts` (70,000 free loads/month in India).
- **Zero Paid Routes/Directions API Calls**: Live moving trails are drawn with free client-side `google.maps.Polyline` fed directly by WebSocket breadcrumbs, and ETA/distance come from the Phase 1 backend's Haversine engine.
- **No-Key Fallback Mode**: When `VITE_GOOGLE_MAPS_API_KEY` is blank, the app runs automatically on an interactive Zenvego SVG coordinate canvas (plotting real grower/customer pins, live trail polyline, rotating scooter markers, and fleet tooltips) with zero console errors or billing keys required.

## Quick Start

```bash
cd zenvego-tracking-ui
cp .env.example .env
npm install
npm run dev
```

Default `.env` connects to the Phase 1 backend at `http://localhost:4050` (supports both `/api/v1/tracking/*` and `/api/tracking/*`).
