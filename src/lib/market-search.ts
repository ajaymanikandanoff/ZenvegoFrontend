import type { Category, MarketItem, ShoppingLine } from './local-market'

export type MarketQuery = {
  term: string
  category: Category | 'all'
  listOnly: boolean
  maxPrice: string
  radius: number
  sort: 'nearby' | 'low' | 'high' | 'name'
}

export const allProduce: MarketQuery = {
  term: '',
  category: 'all',
  listOnly: false,
  maxPrice: '',
  radius: 10,
  sort: 'nearby',
}

const localNames: Record<string, string> = {
  தக்காளி: 'tomato',
  thakkali: 'tomato',
  takkali: 'tomato',
  टमाटर: 'tomato',
  టమాటా: 'tomato',
  வெங்காயம்: 'onion',
  vengayam: 'onion',
  प्याज: 'onion',
  ఉల్లిపాయ: 'onion',
  வாழைப்பழம்: 'banana',
  vazhaipazham: 'banana',
  மாம்பழம்: 'mango',
  mambazham: 'mango',
  கீரை: 'greens',
  keerai: 'greens',
  பசலைக்கீரை: 'spinach',
  palak: 'spinach',
  கத்தரிக்காய்: 'brinjal',
  kathirikai: 'brinjal',
  eggplant: 'brinjal',
  aubergine: 'brinjal',
  வெண்டைக்காய்: 'okra',
  vendakkai: 'okra',
  bhindi: 'okra',
  கேரட்: 'carrot',
  முருங்கைக்காய்: 'drumstick',
  murungakkai: 'drumstick',
  எலுமிச்சை: 'lemon',
  கொத்தமல்லி: 'coriander',
  kothamalli: 'coriander',
  cilantro: 'coriander',
  தேங்காய்: 'coconut',
  thengai: 'coconut',
  வெள்ளரிக்காய்: 'cucumber',
  புதினா: 'mint',
  pudina: 'mint',
  துளசி: 'tulsi',
  இஞ்சி: 'ginger',
}

export function marketTerm(text: string) {
  return text
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((word) => localNames[word] ?? word)
    .join(' ')
}

export function filterMarket(
  items: MarketItem[],
  query: MarketQuery,
  shoppingList: ShoppingLine[],
) {
  const term = marketTerm(query.term)
  const wishes = shoppingList
    .filter((line) => !line.done)
    .map((line) => marketTerm(line.name))
    .filter(Boolean)
  const matches = items.filter((item) => {
    if (query.category !== 'all' && query.category !== item.category) return false
    if (item.distance !== null && item.distance > query.radius) return false
    if (query.maxPrice && item.price > Number(query.maxPrice)) return false
    const name = marketTerm(item.name)
    if (query.listOnly && !wishes.some((wish) => name.includes(wish))) return false
    return !term || `${name} ${marketTerm(item.grower)} ${item.category}`.includes(term)
  })
  if (query.sort === 'low') matches.sort((a, b) => a.price - b.price)
  if (query.sort === 'high') matches.sort((a, b) => b.price - a.price)
  if (query.sort === 'name') matches.sort((a, b) => a.name.localeCompare(b.name))
  return matches
}

export const money = (value: number) =>
  `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
export type Basket = Record<string, { item: MarketItem; qty: number }>

export function adjustBasket(basket: Basket, item: MarketItem, amount: number) {
  const next = { ...basket }
  const qty = Math.max(0, Math.min(item.stock, (basket[item.id]?.qty ?? 0) + amount))
  if (qty) next[item.id] = { item, qty }
  else delete next[item.id]
  return next
}
