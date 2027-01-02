const TRACKING_URL = process.env.TRACKING_SERVICE_URL || 'http://localhost:4050'
const WEBHOOK_SECRET = process.env.TRACKING_WEBHOOK_SECRET || 'replace-with-zenvego-webhook-shared-secret'
const JWT_SECRET = process.env.TRACKING_JWT_SECRET

async function postWebhook(path: string, body: object) {
  try {
    await fetch(`${TRACKING_URL}/api/webhooks${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-secret': WEBHOOK_SECRET,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(2500),
    })
  } catch {
    // Non-blocking: main order flow continues even if tracking module is offline
  }
}

export async function syncOrderToTrackingModule(input: {
  orderId: number
  customerId: string
  customerName: string
  growerName: string
  itemsSummary: string
  pickupAddress: string
  pickupLat: number
  pickupLng: number
  dropoffAddress: string
  dropoffLat: number
  dropoffLng: number
}) {
  try {
    // Obtain short-lived dev SYSTEM token or skip if JWT_SECRET not shared
    const tokenRes = await fetch(`${TRACKING_URL}/api/tracking/dev-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sub: 'zenvego-main-backend', role: 'SYSTEM', name: 'Zenvego Main' }),
      signal: AbortSignal.timeout(2000),
    })
    if (!tokenRes.ok) return
    const { token } = (await tokenRes.json()) as { token?: string }
    if (!token) return

    await fetch(`${TRACKING_URL}/api/tracking/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        orderNumber: `ZVG-${input.orderId}`,
        customerId: input.customerId,
        customerName: input.customerName,
        growerName: input.growerName,
        itemsSummary: input.itemsSummary,
        pickupAddress: input.pickupAddress,
        pickupLat: input.pickupLat,
        pickupLng: input.pickupLng,
        dropoffAddress: input.dropoffAddress,
        dropoffLat: input.dropoffLat,
        dropoffLng: input.dropoffLng,
      }),
      signal: AbortSignal.timeout(2500),
    })
  } catch {
    // Non-blocking integration
  }
  void JWT_SECRET
}

export async function notifyTrackingOrderTransition(params: {
  orderNumber: string
  status: 'ASSIGNED' | 'PICKED_UP' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'CANCELLED'
  partnerId?: string | null
  cancelReason?: string
}) {
  // Look up matching order by orderNumber in tracking module if needed, or send orderNumber as orderId if synced
  try {
    const tokenRes = await fetch(`${TRACKING_URL}/api/tracking/dev-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sub: 'zenvego-main-backend', role: 'SYSTEM' }),
      signal: AbortSignal.timeout(1500),
    })
    let trackingOrderId = params.orderNumber
    if (tokenRes.ok) {
      const { token } = (await tokenRes.json()) as { token?: string }
      if (token) {
        const listRes = await fetch(`${TRACKING_URL}/api/tracking/orders`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(1500),
        })
        if (listRes.ok) {
          const data = (await listRes.json()) as { orders?: { id: string; orderNumber: string }[] }
          const match = data.orders?.find((o) => o.orderNumber === params.orderNumber)
          if (match) trackingOrderId = match.id
        }
      }
    }
    await postWebhook('/order-status', {
      orderId: trackingOrderId,
      status: params.status,
      partnerId: params.partnerId ?? undefined,
      cancelReason: params.cancelReason,
    })
  } catch {
    // Non-blocking
  }
}

export async function fetchTrackingTelemetry(orderNumber: string): Promise<{
  livePoint: { lat: number; lng: number } | null
  trail: { lat: number; lng: number }[]
  etaText: string | null
  remainingDistanceText: string | null
} | null> {
  try {
    const tokenRes = await fetch(`${TRACKING_URL}/api/tracking/dev-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sub: 'zenvego-main-backend', role: 'SYSTEM', name: 'Zenvego Main' }),
      signal: AbortSignal.timeout(1200),
    })
    if (!tokenRes.ok) return null
    const { token } = (await tokenRes.json()) as { token?: string }
    if (!token) return null

    const listRes = await fetch(`${TRACKING_URL}/api/tracking/orders`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(1200),
    })
    if (!listRes.ok) return null
    const listData = (await listRes.json()) as { orders?: { id: string; orderNumber: string }[] }
    const match = listData.orders?.find((o) => o.orderNumber === orderNumber)
    if (!match) return null

    const detailRes = await fetch(`${TRACKING_URL}/api/tracking/orders/${match.id}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(1200),
    })
    if (!detailRes.ok) return null
    const snap = (await detailRes.json()) as {
      liveLocation?: {
        lat: number
        lng: number
        etaText?: string | null
        remainingDistanceText?: string | null
      } | null
      recentTrail?: { lat: number; lng: number }[]
    }
    return {
      livePoint: snap.liveLocation ? { lat: snap.liveLocation.lat, lng: snap.liveLocation.lng } : null,
      trail: (snap.recentTrail ?? []).map((p) => ({ lat: p.lat, lng: p.lng })),
      etaText: snap.liveLocation?.etaText ?? null,
      remainingDistanceText: snap.liveLocation?.remainingDistanceText ?? null,
    }
  } catch {
    return null
  }
}
