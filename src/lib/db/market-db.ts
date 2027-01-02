import { approximate, distanceKm, type Category, type MarketItem, type Point } from '@/lib/local-market'
import { configureWal, getProcessDb } from './clients'

let marketInitPromise: Promise<void> | null = null

async function addMarketColumnIfMissing(column: string, def: string) {
  const db = getProcessDb('market')
  const info = await db.execute('PRAGMA table_info(listings)')
  if (!info.rows.some((r) => String((r as Record<string, unknown>).name) === column)) {
    await db.execute(`ALTER TABLE listings ADD COLUMN ${column} ${def}`)
  }
}

export async function ensureMarketDb() {
  if (!marketInitPromise) {
    marketInitPromise = (async () => {
      const db = getProcessDb('market')
      await configureWal(db)
      await db.execute(`
        CREATE TABLE IF NOT EXISTS listings (
          id TEXT PRIMARY KEY,
          owner_id TEXT NOT NULL,
          name TEXT NOT NULL,
          grower TEXT NOT NULL,
          category TEXT NOT NULL,
          unit TEXT NOT NULL,
          price REAL NOT NULL,
          stock INTEGER NOT NULL,
          postcode TEXT NOT NULL,
          latitude REAL NOT NULL,
          longitude REAL NOT NULL,
          image_url TEXT NOT NULL DEFAULT '',
          harvested_at TEXT NOT NULL DEFAULT '',
          freshness_note TEXT NOT NULL DEFAULT 'Picked fresh · Terrace grown',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )
      `)
      await addMarketColumnIfMissing('harvested_at', "TEXT NOT NULL DEFAULT ''")
      await addMarketColumnIfMissing('freshness_note', "TEXT NOT NULL DEFAULT 'Picked fresh · Terrace grown'")
      await db.execute('CREATE INDEX IF NOT EXISTS idx_listings_owner ON listings(owner_id, created_at DESC)')
      await db.execute('CREATE INDEX IF NOT EXISTS idx_listings_postcode_stock ON listings(postcode, stock)')
      await db.execute('CREATE INDEX IF NOT EXISTS idx_listings_geo_stock ON listings(latitude, longitude, stock)')
      await db.execute('CREATE INDEX IF NOT EXISTS idx_listings_category ON listings(category)')
    })().catch((err) => {
      marketInitPromise = null
      throw err
    })
  }
  await marketInitPromise
  return getProcessDb('market')
}

export type MarketListingRecord = {
  id: string
  ownerId: string
  name: string
  grower: string
  category: Category
  unit: string
  price: number
  stock: number
  postcode: string
  latitude: number
  longitude: number
  image: string
  harvestedAt?: string
  freshnessNote?: string
  createdAt: string
  updatedAt: string
}

function mapRow(row: Record<string, unknown>, distance: number | null = null): MarketItem & { ownerId: string; latitude: number; longitude: number } {
  return {
    id: String(row.id),
    ownerId: String(row.owner_id),
    name: String(row.name),
    category: String(row.category) as Category,
    grower: String(row.grower),
    price: Number(row.price),
    stock: Number(row.stock),
    unit: String(row.unit),
    postcode: String(row.postcode),
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    point: { lat: Number(row.latitude), lng: Number(row.longitude) },
    distance,
    image: String(row.image_url ?? ''),
    harvestedAt: String(row.harvested_at ?? '') || String(row.updated_at ?? ''),
    freshnessNote: String(row.freshness_note ?? '') || 'Picked fresh · Terrace grown',
  }
}

export async function upsertMarketListing(input: Omit<MarketListingRecord, 'createdAt' | 'updatedAt'> & { createdAt?: string }) {
  const db = await ensureMarketDb()
  const now = new Date().toISOString()
  const grid = approximate({ lat: input.latitude, lng: input.longitude })
  await db.execute({
    sql: `
      INSERT INTO listings (
        id, owner_id, name, grower, category, unit, price, stock, postcode, latitude, longitude, image_url, harvested_at, freshness_note, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        grower = excluded.grower,
        category = excluded.category,
        unit = excluded.unit,
        price = excluded.price,
        stock = excluded.stock,
        postcode = excluded.postcode,
        latitude = excluded.latitude,
        longitude = excluded.longitude,
        image_url = CASE WHEN excluded.image_url != '' THEN excluded.image_url ELSE listings.image_url END,
        harvested_at = CASE WHEN excluded.harvested_at != '' THEN excluded.harvested_at ELSE listings.harvested_at END,
        freshness_note = CASE WHEN excluded.freshness_note != '' THEN excluded.freshness_note ELSE listings.freshness_note END,
        updated_at = excluded.updated_at
    `,
    args: [
      input.id,
      input.ownerId,
      input.name,
      input.grower,
      input.category,
      input.unit,
      input.price,
      input.stock,
      input.postcode,
      grid.lat,
      grid.lng,
      input.image,
      input.harvestedAt ?? now,
      input.freshnessNote ?? 'Picked fresh · Terrace grown',
      input.createdAt ?? now,
      now,
    ],
  })
}

export async function getGrowerMarketListings(ownerId: string): Promise<MarketItem[]> {
  const db = await ensureMarketDb()
  const res = await db.execute({
    sql: 'SELECT * FROM listings WHERE owner_id = ? ORDER BY created_at DESC LIMIT 100',
    args: [ownerId],
  })
  return res.rows.map((row) => {
    const item = mapRow(row as Record<string, unknown>, null)
    return {
      id: item.id,
      name: item.name,
      category: item.category,
      grower: item.grower,
      price: item.price,
      stock: item.stock,
      unit: item.unit,
      postcode: item.postcode,
      distance: null,
      image: item.image,
      harvestedAt: item.harvestedAt,
      freshnessNote: item.freshnessNote,
    }
  })
}

export async function searchNearbyMarketListings(params: { point?: Point; postcode?: string }): Promise<MarketItem[]> {
  const db = await ensureMarketDb()
  const { point, postcode } = params
  let rows: Record<string, unknown>[] = []

  if (point) {
    const lonDelta = 0.1 / Math.max(0.0001, Math.cos((point.lat * Math.PI) / 180))
    const minLat = point.lat - 0.1
    const maxLat = point.lat + 0.1
    if (lonDelta < 180) {
      const low = point.lng - lonDelta
      const high = point.lng + lonDelta
      if (low < -180 || high > 180) {
        const res = await db.execute({
          sql: `SELECT * FROM listings WHERE stock > 0 AND latitude BETWEEN ? AND ? AND (longitude >= ? OR longitude <= ?) ORDER BY created_at DESC LIMIT 1000`,
          args: [minLat, maxLat, low < -180 ? low + 360 : low, high > 180 ? high - 360 : high],
        })
        rows = res.rows as Record<string, unknown>[]
      } else {
        const res = await db.execute({
          sql: `SELECT * FROM listings WHERE stock > 0 AND latitude BETWEEN ? AND ? AND longitude BETWEEN ? AND ? ORDER BY created_at DESC LIMIT 1000`,
          args: [minLat, maxLat, low, high],
        })
        rows = res.rows as Record<string, unknown>[]
      }
    } else {
      const res = await db.execute({
        sql: `SELECT * FROM listings WHERE stock > 0 AND latitude BETWEEN ? AND ? ORDER BY created_at DESC LIMIT 1000`,
        args: [minLat, maxLat],
      })
      rows = res.rows as Record<string, unknown>[]
    }
  } else if (postcode) {
    const res = await db.execute({
      sql: 'SELECT * FROM listings WHERE stock > 0 AND postcode = ? ORDER BY created_at DESC LIMIT 1000',
      args: [postcode],
    })
    rows = res.rows as Record<string, unknown>[]
  }

  return rows
    .map((row) => {
      const lat = Number(row.latitude)
      const lng = Number(row.longitude)
      const dist = point ? distanceKm(point, { lat, lng }) : null
      const mapped = mapRow(row, dist)
      return {
        id: mapped.id,
        name: mapped.name,
        category: mapped.category,
        grower: mapped.grower,
        ownerId: mapped.ownerId,
        price: mapped.price,
        stock: mapped.stock,
        unit: mapped.unit,
        postcode: mapped.postcode,
        point: { lat: mapped.latitude, lng: mapped.longitude },
        distance: mapped.distance,
        image: mapped.image,
        harvestedAt: mapped.harvestedAt,
        freshnessNote: mapped.freshnessNote,
      }
    })
    .filter((item) => item.distance === null || item.distance <= 10)
    .sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0))
    .slice(0, 100)
}

export async function updateGrowerListing(
  id: string,
  ownerId: string,
  patch: Partial<{ name: string; price: number; stock: number; unit: string; category: Category; freshnessNote: string; harvestedAt: string }>,
): Promise<MarketItem | null> {
  const db = await ensureMarketDb()
  const existing = await db.execute({
    sql: 'SELECT * FROM listings WHERE id = ? AND owner_id = ?',
    args: [id, ownerId],
  })
  if (existing.rows.length === 0) return null
  const row = existing.rows[0] as Record<string, unknown>
  const now = new Date().toISOString()
  const nextName = patch.name ?? String(row.name)
  const nextPrice = patch.price ?? Number(row.price)
  const nextStock = patch.stock ?? Number(row.stock)
  const nextUnit = patch.unit ?? String(row.unit)
  const nextCategory = patch.category ?? (String(row.category) as Category)
  const nextFreshness = patch.freshnessNote ?? String(row.freshness_note ?? 'Picked fresh · Terrace grown')
  const nextHarvested = patch.harvestedAt ?? String(row.harvested_at ?? now)

  await db.execute({
    sql: 'UPDATE listings SET name = ?, price = ?, stock = ?, unit = ?, category = ?, freshness_note = ?, harvested_at = ?, updated_at = ? WHERE id = ? AND owner_id = ?',
    args: [nextName, nextPrice, nextStock, nextUnit, nextCategory, nextFreshness, nextHarvested, now, id, ownerId],
  })

  return {
    id,
    name: nextName,
    category: nextCategory,
    grower: String(row.grower),
    price: nextPrice,
    stock: nextStock,
    unit: nextUnit,
    postcode: String(row.postcode),
    distance: null,
    image: String(row.image_url ?? ''),
    freshnessNote: nextFreshness,
    harvestedAt: nextHarvested,
  }
}

export async function deleteGrowerListing(id: string, ownerId: string): Promise<boolean> {
  const db = await ensureMarketDb()
  const res = await db.execute({
    sql: 'DELETE FROM listings WHERE id = ? AND owner_id = ?',
    args: [id, ownerId],
  })
  return (res.rowsAffected ?? 0) > 0
}

export type ReservedMarketItem = {
  id: string
  ownerId: string
  name: string
  grower: string
  unit: string
  price: number
  qty: number
  postcode: string
  latitude: number
  longitude: number
}

export async function reserveMarketStock(
  requested: { id: string; qty: number }[],
): Promise<{ ok: true; items: ReservedMarketItem[] } | { ok: false; error: string }> {
  const db = await ensureMarketDb()
  const tx = await db.transaction('write')
  const reserved: ReservedMarketItem[] = []
  try {
    for (const entry of requested) {
      if (!Number.isInteger(entry.qty) || entry.qty <= 0) {
        await tx.rollback()
        return { ok: false, error: 'Invalid item quantity.' }
      }
      const found = await tx.execute({
        sql: 'SELECT * FROM listings WHERE id = ?',
        args: [entry.id],
      })
      if (found.rows.length === 0) {
        await tx.rollback()
        return { ok: false, error: 'One of the items in your cart is no longer listed.' }
      }
      const row = found.rows[0] as Record<string, unknown>
      const available = Number(row.stock)
      if (available < entry.qty) {
        await tx.rollback()
        return {
          ok: false,
          error:
            available <= 0
              ? `${String(row.name)} is out of stock.`
              : `Only ${available} left for ${String(row.name)}.`,
        }
      }
      const now = new Date().toISOString()
      const updated = await tx.execute({
        sql: 'UPDATE listings SET stock = stock - ?, updated_at = ? WHERE id = ? AND stock >= ?',
        args: [entry.qty, now, entry.id, entry.qty],
      })
      if ((updated.rowsAffected ?? 0) === 0) {
        await tx.rollback()
        return { ok: false, error: `Insufficient stock for ${String(row.name)}.` }
      }
      reserved.push({
        id: String(row.id),
        ownerId: String(row.owner_id),
        name: String(row.name),
        grower: String(row.grower),
        unit: String(row.unit),
        price: Number(row.price),
        qty: entry.qty,
        postcode: String(row.postcode),
        latitude: Number(row.latitude),
        longitude: Number(row.longitude),
      })
    }
    await tx.commit()
    return { ok: true, items: reserved }
  } catch (err) {
    await tx.rollback().catch(() => {})
    throw err
  }
}

export async function restoreMarketStock(items: { listingId: string; qty: number }[]) {
  const db = await ensureMarketDb()
  const now = new Date().toISOString()
  for (const item of items) {
    await db.execute({
      sql: 'UPDATE listings SET stock = stock + ?, updated_at = ? WHERE id = ?',
      args: [item.qty, now, item.listingId],
    })
  }
}
