'use client'

import { useState } from 'react'
import type { FormEvent } from 'react'
import type { MarketItem } from '@/lib/local-market'
import { money } from '@/lib/market-search'
import { Icon, Modal, Photo, fieldStyle, linkStyle, solid } from './market-ui'

function EditStock({ item, onSave }: { item: MarketItem; onSave: (item: MarketItem) => void }) {
  const [stock, setStock] = useState(String(item.stock))
  const [freshnessNote, setFreshnessNote] = useState(item.freshnessNote ?? 'Picked fresh · Terrace grown')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (pending) return
    const price = Number(new FormData(e.currentTarget).get('price'))
    setPending(true)
    setError('')
    try {
      const response = await fetch('/market', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id, price, stock: Number(stock), freshnessNote }),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error)
      onSave(body.item)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update your listing.')
    } finally {
      setPending(false)
    }
  }
  return (
    <form onSubmit={save} className="space-y-4">
      <div>
        <label className="block text-sm font-bold">
          Price per {item.unit} (₹)
          <input
            name="price"
            type="number"
            min="1"
            max="100000"
            step="0.01"
            required
            defaultValue={item.price}
            className={`${fieldStyle} mt-2`}
          />
        </label>
      </div>
      <div>
        <label className="block text-sm font-bold">
          Units available
          <input
            type="number"
            min="0"
            max="10000"
            step="1"
            required
            value={stock}
            onChange={(e) => setStock(e.target.value)}
            className={`${fieldStyle} mt-2`}
          />
        </label>
        <button type="button" className={linkStyle} onClick={() => setStock('0')}>
          Mark sold out
        </button>
      </div>
      <label className="block text-sm font-bold">
        Harvest / Freshness Stamp
        <input
          type="text"
          maxLength={90}
          value={freshnessNote}
          onChange={(e) => setFreshnessNote(e.target.value)}
          placeholder="e.g. Picked Today 6 AM · Chemical-Free Terrace"
          className={`${fieldStyle} mt-2`}
        />
      </label>
      <p className="text-sm">Sold-out items are hidden from the market until you restock them.</p>
      {error && (
        <p className="text-sm font-bold" role="alert">
          {error}
        </p>
      )}
      <button className={`${solid} w-full`} disabled={pending}>
        {pending ? 'Updating…' : 'Save changes'}
      </button>
    </form>
  )
}

export function GrowerInventory({
  items,
  loading,
  error,
  retry,
  update,
}: {
  items: MarketItem[]
  loading: boolean
  error: string
  retry: () => void
  update: (item: MarketItem) => void
}) {
  const [editing, setEditing] = useState<MarketItem>()
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('All')
  const [notice, setNotice] = useState('')
  const low = items.filter((item) => item.stock > 0 && item.stock <= 3)
  const soldOut = items.filter((item) => !item.stock)
  const filters = { All: items, 'Low stock': low, 'Sold out': soldOut }
  const matching = filters[filter as keyof typeof filters].filter((item) =>
    `${item.name} ${item.category}`.toLowerCase().includes(search.trim().toLowerCase()),
  )
  return (
    <section className="min-w-0 rounded-3xl border border-forest/10 bg-white p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-editorial text-3xl font-semibold tracking-tight">Inventory</h2>
        <button disabled={loading} className={linkStyle} onClick={retry}>
          <Icon name="refresh" size={16} />
          Refresh
        </button>
      </div>
      {loading ? (
        <p role="status" className="text-sm">
          Checking stock…
        </p>
      ) : error ? (
        <p role="alert" className="text-sm">
          {error}
        </p>
      ) : !items.length ? (
        <p className="my-4 text-sm leading-relaxed">
          No listings yet. Add produce to appear in nearby searches.
        </p>
      ) : (
        <>
          <div className="my-4 flex flex-wrap gap-4 border-y border-forest/15 py-4 text-sm">
            <span>
              <strong>{items.length - soldOut.length}</strong> in stock
            </span>
            <span>
              <strong>
                {money(items.reduce((sum, item) => sum + item.price * item.stock, 0))}
              </strong>{' '}
              stock value
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div role="group" aria-label="Filter stock" className="flex flex-wrap gap-x-4">
              {Object.entries(filters).map(([label, options]) => (
                <button
                  key={label}
                  onClick={() => setFilter(label)}
                  aria-pressed={label === filter}
                  className={`min-h-11 border-b-2 text-sm font-bold ${label === filter ? 'border-harvest text-teal' : 'border-transparent'}`}
                >
                  {label} ({options.length})
                </button>
              ))}
            </div>
            <input
              className={`${fieldStyle} sm:max-w-60`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search inventory"
              aria-label="Search inventory"
            />
          </div>
          <p role="status" className="mt-3 text-sm font-bold text-teal">
            {notice}
          </p>
          {matching.length ? (
            <ul className="mt-2 divide-y divide-forest/15">
              {matching.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-4">
                  {item.image ? (
                    <Photo
                      src={item.image}
                      alt={item.name}
                      className="size-14 rounded-xl object-cover"
                    />
                  ) : (
                    <span className="grid size-14 place-items-center rounded-xl bg-teal/10 text-teal">
                      <Icon name="leaf" />
                    </span>
                  )}
                  <div className="min-w-32 flex-1">
                    <p className="font-bold wrap-anywhere">{item.name}</p>
                    <p className="text-sm">
                      {money(item.price)} / {item.unit}
                    </p>
                  </div>
                  <strong
                    className={`rounded-lg px-2.5 py-1.5 text-xs ${item.stock > 3 ? 'bg-leaf/15' : 'bg-harvest/15'}`}
                  >
                    {item.stock ? `${item.stock} left` : 'Sold out'}
                  </strong>
                  <button
                    className={`${linkStyle} ml-auto`}
                    aria-label={`Edit ${item.name} stock and price`}
                    onClick={() => {
                      setNotice('')
                      setEditing(item)
                    }}
                  >
                    <Icon name="edit" size={16} />
                    Edit
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-4 text-sm">No items match these filters.</p>
          )}
        </>
      )}
      {editing && (
        <Modal title={editing.name} onClose={() => setEditing(undefined)}>
          <EditStock
            item={editing}
            onSave={(item) => {
              update(item)
              setNotice(`${item.name} updated.`)
              setEditing(undefined)
            }}
          />
        </Modal>
      )}
    </section>
  )
}
