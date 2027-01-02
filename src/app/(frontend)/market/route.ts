import config from '@payload-config'
import { appAuth } from '@/lib/app-auth'
import { ensureSeeded } from '@/lib/db/bootstrap'
import {
  deleteGrowerListing,
  getGrowerMarketListings,
  searchNearbyMarketListings,
  updateGrowerListing,
} from '@/lib/db/market-db'
import { getGrowerRatingSummaryMap } from '@/lib/db/orders-db'
import { approximate, calculateAge, categories, listingUnits, readPoint, textValue, validPostcode } from '@/lib/local-market'
import type { MarketListing } from '@/payload-types'
import { getPayload } from 'payload'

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
  postcode: doc.postcode,
  distance,
  image:
    typeof doc.photo === 'object' && doc.photo
      ? (doc.photo.url ?? '')
      : typeof doc.imagePath === 'string'
        ? doc.imagePath
        : '',
})

export async function GET() {
  try {
    await ensureSeeded()
    const user = await appAuth.currentUser()
    if (!user?.roles.includes('grower')) return response({ error: 'Please sign in as a grower.' }, 401)
    const items = await getGrowerMarketListings(String(user.id))
    return response({ items })
  } catch {
    return response({ error: 'Couldn’t load your listings.' }, 503)
  }
}

export async function POST(request: Request) {
  const source = request.headers.get('sec-fetch-site')
  if (source && source !== 'same-origin') return response({ error: 'Invalid request.' }, 403)
  try {
    await ensureSeeded()
    const user = await appAuth.currentUser()
    if (!user) return response({ error: 'Please sign in to Zenvego.' }, 401)
    const type = request.headers.get('content-type') ?? ''

    if (type.startsWith('application/json')) {
      if (!user.roles.includes('customer')) return response({ error: 'Customer access is required.' }, 403)
      const input = await request.json().catch(() => null)
      const pin = readPoint(input?.point)
      const postcode = textValue(input?.postcode)
      if (!pin && !validPostcode(postcode)) {
        return response({ error: 'Use your current location or a saved PIN code.' }, 400)
      }
      const [rawItems, ratingMap] = await Promise.all([
        searchNearbyMarketListings({ point: pin, postcode }),
        getGrowerRatingSummaryMap(),
      ])
      const items = rawItems.map((it) => {
        const oid = (it as { ownerId?: string }).ownerId ?? ''
        const rating = ratingMap[oid]
        return {
          ...it,
          growerRatingAvg: rating?.avg ?? null,
          growerRatingCount: rating?.count ?? 0,
        }
      })
      return response({ items })
    }

    if (!type.startsWith('multipart/form-data')) return response({ error: 'Invalid submission.' }, 400)
    if (!user.roles.includes('grower')) return response({ error: 'Only approved growers can publish listings.' }, 403)
    const growerAge = user.dateOfBirth ? calculateAge(user.dateOfBirth) : null
    if (!user.aadhaarNumber || !user.addressProofType || growerAge === null || growerAge < 18) {
      return response(
        { error: 'Complete your 18+ KYC (Aadhaar & Address Proof) in the KYC & Docs tab before publishing produce.' },
        403,
      )
    }
    if (user.kycStatus === 'rejected') {
      return response({ error: 'Your KYC verification was rejected. Update your documents in KYC & Docs.' }, 403)
    }
    if (Number(request.headers.get('content-length')) > 4_100_000) return response({ error: 'Choose a photo under 4 MB.' }, 413)

    const payload = await getPayload({ config })
    const form = await request.formData()
    const name = textValue(form.get('name'))
    const grower = textValue(form.get('grower'))
    const postcode = textValue(form.get('postcode'))
    const category = categories.find((option) => option.value === form.get('category'))?.value
    const unit = listingUnits.find((option) => option === form.get('unit'))
    const stock = Number(form.get('stock'))
    const price = Number(form.get('price'))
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
      !Number.isFinite(price) ||
      price < 1 ||
      price > 100000 ||
      !pin
    ) {
      return response({ error: 'Check your listing details, pickup PIN code and current location.' }, 400)
    }

    let photo: number | string | undefined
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
            : buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP'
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
        ...(photo === undefined ? {} : { photo: photo as MarketListing['photo'] }),
      },
      user,
      overrideAccess: false,
      context: { listingForm: true },
      depth: 1,
    })
    return response({ item: toItem(listing) }, 201)
  } catch {
    return response({ error: 'Couldn’t complete the market request. Please try again.' }, 503)
  }
}

export async function PATCH(request: Request) {
  const source = request.headers.get('sec-fetch-site')
  if ((source && source !== 'same-origin') || !request.headers.get('content-type')?.startsWith('application/json')) {
    return response({ error: 'Invalid request.' }, 403)
  }
  try {
    await ensureSeeded()
    const user = await appAuth.currentUser()
    if (!user?.roles.includes('grower')) return response({ error: 'Grower access is required.' }, 401)
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    const id = textValue(body?.id)
    if (!id) return response({ error: 'Listing ID is required.' }, 400)

    const patch: Partial<{ name: string; price: number; stock: number; unit: string; freshnessNote: string; harvestedAt: string }> = {}
    if (body?.name !== undefined) {
      const name = textValue(body.name)
      if (!name || name.length > 90) return response({ error: 'Enter a valid listing name.' }, 400)
      patch.name = name
    }
    if (body?.price !== undefined) {
      const price = Number(body.price)
      if (!validPrice(price)) return response({ error: 'Enter a valid price.' }, 400)
      patch.price = price
    }
    if (body?.stock !== undefined) {
      const stock = Number(body.stock)
      if (!Number.isInteger(stock) || stock < 0 || stock > 10000) return response({ error: 'Enter a valid stock count.' }, 400)
      patch.stock = stock
    }
    if (body?.unit !== undefined) {
      const unit = listingUnits.find((option) => option === body.unit)
      if (!unit) return response({ error: 'Select a valid unit.' }, 400)
      patch.unit = unit
    }
    if (body?.freshnessNote !== undefined) {
      patch.freshnessNote = textValue(body.freshnessNote).slice(0, 90) || 'Picked fresh · Terrace grown'
      patch.harvestedAt = new Date().toISOString()
    }

    const updated = await updateGrowerListing(id, String(user.id), patch)
    if (!updated) return response({ error: 'Listing not found.' }, 404)

    const payload = await getPayload({ config })
    await payload
      .update({
        collection: 'market-listings',
        id,
        data: patch as Record<string, unknown>,
        user,
        overrideAccess: false,
        context: { listingForm: true },
      })
      .catch(() => {})

    return response({ item: updated })
  } catch {
    return response({ error: 'Couldn’t update this listing.' }, 503)
  }
}

export async function DELETE(request: Request) {
  const source = request.headers.get('sec-fetch-site')
  if (source && source !== 'same-origin') return response({ error: 'Invalid request.' }, 403)
  try {
    await ensureSeeded()
    const user = await appAuth.currentUser()
    if (!user?.roles.includes('grower')) return response({ error: 'Grower access is required.' }, 401)
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    const id = textValue(body?.id) || textValue(new URL(request.url).searchParams.get('id'))
    if (!id) return response({ error: 'Listing ID is required.' }, 400)

    const deleted = await deleteGrowerListing(id, String(user.id))
    if (!deleted) return response({ error: 'Listing not found.' }, 404)

    const payload = await getPayload({ config })
    await payload
      .delete({
        collection: 'market-listings',
        id,
        user,
        overrideAccess: false,
        context: { listingForm: true },
      })
      .catch(() => {})

    return response({ id })
  } catch {
    return response({ error: 'Couldn’t remove this listing.' }, 503)
  }
}
