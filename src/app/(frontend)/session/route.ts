import config from '@payload-config'
import { appAuth } from '@/lib/app-auth'
import { getPayload, ValidationError } from 'payload'

const roleNames = ['customer', 'grower', 'delivery'] as const
const response = (body: object, status = 200) => Response.json(body, {
  status, headers: { 'Cache-Control': 'private, no-store' },
})
const secureCookie = (request: Request) => process.env.NODE_ENV === 'production'
  || request.headers.get('x-forwarded-proto') === 'https'
  || process.env.FIGMA_PUBLIC_URL?.startsWith('https://') === true
  || request.url.startsWith('https://')

export async function GET() {
  try {
    const user = await appAuth.currentUser()
    return response({ roles: user ? roleNames.filter(role => user.roles.includes(role)) : [] })
  } catch {
    return response({ error: 'Could not check your session.' }, 503)
  }
}

export async function POST(request: Request) {
  const source = request.headers.get('sec-fetch-site')
  if ((source && source !== 'same-origin') || !request.headers.get('content-type')?.startsWith('application/json')) {
    return response({ error: 'This request must come from Zenvego.' }, 403)
  }
  const body: unknown = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') return response({ error: 'Invalid request.' }, 400)
  const data = body as Record<string, unknown>
  if (data.action === 'logout') {
    try {
      await appAuth.logout(secureCookie(request))
      return response({ roles: [] })
    } catch {
      return response({ error: 'Could not sign out. Please try again.' }, 503)
    }
  }
  if (data.action !== 'login' && data.action !== 'signup') return response({ error: 'Invalid request.' }, 400)
  const role = roleNames.find(option => option === data.role)
  if (!role || (data.action === 'signup' && role !== 'customer')) {
    return response({ error: 'Only customers can sign up here.' }, 403)
  }
  const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : ''
  const password = typeof data.password === 'string' ? data.password : ''
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password || password.length > 128) {
    return response({ error: 'Enter a valid email address and password.' }, 400)
  }
  if (data.action === 'signup') {
    if (password.length < 12) return response({ error: 'Choose a password with at least 12 characters.' }, 400)
    try {
      const payload = await getPayload({ config })
      await payload.create({ collection: 'users', data: { email, password, roles: ['customer'] }, overrideAccess: false, context: { customerSignup: true } })
    } catch (error) {
      return error instanceof ValidationError
        ? response({ error: 'Could not create this account. If you already have one, sign in instead.' }, 400)
        : response({ error: 'Account creation is temporarily unavailable. Please try again.' }, 503)
    }
  }
  try {
    const { token, user, exp } = await appAuth.login(email, password)
    if (!token || !user) return response({ error: 'That email or password didn’t work.' }, 401)
    const roles = roleNames.filter(option => user.roles.includes(option))
    if (!roles.includes(role)) return response({ error: 'This account doesn’t have access to this portal.' }, 403)
    await appAuth.storeSession(token, exp, secureCookie(request))
    return response({ roles })
  } catch {
    return response({ error: data.action === 'signup' ? 'Account created. Please sign in with your email and password.' : 'Could not sign in. Check your email and password or try again later.' }, 401)
  }
}
