import config from '@payload-config'
import { appAuth } from '@/lib/app-auth'
import { ensureSeeded } from '@/lib/db/bootstrap'
import { getPartnerState, syncDeliveryRecord } from '@/lib/db/delivery-db'
import { reserveMarketStock, restoreMarketStock, type ReservedMarketItem } from '@/lib/db/market-db'
import {
  approveExtraQuote,
  createOrderRecord,
  getCustomerOrders,
  getGrowerOrders,
  getGrowerRatingSummaryMap,
  getOrderById,
  reportOrderIssue,
  submitOrderReview,
  updateOrderStatus,
} from '@/lib/db/orders-db'
import { ensureOrdersDb } from '@/lib/db/orders-db'
import {
  clampPointToIndia,
  distanceKm,
  issueReasons,
  readPoint,
  resolveIndiaPinPoint,
  textValue,
  type MarketOrder,
  type OrderState,
} from '@/lib/local-market'
import { fetchTrackingTelemetry, notifyTrackingOrderTransition, syncOrderToTrackingModule } from '@/lib/tracking-bridge'
import { getPayload } from 'payload'

const response = (data: object, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })

export async function GET(request: Request) {
  try {
    await ensureSeeded()
    const user = await appAuth.currentUser()
    if (!user) return response({ error: 'Please sign in to Zenvego.' }, 401)
    const portal = new URL(request.url).searchParams.get('role')

    if (portal === 'grower' || (!portal && user.roles.includes('grower') && !user.roles.includes('customer'))) {
      if (!user.roles.includes('grower')) return response({ error: 'Grower access is required.' }, 403)
      const [rawOrders, ratingMap] = await Promise.all([
        getGrowerOrders(String(user.id)),
        getGrowerRatingSummaryMap(),
      ])
      const orders = rawOrders.map(({ deliveryOtp: _dOtp, ...rest }) => rest)
      const ratingSummary = ratingMap[String(user.id)] ?? { avg: null, count: 0, comments: [] }
      return response({ orders, ratingSummary })
    }

    if (!user.roles.includes('customer')) return response({ error: 'Customer access is required.' }, 403)
    const orders = await getCustomerOrders(String(user.id))
    const ordersDb = await ensureOrdersDb()
    const enriched = await Promise.all(
      orders.map(async (order) => {
        const geoRes = await ordersDb.execute({
          sql: 'SELECT pickup_lat, pickup_lng, dropoff_lat, dropoff_lng FROM orders WHERE id = ?',
          args: [order.id],
        })
        const geo = geoRes.rows[0] as Record<string, unknown> | undefined
        const [partner, telemetry] = await Promise.all([
          order.deliveryPartnerId ? getPartnerState(order.deliveryPartnerId) : Promise.resolve(null),
          fetchTrackingTelemetry(`ZVG-${order.id}`),
        ])
        const pickupPoint =
          geo?.pickup_lat != null && geo?.pickup_lng != null
            ? clampPointToIndia({ lat: Number(geo.pickup_lat), lng: Number(geo.pickup_lng) })
            : resolveIndiaPinPoint(order.postcode || '560038', null, order.id)
        const dropoffPoint =
          geo?.dropoff_lat != null && geo?.dropoff_lng != null
            ? clampPointToIndia({ lat: Number(geo.dropoff_lat), lng: Number(geo.dropoff_lng) })
            : resolveIndiaPinPoint(order.postcode || '560038', pickupPoint, order.id)
        return {
          ...order,
          pickupPoint,
          dropoffPoint,
          partnerPoint: telemetry?.livePoint
            ? clampPointToIndia(telemetry.livePoint)
            : partner?.point
              ? clampPointToIndia(partner.point)
              : null,
          trail: telemetry?.trail ?? [],
          etaText: telemetry?.etaText ?? null,
          partnerName: partner?.partnerName || null,
          partnerVehicle: partner?.vehicleType || null,
        }
      }),
    )
    return response({ orders: enriched })
  } catch {
    return response({ error: 'Couldn’t load orders.' }, 503)
  }
}

export async function POST(request: Request) {
  const source = request.headers.get('sec-fetch-site')
  if ((source && source !== 'same-origin') || !request.headers.get('content-type')?.startsWith('application/json')) {
    return response({ error: 'Invalid request.' }, 403)
  }
  try {
    await ensureSeeded()
    const user = await appAuth.currentUser()
    if (!user?.roles.includes('customer')) return response({ error: 'Please sign in as a customer.' }, 401)
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    if (!body || !Array.isArray(body.items) || body.items.length === 0 || body.items.length > 50) {
      return response({ error: 'Your cart is empty.' }, 400)
    }

    const requested: { id: string; qty: number }[] = []
    for (const raw of body.items) {
      if (!raw || typeof raw !== 'object') return response({ error: 'Invalid cart item.' }, 400)
      const entry = raw as Record<string, unknown>
      const id = textValue(entry.id)
      const qty = Number(entry.qty)
      if (!id || !Number.isInteger(qty) || qty < 1 || qty > 100) {
        return response({ error: 'Invalid cart item quantity.' }, 400)
      }
      requested.push({ id, qty })
    }

    const dropoffLabel = textValue(body.locationLabel) || 'Neighbourhood delivery'
    const dropoffPostcode = textValue(body.postcode)
    const dropoffPoint = readPoint(body.point)

    const reservation = await reserveMarketStock(requested)
    if (!reservation.ok) return response({ error: reservation.error }, 409)

    // Group reserved items by grower so each grower receives and fulfills their own order
    const byGrower = new Map<string, ReservedMarketItem[]>()
    for (const item of reservation.items) {
      const group = byGrower.get(item.ownerId) ?? []
      group.push(item)
      byGrower.set(item.ownerId, group)
    }

    const payload = await getPayload({ config })
    const createdOrders: MarketOrder[] = []
    try {
      for (const [growerId, items] of byGrower.entries()) {
        const first = items[0]
        const pickupPoint = clampPointToIndia({ lat: first.latitude, lng: first.longitude })
        const effectiveDropoff = dropoffPoint
          ? clampPointToIndia(dropoffPoint, resolveIndiaPinPoint(dropoffPostcode || first.postcode, pickupPoint, items.length))
          : resolveIndiaPinPoint(dropoffPostcode || first.postcode, pickupPoint, Date.now() % 19)
        const dist = Math.max(0.5, distanceKm(pickupPoint, effectiveDropoff))
        const order = await createOrderRecord({
          customerId: String(user.id),
          customerName: user.name || user.email,
          growerId,
          growerName: first.grower,
          postcode: dropoffPostcode || first.postcode,
          pickupLabel: `${first.grower} · PIN ${first.postcode}`,
          dropoffLabel,
          pickupLat: pickupPoint.lat,
          pickupLng: pickupPoint.lng,
          dropoffLat: effectiveDropoff.lat,
          dropoffLng: effectiveDropoff.lng,
          dropoffDistanceKm: dist,
          items: items.map((item) => ({
            listingId: item.id,
            name: item.name,
            unit: item.unit,
            price: item.price,
            qty: item.qty,
          })),
        })
        createdOrders.push(order)

        await syncDeliveryRecord({
          orderId: order.id,
          growerId,
          growerName: order.growerName,
          pickupLabel: order.pickupLabel,
          dropoffLabel: order.dropoffLabel,
          pickupDistanceKm: order.pickupDistanceKm,
          dropoffDistanceKm: order.dropoffDistanceKm,
          status: 'Queued',
          etaMinutes: order.etaMinutes,
        })

        void syncOrderToTrackingModule({
          orderId: order.id,
          customerId: String(user.id),
          customerName: user.name || user.email,
          growerName: order.growerName,
          itemsSummary: order.items,
          pickupAddress: order.pickupLabel,
          pickupLat: pickupPoint.lat,
          pickupLng: pickupPoint.lng,
          dropoffAddress: order.dropoffLabel,
          dropoffLat: effectiveDropoff.lat,
          dropoffLng: effectiveDropoff.lng,
        })

        // Mirror order & updated stock to Payload CMS for /admin visibility
        await payload
          .create({
            collection: 'orders',
            data: {
              orderNumber: order.id,
              customer: user.id,
              grower: Number(growerId),
              status: order.status,
              itemsSummary: order.items,
              itemsJson: order.itemDetails,
              total: order.total,
              deliveryFee: order.deliveryFee,
              partnerPayout: order.partnerPayout,
              platformFee: order.platformFee,
              distanceKm: order.dropoffDistanceKm,
              pricingSlab: order.pricingSlabLabel,
              postcode: order.postcode,
              pickupLabel: order.pickupLabel,
              dropoffLabel: order.dropoffLabel,
            },
            overrideAccess: true,
          })
          .catch(() => {})
      }

      // Sync decremented stock into CMS MarketListings
      for (const item of reservation.items) {
        await payload
          .findByID({ collection: 'market-listings', id: item.id, overrideAccess: true })
          .then((doc) =>
            payload.update({
              collection: 'market-listings',
              id: item.id,
              data: { stock: Math.max(0, Number(doc.stock) - item.qty) },
              overrideAccess: true,
            }),
          )
          .catch(() => {})
      }

      return response({ orders: createdOrders }, 201)
    } catch (err) {
      await restoreMarketStock(reservation.items.map((item) => ({ listingId: item.id, qty: item.qty }))).catch(() => {})
      throw err
    }
  } catch {
    return response({ error: 'Couldn’t place your order. Please try again.' }, 503)
  }
}

export async function PATCH(request: Request) {
  const source = request.headers.get('sec-fetch-site')
  if ((source && source !== 'same-origin') || !request.headers.get('content-type')?.startsWith('application/json')) {
    return response({ error: 'Invalid request.' }, 403)
  }
  try {
    await ensureSeeded()
    const user = await appAuth.currentUser()
    if (!user) return response({ error: 'Please sign in to Zenvego.' }, 401)
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    const orderId = Number(body?.orderId)
    const action = textValue(body?.action)
    const nextStatus = textValue(body?.status) as OrderState
    if (!Number.isInteger(orderId) || orderId <= 0) return response({ error: 'Order ID is required.' }, 400)

    const existing = await getOrderById(orderId)
    if (!existing) return response({ error: 'Order not found.' }, 404)

    const isGrowerOwner = user.roles.includes('grower') && existing.growerId === String(user.id)
    const isCustomerOwner = user.roles.includes('customer') && existing.customerId === String(user.id)

    if (isCustomerOwner && action === 'approve-quote') {
      const updated = await approveExtraQuote(orderId, String(user.id))
      return response({ order: updated })
    }

    if (isCustomerOwner && action === 'submit-review') {
      const growerRating = Number(body?.growerRating)
      const partnerRating = Number(body?.partnerRating ?? body?.growerRating)
      const comment = textValue(body?.comment).slice(0, 320)
      if (
        !Number.isInteger(growerRating) ||
        growerRating < 1 ||
        growerRating > 5 ||
        !Number.isInteger(partnerRating) ||
        partnerRating < 1 ||
        partnerRating > 5
      ) {
        return response({ error: 'Choose ratings from 1 to 5 stars.' }, 400)
      }
      if (existing.status !== 'Delivered') {
        return response({ error: 'Reviews can be submitted once the order is delivered.' }, 409)
      }
      const updated = await submitOrderReview({
        orderId,
        customerId: String(user.id),
        growerRating,
        partnerRating,
        comment,
      })
      return response({ order: updated })
    }

    if (isCustomerOwner && action === 'report-issue') {
      const reason = issueReasons.find((r) => r === body?.reason) || textValue(body?.reason).slice(0, 80)
      const note = textValue(body?.note).slice(0, 300)
      if (!reason) return response({ error: 'Select a freshness or delivery issue reason.' }, 400)
      const updated = await reportOrderIssue({
        orderId,
        customerId: String(user.id),
        reason,
        note,
      })
      return response({ order: updated })
    }

    let actorRole: 'grower' | 'customer' | null = null
    let etaMinutes = existing.etaMinutes

    if (isGrowerOwner && ['Accepted', 'Delayed', 'Rejected'].includes(nextStatus)) {
      if (!['New order', 'Delayed'].includes(existing.status)) {
        return response({ error: `Cannot change order from ${existing.status}.` }, 409)
      }
      actorRole = 'grower'
      if (nextStatus === 'Delayed') etaMinutes = 35
      if (nextStatus === 'Accepted') etaMinutes = 24
      if (nextStatus === 'Rejected') etaMinutes = 0
    } else if (isCustomerOwner && nextStatus === 'Cancelled') {
      if (existing.status !== 'New order') {
        return response({ error: 'Only unaccepted orders can be cancelled.' }, 409)
      }
      actorRole = 'customer'
      etaMinutes = 0
    } else {
      return response({ error: 'You are not allowed to perform this order update.' }, 403)
    }

    if (nextStatus === 'Rejected' || nextStatus === 'Cancelled') {
      await restoreMarketStock(existing.itemDetails.map((item) => ({ listingId: item.listingId, qty: item.qty })))
    }

    const updated = await updateOrderStatus({
      orderId,
      status: nextStatus,
      actorRole,
      etaMinutes,
      note: `Updated to ${nextStatus}`,
    })
    if (!updated) return response({ error: 'Order not found.' }, 404)

    const deliveryStatus =
      nextStatus === 'Accepted'
        ? 'Ready for pickup'
        : nextStatus === 'Delayed'
          ? 'Delayed'
          : nextStatus === 'Rejected' || nextStatus === 'Cancelled'
            ? 'Cancelled'
            : nextStatus

    await syncDeliveryRecord({
      orderId,
      growerId: existing.growerId,
      growerName: existing.growerName,
      pickupLabel: existing.pickupLabel,
      dropoffLabel: existing.dropoffLabel,
      pickupDistanceKm: existing.pickupDistanceKm,
      dropoffDistanceKm: existing.dropoffDistanceKm,
      status: deliveryStatus,
      etaMinutes,
    })

    const payload = await getPayload({ config })
    const cmsMatch = await payload
      .find({
        collection: 'orders',
        where: { orderNumber: { equals: orderId } },
        limit: 1,
        overrideAccess: true,
      })
      .catch(() => null)
    if (cmsMatch?.docs[0]) {
      await payload
        .update({
          collection: 'orders',
          id: cmsMatch.docs[0].id,
          data: {
            status: nextStatus,
            ...(nextStatus === 'Accepted' ? { acceptedAt: new Date().toISOString() } : {}),
          },
          overrideAccess: true,
        })
        .catch(() => {})
    }

    if (nextStatus === 'Rejected' || nextStatus === 'Cancelled') {
      void notifyTrackingOrderTransition({
        orderNumber: `ZVG-${orderId}`,
        status: 'CANCELLED',
        cancelReason: `Order ${nextStatus.toLowerCase()}`,
      })
    }

    return response({ order: updated })
  } catch {
    return response({ error: 'Couldn’t update this order.' }, 503)
  }
}
