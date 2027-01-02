import type { Point } from '@/lib/local-market'
import { configureWal, getProcessDb } from './clients'

let deliveryInitPromise: Promise<void> | null = null

async function addDeliveryColumnIfMissing(table: string, column: string, def: string) {
  const db = getProcessDb('delivery')
  const info = await db.execute(`PRAGMA table_info(${table})`)
  const exists = info.rows.some((r) => String((r as Record<string, unknown>).name) === column)
  if (!exists) {
    await db.execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${def}`)
  }
}

export async function ensureDeliveryDb() {
  if (!deliveryInitPromise) {
    deliveryInitPromise = (async () => {
      const db = getProcessDb('delivery')
      await configureWal(db)
      await db.execute(`
        CREATE TABLE IF NOT EXISTS partner_status (
          partner_id TEXT PRIMARY KEY,
          partner_name TEXT NOT NULL DEFAULT '',
          vehicle_type TEXT NOT NULL DEFAULT 'E_BIKE',
          online INTEGER NOT NULL DEFAULT 1,
          location_enabled INTEGER NOT NULL DEFAULT 0,
          latitude REAL,
          longitude REAL,
          location_label TEXT NOT NULL DEFAULT '',
          updated_at TEXT NOT NULL
        )
      `)
      await addDeliveryColumnIfMissing('partner_status', 'partner_name', "TEXT NOT NULL DEFAULT ''")
      await addDeliveryColumnIfMissing('partner_status', 'vehicle_type', "TEXT NOT NULL DEFAULT 'E_BIKE'")
      await addDeliveryColumnIfMissing('partner_status', 'location_enabled', 'INTEGER NOT NULL DEFAULT 0')
      await addDeliveryColumnIfMissing('partner_status', 'latitude', 'REAL')
      await addDeliveryColumnIfMissing('partner_status', 'longitude', 'REAL')
      await addDeliveryColumnIfMissing('partner_status', 'location_label', "TEXT NOT NULL DEFAULT ''")
      await addDeliveryColumnIfMissing('partner_status', 'extra_base_fee', 'REAL NOT NULL DEFAULT 60')
      await addDeliveryColumnIfMissing('partner_status', 'extra_per_km', 'REAL NOT NULL DEFAULT 18')
      await db.execute(`
        CREATE TABLE IF NOT EXISTS deliveries (
          order_id INTEGER PRIMARY KEY,
          partner_id TEXT,
          grower_id TEXT NOT NULL,
          grower_name TEXT NOT NULL,
          pickup_label TEXT NOT NULL,
          dropoff_label TEXT NOT NULL,
          pickup_distance_km REAL NOT NULL DEFAULT 0.8,
          dropoff_distance_km REAL NOT NULL DEFAULT 2.4,
          partner_payout REAL NOT NULL DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'Queued',
          eta_minutes INTEGER NOT NULL DEFAULT 24,
          claimed_at TEXT,
          picked_up_at TEXT,
          delivered_at TEXT,
          updated_at TEXT NOT NULL
        )
      `)
      await addDeliveryColumnIfMissing('deliveries', 'partner_payout', 'REAL NOT NULL DEFAULT 0')
      await db.execute('CREATE INDEX IF NOT EXISTS idx_deliveries_partner_status ON deliveries(partner_id, status)')
      await db.execute('CREATE INDEX IF NOT EXISTS idx_deliveries_status ON deliveries(status, updated_at DESC)')
    })().catch((err) => {
      deliveryInitPromise = null
      throw err
    })
  }
  await deliveryInitPromise
  return getProcessDb('delivery')
}

export type PartnerState = {
  partnerId: string
  partnerName: string
  vehicleType: string
  online: boolean
  locationEnabled: boolean
  point?: Point
  locationLabel: string
  extraBaseFee: number
  extraPerKm: number
  updatedAt: string
}

export async function getPartnerState(partnerId: string): Promise<PartnerState> {
  const db = await ensureDeliveryDb()
  const res = await db.execute({
    sql: 'SELECT * FROM partner_status WHERE partner_id = ?',
    args: [partnerId],
  })
  if (res.rows.length === 0) {
    return {
      partnerId,
      partnerName: '',
      vehicleType: 'E_BIKE',
      online: true,
      locationEnabled: false,
      locationLabel: '',
      extraBaseFee: 60,
      extraPerKm: 18,
      updatedAt: new Date().toISOString(),
    }
  }
  const row = res.rows[0] as Record<string, unknown>
  const lat = row.latitude !== null && row.latitude !== undefined ? Number(row.latitude) : undefined
  const lng = row.longitude !== null && row.longitude !== undefined ? Number(row.longitude) : undefined
  return {
    partnerId,
    partnerName: String(row.partner_name ?? ''),
    vehicleType: String(row.vehicle_type ?? 'E_BIKE'),
    online: Number(row.online ?? 1) === 1,
    locationEnabled: Number(row.location_enabled ?? 0) === 1 && lat !== undefined && lng !== undefined,
    point: lat !== undefined && lng !== undefined ? { lat, lng } : undefined,
    locationLabel: String(row.location_label ?? ''),
    extraBaseFee: Number(row.extra_base_fee ?? 60),
    extraPerKm: Number(row.extra_per_km ?? 18),
    updatedAt: String(row.updated_at ?? ''),
  }
}

export async function updatePartnerExtraRates(
  partnerId: string,
  extraBaseFee: number,
  extraPerKm: number,
): Promise<PartnerState> {
  const db = await ensureDeliveryDb()
  const existing = await getPartnerState(partnerId)
  const now = new Date().toISOString()
  const safeBase = Math.max(0, Math.round(extraBaseFee))
  const safePerKm = Math.max(0, Math.round(extraPerKm))
  await db.execute({
    sql: `
      INSERT INTO partner_status (
        partner_id, partner_name, vehicle_type, online, location_enabled, latitude, longitude,
        location_label, extra_base_fee, extra_per_km, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(partner_id) DO UPDATE SET
        extra_base_fee = excluded.extra_base_fee,
        extra_per_km = excluded.extra_per_km,
        updated_at = excluded.updated_at
    `,
    args: [
      partnerId,
      existing.partnerName,
      existing.vehicleType,
      existing.online ? 1 : 0,
      existing.locationEnabled ? 1 : 0,
      existing.point?.lat ?? null,
      existing.point?.lng ?? null,
      existing.locationLabel,
      safeBase,
      safePerKm,
      now,
    ],
  })
  return getPartnerState(partnerId)
}

export async function getAllPartnerStates(): Promise<PartnerState[]> {
  const db = await ensureDeliveryDb()
  const res = await db.execute('SELECT * FROM partner_status ORDER BY updated_at DESC')
  return res.rows.map((r) => {
    const row = r as Record<string, unknown>
    const lat = row.latitude !== null && row.latitude !== undefined ? Number(row.latitude) : undefined
    const lng = row.longitude !== null && row.longitude !== undefined ? Number(row.longitude) : undefined
    return {
      partnerId: String(row.partner_id),
      partnerName: String(row.partner_name ?? ''),
      vehicleType: String(row.vehicle_type ?? 'E_BIKE'),
      online: Number(row.online ?? 1) === 1,
      locationEnabled: Number(row.location_enabled ?? 0) === 1 && lat !== undefined && lng !== undefined,
      point: lat !== undefined && lng !== undefined ? { lat, lng } : undefined,
      locationLabel: String(row.location_label ?? ''),
      extraBaseFee: Number(row.extra_base_fee ?? 60),
      extraPerKm: Number(row.extra_per_km ?? 18),
      updatedAt: String(row.updated_at ?? ''),
    }
  })
}

export async function getPartnerOnline(partnerId: string): Promise<boolean> {
  return (await getPartnerState(partnerId)).online
}

export async function setPartnerOnline(partnerId: string, online: boolean): Promise<boolean> {
  const db = await ensureDeliveryDb()
  const existing = await getPartnerState(partnerId)
  const now = new Date().toISOString()
  await db.execute({
    sql: `
      INSERT INTO partner_status (partner_id, partner_name, vehicle_type, online, location_enabled, latitude, longitude, location_label, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(partner_id) DO UPDATE SET online = excluded.online, updated_at = excluded.updated_at
    `,
    args: [
      partnerId,
      existing.partnerName,
      existing.vehicleType,
      online ? 1 : 0,
      existing.locationEnabled ? 1 : 0,
      existing.point?.lat ?? null,
      existing.point?.lng ?? null,
      existing.locationLabel,
      now,
    ],
  })
  return online
}

export async function upsertPartnerLocation(input: {
  partnerId: string
  partnerName?: string
  vehicleType?: string
  locationEnabled: boolean
  latitude?: number | null
  longitude?: number | null
  locationLabel?: string
  online?: boolean
}): Promise<PartnerState> {
  const db = await ensureDeliveryDb()
  const existing = await getPartnerState(input.partnerId)
  const now = new Date().toISOString()
  const lat = input.latitude ?? existing.point?.lat ?? null
  const lng = input.longitude ?? existing.point?.lng ?? null
  const enabled = input.locationEnabled && lat !== null && lng !== null

  await db.execute({
    sql: `
      INSERT INTO partner_status (partner_id, partner_name, vehicle_type, online, location_enabled, latitude, longitude, location_label, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(partner_id) DO UPDATE SET
        partner_name = CASE WHEN excluded.partner_name != '' THEN excluded.partner_name ELSE partner_status.partner_name END,
        vehicle_type = CASE WHEN excluded.vehicle_type != '' THEN excluded.vehicle_type ELSE partner_status.vehicle_type END,
        online = excluded.online,
        location_enabled = excluded.location_enabled,
        latitude = COALESCE(excluded.latitude, partner_status.latitude),
        longitude = COALESCE(excluded.longitude, partner_status.longitude),
        location_label = CASE WHEN excluded.location_label != '' THEN excluded.location_label ELSE partner_status.location_label END,
        updated_at = excluded.updated_at
    `,
    args: [
      input.partnerId,
      input.partnerName ?? existing.partnerName,
      input.vehicleType ?? existing.vehicleType,
      (input.online ?? existing.online) ? 1 : 0,
      enabled ? 1 : 0,
      lat,
      lng,
      input.locationLabel ?? existing.locationLabel,
      now,
    ],
  })
  return getPartnerState(input.partnerId)
}

export async function syncDeliveryRecord(input: {
  orderId: number
  partnerId?: string | null
  growerId: string
  growerName: string
  pickupLabel: string
  dropoffLabel: string
  pickupDistanceKm?: number
  dropoffDistanceKm?: number
  partnerPayout?: number
  status: string
  etaMinutes?: number
}) {
  const db = await ensureDeliveryDb()
  const now = new Date().toISOString()
  await db.execute({
    sql: `
      INSERT INTO deliveries (
        order_id, partner_id, grower_id, grower_name, pickup_label, dropoff_label,
        pickup_distance_km, dropoff_distance_km, partner_payout, status, eta_minutes,
        claimed_at, picked_up_at, delivered_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(order_id) DO UPDATE SET
        partner_id = COALESCE(excluded.partner_id, deliveries.partner_id),
        pickup_distance_km = excluded.pickup_distance_km,
        dropoff_distance_km = excluded.dropoff_distance_km,
        partner_payout = CASE WHEN excluded.partner_payout > 0 THEN excluded.partner_payout ELSE deliveries.partner_payout END,
        status = excluded.status,
        eta_minutes = excluded.eta_minutes,
        claimed_at = CASE WHEN excluded.partner_id IS NOT NULL AND deliveries.claimed_at IS NULL THEN excluded.updated_at ELSE deliveries.claimed_at END,
        picked_up_at = CASE WHEN excluded.status = 'Picked up' AND deliveries.picked_up_at IS NULL THEN excluded.updated_at ELSE deliveries.picked_up_at END,
        delivered_at = CASE WHEN excluded.status = 'Delivered' AND deliveries.delivered_at IS NULL THEN excluded.updated_at ELSE deliveries.delivered_at END,
        updated_at = excluded.updated_at
    `,
    args: [
      input.orderId,
      input.partnerId ?? null,
      input.growerId,
      input.growerName,
      input.pickupLabel,
      input.dropoffLabel,
      input.pickupDistanceKm ?? 0.8,
      input.dropoffDistanceKm ?? 2.4,
      input.partnerPayout ?? 0,
      input.status,
      input.etaMinutes ?? 24,
      input.partnerId ? now : null,
      input.status === 'Picked up' ? now : null,
      input.status === 'Delivered' ? now : null,
      now,
    ],
  })
}
