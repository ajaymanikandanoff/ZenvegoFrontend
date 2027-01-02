/**
 * Shared DTOs, enums, REST contracts, and Socket.IO event definitions
 * for the Zenvego Real-Time Delivery Tracking Module.
 *
 * Exportable directly to the main Zenvego web/mobile frontend.
 */

export type UserRole = 'CUSTOMER' | 'PARTNER' | 'ADMIN' | 'SYSTEM';

export type OrderStatus =
  | 'PENDING'
  | 'ASSIGNED'
  | 'PICKED_UP'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export type TrackingSessionStatus = 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'CANCELLED';

export type LocationSource = 'SOCKET' | 'HTTP_FALLBACK';

export type GeofenceEventType = 'AT_PICKUP' | 'ARRIVING_SOON';

/** Order statuses that require active GPS tracking on the delivery partner device. */
export const TRACKING_ACTIVE_STATUSES: ReadonlySet<OrderStatus> = new Set([
  'ASSIGNED',
  'PICKED_UP',
  'OUT_FOR_DELIVERY',
]);

/** Terminal order statuses that immediately shut down GPS tracking and archive the session. */
export const TRACKING_STOP_STATUSES: ReadonlySet<OrderStatus> = new Set([
  'DELIVERED',
  'CANCELLED',
]);

export interface AuthTokenPayload {
  sub: string; // customerId | partnerId | adminId | serviceId
  role: UserRole;
  name?: string;
  iat?: number;
  exp?: number;
}

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface IncomingLocationPayload {
  orderId?: string;
  lat: number;
  lng: number;
  heading?: number | null;
  speed?: number | null; // km/h (if speedUnit is 'mps', engine converts to km/h)
  speedUnit?: 'kmh' | 'mps';
  accuracy?: number | null; // meters
  timestamp?: number | string; // epoch ms or ISO string
}

export interface BreadcrumbPoint {
  lat: number;
  lng: number;
  heading: number | null;
  speedKmh: number | null;
  accuracyM: number | null;
  remainingM: number | null;
  etaSeconds: number | null;
  source: LocationSource;
  recordedAt: string; // ISO-8601
}

export interface LiveLocationBroadcast {
  sessionId: string;
  orderId: string;
  orderNumber: string;
  orderStatus: OrderStatus;
  partnerId: string;
  partnerName: string;
  lat: number;
  lng: number;
  rawLat: number;
  rawLng: number;
  heading: number | null;
  speedKmh: number;
  accuracyM: number | null;
  target: 'PICKUP' | 'DROPOFF';
  targetLocation: GeoPoint;
  remainingDistanceM: number;
  remainingDistanceText: string;
  etaSeconds: number;
  etaText: string;
  totalDistanceM: number;
  source: LocationSource;
  timestamp: string; // ISO-8601
}

export interface AndroidLocationHookConfig {
  /** Recommended foreground notification channel/title for Android */
  notificationTitle: string;
  notificationBody: string;
  /** High-accuracy interval while moving (ms) */
  intervalMs: number;
  /** Minimum fastest interval accepted (ms) */
  fastestIntervalMs: number;
  /** Minimum displacement filter (meters) */
  smallestDisplacementM: number;
  /** Maximum acceptable GPS accuracy (meters) */
  maxAccuracyM: number;
  /** Web/PWA navigator.geolocation options */
  webOptions: {
    enableHighAccuracy: boolean;
    maximumAge: number;
    timeout: number;
  };
}

/** Emitted by backend to partner:{partnerId} to turn GPS polling ON */
export interface TrackingStartSignal {
  action: 'START';
  sessionId: string;
  orderId: string;
  orderNumber: string;
  orderStatus: OrderStatus;
  pickup: GeoPoint & { address: string; growerName: string };
  dropoff: GeoPoint & { address: string; customerName: string };
  itemsSummary: string | null;
  config: AndroidLocationHookConfig;
  emittedAt: string;
}

/** Emitted by backend to partner:{partnerId} to turn GPS polling OFF */
export interface TrackingStopSignal {
  action: 'STOP';
  sessionId: string;
  orderId: string;
  orderNumber: string;
  reason: 'DELIVERED' | 'CANCELLED' | 'REASSIGNED' | 'ADMIN_OVERRIDE';
  summary: {
    totalDistanceM: number;
    averageSpeedKmh: number;
    durationSeconds: number;
    breadcrumbCount: number;
  };
  emittedAt: string;
}

export interface GeofenceBroadcast {
  sessionId: string;
  orderId: string;
  orderNumber: string;
  partnerId: string;
  type: GeofenceEventType;
  distanceM: number;
  message: string;
  timestamp: string;
}

export interface OrderStatusBroadcast {
  orderId: string;
  orderNumber: string;
  status: OrderStatus;
  partnerId: string | null;
  partnerName: string | null;
  sessionId: string | null;
  sessionStatus: TrackingSessionStatus | null;
  isTrackingActive: boolean;
  timestamp: string;
}

export interface PartnerGpsStatusPayload {
  orderId?: string;
  active: boolean;
  permissionState?: 'granted' | 'denied' | 'prompt' | 'unknown';
  mode?: 'WEB_WATCH_POSITION' | 'ANDROID_FOREGROUND_SERVICE' | 'IOS_BACKGROUND' | 'SIMULATOR';
  errorMessage?: string;
  timestamp?: string;
}

export interface TrackingAck {
  ok: boolean;
  code?: string;
  message?: string;
  accepted?: boolean;
  data?: unknown;
}

export interface OrderTrackingSnapshot {
  order: {
    id: string;
    orderNumber: string;
    customerId: string;
    customerName: string;
    growerName: string;
    status: OrderStatus;
    itemsSummary: string | null;
    pickupAddress: string;
    pickupLat: number;
    pickupLng: number;
    dropoffAddress: string;
    dropoffLat: number;
    dropoffLng: number;
    assignedAt: string | null;
    pickedUpAt: string | null;
    dispatchedAt: string | null;
    deliveredAt: string | null;
    cancelledAt: string | null;
  };
  partner: {
    id: string;
    name: string;
    phone: string;
    vehicleType: string;
    vehicleNumber: string | null;
    isOnline: boolean;
    isTrackingActive: boolean;
  } | null;
  session: {
    id: string;
    status: TrackingSessionStatus;
    startTrigger: string;
    stopReason: string | null;
    startedAt: string;
    endedAt: string | null;
    durationSeconds: number | null;
    totalDistanceM: number;
    averageSpeedKmh: number;
    breadcrumbCount: number;
    arrivedPickup: boolean;
    arrivingSoon: boolean;
  } | null;
  liveLocation: LiveLocationBroadcast | null;
  recentTrail: BreadcrumbPoint[];
}

export interface FleetMemberSnapshot {
  partnerId: string;
  name: string;
  phone: string;
  vehicleType: string;
  vehicleNumber: string | null;
  isOnline: boolean;
  isTrackingActive: boolean;
  activeOrderId: string | null;
  activeOrderNumber: string | null;
  orderStatus: OrderStatus | null;
  customerName: string | null;
  lat: number | null;
  lng: number | null;
  heading: number | null;
  speedKmh: number | null;
  accuracyM: number | null;
  remainingDistanceM: number | null;
  remainingDistanceText: string | null;
  etaSeconds: number | null;
  etaText: string | null;
  lastSeenAt: string | null;
}

export interface OrderStatusWebhookInput {
  orderId: string;
  status: OrderStatus;
  partnerId?: string | null;
  cancelReason?: string;
  timestamp?: string;
}

export interface LocationIngestResult {
  accepted: boolean;
  reason?:
    | 'NO_ACTIVE_SESSION'
    | 'INVALID_COORDINATE'
    | 'LOW_ACCURACY'
    | 'TELEPORT_SPIKE'
    | 'STATIONARY_JITTER'
    | 'OUT_OF_ORDER_TIMESTAMP';
  broadcast?: LiveLocationBroadcast;
  geofenceEvent?: GeofenceBroadcast;
}

/** Socket.IO typed event maps */
export interface ServerToClientEvents {
  'tracking:start': (payload: TrackingStartSignal) => void;
  'tracking:stop': (payload: TrackingStopSignal) => void;
  'order:location': (payload: LiveLocationBroadcast) => void;
  'order:status': (payload: OrderStatusBroadcast) => void;
  'order:geofence': (payload: GeofenceBroadcast) => void;
  'order:snapshot': (payload: OrderTrackingSnapshot) => void;
  'fleet:snapshot': (payload: { partners: FleetMemberSnapshot[]; activeSessions: number; timestamp: string }) => void;
  'fleet:location': (payload: LiveLocationBroadcast) => void;
  'fleet:status': (payload: OrderStatusBroadcast) => void;
  'fleet:geofence': (payload: GeofenceBroadcast) => void;
  'partner:gps_status': (payload: PartnerGpsStatusPayload & { partnerId: string; partnerName: string }) => void;
  'tracking:error': (payload: { code: string; message: string }) => void;
}

export interface ClientToServerEvents {
  'order:join': (payload: { orderId: string }, ack?: (res: TrackingAck) => void) => void;
  'order:leave': (payload: { orderId: string }, ack?: (res: TrackingAck) => void) => void;
  'location:update': (payload: IncomingLocationPayload, ack?: (res: TrackingAck) => void) => void;
  'tracking:gps_status': (payload: PartnerGpsStatusPayload, ack?: (res: TrackingAck) => void) => void;
  'fleet:join': (ack?: (res: TrackingAck) => void) => void;
  'ping:health': (ack?: (res: { ok: boolean; serverTime: string }) => void) => void;
}

export interface InterServerEvents {
  ping: () => void;
}

export interface SocketData {
  user: AuthTokenPayload;
  joinedOrders: Set<string>;
}
