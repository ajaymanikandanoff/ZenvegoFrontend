import config from '@payload-config'
import { appAuth } from '@/lib/app-auth'
import {
  addressLabels,
  approximate,
  listLimit,
  readPoint,
  readShoppingList,
  textValue,
  validPostcode,
} from '@/lib/local-market'
import type { Address as AddressRecord, User } from '@/payload-types'
import { getPayload } from 'payload'

const response = (data: object, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
const profile = (user: User) => ({
  name: user.name ?? '',
  email: user.email,
  phone: user.phone ?? '',
})
function addressArea(value: unknown) {
  const point = readPoint(value)
  return point && approximate(point)
}
const address = (doc: AddressRecord) => ({
  id: String(doc.id),
  label: doc.label,
  street: doc.street,
  locality: doc.locality,
  city: doc.city,
  postcode: doc.postcode,
  landmark: doc.landmark,
  point: addressArea({ lat: doc.latitude, lng: doc.longitude }),
})

export async function GET() {
  try {
    const user = await appAuth.currentUser()
    if (!user?.roles.includes('customer'))
      return response({ error: 'Please sign in as a customer.' }, 401)
    const payload = await getPayload({ config })
    const { docs } = await payload.find({
      collection: 'addresses',
      user,
      overrideAccess: false,
      depth: 0,
      limit: 20,
      sort: '-createdAt',
      where: { owner: { equals: user.id } },
    })
    return response({
      ...profile(user),
      addresses: docs.map(address),
      shoppingList: (user.shoppingList ?? [])
        .filter((line) => line.name)
        .map((line) => ({
          name: line.name,
          amount: line.amount ?? '',
          done: line.done === true,
        })),
    })
  } catch {
    return response({ error: 'Couldn’t load your account. Please try again.' }, 503)
  }
}

export async function POST(request: Request) {
  const source = request.headers.get('sec-fetch-site')
  if (
    (source && source !== 'same-origin') ||
    !request.headers.get('content-type')?.startsWith('application/json')
  )
    return response({ error: 'Invalid request.' }, 403)
  const data = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!data || typeof data !== 'object') return response({ error: 'Invalid request.' }, 400)
  try {
    const user = await appAuth.currentUser()
    if (!user?.roles.includes('customer'))
      return response({ error: 'Please sign in as a customer.' }, 401)
    const payload = await getPayload({ config })
    if (data.action === 'save-list') {
      const shoppingList = readShoppingList(data.items)
      if (!shoppingList)
        return response(
          { error: `Enter up to ${listLimit} items with a name and an optional quantity.` },
          400,
        )
      await payload.update({
        collection: 'users',
        id: user.id,
        user,
        overrideAccess: false,
        context: { accountForm: true, listForm: true },
        data: { shoppingList },
      })
      return response({ shoppingList })
    }
    if (data.action === 'profile') {
      const name = textValue(data.name),
        email = textValue(data.email).toLowerCase(),
        phone = textValue(data.phone).replace(/[\s()-]/g, '')
      if (
        !name ||
        name.length > 100 ||
        email.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        (phone && !/^\+?\d{10,15}$/.test(phone))
      )
        return response(
          { error: 'Enter a name, a valid email and a valid phone number (or leave phone blank).' },
          400,
        )
      if (email !== user.email) {
        if (typeof data.password !== 'string' || !data.password || data.password.length > 128)
          return response(
            { error: 'Enter your current password to change your sign-in email.' },
            400,
          )
        try {
          const proof = await appAuth.login(user.email, data.password)
          if (!proof.user || proof.user.id !== user.id)
            return response({ error: 'The current password didn’t match.' }, 403)
          if (proof.token) await appAuth.revokeSession(proof.token)
        } catch {
          return response(
            { error: 'Couldn’t confirm that password. Try again later if the account is locked.' },
            403,
          )
        }
      }
      const updated = await payload.update({
        collection: 'users',
        id: user.id,
        user,
        overrideAccess: false,
        context: { accountForm: true },
        data: { name, email, phone },
      })
      return response(profile(updated))
    }
    if (!['save-address', 'remove-address'].includes(String(data.action)))
      return response({ error: 'Unknown action.' }, 400)
    const id = textValue(data.id)
    const context = { addressForm: true }
    const existing = id
      ? await payload
          .find({
            collection: 'addresses',
            where: { and: [{ id: { equals: id } }, { owner: { equals: user.id } }] },
            user,
            overrideAccess: false,
            depth: 0,
            limit: 1,
          })
          .then((result) => result.docs[0])
      : undefined
    if (id && !existing) return response({ error: 'That address was not found.' }, 404)
    if (data.action === 'remove-address') {
      if (!existing) return response({ error: 'That address was not found.' }, 404)
      await payload.delete({
        collection: 'addresses',
        id: existing.id,
        user,
        overrideAccess: false,
        context,
      })
      return response({ id })
    }
    const label = addressLabels.find((option) => option === data.label)
    const street = textValue(data.street),
      locality = textValue(data.locality),
      city = textValue(data.city)
    const postcode = textValue(data.postcode),
      landmark = textValue(data.landmark)
    const pin = addressArea(data.point)
    if (
      !label ||
      !street ||
      street.length > 140 ||
      !locality ||
      locality.length > 100 ||
      !city ||
      city.length > 80 ||
      !validPostcode(postcode) ||
      landmark.length > 100
    ) {
      return response(
        { error: 'Enter the street, area, city and a valid six-digit PIN code.' },
        400,
      )
    }
    const fields = {
      label,
      street,
      locality,
      city,
      postcode,
      landmark,
      latitude: pin?.lat ?? null,
      longitude: pin?.lng ?? null,
    }
    if (!existing) {
      const { totalDocs } = await payload.count({
        collection: 'addresses',
        where: { owner: { equals: user.id } },
        user,
        overrideAccess: false,
      })
      if (totalDocs >= 20)
        return response({ error: 'Remove a saved address before adding another.' }, 400)
    }
    const saved = existing
      ? await payload.update({
          collection: 'addresses',
          id: existing.id,
          data: fields,
          user,
          overrideAccess: false,
          context,
        })
      : await payload.create({
          collection: 'addresses',
          data: { ...fields, owner: user.id },
          user,
          overrideAccess: false,
          context,
        })
    return response({ address: address(saved) })
  } catch {
    return response(
      {
        error:
          'Couldn’t save this change. Check your entries and whether the email is already in use.',
      },
      400,
    )
  }
}
