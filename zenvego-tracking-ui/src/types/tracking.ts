/**
 * Shared TypeScript contracts matching Phase 1 `zenvego-tracking-module`.
 */

export type UserRole = 'CUSTOMER' | 'PARTNER' | 'ADMIN' | 'SYSTEM';

export type OrderStatus =
  | 'PENDING'
  | 'ASSIGNED'
  | 'PICKED_UP'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface BreadcrumbPoint {
  lat: number;
  lng: number;
  heading: number | null;
  speedKmh: number | null;
  accuracyM: number | null;
  remainingM: number | null;
  etaSeconds: number | null;
  source: 'SOCKET' | 'HTTP_FALLBACK';
  recordedAt: string;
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
  source: 'SOCKET' | 'HTTP_FALLBACK';
  timestamp: string;
}

export interface TrackingStartSignal {
  action: 'START';
  sessionId: string;
  orderId: string;
  orderNumber: string;
  orderStatus: OrderStatus;
  pickup: GeoPoint & { address: string; growerName: string };
  dropoff: GeoPoint & { address: string; customerName: string };
  itemsSummary: string | null;
  config: {
    notificationTitle: string;
    notificationBody: string;
    intervalMs: number;
    fastestIntervalMs: number;
    smallestDisplacementM: number;
    maxAccuracyM: number;
    webOptions: PositionOptions;
  };
  emittedAt: string;
}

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

export interface OrderStatusBroadcast {
  orderId: string;
  orderNumber: string;
  status: OrderStatus;
  partnerId: string | null;
  partnerName: string | null;
  sessionId: string | null;
  sessionStatus: string | null;
  isTrackingActive: boolean;
  timestamp: string;
}

export interface GeofenceBroadcast {
  sessionId: string;
  orderId: string;
  orderNumber: string;
  partnerId: string;
  type: 'AT_PICKUP' | 'ARRIVING_SOON';
  distanceM: number;
  message: string;
  timestamp: string;
}

export interface OrderSummary {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  growerName: string;
  partnerId: string | null;
  status: OrderStatus;
  itemsSummary: string | null;
  pickupAddress: string;
  pickupLat: number;
  pickupLng: number;
  dropoffAddress: string;
  dropoffLat: number;
  dropoffLng: number;
  partner?: { id: string; name: string; vehicleType: string } | null;
}

export interface PartnerSummary {
  id: string;
  name: string;
  phone: string;
  vehicleType: string;
  vehicleNumber: string | null;
  isOnline: boolean;
  isTrackingActive: boolean;
  activeOrderId: string | null;
  lastLat: number | null;
  lastLng: number | null;
}

export interface OrderTrackingSnapshot {
  order: OrderSummary & {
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
    status: string;
    totalDistanceM: number;
    averageSpeedKmh: number;
    breadcrumbCount: number;
    durationSeconds: number | null;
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
