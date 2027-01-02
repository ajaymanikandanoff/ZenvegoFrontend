import config from '@payload-config'
import { getPayload, type Payload } from 'payload'
import { ensureDeliveryDb, syncDeliveryRecord, upsertPartnerLocation } from './delivery-db'
import { ensureMarketDb, upsertMarketListing } from './market-db'
import { createOrderRecord, ensureOrdersDb } from './orders-db'
import { DEFAULT_PRICING_CONFIG, ensurePricingTable, saveDeliveryPricingConfig } from './pricing-db'

const globalBootstrap = globalThis as unknown as {
  __zenvegoSeedPromise?: Promise<void>
}

async function ensureUser(
  payload: Payload,
  data: {
    email: string
    password: string
    name: string
    phone?: string
    businessName?: string
    vehicleType?: 'E_BIKE' | 'SCOOTER' | 'BICYCLE' | 'VAN'
    vehicleNumber?: string
    locationAddress?: string
    postcode?: string
    latitude?: number
    longitude?: number
    locationEnabled?: boolean
    dateOfBirth?: string
    aadhaarNumber?: string
    aadhaarPhone?: string
    addressProofType?: 'Aadhaar Card' | 'Electricity / Utility Bill' | 'Voter ID' | 'Ration Card' | 'Rental Agreement'
    drivingLicenceNumber?: string
    drivingLicenceExpiry?: string
    kycStatus?: 'pending' | 'verified' | 'rejected'
    operatingHours?: string
    roles: ('customer' | 'grower' | 'delivery')[]
  },
) {
  const existing = await payload.find({
    collection: 'users',
    where: { email: { equals: data.email } },
    limit: 1,
    overrideAccess: true,
  })
  if (existing.docs[0]) return existing.docs[0]
  return payload.create({
    collection: 'users',
    data,
    context: { seed: true },
    overrideAccess: true,
  })
}

export async function runSeed(existingPayload?: Payload) {
  await Promise.all([ensureMarketDb(), ensureOrdersDb(), ensureDeliveryDb(), ensurePricingTable()])
  const payload = existingPayload ?? (await getPayload({ config }))

  // Ensure starter admin exists (plus zenvego.in@gmail.com admin)
  const adminCount = await payload.count({ collection: 'admins', overrideAccess: true })
  if (adminCount.totalDocs === 0) {
    await payload.create({
      collection: 'admins',
      data: {
        email: 'admin@zenvego.local',
        password: 'ZenvegoAdmin123!',
      },
      overrideAccess: true,
    })
    await payload.create({
      collection: 'admins',
      data: {
        email: 'zenvego.in@gmail.com',
        password: 'ZenvegoAdmin123!',
      },
      overrideAccess: true,
    })
  }

  // Ensure default DeliveryPricing global exists in CMS & pricing DB
  await saveDeliveryPricingConfig(DEFAULT_PRICING_CONFIG)
  await payload
    .updateGlobal({
      slug: 'delivery-pricing',
      data: DEFAULT_PRICING_CONFIG,
      overrideAccess: true,
    })
    .catch(() => {})

  // Only seed starter market users & catalog if no users exist yet
  const userCount = await payload.count({ collection: 'users', overrideAccess: true })
  if (userCount.totalDocs > 0) {
    // Sync any CMS market listings into market.db if market.db is empty
    const marketDb = await ensureMarketDb()
    const countRes = await marketDb.execute('SELECT COUNT(*) AS cnt FROM listings')
    if (Number((countRes.rows[0] as Record<string, unknown>)?.cnt ?? 0) === 0) {
      const cmsListings = await payload.find({
        collection: 'market-listings',
        limit: 200,
        depth: 1,
        overrideAccess: true,
      })
      for (const doc of cmsListings.docs) {
        const ownerId = typeof doc.owner === 'object' && doc.owner ? String(doc.owner.id) : String(doc.owner)
        const photoUrl =
          typeof doc.photo === 'object' && doc.photo && doc.photo.url
            ? String(doc.photo.url)
            : typeof doc.imagePath === 'string'
              ? doc.imagePath
              : ''
        await upsertMarketListing({
          id: String(doc.id),
          ownerId,
          name: String(doc.name),
          grower: String(doc.grower),
          category: doc.category,
          unit: String(doc.unit),
          price: Number(doc.price),
          stock: Number(doc.stock),
          postcode: String(doc.postcode),
          latitude: Number(doc.latitude),
          longitude: Number(doc.longitude),
          image: photoUrl,
          createdAt: doc.createdAt ? String(doc.createdAt) : undefined,
        })
      }
    }
    return
  }

  const customer = await ensureUser(payload, {
    email: 'customer@zenvego.local',
    password: 'ZenvegoCustomer123!',
    name: 'Aarav Nair',
    phone: '+919876543210',
    roles: ['customer'],
  })

  const grower = await ensureUser(payload, {
    email: 'grower@zenvego.local',
    password: 'ZenvegoGrower123!',
    name: 'Anita Rao',
    phone: '+919876501234',
    businessName: 'Anita’s Terrace',
    locationAddress: '100 Feet Road, HAL 2nd Stage, Indiranagar',
    postcode: '560038',
    latitude: 12.97,
    longitude: 77.64,
    locationEnabled: true,
    dateOfBirth: '1990-04-12',
    aadhaarNumber: 'XXXX-XXXX-4712',
    aadhaarPhone: '+919876501234',
    addressProofType: 'Aadhaar Card',
    kycStatus: 'verified',
    operatingHours: '6:30 AM – 8:00 PM',
    roles: ['grower'],
  })

  const delivery = await ensureUser(payload, {
    email: 'delivery@zenvego.local',
    password: 'ZenvegoDelivery123!',
    name: 'Karthik M',
    phone: '+919876509876',
    vehicleType: 'E_BIKE',
    vehicleNumber: 'KA-01-EV-4021',
    locationAddress: 'Indiranagar Metro Hub',
    postcode: '560038',
    latitude: 12.97,
    longitude: 77.64,
    locationEnabled: true,
    dateOfBirth: '1996-08-21',
    aadhaarNumber: 'XXXX-XXXX-4615',
    aadhaarPhone: '+919876509876',
    addressProofType: 'Aadhaar Card',
    drivingLicenceNumber: 'KA01-20200048291',
    drivingLicenceExpiry: '2033-08-20',
    kycStatus: 'verified',
    roles: ['delivery'],
  })

  await ensureUser(payload, {
    email: 'partner@zenvego.local',
    password: 'ZenvegoPartner123!',
    name: 'Meera & Dev',
    phone: '+919876504321',
    businessName: 'Meera Rooftop Greens',
    vehicleType: 'SCOOTER',
    vehicleNumber: 'KA-03-HB-7810',
    locationAddress: 'Koramangala 4th Block',
    postcode: '560034',
    latitude: 12.93,
    longitude: 77.62,
    locationEnabled: true,
    dateOfBirth: '1992-11-05',
    aadhaarNumber: 'XXXX-XXXX-4856',
    aadhaarPhone: '+919876504321',
    addressProofType: 'Electricity / Utility Bill',
    drivingLicenceNumber: 'KA03-20190077214',
    drivingLicenceExpiry: '2032-11-04',
    kycStatus: 'verified',
    operatingHours: '7:00 AM – 8:30 PM',
    roles: ['customer', 'grower', 'delivery'],
  })

  await upsertPartnerLocation({
    partnerId: String(delivery.id),
    partnerName: 'Karthik M',
    vehicleType: 'E_BIKE',
    online: true,
    locationEnabled: true,
    latitude: 12.97,
    longitude: 77.64,
    locationLabel: 'Indiranagar · 560038',
  })

  // Seed saved addresses for customer
  await payload.create({
    collection: 'addresses',
    data: {
      owner: customer.id,
      label: 'Home',
      street: '14, 12th Main Road, HAL 2nd Stage',
      locality: 'Indiranagar',
      city: 'Bengaluru',
      postcode: '560038',
      landmark: 'Near Metro Station',
      latitude: 12.97,
      longitude: 77.64,
    },
    overrideAccess: true,
  })

  const starterListings = [
    {
      name: 'Heirloom Tomatoes',
      grower: 'Anita’s Terrace',
      category: 'vegetables' as const,
      unit: '500 g' as const,
      price: 55,
      stock: 18,
      postcode: '560038',
      latitude: 12.97,
      longitude: 77.64,
      imagePath: '/tomatoes.webp',
    },
    {
      name: 'Garden Spinach',
      grower: 'Anita’s Terrace',
      category: 'vegetables' as const,
      unit: '1 bunch' as const,
      price: 35,
      stock: 24,
      postcode: '560038',
      latitude: 12.97,
      longitude: 77.64,
      imagePath: '/spinach.webp',
    },
    {
      name: 'Sweet Rainbow Carrots',
      grower: 'Anita’s Terrace',
      category: 'vegetables' as const,
      unit: '500 g' as const,
      price: 60,
      stock: 14,
      postcode: '560038',
      latitude: 12.97,
      longitude: 77.64,
      imagePath: '/carrots.webp',
    },
    {
      name: 'Crisp Balcony Cucumbers',
      grower: 'Anita’s Terrace',
      category: 'vegetables' as const,
      unit: '500 g' as const,
      price: 42,
      stock: 20,
      postcode: '560038',
      latitude: 12.97,
      longitude: 77.64,
      imagePath: '/cucumbers.webp',
    },
    {
      name: 'Seasonal Mango Basket',
      grower: 'Anita’s Terrace',
      category: 'fruits' as const,
      unit: '1 kg' as const,
      price: 160,
      stock: 10,
      postcode: '560038',
      latitude: 12.98,
      longitude: 77.64,
      imagePath: '/harvest.webp',
    },
    {
      name: 'Curry Leaf & Mint Pot',
      grower: 'Anita’s Terrace',
      category: 'plants' as const,
      unit: '1 pot' as const,
      price: 120,
      stock: 8,
      postcode: '560038',
      latitude: 12.97,
      longitude: 77.65,
      imagePath: '/spinach.webp',
    },
    {
      name: 'Grafted Guava Sapling',
      grower: 'Anita’s Terrace',
      category: 'trees' as const,
      unit: '1 sapling' as const,
      price: 220,
      stock: 6,
      postcode: '560038',
      latitude: 12.97,
      longitude: 77.63,
      imagePath: '/harvest.webp',
    },
  ]

  const createdListings: { id: string; name: string; unit: string; price: number }[] = []
  for (const item of starterListings) {
    const doc = await payload.create({
      collection: 'market-listings',
      data: {
        ...item,
        owner: grower.id,
      },
      overrideAccess: true,
    })
    createdListings.push({
      id: String(doc.id),
      name: item.name,
      unit: item.unit,
      price: item.price,
    })
  }

  // Seed one initial order in orders.db + delivery.db + cms.db so Grower & Delivery portals have live data immediately
  const ordersDb = await ensureOrdersDb()
  const existingOrders = await ordersDb.execute('SELECT COUNT(*) AS cnt FROM orders')
  if (Number((existingOrders.rows[0] as Record<string, unknown>)?.cnt ?? 0) === 0 && createdListings.length >= 2) {
    const orderItems = [
      {
        listingId: createdListings[0].id,
        name: createdListings[0].name,
        unit: createdListings[0].unit,
        price: createdListings[0].price,
        qty: 1,
      },
      {
        listingId: createdListings[1].id,
        name: createdListings[1].name,
        unit: createdListings[1].unit,
        price: createdListings[1].price,
        qty: 1,
      },
    ]
    const order = await createOrderRecord({
      customerId: String(customer.id),
      customerName: 'Aarav Nair',
      growerId: String(grower.id),
      growerName: 'Anita’s Terrace',
      postcode: '560038',
      pickupLabel: 'Anita’s Terrace · PIN 560038',
      dropoffLabel: 'Home · Indiranagar',
      pickupLat: 12.97,
      pickupLng: 77.64,
      dropoffLat: 12.97,
      dropoffLng: 77.64,
      dropoffDistanceKm: 1.8,
      items: orderItems,
    })

    await syncDeliveryRecord({
      orderId: order.id,
      growerId: String(grower.id),
      growerName: order.growerName,
      pickupLabel: order.pickupLabel,
      dropoffLabel: order.dropoffLabel,
      pickupDistanceKm: order.pickupDistanceKm,
      dropoffDistanceKm: order.dropoffDistanceKm,
      status: 'Queued',
      etaMinutes: order.etaMinutes,
    })

    await payload.create({
      collection: 'orders',
      data: {
        orderNumber: order.id,
        customer: customer.id,
        grower: grower.id,
        status: order.status,
        itemsSummary: order.items,
        itemsJson: order.itemDetails,
        total: order.total,
        postcode: order.postcode,
        pickupLabel: order.pickupLabel,
        dropoffLabel: order.dropoffLabel,
      },
      overrideAccess: true,
    })
  }
}

export async function ensureSeeded(payload?: Payload) {
  if (!globalBootstrap.__zenvegoSeedPromise) {
    globalBootstrap.__zenvegoSeedPromise = runSeed(payload).catch((err) => {
      globalBootstrap.__zenvegoSeedPromise = undefined
      throw err
    })
  }
  await globalBootstrap.__zenvegoSeedPromise
}
