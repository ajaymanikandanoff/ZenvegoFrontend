import config from '@payload-config'
import { appAuth } from '@/lib/app-auth'
import { ensureSeeded } from '@/lib/db/bootstrap'
import {
  getPartnerState,
  setPartnerOnline,
  syncDeliveryRecord,
  updatePartnerExtraRates,
  upsertPartnerLocation,
  type PartnerState,
} from '@/lib/db/delivery-db'
import { getDeliveryQueueRaw, getOrderById, getPartnerRatingSummary, updateOrderStatus, type HydratedOrderWithGeo } from '@/lib/db/orders-db'
import { calculateDeliveryCost, getDeliveryPricingConfig } from '@/lib/db/pricing-db'
import { approximate, calculateAge, distanceKm, getDlExpiryStatus, isFutureDate, readPoint, textValue, vehicleRequiresLicence, type DeliveryPricingConfig, type Point } from '@/lib/local-market'
import { notifyTrackingOrderTransition } from '@/lib/tracking-bridge'
import { getPayload } from 'payload'

const response = (data: object, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })

function enrichDeliveryOrder(
  order: HydratedOrderWithGeo,
  partnerState: PartnerState,
  partnerPoint: Point | undefined,
  pricing: DeliveryPricingConfig,
) {
  const pickupPoint =
    order.pickupLat !== null && order.pickupLng !== null
      ? { lat: order.pickupLat, lng: order.pickupLng }
      : undefined
  const dropoffPoint =
    order.dropoffLat !== null && order.dropoffLng !== null
      ? { lat: order.dropoffLat, lng: order.dropoffLng }
      : undefined

  const partnerToPickupKm =
    partnerPoint && pickupPoint ? Number(distanceKm(partnerPoint, pickupPoint).toFixed(1)) : order.pickupDistanceKm
  const dropoffKm =
    pickupPoint && dropoffPoint
      ? Number(Math.max(0.5, distanceKm(pickupPoint, dropoffPoint)).toFixed(1))
      : order.dropoffDistanceKm
  const totalTripKm = Number((partnerToPickupKm + dropoffKm).toFixed(1))
  const effectiveKm = Math.max(dropoffKm, totalTripKm * 0.7)

  const computed = calculateDeliveryCost(effectiveKm, pricing, {
    partnerExtraBase: partnerState.extraBaseFee,
    partnerExtraPerKm: partnerState.extraPerKm,
  })

  // If already claimed, preserve locked fees; otherwise show dynamic payout with partner's >15km rates
  const locked = Boolean(order.deliveryPartnerId)
  const deliveryFee = locked && order.deliveryFee > 0 ? order.deliveryFee : computed.deliveryFee
  const extraCharge = locked ? order.extraCharge : computed.extraCharge
  const partnerPayout = locked && order.partnerPayout > 0 ? order.partnerPayout : computed.partnerPayout
  const platformFee = locked && order.platformFee > 0 ? order.platformFee : computed.platformFee
  const pricingMode = locked ? order.pricingMode : computed.pricingMode

  const { customerId: _c, growerId: _g, deliveryOtp: _otp, ...rest } = order
  return {
    ...rest,
    pickupDistanceKm: partnerToPickupKm,
    dropoffDistanceKm: dropoffKm,
    partnerToPickupKm,
    totalTripKm,
    deliveryFee,
    extraCharge,
    partnerPayout,
    platformFee,
    pricingMode,
    pricingSlabLabel: (locked ? order.pricingSlabLabel : '') || computed.slabLabel,
  }
}

export async function GET() {
  try {
    await ensureSeeded()
    const user = await appAuth.currentUser()
    if (!user?.roles.includes('delivery')) return response({ error: 'Please sign in as a delivery partner.' }, 401)

    const [partnerState, queue, pricing, ratingSummary] = await Promise.all([
      getPartnerState(String(user.id)),
      getDeliveryQueueRaw(String(user.id)),
      getDeliveryPricingConfig(),
      getPartnerRatingSummary(String(user.id)),
    ])
    const dlExpiryStatus = getDlExpiryStatus(user.drivingLicenceExpiry)

    const partnerPoint =
      partnerState.point ?? readPoint({ lat: user.latitude, lng: user.longitude })
    const locationEnabled = partnerState.locationEnabled && Boolean(partnerPoint)

    const nearbyAvailable =
      locationEnabled && partnerPoint
        ? queue.available
            .map((o) => enrichDeliveryOrder(o, partnerState, partnerPoint, pricing))
            .filter((o) => (o.partnerToPickupKm ?? 0) <= pricing.maxRangeKm)
            .sort((a, b) => (a.partnerToPickupKm ?? 0) - (b.partnerToPickupKm ?? 0))
        : []

    const active = queue.active ? enrichDeliveryOrder(queue.active, partnerState, partnerPoint, pricing) : null
    const totalEarnings = queue.history.reduce((sum, item) => sum + (item.partnerPayout || 0), 0)

    return response({
      online: partnerState.online,
      locationEnabled,
      partnerPoint: partnerPoint ?? null,
      locationLabel: partnerState.locationLabel || user.locationAddress || (user.postcode ? `PIN ${user.postcode}` : ''),
      extraBaseFee: partnerState.extraBaseFee,
      extraPerKm: partnerState.extraPerKm,
      adminFixedLimitKm: pricing.adminFixedLimitKm,
      maxRangeKm: pricing.maxRangeKm,
      pricing,
      active,
      available: nearbyAvailable,
      history: queue.history,
      totalEarnings,
      dlExpiryStatus,
      ratingSummary,
    })
  } catch {
    return response({ error: 'Couldn’t load delivery queue.' }, 503)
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
    if (!user?.roles.includes('delivery')) return response({ error: 'Delivery partner access is required.' }, 401)
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null

    if (body?.action === 'toggle-online') {
      const online = Boolean(body.online)
      if (online && vehicleRequiresLicence(user.vehicleType)) {
        const dlCheck = getDlExpiryStatus(user.drivingLicenceExpiry)
        if (dlCheck.status === 'expired' || dlCheck.status === 'missing') {
          await setPartnerOnline(String(user.id), false)
          return response(
            { error: 'Your Driving Licence is expired or missing. Renew it in KYC & DL before going online.' },
            403,
          )
        }
      }
      await setPartnerOnline(String(user.id), online)
      return response({ online })
    }

    if (body?.action === 'update-extra-rates') {
      const extraBaseFee = Number(body.extraBaseFee)
      const extraPerKm = Number(body.extraPerKm)
      if (!Number.isFinite(extraBaseFee) || extraBaseFee < 0 || !Number.isFinite(extraPerKm) || extraPerKm < 0) {
        return response({ error: 'Enter valid extra charge amounts (₹).' }, 400)
      }
      const state = await updatePartnerExtraRates(String(user.id), extraBaseFee, extraPerKm)
      return response({ extraBaseFee: state.extraBaseFee, extraPerKm: state.extraPerKm })
    }

    if (body?.action === 'update-location') {
      const locationEnabled = body.locationEnabled !== false
      const pin = readPoint(body.point ?? { lat: body.latitude, lng: body.longitude })
      const locationLabel = textValue(body.locationLabel)

      if (locationEnabled && !pin) {
        return response({ error: 'Share valid GPS coordinates to enable nearby delivery discovery.' }, 400)
      }

      const approx = pin ? approximate(pin) : undefined
      const state = await upsertPartnerLocation({
        partnerId: String(user.id),
        partnerName: user.name || user.email,
        vehicleType: user.vehicleType || 'E_BIKE',
        locationEnabled,
        latitude: approx?.lat ?? null,
        longitude: approx?.lng ?? null,
        locationLabel: locationLabel || (approx ? `GPS (${approx.lat}, ${approx.lng})` : ''),
      })

      const payload = await getPayload({ config })
      await payload
        .update({
          collection: 'users',
          id: user.id,
          user,
          overrideAccess: false,
          context: { partnerForm: true },
          data: {
            locationEnabled: state.locationEnabled,
            ...(approx ? { latitude: approx.lat, longitude: approx.lng } : {}),
            ...(locationLabel ? { locationAddress: locationLabel } : {}),
          },
        })
        .catch(() => {})

      return response({
        locationEnabled: state.locationEnabled,
        partnerPoint: state.point ?? null,
        locationLabel: state.locationLabel,
      })
    }

    if (body?.action === 'claim') {
      const [partnerState, pricing] = await Promise.all([
        getPartnerState(String(user.id)),
        getDeliveryPricingConfig(),
      ])
      if (!partnerState.online) return response({ error: 'Go online before accepting a delivery.' }, 409)
      if (!partnerState.locationEnabled || !partnerState.point) {
        return response({ error: 'Turn on your GPS location first to accept nearby deliveries.' }, 409)
      }
      const riderAge = user.dateOfBirth ? calculateAge(user.dateOfBirth) : null
      const needsDl = vehicleRequiresLicence(user.vehicleType)
      if (
        riderAge === null ||
        riderAge < 18 ||
        !user.aadhaarNumber ||
        (needsDl && (!user.drivingLicenceNumber || !user.drivingLicenceExpiry || !isFutureDate(user.drivingLicenceExpiry)))
      ) {
        return response(
          { error: 'Complete your 18+ KYC verification in the KYC & Licence tab before accepting deliveries.' },
          403,
        )
      }
      if (user.kycStatus === 'rejected') {
        return response({ error: 'Your KYC verification was rejected. Please re-upload your documents.' }, 403)
      }

      const orderId = Number(body.orderId)
      if (!Number.isInteger(orderId) || orderId <= 0) return response({ error: 'Order ID is required.' }, 400)
      const existing = await getOrderById(orderId)
      if (!existing) return response({ error: 'Order not found.' }, 404)
      if (existing.deliveryPartnerId && existing.deliveryPartnerId !== String(user.id)) {
        return response({ error: 'Another delivery partner already claimed this order.' }, 409)
      }
      if (!['New order', 'Accepted', 'Delayed'].includes(existing.status)) {
        return response({ error: 'This order is not ready for delivery.' }, 409)
      }

      const pickupPoint =
        existing.pickupLat !== null && existing.pickupLng !== null
          ? { lat: existing.pickupLat, lng: existing.pickupLng }
          : undefined
      const partnerToPickup = pickupPoint ? distanceKm(partnerState.point, pickupPoint) : existing.pickupDistanceKm
      if (partnerToPickup > pricing.maxRangeKm) {
        return response(
          { error: `This order is ${partnerToPickup.toFixed(1)} km away, outside your ${pricing.maxRangeKm} km range.` },
          409,
        )
      }

      const totalDist = Number((partnerToPickup + existing.dropoffDistanceKm).toFixed(1))
      const effectiveKm = Math.max(existing.dropoffDistanceKm, totalDist * 0.7)
      const customExtra =
        body.customExtraCharge !== undefined && body.customExtraCharge !== null && body.customExtraCharge !== ''
          ? Number(body.customExtraCharge)
          : undefined

      const cost = calculateDeliveryCost(effectiveKm, pricing, {
        customExtraCharge: effectiveKm > pricing.adminFixedLimitKm ? customExtra : undefined,
        partnerExtraBase: partnerState.extraBaseFee,
        partnerExtraPerKm: partnerState.extraPerKm,
      })

      const nextStatus = existing.status === 'New order' ? 'Accepted' : existing.status
      const usePartnerExtra = cost.pricingMode === 'partner_extra'

      const updated = await updateOrderStatus({
        orderId,
        status: nextStatus,
        actorRole: 'delivery',
        deliveryPartnerId: String(user.id),
        pickupDistanceKm: Number(partnerToPickup.toFixed(1)),
        deliveryFee: usePartnerExtra ? cost.deliveryFee : existing.deliveryFee || cost.deliveryFee,
        extraCharge: cost.extraCharge,
        partnerPayout: usePartnerExtra ? cost.partnerPayout : existing.partnerPayout || cost.partnerPayout,
        platformFee: usePartnerExtra ? cost.platformFee : existing.platformFee || cost.platformFee,
        pricingMode: cost.pricingMode,
        pricingSlabLabel: cost.slabLabel,
        extraQuoteStatus: usePartnerExtra ? 'pending_customer' : 'not_needed',
        note: usePartnerExtra
          ? `Claimed with partner-fixed extra charge ₹${cost.extraCharge} (awaiting customer quote approval)`
          : 'Claimed by delivery partner',
      })

      await syncDeliveryRecord({
        orderId,
        partnerId: String(user.id),
        growerId: existing.growerId,
        growerName: existing.growerName,
        pickupLabel: existing.pickupLabel,
        dropoffLabel: existing.dropoffLabel,
        pickupDistanceKm: Number(partnerToPickup.toFixed(1)),
        dropoffDistanceKm: existing.dropoffDistanceKm,
        partnerPayout: updated?.partnerPayout ?? cost.partnerPayout,
        status: 'Ready for pickup',
        etaMinutes: existing.etaMinutes,
      })
      void notifyTrackingOrderTransition({
        orderNumber: `ZVG-${orderId}`,
        status: 'ASSIGNED',
        partnerId: 'partner-arjun-01',
      })
      const payload = await getPayload({ config })
      const cmsClaim = await payload
        .find({
          collection: 'orders',
          where: { orderNumber: { equals: orderId } },
          limit: 1,
          overrideAccess: true,
        })
        .catch(() => null)
      if (cmsClaim?.docs[0]) {
        await payload
          .update({
            collection: 'orders',
            id: cmsClaim.docs[0].id,
            data: {
              status: nextStatus as 'Accepted' | 'Delayed',
              deliveryPartner: user.id,
              ...(nextStatus === 'Accepted' && !cmsClaim.docs[0].acceptedAt
                ? { acceptedAt: new Date().toISOString() }
                : {}),
            },
            overrideAccess: true,
          })
          .catch(() => {})
      }
      return response({ order: updated })
    }

    return response({ error: 'Unknown delivery action.' }, 400)
  } catch {
    return response({ error: 'Couldn’t update delivery status.' }, 503)
  }
}

export async function PATCH(request: Request) {
  const source = request.headers.get('sec-fetch-site')
  const contentType = request.headers.get('content-type') ?? ''
  if (
    (source && source !== 'same-origin') ||
    (!contentType.startsWith('application/json') && !contentType.startsWith('multipart/form-data'))
  ) {
    return response({ error: 'Invalid request.' }, 403)
  }
  try {
    await ensureSeeded()
    const user = await appAuth.currentUser()
    if (!user?.roles.includes('delivery')) return response({ error: 'Delivery partner access is required.' }, 401)

    const partnerState = await getPartnerState(String(user.id))
    if (!partnerState.online) return response({ error: 'Go online to update your delivery.' }, 409)

    let orderId = 0
    let nextStatus = ''
    let livePoint: Point | undefined
    let enteredDeliveryOtp = ''
    let enteredPickupOtp = ''
    let proofFile: File | null = null

    if (contentType.startsWith('multipart/form-data')) {
      const form = await request.formData()
      orderId = Number(form.get('orderId'))
      nextStatus = textValue(form.get('status'))
      enteredDeliveryOtp = textValue(form.get('deliveryOtp')).replace(/\D/g, '')
      enteredPickupOtp = textValue(form.get('pickupOtp')).replace(/\D/g, '')
      const f = form.get('proofPhoto')
      if (f instanceof File && f.size > 0) proofFile = f
    } else {
      const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
      orderId = Number(body?.orderId)
      nextStatus = textValue(body?.status)
      livePoint = readPoint(body?.point)
      enteredDeliveryOtp = textValue(body?.deliveryOtp).replace(/\D/g, '')
      enteredPickupOtp = textValue(body?.pickupOtp).replace(/\D/g, '')
    }

    if (!Number.isInteger(orderId) || orderId <= 0 || !['Picked up', 'Delivered'].includes(nextStatus)) {
      return response({ error: 'Invalid delivery update.' }, 400)
    }

    if (livePoint) {
      await upsertPartnerLocation({
        partnerId: String(user.id),
        locationEnabled: true,
        latitude: livePoint.lat,
        longitude: livePoint.lng,
      })
    }

    const existing = await getOrderById(orderId)
    if (!existing) return response({ error: 'Order not found.' }, 404)
    if (existing.deliveryPartnerId && existing.deliveryPartnerId !== String(user.id)) {
      return response({ error: 'This delivery is assigned to another partner.' }, 403)
    }

    if (nextStatus === 'Picked up' && !['New order', 'Accepted', 'Delayed'].includes(existing.status)) {
      return response({ error: `Order is already ${existing.status}.` }, 409)
    }
    if (nextStatus === 'Picked up' && enteredPickupOtp && existing.pickupOtp && enteredPickupOtp !== existing.pickupOtp) {
      return response({ error: 'Incorrect 4-digit Grower Pickup OTP.' }, 400)
    }
    if (nextStatus === 'Delivered' && existing.status !== 'Picked up') {
      return response({ error: 'Mark the order picked up before completing delivery.' }, 409)
    }
    if (nextStatus === 'Delivered' && existing.deliveryOtp && enteredDeliveryOtp !== existing.deliveryOtp) {
      return response(
        { error: 'Enter the 4-digit Delivery OTP shown in the customer’s Order Tracking view.' },
        400,
      )
    }

    const payload = await getPayload({ config })
    let proofPhotoUrl: string | undefined
    if (proofFile && nextStatus === 'Delivered') {
      if (proofFile.size > 4_500_000 || !['image/jpeg', 'image/png', 'image/webp'].includes(proofFile.type)) {
        return response({ error: 'Proof of Delivery photo must be JPEG, PNG, or WebP under 4.5 MB.' }, 400)
      }
      const buffer = Buffer.from(await proofFile.arrayBuffer())
      const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[proofFile.type]
      const uploaded = await payload.create({
        collection: 'media',
        data: { alt: `Order #${orderId} Proof of Delivery` },
        user,
        overrideAccess: false,
        context: { proofPhoto: true },
        file: {
          data: buffer,
          mimetype: proofFile.type,
          name: `pod-${orderId}-${crypto.randomUUID()}.${ext}`,
          size: buffer.length,
        },
      })
      proofPhotoUrl = uploaded.url ?? undefined
    }

    const etaMinutes = nextStatus === 'Picked up' ? 12 : 0
    const updated = await updateOrderStatus({
      orderId,
      status: nextStatus as 'Picked up' | 'Delivered',
      actorRole: 'delivery',
      etaMinutes,
      deliveryPartnerId: String(user.id),
      ...(proofPhotoUrl ? { proofPhotoUrl } : {}),
      note:
        nextStatus === 'Picked up'
          ? 'Collected from grower'
          : `Delivered to customer · OTP verified${proofPhotoUrl ? ' · Doorstep PoD uploaded' : ''}`,
    })

    await syncDeliveryRecord({
      orderId,
      partnerId: String(user.id),
      growerId: existing.growerId,
      growerName: existing.growerName,
      pickupLabel: existing.pickupLabel,
      dropoffLabel: existing.dropoffLabel,
      pickupDistanceKm: existing.pickupDistanceKm,
      dropoffDistanceKm: existing.dropoffDistanceKm,
      partnerPayout: existing.partnerPayout,
      status: nextStatus,
      etaMinutes,
    })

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
            status: nextStatus as 'Picked up' | 'Delivered',
            deliveryPartner: user.id,
            ...(nextStatus === 'Picked up' ? { pickedUpAt: new Date().toISOString() } : {}),
            ...(nextStatus === 'Delivered' ? { deliveredAt: new Date().toISOString() } : {}),
          },
          overrideAccess: true,
        })
        .catch(() => {})
    }

    void notifyTrackingOrderTransition({
      orderNumber: `ZVG-${orderId}`,
      status: nextStatus === 'Picked up' ? 'OUT_FOR_DELIVERY' : 'DELIVERED',
      partnerId: 'partner-arjun-01',
    })

    return response({ order: updated })
  } catch {
    return response({ error: 'Couldn’t update delivery.' }, 503)
  }
}
