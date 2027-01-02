import { cookies } from 'next/headers'
import config from '@payload-config'
import { appAuth, currentAdminUser, storeAdminSession } from '@/lib/app-auth'
import { ensureSeeded } from '@/lib/db/bootstrap'
import { getAllPartnerStates } from '@/lib/db/delivery-db'
import { getAllOrdersForAdmin, resolveOrderIssue, updateOrderStatus } from '@/lib/db/orders-db'
import { getDeliveryPricingConfig, saveDeliveryPricingConfig } from '@/lib/db/pricing-db'
import { getPlatformSettings, savePlatformSettings } from '@/lib/db/settings-db'
import { calculateAge, getDlExpiryStatus, maskAadhaar, type DeliveryPricingConfig } from '@/lib/local-market'
import { getPayload } from 'payload'

const response = (data: object, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })

const secureCookie = (request: Request) =>
  request.headers.get('x-forwarded-proto') === 'https' || request.url.startsWith('https://')

export async function GET() {
  try {
    await ensureSeeded()
    const admin = await currentAdminUser()
    if (!admin) {
      return response({ authenticated: false })
    }

    const payload = await getPayload({ config })
    const [pricing, settings, usersRes, orders, partnerStates, listingsRes] = await Promise.all([
      getDeliveryPricingConfig(),
      getPlatformSettings(),
      payload.find({ collection: 'users', limit: 200, sort: '-createdAt', overrideAccess: true }),
      getAllOrdersForAdmin(),
      getAllPartnerStates(),
      payload.find({ collection: 'market-listings', limit: 200, sort: '-createdAt', overrideAccess: true }),
    ])

    const listings = listingsRes.docs.map((item) => ({
      id: String(item.id),
      ownerId: typeof item.owner === 'object' && item.owner ? String(item.owner.id) : String(item.owner),
      ownerEmail: typeof item.owner === 'object' && item.owner && 'email' in item.owner ? String(item.owner.email) : '',
      name: String(item.name),
      grower: String(item.grower),
      category: String(item.category),
      unit: String(item.unit),
      price: Number(item.price),
      stock: Number(item.stock),
      postcode: String(item.postcode),
      createdAt: String(item.createdAt),
    }))

    const partnerStateMap = new Map(partnerStates.map((p) => [p.partnerId, p]))
    const users = usersRes.docs.map((u) => {
      const pState = partnerStateMap.get(String(u.id))
      return {
        id: String(u.id),
        email: u.email,
        name: u.name ?? '',
        phone: u.phone ?? '',
        roles: u.roles,
        businessName: u.businessName ?? '',
        vehicleType: u.vehicleType ?? pState?.vehicleType ?? '',
        vehicleNumber: u.vehicleNumber ?? '',
        locationAddress: u.locationAddress ?? pState?.locationLabel ?? '',
        postcode: u.postcode ?? '',
        latitude: pState?.point?.lat ?? u.latitude ?? null,
        longitude: pState?.point?.lng ?? u.longitude ?? null,
        locationEnabled: Boolean(pState?.locationEnabled ?? u.locationEnabled),
        online: pState?.online ?? false,
        dateOfBirth: u.dateOfBirth ?? '',
        age: u.dateOfBirth ? calculateAge(u.dateOfBirth) : null,
        aadhaarMasked: u.aadhaarNumber ? maskAadhaar(u.aadhaarNumber) : '',
        aadhaarPhone: u.aadhaarPhone ?? '',
        addressProofType: u.addressProofType ?? '',
        drivingLicenceNumber: u.drivingLicenceNumber ?? '',
        drivingLicenceExpiry: u.drivingLicenceExpiry ?? '',
        dlExpiryStatus: getDlExpiryStatus(u.drivingLicenceExpiry),
        aadhaarDocUrl: u.aadhaarDocUrl ?? '',
        addressProofDocUrl: u.addressProofDocUrl ?? '',
        drivingLicenceDocUrl: u.drivingLicenceDocUrl ?? '',
        kycStatus: u.kycStatus ?? 'pending',
        kycNotes: u.kycNotes ?? '',
        createdAt: u.createdAt,
      }
    })

    const nowMs = Date.now()
    const slaAlerts = orders
      .filter((o) => {
        const ageMins = (nowMs - new Date(o.createdAt).getTime()) / 60000
        return (
          o.issueStatus === 'open' ||
          ((o.status === 'New order' || o.status === 'Delayed') && ageMins > 15) ||
          (o.status === 'Picked up' && ageMins > 45)
        )
      })
      .map((o) => ({
        orderId: o.id,
        type: o.issueStatus === 'open' ? 'customer_issue' : o.status === 'Picked up' ? 'transit_delay' : 'acceptance_sla',
        ageMins: Math.round((nowMs - new Date(o.createdAt).getTime()) / 60000),
        reason: o.issueReason || `Order #${o.id} (${o.status})`,
      }))

    return response({
      authenticated: true,
      adminEmail: admin.email,
      pricing,
      settings: {
        brandDomain: settings.brandDomain,
        supportEmail: settings.supportEmail,
        googleMapsApiKey: settings.googleMapsApiKey,
        googleClientId: settings.googleClientId,
        googleClientSecretConfigured: Boolean(settings.googleClientSecret),
      },
      users,
      orders,
      partnerStates,
      listings,
      slaAlerts,
    })
  } catch {
    return response({ error: 'Couldn’t load Admin Console data.' }, 503)
  }
}

export async function POST(request: Request) {
  const source = request.headers.get('sec-fetch-site')
  if ((source && source !== 'same-origin') || !request.headers.get('content-type')?.startsWith('application/json')) {
    return response({ error: 'Invalid request.' }, 403)
  }
  try {
    await ensureSeeded()
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    if (!body) return response({ error: 'Invalid request.' }, 400)

    if (body.action === 'login') {
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
      const password = typeof body.password === 'string' ? body.password : ''
      if (!email || !password) return response({ error: 'Enter admin email and password.' }, 400)
      const payload = await getPayload({ config })
      try {
        const result = await payload.login({
          collection: 'admins',
          data: { email, password },
          overrideAccess: true,
        })
        if (!result.token || !result.user) return response({ error: 'Invalid admin credentials.' }, 401)
        await storeAdminSession(result.token, result.exp, secureCookie(request))
        return response({ authenticated: true, adminEmail: result.user.email })
      } catch {
        return response({ error: 'Invalid admin email or password.' }, 401)
      }
    }

    if (body.action === 'logout') {
      const jar = await cookies()
      jar.delete('payload-token')
      return response({ authenticated: false })
    }

    const admin = await currentAdminUser()
    if (!admin) return response({ error: 'Admin sign-in required.' }, 401)
    const payload = await getPayload({ config })

    if (body.action === 'save-pricing') {
      const raw = body.pricing as Partial<DeliveryPricingConfig> | undefined
      if (!raw || !Array.isArray(raw.slabs) || raw.slabs.length === 0) {
        return response({ error: 'Add at least one distance pricing slab.' }, 400)
      }
      const saved = await saveDeliveryPricingConfig({
        adminFixedLimitKm: Number(raw.adminFixedLimitKm ?? 15),
        maxRangeKm: Number(raw.maxRangeKm ?? 50),
        minimumOrderFee: Number(raw.minimumOrderFee ?? 20),
        defaultPartnerSharePct: Number(raw.defaultPartnerSharePct ?? 85),
        defaultExtraBaseAboveLimit: Number(raw.defaultExtraBaseAboveLimit ?? 60),
        defaultExtraPerKmAboveLimit: Number(raw.defaultExtraPerKmAboveLimit ?? 18),
        slabs: raw.slabs.map((s) => ({
          label: String(s.label || `${s.minKm}–${s.maxKm} km`),
          minKm: Number(s.minKm),
          maxKm: Number(s.maxKm),
          baseFee: Number(s.baseFee),
          perKmRate: Number(s.perKmRate),
          partnerSharePct: Number(s.partnerSharePct),
        })),
      })
      await payload
        .updateGlobal({
          slug: 'delivery-pricing',
          data: saved,
          overrideAccess: true,
        })
        .catch(() => {})
      return response({ pricing: saved })
    }

    if (body.action === 'save-settings') {
      const saved = await savePlatformSettings({
        brandDomain: typeof body.brandDomain === 'string' ? body.brandDomain : undefined,
        supportEmail: typeof body.supportEmail === 'string' ? body.supportEmail : undefined,
        googleMapsApiKey: typeof body.googleMapsApiKey === 'string' ? body.googleMapsApiKey : undefined,
        googleClientId: typeof body.googleClientId === 'string' ? body.googleClientId : undefined,
        googleClientSecret: typeof body.googleClientSecret === 'string' ? body.googleClientSecret : undefined,
      })
      return response({
        settings: {
          brandDomain: saved.brandDomain,
          supportEmail: saved.supportEmail,
          googleMapsApiKey: saved.googleMapsApiKey,
          googleClientId: saved.googleClientId,
          googleClientSecretConfigured: Boolean(saved.googleClientSecret),
        },
      })
    }

    if (body.action === 'update-user-roles') {
      const userId = String(body.userId ?? '')
      const allowed = ['customer', 'grower', 'delivery'] as const
      const roles = Array.isArray(body.roles)
        ? body.roles.filter((r): r is (typeof allowed)[number] => allowed.includes(r as (typeof allowed)[number]))
        : []
      if (!userId || roles.length === 0) {
        return response({ error: 'Select at least one role.' }, 400)
      }
      const updated = await payload.update({
        collection: 'users',
        id: userId,
        data: { roles },
        overrideAccess: true,
      })
      return response({ user: { id: String(updated.id), roles: updated.roles } })
    }

    if (body.action === 'verify-kyc') {
      const userId = String(body.userId ?? '')
      const status = body.kycStatus
      const kycNotes = typeof body.kycNotes === 'string' ? body.kycNotes.slice(0, 240) : ''
      if (!userId || !['pending', 'verified', 'rejected'].includes(String(status))) {
        return response({ error: 'Invalid KYC status.' }, 400)
      }
      const updated = await payload.update({
        collection: 'users',
        id: userId,
        data: { kycStatus: status as 'pending' | 'verified' | 'rejected', kycNotes },
        overrideAccess: true,
      })
      return response({ user: { id: String(updated.id), kycStatus: updated.kycStatus, kycNotes: updated.kycNotes } })
    }

    if (body.action === 'resolve-issue') {
      const orderId = Number(body.orderId)
      const resolutionStatus = body.resolutionStatus === 'refunded' ? 'refunded' : 'resolved'
      const note = typeof body.note === 'string' ? body.note.slice(0, 240) : 'Resolved by Admin'
      if (!Number.isInteger(orderId) || orderId <= 0) {
        return response({ error: 'Order ID is required.' }, 400)
      }
      const order = await resolveOrderIssue({ orderId, resolutionStatus, note })
      return response({ order })
    }

    if (body.action === 'impersonate-portal') {
      const targetRole = String(body.role ?? 'customer')
      if (!['customer', 'grower', 'delivery'].includes(targetRole)) {
        return response({ error: 'Invalid portal role.' }, 400)
      }
      // Log into the multi-role operator account (partner@zenvego.local) so Admin can test/use every portal seamlessly
      const found = await payload.find({
        collection: 'users',
        where: { email: { equals: 'partner@zenvego.local' } },
        limit: 1,
        overrideAccess: true,
      })
      const operator = found.docs[0]
      if (!operator) return response({ error: 'Operator account not found.' }, 404)
      await appAuth.issueSessionForUser(operator, secureCookie(request))
      return response({
        ok: true,
        redirectTo: targetRole === 'customer' ? '/' : `/${targetRole}`,
      })
    }

    if (body.action === 'impersonate-user') {
      const userId = String(body.userId ?? '')
      if (!userId) return response({ error: 'User ID required.' }, 400)
      const targetUser = await payload.findByID({
        collection: 'users',
        id: userId,
        overrideAccess: true,
      })
      if (!targetUser) return response({ error: 'User not found.' }, 404)
      await appAuth.issueSessionForUser(targetUser, secureCookie(request))
      const requestedRole = typeof body.role === 'string' ? body.role : ''
      const chosenRole =
        requestedRole && targetUser.roles.includes(requestedRole as 'customer' | 'grower' | 'delivery')
          ? requestedRole
          : targetUser.roles.includes('grower')
            ? 'grower'
            : targetUser.roles.includes('delivery')
              ? 'delivery'
              : 'customer'
      return response({
        ok: true,
        redirectTo: chosenRole === 'customer' ? '/' : `/${chosenRole}`,
      })
    }

    if (body.action === 'delete-user') {
      const userId = String(body.userId ?? '')
      if (!userId) return response({ error: 'User ID required.' }, 400)
      await payload.delete({
        collection: 'users',
        id: userId,
        overrideAccess: true,
      })
      return response({ deleted: true, userId })
    }

    if (body.action === 'admin-order-control') {
      const orderId = Number(body.orderId)
      const status = String(body.status ?? '')
      const allowedStatuses = ['New order', 'Accepted', 'Picked up', 'Delivered', 'Delayed'] as const
      if (!Number.isInteger(orderId) || orderId <= 0 || !allowedStatuses.includes(status as (typeof allowedStatuses)[number])) {
        return response({ error: 'Valid order ID and status required.' }, 400)
      }
      const deliveryPartnerId =
        body.deliveryPartnerId === null || body.deliveryPartnerId === ''
          ? undefined
          : typeof body.deliveryPartnerId === 'string'
            ? body.deliveryPartnerId
            : undefined
      const order = await updateOrderStatus({
        orderId,
        status: status as (typeof allowedStatuses)[number],
        actorRole: 'admin',
        deliveryPartnerId,
        extraQuoteStatus: body.approveQuote === true ? 'approved' : undefined,
        note: `Super-Admin override (${admin.email})`,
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
              status: status as (typeof allowedStatuses)[number],
              ...(deliveryPartnerId ? { deliveryPartner: Number(deliveryPartnerId) } : {}),
            },
            overrideAccess: true,
          })
          .catch(() => {})
      }
      return response({ order })
    }

    if (body.action === 'admin-listing-control') {
      const listingId = String(body.listingId ?? '')
      if (!listingId) return response({ error: 'Listing ID required.' }, 400)
      if (body.op === 'delete') {
        await payload.delete({
          collection: 'market-listings',
          id: listingId,
          overrideAccess: true,
        })
        return response({ deleted: true, listingId })
      }
      const data: { price?: number; stock?: number } = {}
      if (typeof body.price === 'number' && Number.isFinite(body.price) && body.price >= 1) {
        data.price = Math.round(body.price)
      }
      if (typeof body.stock === 'number' && Number.isFinite(body.stock) && body.stock >= 0) {
        data.stock = Math.round(body.stock)
      }
      const updated = await payload.update({
        collection: 'market-listings',
        id: listingId,
        data,
        overrideAccess: true,
      })
      return response({
        listing: {
          id: String(updated.id),
          price: Number(updated.price),
          stock: Number(updated.stock),
        },
      })
    }

    return response({ error: 'Unknown admin action.' }, 400)
  } catch {
    return response({ error: 'Couldn’t save admin changes.' }, 503)
  }
}
