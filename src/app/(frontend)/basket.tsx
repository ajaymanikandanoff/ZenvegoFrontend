'use client'

import { useState } from 'react'
import { Fare, card, heading, split, title, useRates } from './operations'
import { trips } from '@/lib/trips'
import { TripMap, useRoad, useClock } from './street-map'
import Image from 'next/image'
import type { MarketItem, ShoppingLine } from '@/lib/local-market'
import { marketTerm, money } from '@/lib/market-search'
import type { Basket } from '@/lib/market-search'
import { CategoryStamp } from './customer-tools'
import { Quantity } from './market-browser'
import { Icon, Photo, fieldStyle, light, linkStyle, shell, solid } from './market-ui'
import type { Order, OrderState } from './market-ui'
import type { ShopActions } from './storefront'

const pairings = [
  { match: ['tomato', 'onion'], names: ['Coriander', 'Green chilli', 'Ginger', 'Lemon'] },
  {
    match: ['spinach', 'greens', 'okra', 'brinjal'],
    names: ['Tomato', 'Onion', 'Garlic', 'Lemon'],
  },
  {
    match: ['mango', 'banana', 'papaya', 'guava', 'apple'],
    names: ['Mint', 'Lemon', 'Cucumber', 'Pomegranate'],
  },
  { match: ['carrot', 'cucumber', 'beetroot'], names: ['Lemon', 'Coriander', 'Coconut', 'Tomato'] },
]
const interestPicks: Record<string, string[]> = {
  Vegetables: ['Carrot', 'Okra', 'Tomato'],
  Fruits: ['Banana', 'Mango', 'Guava'],
  Herbs: ['Mint', 'Coriander', 'Curry leaf'],
  Plants: ['Tulsi', 'Mint plant'],
  'Budget picks': ['Potato', 'Onion', 'Banana'],
}

function CartSuggestions({
  basket,
  items,
  list,
  interests,
  budgetLeft,
  adjust,
  find,
}: {
  basket: Basket
  items: MarketItem[]
  list: ShoppingLine[]
  interests: string[]
  budgetLeft?: number
  adjust: (item: MarketItem, amount: number) => void
  find: (name: string) => void
}) {
  const inCart = Object.values(basket).map(({ item }) => marketTerm(item.name))
  const has = (term: string) => inCart.some((name) => name.includes(marketTerm(term)))
  const wish = list.filter((line) => !line.done && line.name.trim() && !has(line.name))
  const paired = pairings.filter((group) => group.match.some(has)).flatMap((group) => group.names)
  const ideas = [
    ...new Set([
      ...wish.map((line) => line.name),
      ...paired,
      ...interests.flatMap((interest) => interestPicks[interest] ?? []),
      'Tomato',
      'Onion',
      'Lemon',
      'Coriander',
      'Banana',
      'Cucumber',
    ]),
  ].filter((name) => !has(name))
  const score = (name: string) => {
    const term = marketTerm(name)
    const index = ideas.findIndex((idea) => term.includes(marketTerm(idea)))
    return index < 0 ? ideas.length : index
  }
  const nearby = items
    .filter(
      (item) =>
        item.stock > 0 &&
        !basket[item.id] &&
        (budgetLeft === undefined || item.price <= budgetLeft),
    )
    .sort(
      (a, b) =>
        score(a.name) - score(b.name) ||
        (interests.includes('Budget picks')
          ? a.price - b.price
          : (a.distance ?? 0) - (b.distance ?? 0)),
    )
    .slice(0, 8)
  return (
    <section
      aria-labelledby="cart-ideas"
      className="mt-8 rounded-3xl border border-forest/15 bg-white p-5 sm:p-7"
    >
      <p className="text-sm font-extrabold tracking-wider text-teal uppercase">A little extra</p>
      <h2 id="cart-ideas" className="mt-1 font-editorial text-3xl font-semibold">
        Complete your basket
      </h2>
      <p className="mt-2 text-sm">
        Ideas from your shopping list, what’s in your cart and your preferences.
      </p>
      {nearby.length > 0 && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {nearby.map((item) => (
            <div key={item.id} className="min-w-0 rounded-2xl border border-forest/15 bg-cream p-3">
              <p className="text-sm font-extrabold wrap-anywhere">{item.name}</p>
              <p className="mt-1 text-sm">
                {money(item.price)} / {item.unit}
              </p>
              <button
                type="button"
                aria-label={`Add ${item.name} to cart`}
                className={`${linkStyle} mt-1`}
                onClick={() => adjust(item, 1)}
              >
                <Icon name="plus" size={16} />
                Add to cart
              </button>
            </div>
          ))}
        </div>
      )}
      <p className="mt-4 text-sm font-bold">
        {nearby.length ? 'More things to look for' : 'Search ideas · not a stock guarantee'}
        {budgetLeft !== undefined && nearby.length === 0 && items.length > 0
          ? ' · No add-ons fit the remaining budget'
          : ''}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {ideas.slice(0, 10).map((name) => (
          <button
            key={name}
            type="button"
            className={`${light} max-w-full wrap-anywhere`}
            onClick={() => find(name)}
          >
            <Icon name="search" size={16} />
            {name}
          </button>
        ))}
      </div>
    </section>
  )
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
          ? 'Place a demo order from your cart to try tracking. No payment or delivery will be booked.'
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
  loading,
  error,
  retry,
  actions,
  adjust,
  checkout,
  budget,
  setBudget,
  list,
  interests,
  find,
}: {
  basket: Basket
  items: MarketItem[]
  loading: boolean
  error: string
  retry: () => void
  actions: ShopActions
  adjust: (item: MarketItem, amount: number) => void
  checkout: (summary: string, total: number) => void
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
  const total =
    rows.reduce(
      (sum, { item, qty, available }) =>
        available ? sum + Math.round(item.price * 100) * qty : sum,
      0,
    ) / 100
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
            <div className="my-5 flex items-center justify-between gap-2 border-y border-dashed border-forest/25 py-4 font-extrabold">
              <span>{blocked ? 'Available items' : 'Total'}</span>
              <span>{money(total)}</span>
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
            <button
              disabled={loading || !!error || blocked}
              className={`${solid} mt-6 w-full`}
              onClick={() =>
                checkout(rows.map(({ item, qty }) => `${item.name} × ${qty}`).join(' · '), total)
              }
            >
              Place demo order
              <Icon name="arrow" size={17} />
            </button>
            <p className="mt-3 text-center text-xs text-forest/75">
              Demo only. No payment or delivery.
            </p>
          </aside>
        </div>
      )}
      <CartSuggestions
        basket={basket}
        items={loading || error ? [] : items}
        list={list}
        interests={interests}
        budgetLeft={Number(budget) > 0 ? difference : undefined}
        adjust={adjust}
        find={find}
      />
    </div>
  )
}

const nextDemoStep: Partial<Record<OrderState, OrderState>> = {
  'New order': 'Accepted',
  Delayed: 'Accepted',
  Accepted: 'Picked up',
  'Picked up': 'Delivered',
}

export function OrderTracking({
  actions,
  orders,
  updateOrder,
}: {
  actions: ShopActions
  orders: Order[]
  updateOrder: (status: OrderState) => void
}) {
  const [sample, setSample] = useState<OrderState>('Picked up')
  const [latest, ...previous] = orders
  const current = latest ?? {
    id: 1042,
    status: sample,
    items: 'Tomatoes · Spinach · Carrots',
    total: 165,
  }
  const next = nextDemoStep[current.status]
  return (
    <div className={`${shell} min-h-[70svh] py-7 sm:py-12`}>
      <button className={linkStyle} onClick={actions.cart}>
        <Icon name="arrow" className="rotate-180" size={16} />
        Back to cart
      </button>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
        <h1 className={title}>Order tracking</h1>
        <p className="text-sm font-semibold text-teal">
          {latest ? 'Demo order' : 'No orders yet · Sample delivery'} #{current.id}
        </p>
      </div>
      <TrackingDetails key={current.id} order={current} />
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm">
          Chennai sample route with simulated rider movement and ETA. No live dispatch or payment.
        </p>
        {next ? (
          <button className={light} onClick={() => (latest ? updateOrder(next) : setSample(next))}>
            Preview: {stages[states.indexOf(next)]}
            <Icon name="arrow" size={16} />
          </button>
        ) : !latest ? (
          <button className={light} onClick={() => setSample('New order')}>
            Replay delivery
          </button>
        ) : (
          <button className={light} onClick={() => actions.market()}>
            Back to market
          </button>
        )}
      </div>
      {previous.map((order) => (
        <details key={order.id} className="mt-5 border-t border-forest/15 py-3">
          <summary className="cursor-pointer py-2 font-bold">
            #{order.id} · {order.status} · {money(order.total)}
          </summary>
          {order.items}
        </details>
      ))}
    </div>
  )
}
const states: OrderState[] = ['New order', 'Accepted', 'Picked up', 'Delivered']
const stages = ['Order placed', 'Grower confirmed', 'Out for delivery', 'Delivered']
function TrackingDetails({ order }: { order: Order }) {
  const [index, setIndex] = useState(0)
  const trip = trips[index],
    road = useRoad(trip),
    elapsed = useClock(`${order.status}-${index}`),
    { rates } = useRates()
  const stage = Math.max(states.indexOf(order.status), 0)
  const seconds = Math.max(
    0,
    road.minutes * 60 + (stage === 0 ? 900 : stage === 1 ? 480 : 0) - elapsed,
  )
  const fraction =
    stage === 3 ? 1 : stage === 2 ? Math.min(0.97, 0.12 + elapsed / (road.minutes * 60)) : 0.04
  return (
    <div className={split}>
      <div className="space-y-5">
        <TripMap trip={trip} road={road} fraction={fraction} />
        <div className={card}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className={heading}>Delivery charges</h2>
            <select
              aria-label="Sample route"
              className={`${fieldStyle} sm:max-w-56`}
              value={index}
              onChange={(e) => setIndex(Number(e.target.value))}
            >
              {trips.map((t, i) => (
                <option value={i} key={t.id}>
                  {t.from} → {t.to}
                </option>
              ))}
            </select>
          </div>
          <Fare rates={rates} km={road.km} />
        </div>
      </div>
      <aside className="space-y-5">
        <section className="overflow-hidden rounded-3xl border border-forest/10 bg-white">
          <div className="bg-forest p-6 text-cream">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Icon name="clock" size={18} className="text-leaf" />{' '}
              {stage === 3 ? 'Delivery complete' : 'Estimated arrival · demo'}
            </p>
            <h2 className="mt-3 font-editorial text-4xl font-semibold tabular-nums">
              {stage === 3
                ? 'Delivered'
                : seconds
                  ? `${Math.floor(seconds / 60)} min ${String(seconds % 60).padStart(2, '0')} sec`
                  : 'Due now'}
            </h2>
            <p className="mt-2 text-sm wrap-anywhere">
              {order.items} · {money(order.total)}
            </p>
            {order.area && <p className="mt-1 text-sm wrap-anywhere">{order.area}</p>}
          </div>
          <ol className="p-6">
            {stages.map((name, i) => (
              <li
                key={name}
                aria-current={i === stage ? 'step' : undefined}
                className={`relative flex items-center gap-4 font-bold ${i > stage ? 'text-forest/55' : ''} ${i ? 'mt-6' : ''}`}
              >
                {i > 0 && (
                  <span
                    className={`absolute -top-6 left-[15px] h-6 w-0.5 ${i <= stage ? 'bg-teal' : 'bg-forest/15'}`}
                  />
                )}
                <span
                  className={`grid size-8 place-items-center rounded-full ${i <= stage ? 'bg-teal text-white' : 'bg-forest/10'} ${i === stage ? 'ring-4 ring-leaf/30' : ''}`}
                >
                  {i < stage || stage === 3 ? <Icon name="check" size={17} /> : i + 1}
                </span>
                {name}
              </li>
            ))}
          </ol>
        </section>
        <div className={`${card} flex items-center gap-4`}>
          <span className="grid size-14 place-items-center rounded-full bg-leaf/15 text-teal">
            <Icon name="scooter" size={26} />
          </span>
          <div>
            <p className="text-sm">Delivery partner · demo</p>
            <strong className="text-lg">{trip.rider}</strong>
            <p className="text-sm">
              {stage === 3 ? 'Trip complete' : stage === 2 ? 'On the way' : 'Awaiting pickup'}
            </p>
          </div>
        </div>
      </aside>
    </div>
  )
}
