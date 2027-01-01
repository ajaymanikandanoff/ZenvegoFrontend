import 'server-only'
import { cookies } from 'next/headers'
import { createPayloadRequest, getPayload, JWTAuthentication, logoutOperation } from 'payload'
import config from '@payload-config'

const cookieName = 'app-session'

export function createAppAuth(collection: 'users') {
  async function currentUser() {
    const token = (await cookies()).get(cookieName)?.value
    if (!token) return null
    const payload = await getPayload({ config })
    // Validate only the dedicated app cookie with Payload's local strategy,
    // independently of the platform-managed Admin auth strategy.
    const { user } = await JWTAuthentication({
      payload,
      strategyName: 'local-jwt',
      headers: new Headers({ Authorization: `JWT ${token}`, DisableAutologin: 'true' }),
    })
    return user?.collection === collection ? user : null
  }

  async function login(email: string, password: string) {
    const payload = await getPayload({ config })
    return payload.login({ collection, data: { email, password }, overrideAccess: false })
  }

  async function storeSession(token: string, exp: number | undefined, secure: boolean) {
    const jar = await cookies()
    jar.set(cookieName, token, {
      httpOnly: true, secure, path: '/', sameSite: secure ? 'none' : 'lax',
      partitioned: secure,
      maxAge: exp ? Math.max(0, exp - Math.floor(Date.now() / 1000)) : 60 * 60 * 8,
    })
  }

  async function logout(secure: boolean) {
    const user = await currentUser()
    if (user) {
      const payload = await getPayload({ config })
      const req = await createPayloadRequest({ user, payload })
      await logoutOperation({ collection: payload.collections[collection], req })
    }
    await storeSession('', 1, secure)
  }

  return { currentUser, login, storeSession, logout }
}

export const appAuth = createAppAuth('users')
