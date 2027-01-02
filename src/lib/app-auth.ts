import 'server-only'
import { cookies } from 'next/headers'
import { createAuthToken, createPayloadRequest, getPayload, JWTAuthentication, logoutOperation } from 'payload'
import config from '@payload-config'
import type { User } from '@/payload-types'

const cookieName = 'app-session'
const adminCookieName = 'payload-token'

export function createAppAuth(collection: 'users') {
  async function userFromToken(token?: string) {
    if (!token) return null
    const payload = await getPayload({ config })
    const { user } = await JWTAuthentication({
      payload,
      strategyName: 'local-jwt',
      headers: new Headers({ Authorization: `JWT ${token}`, DisableAutologin: 'true' }),
    })
    return user?.collection === collection ? user : null
  }

  async function currentUser() {
    return userFromToken((await cookies()).get(cookieName)?.value)
  }

  async function login(email: string, password: string) {
    const payload = await getPayload({ config })
    return payload.login({ collection, data: { email, password }, overrideAccess: false })
  }

  async function issueSessionForUser(user: User, secure: boolean) {
    const payload = await getPayload({ config })
    const req = await createPayloadRequest({ user: { ...user, collection }, payload })
    const collectionConfig = payload.collections[collection].config
    const { token, exp } = await createAuthToken({
      type: 'login',
      collectionConfig,
      email: user.email,
      label: 'Zenvego Google OAuth',
      req,
      user,
    })
    await storeSession(token, exp, secure)
    return { token, exp }
  }

  async function storeSession(token: string, exp: number | undefined, secure: boolean) {
    const jar = await cookies()
    jar.set(cookieName, token, {
      httpOnly: true,
      secure,
      path: '/',
      sameSite: secure ? 'none' : 'lax',
      partitioned: secure,
      maxAge: exp ? Math.max(0, exp - Math.floor(Date.now() / 1000)) : 60 * 60 * 8,
    })
  }

  async function revokeSession(token?: string) {
    const user = await userFromToken(token)
    if (user) {
      const payload = await getPayload({ config })
      const req = await createPayloadRequest({ user, payload })
      await logoutOperation({ collection: payload.collections[collection], req })
    }
  }

  async function logout(secure: boolean) {
    await revokeSession((await cookies()).get(cookieName)?.value)
    await storeSession('', 1, secure)
  }

  return { currentUser, login, issueSessionForUser, storeSession, logout, revokeSession }
}

export async function currentAdminUser() {
  const token = (await cookies()).get(adminCookieName)?.value
  if (!token) return null
  const payload = await getPayload({ config })
  const { user } = await JWTAuthentication({
    payload,
    strategyName: 'local-jwt',
    headers: new Headers({ Authorization: `JWT ${token}`, DisableAutologin: 'true' }),
  })
  return user?.collection === 'admins' ? user : null
}

export async function storeAdminSession(token: string, exp: number | undefined, secure: boolean) {
  const jar = await cookies()
  jar.set(adminCookieName, token, {
    httpOnly: true,
    secure,
    path: '/',
    sameSite: secure ? 'none' : 'lax',
    maxAge: exp ? Math.max(0, exp - Math.floor(Date.now() / 1000)) : 60 * 60 * 8,
  })
}

export const appAuth = createAppAuth('users')
