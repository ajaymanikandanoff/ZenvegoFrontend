import config from '@payload-config'
import { appAuth } from '@/lib/app-auth'
import {
  approximate,
  categories,
  distanceKm,
  listingUnits,
  readPoint,
  textValue,
  validPostcode,
} from '@/lib/local-market'
import type { MarketListing } from '@/payload-types'
import { getPayload } from 'payload'
import type { Where } from 'payload'

const response = (data: object, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
const validPrice = (price: number) =>
  Number.isFinite(price) && price >= 1 && price <= 100000 && Number(price.toFixed(2)) === price
const toItem = (doc: MarketListing, distance: number | null = null) => ({
  id: String(doc.id),
  name: doc.name,
  category: doc.category,
  grower: doc.grower,
  price: doc.price,
  stock: doc.stock,
  unit: doc.unit,
  distance,
  image: typeof doc.photo === 'object' && doc.photo ? (doc.photo.url ?? '') : '',
})

export async function GET() {
  try {
    const user = await appAuth.currentUser()
    if (!user?.roles.includes('grower'))
      return response({ error: 'Please sign in as a grower.' }, 401)
    const payload = await getPayload({ config })
    const result = await payload.find({
      collection: 'market-listings',
      user,
      overrideAccess: false,
      context: { marketRead: 'inventory' },
      where: { owner: { equals: user.id } },
      depth: 1,
      limit: 100,
      sort: '-createdAt',
    })
    return response({ items: result.docs.map((doc) => toItem(doc)) })
  } catch {
    return response({ error: 'Couldn’t load your listings.' }, 503)
  }
}

export async function PATCH(request: Request) {
  const source = request.headers.get('sec-fetch-site')
  if (
    (source && source !== 'same-origin') ||
    !request.headers.get('content-type')?.startsWith('application/json')
  ) {
    return response({ error: 'Invalid request.' }, 403)
  }
  try {
    const user = await appAuth.currentUser()
    if (!user?.roles.includes('grower'))
      return response({ error: 'Please sign in as a grower.' }, 401)
    const data = await request.json().catch(() => null)
    const id = textValue(data?.id)
    const price = data?.price
    const stock = data?.stock
    if (
      !id ||
      id.length > 128 ||
      !Number.isInteger(stock) ||
      stock < 0 ||
      stock > 10000 ||
      !validPrice(price)
    ) {
      return response(
        { error: 'Check your price and enter a whole number of units in stock.' },
        400,
      )
    }
    const payload = await getPayload({ config })
    const { docs, errors } = await payload.update({
      collection: 'market-listings',
      user,
      overrideAccess: false,
      where: { and: [{ id: { equals: id } }, { owner: { equals: user.id } }] },
      data: { price, stock },
      context: { stockForm: true, marketRead: 'inventory' },
      depth: 1,
      limit: 1,
    })
    if (errors.length)
      return response(
        { error: 'Couldn’t update this listing. Check the values and try again.' },
        400,
      )
    if (!docs[0]) return response({ error: 'Listing not found in your garden.' }, 404)
    return response({ item: toItem(docs[0]) })
  } catch {
    return response({ error: 'Couldn’t update this listing. Please try again.' }, 503)
  }
}

export async function POST(request: Request) {
  const source = request.headers.get('sec-fetch-site')
  if (source && source !== 'same-origin') return response({ error: 'Invalid request.' }, 403)
  try {
    const user = await appAuth.currentUser()
    if (!user) return response({ error: 'Please sign in to Zenvego.' }, 401)
    const payload = await getPayload({ config })
    const type = request.headers.get('content-type') ?? ''
    if (type.startsWith('application/json')) {
      if (!user.roles.includes('customer'))
        return response({ error: 'Customer access is required.' }, 403)
      const input = await request.json().catch(() => null)
      const pin = readPoint(input?.point),
        postcode = textValue(input?.postcode)
      if (!pin && !validPostcode(postcode))
        return response({ error: 'Use your current location or a saved PIN code.' }, 400)
      const where: Where = { stock: { greater_than: 0 } }
      if (pin) {
        const lonDelta = 0.1 / Math.max(0.0001, Math.cos((pin.lat * Math.PI) / 180))
        where.latitude = { greater_than_equal: pin.lat - 0.1, less_than_equal: pin.lat + 0.1 }
        if (lonDelta < 180) {
          const low = pin.lng - lonDelta,
            high = pin.lng + lonDelta
          if (low < -180 || high > 180)
            where.or = [
              { longitude: { greater_than_equal: low < -180 ? low + 360 : low } },
              { longitude: { less_than_equal: high > 180 ? high - 360 : high } },
            ]
          else where.longitude = { greater_than_equal: low, less_than_equal: high }
        }
      } else where.postcode = { equals: postcode }
      const { docs } = await payload.find({
        collection: 'market-listings',
        user,
        overrideAccess: false,
        context: { marketRead: 'nearby' },
        where,
        depth: 1,
        limit: 1000,
        sort: '-createdAt',
      })
      const items = docs
        .map((doc) =>
          toItem(doc, pin ? distanceKm(pin, { lat: doc.latitude, lng: doc.longitude }) : null),
        )
        .filter((doc) => doc.distance === null || doc.distance <= 10)
        .sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0))
        .slice(0, 100)
      return response({ items })
    }
    if (!type.startsWith('multipart/form-data'))
      return response({ error: 'Invalid submission.' }, 400)
    if (!user.roles.includes('grower'))
      return response({ error: 'Only approved growers can publish listings.' }, 403)
    if (Number(request.headers.get('content-length')) > 4_100_000)
      return response({ error: 'Choose a photo under 4 MB.' }, 413)
    const form = await request.formData()
    const name = textValue(form.get('name')),
      grower = textValue(form.get('grower')),
      postcode = textValue(form.get('postcode'))
    const category = categories.find((option) => option.value === form.get('category'))?.value
    const unit = listingUnits.find((option) => option === form.get('unit'))
    const stock = Number(form.get('stock')),
      price = Number(form.get('price'))
    const pin = readPoint({
      lat: form.get('latitude') === null ? NaN : Number(form.get('latitude')),
      lng: form.get('longitude') === null ? NaN : Number(form.get('longitude')),
    })
    if (
      !name ||
      name.length > 90 ||
      !grower ||
      grower.length > 80 ||
      !validPostcode(postcode) ||
      !category ||
      !unit ||
      !form.get('stock') ||
      !Number.isInteger(stock) ||
      stock < 0 ||
      stock > 10000 ||
      !validPrice(price) ||
      !pin
    ) {
      return response(
        { error: 'Check your listing details, pickup PIN code and current location.' },
        400,
      )
    }
    let photo: string | undefined
    const file = form.get('photo')
    if (file instanceof File && file.size) {
      if (file.size > 4_000_000 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        return response({ error: 'Choose a JPEG, PNG or WebP photo under 4 MB.' }, 400)
      }
      const buffer = Buffer.from(await file.arrayBuffer())
      const valid =
        file.type === 'image/jpeg'
          ? buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255
          : file.type === 'image/png'
            ? buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
            : buffer.toString('ascii', 0, 4) === 'RIFF' &&
              buffer.toString('ascii', 8, 12) === 'WEBP'
      if (!valid) return response({ error: 'This photo format couldn’t be read.' }, 400)
      const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[file.type]
      const uploaded = await payload.create({
        collection: 'media',
        data: { alt: name },
        user,
        overrideAccess: false,
        context: { listingPhoto: true },
        file: {
          data: buffer,
          mimetype: file.type,
          name: `listing-${crypto.randomUUID()}.${extension}`,
          size: buffer.length,
        },
      })
      photo = uploaded.id
    }
    const grid = approximate(pin)
    const listing = await payload.create({
      collection: 'market-listings',
      data: {
        name,
        grower,
        postcode,
        category,
        stock,
        price,
        unit,
        owner: user.id,
        latitude: grid.lat,
        longitude: grid.lng,
        photo,
      },
      user,
      overrideAccess: false,
      context: { listingForm: true, marketRead: 'inventory' },
      depth: 1,
    })
    return response({ item: toItem(listing) }, 201)
  } catch {
    return response({ error: 'Couldn’t complete the market request. Please try again.' }, 503)
  }
}
