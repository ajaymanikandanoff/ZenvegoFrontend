# Zenvego Real-Time Delivery Tracking Module

Standalone, plug-and-play **Node.js + TypeScript + Express + Socket.IO + Prisma** backend service for hyperlocal real-time delivery tracking.

## Quick Start (Zero Docker Required)

```bash
cd zenvego-tracking-module
npm install
npx prisma generate
npx prisma db push
npm run db:seed
npm run build
npm start
```

Open the minimal Leaflet test harness at **http://localhost:4050/test-client** (or `http://localhost:4050`).

## Automatic GPS Lifecycle

1. **START (`tracking:start`)**: When the main Zenvego backend transitions an order to `ASSIGNED`, `PICKED_UP`, or `OUT_FOR_DELIVERY` via webhook, the engine starts a `TrackingSession` and immediately emits `tracking:start` to the partner's private room (`partner:{partnerId}`). If the partner socket is offline, `trackingEventBus.notifyPushWakeup()` invokes the registered FCM/APNs wake-up adapter.
2. **ACTIVE (`location:update`)**: Device streams GPS fixes over Socket.IO (or HTTP fallback `POST /api/tracking/partners/me/location`). Engine validates bounds, filters low-accuracy/teleport/stationary jitter, smooths coordinates (EMA), calculates road-adjusted **ETA & remaining distance**, triggers one-shot geofences (`AT_PICKUP`, `ARRIVING_SOON`), buffers breadcrumbs for batched Prisma writes, caches live state in memory + optional Redis, and broadcasts to:
   - Customer private room: `order:{orderId}` (`order:location`, `order:status`, `order:geofence`)
   - Admin Command Center: `admin:fleet` (`fleet:location`, `fleet:status`, `fleet:geofence`)
3. **STOP (`tracking:stop`)**: On `DELIVERED` or `CANCELLED`, the engine flushes all buffered breadcrumbs, archives route summary (`totalDistanceM`, `averageSpeedKmh`, `durationSeconds`, `breadcrumbCount`), clears live tracking flags, and emits `tracking:stop` to shut off GPS polling.

## REST Endpoints

| Method | Path | Auth | Purpose |
|---|---|---|---|
| `GET` | `/api/tracking/health` | Public | DB, Redis/memory store, and Socket.IO stats |
| `POST` | `/api/tracking/dev-token` | Dev only | Mint role JWT (`CUSTOMER`, `PARTNER`, `ADMIN`, `SYSTEM`) |
| `GET` | `/api/tracking/orders` | JWT | Orders scoped to caller role |
| `POST` | `/api/tracking/orders` | ADMIN / SYSTEM / CUSTOMER | Create order |
| `GET` | `/api/tracking/orders/:orderId` | Owner / Assigned Partner / Admin | Live snapshot + ETA + recent trail |
| `GET` | `/api/tracking/orders/:orderId/history` | Owner / Assigned Partner / Admin | Archived route summary & DB breadcrumbs |
| `GET` | `/api/tracking/partners/me/active-task` | PARTNER | App-launch GPS recovery check |
| `POST` | `/api/tracking/partners/me/location` | PARTNER | HTTP fallback for GPS pings |
| `GET` | `/api/tracking/fleet` | ADMIN / SYSTEM | Global fleet overview |
| `POST` | `/api/webhooks/order-status` | HMAC / Secret / SYSTEM JWT | Canonical status transition webhook |
| `POST` | `/api/webhooks/orders/:orderId/{accept,pickup,dispatch,deliver,cancel}` | HMAC / Secret / SYSTEM JWT | Convenience lifecycle webhooks |

## Android Foreground Location Service Hook

Every `tracking:start` signal includes a `config` object (`AndroidLocationHookConfig`) containing `notificationTitle`, `notificationBody`, `intervalMs`, `fastestIntervalMs`, `smallestDisplacementM`, `maxAccuracyM`, and `webOptions` for `navigator.geolocation.watchPosition`.

On Android:
1. On receiving `tracking:start` (Socket.IO or high-priority FCM data push), launch a `ForegroundService` with `foregroundServiceType="location"` using `FusedLocationProviderClient` configured with `signal.config`.
2. On app cold start, call `GET /api/tracking/partners/me/active-task` to resume tracking if `shouldTrackGps === true`.
3. On receiving `tracking:stop`, stop location updates and call `stopForeground(STOP_FOREGROUND_REMOVE)`.

## Switching to PostgreSQL / PostGIS or Redis

- **Redis**: Set `REDIS_URL=redis://localhost:6379` in `.env` — the store switches automatically to `redis+memory` mode.
- **PostgreSQL**: Change `provider = "postgresql"` in `prisma/schema.prisma`, update `DATABASE_URL`, and run `npx prisma migrate dev`.
