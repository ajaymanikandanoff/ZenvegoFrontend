'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import type { DeliveryPricingConfig, MarketOrder, PricingSlab } from '@/lib/local-market'
import { money } from '@/lib/market-search'
import { LiveDeliveryMap } from '../live-map'
import { Brand, Icon, fieldStyle, light, shell, solid } from '../market-ui'

type AdminUser = {
  id: string
  email: string
  name: string
  phone: string
  roles: ('customer' | 'grower' | 'delivery')[]
  businessName: string
  vehicleType: string
  vehicleNumber: string
  locationAddress: string
  postcode: string
  latitude: number | null
  longitude: number | null
  locationEnabled: boolean
  online: boolean
  dateOfBirth?: string
  age?: number | null
  aadhaarMasked?: string
  aadhaarPhone?: string
  addressProofType?: string
  drivingLicenceNumber?: string
  drivingLicenceExpiry?: string
  dlExpiryStatus?: {
    status: 'missing' | 'expired' | 'expiring_7d' | 'expiring_30d' | 'valid'
    daysLeft: number | null
  }
  aadhaarDocUrl?: string
  addressProofDocUrl?: string
  drivingLicenceDocUrl?: string
  kycStatus?: 'pending' | 'verified' | 'rejected'
  kycNotes?: string
  createdAt: string
}

type AdminListing = {
  id: string
  ownerId: string
  ownerEmail: string
  name: string
  grower: string
  category: string
  unit: string
  price: number
  stock: number
  postcode: string
  createdAt: string
}

type AdminSettings = {
  brandDomain: string
  supportEmail: string
  googleMapsApiKey: string
  googleClientId: string
  googleClientSecretConfigured: boolean
}

function previewCost(km: number, config: DeliveryPricingConfig) {
  const limitKm = config.adminFixedLimitKm || 15
  const slabs = [...config.slabs].sort((a, b) => a.minKm - b.minKm)
  const adminSlabs = slabs.filter((s) => s.minKm < limitKm)
  const capped = Math.min(km, limitKm)
  const matched =
    adminSlabs.find((s) => capped >= s.minKm && capped <= s.maxKm) ??
    adminSlabs[adminSlabs.length - 1]
  const baseFeePart = matched
    ? Math.round(Math.max(config.minimumOrderFee, matched.baseFee + Math.max(0, capped - matched.minKm) * matched.perKmRate))
    : 20
  const share = matched?.partnerSharePct || config.defaultPartnerSharePct

  if (km <= limitKm) {
    const payout = Math.round((baseFeePart * share) / 100)
    return {
      fee: baseFeePart,
      payout,
      platform: Math.max(0, baseFeePart - payout),
      label: 'Admin Fixed (≤ 15 km)',
      isPartnerExtra: false,
    }
  }
  const beyond = km - limitKm
  const extra = Math.round((config.defaultExtraBaseAboveLimit ?? 60) + beyond * (config.defaultExtraPerKmAboveLimit ?? 18))
  const fee = baseFeePart + extra
  const payout = Math.round((baseFeePart * share) / 100) + extra
  return {
    fee,
    payout,
    platform: Math.max(0, fee - payout),
    label: `Partner Fixed (> ${limitKm} km + Extra)`,
    isPartnerExtra: true,
  }
}

export function AdminConsoleClient() {
  const [loading, setLoading] = useState(true)
  const [authenticated, setAuthenticated] = useState(false)
  const [adminEmail, setAdminEmail] = useState('')
  const [tab, setTab] = useState<'pricing' | 'fleet' | 'listings' | 'users' | 'integrations'>('pricing')
  const [pricing, setPricing] = useState<DeliveryPricingConfig>({
    adminFixedLimitKm: 15,
    maxRangeKm: 50,
    minimumOrderFee: 20,
    defaultPartnerSharePct: 85,
    defaultExtraBaseAboveLimit: 60,
    defaultExtraPerKmAboveLimit: 18,
    slabs: [],
  })
  const [settings, setSettings] = useState<AdminSettings>({
    brandDomain: 'zenvego.in',
    supportEmail: 'zenvego.in@gmail.com',
    googleMapsApiKey: '',
    googleClientId: '',
    googleClientSecretConfigured: false,
  })
  const [googleSecretDraft, setGoogleSecretDraft] = useState('')
  const [users, setUsers] = useState<AdminUser[]>([])
  const [orders, setOrders] = useState<MarketOrder[]>([])
  const [listings, setListings] = useState<AdminListing[]>([])
  const [slaAlerts, setSlaAlerts] = useState<{ orderId: number; type: string; ageMins: number; reason: string }[]>([])
  const [simKm, setSimKm] = useState(5)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/admin-console/api', { cache: 'no-store' })
      const data = await res.json()
      if (!data.authenticated) {
        setAuthenticated(false)
      } else {
        setAuthenticated(true)
        setAdminEmail(data.adminEmail ?? '')
        setPricing(data.pricing)
        setSettings(data.settings)
        setUsers(data.users ?? [])
        setOrders(data.orders ?? [])
        setListings(data.listings ?? [])
        setSlaAlerts(data.slaAlerts ?? [])
      }
    } catch {
      setError('Couldn’t load Admin Console.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadData()
  }, [loadData])

  async function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const fd = new FormData(e.currentTarget)
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/admin-console/api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'login', email: fd.get('email'), password: fd.get('password') }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      await loadData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.')
    } finally {
      setBusy(false)
    }
  }

  async function logout() {
    await fetch('/admin-console/api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'logout' }),
    })
    setAuthenticated(false)
  }

  async function savePricing(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setNotice('')
    setError('')
    try {
      const res = await fetch('/admin-console/api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'save-pricing', pricing }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setPricing(data.pricing)
      setNotice('Distance pricing splits (1–30 km) saved and synced across checkout & delivery partners.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Couldn’t save pricing.')
    } finally {
      setBusy(false)
    }
  }

  async function saveSettings(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setNotice('')
    setError('')
    try {
      const res = await fetch('/admin-console/api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save-settings',
          ...settings,
          ...(googleSecretDraft ? { googleClientSecret: googleSecretDraft } : {}),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setSettings(data.settings)
      setGoogleSecretDraft('')
      setNotice('Platform settings saved.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Couldn’t save settings.')
    } finally {
      setBusy(false)
    }
  }

  async function toggleUserRole(user: AdminUser, role: 'customer' | 'grower' | 'delivery') {
    const nextRoles = user.roles.includes(role)
      ? user.roles.filter((r) => r !== role)
      : [...user.roles, role]
    if (nextRoles.length === 0) return
    const res = await fetch('/admin-console/api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'update-user-roles', userId: user.id, roles: nextRoles }),
    })
    if (res.ok) {
      setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, roles: nextRoles } : u)))
      setNotice(`Updated roles for ${user.email}.`)
    }
  }

  async function verifyKyc(user: AdminUser, status: 'verified' | 'rejected' | 'pending') {
    const res = await fetch('/admin-console/api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'verify-kyc',
        userId: user.id,
        kycStatus: status,
        kycNotes: status === 'verified' ? '18+ & KYC verified by Admin' : 'Please re-upload clear KYC documents',
      }),
    })
    if (res.ok) {
      setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, kycStatus: status } : u)))
      setNotice(`KYC marked ${status} for ${user.email}.`)
    }
  }

  async function launchPortal(role: 'customer' | 'grower' | 'delivery') {
    const res = await fetch('/admin-console/api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'impersonate-portal', role }),
    })
    const data = await res.json()
    if (res.ok && data.redirectTo) {
      window.location.href = data.redirectTo
    }
  }

  async function impersonateUser(user: AdminUser) {
    setBusy(true)
    try {
      const role = user.roles.includes('grower')
        ? 'grower'
        : user.roles.includes('delivery')
          ? 'delivery'
          : 'customer'
      const res = await fetch('/admin-console/api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'impersonate-user', userId: user.id, role }),
      })
      const data = await res.json()
      if (res.ok && data.redirectTo) {
        window.location.href = data.redirectTo
      }
    } finally {
      setBusy(false)
    }
  }

  async function deleteUserAccount(user: AdminUser) {
    setBusy(true)
    setNotice('')
    setError('')
    try {
      const res = await fetch('/admin-console/api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete-user', userId: user.id }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setUsers((prev) => prev.filter((u) => u.id !== user.id))
      setNotice(`Removed user account ${user.email}.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete user.')
    } finally {
      setBusy(false)
    }
  }

  async function overrideOrder(
    orderId: number,
    status: MarketOrder['status'],
    deliveryPartnerId?: string,
  ) {
    setBusy(true)
    setNotice('')
    setError('')
    try {
      const res = await fetch('/admin-console/api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'admin-order-control',
          orderId,
          status,
          ...(deliveryPartnerId !== undefined ? { deliveryPartnerId } : {}),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setNotice(`Order #${orderId} updated to ${status}.`)
      await loadData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update order.')
    } finally {
      setBusy(false)
    }
  }

  async function updateListing(
    listingId: string,
    payload: { op?: 'delete'; price?: number; stock?: number },
  ) {
    setBusy(true)
    setNotice('')
    setError('')
    try {
      const res = await fetch('/admin-console/api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'admin-listing-control', listingId, ...payload }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setNotice(payload.op === 'delete' ? `Listing #${listingId} removed.` : `Listing #${listingId} updated.`)
      await loadData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update listing.')
    } finally {
      setBusy(false)
    }
  }

  async function resolveIssue(orderId: number, resolutionStatus: 'resolved' | 'refunded') {
    setBusy(true)
    setNotice('')
    setError('')
    try {
      const res = await fetch('/admin-console/api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'resolve-issue',
          orderId,
          resolutionStatus,
          note: resolutionStatus === 'refunded' ? 'Approved refund / credit via Resolution Desk' : 'Ticket closed by Admin',
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setNotice(`Order #${orderId} ticket marked ${resolutionStatus}.`)
      await loadData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resolve ticket.')
    } finally {
      setBusy(false)
    }
  }

  const fleetPins = useMemo(() => {
    const pins: { id: string; label: string; sublabel: string; point: { lat: number; lng: number }; kind: 'pickup' | 'partner' }[] = []
    for (const u of users) {
      if (u.latitude !== null && u.longitude !== null) {
        if (u.roles.includes('delivery')) {
          pins.push({
            id: `del-${u.id}`,
            label: `Partner: ${u.name || u.email}`,
            sublabel: `${u.online ? 'Online' : 'Offline'} · ${u.locationEnabled ? 'GPS ON' : 'GPS OFF'}`,
            point: { lat: u.latitude, lng: u.longitude },
            kind: 'partner',
          })
        } else if (u.roles.includes('grower')) {
          pins.push({
            id: `grw-${u.id}`,
            label: `Seller: ${u.businessName || u.name || u.email}`,
            sublabel: `PIN ${u.postcode || '—'}`,
            point: { lat: u.latitude, lng: u.longitude },
            kind: 'pickup',
          })
        }
      }
    }
    return pins
  }, [users])

  const sampleDistances = [1, 2, 3, 5, 10, 15, 20, 25, 30]
  const sim = previewCost(simKm, pricing)

  if (loading) {
    return (
      <main className="grid min-h-svh place-items-center bg-cream p-6">
        <p className="font-bold text-teal">Loading Zenvego Admin Console…</p>
      </main>
    )
  }

  if (!authenticated) {
    return (
      <main className="grid min-h-svh place-items-center bg-cream p-6">
        <section className="w-full max-w-md rounded-3xl border border-forest/15 bg-white p-7 shadow-xl">
          <Brand />
          <h1 className="mt-5 font-editorial text-3xl font-semibold">Admin Command Center</h1>
          <p className="mt-2 text-sm text-forest/80">
            Manage 1–30 km delivery pricing splits, sellers, delivery partners, and Google Maps / OAuth for{' '}
            <strong>zenvego.in</strong>.
          </p>
          <form onSubmit={login} className="mt-5 space-y-4">
            <label className="block text-sm font-bold">
              Admin email
              <input
                name="email"
                type="email"
                required
                defaultValue="zenvego.in@gmail.com"
                className={`${fieldStyle} mt-1.5`}
              />
            </label>
            <label className="block text-sm font-bold">
              Password
              <input
                name="password"
                type="password"
                required
                placeholder="Enter admin password"
                className={`${fieldStyle} mt-1.5`}
              />
            </label>
            {error && <p role="alert" className="text-sm font-bold text-harvest">{error}</p>}
            <button disabled={busy} className={`${solid} w-full`}>
              {busy ? 'Signing in…' : 'Sign in to Admin Console'}
            </button>
          </form>
          <p className="mt-4 text-xs text-forest/70">
            Local seed admins: <code>zenvego.in@gmail.com</code> or <code>admin@zenvego.local</code>
          </p>
          <div className="mt-4 flex flex-wrap gap-4 border-t border-forest/10 pt-3 text-sm font-bold">
            <Link href="/" className="text-teal underline">Back to Market</Link>
            <Link href="/admin" className="text-teal underline">Payload CMS</Link>
          </div>
        </section>
      </main>
    )
  }

  const totalOrderValue = orders.reduce((s, o) => s + o.total, 0)
  const totalDeliveryFees = orders.reduce((s, o) => s + (o.deliveryFee || 0), 0)
  const totalPartnerPayouts = orders.reduce((s, o) => s + (o.partnerPayout || 0), 0)
  const growers = users.filter((u) => u.roles.includes('grower'))
  const riders = users.filter((u) => u.roles.includes('delivery'))

  return (
    <div className="min-h-svh bg-cream pb-12">
      <header className="border-b border-forest/10 bg-white">
        <div className={`${shell} flex min-h-20 flex-wrap items-center justify-between gap-3 py-3`}>
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center"><Brand /></Link>
            <span className="rounded-full bg-teal/10 px-3 py-1 text-xs font-extrabold text-teal">
              ADMIN · {settings.brandDomain}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm font-bold">
            <Link href="/admin" className={light}>Payload CMS ↗</Link>
            <button type="button" onClick={() => void launchPortal('customer')} className={light}>Use Customer</button>
            <button type="button" onClick={() => void launchPortal('grower')} className={light}>Use Grower</button>
            <button type="button" onClick={() => void launchPortal('delivery')} className={light}>Use Delivery</button>
            <button onClick={logout} className={light}>Sign out ({adminEmail})</button>
          </div>
        </div>
      </header>

      <main className={`${shell} py-8 space-y-6`}>
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-forest/10 bg-white p-5">
            <p className="text-xs font-extrabold text-teal uppercase">Orders ({orders.length})</p>
            <p className="mt-1 font-editorial text-3xl font-semibold">{money(totalOrderValue)}</p>
          </div>
          <div className="rounded-2xl border border-forest/10 bg-white p-5">
            <p className="text-xs font-extrabold text-teal uppercase">Delivery Fees / Partner Payout</p>
            <p className="mt-1 font-editorial text-3xl font-semibold">
              {money(totalDeliveryFees)} / {money(totalPartnerPayouts)}
            </p>
          </div>
          <div className="rounded-2xl border border-forest/10 bg-white p-5">
            <p className="text-xs font-extrabold text-teal uppercase">Registered Sellers</p>
            <p className="mt-1 font-editorial text-3xl font-semibold">{growers.length}</p>
          </div>
          <div className="rounded-2xl border border-forest/10 bg-white p-5">
            <p className="text-xs font-extrabold text-teal uppercase">Delivery Partners</p>
            <p className="mt-1 font-editorial text-3xl font-semibold">{riders.length}</p>
          </div>
        </section>

        <div className="flex flex-wrap gap-2 border-b border-forest/15 pb-3">
          {([
            ['pricing', 'Distance Pricing (1–30 km)'],
            ['fleet', 'Live Fleet & Orders'],
            ['listings', `Catalog & Listings (${listings.length})`],
            ['users', `Sellers, Riders & Users (${users.length})`],
            ['integrations', 'Google Maps & OAuth (zenvego.in)'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              onClick={() => { setTab(key); setNotice(''); setError('') }}
              className={tab === key ? solid : light}
            >
              {label}
            </button>
          ))}
        </div>

        {notice && <p role="status" className="rounded-2xl border-l-4 border-leaf bg-white p-4 text-sm font-bold">{notice}</p>}
        {error && <p role="alert" className="rounded-2xl border-l-4 border-harvest bg-white p-4 text-sm font-bold">{error}</p>}

        {slaAlerts.length > 0 && (
          <div className="rounded-3xl border-l-4 border-harvest bg-white p-4">
            <p className="text-xs font-extrabold tracking-wider text-harvest uppercase">
              SLA &amp; Resolution Radar ({slaAlerts.length} alert{slaAlerts.length === 1 ? '' : 's'})
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {slaAlerts.slice(0, 6).map((a) => (
                <button
                  key={`${a.orderId}-${a.type}`}
                  type="button"
                  onClick={() => setTab('fleet')}
                  className="rounded-full border border-harvest/30 bg-harvest/10 px-3 py-1 text-xs font-bold text-forest"
                >
                  #{a.orderId} · {a.type === 'customer_issue' ? `Issue: ${a.reason}` : `${a.ageMins}m (${a.type.replace('_', ' ')})`}
                </button>
              ))}
            </div>
          </div>
        )}

        {tab === 'pricing' && (
          <div className="grid gap-6 lg:grid-cols-12">
            <form onSubmit={savePricing} className="space-y-5 rounded-3xl border border-forest/10 bg-white p-6 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-editorial text-2xl font-semibold">Distance Pricing &amp; Payout Splits</h2>
                  <p className="text-sm text-forest/75">
                    Configure base fee, per-km rates, and partner payout share from 1 km up to {pricing.maxRangeKm} km.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setPricing((prev) => ({
                      ...prev,
                      slabs: [
                        ...prev.slabs,
                        { label: 'New Slab', minKm: 0, maxKm: 30, baseFee: 25, perKmRate: 8, partnerSharePct: 85 },
                      ],
                    }))
                  }
                  className={light}
                >
                  + Add slab
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <label className="text-sm font-bold">
                  Admin-fixed limit (km)
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={pricing.adminFixedLimitKm}
                    onChange={(e) => setPricing({ ...pricing, adminFixedLimitKm: Number(e.target.value) })}
                    className={`${fieldStyle} mt-1`}
                  />
                </label>
                <label className="text-sm font-bold">
                  Max delivery range (km)
                  <input
                    type="number"
                    min={5}
                    max={200}
                    value={pricing.maxRangeKm}
                    onChange={(e) => setPricing({ ...pricing, maxRangeKm: Number(e.target.value) })}
                    className={`${fieldStyle} mt-1`}
                  />
                </label>
                <label className="text-sm font-bold">
                  Min delivery fee (₹)
                  <input
                    type="number"
                    min={0}
                    value={pricing.minimumOrderFee}
                    onChange={(e) => setPricing({ ...pricing, minimumOrderFee: Number(e.target.value) })}
                    className={`${fieldStyle} mt-1`}
                  />
                </label>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="text-sm font-bold">
                  Default partner share %
                  <input
                    type="number"
                    min={10}
                    max={100}
                    value={pricing.defaultPartnerSharePct}
                    onChange={(e) => setPricing({ ...pricing, defaultPartnerSharePct: Number(e.target.value) })}
                    className={`${fieldStyle} mt-1`}
                  />
                </label>
                <label className="text-sm font-bold">
                  Fallback &gt;{pricing.adminFixedLimitKm} km base (₹)
                  <input
                    type="number"
                    min={0}
                    value={pricing.defaultExtraBaseAboveLimit}
                    onChange={(e) => setPricing({ ...pricing, defaultExtraBaseAboveLimit: Number(e.target.value) })}
                    className={`${fieldStyle} mt-1`}
                  />
                </label>
                <label className="text-sm font-bold">
                  Fallback &gt;{pricing.adminFixedLimitKm} km /km (₹)
                  <input
                    type="number"
                    min={0}
                    value={pricing.defaultExtraPerKmAboveLimit}
                    onChange={(e) => setPricing({ ...pricing, defaultExtraPerKmAboveLimit: Number(e.target.value) })}
                    className={`${fieldStyle} mt-1`}
                  />
                </label>
              </div>

              <div className="space-y-3">
                {pricing.slabs.map((slab, idx) => (
                  <div key={idx} className="grid grid-cols-2 gap-2 rounded-2xl border border-forest/15 bg-cream p-3 sm:grid-cols-7">
                    <label className="col-span-2 text-xs font-bold sm:col-span-2">
                      Slab label
                      <input
                        value={slab.label}
                        onChange={(e) =>
                          setPricing((prev) => ({
                            ...prev,
                            slabs: prev.slabs.map((s, i) => (i === idx ? { ...s, label: e.target.value } : s)),
                          }))
                        }
                        className={`${fieldStyle} mt-1 min-h-10 px-2.5 text-sm`}
                      />
                    </label>
                    <label className="text-xs font-bold">
                      From km
                      <input
                        type="number"
                        min={0}
                        max={30}
                        value={slab.minKm}
                        onChange={(e) =>
                          setPricing((prev) => ({
                            ...prev,
                            slabs: prev.slabs.map((s, i) => (i === idx ? { ...s, minKm: Number(e.target.value) } : s)),
                          }))
                        }
                        className={`${fieldStyle} mt-1 min-h-10 px-2.5 text-sm`}
                      />
                    </label>
                    <label className="text-xs font-bold">
                      To km
                      <input
                        type="number"
                        min={1}
                        max={30}
                        value={slab.maxKm}
                        onChange={(e) =>
                          setPricing((prev) => ({
                            ...prev,
                            slabs: prev.slabs.map((s, i) => (i === idx ? { ...s, maxKm: Number(e.target.value) } : s)),
                          }))
                        }
                        className={`${fieldStyle} mt-1 min-h-10 px-2.5 text-sm`}
                      />
                    </label>
                    <label className="text-xs font-bold">
                      Base ₹
                      <input
                        type="number"
                        min={0}
                        value={slab.baseFee}
                        onChange={(e) =>
                          setPricing((prev) => ({
                            ...prev,
                            slabs: prev.slabs.map((s, i) => (i === idx ? { ...s, baseFee: Number(e.target.value) } : s)),
                          }))
                        }
                        className={`${fieldStyle} mt-1 min-h-10 px-2.5 text-sm`}
                      />
                    </label>
                    <label className="text-xs font-bold">
                      +/km ₹
                      <input
                        type="number"
                        min={0}
                        value={slab.perKmRate}
                        aria-label="Per km rate"
                        onChange={(e) =>
                          setPricing((prev) => ({
                            ...prev,
                            slabs: prev.slabs.map((s, i) =>
                              i === idx ? { ...s, perKmRate: Number(e.target.value) } : s,
                            ),
                          }))
                        }
                        className={`${fieldStyle} mt-1 min-h-10 px-2.5 text-sm`}
                      />
                    </label>
                    <label className="text-xs font-bold">
                      Share %
                      <input
                        type="number"
                        min={10}
                        max={100}
                        value={slab.partnerSharePct}
                        aria-label="Partner share percentage"
                        onChange={(e) =>
                          setPricing((prev) => ({
                            ...prev,
                            slabs: prev.slabs.map((s, i) =>
                              i === idx ? { ...s, partnerSharePct: Number(e.target.value) } : s,
                            ),
                          }))
                        }
                        className={`${fieldStyle} mt-1 min-h-10 px-2.5 text-sm`}
                      />
                    </label>
                  </div>
                ))}
              </div>

              <button disabled={busy} className={solid}>
                {busy ? 'Saving…' : 'Save pricing rules'}
              </button>
            </form>

            <section className="space-y-4 rounded-3xl border border-forest/10 bg-white p-6 lg:col-span-5">
              <h2 className="font-editorial text-2xl font-semibold">1 km – 30 km Cost Split Preview</h2>
              <div className="rounded-2xl bg-cream p-4">
                <label className="flex items-center justify-between text-sm font-bold">
                  <span>Test distance: {simKm} km</span>
                  <span className="text-teal">{sim.label}</span>
                </label>
                <input
                  type="range"
                  min={1}
                  max={pricing.maxRangeKm}
                  value={simKm}
                  onChange={(e) => setSimKm(Number(e.target.value))}
                  className="mt-2 w-full accent-teal"
                />
                <div className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">
                  <div className="rounded-xl bg-white p-2.5">
                    <span className="block text-xs text-forest/70">Customer Fee</span>
                    <strong>{money(sim.fee)}</strong>
                  </div>
                  <div className="rounded-xl bg-white p-2.5">
                    <span className="block text-xs text-forest/70">Partner Payout</span>
                    <strong className="text-teal">{money(sim.payout)}</strong>
                  </div>
                  <div className="rounded-xl bg-white p-2.5">
                    <span className="block text-xs text-forest/70">Platform</span>
                    <strong>{money(sim.platform)}</strong>
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-forest/15 text-xs uppercase text-forest/70">
                      <th className="py-2">Distance</th>
                      <th className="py-2">Total Fee</th>
                      <th className="py-2">Rider Payout</th>
                      <th className="py-2">Platform</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-forest/10">
                    {sampleDistances.map((km) => {
                      const c = previewCost(km, pricing)
                      return (
                        <tr key={km}>
                          <td className="py-2 font-bold">
                            {km} km{' '}
                            <span className={`ml-1 rounded px-1.5 py-0.5 text-[10px] ${c.isPartnerExtra ? 'bg-harvest/20 text-forest' : 'bg-leaf/20 text-teal'}`}>
                              {c.isPartnerExtra ? 'Partner Extra' : 'Admin Fixed'}
                            </span>
                          </td>
                          <td className="py-2">{money(c.fee)}</td>
                          <td className="py-2 font-bold text-teal">{money(c.payout)}</td>
                          <td className="py-2">{money(c.platform)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {tab === 'fleet' && (
          <div className="space-y-6">
            <section className="overflow-hidden rounded-3xl border border-forest/10 bg-white">
              <LiveDeliveryMap pins={fleetPins} heightClass="h-[420px]" />
            </section>
            <section className="overflow-x-auto rounded-3xl border border-forest/10 bg-white p-6">
              <h2 className="mb-4 font-editorial text-2xl font-semibold">Resolution Desk &amp; Customer Support Tickets</h2>
              {orders.filter((o) => o.issueStatus && o.issueStatus !== 'none').length === 0 ? (
                <p className="text-sm text-forest/75">No customer support tickets opened yet.</p>
              ) : (
                <div className="space-y-3">
                  {orders
                    .filter((o) => o.issueStatus && o.issueStatus !== 'none')
                    .map((o) => (
                      <div key={o.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-forest/15 bg-cream p-4 text-sm">
                        <div>
                          <p className="font-bold">
                            Order #{o.id} · <span className="uppercase text-harvest">{o.issueStatus}</span>
                          </p>
                          <p className="text-xs font-semibold text-forest/80">{o.issueReason}</p>
                          {o.issueNote && <p className="text-xs text-forest/70">{o.issueNote}</p>}
                        </div>
                        {o.issueStatus === 'open' && (
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void resolveIssue(o.id, 'refunded')}
                              className={solid}
                            >
                              Approve Refund
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void resolveIssue(o.id, 'resolved')}
                              className={light}
                            >
                              Close Ticket
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                </div>
              )}
            </section>
            <section className="overflow-x-auto rounded-3xl border border-forest/10 bg-white p-6">
              <h2 className="mb-4 font-editorial text-2xl font-semibold">All Orders &amp; Payout Splits</h2>
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-forest/15 text-xs uppercase text-forest/70">
                    <th className="py-2">Order &amp; OTP</th>
                    <th className="py-2">Items &amp; Route</th>
                    <th className="py-2">Distance</th>
                    <th className="py-2">Fee / Payout</th>
                    <th className="py-2">Partner</th>
                    <th className="py-2">God-Mode Status Override</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-forest/10">
                  {orders.map((o) => (
                    <tr key={o.id}>
                      <td className="py-3">
                        <strong>#{o.id}</strong>
                        <p className="text-[11px] font-bold text-teal">
                          OTP {o.deliveryOtp || '—'} · Pickup {o.pickupOtp || '—'}
                        </p>
                      </td>
                      <td className="py-3">
                        {o.items} ({money(o.total)})
                        <br />
                        <span className="text-xs text-forest/70">
                          {o.growerName} → {o.customerName || 'Customer'} · {o.dropoffLabel}
                        </span>
                        {o.reviewComment && (
                          <p className="text-xs text-teal">★ {o.customerRating ?? '—'}: “{o.reviewComment}”</p>
                        )}
                      </td>
                      <td className="py-3">{o.dropoffDistanceKm} km</td>
                      <td className="py-3">
                        {money(o.deliveryFee)}
                        <br />
                        <span className="font-bold text-teal">Payout {money(o.partnerPayout)}</span>
                      </td>
                      <td className="py-3">
                        <select
                          aria-label={`Assign partner for order #${o.id}`}
                          value={o.deliveryPartnerId ?? ''}
                          onChange={(e) => void overrideOrder(o.id, o.status, e.target.value)}
                          className="rounded-lg border border-forest/20 bg-white px-2 py-1 text-xs font-semibold"
                        >
                          <option value="">Unassigned</option>
                          {riders.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name || r.email} ({r.vehicleType || 'Rider'})
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3">
                        <select
                          aria-label={`Force status for order #${o.id}`}
                          value={o.status}
                          onChange={(e) =>
                            void overrideOrder(o.id, e.target.value as MarketOrder['status'])
                          }
                          className="rounded-lg border border-teal/30 bg-white px-2 py-1 text-xs font-bold text-forest"
                        >
                          {(['New order', 'Accepted', 'Picked up', 'Delivered', 'Delayed'] as const).map(
                            (st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ),
                          )}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>
        )}

        {tab === 'listings' && (
          <section className="overflow-x-auto rounded-3xl border border-forest/10 bg-white p-6">
            <h2 className="mb-4 font-editorial text-2xl font-semibold">
              All Marketplace Produce &amp; Tree Listings ({listings.length})
            </h2>
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-forest/15 text-xs uppercase text-forest/70">
                  <th className="py-2">Produce / Tree</th>
                  <th className="py-2">Grower &amp; PIN</th>
                  <th className="py-2">Category &amp; Unit</th>
                  <th className="py-2">Price</th>
                  <th className="py-2">Stock</th>
                  <th className="py-2">Admin Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-forest/10">
                {listings.map((item) => (
                  <tr key={item.id}>
                    <td className="py-3 font-bold">{item.name}</td>
                    <td className="py-3 text-xs">
                      <strong>{item.grower}</strong> · PIN {item.postcode}
                      {item.ownerEmail && <p className="text-forest/70">{item.ownerEmail}</p>}
                    </td>
                    <td className="py-3 text-xs uppercase">
                      {item.category} · / {item.unit}
                    </td>
                    <td className="py-3 font-bold">{money(item.price)}</td>
                    <td className="py-3 font-bold text-teal">{item.stock}</td>
                    <td className="py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void updateListing(item.id, { stock: item.stock + 5 })}
                          className="rounded bg-teal px-2.5 py-1 text-xs font-bold text-white"
                        >
                          +5 Stock
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void updateListing(item.id, { stock: 0 })}
                          className="rounded border border-forest/20 px-2.5 py-1 text-xs font-bold"
                        >
                          Pause (0)
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void updateListing(item.id, { op: 'delete' })}
                          className="rounded bg-harvest/15 px-2.5 py-1 text-xs font-bold text-forest"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {tab === 'users' && (
          <section className="overflow-x-auto rounded-3xl border border-forest/10 bg-white p-6">
            <h2 className="mb-4 font-editorial text-2xl font-semibold">Accounts, Sellers &amp; Delivery Partners</h2>
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-forest/15 text-xs uppercase text-forest/70">
                  <th className="py-2">User</th>
                  <th className="py-2">Selling Point / Vehicle</th>
                  <th className="py-2">18+ KYC, Aadhaar &amp; Licence</th>
                  <th className="py-2">Location / GPS</th>
                  <th className="py-2">Roles &amp; KYC Approval</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-forest/10">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3">
                      <strong>{u.name || u.email}</strong>
                      <p className="text-xs text-forest/70">{u.email} {u.phone ? `· ${u.phone}` : ''}</p>
                    </td>
                    <td className="py-3 text-xs">
                      {u.businessName && <div>Seller: <strong>{u.businessName}</strong></div>}
                      {u.vehicleType && <div>Vehicle: <strong>{u.vehicleType}</strong> {u.vehicleNumber}</div>}
                    </td>
                    <td className="py-3 text-xs space-y-1">
                      <div>
                        Age:{' '}
                        <strong>
                          {u.age !== null && u.age !== undefined ? `${u.age} yrs` : 'Not set'}
                        </strong>{' '}
                        {u.age !== null && u.age !== undefined && u.age >= 18 && (
                          <span className="rounded bg-leaf/25 px-1.5 py-0.5 text-[10px] font-bold text-teal">18+</span>
                        )}
                      </div>
                      {u.aadhaarMasked && <div>Aadhaar: <strong>{u.aadhaarMasked}</strong> ({u.aadhaarPhone})</div>}
                      {u.addressProofType && <div>Proof: {u.addressProofType}</div>}
                      {u.drivingLicenceNumber && (
                        <div>
                          DL: <strong>{u.drivingLicenceNumber}</strong> (exp {u.drivingLicenceExpiry || '—'})
                          {u.dlExpiryStatus?.status === 'expired' && (
                            <span className="ml-1.5 rounded bg-harvest/20 px-1.5 py-0.5 text-[10px] font-extrabold text-forest">
                              EXPIRED · BLOCKED
                            </span>
                          )}
                          {(u.dlExpiryStatus?.status === 'expiring_7d' || u.dlExpiryStatus?.status === 'expiring_30d') && (
                            <span className="ml-1.5 rounded bg-harvest/15 px-1.5 py-0.5 text-[10px] font-extrabold text-harvest">
                              Expires in {u.dlExpiryStatus.daysLeft}d
                            </span>
                          )}
                        </div>
                      )}
                      <div className="flex flex-wrap gap-2">
                        {u.aadhaarDocUrl && <a href={u.aadhaarDocUrl} target="_blank" rel="noreferrer" className="text-teal underline">Aadhaar Doc ↗</a>}
                        {u.addressProofDocUrl && <a href={u.addressProofDocUrl} target="_blank" rel="noreferrer" className="text-teal underline">Address Doc ↗</a>}
                        {u.drivingLicenceDocUrl && <a href={u.drivingLicenceDocUrl} target="_blank" rel="noreferrer" className="text-teal underline">DL Doc ↗</a>}
                      </div>
                    </td>
                    <td className="py-3 text-xs">
                      {u.locationAddress || '—'} {u.postcode ? `(${u.postcode})` : ''}
                      {u.latitude !== null && u.longitude !== null && (
                        <div className="font-bold text-teal">
                          GPS {u.locationEnabled ? 'ON' : 'Saved'}: {u.latitude}, {u.longitude}
                        </div>
                      )}
                    </td>
                    <td className="py-3 space-y-2">
                      <div className="flex flex-wrap gap-1.5">
                        {(['customer', 'grower', 'delivery'] as const).map((r) => {
                          const has = u.roles.includes(r)
                          return (
                            <button
                              key={r}
                              type="button"
                              onClick={() => void toggleUserRole(u, r)}
                              className={`rounded-full px-3 py-1 text-xs font-bold ${has ? 'bg-teal text-white' : 'border border-forest/20 text-forest/70'}`}
                            >
                              {r}
                            </button>
                          )
                        })}
                      </div>
                      {(u.roles.includes('grower') || u.roles.includes('delivery')) && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`rounded px-2 py-0.5 text-[11px] font-extrabold uppercase ${u.kycStatus === 'verified' ? 'bg-leaf/25 text-teal' : u.kycStatus === 'rejected' ? 'bg-harvest/20 text-forest' : 'bg-cream text-forest'}`}>
                            KYC: {u.kycStatus || 'pending'}
                          </span>
                          <button type="button" onClick={() => void verifyKyc(u, 'verified')} className="rounded bg-teal px-2 py-0.5 text-[11px] font-bold text-white">Approve</button>
                          <button type="button" onClick={() => void verifyKyc(u, 'rejected')} className="rounded border border-forest/25 px-2 py-0.5 text-[11px] font-bold">Reject</button>
                        </div>
                      )}
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void impersonateUser(u)}
                          className="rounded border border-teal/35 bg-white px-2.5 py-0.5 text-[11px] font-bold text-teal hover:bg-teal/5"
                        >
                          Enter Account ↗
                        </button>
                        {u.email !== 'partner@zenvego.local' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void deleteUserAccount(u)}
                            className="rounded bg-harvest/15 px-2.5 py-0.5 text-[11px] font-bold text-forest hover:bg-harvest/25"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {tab === 'integrations' && (
          <form onSubmit={saveSettings} className="max-w-2xl space-y-4 rounded-3xl border border-forest/10 bg-white p-6">
            <h2 className="font-editorial text-2xl font-semibold">Domain, Google Sign-In &amp; Google Maps</h2>
            <p className="text-sm text-forest/75">
              Configured for <strong>zenvego.in</strong> and <strong>zenvego.in@gmail.com</strong>. Add Google Cloud OAuth &amp; Maps API keys below when ready for production.
            </p>
            <label className="block text-sm font-bold">
              Primary Domain
              <input
                value={settings.brandDomain}
                onChange={(e) => setSettings({ ...settings, brandDomain: e.target.value })}
                className={`${fieldStyle} mt-1`}
              />
            </label>
            <label className="block text-sm font-bold">
              Support / Google Account Email
              <input
                type="email"
                value={settings.supportEmail}
                onChange={(e) => setSettings({ ...settings, supportEmail: e.target.value })}
                className={`${fieldStyle} mt-1`}
              />
            </label>
            <label className="block text-sm font-bold">
              Google Maps JavaScript API Key
              <input
                value={settings.googleMapsApiKey}
                onChange={(e) => setSettings({ ...settings, googleMapsApiKey: e.target.value })}
                placeholder="AIzaSy... (leave blank for free OpenStreetMap + OSRM)"
                className={`${fieldStyle} mt-1`}
              />
            </label>
            <label className="block text-sm font-bold">
              Google OAuth Client ID (Redirect URI: <code>https://{settings.brandDomain}/auth/google/callback</code>)
              <input
                value={settings.googleClientId}
                onChange={(e) => setSettings({ ...settings, googleClientId: e.target.value })}
                placeholder="xxxx.apps.googleusercontent.com"
                className={`${fieldStyle} mt-1`}
              />
            </label>
            <label className="block text-sm font-bold">
              Google OAuth Client Secret {settings.googleClientSecretConfigured && <span className="text-teal">(Configured)</span>}
              <input
                type="password"
                value={googleSecretDraft}
                onChange={(e) => setGoogleSecretDraft(e.target.value)}
                placeholder={settings.googleClientSecretConfigured ? '•••••••• (enter new value to replace)' : 'GOCSPX-...'}
                className={`${fieldStyle} mt-1`}
              />
            </label>
            <button disabled={busy} className={solid}>
              {busy ? 'Saving…' : 'Save integration settings'}
            </button>
          </form>
        )}
      </main>
    </div>
  )
}
