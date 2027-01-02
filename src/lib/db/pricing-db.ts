import type { DeliveryPricingConfig, PricingSlab } from '@/lib/local-market'
import { configureWal, getProcessDb } from './clients'

export const DEFAULT_PRICING_CONFIG: DeliveryPricingConfig = {
  adminFixedLimitKm: 15,
  maxRangeKm: 50,
  minimumOrderFee: 20,
  defaultPartnerSharePct: 85,
  defaultExtraBaseAboveLimit: 60,
  defaultExtraPerKmAboveLimit: 18,
  slabs: [
    { label: '0 – 1 km (Admin Fixed)', minKm: 0, maxKm: 1, baseFee: 20, perKmRate: 0, partnerSharePct: 90 },
    { label: '1 – 5 km (Admin Fixed)', minKm: 1, maxKm: 5, baseFee: 20, perKmRate: 8, partnerSharePct: 85 },
    { label: '5 – 15 km (Admin Fixed)', minKm: 5, maxKm: 15, baseFee: 30, perKmRate: 9, partnerSharePct: 85 },
    { label: '15+ km (Extra Charges · Partner Fixed)', minKm: 15, maxKm: 100, baseFee: 120, perKmRate: 18, partnerSharePct: 90 },
  ],
}

let pricingInitPromise: Promise<void> | null = null

async function addPricingColIfMissing(column: string, def: string) {
  const db = getProcessDb('delivery')
  const info = await db.execute('PRAGMA table_info(delivery_pricing_config)')
  const exists = info.rows.some((r) => String((r as Record<string, unknown>).name) === column)
  if (!exists) {
    await db.execute(`ALTER TABLE delivery_pricing_config ADD COLUMN ${column} ${def}`)
  }
}

export async function ensurePricingTable() {
  if (!pricingInitPromise) {
    pricingInitPromise = (async () => {
      const db = getProcessDb('delivery')
      await configureWal(db)
      await db.execute(`
        CREATE TABLE IF NOT EXISTS delivery_pricing_config (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          admin_fixed_limit_km REAL NOT NULL DEFAULT 15,
          max_range_km REAL NOT NULL DEFAULT 50,
          minimum_order_fee REAL NOT NULL DEFAULT 20,
          default_partner_share_pct REAL NOT NULL DEFAULT 85,
          default_extra_base REAL NOT NULL DEFAULT 60,
          default_extra_per_km REAL NOT NULL DEFAULT 18,
          slabs_json TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )
      `)
      await addPricingColIfMissing('admin_fixed_limit_km', 'REAL NOT NULL DEFAULT 15')
      await addPricingColIfMissing('default_extra_base', 'REAL NOT NULL DEFAULT 60')
      await addPricingColIfMissing('default_extra_per_km', 'REAL NOT NULL DEFAULT 18')
    })().catch((err) => {
      pricingInitPromise = null
      throw err
    })
  }
  await pricingInitPromise
  return getProcessDb('delivery')
}

export async function getDeliveryPricingConfig(): Promise<DeliveryPricingConfig> {
  const db = await ensurePricingTable()
  const res = await db.execute('SELECT * FROM delivery_pricing_config WHERE id = 1')
  if (res.rows.length === 0) {
    await saveDeliveryPricingConfig(DEFAULT_PRICING_CONFIG)
    return DEFAULT_PRICING_CONFIG
  }
  const row = res.rows[0] as Record<string, unknown>
  try {
    const parsedSlabs = JSON.parse(String(row.slabs_json)) as PricingSlab[]
    return {
      adminFixedLimitKm: Number(row.admin_fixed_limit_km ?? 15),
      maxRangeKm: Number(row.max_range_km ?? 50),
      minimumOrderFee: Number(row.minimum_order_fee ?? 20),
      defaultPartnerSharePct: Number(row.default_partner_share_pct ?? 85),
      defaultExtraBaseAboveLimit: Number(row.default_extra_base ?? 60),
      defaultExtraPerKmAboveLimit: Number(row.default_extra_per_km ?? 18),
      slabs: Array.isArray(parsedSlabs) && parsedSlabs.length ? parsedSlabs : DEFAULT_PRICING_CONFIG.slabs,
    }
  } catch {
    return DEFAULT_PRICING_CONFIG
  }
}

export async function saveDeliveryPricingConfig(config: DeliveryPricingConfig): Promise<DeliveryPricingConfig> {
  const db = await ensurePricingTable()
  const now = new Date().toISOString()
  const cleanSlabs = [...config.slabs]
    .filter((s) => Number.isFinite(s.minKm) && Number.isFinite(s.maxKm) && s.maxKm > s.minKm)
    .sort((a, b) => a.minKm - b.minKm)

  const normalized: DeliveryPricingConfig = {
    adminFixedLimitKm: Math.min(30, Math.max(1, Number(config.adminFixedLimitKm) || 15)),
    maxRangeKm: Math.min(200, Math.max(5, Number(config.maxRangeKm) || 50)),
    minimumOrderFee: Math.max(0, Number(config.minimumOrderFee) || 20),
    defaultPartnerSharePct: Math.min(100, Math.max(10, Number(config.defaultPartnerSharePct) || 85)),
    defaultExtraBaseAboveLimit: Math.max(0, Number(config.defaultExtraBaseAboveLimit ?? 60)),
    defaultExtraPerKmAboveLimit: Math.max(0, Number(config.defaultExtraPerKmAboveLimit ?? 18)),
    slabs: cleanSlabs.length ? cleanSlabs : DEFAULT_PRICING_CONFIG.slabs,
  }

  await db.execute({
    sql: `
      INSERT INTO delivery_pricing_config (
        id, admin_fixed_limit_km, max_range_km, minimum_order_fee, default_partner_share_pct,
        default_extra_base, default_extra_per_km, slabs_json, updated_at
      )
      VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        admin_fixed_limit_km = excluded.admin_fixed_limit_km,
        max_range_km = excluded.max_range_km,
        minimum_order_fee = excluded.minimum_order_fee,
        default_partner_share_pct = excluded.default_partner_share_pct,
        default_extra_base = excluded.default_extra_base,
        default_extra_per_km = excluded.default_extra_per_km,
        slabs_json = excluded.slabs_json,
        updated_at = excluded.updated_at
    `,
    args: [
      normalized.adminFixedLimitKm,
      normalized.maxRangeKm,
      normalized.minimumOrderFee,
      normalized.defaultPartnerSharePct,
      normalized.defaultExtraBaseAboveLimit,
      normalized.defaultExtraPerKmAboveLimit,
      JSON.stringify(normalized.slabs),
      now,
    ],
  })
  return normalized
}

export function calculateDeliveryCost(
  distanceKm: number,
  config: DeliveryPricingConfig,
  options?: {
    customExtraCharge?: number
    partnerExtraBase?: number
    partnerExtraPerKm?: number
  },
): {
  distanceKm: number
  deliveryFee: number
  baseFeePart: number
  extraCharge: number
  partnerPayout: number
  platformFee: number
  slabLabel: string
  partnerSharePct: number
  pricingMode: 'admin_fixed' | 'partner_extra'
} {
  const d = Math.max(0.2, Number(distanceKm.toFixed(2)))
  const limitKm = config.adminFixedLimitKm || 15
  const slabs = [...config.slabs].sort((a, b) => a.minKm - b.minKm)

  // Compute Admin-fixed portion up to limitKm
  const cappedDist = Math.min(d, limitKm)
  const adminSlabs = slabs.filter((s) => s.minKm < limitKm)
  const matchedAdminSlab =
    adminSlabs.find((slab) => cappedDist >= slab.minKm && cappedDist <= slab.maxKm) ??
    adminSlabs[adminSlabs.length - 1] ??
    DEFAULT_PRICING_CONFIG.slabs[0]

  const adminExtraKm = Math.max(0, cappedDist - matchedAdminSlab.minKm)
  const baseFeePart = Math.round(
    Math.max(config.minimumOrderFee, matchedAdminSlab.baseFee + adminExtraKm * matchedAdminSlab.perKmRate),
  )

  if (d <= limitKm) {
    const sharePct = matchedAdminSlab.partnerSharePct || config.defaultPartnerSharePct
    const partnerPayout = Math.round((baseFeePart * sharePct) / 100)
    const platformFee = Math.max(0, baseFeePart - partnerPayout)
    return {
      distanceKm: Number(d.toFixed(1)),
      deliveryFee: baseFeePart,
      baseFeePart,
      extraCharge: 0,
      partnerPayout,
      platformFee,
      slabLabel: matchedAdminSlab.label,
      partnerSharePct: sharePct,
      pricingMode: 'admin_fixed',
    }
  }

  // > 15 km: Extra charges apply and Delivery Partner fixes the additional charge (100% of extra goes to partner)
  const beyondKm = Math.max(0.1, d - limitKm)
  const extraBase = options?.partnerExtraBase ?? config.defaultExtraBaseAboveLimit
  const extraPerKm = options?.partnerExtraPerKm ?? config.defaultExtraPerKmAboveLimit
  const calculatedExtra = Math.round(extraBase + beyondKm * extraPerKm)
  const extraCharge =
    options?.customExtraCharge !== undefined && Number.isFinite(options.customExtraCharge)
      ? Math.max(0, Math.round(options.customExtraCharge))
      : calculatedExtra

  const deliveryFee = baseFeePart + extraCharge
  const adminSharePct = matchedAdminSlab.partnerSharePct || config.defaultPartnerSharePct
  const basePartnerPayout = Math.round((baseFeePart * adminSharePct) / 100)
  // Partner receives their share of the base fee PLUS 100% of the additional >15 km charge they fixed
  const partnerPayout = basePartnerPayout + extraCharge
  const platformFee = Math.max(0, deliveryFee - partnerPayout)

  return {
    distanceKm: Number(d.toFixed(1)),
    deliveryFee,
    baseFeePart,
    extraCharge,
    partnerPayout,
    platformFee,
    slabLabel: `> ${limitKm} km (Partner-Fixed Extra Charge)`,
    partnerSharePct: Math.round((partnerPayout / Math.max(1, deliveryFee)) * 100),
    pricingMode: 'partner_extra',
  }
}
