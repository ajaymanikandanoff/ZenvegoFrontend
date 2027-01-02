'use client'

import Image from 'next/image'
import { useState } from 'react'
import { categories } from '@/lib/local-market'
import type { Category, MarketItem, MarketLocation, ShoppingLine } from '@/lib/local-market'
import { allProduce, filterMarket, marketTerm, money } from '@/lib/market-search'
import type { Basket, MarketQuery } from '@/lib/market-search'
import { Icon, Modal, Photo, fieldStyle, light, linkStyle, shell, solid } from './market-ui'
import { CategoryArt, tileColors } from './storefront'
import type { ShopActions } from './storefront'

const suggestions: Record<Category, string[]> = {
  vegetables: ['Tomato', 'Brinjal', 'Drumstick', 'Carrot', 'Okra', 'Spinach'],
  fruits: ['Mango', 'Papaya', 'Guava', 'Banana', 'Pomegranate', 'Lemon'],
  plants: ['Mint', 'Tulsi', 'Curry leaf', 'Aloe vera', 'Jasmine', 'Money plant'],
  trees: ['Mango sapling', 'Neem', 'Jackfruit', 'Moringa', 'Lemon sapling', 'Coconut'],
}

type Adjust = (item: MarketItem, amount: number) => void
export function Quantity({ item, qty, adjust }: { item: MarketItem; qty: number; adjust: Adjust }) {
  return qty ? (
    <div className="inline-flex min-h-11 items-center gap-1 rounded-full border border-teal/25 bg-white font-bold text-teal">
      <button
        aria-label={`Remove one ${item.name}`}
        onClick={() => adjust(item, -1)}
        className="grid size-11 place-items-center rounded-full hover:bg-teal/5"
      >
        <Icon name="minus" size={17} />
      </button>
      <span aria-live="polite" className="min-w-4 text-center text-sm tabular-nums">
        {qty}
      </span>
      <button
        aria-label={`Add one ${item.name}`}
        onClick={() => adjust(item, 1)}
        disabled={qty >= item.stock}
        className="grid size-11 place-items-center rounded-full hover:bg-teal/5 disabled:opacity-35"
      >
        <Icon name="plus" size={17} />
      </button>
    </div>
  ) : (
    <button
      aria-label={`Add ${item.name} to cart`}
      className={solid}
      onClick={() => adjust(item, 1)}
    >
      <Icon name="plus" size={16} />
      Add
    </button>
  )
}

function distanceLabel(item: MarketItem) {
  return item.distance === null
    ? 'Same PIN code'
    : item.distance < 1
      ? 'Within 1 km'
      : `About ${Math.round(item.distance)} km away`
}

function ProductInfo({
  item,
  quantity,
  addToList,
  more,
}: {
  item: MarketItem
  quantity: React.ReactNode
  addToList: () => void
  more: () => void
}) {
  return (
    <>
      {item.image && (
        <Photo
          src={item.image}
          alt={item.name}
          className="aspect-[1.65] w-full rounded-2xl object-cover"
        />
      )}
      <div className="my-5 grid gap-2 border-b border-forest/15 pb-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p>
            <strong className="text-2xl">{money(item.price)}</strong> / {item.unit}
          </p>
          <span className="text-sm font-semibold text-teal">{item.stock} in stock</span>
        </div>
        {item.unit === '500 g' && (
          <p className="text-sm text-forest/70">{money(item.price * 2)} per kg</p>
        )}
        <button className={`${linkStyle} justify-start text-left wrap-anywhere`} onClick={more}>
          <Icon name="storefront" size={19} />
          {item.grower}
          <Icon name="arrow" size={17} />
        </button>
        <p className="flex items-center gap-2 text-sm">
          <Icon name="pin" size={18} />
          {distanceLabel(item)}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-leaf/20 px-2.5 py-0.5 font-bold text-teal">
            {item.freshnessNote || 'Picked fresh · Terrace grown'}
          </span>
          {item.growerRatingAvg ? (
            <span className="rounded-full bg-cream px-2.5 py-0.5 font-bold text-forest">
              ★ {item.growerRatingAvg} ({item.growerRatingCount})
            </span>
          ) : null}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button onClick={addToList} className={linkStyle}>
          <Icon name="list" size={18} />
          Add to my list
        </button>
        {quantity}
      </div>
    </>
  )
}

function QuickList({
  query,
  add,
  view,
}: {
  query: MarketQuery
  add: (line: ShoppingLine) => void
  view: () => void
}) {
  const names =
    query.category === 'all'
      ? Object.values(suggestions).flatMap((group) => group.slice(0, 2))
      : suggestions[query.category]
  const term = query.term.trim()
  const choices = term
    ? Array.from(
        new Set([term, ...names.filter((value) => marketTerm(value).includes(marketTerm(term)))]),
      )
    : names
  return (
    <section className="mt-7 border-t border-forest/15 pt-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <h2 className="font-editorial text-2xl font-semibold tracking-tight">Plan your shopping</h2>
        <button className={linkStyle} onClick={view}>
          View my list
          <Icon name="arrow" size={17} />
        </button>
      </div>
      <p className="mt-1 mb-4 text-sm text-forest/75">
        Add ideas to your list. These aren’t live listings.
      </p>
      <div className="flex flex-wrap gap-2">
        {choices.map((name) => (
          <button
            key={name}
            className={`${light} max-w-full text-left wrap-anywhere`}
            onClick={() => add({ name, amount: '', done: false })}
          >
            <Icon name="plus" size={16} />
            {name}
          </button>
        ))}
      </div>
    </section>
  )
}

export function MarketBrowser({
  actions,
  area,
  signedIn,
  items,
  loading,
  error,
  retry,
  query,
  setQuery,
  list,
  addLine,
  basket,
  adjust,
}: {
  actions: ShopActions
  area: MarketLocation | null
  signedIn: boolean
  items: MarketItem[]
  loading: boolean
  error: string
  retry: () => void
  query: MarketQuery
  setQuery: (query: MarketQuery) => void
  list: ShoppingLine[]
  addLine: (line: ShoppingLine) => void
  basket: Basket
  adjust: Adjust
}) {
  const [filters, setFilters] = useState(false)
  const [detail, setDetail] = useState<string>()
  const product = items.find((item) => item.id === detail)
  const results = filterMarket(items, query, list)
  const selected = categories.find((x) => x.value === query.category)
  const filtered = Boolean(
    query.term.trim() || selected || query.listOnly || query.maxPrice || query.radius < 10,
  )
  const ready = !!area && signedIn && !error && !loading
  const change = (next: Partial<MarketQuery>) => setQuery({ ...query, ...next })
  const clear = () => setQuery(allProduce)
  const quantity = (item: MarketItem) => (
    <Quantity item={item} qty={basket[item.id]?.qty ?? 0} adjust={adjust} />
  )
  const empty = !area
    ? {
        title: 'Where are you shopping?',
        description:
          'Use your location, a saved address or a six-digit PIN to find growers nearby.',
        label: 'Choose area',
        action: actions.location,
      }
    : !signedIn
      ? {
          title: 'Ready to meet your growers?',
          description: `Sign in to see what’s available near ${area.label}. You can build your shopping list without an account.`,
          label: 'Sign in',
          action: actions.account,
        }
      : error
        ? {
            title: 'Couldn’t load the market',
            description: error,
            label: 'Try again',
            action: retry,
          }
        : items.length
          ? {
              title: 'No matching listings',
              description: 'Try another search or widen your filters.',
              label: 'Clear filters',
              action: clear,
            }
          : {
              title: 'No listings in this area yet',
              description: 'Try a different area, or build a list for your next visit.',
              label: 'Change area',
              action: actions.location,
            }

  return (
    <div className={`${shell} min-h-[75svh] py-6 motion-safe:animate-reveal sm:py-10`}>
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2">
        <div>
          <button
            className="mb-2 inline-flex items-center gap-1.5 py-1 text-sm font-bold text-teal hover:underline"
            onClick={actions.home}
          >
            <Icon name="arrow" size={15} className="rotate-180" />
            Home
          </button>
          <h1 className="font-editorial text-[clamp(34px,4.4vw,64px)] leading-tight font-semibold tracking-[-.05em]">
            Neighbourhood market
          </h1>
        </div>
        {ready && (
          <button className={linkStyle} onClick={retry}>
            <Icon name="refresh" size={17} />
            Refresh listings
          </button>
        )}
      </div>
      {!filtered && <section className="relative isolate mt-5 overflow-hidden rounded-3xl bg-forest px-5 py-8 text-white sm:px-8 sm:py-12">
        <Image src="/market-produce.webp" alt="" fill unoptimized sizes="(max-width: 768px) 100vw, 90vw" className="-z-20 object-cover object-right" onError={(event) => { event.currentTarget.hidden = true }} />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-r from-forest via-forest/90 to-forest/15"/>
        <p className="text-sm font-extrabold tracking-wider text-cream uppercase">The vegetable edit</p>
        <h2 className="mt-2 max-w-sm font-editorial text-3xl leading-tight font-semibold sm:text-5xl">Start with something fresh.</h2>
        <p className="mt-2 max-w-xs text-sm font-semibold">From crisp okra to juicy tomatoes. See what growers have near your PIN.</p>
        <button type="button" className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-full bg-cream px-5 text-sm font-extrabold text-forest hover:bg-white" onClick={() => change({ category: 'vegetables' })}>
          Browse vegetables <Icon name="arrow" size={17}/>
        </button>
      </section>}
      <div className="mt-5 flex flex-wrap gap-3">
        <div className="flex min-h-[54px] min-w-36 flex-1 items-center gap-2 rounded-full border border-forest/20 bg-white pr-2 pl-4 focus-within:border-teal focus-within:ring-1 focus-within:ring-teal sm:gap-3 sm:pl-5">
          <Icon name="search" size={21} />
          <input
            value={query.term}
            maxLength={90}
            onChange={(e) => change({ term: e.target.value })}
            aria-label="Search the local market"
            placeholder="Tomato, தக்காளி or a grower"
            className="min-h-12 min-w-0 flex-1 text-base placeholder:text-forest/60 focus-visible:outline-none"
          />
          {query.term && (
            <button
              className="grid size-10 place-items-center"
              onClick={() => change({ term: '' })}
              aria-label="Clear search"
            >
              <Icon name="close" size={18} />
            </button>
          )}
          <button
            className="hidden size-11 items-center justify-center rounded-full bg-teal text-white lg:flex"
            aria-haspopup="dialog"
            aria-label="Voice search"
            onClick={actions.voice}
          >
            <Icon name="mic" />
          </button>
        </div>
        <button
          className={`${light} max-sm:w-[54px] max-sm:px-0 ${filters ? 'border-teal bg-teal/10' : ''}`}
          aria-label="Filters and sort"
          aria-expanded={filters}
          onClick={() => setFilters(!filters)}
        >
          <Icon name="filter" size={19} />
          <span className="hidden sm:inline">Filters &amp; sort</span>
        </button>
        <button
          className="hidden items-center gap-2 rounded-full border border-forest/20 px-5 text-sm font-bold text-teal hover:bg-white lg:inline-flex"
          onClick={actions.list}
        >
          <Icon name="list" size={19} />
          My list ({list.length})
        </button>
      </div>
      <section className="mt-5 border-b border-forest/15 pb-5" aria-labelledby="market-categories">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3">
          <h2 id="market-categories" className="font-editorial text-2xl font-semibold">Shop by category</h2>
          <button type="button" aria-pressed={query.category === 'all'} className={`${linkStyle} ${query.category === 'all' ? 'underline underline-offset-4' : ''}`} onClick={() => change({ category: 'all' })}>
            All categories <Icon name="arrow" size={16}/>
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4 md:gap-4" role="group" aria-label="Category filters">
          {categories.map((cat) => (
            <button key={cat.value} type="button" aria-pressed={query.category === cat.value}
              onClick={() => change({ category: cat.value })}
              className={`group relative isolate flex min-h-24 min-w-0 flex-col items-start justify-between overflow-hidden rounded-2xl border-2 p-3 text-left sm:min-h-28 sm:p-4 ${tileColors[cat.value]} ${query.category === cat.value ? 'border-teal' : 'border-transparent hover:border-teal/40'}`}>
              <span aria-hidden="true" className="absolute -right-1 -bottom-2 -z-10 h-[82%] w-[54%]"><CategoryArt category={cat.value}/></span>
              <span className="rounded-md bg-cream/95 px-1 text-sm font-extrabold sm:text-base">{cat.label}</span>
              <span className="grid size-7 place-items-center rounded-full bg-cream text-teal">
                <Icon name={query.category === cat.value ? 'check' : 'arrow'} size={15}/>
              </span>
            </button>
          ))}
        </div>
      </section>
      {filters && (
        <section className="mt-4 flex flex-wrap items-end gap-4 rounded-2xl bg-white p-4 text-sm font-bold motion-safe:animate-reveal sm:p-5">
          <label className="min-w-40 flex-1">
            Sort by
            <select
              className={`${fieldStyle} mt-2`}
              value={query.sort}
              onChange={(e) => change({ sort: e.target.value as MarketQuery['sort'] })}
            >
              <option value="nearby">{area?.point ? 'Nearest' : 'Newest'}</option>
              <option value="low">Price: low to high</option>
              <option value="high">Price: high to low</option>
              <option value="name">Name: A to Z</option>
            </select>
          </label>
          <label className="min-w-32 flex-1">
            Max price (₹)
            <input
              className={`${fieldStyle} mt-2`}
              placeholder="Any"
              inputMode="numeric"
              maxLength={6}
              value={query.maxPrice}
              onChange={(e) => change({ maxPrice: e.target.value.replace(/\D/g, '') })}
            />
          </label>
          {area?.point && (
            <label className="min-w-32 flex-1">
              Distance
              <select
                className={`${fieldStyle} mt-2`}
                value={query.radius}
                onChange={(e) => change({ radius: Number(e.target.value) })}
              >
                {[2, 5, 10].map((distance) => (
                  <option value={distance} key={distance}>
                    Within {distance} km
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="flex min-h-12 items-center gap-2">
            <input
              type="checkbox"
              checked={query.listOnly}
              disabled={!list.length && !query.listOnly}
              className="size-5 accent-teal"
              onChange={(e) => change({ listOnly: e.target.checked })}
            />
            On my list only
          </label>
          <button className={linkStyle} onClick={clear}>
            Reset
          </button>
        </section>
      )}
      <div className="my-3 flex min-h-11 flex-wrap items-center justify-between gap-x-3 text-sm font-semibold">
        <p role="status" className="min-w-0 wrap-anywhere">
          {loading
            ? 'Finding nearby listings…'
            : ready
              ? `${results.length} ${results.length === 1 ? 'listing' : 'listings'} · ${area.point ? `Within ${query.radius} km` : area.label}`
              : 'Nearby listings'}
          {query.listOnly && ' · On my list'}
          {query.maxPrice && ` · Up to ${money(Number(query.maxPrice))}`}
        </p>
        {filtered && (
          <button className={linkStyle} onClick={clear}>
            Clear filters
          </button>
        )}
      </div>
      {loading ? (
        <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
          {[1, 2, 3, 4].map((key) => (
            <div
              key={key}
              className="aspect-square rounded-2xl bg-teal/10 motion-safe:animate-pulse"
            />
          ))}
        </div>
      ) : !ready || !results.length ? (
        <div className="flex items-center justify-between gap-1 overflow-hidden rounded-3xl bg-leaf/10 p-5 sm:px-10 sm:py-7">
          <div className="max-w-lg">
            <h2 className="font-editorial text-2xl font-semibold tracking-[-.04em] sm:text-4xl">
              {empty.title}
            </h2>
            <p
              role={error ? 'alert' : undefined}
              className="mt-2 text-sm leading-relaxed sm:text-base"
            >
              {empty.description}
            </p>
            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
              <button className={solid} onClick={empty.action}>
                {empty.label}
                <Icon name="arrow" size={17} />
              </button>
              {area && !signedIn && (
                <button className={linkStyle} onClick={actions.location}>
                  Change area
                </button>
              )}
            </div>
          </div>
          <div className="relative hidden h-36 w-1/3 shrink-0 sm:block">
            <CategoryArt category={selected?.value || 'vegetables'}/>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4">
          {results.map((item) => (
            <article key={item.id} className="flex min-w-0 flex-col gap-3">
              <button
                className="group text-left"
                onClick={() => setDetail(item.id)}
                aria-haspopup="dialog"
              >
                <div className="relative mb-3 aspect-[1.15] overflow-hidden rounded-2xl bg-white">
                  {item.image ? (
                    <Photo
                      src={item.image}
                      alt={item.name}
                      className="h-full w-full object-cover motion-safe:transition-transform group-hover:scale-105"
                    />
                  ) : (
                    <span className={`absolute inset-0 ${tileColors[item.category]}`}>
                      <span className="absolute inset-x-4 top-3 bottom-8"><CategoryArt category={item.category}/></span>
                      <span className="absolute inset-x-0 bottom-0 bg-cream p-1.5 text-center text-sm font-semibold">Category illustration</span>
                    </span>
                  )}
                </div>
                <h2 className="text-lg leading-tight font-extrabold tracking-tight wrap-anywhere group-hover:text-teal">
                  {item.name}
                </h2>
                <p className="mt-1 text-sm wrap-anywhere">
                  {item.grower}
                  {item.growerRatingAvg ? (
                    <span className="ml-1.5 font-bold text-teal">
                      ★ {item.growerRatingAvg} ({item.growerRatingCount})
                    </span>
                  ) : null}
                </p>
                <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-teal">
                  <Icon name="pin" size={14} />
                  {distanceLabel(item)}
                </p>
                <p className="mt-1 text-[11px] font-semibold text-forest/70">
                  {item.freshnessNote || 'Picked fresh · Terrace grown'}
                </p>
              </button>
              <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm">
                  <strong className="text-lg">{money(item.price)}</strong> / {item.unit}
                </p>
                {quantity(item)}
              </div>
            </article>
          ))}
        </div>
      )}
      {!loading && !results.length && <QuickList query={query} add={addLine} view={actions.list} />}
      {product && (
        <Modal title={product.name} onClose={() => setDetail(undefined)}>
          <ProductInfo
            item={product}
            quantity={quantity(product)}
            addToList={() => {
              setDetail(undefined)
              addLine({ name: product.name, amount: product.unit, done: false })
            }}
            more={() => {
              setDetail(undefined)
              setQuery({ ...allProduce, term: product.grower })
            }}
          />
        </Modal>
      )}
    </div>
  )
}
