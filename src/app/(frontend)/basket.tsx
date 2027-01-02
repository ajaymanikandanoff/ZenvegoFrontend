'use client'

import Image from 'next/image'
import { useEffect, useState } from 'react'
import type { MarketItem, MarketLocation, ShoppingLine } from '@/lib/local-market'
import { distanceKm } from '@/lib/local-market'
import { marketTerm, money } from '@/lib/market-search'
import type { Basket } from '@/lib/market-search'
import { CategoryStamp } from './customer-tools'
import { Quantity } from './market-browser'
import { Icon, Photo, RouteMap, fieldStyle, light, linkStyle, shell, solid } from './market-ui'
import type { Order, OrderState } from './market-ui'
import type { ShopActions } from './storefront'

const pairings = [
  { match: ['tomato', 'onion'], names: ['Coriander', 'Green chilli', 'Ginger', 'Lemon'] },
  { match: ['spinach', 'greens', 'okra', 'brinjal'], names: ['Tomato', 'Onion', 'Garlic', 'Lemon'] },
  { match: ['mango', 'banana', 'papaya', 'guava', 'apple'], names: ['Mint', 'Lemon', 'Cucumber', 'Pomegranate'] },
  { match: ['carrot', 'cucumber', 'beetroot'], names: ['Lemon', 'Coriander', 'Coconut', 'Tomato'] },
]
const interestPicks: Record<string, string[]> = {
  Vegetables: ['Carrot', 'Okra', 'Tomato'], Fruits: ['Banana', 'Mango', 'Guava'],
  Herbs: ['Mint', 'Coriander', 'Curry leaf'], Plants: ['Tulsi', 'Mint plant'],
  'Budget picks': ['Potato', 'Onion', 'Banana'],
}

function CartSuggestions({ basket, items, list, interests, budgetLeft, adjust, find }: {
  basket: Basket; items: MarketItem[]; list: ShoppingLine[]; interests: string[]; budgetLeft?: number
  adjust: (item: MarketItem, amount: number) => void; find: (name: string) => void
}) {
  const inCart = Object.values(basket).map(({item}) => marketTerm(item.name))
  const has = (term: string) => inCart.some((name) => name.includes(marketTerm(term)))
  const wish = list.filter((line) => !line.done && line.name.trim() && !has(line.name))
  const paired = pairings.filter((group) => group.match.some(has)).flatMap((group) => group.names)
  const ideas = [...new Set([...wish.map((line) => line.name), ...paired,
    ...interests.flatMap((interest) => interestPicks[interest] ?? []),
    'Tomato', 'Onion', 'Lemon', 'Coriander', 'Banana', 'Cucumber'])].filter((name) => !has(name))
  const score = (name: string) => {
    const term = marketTerm(name)
    const index = ideas.findIndex((idea) => term.includes(marketTerm(idea)))
    return index < 0 ? ideas.length : index
  }
  const nearby = items.filter((item) => item.stock > 0 && !basket[item.id] &&
    (budgetLeft === undefined || item.price <= budgetLeft)).sort((a, b) =>
      score(a.name) - score(b.name) || (interests.includes('Budget picks') ? a.price - b.price : (a.distance ?? 0) - (b.distance ?? 0)),
    ).slice(0, 8)
  return <section aria-labelledby="cart-ideas" className="mt-8 rounded-3xl border border-forest/15 bg-white p-5 sm:p-7">
    <p className="text-sm font-extrabold tracking-wider text-teal uppercase">A little extra</p>
    <h2 id="cart-ideas" className="mt-1 font-editorial text-3xl font-semibold">Complete your basket</h2>
    <p className="mt-2 text-sm">Ideas from your shopping list, what’s in your cart and your preferences.</p>
    {nearby.length > 0 && <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {nearby.map((item) => <div key={item.id} className="min-w-0 rounded-2xl border border-forest/15 bg-cream p-3">
        <p className="text-sm font-extrabold wrap-anywhere">{item.name}</p>
        <p className="mt-1 text-sm">{money(item.price)} / {item.unit}</p>
        <button type="button" aria-label={`Add ${item.name} to cart`} className={`${linkStyle} mt-1`} onClick={() => adjust(item, 1)}><Icon name="plus" size={16}/>Add to cart</button>
      </div>)}
    </div>}
    <p className="mt-4 text-sm font-bold">{nearby.length ? 'More things to look for' : 'Search ideas · not a stock guarantee'}{budgetLeft !== undefined && nearby.length === 0 && items.length > 0 ? ' · No add-ons fit the remaining budget' : ''}</p>
    <div className="mt-2 flex flex-wrap gap-2">{ideas.slice(0, 10).map((name) => <button key={name} type="button" className={`${light} max-w-full wrap-anywhere`} onClick={() => find(name)}><Icon name="search" size={16}/>{name}</button>)}</div>
  </section>
}

function EmptyBasket({ actions, tracking = false }: { actions: ShopActions; tracking?: boolean }) {
  return (
    <div className="my-6 rounded-[28px] bg-leaf/10 px-5 py-12 text-center sm:py-16">
      <Image
        src={tracking ? '/plants.webp' : '/fruits.webp'}
        alt=""
        width={230}
        height={180}
        className="mx-auto h-36 w-48 object-contain"
      />
      <h2 className="mt-5 font-editorial text-3xl font-semibold tracking-tight">
        {tracking ? 'No orders to track' : 'Your cart is empty'}
      </h2>
      <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed">
        {tracking
          ? 'Place an order from your cart to track pickup and delivery here.'
          : 'Shop nearby listings or plan your vegetables for the week.'}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button className={solid} onClick={() => actions.market()}>
          Browse the market
          <Icon name="arrow" size={16} />
        </button>
        {!tracking && (
          <button className={light} onClick={actions.planner}>
            Build a weekly basket
          </button>
        )}
      </div>
    </div>
  )
}

export function Cart({
  basket,
  items,
  area,
  loading,
  error,
  retry,
  actions,
  adjust,
  checkout,
  placing = false,
  orderError = '',
  budget,
  setBudget,
  list,
  interests,
  find,
}: {
  basket: Basket
  items: MarketItem[]
  area?: MarketLocation | null
  loading: boolean
  error: string
  retry: () => void
  actions: ShopActions
  adjust: (item: MarketItem, amount: number) => void
  checkout: (items: { id: string; qty: number }[]) => void
  placing?: boolean
  orderError?: string
  budget: string
  setBudget: (next: string) => void
  list: ShoppingLine[]
  interests: string[]
  find: (name: string) => void
}) {
  // Keep unavailable lines visible when the shopper moves to another area.
  const rows = Object.values(basket).map(({ item, qty }) => {
    const current = items.find((listing) => listing.id === item.id)
    return { item: current ?? item, qty, available: current && current.stock >= qty }
  })
  const blocked = rows.some((row) => !row.available)
  const subtotal =
    rows.reduce(
      (sum, { item, qty, available }) =>
        available ? sum + Math.round(item.price * 100) * qty : sum,
      0,
    ) / 100

  const firstGeo = rows.find((r) => r.item.point)?.item.point
  const estimatedKm =
    area?.point && firstGeo
      ? Math.max(0.5, Number(distanceKm(firstGeo, area.point).toFixed(1)))
      : 2.4

  const [deliveryQuote, setDeliveryQuote] = useState<{
    deliveryFee: number
    baseFeePart?: number
    extraCharge?: number
    pricingMode?: 'admin_fixed' | 'partner_extra'
    slabLabel: string
    distanceKm: number
  } | null>(null)
  const [adminLimitKm, setAdminLimitKm] = useState(15)

  useEffect(() => {
    if (rows.length === 0) return
    let active = true
    fetch(`/pricing?distanceKm=${estimatedKm}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active) return
        if (data?.estimate) setDeliveryQuote(data.estimate)
        if (typeof data?.adminFixedLimitKm === 'number') setAdminLimitKm(data.adminFixedLimitKm)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [estimatedKm, rows.length])

  const deliveryFee = deliveryQuote?.deliveryFee ?? 20
  const total = subtotal + (rows.length > 0 ? deliveryFee : 0)
  const difference = Number(budget) - total
  return (
    <div className={`${shell} min-h-[70svh] py-7 sm:py-12`}>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-editorial text-4xl font-semibold tracking-[-.05em] sm:text-5xl">
          Your cart
        </h1>
        <button className={linkStyle} onClick={actions.tracking}>
          <Icon name="box" size={18} />
          Track orders
        </button>
      </div>
      {rows.length === 0 ? (
        <EmptyBasket actions={actions} />
      ) : (
        <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_345px] lg:gap-10">
          <div>
            <ul
              className="divide-y divide-forest/15 border-y border-forest/15"
              aria-label="Cart items"
            >
              {rows.map(({ item, qty, available }) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-4"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    {item.image ? (
                      <Photo
                        src={item.image}
                        alt={item.name}
                        className="size-[76px] shrink-0 rounded-xl object-cover"
                      />
                    ) : (
                      <span className="grid size-[76px] shrink-0 place-items-center rounded-xl bg-leaf/15 text-teal">
                        <CategoryStamp category={item.category} />
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="font-extrabold wrap-anywhere">{item.name}</p>
                      <p className="text-sm text-forest/70 wrap-anywhere">{item.grower}</p>
                      <p className="mt-1 text-sm font-semibold">
                        {money(item.price)} / {item.unit}
                      </p>
                    </div>
                  </div>
                  <div className="ml-auto flex items-center gap-4">
                    {loading || error ? (
                      <p className="text-sm">{loading ? 'Checking stock…' : `Quantity: ${qty}`}</p>
                    ) : available ? (
                      <>
                        <Quantity item={item} qty={qty} adjust={adjust} />
                        <strong className="min-w-14 text-right">{money(item.price * qty)}</strong>
                      </>
                    ) : (
                      <>
                        <span className="text-sm font-bold">{qty} unavailable</span>
                        <button className={linkStyle} onClick={() => adjust(item, -qty)}>
                          Remove
                        </button>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            <button className={`${linkStyle} mt-3`} onClick={() => actions.market()}>
              <Icon name="arrow" className="rotate-180" size={17} />
              Continue shopping
            </button>
          </div>
          <aside className="rounded-3xl border border-forest/10 bg-white p-5 sm:p-6">
            <h2 className="font-editorial text-2xl font-semibold tracking-tight">Order summary</h2>
            <div className="my-5 space-y-2 border-y border-dashed border-forest/25 py-4 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span>Items subtotal</span>
                <strong>{money(subtotal)}</strong>
              </div>
              <div className="flex items-center justify-between gap-2 text-forest/80">
                <span>
                  Delivery ({deliveryQuote?.distanceKm ?? estimatedKm} km)
                </span>
                <strong>{money(deliveryFee)}</strong>
              </div>
              {estimatedKm > adminLimitKm ? (
                <p className="rounded-xl bg-harvest/12 p-2.5 text-xs font-semibold text-forest">
                  Distance exceeds {adminLimitKm} km: extra long-distance charges apply and are finalized by the delivery partner.
                </p>
              ) : (
                <p className="text-xs text-forest/70">
                  Standard rate fixed by Zenvego (up to {adminLimitKm} km).
                </p>
              )}
              <div className="flex items-center justify-between gap-2 pt-1 text-base font-extrabold">
                <span>{blocked ? 'Available total' : 'Total'}</span>
                <span>{money(total)}</span>
              </div>
            </div>
            <label className="text-sm font-bold">
              Spending target (₹)
              <input
                value={budget}
                onChange={(e) => setBudget(e.target.value.replace(/\D/g, ''))}
                inputMode="numeric"
                maxLength={7}
                placeholder="Optional budget"
                className={`${fieldStyle} mt-2`}
              />
            </label>
            {Number(budget) > 0 && (
              <div className="mt-2 text-sm font-semibold" aria-live="polite">
                <progress
                  max={budget}
                  value={Math.min(Number(budget), total)}
                  aria-label="Budget used"
                  className={`block h-2 w-full overflow-hidden rounded-full ${difference < 0 ? 'accent-harvest' : 'accent-teal'}`}
                />
                <p className="mt-2">
                  {money(Math.abs(difference))} {difference < 0 ? 'over budget' : 'remaining'}
                </p>
              </div>
            )}
            {error && !loading ? (
              <div className="mt-3 text-sm" role="alert">
                <p>Couldn’t confirm availability. {error}</p>
                <button onClick={retry} className={linkStyle}>
                  <Icon name="refresh" size={16} />
                  Check again
                </button>
              </div>
            ) : (
              blocked &&
              !loading && (
                <p className="mt-3 text-sm">
                  Some items are no longer available in this quantity or area. Remove them to
                  continue.
                </p>
              )
            )}
            {orderError && (
              <p role="alert" className="mt-3 rounded-xl border-l-4 border-harvest bg-cream p-3 text-sm font-bold">
                {orderError}
              </p>
            )}
            <button
              disabled={loading || !!error || blocked || placing}
              className={`${solid} mt-6 w-full`}
              onClick={() =>
                checkout(rows.map(({ item, qty }) => ({ id: item.id, qty })))
              }
            >
              {placing ? 'Placing order…' : 'Place order'}
              <Icon name="arrow" size={17} />
            </button>
            <p className="mt-3 text-center text-xs text-forest/75">
              Fresh from local growers · Pay on delivery.
            </p>
          </aside>
        </div>
      )}
      <CartSuggestions basket={basket} items={loading || error ? [] : items} list={list} interests={interests} budgetLeft={Number(budget) > 0 ? difference : undefined} adjust={adjust} find={find}/>
    </div>
  )
}

const trackingStages = ['Order placed', 'Grower confirmed', 'Out for delivery', 'Delivered'] as const

function currentStageIndex(status: OrderState): number {
  if (status === 'Delivered') return 3
  if (status === 'Picked up') return 2
  if (status === 'Accepted' || status === 'Delayed') return 1
  if (status === 'Cancelled' || status === 'Rejected') return -1
  return 0
}

export function OrderTracking({
  actions,
  orders,
  updateOrder,
  refreshOrders,
  busy = false,
}: {
  actions: ShopActions
  orders: Order[]
  updateOrder: (orderId: number, status: OrderState) => void
  refreshOrders?: () => void
  busy?: boolean
}) {
  const [current, ...previous] = orders
  const isActive =
    Boolean(current) && !['Delivered', 'Cancelled', 'Rejected'].includes(current.status)

  useEffect(() => {
    if (!refreshOrders || !isActive) return
    const timer = window.setInterval(() => refreshOrders(), 6000)
    return () => window.clearInterval(timer)
  }, [refreshOrders, isActive])

  const activeStage = current ? currentStageIndex(current.status) : -1

  return (
    <div className={`${shell} min-h-[70svh] py-7 sm:py-12`}>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-editorial text-4xl font-semibold tracking-[-.05em] sm:text-5xl">
          Order tracking
        </h1>
        {refreshOrders && (
          <button type="button" onClick={refreshOrders} className={light}>
            <Icon name="refresh" size={16} />
            Refresh live route
          </button>
        )}
      </div>
      {!current ? (
        <EmptyBasket tracking actions={actions} />
      ) : (
        <>
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_350px]">
            <section className="overflow-hidden rounded-3xl border border-forest/10 bg-white">
              <RouteMap
                moving={current.status === 'Picked up'}
                pickup={current.pickupPoint}
                dropoff={current.dropoffPoint}
                partner={current.partnerPoint}
                trail={current.trail}
              />
              <div className="border-t border-forest/10 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span>
                    Estimated arrival:{' '}
                    <strong>
                      {current.status === 'Delivered'
                        ? 'Delivered'
                        : current.status === 'Rejected'
                          ? 'Declined'
                          : current.status === 'Cancelled'
                            ? 'Cancelled'
                            : current.etaText ||
                              `${current.etaMinutes ?? (current.status === 'Picked up' ? 12 : current.status === 'Delayed' ? 35 : 24)} min`}
                    </strong>
                  </span>
                  {current.growerName && (
                    <span className="font-semibold text-teal">{current.growerName}</span>
                  )}
                </div>
                {activeStage >= 0 && (
                  <div className="mt-4 grid grid-cols-4 gap-2 text-center text-[11px] font-bold">
                    {trackingStages.map((label, idx) => {
                      const done = idx <= activeStage
                      return (
                        <div key={label} className="space-y-1.5">
                          <div
                            className={`h-1.5 rounded-full ${
                              done ? 'bg-teal' : 'bg-forest/15'
                            }`}
                          />
                          <span className={done ? 'text-forest' : 'text-forest/50'}>{label}</span>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </section>
            <aside className="rounded-3xl bg-white p-6">
              <div className="flex items-center justify-between gap-2 text-sm font-bold text-teal">
                Order #{current.id}
                <span>{money(current.total + (current.deliveryFee ?? 0))}</span>
              </div>
              <h2 aria-live="polite" className="mt-3 text-2xl font-extrabold tracking-tight">
                {current.status}
              </h2>
              <p className="mt-3 text-sm leading-relaxed wrap-anywhere">{current.items}</p>
              <div className="mt-3 space-y-1 text-xs text-forest/75">
                <p>
                  Items: {money(current.total)} · Delivery ({current.dropoffDistanceKm ?? 2.4} km):{' '}
                  {money(current.deliveryFee ?? 0)}
                </p>
                {(current.extraCharge ?? 0) > 0 && (
                  <p className="font-semibold text-harvest">
                    Includes {money(current.extraCharge ?? 0)} partner-fixed extra charge (&gt; 15 km)
                  </p>
                )}
                {current.partnerName && (
                  <p className="font-semibold text-teal">Partner: {current.partnerName}</p>
                )}
              </div>
              <p className="mt-5 flex items-center gap-2 border-t border-forest/15 pt-4 text-sm font-bold wrap-anywhere">
                <Icon name="pin" />
                {current.dropoffLabel || current.area || 'Neighbourhood delivery'}
              </p>
              {current.status === 'New order' ? (
                <button
                  disabled={busy}
                  className={`${light} mt-6 w-full`}
                  onClick={() => updateOrder(current.id, 'Cancelled')}
                >
                  Cancel order
                </button>
              ) : (
                <button className={`${linkStyle} mt-5`} onClick={() => actions.market()}>
                  Back to the market
                  <Icon name="arrow" size={17} />
                </button>
              )}
            </aside>
          </div>
          {previous.length > 0 && (
            <section className="mt-8">
              <h2 className="mb-4 font-editorial text-2xl font-semibold tracking-tight">
                Earlier orders
              </h2>
              {previous.map((order) => (
                <details key={order.id} className="border-t border-forest/15 py-3">
                  <summary className="cursor-pointer py-2 text-sm font-bold">
                    Order #{order.id} · {order.status} · {money(order.total)}
                  </summary>
                  <p className="text-sm wrap-anywhere">{order.items}</p>
                </details>
              ))}
            </section>
          )}
        </>
      )}
    </div>
  )
}
