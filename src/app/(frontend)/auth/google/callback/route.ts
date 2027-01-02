import crypto from 'crypto'
import { cookies } from 'next/headers'
import config from '@payload-config'
import { appAuth } from '@/lib/app-auth'
import { ensureSeeded } from '@/lib/db/bootstrap'
import { upsertPartnerLocation } from '@/lib/db/delivery-db'
import { getPlatformSettings } from '@/lib/db/settings-db'
import { getPayload } from 'payload'

const roleNames = ['customer', 'grower', 'delivery'] as const
type PortalRole = (typeof roleNames)[number]

const secureCookie = (request: Request) =>
  request.headers.get('x-forwarded-proto') === 'https' || request.url.startsWith('https://')

export async function GET(request: Request) {
  await ensureSeeded()
  const url = new URL(request.url)
  const code = url.searchParams.get('code')
  const state = url.searchParams.get('state')

  const jar = await cookies()
  const storedRaw = jar.get('zenvego-oauth-state')?.value
  if (!code || !state || !storedRaw) {
    return Response.redirect(new URL('/?authError=google_state', request.url), 302)
  }

  const stored = JSON.parse(storedRaw) as { state?: string; role?: PortalRole }
  if (stored.state !== state) {
    return Response.redirect(new URL('/?authError=google_state', request.url), 302)
  }

  const role: PortalRole = roleNames.includes(stored.role as PortalRole) ? (stored.role as PortalRole) : 'customer'
  const settings = await getPlatformSettings()
  if (!settings.googleClientId || !settings.googleClientSecret) {
    return Response.redirect(new URL('/?authError=google_unconfigured', request.url), 302)
  }

  const callbackUrl = new URL('/auth/google/callback', url.origin).toString()
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: settings.googleClientId,
      client_secret: settings.googleClientSecret,
      redirect_uri: callbackUrl,
      grant_type: 'authorization_code',
    }),
  })
  if (!tokenRes.ok) {
    return Response.redirect(new URL(`/${role === 'customer' ? '' : role}?authError=google_token`, request.url), 302)
  }
  const tokens = (await tokenRes.json()) as { access_token?: string }
  if (!tokens.access_token) {
    return Response.redirect(new URL(`/${role === 'customer' ? '' : role}?authError=google_token`, request.url), 302)
  }

  const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  })
  if (!userInfoRes.ok) {
    return Response.redirect(new URL(`/${role === 'customer' ? '' : role}?authError=google_profile`, request.url), 302)
  }
  const profile = (await userInfoRes.json()) as { sub?: string; email?: string; name?: string }
  const email = profile.email?.trim().toLowerCase()
  if (!email) {
    return Response.redirect(new URL(`/${role === 'customer' ? '' : role}?authError=google_email`, request.url), 302)
  }

  const payload = await getPayload({ config })
  const existing = await payload.find({
    collection: 'users',
    where: { email: { equals: email } },
    limit: 1,
    overrideAccess: true,
  })

  let user = existing.docs[0]
  if (!user) {
    const displayName = profile.name?.trim() || email.split('@')[0]
    user = await payload.create({
      collection: 'users',
      data: {
        email,
        name: displayName,
        googleId: profile.sub ?? '',
        password: crypto.randomBytes(24).toString('hex'),
        roles: [role],
        ...(role === 'grower' ? { businessName: `${displayName}'s Garden` } : {}),
        ...(role === 'delivery' ? { vehicleType: 'E_BIKE' } : {}),
      },
      context: { seed: true },
      overrideAccess: true,
    })
  } else {
    const updatedRoles = user.roles.includes(role) ? user.roles : [...user.roles, role]
    user = await payload.update({
      collection: 'users',
      id: user.id,
      data: {
        roles: updatedRoles,
        ...(profile.sub && !user.googleId ? { googleId: profile.sub } : {}),
        ...(profile.name && !user.name ? { name: profile.name } : {}),
      },
      overrideAccess: true,
    })
  }

  if (role === 'delivery') {
    await upsertPartnerLocation({
      partnerId: String(user.id),
      partnerName: user.name || email,
      vehicleType: user.vehicleType || 'E_BIKE',
      locationEnabled: Boolean(user.locationEnabled),
      latitude: user.latitude ?? null,
      longitude: user.longitude ?? null,
      locationLabel: user.locationAddress || (user.postcode ? `PIN ${user.postcode}` : ''),
    })
  }

  await appAuth.issueSessionForUser(user, secureCookie(request))
  jar.delete('zenvego-oauth-state')
  return Response.redirect(new URL(role === 'customer' ? '/' : `/${role}`, request.url), 302)
}
