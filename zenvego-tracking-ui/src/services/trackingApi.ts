import { mapsConfig } from '../config/mapsConfig';
import {
  FleetMemberSnapshot,
  OrderSummary,
  OrderTrackingSnapshot,
  PartnerSummary,
  TrackingStartSignal,
  UserRole,
} from '../types/tracking';

const API_BASE = `${mapsConfig.trackingApiUrl.replace(/\/$/, '')}/api/v1/tracking`;
const WEBHOOK_BASE = `${mapsConfig.trackingApiUrl.replace(/\/$/, '')}/api/v1/webhooks`;

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = data?.error?.message || `HTTP ${res.status}`;
    throw new Error(message);
  }
  return data as T;
}

export async function checkBackendHealth(): Promise<{
  ok: boolean;
  service: string;
  database: string;
  store: { mode: string; activeSessions: number };
}> {
  return requestJson(`${API_BASE}/health`);
}

export async function fetchDevCatalog(): Promise<{
  ok: boolean;
  orders: OrderSummary[];
  partners: PartnerSummary[];
}> {
  return requestJson(`${API_BASE}/dev-catalog`);
}

export async function mintDevToken(
  sub: string,
  role: UserRole,
  name?: string
): Promise<string> {
  const data = await requestJson<{ ok: boolean; token: string }>(`${API_BASE}/dev-token`, {
    method: 'POST',
    body: JSON.stringify({ sub, role, name }),
  });
  return data.token;
}

export async function fetchOrderTrackingSnapshot(
  orderId: string,
  token: string
): Promise<OrderTrackingSnapshot> {
  const data = await requestJson<{ ok: boolean; snapshot: OrderTrackingSnapshot }>(
    `${API_BASE}/orders/${encodeURIComponent(orderId)}`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  return data.snapshot;
}

export async function fetchPartnerActiveTask(
  token: string
): Promise<{ shouldTrackGps: boolean; trackingConfig: TrackingStartSignal | null }> {
  return requestJson(`${API_BASE}/partners/me/active-task`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function sendPartnerLocationFallback(
  token: string,
  payload: {
    orderId?: string;
    lat: number;
    lng: number;
    accuracy?: number | null;
    speed?: number | null;
    speedUnit?: 'kmh' | 'mps';
    heading?: number | null;
    timestamp?: number;
  }
): Promise<{ ok: boolean; accepted: boolean; reason: string | null }> {
  return requestJson(`${API_BASE}/partners/me/location`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
}

export async function fetchFleetSnapshot(token: string): Promise<{
  partners: FleetMemberSnapshot[];
  activeSessions: number;
  timestamp: string;
}> {
  return requestJson(`${API_BASE}/fleet`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function triggerOrderLifecycleWebhook(
  orderId: string,
  action: 'accept' | 'pickup' | 'dispatch' | 'deliver' | 'cancel',
  token: string,
  body?: { partnerId?: string; cancelReason?: string }
): Promise<{
  ok: boolean;
  trackingAction: string;
  order: OrderSummary;
}> {
  return requestJson(`${WEBHOOK_BASE}/orders/${encodeURIComponent(orderId)}/${action}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(body ?? {}),
  });
}
