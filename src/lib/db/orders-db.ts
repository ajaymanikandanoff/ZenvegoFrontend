import type { MarketOrder, OrderItemSummary, OrderState } from '@/lib/local-market'
import { configureWal, getProcessDb } from './clients'
import { calculateDeliveryCost, getDeliveryPricingConfig } from './pricing-db'

let ordersInitPromise: Promise<void> | null = null

async function addColumnIfMissing(table: string, column: string, def: string) {
  const db = getProcessDb('orders')
  const info = await db.execute(`PRAGMA table_info(${table})`)
  const exists = info.rows.some((r) => String((r as Record<string, unknown>).name) === column)
  if (!exists) {
    await db.execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${def}`)
  }
}

export async function ensureOrdersDb() {
  if (!ordersInitPromise) {
    ordersInitPromise = (async () => {
      const db = getProcessDb('orders')
      await configureWal(db)
      await db.execute(`
        CREATE TABLE IF NOT EXISTS orders (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          customer_id TEXT NOT NULL,
          customer_name TEXT NOT NULL DEFAULT '',
          grower_id TEXT NOT NULL,
          grower_name TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'New order',
          items_summary TEXT NOT NULL,
          total REAL NOT NULL,
          delivery_fee REAL NOT NULL DEFAULT 0,
          partner_payout REAL NOT NULL DEFAULT 0,
          platform_fee REAL NOT NULL DEFAULT 0,
          pricing_slab TEXT NOT NULL DEFAULT '',
          postcode TEXT NOT NULL DEFAULT '',
          pickup_label TEXT NOT NULL DEFAULT '',
          dropoff_label TEXT NOT NULL DEFAULT '',
          pickup_lat REAL,
          pickup_lng REAL,
          dropoff_lat REAL,
          dropoff_lng REAL,
          delivery_partner_id TEXT,
          eta_minutes INTEGER NOT NULL DEFAULT 24,
          pickup_distance_km REAL NOT NULL DEFAULT 0.8,
          dropoff_distance_km REAL NOT NULL DEFAULT 2.4,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )
      `)
      await addColumnIfMissing('orders', 'delivery_fee', 'REAL NOT NULL DEFAULT 0')
      await addColumnIfMissing('orders', 'extra_charge', 'REAL NOT NULL DEFAULT 0')
      await addColumnIfMissing('orders', 'partner_payout', 'REAL NOT NULL DEFAULT 0')
      await addColumnIfMissing('orders', 'platform_fee', 'REAL NOT NULL DEFAULT 0')
      await addColumnIfMissing('orders', 'pricing_mode', "TEXT NOT NULL DEFAULT 'admin_fixed'")
      await addColumnIfMissing('orders', 'pricing_slab', "TEXT NOT NULL DEFAULT ''")
      await addColumnIfMissing('orders', 'pickup_otp', "TEXT NOT NULL DEFAULT ''")
      await addColumnIfMissing('orders', 'delivery_otp', "TEXT NOT NULL DEFAULT ''")
      await addColumnIfMissing('orders', 'proof_photo_url', "TEXT NOT NULL DEFAULT ''")
      await addColumnIfMissing('orders', 'extra_quote_status', "TEXT NOT NULL DEFAULT 'not_needed'")
      await addColumnIfMissing('orders', 'customer_rating', 'INTEGER')
      await addColumnIfMissing('orders', 'partner_rating', 'INTEGER')
      await addColumnIfMissing('orders', 'review_comment', "TEXT NOT NULL DEFAULT ''")
      await addColumnIfMissing('orders', 'issue_status', "TEXT NOT NULL DEFAULT 'none'")
      await addColumnIfMissing('orders', 'issue_reason', "TEXT NOT NULL DEFAULT ''")
      await addColumnIfMissing('orders', 'issue_note', "TEXT NOT NULL DEFAULT ''")
      await addColumnIfMissing('orders', 'issue_photo_url', "TEXT NOT NULL DEFAULT ''")
      await db.execute(`INSERT OR IGNORE INTO sqlite_sequence (name, seq) VALUES ('orders', 1000)`)
      await db.execute(`
        CREATE TABLE IF NOT EXISTS order_items (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
          listing_id TEXT NOT NULL,
          name TEXT NOT NULL,
          unit TEXT NOT NULL,
          price REAL NOT NULL,
          qty INTEGER NOT NULL
        )
      `)
      await db.execute(`
        CREATE TABLE IF NOT EXISTS order_events (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
          status TEXT NOT NULL,
          actor_role TEXT NOT NULL,
          note TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        )
      `)
      await db.execute('CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id, created_at DESC)')
      await db.execute('CREATE INDEX IF NOT EXISTS idx_orders_grower ON orders(grower_id, created_at DESC)')
      await db.execute('CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status, created_at DESC)')
      await db.execute('CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id)')
    })().catch((err) => {
      ordersInitPromise = null
      throw err
    })
  }
  await ordersInitPromise
  return getProcessDb('orders')
}

export type HydratedOrderWithGeo = MarketOrder & {
  customerId: string
  growerId: string
  pickupLat: number | null
  pickupLng: number | null
  dropoffLat: number | null
  dropoffLng: number | null
}

async function hydrateOrders(rows: Record<string, unknown>[]): Promise<HydratedOrderWithGeo[]> {
  if (rows.length === 0) return []
  const db = await ensureOrdersDb()
  const ids = rows.map((r) => Number(r.id))
  const placeholders = ids.map(() => '?').join(',')
  const itemsRes = await db.execute({
    sql: `SELECT * FROM order_items WHERE order_id IN (${placeholders}) ORDER BY id ASC`,
    args: ids,
  })
  const itemsByOrder = new Map<number, OrderItemSummary[]>()
  for (const row of itemsRes.rows as Record<string, unknown>[]) {
    const orderId = Number(row.order_id)
    const list = itemsByOrder.get(orderId) ?? []
    list.push({
      listingId: String(row.listing_id),
      name: String(row.name),
      unit: String(row.unit),
      price: Number(row.price),
      qty: Number(row.qty),
    })
    itemsByOrder.set(orderId, list)
  }

  return rows.map((row) => {
    const oid = Number(row.id)
    return {
      id: oid,
      customerId: String(row.customer_id),
      growerId: String(row.grower_id),
      items: String(row.items_summary),
      itemDetails: itemsByOrder.get(oid) ?? [],
      total: Number(row.total),
      deliveryFee: Number(row.delivery_fee ?? 0),
      extraCharge: Number(row.extra_charge ?? 0),
      partnerPayout: Number(row.partner_payout ?? 0),
      platformFee: Number(row.platform_fee ?? 0),
      pricingMode: String(row.pricing_mode) === 'partner_extra' ? 'partner_extra' : 'admin_fixed',
      pricingSlabLabel: String(row.pricing_slab ?? ''),
      status: String(row.status) as OrderState,
      growerName: String(row.grower_name),
      customerName: String(row.customer_name),
      pickupLabel: String(row.pickup_label),
      dropoffLabel: String(row.dropoff_label),
      postcode: String(row.postcode),
      etaMinutes: Number(row.eta_minutes ?? 24),
      pickupDistanceKm: Number(row.pickup_distance_km ?? 0.8),
      dropoffDistanceKm: Number(row.dropoff_distance_km ?? 2.4),
      pickupLat: row.pickup_lat !== null && row.pickup_lat !== undefined ? Number(row.pickup_lat) : null,
      pickupLng: row.pickup_lng !== null && row.pickup_lng !== undefined ? Number(row.pickup_lng) : null,
      dropoffLat: row.dropoff_lat !== null && row.dropoff_lat !== undefined ? Number(row.dropoff_lat) : null,
      dropoffLng: row.dropoff_lng !== null && row.dropoff_lng !== undefined ? Number(row.dropoff_lng) : null,
      deliveryPartnerId: row.delivery_partner_id ? String(row.delivery_partner_id) : null,
      pickupOtp: String(row.pickup_otp || String(1000 + ((oid * 37) % 9000))),
      deliveryOtp: String(row.delivery_otp || String(1000 + ((oid * 53) % 9000))),
      proofPhotoUrl: String(row.proof_photo_url ?? ''),
      extraQuoteStatus: (String(row.extra_quote_status || 'not_needed') as MarketOrder['extraQuoteStatus']),
      customerRating: row.customer_rating !== null && row.customer_rating !== undefined ? Number(row.customer_rating) : null,
      partnerRating: row.partner_rating !== null && row.partner_rating !== undefined ? Number(row.partner_rating) : null,
      reviewComment: String(row.review_comment ?? ''),
      issueStatus: (String(row.issue_status || 'none') as MarketOrder['issueStatus']),
      issueReason: String(row.issue_reason ?? ''),
      issueNote: String(row.issue_note ?? ''),
      issuePhotoUrl: String(row.issue_photo_url ?? ''),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    }
  })
}

function stripGeo(order: HydratedOrderWithGeo): MarketOrder {
  const { customerId: _c, growerId: _g, pickupLat: _plat, pickupLng: _plng, dropoffLat: _dlat, dropoffLng: _dlng, ...clean } = order
  return clean
}

export async function createOrderRecord(input: {
  customerId: string
  customerName: string
  growerId: string
  growerName: string
  postcode: string
  pickupLabel: string
  dropoffLabel: string
  pickupLat?: number | null
  pickupLng?: number | null
  dropoffLat?: number | null
  dropoffLng?: number | null
  dropoffDistanceKm?: number
  items: OrderItemSummary[]
}): Promise<MarketOrder> {
  const db = await ensureOrdersDb()
  const now = new Date().toISOString()
  const summary = input.items.map((item) => `${item.name} × ${item.qty}`).join(' · ')
  const itemsTotal = input.items.reduce((sum, item) => sum + item.price * item.qty, 0)
  const dropoffDistance = Number(Math.max(0.5, input.dropoffDistanceKm ?? 2.4).toFixed(1))

  const pricingConfig = await getDeliveryPricingConfig()
  const cost = calculateDeliveryCost(dropoffDistance, pricingConfig)

  const pickupOtp = String(1000 + Math.floor(Math.random() * 9000))
  const deliveryOtp = String(1000 + Math.floor(Math.random() * 9000))
  const extraQuoteStatus = cost.pricingMode === 'partner_extra' ? 'pending_customer' : 'not_needed'

  const tx = await db.transaction('write')
  try {
    const insertOrder = await tx.execute({
      sql: `
        INSERT INTO orders (
          customer_id, customer_name, grower_id, grower_name, status, items_summary, total,
          delivery_fee, extra_charge, partner_payout, platform_fee, pricing_mode, pricing_slab,
          postcode, pickup_label, dropoff_label, pickup_lat, pickup_lng, dropoff_lat, dropoff_lng,
          pickup_otp, delivery_otp, extra_quote_status,
          eta_minutes, pickup_distance_km, dropoff_distance_km, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'New order', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 24, 0.8, ?, ?, ?)
      `,
      args: [
        input.customerId,
        input.customerName,
        input.growerId,
        input.growerName,
        summary,
        itemsTotal,
        cost.deliveryFee,
        cost.extraCharge,
        cost.partnerPayout,
        cost.platformFee,
        cost.pricingMode,
        cost.slabLabel,
        input.postcode,
        input.pickupLabel,
        input.dropoffLabel,
        input.pickupLat ?? null,
        input.pickupLng ?? null,
        input.dropoffLat ?? null,
        input.dropoffLng ?? null,
        pickupOtp,
        deliveryOtp,
        extraQuoteStatus,
        dropoffDistance,
        now,
        now,
      ],
    })
    const orderId = Number(insertOrder.lastInsertRowid)
    for (const item of input.items) {
      await tx.execute({
        sql: 'INSERT INTO order_items (order_id, listing_id, name, unit, price, qty) VALUES (?, ?, ?, ?, ?, ?)',
        args: [orderId, item.listingId, item.name, item.unit, item.price, item.qty],
      })
    }
    await tx.execute({
      sql: 'INSERT INTO order_events (order_id, status, actor_role, note, created_at) VALUES (?, ?, ?, ?, ?)',
      args: [orderId, 'New order', 'customer', 'Order placed', now],
    })
    await tx.commit()

    return {
      id: orderId,
      items: summary,
      itemDetails: input.items,
      total: itemsTotal,
      deliveryFee: cost.deliveryFee,
      extraCharge: cost.extraCharge,
      partnerPayout: cost.partnerPayout,
      platformFee: cost.platformFee,
      pricingMode: cost.pricingMode,
      pricingSlabLabel: cost.slabLabel,
      status: 'New order',
      growerName: input.growerName,
      customerName: input.customerName,
      pickupLabel: input.pickupLabel,
      dropoffLabel: input.dropoffLabel,
      postcode: input.postcode,
      etaMinutes: 24,
      pickupDistanceKm: 0.8,
      dropoffDistanceKm: dropoffDistance,
      deliveryPartnerId: null,
      pickupOtp,
      deliveryOtp,
      extraQuoteStatus,
      createdAt: now,
      updatedAt: now,
    }
  } catch (err) {
    await tx.rollback().catch(() => {})
    throw err
  }
}

export async function getCustomerOrders(customerId: string): Promise<MarketOrder[]> {
  const db = await ensureOrdersDb()
  const res = await db.execute({
    sql: 'SELECT * FROM orders WHERE customer_id = ? ORDER BY id DESC LIMIT 50',
    args: [customerId],
  })
  const hydrated = await hydrateOrders(res.rows as Record<string, unknown>[])
  return hydrated.map(stripGeo)
}

export async function getGrowerOrders(growerId: string): Promise<MarketOrder[]> {
  const db = await ensureOrdersDb()
  const res = await db.execute({
    sql: 'SELECT * FROM orders WHERE grower_id = ? ORDER BY id DESC LIMIT 50',
    args: [growerId],
  })
  const hydrated = await hydrateOrders(res.rows as Record<string, unknown>[])
  return hydrated.map(stripGeo)
}

export async function getAllOrdersForAdmin(): Promise<MarketOrder[]> {
  const db = await ensureOrdersDb()
  const res = await db.execute('SELECT * FROM orders ORDER BY id DESC LIMIT 100')
  const hydrated = await hydrateOrders(res.rows as Record<string, unknown>[])
  return hydrated.map(stripGeo)
}

export async function getOrderById(orderId: number): Promise<HydratedOrderWithGeo | null> {
  const db = await ensureOrdersDb()
  const res = await db.execute({
    sql: 'SELECT * FROM orders WHERE id = ?',
    args: [orderId],
  })
  if (res.rows.length === 0) return null
  const [hydrated] = await hydrateOrders([res.rows[0] as Record<string, unknown>])
  return hydrated
}

export async function updateOrderStatus(params: {
  orderId: number
  status: OrderState
  actorRole: 'customer' | 'grower' | 'delivery' | 'admin'
  etaMinutes?: number
  deliveryPartnerId?: string | null
  pickupDistanceKm?: number
  deliveryFee?: number
  extraCharge?: number
  partnerPayout?: number
  platformFee?: number
  pricingMode?: 'admin_fixed' | 'partner_extra'
  pricingSlabLabel?: string
  extraQuoteStatus?: 'not_needed' | 'pending_customer' | 'approved'
  proofPhotoUrl?: string
  note?: string
}): Promise<MarketOrder | null> {
  const db = await ensureOrdersDb()
  const now = new Date().toISOString()
  const fields: string[] = ['status = ?', 'updated_at = ?']
  const args: (string | number | null)[] = [params.status, now]

  if (typeof params.etaMinutes === 'number') {
    fields.push('eta_minutes = ?')
    args.push(params.etaMinutes)
  }
  if (params.deliveryPartnerId !== undefined) {
    fields.push('delivery_partner_id = ?')
    args.push(params.deliveryPartnerId)
  }
  if (typeof params.pickupDistanceKm === 'number') {
    fields.push('pickup_distance_km = ?')
    args.push(params.pickupDistanceKm)
  }
  if (typeof params.deliveryFee === 'number') {
    fields.push('delivery_fee = ?')
    args.push(params.deliveryFee)
  }
  if (typeof params.extraCharge === 'number') {
    fields.push('extra_charge = ?')
    args.push(params.extraCharge)
  }
  if (typeof params.partnerPayout === 'number') {
    fields.push('partner_payout = ?')
    args.push(params.partnerPayout)
  }
  if (typeof params.platformFee === 'number') {
    fields.push('platform_fee = ?')
    args.push(params.platformFee)
  }
  if (params.pricingMode) {
    fields.push('pricing_mode = ?')
    args.push(params.pricingMode)
  }
  if (typeof params.pricingSlabLabel === 'string') {
    fields.push('pricing_slab = ?')
    args.push(params.pricingSlabLabel)
  }
  if (params.extraQuoteStatus) {
    fields.push('extra_quote_status = ?')
    args.push(params.extraQuoteStatus)
  }
  if (typeof params.proofPhotoUrl === 'string' && params.proofPhotoUrl) {
    fields.push('proof_photo_url = ?')
    args.push(params.proofPhotoUrl)
  }
  args.push(params.orderId)

  await db.execute({
    sql: `UPDATE orders SET ${fields.join(', ')} WHERE id = ?`,
    args,
  })
  await db.execute({
    sql: 'INSERT INTO order_events (order_id, status, actor_role, note, created_at) VALUES (?, ?, ?, ?, ?)',
    args: [params.orderId, params.status, params.actorRole, params.note ?? '', now],
  })

  const updated = await getOrderById(params.orderId)
  return updated ? stripGeo(updated) : null
}

export async function getDeliveryQueueRaw(partnerId: string): Promise<{
  active: HydratedOrderWithGeo | null
  available: HydratedOrderWithGeo[]
  history: MarketOrder[]
}> {
  const db = await ensureOrdersDb()
  const activeRes = await db.execute({
    sql: `
      SELECT * FROM orders
      WHERE (delivery_partner_id = ? AND status IN ('Accepted', 'Delayed', 'Picked up'))
      ORDER BY id DESC LIMIT 1
    `,
    args: [partnerId],
  })
  const availableRes = await db.execute({
    sql: `
      SELECT * FROM orders
      WHERE (delivery_partner_id IS NULL OR delivery_partner_id = '')
        AND status IN ('New order', 'Accepted', 'Delayed')
      ORDER BY CASE status WHEN 'Accepted' THEN 0 WHEN 'Delayed' THEN 1 ELSE 2 END, id DESC
      LIMIT 50
    `,
    args: [],
  })
  const historyRes = await db.execute({
    sql: `
      SELECT * FROM orders
      WHERE status = 'Delivered' AND (delivery_partner_id = ? OR delivery_partner_id IS NULL)
      ORDER BY id DESC LIMIT 30
    `,
    args: [partnerId],
  })

  const [activeList, available, historyHydrated] = await Promise.all([
    hydrateOrders(activeRes.rows as Record<string, unknown>[]),
    hydrateOrders(availableRes.rows as Record<string, unknown>[]),
    hydrateOrders(historyRes.rows as Record<string, unknown>[]),
  ])

  return {
    active: activeList[0] ?? null,
    available,
    history: historyHydrated.map(stripGeo),
  }
}

export async function approveExtraQuote(orderId: number, customerId: string): Promise<MarketOrder | null> {
  const db = await ensureOrdersDb()
  const now = new Date().toISOString()
  await db.execute({
    sql: "UPDATE orders SET extra_quote_status = 'approved', updated_at = ? WHERE id = ? AND customer_id = ?",
    args: [now, orderId, customerId],
  })
  await db.execute({
    sql: "INSERT INTO order_events (order_id, status, actor_role, note, created_at) VALUES (?, 'Quote approved', 'customer', 'Customer approved >15 km partner extra charge', ?)",
    args: [orderId, now],
  })
  const updated = await getOrderById(orderId)
  return updated ? stripGeo(updated) : null
}

export async function submitOrderReview(params: {
  orderId: number
  customerId: string
  growerRating: number
  partnerRating: number
  comment: string
}): Promise<MarketOrder | null> {
  const db = await ensureOrdersDb()
  const now = new Date().toISOString()
  await db.execute({
    sql: `UPDATE orders SET customer_rating = ?, partner_rating = ?, review_comment = ?, updated_at = ?
          WHERE id = ? AND customer_id = ? AND status = 'Delivered'`,
    args: [params.growerRating, params.partnerRating, params.comment, now, params.orderId, params.customerId],
  })
  await db.execute({
    sql: "INSERT INTO order_events (order_id, status, actor_role, note, created_at) VALUES (?, 'Reviewed', 'customer', ?, ?)",
    args: [params.orderId, `Rated Grower ${params.growerRating}/5 · Rider ${params.partnerRating}/5`, now],
  })
  const updated = await getOrderById(params.orderId)
  return updated ? stripGeo(updated) : null
}

export async function reportOrderIssue(params: {
  orderId: number
  customerId: string
  reason: string
  note: string
  photoUrl?: string
}): Promise<MarketOrder | null> {
  const db = await ensureOrdersDb()
  const now = new Date().toISOString()
  await db.execute({
    sql: `UPDATE orders SET issue_status = 'open', issue_reason = ?, issue_note = ?, issue_photo_url = ?, updated_at = ?
          WHERE id = ? AND customer_id = ?`,
    args: [params.reason, params.note, params.photoUrl ?? '', now, params.orderId, params.customerId],
  })
  await db.execute({
    sql: "INSERT INTO order_events (order_id, status, actor_role, note, created_at) VALUES (?, 'Issue opened', 'customer', ?, ?)",
    args: [params.orderId, params.reason, now],
  })
  const updated = await getOrderById(params.orderId)
  return updated ? stripGeo(updated) : null
}

export async function resolveOrderIssue(params: {
  orderId: number
  resolutionStatus: 'resolved' | 'refunded'
  note: string
}): Promise<MarketOrder | null> {
  const db = await ensureOrdersDb()
  const now = new Date().toISOString()
  await db.execute({
    sql: 'UPDATE orders SET issue_status = ?, issue_note = ?, updated_at = ? WHERE id = ?',
    args: [params.resolutionStatus, params.note, now, params.orderId],
  })
  await db.execute({
    sql: 'INSERT INTO order_events (order_id, status, actor_role, note, created_at) VALUES (?, ?, ?, ?, ?)',
    args: [params.orderId, `Issue ${params.resolutionStatus}`, 'admin', params.note, now],
  })
  const updated = await getOrderById(params.orderId)
  return updated ? stripGeo(updated) : null
}

export async function getGrowerRatingSummaryMap(): Promise<
  Record<string, { avg: number; count: number; comments: { author: string; rating: number; comment: string; createdAt: string }[] }>
> {
  const db = await ensureOrdersDb()
  const res = await db.execute(
    'SELECT grower_id, customer_name, customer_rating, review_comment, updated_at FROM orders WHERE customer_rating IS NOT NULL ORDER BY id DESC LIMIT 300',
  )
  const map: Record<string, { sum: number; count: number; comments: { author: string; rating: number; comment: string; createdAt: string }[] }> = {}
  for (const r of res.rows as Record<string, unknown>[]) {
    const gid = String(r.grower_id)
    const rating = Number(r.customer_rating)
    if (!map[gid]) map[gid] = { sum: 0, count: 0, comments: [] }
    map[gid].sum += rating
    map[gid].count += 1
    if (String(r.review_comment || '').trim() && map[gid].comments.length < 6) {
      map[gid].comments.push({
        author: String(r.customer_name || 'Neighbour'),
        rating,
        comment: String(r.review_comment),
        createdAt: String(r.updated_at),
      })
    }
  }
  const out: Record<string, { avg: number; count: number; comments: { author: string; rating: number; comment: string; createdAt: string }[] }> = {}
  for (const [gid, v] of Object.entries(map)) {
    out[gid] = { avg: Number((v.sum / v.count).toFixed(1)), count: v.count, comments: v.comments }
  }
  return out
}

export async function getPartnerRatingSummary(partnerId: string): Promise<{ avg: number | null; count: number }> {
  const db = await ensureOrdersDb()
  const res = await db.execute({
    sql: 'SELECT AVG(partner_rating) as avg_r, COUNT(partner_rating) as cnt FROM orders WHERE delivery_partner_id = ? AND partner_rating IS NOT NULL',
    args: [partnerId],
  })
  const row = res.rows[0] as Record<string, unknown> | undefined
  const count = Number(row?.cnt ?? 0)
  return {
    avg: count > 0 ? Number(Number(row?.avg_r ?? 0).toFixed(1)) : null,
    count,
  }
}
