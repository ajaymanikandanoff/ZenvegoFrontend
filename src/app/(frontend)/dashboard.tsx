'use client'

import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { approximate, categories, listingUnits } from '@/lib/local-market'
import type { MarketItem, Point } from '@/lib/local-market'
import { money } from '@/lib/market-search'
import { CustomerShop } from './customer-shop'
import { useDeviceLocation, useVoiceAssistant } from './customer-tools'
import { GrowerInventory } from './grower-inventory'
import {
  Brand,
  Icon,
  Modal,
  RoleSwitcher,
  fieldStyle,
  roles,
  shell,
  light as secondary,
  solid as primary,
} from './market-ui'
import type { Order, OrderState, PortalAccess } from './market-ui'

import { DeliveryWork } from './delivery-work'
import { SellingPoint } from './selling-point'
import { Verification } from './verification'
import { card, heading, eyebrow, title, Tabs, Metrics, SwitchPortal, split } from './operations'
const growerNav = ['Overview', 'My items', 'Orders', 'Selling point', '18+ KYC']
const deliveryNav = ['Nearby orders', 'Active route', 'Rates & payouts', '18+ KYC']
const examples: MarketItem[] = ['Tomato', 'Spinach', 'Carrot', 'Cucumber'].map((name, i) => ({
  name,
  id: 'sample-' + i,
  image: ['/tomatoes.webp', '/spinach.webp', '/carrots.webp', '/cucumbers.webp'][i],
  unit: i === 1 ? '1 bunch' : '1 kg',
  category: 'vegetables',
  stock: [15, 3, 0, 9][i],
  price: [42, 20, 65, 40][i],
  distance: null,
  grower: 'Sample garden',
}))
export function Dashboard(access: PortalAccess & { preview?: boolean }) {
  // The practice order stays in the partner portals, never in a customer's history.
  const [orders, setOrders] = useState<Order[]>([
    { id: 1042, items: 'Heirloom Tomatoes · Garden Spinach', total: 105, status: 'New order' },
  ])
  function placeOrder(items: string, total: number, area?: string) {
    setOrders((prev) => [{ id: prev[0].id + 1, items, total, area, status: 'New order' }, ...prev])
  }
  function updateOrder(status: OrderState) {
    setOrders((prev) => prev.map((item, i) => (i === 0 ? { ...item, status } : item)))
  }
  return access.role === 0 ? (
    <CustomerShop
      access={access}
      orders={orders.slice(0, -1)}
      placeOrder={placeOrder}
      updateOrder={updateOrder}
    />
  ) : (
    <PartnerDashboard key={access.role} access={access} orders={orders} updateOrder={updateOrder} />
  )
}

function PartnerDashboard({
  access,
  orders,
  updateOrder,
}: {
  access: PortalAccess & { preview?: boolean }
  orders: Order[]
  updateOrder: (state: OrderState) => void
}) {
  const grower = access.role === 1
  const nav = grower ? growerNav : deliveryNav
  const [view, setView] = useState(nav[0])
  const [practice, setPractice] = useState<Order[]>([
    { id: 1041, items: 'Carrot · Cucumber', total: 180, status: 'Accepted' },
    { id: 1040, items: 'Tomato · Spinach', total: 210, status: 'New order' },
  ])
  const [panel, setPanel] = useState<'profile' | 'produce' | null>(null)
  const [items, setItems] = useState<MarketItem[]>(access.preview ? examples : [])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)
  const assistant = useVoiceAssistant()
  const queue = [...orders, ...practice]

  useEffect(() => {
    if (!grower || access.preview) return
    const controller = new AbortController()
    setLoading(true)
    setError('')
    fetch('/market', { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.error)
        if (!controller.signal.aborted) setItems(data.items)
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message || 'Couldn’t load your listings.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [grower, refresh, access.preview])

  function close() {
    assistant.cancel()
    setPanel(null)
  }
  function select(next: string) {
    close()
    setView(next)
    window.scrollTo(0, 0)
  }
  return (
    <div className="zen-operations min-h-svh">
      <header className="border-b border-forest/10">
        <div className={`${shell} flex min-h-20 flex-wrap items-center justify-between gap-2 py-3`}>
          <button aria-label="Zenvego dashboard" onClick={() => select(nav[0])}>
            <Brand />
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <SwitchPortal />
            {access.preview ? (
              <button className={primary} onClick={() => access.openLogin()}>
                Sign in
              </button>
            ) : (
              <button className={secondary} onClick={() => setPanel('profile')}>
                <Icon name="user" size={17} />
                Profile
              </button>
            )}
          </div>
        </div>
      </header>
      <main className={`${shell} py-8 sm:py-11`}>
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className={eyebrow}>
              <Icon name={grower ? 'sprout' : 'scooter'} size={19} />
              {roles[access.role].name} · {access.preview ? 'Preview' : 'Partner'}
            </p>
            <h1 className={`${title} mt-3`}>
              {view === nav[0] ? (grower ? 'Your garden' : 'Your delivery hub') : view}
            </h1>
          </div>
          {grower && view !== '18+ KYC' && (
            <button
              className={primary}
              onClick={() => (access.preview ? access.openLogin() : setPanel('produce'))}
            >
              <Icon name="plus" size={18} />
              Add produce
            </button>
          )}
        </div>
        <Tabs items={nav} active={view} change={select} />
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-leaf/10 px-4 py-2 text-sm">
          <span>
            {access.preview
              ? 'Demo workspace · Sample data only. Sign in for partner access.'
              : 'Orders, verification and settings are previews.'}
          </span>
          <button
            className="flex min-h-11 items-center gap-2 font-bold text-teal"
            onClick={() => select('18+ KYC')}
          >
            <Icon name="lock" size={16} />
            18+ KYC requirements
            <Icon name="arrow" size={16} />
          </button>
        </div>
        {view === '18+ KYC' && <Verification delivery={!grower} />}
        {grower ? (
          <>
            {view === 'Overview' && (
              <div className="mb-6">
                <Metrics
                  values={[
                    ['Listed items', items.length, 'leaf'],
                    [
                      'Stock value',
                      money(items.reduce((sum, i) => sum + i.price * i.stock, 0)),
                      'chart',
                    ],
                    ['Low stock', items.filter((i) => i.stock > 0 && i.stock <= 3).length, 'box'],
                    [
                      'New demo orders',
                      queue.filter((o) => o.status === 'New order').length,
                      'basket',
                    ],
                  ]}
                />
              </div>
            )}
            <div className={view === 'Overview' ? split : 'space-y-5'}>
              {(view === 'Overview' || view === 'My items') && (
                <GrowerInventory
                  preview={access.preview}
                  items={items}
                  loading={loading}
                  error={error}
                  retry={() => setRefresh((n) => n + 1)}
                  update={(item) =>
                    setItems((prev) =>
                      prev.map((before) => (before.id === item.id ? item : before)),
                    )
                  }
                />
              )}
              {(view === 'Overview' || view === 'Orders') && (
                <section className={card}>
                  <h2 className={heading}>Order queue</h2>
                  <p className="mt-1 text-sm">Practice orders · {queue.length} total</p>
                  {queue.map((order) => (
                    <article
                      key={order.id}
                      className="mt-4 space-y-2 border-t border-forest/10 pt-4 text-sm"
                    >
                      <div className="flex flex-wrap justify-between gap-2 font-bold">
                        <span>
                          #{order.id} · {money(order.total)}
                        </span>
                        <span className="text-teal">{order.status}</span>
                      </div>
                      <p className="wrap-anywhere">{order.items}</p>
                      {['New order', 'Delayed'].includes(order.status) && (
                        <div className="flex flex-wrap gap-2">
                          {(['Accepted', 'Delayed', 'Rejected'] as const)
                            .filter((s) => s !== order.status)
                            .map((status) => (
                              <button
                                key={status}
                                className={status === 'Accepted' ? primary : secondary}
                                onClick={() => {
                                  if (order.id === orders[0].id) updateOrder(status)
                                  else
                                    setPractice((old) =>
                                      old.map((o) => (o.id === order.id ? { ...o, status } : o)),
                                    )
                                }}
                              >
                                {status === 'Accepted'
                                  ? 'Accept'
                                  : status === 'Delayed'
                                    ? 'Delay'
                                    : 'Reject'}
                              </button>
                            ))}
                        </div>
                      )}
                    </article>
                  ))}
                </section>
              )}
            </div>
            <div hidden={view !== 'Selling point'} className="mx-auto max-w-2xl">
              <SellingPoint />
            </div>
          </>
        ) : (
          <div hidden={view === '18+ KYC'}>
            <DeliveryWork view={view} select={select} />
          </div>
        )}
      </main>
      {panel === 'profile' && (
        <Modal title={roles[access.role].name} onClose={close}>
          <RoleSwitcher access={access} />
          <button className={`${secondary} w-full`} onClick={access.signOut}>
            <Icon name="logout" size={18} />
            Sign out
          </button>
        </Modal>
      )}
      {panel === 'produce' && (
        <Modal title="Add a market listing" onClose={close}>
          {assistant.voice && (
            <p role="status" className="mb-2 text-sm">
              {assistant.voice}
            </p>
          )}
          <ProduceForm
            listen={assistant.listen}
            onAdd={(item) => {
              setItems((prev) => [item, ...prev])
              select('My items')
              setRefresh((n) => n + 1)
            }}
            onClose={close}
          />
        </Modal>
      )}
    </div>
  )
}

function ProduceForm({
  onAdd,
  listen,
  onClose,
}: {
  onAdd: (produce: MarketItem) => void
  listen: (next: (text: string) => void) => void
  onClose: () => void
}) {
  const [name, setName] = useState('')
  const [point, setPoint] = useState<Point>()
  const { locating, locate, geoNotice } = useDeviceLocation()
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (saving) return
    if (!point) {
      setError('Share the current location at your produce pickup area.')
      return
    }
    const data = new FormData(e.currentTarget)
    const approx = approximate(point)
    data.set('latitude', String(approx.lat))
    data.set('longitude', String(approx.lng))
    setSaving(true)
    setError('')
    try {
      const file = data.get('photo')
      if (file instanceof File && file.size > 0) {
        if (file.size > 12_000_000) throw new Error('Choose a smaller photo (up to 12 MB).')
        const source = await createImageBitmap(file)
        const factor = Math.min(1, 1200 / Math.max(source.width, source.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(source.width * factor)
        canvas.height = Math.round(source.height * factor)
        const context = canvas.getContext('2d')
        if (!context) {
          source.close()
          throw new Error('Couldn’t process the photo.')
        }
        context.fillStyle = '#F9F8F3'
        context.fillRect(0, 0, canvas.width, canvas.height)
        context.drawImage(source, 0, 0, canvas.width, canvas.height)
        source.close()
        const image = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, 'image/jpeg', 0.86),
        )
        if (!image) throw new Error('Couldn’t process the photo.')
        data.set('photo', image, 'produce.jpg')
      }
      const response = await fetch('/market', { method: 'POST', body: data })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error)
      onAdd(result.item)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Couldn’t publish listing.')
    } finally {
      setSaving(false)
    }
  }
  const inputStyle = `${fieldStyle} mt-1.5 block`
  return (
    <form className="space-y-4" onSubmit={submit}>
      <label className="block text-sm font-bold">
        Listing name
        <input
          name="name"
          required
          maxLength={90}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={inputStyle}
        />
      </label>
      <button type="button" className={secondary} onClick={() => listen(setName)}>
        <Icon name="mic" /> Voice input
      </button>
      <label className="block text-sm font-bold">
        Garden or shop name
        <input name="grower" required maxLength={80} className={inputStyle} />
      </label>
      <label className="block text-sm font-bold">
        Category
        <select name="category" className={inputStyle}>
          {categories.map((category) => (
            <option key={category.value} value={category.value}>
              {category.label}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm font-bold">
          Price (₹)
          <input
            name="price"
            required
            type="number"
            min="1"
            max="100000"
            step="0.01"
            className={inputStyle}
          />
        </label>
        <label className="text-sm font-bold">
          Stock
          <input name="stock" required type="number" min="0" max="10000" className={inputStyle} />
        </label>
      </div>
      <label className="block text-sm font-bold">
        Unit
        <select name="unit" className={inputStyle}>
          {listingUnits.map((unit) => (
            <option key={unit}>{unit}</option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-bold">
        Pickup PIN code
        <input
          name="postcode"
          inputMode="numeric"
          maxLength={6}
          pattern="[1-9][0-9]{5}"
          required
          className={inputStyle}
        />
      </label>
      <button
        type="button"
        className={secondary}
        onClick={() => locate(setPoint)}
        disabled={locating}
      >
        <Icon name="navigate" size={16} />
        {locating ? 'Locating…' : point ? 'Refresh pickup location' : 'Use current pickup location'}
      </button>
      <p role="status" className="text-sm">
        {geoNotice ||
          (point
            ? 'Pickup area attached.'
            : 'Only an approximate pickup area is used for nearby search.')}
      </p>
      <label className="block text-sm font-bold">
        Listing photo (optional)
        <input
          name="photo"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="mt-1 block min-h-11 w-full pt-2"
        />
      </label>
      {error && (
        <p role="alert" className="text-sm font-bold">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={saving} className={primary}>
          {saving ? 'Publishing…' : 'Publish listing'}
        </button>
        <button type="button" onClick={onClose} className={secondary}>
          Cancel
        </button>
      </div>
    </form>
  )
}
