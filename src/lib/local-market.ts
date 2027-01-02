export const BRAND_DOMAIN = 'zenvego.in'
export const SUPPORT_EMAIL = 'zenvego.in@gmail.com'
export const MAX_DELIVERY_RANGE_KM = 30
export const vehicleTypes = [
  { value: 'E_BIKE', label: 'Electric Bike' },
  { value: 'SCOOTER', label: 'Scooter' },
  { value: 'BICYCLE', label: 'Bicycle' },
  { value: 'RICKSHAW', label: 'Auto Rickshaw' },
  { value: 'VAN', label: 'Mini Van' },
] as const
export type VehicleType = (typeof vehicleTypes)[number]['value']
export const vehicleRequiresLicence = (vehicle?: string | null) => vehicle !== 'BICYCLE'

export const categories = [
  { value: 'vegetables', label: 'Vegetables', sample: 'Greens, roots & more' },
  { value: 'fruits', label: 'Fruits', sample: 'Seasonal and fresh' },
  { value: 'plants', label: 'Plants', sample: 'Pots, herbs & cuttings' },
  { value: 'trees', label: 'Trees', sample: 'Saplings to grow' },
] as const

export type Category = (typeof categories)[number]['value']
export type Point = { lat: number; lng: number }
export type MarketLocation = { label: string; point?: Point; postcode?: string }
export type MarketItem = {
  id: string
  name: string
  category: Category
  grower: string
  price: number
  unit: string
  distance: number | null
  image: string
  stock: number
  postcode?: string
  point?: Point
  harvestedAt?: string
  freshnessNote?: string
  growerRatingAvg?: number | null
  growerRatingCount?: number
}
export const orderStatuses = [
  'New order',
  'Accepted',
  'Delayed',
  'Rejected',
  'Picked up',
  'Delivered',
  'Cancelled',
] as const
export type OrderState = (typeof orderStatuses)[number]
export type OrderItemSummary = {
  listingId: string
  name: string
  unit: string
  price: number
  qty: number
}
export type PricingSlab = {
  id?: string
  label: string
  minKm: number
  maxKm: number
  baseFee: number
  perKmRate: number
  partnerSharePct: number
}
export type DeliveryPricingConfig = {
  adminFixedLimitKm: number
  maxRangeKm: number
  minimumOrderFee: number
  defaultPartnerSharePct: number
  defaultExtraBaseAboveLimit: number
  defaultExtraPerKmAboveLimit: number
  slabs: PricingSlab[]
}
export type MarketOrder = {
  id: number
  items: string
  itemDetails: OrderItemSummary[]
  total: number
  deliveryFee: number
  extraCharge: number
  partnerPayout: number
  platformFee: number
  pricingMode: 'admin_fixed' | 'partner_extra'
  status: OrderState
  growerName: string
  customerName: string
  pickupLabel: string
  dropoffLabel: string
  postcode: string
  etaMinutes: number
  pickupDistanceKm: number
  dropoffDistanceKm: number
  partnerToPickupKm?: number | null
  totalTripKm?: number
  pricingSlabLabel?: string
  deliveryPartnerId?: string | null
  pickupOtp?: string
  deliveryOtp?: string
  proofPhotoUrl?: string
  extraQuoteStatus?: 'not_needed' | 'pending_customer' | 'approved'
  customerRating?: number | null
  partnerRating?: number | null
  reviewComment?: string
  issueStatus?: 'none' | 'open' | 'resolved' | 'refunded'
  issueReason?: string
  issueNote?: string
  issuePhotoUrl?: string
  createdAt: string
  updatedAt: string
}

export const issueReasons = [
  'Damaged or spoiled produce',
  'Weight / quantity mismatch',
  'Late delivery or missed slot',
  'Missing item in bag',
  'Delivery fee / >15 km quote dispute',
] as const
export type IssueReason = (typeof issueReasons)[number]
export const addressProofTypes = [
  'Aadhaar Card',
  'Electricity / Utility Bill',
  'Voter ID',
  'Ration Card',
  'Rental Agreement',
] as const
export type AddressProofType = (typeof addressProofTypes)[number]

export const kycStatuses = ['pending', 'verified', 'rejected'] as const
export type KycStatus = (typeof kycStatuses)[number]

export const validAadhaar = (value: string) =>
  /^\d{12}$/.test(value.replace(/[\s-]/g, '')) || /^XXXX-XXXX-\d{4}$/i.test(value.trim())
export const normalizeAadhaar = (value: string) => value.replace(/[\s-]/g, '')
export const maskAadhaar = (value: string) => {
  const trimmed = value.trim().toUpperCase()
  if (/^XXXX-XXXX-\d{4}$/.test(trimmed)) return trimmed
  const digits = normalizeAadhaar(value)
  return digits.length === 12 ? `XXXX-XXXX-${digits.slice(8)}` : ''
}
export const validDrivingLicence = (value: string) =>
  /^[A-Z]{2}[-\s]?\d{2}[-\s]?[A-Z0-9-\s]{6,15}$/i.test(value.trim())

export function getDlExpiryStatus(expiryIso?: string | null): {
  status: 'missing' | 'expired' | 'expiring_7d' | 'expiring_30d' | 'valid'
  daysLeft: number | null
} {
  if (!expiryIso || !/^\d{4}-\d{2}-\d{2}$/.test(expiryIso)) {
    return { status: 'missing', daysLeft: null }
  }
  const dt = new Date(`${expiryIso}T23:59:59Z`)
  if (Number.isNaN(dt.getTime())) return { status: 'missing', daysLeft: null }
  const diffMs = dt.getTime() - Date.now()
  const daysLeft = Math.ceil(diffMs / 86_400_000)
  if (daysLeft <= 0) return { status: 'expired', daysLeft: 0 }
  if (daysLeft <= 7) return { status: 'expiring_7d', daysLeft }
  if (daysLeft <= 30) return { status: 'expiring_30d', daysLeft }
  return { status: 'valid', daysLeft }
}

export function calculateAge(dobIso: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dobIso)) return null
  const dob = new Date(`${dobIso}T00:00:00Z`)
  if (Number.isNaN(dob.getTime())) return null
  const today = new Date()
  let age = today.getUTCFullYear() - dob.getUTCFullYear()
  const m = today.getUTCMonth() - dob.getUTCMonth()
  if (m < 0 || (m === 0 && today.getUTCDate() < dob.getUTCDate())) {
    age -= 1
  }
  return age
}

export function isFutureDate(dateIso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) return false
  const dt = new Date(`${dateIso}T23:59:59Z`)
  return !Number.isNaN(dt.getTime()) && dt.getTime() > Date.now()
}

export const addressLabels = ['Home', 'Work', 'Other'] as const
export const listingUnits = ['500 g', '1 kg', '1 bunch', '1 piece', '1 pot', '1 sapling'] as const
export type Address = {
  id: string; label: typeof addressLabels[number]; street: string; locality: string
  city: string; postcode: string; landmark?: string | null; point?: Point
}
export type ShoppingLine = { name: string; amount: string; done: boolean }
export const listLimit = 40
export type CustomerAccount = {
  name: string; email: string; phone: string; addresses: Address[]; shoppingList: ShoppingLine[]
}
export const textValue = (value: unknown) => typeof value === 'string' ? value.trim() : ''
export const validPostcode = (text: string) => /^[1-9]\d{5}$/.test(text)

export function readShoppingList(value: unknown): ShoppingLine[] | null {
  if (!Array.isArray(value) || value.length > listLimit) return null
  const lines: ShoppingLine[] = []
  for (const line of value) {
    const name = textValue(line?.name)
    const amount = textValue(line?.amount)
    if (
      !name ||
      name.length > 90 ||
      typeof line?.amount !== 'string' ||
      amount.length > 30 ||
      typeof line?.done !== 'boolean' ||
      /[\u0000-\u001f]/u.test(name + amount)
    ) {
      return null
    }
    lines.push({ name, amount, done: line.done })
  }
  return lines
}

export const INDIA_BOUNDS = {
  minLat: 6.4,
  maxLat: 37.6,
  minLng: 68.1,
  maxLng: 97.4,
} as const

export const DEFAULT_INDIA_CENTER: Point = { lat: 12.9716, lng: 77.6412 }

export function isPointInIndia(point: Point | null | undefined): point is Point {
  if (!point) return false
  return (
    Number.isFinite(point.lat) &&
    Number.isFinite(point.lng) &&
    point.lat >= INDIA_BOUNDS.minLat &&
    point.lat <= INDIA_BOUNDS.maxLat &&
    point.lng >= INDIA_BOUNDS.minLng &&
    point.lng <= INDIA_BOUNDS.maxLng
  )
}

export function clampPointToIndia(point: Point | null | undefined, fallback: Point = DEFAULT_INDIA_CENTER): Point {
  if (!point || !Number.isFinite(point.lat) || !Number.isFinite(point.lng)) return fallback
  if (!isPointInIndia(point)) return fallback
  return point
}

const KNOWN_INDIA_PINS: Record<string, Point> = {
  '560038': { lat: 12.9784, lng: 77.6408 }, // Indiranagar, Bengaluru
  '560008': { lat: 12.9738, lng: 77.6245 }, // Halasuru, Bengaluru
  '560034': { lat: 12.9352, lng: 77.6245 }, // Koramangala, Bengaluru
  '560001': { lat: 12.9756, lng: 77.5993 }, // MG Road, Bengaluru
  '560066': { lat: 12.9698, lng: 77.7499 }, // Whitefield, Bengaluru
  '560017': { lat: 12.9592, lng: 77.6566 }, // Domlur / HAL, Bengaluru
  '560075': { lat: 12.9721, lng: 77.6548 }, // New Thippasandra, Bengaluru
  '600001': { lat: 13.0912, lng: 80.2837 }, // Chennai
  '600020': { lat: 13.0067, lng: 80.2565 }, // Adyar, Chennai
  '641001': { lat: 11.0168, lng: 76.9558 }, // Coimbatore
  '500001': { lat: 17.385, lng: 78.4867 }, // Hyderabad
  '400001': { lat: 18.9388, lng: 72.8354 }, // Mumbai
  '110001': { lat: 28.6304, lng: 77.2177 }, // New Delhi
}

const CIRCLE_HUBS: Record<string, Point> = {
  '1': { lat: 28.6304, lng: 77.2177 },
  '2': { lat: 26.8467, lng: 80.9462 },
  '3': { lat: 23.0225, lng: 72.5714 },
  '4': { lat: 19.076, lng: 72.8777 },
  '5': { lat: 12.9716, lng: 77.6412 },
  '6': { lat: 13.0827, lng: 80.2707 },
  '7': { lat: 22.5726, lng: 88.3639 },
  '8': { lat: 25.5941, lng: 85.1376 },
}

/** Resolves an Indian 6-digit PIN to a valid India coordinate with neighbourhood offset if matching anchor. */
export function resolveIndiaPinPoint(postcode: string, anchor?: Point | null, seedOffset = 1): Point {
  const clean = postcode.trim()
  const known = KNOWN_INDIA_PINS[clean]
  const base =
    known ??
    CIRCLE_HUBS[clean[0] ?? '5'] ??
    (anchor && isPointInIndia(anchor) ? anchor : DEFAULT_INDIA_CENTER)

  const seed = (Number(clean.slice(-3)) || 17) + seedOffset * 13
  const angle = ((seed % 36) / 36) * Math.PI * 2
  const deltaLat = Math.sin(angle) * 0.014
  const deltaLng = Math.cos(angle) * 0.014

  let candidate: Point = {
    lat: Number((base.lat + (known ? deltaLat * 0.65 : deltaLat)).toFixed(5)),
    lng: Number((base.lng + (known ? deltaLng * 0.65 : deltaLng)).toFixed(5)),
  }

  if (anchor && isPointInIndia(anchor) && distanceKm(anchor, candidate) < 0.6) {
    candidate = {
      lat: Number((anchor.lat + Math.sin(angle) * 0.018).toFixed(5)),
      lng: Number((anchor.lng + Math.cos(angle) * 0.018).toFixed(5)),
    }
  }
  return clampPointToIndia(candidate)
}

export function readPoint(value: unknown): Point | undefined {
  if (!value || typeof value !== 'object') return
  const { lat, lng } = value as Record<string, unknown>
  if (typeof lat === 'number' && Number.isFinite(lat) && Math.abs(lat) <= 90 &&
      typeof lng === 'number' && Number.isFinite(lng) && Math.abs(lng) <= 180) return { lat, lng }
}
export const approximate = ({ lat, lng }: Point): Point => ({ lat: Number(lat.toFixed(2)), lng: Number(lng.toFixed(2)) })
export function distanceKm(a: Point, b: Point) {
  const radians = Math.PI / 180
  const x = Math.sin((b.lat - a.lat) * radians / 2) ** 2
    + Math.cos(a.lat * radians) * Math.cos(b.lat * radians) * Math.sin((b.lng - a.lng) * radians / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, x)))
}
