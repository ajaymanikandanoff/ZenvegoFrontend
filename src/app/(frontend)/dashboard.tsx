'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { addressProofTypes, approximate, calculateAge, categories, listingUnits } from '@/lib/local-market'
import type { MarketItem, MarketLocation, Point } from '@/lib/local-market'
import { money } from '@/lib/market-search'
import { CustomerShop } from './customer-shop'
import { useDeviceLocation, useVoiceAssistant } from './customer-tools'
import { GrowerInventory } from './grower-inventory'
import { LiveDeliveryMap } from './live-map'
import {
  Brand,
  Icon,
  Modal,
  RoleSwitcher,
  RouteMap,
  fieldStyle,
  linkStyle,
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
  { label: 'KYC & Docs', icon: 'lock' },
] as const
const deliveryNav = [
  { label: 'Nearby', icon: 'scooter' },
  { label: 'Route map', icon: 'pin' },
  { label: 'Earnings', icon: 'clock' },
  { label: 'KYC & DL', icon: 'lock' },
] as const

type PartnerProfile = {
  id: string
  name: string
  email: string
  phone: string
  businessName: string
  vehicleType: string
  vehicleNumber: string
  locationAddress: string
  postcode: string
  point?: Point
  locationEnabled: boolean
  operatingHours?: string
  harvestNotes?: string
  dateOfBirth?: string
  age?: number | null
  aadhaarMasked?: string
  aadhaarPhone?: string
  addressProofType?: string
  drivingLicenceNumber?: string
  drivingLicenceExpiry?: string
  aadhaarDocUrl?: string
  addressProofDocUrl?: string
  drivingLicenceDocUrl?: string
  kycStatus?: 'pending' | 'verified' | 'rejected'
  kycNotes?: string
  kycComplete?: boolean
  dlExpiryStatus?: {
    status: 'missing' | 'expired' | 'expiring_7d' | 'expiring_30d' | 'valid'
    daysLeft: number | null
  }
}

type RatingSummary = {
  avg: number | null
  count: number
  comments?: { author: string; rating: number; comment: string; createdAt: string }[]
}

export function Dashboard(access: PortalAccess) {
  const [orders, setOrders] = useState<Order[]>([])
  const [online, setOnline] = useState(true)
  const [locationEnabled, setLocationEnabled] = useState(false)
  const [partnerPoint, setPartnerPoint] = useState<Point | null>(null)
  const [partnerLocationLabel, setPartnerLocationLabel] = useState('')
  const [maxRangeKm, setMaxRangeKm] = useState(50)
  const [adminFixedLimitKm, setAdminFixedLimitKm] = useState(15)
  const [extraBaseFee, setExtraBaseFee] = useState(60)
  const [extraPerKm, setExtraPerKm] = useState(18)
  const [activeDelivery, setActiveDelivery] = useState<Order | null>(null)
  const [availableDeliveries, setAvailableDeliveries] = useState<Order[]>([])
  const [deliveryHistory, setDeliveryHistory] = useState<Order[]>([])
  const [totalEarnings, setTotalEarnings] = useState(0)
  const [partnerProfile, setPartnerProfile] = useState<PartnerProfile | null>(null)
  const [orderBusy, setOrderBusy] = useState(false)
  const [orderError, setOrderError] = useState('')
  const [inventoryRefresh, setInventoryRefresh] = useState(0)
  const [growerRating, setGrowerRating] = useState<RatingSummary | null>(null)
  const [partnerRating, setPartnerRating] = useState<RatingSummary | null>(null)
  const [dlExpiryStatus, setDlExpiryStatus] = useState<PartnerProfile['dlExpiryStatus'] | null>(null)

  const loadOrders = useCallback(async (portalRole: 'customer' | 'grower', signal?: AbortSignal) => {
    try {
      const response = await fetch(`/orders?role=${portalRole}`, { signal, cache: 'no-store' })
      if (!response.ok) return
      const body = await response.json()
      if (!signal?.aborted) {
        if (Array.isArray(body.orders)) setOrders(body.orders)
        if (body.ratingSummary) setGrowerRating(body.ratingSummary)
      }
    } catch {
      // Ignore aborted or guest fetches
    }
  }, [])

  const loadPartnerProfile = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch('/partner', { signal, cache: 'no-store' })
      if (!response.ok) return
      const body = (await response.json()) as PartnerProfile
      if (!signal?.aborted) setPartnerProfile(body)
    } catch {
      // Ignore
    }
  }, [])

  const loadDeliveryQueue = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch('/deliveries', { signal, cache: 'no-store' })
      if (!response.ok) return
      const body = await response.json()
      if (signal?.aborted) return
      setOnline(Boolean(body.online))
      setLocationEnabled(Boolean(body.locationEnabled))
      setPartnerPoint(body.partnerPoint ?? null)
      setPartnerLocationLabel(String(body.locationLabel ?? ''))
      setMaxRangeKm(Number(body.maxRangeKm ?? 50))
      setAdminFixedLimitKm(Number(body.adminFixedLimitKm ?? 15))
      setExtraBaseFee(Number(body.extraBaseFee ?? 60))
      setExtraPerKm(Number(body.extraPerKm ?? 18))
      setActiveDelivery(body.active ?? null)
      setAvailableDeliveries(Array.isArray(body.available) ? body.available : [])
      setDeliveryHistory(Array.isArray(body.history) ? body.history : [])
      setTotalEarnings(Number(body.totalEarnings ?? 0))
      if (body.dlExpiryStatus) setDlExpiryStatus(body.dlExpiryStatus)
      if (body.ratingSummary) setPartnerRating(body.ratingSummary)
    } catch {
      // Ignore aborted fetches
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    if (access.role === 0 && access.allowed.includes(0)) {
      void loadOrders('customer', controller.signal)
    } else if (access.role === 1 && access.allowed.includes(1)) {
      void loadOrders('grower', controller.signal)
      void loadPartnerProfile(controller.signal)
    } else if (access.role === 2 && access.allowed.includes(2)) {
      void loadDeliveryQueue(controller.signal)
      void loadPartnerProfile(controller.signal)
    }
    return () => controller.abort()
  }, [access.role, access.allowed, loadOrders, loadDeliveryQueue, loadPartnerProfile])

  // Real-time background polling for live tracking & nearby delivery sync
  useEffect(() => {
    if (access.role === 0 && access.allowed.includes(0)) {
      const hasActive = orders.some((o) => !['Delivered', 'Rejected', 'Cancelled'].includes(o.status))
      if (!hasActive) return
      const id = setInterval(() => void loadOrders('customer'), 5000)
      return () => clearInterval(id)
    }
    if (access.role === 1 && access.allowed.includes(1)) {
      const id = setInterval(() => void loadOrders('grower'), 8000)
      return () => clearInterval(id)
    }
    if (access.role === 2 && access.allowed.includes(2) && online) {
      const id = setInterval(() => void loadDeliveryQueue(), 6000)
      return () => clearInterval(id)
    }
  }, [access.role, access.allowed, orders, online, loadOrders, loadDeliveryQueue])

  async function placeOrder(items: { id: string; qty: number }[], area: MarketLocation | null) {
    if (orderBusy) return false
    setOrderBusy(true)
    setOrderError('')
    try {
      const response = await fetch('/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items,
          locationLabel: area?.label,
          postcode: area?.postcode,
          point: area?.point ? approximate(area.point) : undefined,
        }),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error)
      const created: Order[] = Array.isArray(body.orders) ? body.orders : []
      setOrders((prev) => [...created, ...prev])
      return true
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : 'Couldn’t place your order.')
      return false
    } finally {
      setOrderBusy(false)
    }
  }

  async function updateOrder(
    orderId: number,
    status: OrderState,
    extra?: { deliveryOtp?: string; proofPhoto?: File | null },
  ) {
    if (orderBusy) return
    setOrderBusy(true)
    setOrderError('')
    try {
      const endpoint = access.role === 2 ? '/deliveries' : '/orders'
      let response: Response
      if (access.role === 2 && extra?.proofPhoto) {
        const form = new FormData()
        form.set('orderId', String(orderId))
        form.set('status', status)
        if (extra.deliveryOtp) form.set('deliveryOtp', extra.deliveryOtp)
        form.set('proofPhoto', extra.proofPhoto)
        response = await fetch(endpoint, { method: 'PATCH', body: form })
      } else {
        response = await fetch(endpoint, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderId,
            status,
            ...(extra?.deliveryOtp ? { deliveryOtp: extra.deliveryOtp } : {}),
            ...(access.role === 2 && partnerPoint ? { point: partnerPoint } : {}),
          }),
        })
      }
      const body = await response.json()
      if (!response.ok) throw new Error(body.error)
      if (access.role === 2) {
        await loadDeliveryQueue()
      } else {
        setOrders((prev) => prev.map((item) => (item.id === orderId ? body.order : item)))
        if (status === 'Rejected' || status === 'Cancelled') {
          setInventoryRefresh((n) => n + 1)
        }
      }
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : 'Couldn’t update this order.')
    } finally {
      setOrderBusy(false)
    }
  }

  async function toggleOnline() {
    if (orderBusy) return
    setOrderBusy(true)
    setOrderError('')
    try {
      const response = await fetch('/deliveries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'toggle-online', online: !online }),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error)
      setOnline(Boolean(body.online))
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : 'Couldn’t update availability.')
    } finally {
      setOrderBusy(false)
    }
  }

  async function updateDeliveryLocation(point: Point | null, enabled: boolean, label?: string) {
    setOrderBusy(true)
    setOrderError('')
    try {
      const response = await fetch('/deliveries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update-location',
          locationEnabled: enabled,
          point,
          locationLabel: label,
        }),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error)
      await loadDeliveryQueue()
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : 'Couldn’t update your location.')
    } finally {
      setOrderBusy(false)
    }
  }

  async function claimDelivery(orderId: number, customExtraCharge?: number) {
    if (orderBusy) return
    setOrderBusy(true)
    setOrderError('')
    try {
      const response = await fetch('/deliveries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'claim', orderId, customExtraCharge }),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error)
      await loadDeliveryQueue()
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : 'Couldn’t accept this delivery.')
    } finally {
      setOrderBusy(false)
    }
  }

  async function saveExtraRates(nextBase: number, nextPerKm: number) {
    if (orderBusy) return
    setOrderBusy(true)
    setOrderError('')
    try {
      const response = await fetch('/deliveries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'update-extra-rates', extraBaseFee: nextBase, extraPerKm: nextPerKm }),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error)
      await loadDeliveryQueue()
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : 'Couldn’t save your >15 km rates.')
    } finally {
      setOrderBusy(false)
    }
  }

  return access.role === 0 ? (
    <CustomerShop
      access={access}
      orders={orders}
      placeOrder={placeOrder}
      updateOrder={updateOrder}
      refreshOrders={() => void loadOrders('customer')}
      orderBusy={orderBusy}
      orderError={orderError}
    />
  ) : (
    <PartnerDashboard
      key={access.role}
      access={access}
      orders={orders}
      online={online}
      locationEnabled={locationEnabled}
      partnerPoint={partnerPoint}
      partnerLocationLabel={partnerLocationLabel}
      maxRangeKm={maxRangeKm}
      adminFixedLimitKm={adminFixedLimitKm}
      extraBaseFee={extraBaseFee}
      extraPerKm={extraPerKm}
      partnerProfile={partnerProfile}
      onProfileUpdated={(next) => setPartnerProfile(next)}
      activeDelivery={activeDelivery}
      availableDeliveries={availableDeliveries}
      deliveryHistory={deliveryHistory}
      totalEarnings={totalEarnings}
      orderBusy={orderBusy}
      orderError={orderError}
      externalRefresh={inventoryRefresh}
      onRefresh={() =>
        access.role === 1 ? void loadOrders('grower') : void loadDeliveryQueue()
      }
      onToggleOnline={toggleOnline}
      onUpdateDeliveryLocation={updateDeliveryLocation}
      onSaveExtraRates={saveExtraRates}
      onClaimDelivery={claimDelivery}
      updateOrder={updateOrder}
      growerRating={growerRating}
      partnerRating={partnerRating}
      dlExpiryStatus={dlExpiryStatus}
    />
  )
}

function PartnerDashboard({
  access,
  orders,
  online,
  locationEnabled,
  partnerPoint,
  partnerLocationLabel,
  maxRangeKm,
  adminFixedLimitKm,
  extraBaseFee,
  extraPerKm,
  partnerProfile,
  onProfileUpdated,
  activeDelivery,
  availableDeliveries,
  deliveryHistory,
  totalEarnings,
  orderBusy,
  orderError,
  externalRefresh,
  onRefresh,
  onToggleOnline,
  onUpdateDeliveryLocation,
  onSaveExtraRates,
  onClaimDelivery,
  updateOrder,
  growerRating,
  partnerRating,
  dlExpiryStatus,
}: {
  access: PortalAccess
  orders: Order[]
  online: boolean
  locationEnabled: boolean
  partnerPoint: Point | null
  partnerLocationLabel: string
  maxRangeKm: number
  adminFixedLimitKm: number
  extraBaseFee: number
  extraPerKm: number
  partnerProfile: PartnerProfile | null
  onProfileUpdated: (profile: PartnerProfile) => void
  activeDelivery: Order | null
  availableDeliveries: Order[]
  deliveryHistory: Order[]
  totalEarnings: number
  orderBusy: boolean
  orderError: string
  externalRefresh: number
  onRefresh: () => void
  onToggleOnline: () => void
  onUpdateDeliveryLocation: (point: Point | null, enabled: boolean, label?: string) => Promise<void>
  onSaveExtraRates: (extraBaseFee: number, extraPerKm: number) => Promise<void>
  onClaimDelivery: (orderId: number, customExtraCharge?: number) => void
  updateOrder: (orderId: number, state: OrderState, extra?: { deliveryOtp?: string; proofPhoto?: File | null }) => void
  growerRating: RatingSummary | null
  partnerRating: RatingSummary | null
  dlExpiryStatus: PartnerProfile['dlExpiryStatus'] | null
}) {
  const [view, setView] = useState(0)
  const [panel, setPanel] = useState<'profile' | 'produce' | 'sellerLocation' | null>(null)
  const [items, setItems] = useState<MarketItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [draftBase, setDraftBase] = useState(String(extraBaseFee))
  const [draftPerKm, setDraftPerKm] = useState(String(extraPerKm))
  const [customExtras, setCustomExtras] = useState<Record<number, string>>({})
  const assistant = useVoiceAssistant()

  useEffect(() => {
    setDraftBase(String(extraBaseFee))
    setDraftPerKm(String(extraPerKm))
  }, [extraBaseFee, extraPerKm])
  const { locate, locating, geoNotice } = useDeviceLocation()
  const grower = access.role === 1
  const nav = grower ? growerNav : deliveryNav
  const current = grower
    ? (orders.find((o) => ['New order', 'Delayed'].includes(o.status)) ?? orders[0] ?? null)
    : activeDelivery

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
  }, [grower, refresh, externalRefresh])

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
            className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-forest/15 bg-cream pb-[env(safe-area-inset-bottom)] lg:static lg:flex lg:gap-6 lg:border-none lg:p-0"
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
                disabled={orderBusy}
                onClick={() => {
                  assistant.cancel()
                  onToggleOnline()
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
              <span className="hidden sm:block">
                {partnerProfile?.name || roles[access.role].name}
              </span>
            </button>
          </div>
        </div>
      </header>
      <main className={`${shell} py-7 sm:py-12`}>
        {orderError && (
          <p role="alert" className="mb-4 rounded-xl border-l-4 border-harvest bg-white p-3 text-sm font-bold">
            {orderError}
          </p>
        )}
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-9">
          <div>
            <p className="mb-2 text-xs font-extrabold tracking-widest text-teal uppercase">
              {roles[access.role].name} · zenvego.in
            </p>
            <h1 className="font-editorial text-[clamp(36px,4.2vw,60px)] leading-tight font-semibold tracking-[-.045em]">
              {view ? nav[view].label : grower ? 'Your garden' : 'Nearby deliveries'}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button className={secondary} onClick={onRefresh}>
              <Icon name="refresh" size={16} />
              Refresh
            </button>
            {grower ? (
              <>
                <button className={secondary} onClick={() => setPanel('sellerLocation')}>
                  <Icon name="pin" size={16} />
                  {partnerProfile?.point ? 'Update selling point' : 'Set selling point'}
                </button>
                <button className={primary} onClick={() => setPanel('produce')}>
                  <Icon name="plus" size={18} />
                  Add produce
                  <Icon name="mic" size={17} />
                </button>
              </>
            ) : (
              <button
                className={locationEnabled ? secondary : primary}
                disabled={locating || orderBusy}
                onClick={() =>
                  locate((pt) => {
                    void onUpdateDeliveryLocation(pt, true, 'Live GPS Location')
                  })
                }
              >
                <Icon name="navigate" size={16} />
                {locating
                  ? 'Getting GPS…'
                  : locationEnabled
                    ? 'Refresh GPS'
                    : 'Turn on GPS location'}
              </button>
            )}
          </div>
        </div>

        {grower ? (
          <div className="space-y-6">
            {/* Grower KPI & Compliance Strip */}
            <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-forest/10 bg-white p-4">
                <p className="text-xs font-extrabold text-teal uppercase">Order Revenue</p>
                <p className="mt-1 font-editorial text-2xl font-semibold">
                  {money(orders.filter((o) => o.status !== 'Rejected' && o.status !== 'Cancelled').reduce((s, o) => s + o.total, 0))}
                </p>
              </div>
              <div className="rounded-2xl border border-forest/10 bg-white p-4">
                <p className="text-xs font-extrabold text-teal uppercase">Active Orders</p>
                <p className="mt-1 font-editorial text-2xl font-semibold">
                  {orders.filter((o) => ['New order', 'Accepted', 'Delayed', 'Picked up'].includes(o.status)).length}
                </p>
              </div>
              <div className="rounded-2xl border border-forest/10 bg-white p-4">
                <p className="text-xs font-extrabold text-teal uppercase">Catalog &amp; Rating</p>
                <p className="mt-1 font-editorial text-2xl font-semibold">
                  {items.reduce((s, i) => s + i.stock, 0)} units
                </p>
                <p className="text-xs text-forest/75">
                  {growerRating?.avg ? `★ ${growerRating.avg} (${growerRating.count} reviews)` : 'No ratings yet'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => select(3)}
                className="rounded-2xl border border-forest/10 bg-white p-4 text-left hover:border-teal"
              >
                <p className="text-xs font-extrabold text-teal uppercase">18+ KYC Status</p>
                <p className="mt-1 font-editorial text-2xl font-semibold capitalize">
                  {partnerProfile?.kycStatus ?? 'pending'}
                </p>
                <p className="text-xs text-forest/70">
                  {partnerProfile?.kycComplete ? 'Aadhaar & Address on file' : 'Action needed: Upload KYC'}
                </p>
              </button>
            </section>

            {(!partnerProfile?.kycComplete || partnerProfile?.kycStatus === 'rejected') && view !== 3 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-l-4 border-harvest bg-white p-4">
                <p className="text-sm font-bold">
                  Mandatory 18+ Aadhaar &amp; Address Proof KYC is required before publishing listings.
                </p>
                <button type="button" onClick={() => select(3)} className={primary}>
                  Complete KYC &amp; Docs
                </button>
              </div>
            )}

            {view === 3 ? (
              <KycVaultPanel
                role="grower"
                profile={partnerProfile}
                onSaved={(next) => onProfileUpdated(next)}
              />
            ) : (
              <>
                {/* Seller Selling Point Location Banner */}
                <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-forest/15 bg-white p-5 sm:p-6">
                  <div className="flex items-start gap-3">
                    <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-teal/10 text-teal">
                      <Icon name="pin" size={21} />
                    </span>
                    <div>
                      <p className="text-xs font-extrabold tracking-wider text-teal uppercase">
                        Selling Point &amp; Hours ({partnerProfile?.operatingHours || '6:00 AM – 8:00 PM'})
                      </p>
                      <h2 className="mt-0.5 text-lg font-extrabold">
                        {partnerProfile?.businessName || 'Your Garden / Shop'}
                      </h2>
                      <p className="mt-1 text-sm text-forest/80">
                        {partnerProfile?.locationAddress || 'No pickup address set yet'}
                        {partnerProfile?.postcode ? ` · PIN ${partnerProfile.postcode}` : ''}
                        {partnerProfile?.point
                          ? ` · GPS (${partnerProfile.point.lat}, ${partnerProfile.point.lng})`
                          : ' · GPS not pinned'}
                      </p>
                    </div>
                  </div>
                  <button className={secondary} onClick={() => setPanel('sellerLocation')}>
                    <Icon name="edit" size={16} />
                    Edit selling location
                  </button>
                </section>

                <div
                  className={`grid items-start gap-6 ${view !== 1 ? 'lg:grid-cols-[minmax(0,1fr)_330px]' : ''}`}
                >
                  {view !== 1 && (
                    <section className="rounded-3xl bg-forest p-6 text-cream lg:order-2">
                      <p className="flex items-center gap-2 text-sm font-bold">
                        <Icon name="box" className="text-leaf" />
                        {current ? `Order #${current.id}` : 'Order queue'}
                      </p>
                      {current ? (
                        <>
                          <h2 className="mt-5 font-editorial text-3xl font-semibold tracking-tight">
                            {current.status}
                          </h2>
                          <p className="mt-3 text-sm leading-relaxed wrap-anywhere">{current.items}</p>
                          {current.dropoffLabel && (
                            <p className="mt-2 text-xs text-cream/80">{current.dropoffLabel}</p>
                          )}
                          {current.pickupOtp && (
                            <p className="mt-2 inline-block rounded-lg bg-cream/15 px-2.5 py-1 text-xs font-bold text-leaf">
                              Grower Pickup Code: {current.pickupOtp}
                            </p>
                          )}
                          <p className="mt-3 font-extrabold">{money(current.total)}</p>
                          {['New order', 'Delayed'].includes(current.status) && (
                            <div className="mt-4 flex flex-wrap gap-2">
                              <button
                                disabled={orderBusy}
                                className="min-h-11 rounded-full bg-cream px-4 text-sm font-bold text-forest"
                                onClick={() => updateOrder(current.id, 'Accepted')}
                              >
                                Accept
                              </button>
                              <button
                                disabled={orderBusy}
                                className="min-h-11 rounded-full border border-cream/50 px-4 text-sm font-bold"
                                onClick={() => updateOrder(current.id, 'Rejected')}
                              >
                                Reject
                              </button>
                              {current.status !== 'Delayed' && (
                                <button
                                  disabled={orderBusy}
                                  className="min-h-11 px-2 text-sm font-bold underline underline-offset-4"
                                  onClick={() => updateOrder(current.id, 'Delayed')}
                                >
                                  Delay
                                </button>
                              )}
                            </div>
                          )}
                        </>
                      ) : (
                        <>
                          <h2 className="mt-5 font-editorial text-3xl font-semibold tracking-tight">
                            All caught up
                          </h2>
                          <p className="mt-3 text-sm leading-relaxed">
                            Customer orders placed for your listings appear here.
                          </p>
                        </>
                      )}
                    </section>
                  )}
                  {view === 2 ? (
                    <OrderHistory orders={orders} busy={orderBusy} onAction={updateOrder} />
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
              </>
            )}
          </div>
        ) : view === 3 ? (
          <KycVaultPanel
            role="delivery"
            profile={partnerProfile}
            onSaved={(next) => onProfileUpdated(next)}
          />
        ) : view === 2 ? (
          <div className="space-y-5">
            <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-forest p-6 text-cream">
              <div>
                <p className="text-xs font-extrabold tracking-widest text-leaf uppercase">
                  Total Delivery Earnings
                </p>
                <p className="mt-1 font-editorial text-4xl font-semibold">{money(totalEarnings)}</p>
              </div>
              <div className="text-sm">
                <p>
                  Completed deliveries: <strong>{deliveryHistory.length}</strong>
                </p>
                <p className="text-cream/80">Calculated from distance slabs (up to {maxRangeKm} km)</p>
              </div>
            </section>
            <OrderHistory orders={deliveryHistory} showPayout />
          </div>
        ) : (
          <div className="space-y-6">
            {/* Delivery Partner KPI & 18+ Licence Readiness Strip */}
            <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-forest/10 bg-white p-4">
                <p className="text-xs font-extrabold text-teal uppercase">Shift Status</p>
                <p className="mt-1 font-editorial text-2xl font-semibold">
                  {online ? 'Online & Active' : 'Offline'}
                </p>
              </div>
              <div className="rounded-2xl border border-forest/10 bg-white p-4">
                <p className="text-xs font-extrabold text-teal uppercase">Total Earnings</p>
                <p className="mt-1 font-editorial text-2xl font-semibold">{money(totalEarnings)}</p>
              </div>
              <div className="rounded-2xl border border-forest/10 bg-white p-4">
                <p className="text-xs font-extrabold text-teal uppercase">Trips &amp; Rating</p>
                <p className="mt-1 font-editorial text-2xl font-semibold">{deliveryHistory.length}</p>
                <p className="text-xs text-forest/75">
                  {partnerRating?.avg ? `★ ${partnerRating.avg} (${partnerRating.count} reviews)` : 'Ready for ratings'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => select(3)}
                className="rounded-2xl border border-forest/10 bg-white p-4 text-left hover:border-teal"
              >
                <p className="text-xs font-extrabold text-teal uppercase">18+ KYC &amp; DL</p>
                <p className="mt-1 font-editorial text-2xl font-semibold capitalize">
                  {partnerProfile?.kycStatus ?? 'pending'}
                </p>
                <p className="text-xs text-forest/70">
                  {partnerProfile?.drivingLicenceNumber
                    ? `DL: ${partnerProfile.drivingLicenceNumber}`
                    : 'Upload Aadhaar & DL'}
                </p>
              </button>
            </section>

            {dlExpiryStatus && (dlExpiryStatus.status === 'expired' || dlExpiryStatus.status === 'expiring_7d' || dlExpiryStatus.status === 'expiring_30d') && (
              <div className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border-l-4 bg-white p-4 ${dlExpiryStatus.status === 'expired' ? 'border-harvest' : 'border-leaf'}`}>
                <p className="text-sm font-bold">
                  {dlExpiryStatus.status === 'expired'
                    ? 'Driving Licence expired — going online and new trip claims are blocked until you upload a renewed DL.'
                    : `Driving Licence expires in ${dlExpiryStatus.daysLeft} day${dlExpiryStatus.daysLeft === 1 ? '' : 's'}. Renew soon to avoid interruption.`}
                </p>
                <button type="button" onClick={() => select(3)} className={secondary}>
                  Update DL in KYC &amp; DL
                </button>
              </div>
            )}

            {(!partnerProfile?.kycComplete || partnerProfile?.kycStatus === 'rejected') && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-l-4 border-harvest bg-white p-4">
                <p className="text-sm font-bold">
                  Mandatory 18+ Aadhaar, Address Proof &amp; Valid Driving Licence required to accept deliveries.
                </p>
                <button type="button" onClick={() => select(3)} className={primary}>
                  Complete KYC &amp; Licence
                </button>
              </div>
            )}

            {/* Delivery Partner GPS Status Bar */}
            <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-forest/15 bg-white p-5">
              <div className="flex items-start gap-3">
                <span
                  className={`grid size-11 shrink-0 place-items-center rounded-2xl ${locationEnabled ? 'bg-leaf/20 text-teal' : 'bg-harvest/15 text-harvest'}`}
                >
                  <Icon name="pin" size={21} />
                </span>
                <div>
                  <p className="text-xs font-extrabold tracking-wider text-teal uppercase">
                    Partner GPS · Max {maxRangeKm} km Radius
                  </p>
                  <p className="mt-0.5 font-extrabold">
                    {locationEnabled && partnerPoint
                      ? `Location ON · ${partnerLocationLabel || `${partnerPoint.lat}, ${partnerPoint.lng}`}`
                      : 'Location is OFF — Turn on your location to see nearby orders within 30 km'}
                  </p>
                  {geoNotice && <p className="mt-1 text-xs text-harvest font-semibold">{geoNotice}</p>}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={locating || orderBusy}
                  onClick={() =>
                    locate((pt) => {
                      void onUpdateDeliveryLocation(pt, true, 'Live Device GPS')
                    })
                  }
                  className={primary}
                >
                  <Icon name="navigate" size={16} />
                  {locating
                    ? 'Locating…'
                    : locationEnabled
                      ? 'Update live GPS'
                      : 'Turn on device GPS'}
                </button>
                {!locationEnabled && (
                  <button
                    type="button"
                    disabled={orderBusy}
                    onClick={() =>
                      void onUpdateDeliveryLocation(
                        { lat: 12.97, lng: 77.64 },
                        true,
                        'Bengaluru Hub (560038)',
                      )
                    }
                    className={secondary}
                  >
                    Use Hub GPS (560038)
                  </button>
                )}
                {locationEnabled && (
                  <button
                    type="button"
                    disabled={orderBusy}
                    onClick={() => void onUpdateDeliveryLocation(null, false)}
                    className={secondary}
                  >
                    Turn off GPS
                  </button>
                )}
              </div>
            </section>

            {current ? (
              <DeliveryRun
                key={current.id}
                order={current}
                partnerPoint={partnerPoint}
                online={online}
                busy={orderBusy}
                mapFirst={view === 1}
                toggle={() => select(view ? 0 : 1)}
                assistant={assistant}
                update={(status, extra) => updateOrder(current.id, status, extra)}
              />
            ) : !locationEnabled ? (
              <section className="rounded-3xl bg-white p-8 text-center">
                <h2 className="font-editorial text-3xl font-semibold tracking-tight">
                  Turn on your GPS location first
                </h2>
                <p className="mx-auto mt-3 max-w-md text-sm">
                  Once your location is ON, you will see every available pickup and drop-off within{' '}
                  <strong>{maxRangeKm} km</strong> along with exact distance-based payout.
                </p>
              </section>
            ) : (
              <div className="grid items-start gap-6 lg:grid-cols-12">
                <div className="space-y-4 lg:col-span-6">
                  {/* Delivery Partner >15 km Extra Charge Configurator */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      void onSaveExtraRates(Number(draftBase), Number(draftPerKm))
                    }}
                    className="rounded-3xl border border-forest/15 bg-white p-5"
                  >
                    <p className="text-xs font-extrabold tracking-wider text-teal uppercase">
                      Long-Distance Extra Charges (&gt; {adminFixedLimitKm} km)
                    </p>
                    <p className="mt-1 text-xs text-forest/75">
                      Orders ≤ {adminFixedLimitKm} km use Zenvego Admin pricing. Above {adminFixedLimitKm} km, you fix your additional charge!
                    </p>
                    <div className="mt-3 grid grid-cols-3 items-end gap-2">
                      <label className="text-xs font-bold">
                        Extra base (₹)
                        <input
                          type="number"
                          min={0}
                          value={draftBase}
                          onChange={(e) => setDraftBase(e.target.value)}
                          className={`${fieldStyle} mt-1 min-h-10 text-sm`}
                        />
                      </label>
                      <label className="text-xs font-bold">
                        Extra / km (₹)
                        <input
                          type="number"
                          min={0}
                          value={draftPerKm}
                          onChange={(e) => setDraftPerKm(e.target.value)}
                          className={`${fieldStyle} mt-1 min-h-10 text-sm`}
                        />
                      </label>
                      <button type="submit" disabled={orderBusy} className={`${secondary} min-h-10 px-3 text-xs`}>
                        Save my rates
                      </button>
                    </div>
                  </form>

                  <section className="rounded-3xl border border-forest/10 bg-white p-5 sm:p-6">
                    <div className="mb-4 flex items-center justify-between gap-2">
                      <h2 className="font-editorial text-2xl font-semibold">
                        Orders within {maxRangeKm} km ({availableDeliveries.length})
                      </h2>
                      <span className="rounded-full bg-leaf/20 px-3 py-1 text-xs font-extrabold text-forest">
                        {online ? 'Accepting' : 'Offline'}
                      </span>
                    </div>
                    {!online && (
                      <p className="mb-3 rounded-xl bg-cream p-3 text-sm font-semibold">
                        Switch Online in the top bar to claim any nearby order.
                      </p>
                    )}
                    {availableDeliveries.length === 0 ? (
                      <p className="text-sm text-forest/75">
                        No open deliveries within {maxRangeKm} km right now. New customer orders
                        will appear automatically.
                      </p>
                    ) : (
                      <ul className="divide-y divide-forest/15">
                        {availableDeliveries.map((item) => {
                          const effectiveTrip = Math.max(
                            item.dropoffDistanceKm ?? 2.4,
                            (item.totalTripKm ?? item.dropoffDistanceKm ?? 2.4) * 0.7,
                          )
                          const isLongDistance = effectiveTrip > adminFixedLimitKm
                          const customVal = customExtras[item.id]
                          const activeExtra =
                            customVal !== undefined && customVal !== ''
                              ? Math.max(0, Number(customVal) || 0)
                              : (item.extraCharge ?? 0)
                          const displayPayout =
                            isLongDistance && customVal !== undefined && customVal !== ''
                              ? (item.partnerPayout ?? 0) - (item.extraCharge ?? 0) + activeExtra
                              : (item.partnerPayout ?? 0)
                          return (
                            <li key={item.id} className="space-y-2 py-4">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <strong className="text-base">
                                  Order #{item.id} · {item.growerName}
                                </strong>
                                <span className={`rounded-full px-3 py-1 text-xs font-extrabold ${isLongDistance ? 'bg-harvest text-forest' : 'bg-teal text-white'}`}>
                                  {isLongDistance ? `> ${adminFixedLimitKm} km Extra · ` : 'Admin Fixed · '}
                                  Payout {money(displayPayout)}
                                </span>
                              </div>
                              <p className="text-sm wrap-anywhere">{item.items}</p>
                              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-forest/75">
                                <span>Pickup: {item.partnerToPickupKm ?? item.pickupDistanceKm} km from you</span>
                                <span>Drop-off trip: {item.dropoffDistanceKm} km</span>
                                <span>{item.dropoffLabel}</span>
                              </div>
                              {isLongDistance && (
                                <label className="mt-2 block rounded-xl bg-cream p-3 text-xs font-bold">
                                  Fix your additional charge above {adminFixedLimitKm} km (₹)
                                  <input
                                    type="number"
                                    min={0}
                                    value={customVal ?? String(item.extraCharge ?? 0)}
                                    onChange={(e) =>
                                      setCustomExtras((prev) => ({ ...prev, [item.id]: e.target.value }))
                                    }
                                    className={`${fieldStyle} mt-1 min-h-10 text-sm`}
                                  />
                                </label>
                              )}
                              <button
                                type="button"
                                disabled={!online || orderBusy}
                                onClick={() =>
                                  onClaimDelivery(
                                    item.id,
                                    isLongDistance ? activeExtra : undefined,
                                  )
                                }
                                className={`${primary} mt-2 w-full`}
                              >
                                Accept delivery · Earn {money(displayPayout)}
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                    )}
                  </section>
                </div>
                <div className="lg:col-span-6">
                  <section className="overflow-hidden rounded-3xl border border-forest/10 bg-white">
                    <LiveDeliveryMap
                      partner={partnerPoint}
                      radiusKm={maxRangeKm}
                      pins={availableDeliveries
                        .filter((o) => o.pickupPoint)
                        .map((o) => ({
                          id: String(o.id),
                          label: `Order #${o.id} · ${o.growerName}`,
                          sublabel: `${o.partnerToPickupKm ?? o.pickupDistanceKm} km away · Payout ${money(o.partnerPayout ?? 0)}`,
                          point: o.pickupPoint!,
                          kind: 'available' as const,
                        }))}
                      heightClass="h-[420px]"
                    />
                    <p className="p-4 text-xs font-semibold text-forest/75">
                      Showing your live GPS and open pickups within a {maxRangeKm} km radius.
                    </p>
                  </section>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
      {panel === 'profile' && (
        <Modal title={roles[access.role].name} onClose={close}>
          <RoleSwitcher access={access} />
          <Link href="/admin-console" className={`${secondary} mb-3 w-full`}>
            <Icon name="lock" size={17} />
            Open Admin Panel
          </Link>
          <button className={`${secondary} w-full`} onClick={access.signOut}>
            <Icon name="logout" size={18} />
            Sign out
          </button>
        </Modal>
      )}
      {panel === 'sellerLocation' && (
        <Modal title="Selling point location" onClose={close}>
          <SellerLocationForm
            profile={partnerProfile}
            onSaved={(next) => {
              onProfileUpdated(next)
              close()
            }}
          />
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
            defaultGrower={partnerProfile?.businessName}
            defaultPostcode={partnerProfile?.postcode}
            defaultPoint={partnerProfile?.point}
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

function SellerLocationForm({
  profile,
  onSaved,
}: {
  profile: PartnerProfile | null
  onSaved: (next: PartnerProfile) => void
}) {
  const [point, setPoint] = useState<Point | undefined>(profile?.point)
  const { locating, locate, geoNotice } = useDeviceLocation()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (saving) return
    const fd = new FormData(e.currentTarget)
    setSaving(true)
    setError('')
    try {
      const response = await fetch('/partner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName: fd.get('businessName'),
          locationAddress: fd.get('locationAddress'),
          postcode: fd.get('postcode'),
          phone: fd.get('phone'),
          operatingHours: fd.get('operatingHours'),
          point,
          locationEnabled: Boolean(point),
        }),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error)
      onSaved(body)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Couldn’t save selling point.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <label className="block text-sm font-bold">
        Garden / Shop selling point name
        <input
          name="businessName"
          required
          maxLength={100}
          defaultValue={profile?.businessName}
          className={`${fieldStyle} mt-1.5`}
        />
      </label>
      <label className="block text-sm font-bold">
        Pickup address
        <input
          name="locationAddress"
          required
          maxLength={180}
          defaultValue={profile?.locationAddress}
          placeholder="Street, area, city"
          className={`${fieldStyle} mt-1.5`}
        />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm font-bold">
          Pickup PIN code
          <input
            name="postcode"
            required
            inputMode="numeric"
            pattern="[1-9][0-9]{5}"
            maxLength={6}
            defaultValue={profile?.postcode}
            className={`${fieldStyle} mt-1.5`}
          />
        </label>
        <label className="text-sm font-bold">
          Contact phone
          <input
            name="phone"
            type="tel"
            maxLength={15}
            defaultValue={profile?.phone}
            className={`${fieldStyle} mt-1.5`}
          />
        </label>
      </div>
      <label className="block text-sm font-bold">
        Pickup &amp; Selling Hours
        <input
          name="operatingHours"
          type="text"
          maxLength={60}
          defaultValue={profile?.operatingHours || '6:00 AM – 8:00 PM'}
          placeholder="e.g. 6:30 AM – 8:00 PM"
          className={`${fieldStyle} mt-1.5`}
        />
      </label>
      <button
        type="button"
        disabled={locating}
        onClick={() => locate(setPoint)}
        className={`${secondary} w-full`}
      >
        <Icon name="navigate" size={16} />
        {locating
          ? 'Locating…'
          : point
            ? `GPS pinned (${point.lat}, ${point.lng}) — Refresh`
            : 'Pin current GPS selling location'}
      </button>
      {geoNotice && <p className="text-xs text-harvest font-semibold">{geoNotice}</p>}
      {point && (
        <div className="overflow-hidden rounded-2xl border border-forest/15">
          <LiveDeliveryMap pickup={point} heightClass="h-44" />
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm font-bold text-harvest">
          {error}
        </p>
      )}
      <button type="submit" disabled={saving} className={`${primary} w-full`}>
        {saving ? 'Saving…' : 'Save selling point'}
      </button>
    </form>
  )
}

function KycVaultPanel({
  role,
  profile,
  onSaved,
}: {
  role: 'grower' | 'delivery'
  profile: PartnerProfile | null
  onSaved: (next: PartnerProfile) => void
}) {
  const [dob, setDob] = useState(profile?.dateOfBirth ?? '')
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (profile?.dateOfBirth) setDob(profile.dateOfBirth)
  }, [profile?.dateOfBirth])

  const age = dob ? calculateAge(dob) : null
  const under18 = age !== null && age < 18

  async function submitKyc(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (saving || under18) return
    setSaving(true)
    setNotice('')
    setError('')
    try {
      const fd = new FormData(e.currentTarget)
      const res = await fetch('/partner', { method: 'POST', body: fd })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error)
      onSaved(body)
      setNotice('KYC & verification documents saved and sent for Admin review.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Couldn’t save KYC documents.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <section className="space-y-4 rounded-3xl border border-forest/15 bg-white p-6 lg:col-span-5">
        <span className="inline-flex items-center gap-2 rounded-full bg-teal/10 px-3 py-1 text-xs font-extrabold text-teal uppercase">
          18+ Compliance &amp; Identity Vault
        </span>
        <h2 className="font-editorial text-3xl font-semibold">
          {role === 'grower' ? 'Home Grower KYC' : 'Delivery Partner KYC & Licence'}
        </h2>
        <p className="text-sm text-forest/80">
          To prevent underage work and keep neighbourhood deliveries safe, every partner on{' '}
          <strong>zenvego.in</strong> must be <strong>18+</strong> and submit Aadhaar + Address Proof
          {role === 'delivery' ? ' + a valid Driving Licence' : ''}.
        </p>

        <div className="space-y-2 rounded-2xl bg-cream p-4 text-sm">
          <p>
            Status:{' '}
            <strong className="uppercase text-teal">{profile?.kycStatus ?? 'pending'}</strong>
          </p>
          <p>
            Age Check:{' '}
            <strong>
              {profile?.age !== null && profile?.age !== undefined
                ? `${profile.age} years (${profile.age >= 18 ? '18+ Verified' : 'Under 18'})`
                : 'Not submitted'}
            </strong>
          </p>
          <p>
            Aadhaar:{' '}
            <strong>{profile?.aadhaarMasked || 'Not submitted'}</strong>
          </p>
          <p>
            Aadhaar Phone:{' '}
            <strong>{profile?.aadhaarPhone || profile?.phone || '—'}</strong>
          </p>
          <p>
            Address Proof:{' '}
            <strong>{profile?.addressProofType || 'Not selected'}</strong>
          </p>
          {role === 'delivery' && (
            <p>
              Driving Licence:{' '}
              <strong>
                {profile?.drivingLicenceNumber
                  ? `${profile.drivingLicenceNumber} (exp ${profile.drivingLicenceExpiry})`
                  : 'Not submitted'}
              </strong>
            </p>
          )}
          <div className="flex flex-wrap gap-3 pt-2 text-xs font-bold">
            {profile?.aadhaarDocUrl && (
              <a href={profile.aadhaarDocUrl} target="_blank" rel="noreferrer" className="text-teal underline">
                View Aadhaar Doc ↗
              </a>
            )}
            {profile?.addressProofDocUrl && (
              <a href={profile.addressProofDocUrl} target="_blank" rel="noreferrer" className="text-teal underline">
                View Address Doc ↗
              </a>
            )}
            {profile?.drivingLicenceDocUrl && (
              <a href={profile.drivingLicenceDocUrl} target="_blank" rel="noreferrer" className="text-teal underline">
                View DL Doc ↗
              </a>
            )}
          </div>
          {profile?.kycNotes && (
            <p className="pt-1 text-xs font-semibold text-forest/75">Admin note: {profile.kycNotes}</p>
          )}
        </div>
      </section>

      <form onSubmit={submitKyc} className="space-y-4 rounded-3xl border border-forest/15 bg-white p-6 lg:col-span-7">
        <h3 className="font-editorial text-2xl font-semibold">Submit / Update Documents</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-bold">
            Full legal name (as per Aadhaar)
            <input name="name" required defaultValue={profile?.name} className={`${fieldStyle} mt-1.5`} />
          </label>
          <label className="text-sm font-bold">
            Date of Birth (Must be 18+)
            <input
              name="dateOfBirth"
              type="date"
              required
              value={dob}
              onChange={(e) => setDob(e.target.value)}
              className={`${fieldStyle} mt-1.5`}
            />
          </label>
        </div>
        {under18 && (
          <p role="alert" className="rounded-xl bg-harvest/15 p-3 text-sm font-bold text-forest">
            Under 18 detected (age {age}). Partners under 18 cannot operate on Zenvego.
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-bold">
            Aadhaar Number (12 digits){profile?.aadhaarMasked ? ` · Saved ${profile.aadhaarMasked}` : ''}
            <input
              name="aadhaarNumber"
              inputMode="numeric"
              maxLength={12}
              required={!profile?.aadhaarMasked}
              placeholder={profile?.aadhaarMasked ? 'Leave blank to keep existing' : '12-digit Aadhaar'}
              className={`${fieldStyle} mt-1.5`}
            />
          </label>
          <label className="text-sm font-bold">
            Aadhaar-linked Mobile Number
            <input
              name="aadhaarPhone"
              type="tel"
              required
              defaultValue={profile?.aadhaarPhone || profile?.phone}
              className={`${fieldStyle} mt-1.5`}
            />
          </label>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-sm font-bold sm:col-span-2">
            Residential Address (as per proof)
            <input
              name="locationAddress"
              required
              defaultValue={profile?.locationAddress}
              className={`${fieldStyle} mt-1.5`}
            />
          </label>
          <label className="text-sm font-bold">
            PIN Code
            <input
              name="postcode"
              inputMode="numeric"
              pattern="[1-9][0-9]{5}"
              maxLength={6}
              defaultValue={profile?.postcode}
              className={`${fieldStyle} mt-1.5`}
            />
          </label>
        </div>
        <label className="block text-sm font-bold">
          Address Proof Type
          <select
            name="addressProofType"
            required
            defaultValue={profile?.addressProofType || addressProofTypes[0]}
            className={`${fieldStyle} mt-1.5`}
          >
            {addressProofTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>

        {role === 'delivery' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-bold">
              Driving Licence Number
              <input
                name="drivingLicenceNumber"
                required
                defaultValue={profile?.drivingLicenceNumber}
                placeholder="KA01-20200048291"
                className={`${fieldStyle} mt-1.5 uppercase`}
              />
            </label>
            <label className="text-sm font-bold">
              Driving Licence Expiry Date
              <input
                name="drivingLicenceExpiry"
                type="date"
                required
                defaultValue={profile?.drivingLicenceExpiry}
                className={`${fieldStyle} mt-1.5`}
              />
            </label>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-bold">
            Upload Aadhaar Card (JPG/PNG/PDF)
            <input name="aadhaarDoc" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="mt-1.5 block w-full text-xs" />
          </label>
          <label className="text-sm font-bold">
            Upload Address Proof (JPG/PNG/PDF)
            <input name="addressProofDoc" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="mt-1.5 block w-full text-xs" />
          </label>
        </div>
        {role === 'delivery' && (
          <label className="block text-sm font-bold">
            Upload Driving Licence (JPG/PNG/PDF)
            <input name="drivingLicenceDoc" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="mt-1.5 block w-full text-xs" />
          </label>
        )}

        {notice && <p role="status" className="rounded-xl bg-leaf/15 p-3 text-sm font-bold text-teal">{notice}</p>}
        {error && <p role="alert" className="rounded-xl bg-harvest/15 p-3 text-sm font-bold text-forest">{error}</p>}
        <button type="submit" disabled={saving || under18} className={`${primary} w-full`}>
          {saving ? 'Uploading & Saving…' : 'Save & Submit KYC'}
        </button>
      </form>
    </div>
  )
}

function OrderHistory({
  orders,
  busy = false,
  showPayout = false,
  onAction,
}: {
  orders: Order[]
  busy?: boolean
  showPayout?: boolean
  onAction?: (orderId: number, status: OrderState) => void
}) {
  return (
    <section className="min-w-0 rounded-3xl bg-white p-6">
      <h2 className="mb-3 text-xl font-extrabold">Order activity</h2>
      {!orders.length && <p className="text-sm">No orders yet.</p>}
      {orders.map((item) => (
        <div
          key={item.id}
          className="flex flex-wrap items-center justify-between gap-3 border-t border-forest/15 py-4 text-sm"
        >
          <div>
            <strong>
              #{item.id} · {showPayout ? `Earned ${money(item.partnerPayout ?? 0)}` : money(item.total)}
            </strong>
            <p className="mt-1 wrap-anywhere">{item.items}</p>
            {item.dropoffLabel && (
              <p className="mt-1 text-xs text-forest/70">
                {item.dropoffLabel} · {item.dropoffDistanceKm ?? 2.4} km
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <strong>{item.status}</strong>
            {onAction && ['New order', 'Delayed'].includes(item.status) && (
              <>
                <button
                  disabled={busy}
                  onClick={() => onAction(item.id, 'Accepted')}
                  className="rounded-full bg-teal px-3 py-1.5 text-xs font-bold text-white"
                >
                  Accept
                </button>
                <button
                  disabled={busy}
                  onClick={() => onAction(item.id, 'Rejected')}
                  className="rounded-full border border-forest/25 px-3 py-1.5 text-xs font-bold"
                >
                  Reject
                </button>
              </>
            )}
          </div>
        </div>
      ))}
    </section>
  )
}

function DeliveryRun({
  order,
  partnerPoint,
  online,
  busy,
  assistant,
  update,
  mapFirst,
  toggle,
}: {
  order: Order
  partnerPoint: Point | null
  online: boolean
  busy: boolean
  assistant: ReturnType<typeof useVoiceAssistant>
  update: (status: OrderState, extra?: { deliveryOtp?: string; proofPhoto?: File | null }) => void
  mapFirst: boolean
  toggle: () => void
}) {
  const [swipe, setSwipe] = useState(0)
  const [checked, setChecked] = useState<string[]>([])
  const [otpInput, setOtpInput] = useState('')
  const [proofPhoto, setProofPhoto] = useState<File | null>(null)
  const moving = order.status === 'Picked up'
  const canPickup = online && ['New order', 'Accepted', 'Delayed'].includes(order.status)
  const finished = order.status === 'Delivered' || order.status === 'Rejected' || order.status === 'Cancelled'
  const eta = finished
    ? order.status
    : moving
      ? `${order.etaMinutes ?? 12} min`
      : order.status === 'Delayed'
        ? `${order.etaMinutes ?? 35} min`
        : `${order.etaMinutes ?? 24} min`
  const checks = ['Confirm order number', 'Check items and quantity', 'Secure the bags']
  return (
    <div className="grid items-start gap-5 lg:grid-cols-12">
      <div className={`space-y-5 lg:col-span-5 ${mapFirst ? 'max-lg:order-2' : ''}`}>
        <section className="rounded-3xl bg-white p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-extrabold">
              Order #{order.id} · {order.status}
            </p>
            <span className="rounded-full bg-leaf/25 px-3 py-1 text-xs font-extrabold text-forest">
              Payout {money(order.partnerPayout ?? 0)}
            </span>
          </div>
          <p className="mt-2 text-sm wrap-anywhere">{order.items}</p>
          <div className="mt-5 space-y-3 border-y border-forest/10 py-4 text-sm">
            <p className="flex items-center gap-3">
              <Icon name="storefront" />
              {order.pickupLabel || order.growerName || 'Grower pickup'} · {order.partnerToPickupKm ?? order.pickupDistanceKm ?? 0.8} km from you
            </p>
            <p className="flex items-center gap-3">
              <Icon name="pin" />
              {order.dropoffLabel || order.area || 'Customer drop-off'} · {order.dropoffDistanceKm ?? 2.4} km trip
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
                disabled={checked.length < checks.length || busy}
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
          <RouteMap
            moving={moving}
            pickup={order.pickupPoint}
            dropoff={order.dropoffPoint}
            partner={partnerPoint}
          />
          <p className="flex items-center justify-between gap-2 p-5 text-sm font-bold">
            Estimated arrival<strong className="text-xl">{eta}</strong>
          </p>
        </section>
        {!finished && (
          <section className="rounded-3xl bg-white p-5 space-y-3">
            <label htmlFor="delivery-swipe" className="block font-bold">
              Confirm Customer Delivery OTP &amp; Swipe to Deliver
            </label>
            {moving && (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-bold">
                  4-Digit Customer OTP (Required)
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={otpInput}
                    onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="Ask customer for 4-digit OTP"
                    className={`${fieldStyle} mt-1 min-h-10 tracking-[0.2em] text-sm`}
                  />
                </label>
                <label className="text-xs font-bold">
                  Doorstep Proof Photo (Optional)
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => setProofPhoto(e.target.files?.[0] ?? null)}
                    className="mt-1 block w-full text-xs"
                  />
                </label>
              </div>
            )}
            <input
              id="delivery-swipe"
              type="range"
              min={0}
              max={100}
              step={1}
              value={swipe}
              disabled={!moving || !online || busy || otpInput.length !== 4}
              onChange={(e) => {
                const value = Number(e.target.value)
                setSwipe(value)
                if (value === 100) update('Delivered', { deliveryOtp: otpInput, proofPhoto })
              }}
              onPointerUp={() => setSwipe(0)}
              className="h-11 w-full accent-teal"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm">
                {!online
                  ? 'Go online to update delivery.'
                  : !moving
                    ? 'Mark picked up to activate delivery handover.'
                    : otpInput.length !== 4
                      ? 'Enter the 4-digit Delivery OTP from customer to unlock swipe.'
                      : 'Slide all the way right or press Confirm Delivery.'}
              </p>
              {moving && (
                <button
                  type="button"
                  disabled={!online || busy || otpInput.length !== 4}
                  onClick={() => update('Delivered', { deliveryOtp: otpInput, proofPhoto })}
                  className={primary}
                >
                  Confirm Delivery
                </button>
              )}
            </div>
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
  defaultGrower,
  defaultPostcode,
  defaultPoint,
}: {
  onAdd: (produce: MarketItem) => void
  listen: (next: (text: string) => void) => void
  onClose: () => void
  defaultGrower?: string
  defaultPostcode?: string
  defaultPoint?: Point
}) {
  const [name, setName] = useState('')
  const [point, setPoint] = useState<Point | undefined>(defaultPoint)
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
        <input
          name="grower"
          required
          maxLength={80}
          defaultValue={defaultGrower}
          className={inputStyle}
        />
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
          defaultValue={defaultPostcode}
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
            ? `Pickup GPS attached (${point.lat}, ${point.lng}).`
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
