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
}
export const addressLabels = ['Home', 'Work', 'Other'] as const
export const listingUnits = ['500 g', '1 kg', '1 bunch', '1 piece', '1 pot', '1 sapling'] as const
export type Address = {
  id: string
  label: (typeof addressLabels)[number]
  street: string
  locality: string
  city: string
  postcode: string
  landmark?: string | null
  point?: Point
}
export type ShoppingLine = { name: string; amount: string; done: boolean }
export const listLimit = 40
export type CustomerAccount = {
  name: string
  email: string
  phone: string
  addresses: Address[]
  shoppingList: ShoppingLine[]
}
export const textValue = (value: unknown) => (typeof value === 'string' ? value.trim() : '')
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
      typeof line.amount !== 'string' ||
      amount.length > 30 ||
      typeof line.done !== 'boolean' ||
      /[\u0000-\u001f]/u.test(name + amount)
    )
      return null
    lines.push({ name, amount, done: line.done })
  }
  return lines
}

export function readPoint(value: unknown): Point | undefined {
  if (!value || typeof value !== 'object') return
  const { lat, lng } = value as Record<string, unknown>
  if (
    typeof lat === 'number' &&
    Number.isFinite(lat) &&
    Math.abs(lat) <= 90 &&
    typeof lng === 'number' &&
    Number.isFinite(lng) &&
    Math.abs(lng) <= 180
  )
    return { lat, lng }
}
export const approximate = ({ lat, lng }: Point): Point => ({
  lat: Number(lat.toFixed(2)),
  lng: Number(lng.toFixed(2)),
})
export function distanceKm(a: Point, b: Point) {
  const radians = Math.PI / 180
  const x =
    Math.sin(((b.lat - a.lat) * radians) / 2) ** 2 +
    Math.cos(a.lat * radians) *
      Math.cos(b.lat * radians) *
      Math.sin(((b.lng - a.lng) * radians) / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, x)))
}
