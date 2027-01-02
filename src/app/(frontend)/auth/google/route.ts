import crypto from 'crypto'
import { cookies } from 'next/headers'
import config from '@payload-config'
import { appAuth } from '@/lib/app-auth'
import { ensureSeeded } from '@/lib/db/bootstrap'
import { upsertPartnerLocation } from '@/lib/db/delivery-db'
import { getPlatformSettings } from '@/lib/db/settings-db'
import { SUPPORT_EMAIL, textValue } from '@/lib/local-market'
import { getPayload } from 'payload'

const roleNames = ['customer', 'grower', 'delivery'] as const
type PortalRole = (typeof roleNames)[number]

const secureCookie = (request: Request) =>
  request.headers.get('x-forwarded-proto') === 'https' || request.url.startsWith('https://')

function portalRedirectPath(role: PortalRole) {
  return role === 'customer' ? '/' : `/${role}`
}

export async function GET(request: Request) {
  await ensureSeeded()
  const url = new URL(request.url)
  const requestedRole = url.searchParams.get('role')
  const role: PortalRole = roleNames.includes(requestedRole as PortalRole)
    ? (requestedRole as PortalRole)
    : 'customer'

  const settings = await getPlatformSettings()
  const state = crypto.randomBytes(16).toString('hex')
  const jar = await cookies()
  jar.set('zenvego-oauth-state', JSON.stringify({ state, role }), {
    httpOnly: true,
    secure: secureCookie(request),
    path: '/',
    sameSite: 'lax',
    maxAge: 600,
  })

  if (settings.googleClientId && settings.googleClientSecret) {
    const callbackUrl = new URL('/auth/google/callback', url.origin).toString()
    const googleAuth = new URL('https://accounts.google.com/o/oauth2/v2/auth')
    googleAuth.searchParams.set('client_id', settings.googleClientId)
    googleAuth.searchParams.set('redirect_uri', callbackUrl)
    googleAuth.searchParams.set('response_type', 'code')
    googleAuth.searchParams.set('scope', 'openid email profile')
    googleAuth.searchParams.set('prompt', 'select_account')
    googleAuth.searchParams.set('state', state)
    return Response.redirect(googleAuth.toString(), 302)
  }

  if (process.env.NODE_ENV === 'production') {
    return new Response(
      `Google Sign-In requires GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Admin Console or .env (${settings.supportEmail}).`,
      { status: 503 },
    )
  }

  // Local development Google account chooser when Google OAuth client keys are not yet configured
  const defaultEmail =
    role === 'customer'
      ? 'customer@zenvego.local'
      : role === 'grower'
        ? 'grower@zenvego.local'
        : 'delivery@zenvego.local'
  const roleLabel =
    role === 'customer' ? 'Customer' : role === 'grower' ? 'Home Grower' : 'Delivery Partner'

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Sign in with Google · ${settings.brandDomain}</title>
  <style>
    body { margin:0; font-family: system-ui, -apple-system, sans-serif; background:#F9F8F3; color:#0A3631; display:grid; place-items:center; min-height:100svh; padding:16px; }
    .card { background:#fff; border:1px solid rgba(10,54,49,.15); border-radius:24px; padding:28px; width:min(100%, 440px); box-shadow:0 20px 40px rgba(10,54,49,.08); }
    .badge { display:inline-flex; align-items:center; gap:8px; font-weight:700; font-size:13px; color:#005F56; background:#F9F8F3; padding:6px 12px; border-radius:999px; }
    h1 { margin:14px 0 6px; font-size:24px; }
    p { margin:0 0 14px; font-size:14px; line-height:1.5; color:#31544f; }
    .acct { width:100%; text-align:left; border:1px solid rgba(10,54,49,.18); background:#fff; border-radius:14px; padding:12px 14px; margin-bottom:10px; cursor:pointer; font-size:14px; }
    .acct:hover { border-color:#005F56; background:#F9F8F3; }
    .acct strong { display:block; font-size:15px; color:#0A3631; }
    .acct span { color:#4a6b66; font-size:13px; }
    label { display:block; font-size:13px; font-weight:700; margin:12px 0 6px; }
    input { width:100%; box-sizing:border-box; padding:11px 12px; border-radius:10px; border:1px solid rgba(10,54,49,.28); font-size:15px; }
    .btn { margin-top:12px; width:100%; border:0; border-radius:999px; background:#005F56; color:#fff; font-weight:700; font-size:14px; padding:12px 16px; cursor:pointer; }
    .note { margin-top:14px; padding-top:12px; border-top:1px solid rgba(10,54,49,.12); font-size:12px; color:#4a6b66; }
    a { color:#005F56; font-weight:700; }
  </style>
</head>
<body>
  <main class="card">
    <span class="badge">G · Google Sign-In · ${settings.brandDomain}</span>
    <h1>Choose a Google account</h1>
    <p>Continue to <strong>zenvego.in</strong> as <strong>${roleLabel}</strong>.</p>
    <form method="POST" action="/auth/google">
      <input type="hidden" name="role" value="${role}" />
      <input type="hidden" name="state" value="${state}" />
      <button class="acct" type="submit" name="email" value="${SUPPORT_EMAIL}">
        <strong>Zenvego Official (${SUPPORT_EMAIL})</strong>
        <span>Sign in / register as ${roleLabel}</span>
      </button>
      <button class="acct" type="submit" name="email" value="${defaultEmail}">
        <strong>${defaultEmail}</strong>
        <span>Seeded ${roleLabel} account</span>
      </button>
    </form>
    <form method="POST" action="/auth/google">
      <input type="hidden" name="role" value="${role}" />
      <input type="hidden" name="state" value="${state}" />
      <label for="custom-google-email">Or enter your Gmail / Google Workspace address</label>
      <input id="custom-google-email" type="email" name="email" required placeholder="you@gmail.com" />
      <input type="hidden" name="name" value="" />
      <button class="btn" type="submit">Continue with Google</button>
    </form>
    <p class="note">
      To use live Google OAuth consent screen in production, add <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code> in <a href="/admin-console">Admin Console</a> or <code>.env</code>.
      <br /><a href="${portalRedirectPath(role)}">Back to ${roleLabel} sign-in</a>
    </p>
  </main>
</body>
</html>`

  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } })
}

export async function POST(request: Request) {
  if (process.env.NODE_ENV === 'production') {
    return Response.json({ error: 'Use Google OAuth callback in production.' }, { status: 403 })
  }
  const source = request.headers.get('sec-fetch-site')
  if (source && source !== 'same-origin') {
    return Response.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  await ensureSeeded()
  const form = await request.formData()
  const email = textValue(form.get('email')).toLowerCase()
  const roleInput = textValue(form.get('role'))
  const state = textValue(form.get('state'))
  const role: PortalRole = roleNames.includes(roleInput as PortalRole) ? (roleInput as PortalRole) : 'customer'

  const jar = await cookies()
  const stored = jar.get('zenvego-oauth-state')?.value
  if (!stored) return Response.json({ error: 'Missing OAuth state.' }, { status: 400 })
  const parsed = JSON.parse(stored) as { state?: string; role?: PortalRole }
  if (!state || parsed.state !== state) return Response.json({ error: 'Invalid OAuth state.' }, { status: 400 })

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Response.json({ error: 'Enter a valid Google email address.' }, { status: 400 })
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
    const displayName = email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
    user = await payload.create({
      collection: 'users',
      data: {
        email,
        name: displayName,
        password: crypto.randomBytes(24).toString('hex'),
        roles: [role],
        ...(role === 'grower' ? { businessName: `${displayName}'s Garden`, postcode: '560038', latitude: 12.97, longitude: 77.64, locationEnabled: true } : {}),
        ...(role === 'delivery' ? { vehicleType: 'E_BIKE' } : {}),
      },
      context: { seed: true },
      overrideAccess: true,
    })
  } else if (!user.roles.includes(role)) {
    user = await payload.update({
      collection: 'users',
      id: user.id,
      data: { roles: [...new Set([...user.roles, role])] },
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
  return Response.redirect(new URL(portalRedirectPath(role), request.url), 302)
}
