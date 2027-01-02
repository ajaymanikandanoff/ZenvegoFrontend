import { ensureSeeded } from '@/lib/db/bootstrap'
import { calculateDeliveryCost, getDeliveryPricingConfig } from '@/lib/db/pricing-db'
import { getPlatformSettings } from '@/lib/db/settings-db'

const response = (data: object, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })

export async function GET(request: Request) {
  try {
    await ensureSeeded()
    const [pricing, settings] = await Promise.all([getDeliveryPricingConfig(), getPlatformSettings()])
    const distanceParam = new URL(request.url).searchParams.get('distanceKm')
    const distanceKm = distanceParam !== null ? Number(distanceParam) : null
    const estimate =
      distanceKm !== null && Number.isFinite(distanceKm) && distanceKm >= 0
        ? calculateDeliveryCost(distanceKm, pricing)
        : null

    return response({
      pricing,
      estimate,
      adminFixedLimitKm: pricing.adminFixedLimitKm,
      brand: {
        domain: settings.brandDomain,
        supportEmail: settings.supportEmail,
        googleMapsApiKey: settings.googleMapsApiKey,
        googleOAuthConfigured: Boolean(settings.googleClientId && settings.googleClientSecret),
      },
    })
  } catch {
    return response({ error: 'Couldn’t load pricing rules.' }, 503)
  }
}
