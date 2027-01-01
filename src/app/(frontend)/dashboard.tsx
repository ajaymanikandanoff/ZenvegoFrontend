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
  RouteMap,
  fieldStyle,
  roles,
  shell,
  light as secondary,
  solid as primary,
} from './market-ui'
import type { Order, OrderState, PortalAccess } from './market-ui'

const growerNav = [
  { label: 'Overview', icon: 'home' },
  { label: 'My items', icon: 'leaf' },
  { label: 'Orders', icon: 'box' },
] as const
const deliveryNav = [
  { label: 'Delivery', icon: 'scooter' },
  { label: 'Route map', icon: 'pin' },
  { label: 'History', icon: 'clock' },
] as const

export function Dashboard(access: PortalAccess) {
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
  access: PortalAccess
  orders: Order[]
  updateOrder: (state: OrderState) => void
}) {
  const [view, setView] = useState(0)
  const [online, setOnline] = useState(true)
  const [panel, setPanel] = useState<'profile' | 'produce' | null>(null)
  const [items, setItems] = useState<MarketItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)
  const assistant = useVoiceAssistant()
  const grower = access.role === 1
  const nav = grower ? growerNav : deliveryNav
  const current = orders[0]

  useEffect(() => {
    if (!grower) return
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
  }, [grower, refresh])

  function close() {
    assistant.cancel()
    setPanel(null)
  }
  function select(next: number) {
    close()
    setView(next)
    window.scrollTo(0, 0)
  }
  return (
    <div className="min-h-svh pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-0">
      <header className="border-b border-forest/10">
        <div
          className={`${shell} flex min-h-[72px] items-center justify-between gap-2 lg:min-h-[84px]`}
        >
          <button
            aria-label="Zenvego dashboard"
            className="flex shrink-0 items-center"
            onClick={() => select(0)}
          >
            <Brand />
          </button>
          <nav
            className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-forest/15 bg-cream pb-[env(safe-area-inset-bottom)] lg:static lg:flex lg:gap-6 lg:border-none lg:p-0"
            aria-label={`${roles[access.role].name} navigation`}
          >
            {nav.map((item, i) => (
              <button
                key={item.label}
                onClick={() => select(i)}
                aria-current={i === view ? 'page' : undefined}
                className={`flex min-h-16 flex-col items-center justify-center gap-1 border-b-[3px] text-xs font-bold lg:min-h-12 lg:flex-row lg:gap-2 lg:text-sm ${i === view ? 'border-harvest text-teal' : 'border-transparent'}`}
              >
                <Icon name={item.icon} size={19} />
                {item.label}
              </button>
            ))}
            <button
              onClick={() => setPanel('profile')}
              className="flex min-h-16 flex-col items-center justify-center gap-1 pb-0.5 text-xs font-bold lg:hidden"
            >
              <Icon name="user" size={19} />
              Profile
            </button>
          </nav>
          <div className="flex items-center gap-2">
            {!grower && (
              <button
                role="switch"
                aria-checked={online}
                onClick={() => {
                  assistant.cancel()
                  setOnline(!online)
                }}
                className="flex min-h-11 items-center gap-2 px-1.5 text-sm font-bold"
              >
                <span
                  className={`relative h-5 w-9 rounded-full ${online ? 'bg-leaf' : 'bg-forest/30'}`}
                >
                  <span
                    className={`absolute top-0.5 size-4 rounded-full bg-forest transition-[left] ${online ? 'left-[18px]' : 'left-0.5'}`}
                  />
                </span>
                {online ? 'Online' : 'Offline'}
              </button>
            )}
            <button
              onClick={() => setPanel('profile')}
              aria-label="Profile and settings"
              className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full bg-teal/10 text-sm font-bold text-teal sm:px-4"
            >
              <Icon name="user" size={19} />
              <span className="hidden sm:block">{roles[access.role].name}</span>
            </button>
          </div>
        </div>
      </header>
      <main className={`${shell} py-7 sm:py-12`}>
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-9">
          <div>
            <p className="mb-2 text-xs font-extrabold tracking-widest text-teal uppercase">
              {roles[access.role].name}
            </p>
            <h1 className="font-editorial text-[clamp(36px,4.2vw,60px)] leading-tight font-semibold tracking-[-.045em]">
              {view ? nav[view].label : grower ? 'Your garden' : 'Current delivery'}
            </h1>
          </div>
          {grower && (
            <button className={primary} onClick={() => setPanel('produce')}>
              <Icon name="plus" size={18} />
              Add produce
              <Icon name="mic" size={17} />
            </button>
          )}
        </div>
        {grower ? (
          <div
            className={`grid items-start gap-6 ${view !== 1 ? 'lg:grid-cols-[minmax(0,1fr)_330px]' : ''}`}
          >
            {view !== 1 && (
              <section className="rounded-3xl bg-forest p-6 text-cream lg:order-2">
                <p className="flex items-center gap-2 text-sm font-bold">
                  <Icon name="box" className="text-leaf" />
                  Demo order #{current.id}
                </p>
                <h2 className="mt-5 font-editorial text-3xl font-semibold tracking-tight">
                  {current.status}
                </h2>
                <p className="mt-3 text-sm leading-relaxed wrap-anywhere">{current.items}</p>
                <p className="mt-3 font-extrabold">{money(current.total)}</p>
                {['New order', 'Delayed'].includes(current.status) && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      className="min-h-11 rounded-full bg-cream px-4 text-sm font-bold text-forest"
                      onClick={() => updateOrder('Accepted')}
                    >
                      Accept
                    </button>
                    <button
                      className="min-h-11 rounded-full border border-cream/50 px-4 text-sm font-bold"
                      onClick={() => updateOrder('Rejected')}
                    >
                      Reject
                    </button>
                    {current.status !== 'Delayed' && (
                      <button
                        className="min-h-11 px-2 text-sm font-bold underline underline-offset-4"
                        onClick={() => updateOrder('Delayed')}
                      >
                        Delay
                      </button>
                    )}
                  </div>
                )}
              </section>
            )}
            {view === 2 ? (
              <OrderHistory orders={orders} />
            ) : (
              <GrowerInventory
                items={items}
                loading={loading}
                error={error}
                retry={() => setRefresh((n) => n + 1)}
                update={(item) =>
                  setItems((prev) => prev.map((before) => (before.id === item.id ? item : before)))
                }
              />
            )}
          </div>
        ) : view === 2 ? (
          <OrderHistory orders={orders.filter((item) => item.status === 'Delivered')} />
        ) : (
          <DeliveryRun
            key={current.id}
            order={current}
            online={online}
            mapFirst={view === 1}
            toggle={() => select(view ? 0 : 1)}
            assistant={assistant}
            update={updateOrder}
          />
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
              select(1)
              setRefresh((n) => n + 1)
            }}
            onClose={close}
          />
        </Modal>
      )}
    </div>
  )
}

function OrderHistory({ orders }: { orders: Order[] }) {
  return (
    <section className="min-w-0 rounded-3xl bg-white p-6">
      <h2 className="mb-3 text-xl font-extrabold">Demo activity</h2>
      {!orders.length && <p>No completed deliveries yet.</p>}
      {orders.map((item) => (
        <div
          key={item.id}
          className="flex flex-wrap items-center justify-between gap-3 border-t border-forest/15 py-4 text-sm"
        >
          <div>
            <strong>
              #{item.id} · {money(item.total)}
            </strong>
            <p className="mt-1 wrap-anywhere">{item.items}</p>
          </div>
          <strong>{item.status}</strong>
        </div>
      ))}
    </section>
  )
}

function DeliveryRun({
  order,
  online,
  assistant,
  update,
  mapFirst,
  toggle,
}: {
  order: Order
  online: boolean
  assistant: ReturnType<typeof useVoiceAssistant>
  update: (status: OrderState) => void
  mapFirst: boolean
  toggle: () => void
}) {
  const [swipe, setSwipe] = useState(0)
  const [checked, setChecked] = useState<string[]>([])
  const moving = order.status === 'Picked up'
  const canPickup = online && ['New order', 'Accepted', 'Delayed'].includes(order.status)
  const finished = order.status === 'Delivered' || order.status === 'Rejected'
  const eta = finished
    ? order.status
    : moving
      ? '12 min'
      : order.status === 'Delayed'
        ? '35 min'
        : '24 min'
  const checks = ['Confirm order number', 'Check items and quantity', 'Secure the bags']
  return (
    <div className="grid items-start gap-5 lg:grid-cols-12">
      <div className={`space-y-5 lg:col-span-5 ${mapFirst ? 'max-lg:order-2' : ''}`}>
        <section className="rounded-3xl bg-white p-5 sm:p-7">
          <p className="font-extrabold">
            Demo order #{order.id} · {order.status}
          </p>
          <p className="mt-2 text-sm wrap-anywhere">{order.items}</p>
          <div className="mt-5 border-y border-forest/10 py-4 text-sm">
            <p className="flex items-center gap-3">
              <Icon name="storefront" />
              Example pickup · 0.8 km
            </p>
            <p className="mt-3 flex items-center gap-3">
              <Icon name="pin" />
              {order.area || 'Example drop-off · 2.4 km'}
            </p>
          </div>
          <button onClick={toggle} className={`${primary} mt-5 w-full`}>
            <Icon name="navigate" size={18} />
            {mapFirst ? 'Back to delivery' : 'View route'}
          </button>
          {!moving && !finished && (
            <fieldset className="mt-5">
              <legend className="mb-1 font-bold">
                Pickup checks · {checked.length}/{checks.length}
              </legend>
              {checks.map((check) => (
                <label
                  key={check}
                  className="flex min-h-11 cursor-pointer items-center gap-3 text-sm"
                >
                  <input
                    type="checkbox"
                    className="size-5 accent-teal"
                    checked={checked.includes(check)}
                    onChange={(e) =>
                      setChecked((prev) =>
                        e.target.checked
                          ? [...prev, check]
                          : prev.filter((value) => value !== check),
                      )
                    }
                  />
                  {check}
                </label>
              ))}
            </fieldset>
          )}
        </section>
        {!finished && !moving && (
          <section className="rounded-3xl bg-white p-5">
            <div className="flex items-center gap-3">
              <button
                disabled={!canPickup}
                aria-label={assistant.listening ? 'Stop microphone' : 'Start voice assistant'}
                aria-pressed={assistant.listening}
                className="grid size-12 shrink-0 place-items-center rounded-full bg-teal text-white disabled:opacity-40"
                onClick={() =>
                  assistant.listen((text) =>
                    assistant.setVoice(
                      /^picked\s*up[.!]?$/i.test(text.trim())
                        ? 'Heard “Picked up”. Confirm below.'
                        : 'Try saying “Picked up” or use the button below.',
                    ),
                  )
                }
              >
                <Icon name="mic" />
              </button>
              <p className="text-sm" role="status">
                {assistant.voice ||
                  (canPickup
                    ? 'Say “Picked up” when you collect.'
                    : 'Go online to update delivery.')}
              </p>
            </div>
            {canPickup && (
              <button
                className={`${secondary} mt-4 w-full`}
                disabled={checked.length < checks.length}
                onClick={() => {
                  assistant.cancel()
                  update('Picked up')
                }}
              >
                {checked.length < checks.length ? 'Complete pickup checks first' : 'Mark picked up'}
              </button>
            )}
          </section>
        )}
      </div>
      <div className="space-y-5 lg:col-span-7">
        <section className="overflow-hidden rounded-3xl bg-white">
          <RouteMap moving={moving} />
          <p className="flex items-center justify-between gap-2 p-5 text-sm font-bold">
            Demo arrival estimate<strong className="text-xl">{eta}</strong>
          </p>
        </section>
        {!finished && (
          <section className="rounded-3xl bg-white p-5">
            <label htmlFor="delivery-swipe" className="font-bold">
              Swipe to mark delivered
            </label>
            <input
              id="delivery-swipe"
              type="range"
              min={0}
              max={100}
              step={1}
              value={swipe}
              disabled={!moving || !online}
              onChange={(e) => {
                const value = Number(e.target.value)
                setSwipe(value)
                if (value === 100) update('Delivered')
              }}
              onPointerUp={() => setSwipe(0)}
              className="h-11 w-full accent-teal"
            />
            <p className="text-sm">
              {!online
                ? 'Go online to update delivery.'
                : moving
                  ? 'Slide all the way right or press End to finish.'
                  : 'Mark picked up to activate the slider.'}
            </p>
          </section>
        )}
      </div>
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
