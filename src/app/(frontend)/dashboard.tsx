'use client'

import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { approximate, categories, listingUnits } from '@/lib/local-market'
import type { Category, CustomerAccount, MarketItem, MarketLocation, Point } from '@/lib/local-market'
import { AddressPicker, CustomerSettings, useDeviceLocation, useVoiceAssistant, voiceLanguages, voiceQuery } from './customer-tools'

const glyphs = {
  leaf: <><path d="M20 4c-9-1-15 3-15 9a5 5 0 0 0 5 5c6 0 10-5 10-14Z"/><path d="M3 21c3-5 6-8 12-12"/></>,
  basket: <><path d="M3 10h18l-2 9H5l-2-9Zm4 0 4-6m6 6-4-6M9 13v3m6-3v3"/></>,
  scooter: <><circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="M9 17h4l3-9-1-3h-3M4 14l2-4h5l2 3m3-5 3 4"/></>,
  arrow: <path d="M4 12h15m-6-6 6 6-6 6"/>,
  check: <path d="m5 12 4 4L19 6"/>,
  phone: <><rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 17h2"/></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/></>,
  pin: <><path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
  globe: <><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/></>,
  chevron: <path d="m6 9 6 6 6-6"/>,
  lock: <><rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v2"/></>,
  mic: <><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2m-7 9v3m-3 0h6"/></>,
  search: <><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></>,
  home: <path d="m3 10 9-7 9 7v10h-6v-6H9v6H3Z"/>,
  box: <><path d="m3 7 9-4 9 4v10l-9 4-9-4V7Zm0 0 9 4 9-4m-9 4v10m-4-16 9 4"/></>,
  user: <><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2"/></>,
  spark: <><path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5L12 2Z"/></>,
  plus: <path d="M12 5v14M5 12h14"/>,
  minus: <path d="M5 12h14"/>,
  camera: <><path d="M3 7h5l2-3h4l2 3h5v13H3Z"/><circle cx="12" cy="13" r="3"/></>,
  navigate: <path d="m3 11 18-8-8 18-2-8-8-2Z"/>,
  chart: <path d="M4 4v16h16M8 15v-3m5 3V8m5 7V5"/>,
  swap: <path d="M3 8h17m-4-4 4 4-4 4m5 4H4m4-4-4 4 4 4"/>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  star: <path d="m12 3 2.7 5.6 6.3.9-4.5 4.4 1 6.2-5.5-3-5.5 3 1-6.2L3 9.5l6.3-.9L12 3Z"/>,
}
type IconName = keyof typeof glyphs
export function Icon({ name, size = 20, className = '' }: { name: IconName; size?: number; className?: string }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}>{glyphs[name]}</svg>
}

const roles = [
  { name: 'Customer', icon: 'basket', action: 'I want to Buy' },
  { name: 'Home Grower', icon: 'leaf', action: 'I want to Sell' },
  { name: 'Delivery Partner', icon: 'scooter', action: 'I want to Deliver' },
] as const
const primary = 'flex min-h-11 items-center justify-center gap-2 rounded-xl bg-teal px-4 text-sm font-bold text-white hover:bg-forest disabled:cursor-not-allowed disabled:bg-forest/50'
const secondary = 'flex min-h-11 items-center justify-center gap-2 rounded-xl border border-teal/20 bg-white px-4 text-sm font-bold text-teal hover:bg-teal/5'
const card = 'rounded-2xl border border-forest/12 bg-white'

export function Brand() {
  const [logoFailed, setLogoFailed] = useState(false)
  return <span className="inline-flex items-center gap-2.5" aria-label="Zenvego">
    {logoFailed ? <span className="grid size-11 place-items-center rounded-full bg-cream text-teal"><Icon name="leaf"/></span> : <Image src="/zenvego-logo.webp" alt="" loading="eager" width={44} height={44} className="size-11 rounded-full object-cover" onError={() => setLogoFailed(true)}/>}
    <span className="text-[27px] leading-none font-extrabold tracking-[-0.065em]">zenvego</span>
  </span>
}

function Photo({ src, alt = '', className = '' }: { src: string; alt?: string; className?: string }) {
  const [failed, setFailed] = useState(false)
  return failed ? <div className={`${className} grid place-items-center bg-teal/10 text-teal`} role={alt ? 'img' : undefined} aria-label={alt || undefined}><Icon name="leaf" size={32}/></div> : <Image src={src} alt={alt} width={src === "/harvest.webp" ? 1024 : 512} height={src === "/harvest.webp" ? 1280 : 512} sizes="(max-width: 767px) 50vw, 30vw" unoptimized={src.startsWith("data:")} className={className} onError={() => setFailed(true)}/>
}

const nav: { label: string; icon: IconName }[][] = [
  [{ label: 'Market', icon: 'home' }, { label: 'Tracking', icon: 'box' }, { label: 'Cart', icon: 'basket' }],
  [{ label: 'Overview', icon: 'home' }, { label: 'My Items', icon: 'box' }, { label: 'Orders', icon: 'chart' }],
  [{ label: 'Current Delivery', icon: 'scooter' }, { label: 'Route Map', icon: 'pin' }, { label: 'History', icon: 'clock' }],
]
type OrderState = 'New order' | 'Accepted' | 'Delayed' | 'Rejected' | 'Picked up' | 'Delivered'
type Order = { id: number; items: string; total: number; status: OrderState }

function RouteMap({ moving }: { moving: boolean }) {
  const streets = ['M-20 65 230 56 441 75 721 58','M-10 153 135 167 306 130 455 146 720 116','M-10 226 186 208 323 222 490 199 720 224','M-20 312 129 293 330 304 460 315 720 286','M62 -20 83 100 58 220 75 360','M175 -20 184 83 158 166 206 260 188 360','M319 -20 283 72 302 135 307 240 327 360','M449 -20 421 73 439 147 408 250 424 360','M590 -20 561 74 568 140 530 235 563 360','M662 -20 640 98 656 202 630 360','M-20 118 148 223 267 346','M385 -20 492 107 548 191 700 275']
  return <div className="relative h-[310px] overflow-hidden bg-[#eef1e8] sm:h-[350px]">
    <svg aria-label="Illustrated example delivery route" role="img" viewBox="0 0 700 350" preserveAspectRatio="xMidYMid slice" className="h-full w-full">
      <defs><pattern id="blocks" width="47" height="35" patternUnits="userSpaceOnUse"><path fill="#005F56" fillOpacity=".035" d="M4 4h32v21H4z"/></pattern></defs>
      <rect width="700" height="350" fill="url(#blocks)"/>
      <path d="m194 11 85-6-15 55-75-5Zm259 219 56-12 18 63-75 12ZM91 225l64-9 39 61-99 8Z" fill="#76B82A" opacity=".22"/>
      {streets.map(d => <path key={d} d={d} stroke="white" strokeWidth="9" fill="none"/>)}
      <path d="M-20 269 115 244 227 254 367 185 495 167 720 183" stroke="white" strokeWidth="16" fill="none"/>
      <text x="205" y="46" fill="#0A3631" fontSize="14" fontWeight="700">Pickup area</text>
      <text x="353" y="275" fill="#0A3631" fontSize="14" fontWeight="700">Drop-off area</text>
      <path d="M174 210 225 215 303 171 302 135 358 135 438 147 502 132" fill="none" stroke="white" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M174 210 225 215 303 171 302 135 358 135 438 147 502 132" fill="none" stroke="#1F8A4C" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round"/>
      <circle cx="174" cy="210" r="9" stroke="white" strokeWidth="3" fill="#005F56"/><circle cx="502" cy="132" r="9" stroke="white" strokeWidth="3" fill="#005F56"/>
      <g className={`[transform:translate(358px,135px)] ${moving ? 'motion-safe:animate-[scoot_6s_linear_infinite_alternate]' : ''}`}>
        <circle r="19" fill="#005F56" stroke="white" strokeWidth="3"/>
        <g transform="translate(-12 -12)" stroke="white" strokeWidth="1.7" fill="none" strokeLinecap="round" strokeLinejoin="round">{glyphs.scooter}</g>
      </g>
    </svg>
    <span className="absolute top-4 left-4 flex items-center gap-2 rounded-full bg-white px-3 py-2 text-xs font-extrabold shadow"><span className="size-2 rounded-full bg-leaf"/>{moving ? 'LIVE ROUTE PREVIEW' : 'ROUTE PREVIEW'}</span>
  </div>
}

function SectionHeading({ kicker, title, children }: { kicker: string; title: string; children?: ReactNode }) {
  return <div className="mb-5 flex flex-wrap items-end justify-between gap-3"><div><p className="mb-1.5 text-xs font-extrabold tracking-[0.15em] text-teal">{kicker}</p><h1 className="text-[29px] leading-tight font-extrabold tracking-[-0.05em] sm:text-[38px]">{title}</h1></div>{children}</div>
}

const marketButton = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-teal px-4 text-sm font-bold text-white hover:bg-forest focus-visible:outline-teal disabled:bg-forest/65'
const marketLink = 'inline-flex min-h-11 items-center gap-2 text-sm font-bold text-teal underline-offset-4 hover:underline'

function MarketStall() {
  return <svg aria-hidden="true" viewBox="0 0 240 128" className="h-28 w-52 max-w-full text-teal" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M24 113h192M60 112V56m120 56V56M70 23h100l19 25H51l19-25Z"/>
    <path d="M51 48v5a12 12 0 0 0 23 0 12 12 0 0 0 23 0 12 12 0 0 0 23 0 12 12 0 0 0 23 0 12 12 0 0 0 23 0 12 12 0 0 0 23 0v-5M74 48l12-25m11 25 7-25m16 25V23m23 25-7-25m30 25-12-25"/>
    <path d="M60 90h120m-120 8h120M77 90l4-12h30l4 12m18 0 4-12h23l4 12M91 77c-4-8 0-12 6-13 1 6 0 10-6 13Zm10 0c1-7 5-9 10-8m35 9c-6-4-5-9 0-12 4 4 5 8 0 12Zm6 0c0-5 3-8 8-8"/>
    <path d="M35 95c-9-7-9-13-7-19 7 3 10 10 7 19Zm1-1c4-9 8-11 14-10-1 7-7 10-14 10Zm-1 1v17m169-33v33m-6-27 6-6 6 6"/>
  </svg>
}

function MarketNotice({ title, description, children, illustration = false }: { title: string; description: string; children?: ReactNode; illustration?: boolean }) {
  return <div className="flex flex-col items-center border border-forest/15 bg-white px-4 py-9 text-center sm:px-8 sm:py-11">
    {illustration && <MarketStall/>}
    <h2 className="text-xl font-extrabold tracking-tight">{title}</h2>
    <p className="mt-2 max-w-[43ch] text-sm leading-relaxed">{description}</p>
    {children && <div className="mt-4">{children}</div>}
  </div>
}

function ProduceForm({ onAdd, listen, onClose }: { onAdd: (produce: MarketItem) => void; listen: (next: (text: string) => void) => void; onClose: () => void }) {
  const [name, setName] = useState('')
  const [point, setPoint] = useState<Point>()
  const { locating, locate, geoNotice } = useDeviceLocation()
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (saving) return
    if (!point) { setError('Share the current location at your produce pickup area.'); return }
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
        if (!context) { source.close(); throw new Error('Couldn’t process the photo.') }
        context.fillStyle = '#F9F8F3'
        context.fillRect(0, 0, canvas.width, canvas.height)
        context.drawImage(source, 0, 0, canvas.width, canvas.height)
        source.close()
        const image = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', .86))
        if (!image) throw new Error('Couldn’t process the photo.')
        data.set('photo', image, 'produce.jpg')
      }
      const response = await fetch('/market', { method: 'POST', body: data })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error)
      onAdd(result.item)
    } catch (err) { setError(err instanceof Error ? err.message : 'Couldn’t publish listing.') }
    finally { setSaving(false) }
  }
  const inputStyle = 'mt-1 block min-h-11 w-full rounded-md border border-forest/30 px-3 text-base'
  return <form className="space-y-4" onSubmit={submit}>
    <label className="block text-sm font-bold">Listing name<input name="name" required maxLength={90} value={name} onChange={e => setName(e.target.value)} className={inputStyle}/></label>
    <button type="button" className={secondary} onClick={() => listen(setName)}><Icon name="mic"/> Voice input</button>
    <label className="block text-sm font-bold">Garden or shop name<input name="grower" required maxLength={80} className={inputStyle}/></label>
    <label className="block text-sm font-bold">Category<select name="category" className={inputStyle}>{categories.map(category => <option key={category.value} value={category.value}>{category.label}</option>)}</select></label>
    <div className="grid grid-cols-2 gap-3">
      <label className="text-sm font-bold">Price (₹)<input name="price" required type="number" min="1" max="100000" className={inputStyle}/></label>
      <label className="text-sm font-bold">Stock<input name="stock" required type="number" min="0" max="10000" className={inputStyle}/></label>
    </div>
    <label className="block text-sm font-bold">Unit<select name="unit" className={inputStyle}>{listingUnits.map(unit => <option key={unit}>{unit}</option>)}</select></label>
    <label className="block text-sm font-bold">Pickup PIN code<input name="postcode" inputMode="numeric" maxLength={6} pattern="[1-9][0-9]{5}" required className={inputStyle}/></label>
    <button type="button" className={secondary} onClick={() => locate(setPoint)} disabled={locating}><Icon name="navigate" size={16}/>{locating ? 'Locating…' : point ? 'Refresh pickup location' : 'Use current pickup location'}</button>
    <p role="status" className="text-sm">{geoNotice || (point ? 'Pickup area attached.' : 'Only an approximate pickup area is used for nearby search.')}</p>
    <label className="block text-sm font-bold">Listing photo (optional)<input name="photo" type="file" accept="image/jpeg,image/png,image/webp" className="mt-1 block min-h-11 w-full pt-2"/></label>
    {error && <p role="alert" className="text-sm font-bold">{error}</p>}
    <div className="flex flex-wrap gap-2"><button type="submit" disabled={saving} className={primary}>{saving ? 'Publishing…' : 'Publish listing'}</button><button type="button" onClick={onClose} className={secondary}>Cancel</button></div>
  </form>
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return <dialog ref={ref} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose() }} onClick={(e) => { if (e.target === e.currentTarget) onClose() }} className="m-auto max-h-[90svh] w-[min(92vw,510px)] rounded-xl bg-white p-5 text-forest shadow-2xl backdrop:bg-forest/55 sm:p-7">
    <div className="mb-4 flex items-center justify-between gap-2"><h2 className="font-editorial text-[29px] leading-none tracking-tight">{title}</h2><button className="grid size-11 shrink-0 place-items-center rounded-full bg-cream" aria-label="Close" onClick={onClose}><Icon name="close"/></button></div>
    {children}
  </dialog>
}

export function Dashboard({ role, allowed, changeRole, signOut }: { role: number; allowed: number[]; changeRole: (role: number) => void; signOut: () => void }) {
  const [view, setView] = useState(0)
  const [profile, setProfile] = useState(false)
  const profileButton = useRef<HTMLButtonElement>(null)
  const [modal, setModal] = useState<'location' | 'produce' | 'account' | 'voice' | null>(null)
  const [location, setLocation] = useState<MarketLocation | null>(null)
  const [items, setItems] = useState<MarketItem[]>([])
  const [growerItems, setGrowerItems] = useState<MarketItem[]>([])
  const [basket, setBasket] = useState<Record<string, { item: MarketItem; qty: number }>>({})
  const [category, setCategory] = useState<Category | 'all'>('all')
  const [marketLoading, setMarketLoading] = useState(false)
  const [marketError, setMarketError] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [account, setAccount] = useState<CustomerAccount | null>(null)
  const [accountError, setAccountError] = useState('')
  const [accountTab, setAccountTab] = useState<'profile' | 'addresses' | 'add'>('profile')
  const [search, setSearch] = useState('')
  const [online, setOnline] = useState(true)
  const [swipe, setSwipe] = useState(0)
  const [orders, setOrders] = useState<Order[]>([{ id: 1042, items: 'Heirloom Tomatoes · Garden Spinach', total: 105, status: 'New order' }])
  const { voice, setVoice, listen, cancel, listening, language, setLanguage } = useVoiceAssistant()
  const [heard, setHeard] = useState('')
  const [voiceDraft, setVoiceDraft] = useState('')
  useEffect(() => {
    if (role !== 0) return
    const controller = new AbortController()
    fetch('/account', { signal: controller.signal, cache: 'no-store' }).then(async response => {
      const body = await response.json()
      if (!response.ok) throw new Error(body.error)
      if (!controller.signal.aborted) { setAccount(body); setAccountError('') }
    }).catch((err: Error) => { if (!controller.signal.aborted) setAccountError(err.message || 'Couldn’t load your account.') })
    return () => controller.abort()
  }, [role, refresh])
  useEffect(() => {
    if (role === 0 && !location || role === 2) return
    const controller = new AbortController()
    setMarketLoading(true)
    setMarketError('')
    fetch('/market', role === 0 ? {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
      body: JSON.stringify({ postcode: location?.postcode, point: location?.point ? approximate(location.point) : undefined }),
    } : { signal: controller.signal, cache: 'no-store' }).then(async response => {
      const body = await response.json()
      if (!response.ok) throw new Error(body.error)
      if (!controller.signal.aborted) {
        if (role === 0) setItems(body.items)
        else setGrowerItems(body.items)
      }
    }).catch((err: Error) => {
      if (!controller.signal.aborted) setMarketError(err.message || 'Couldn’t load the market.')
    }).finally(() => { if (!controller.signal.aborted) setMarketLoading(false) })
    return () => controller.abort()
  }, [role, location, refresh])
  const order = orders[0]
  const status = order.status
  const moving = status === 'Picked up'
  const cartItems = Object.values(basket).filter(entry => entry.qty > 0)
  const count = cartItems.reduce((sum, entry) => sum + entry.qty, 0)
  const total = cartItems.reduce((sum, entry) => sum + entry.item.price * entry.qty, 0)
  const results = items.filter(item => (category === 'all' || item.category === category)
    && `${item.name} ${item.grower} ${item.category}`.toLowerCase().includes(search.trim().toLowerCase()))
  const filtered = Boolean(search.trim() || category !== 'all')
  const canPickup = online && ['New order', 'Accepted', 'Delayed'].includes(status)
  const eta = status === 'Delivered' ? 'Delivered' : status === 'Rejected' ? 'Order declined' : moving ? '12 min' : status === 'Delayed' ? '35 min' : '24 min'
  function selectView(next: number) { setView(next); setProfile(false); cancel(); window.scrollTo(0, 0) }
  function openAccount(tab: typeof accountTab) { setProfile(false); setAccountTab(tab); setModal('account') }
  function useLocation(next: MarketLocation) { setItems([]); setMarketLoading(true); setLocation(next); setModal(null); selectView(0) }
  function openVoice() { setVoiceDraft(''); setModal('voice') }
  function clearFilters() { setSearch(''); setCategory('all'); setHeard('') }
  function closeVoice() { cancel(); setModal(null) }
  function applyVoice() {
    if (!voiceDraft.trim()) return
    const command = voiceQuery(voiceDraft)
    setSearch(command.term); setCategory(command.category); setHeard(voiceDraft); closeVoice(); selectView(0)
  }
  function switchRole(next: number) { if (!allowed.includes(next)) return; changeRole(next); selectView(0); profileButton.current?.focus() }
  function updateOrder(next: OrderState) { setOrders(prev => prev.map((item, i) => i === 0 ? { ...item, status: next } : item)); setSwipe(0) }
  function quantity(item: MarketItem, amount: number) {
    setBasket(prev => ({ ...prev, [item.id]: { item, qty: Math.max(0, Math.min(item.stock, (prev[item.id]?.qty ?? 0) + amount)) } }))
  }
  function checkout() {
    setOrders(prev => [{ id: prev[0].id + 1, items: cartItems.map(({ item, qty }) => `${item.name} × ${qty}`).join(' · '), total, status: 'New order' }, ...prev])
    setBasket({})
    selectView(1)
  }
  const mapPanel = <section className={`${card} overflow-hidden max-sm:-mx-4 max-sm:rounded-none max-sm:border-x-0`}>
    <RouteMap moving={moving}/>
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-t-2xl p-4 sm:p-5"><div><p className="text-xs font-extrabold tracking-widest text-teal">ESTIMATED ARRIVAL</p><p className="mt-1 text-2xl font-extrabold tracking-tight">{eta}</p></div><span className="rounded-full bg-leaf px-3 py-2 text-xs font-extrabold">{status}</span></div>
  </section>
  const customer = role === 0
  const customerTabs = nav[0].map((item, i) => ({ ...item, i, action: () => selectView(i) }))
  customerTabs.splice(2, 0, { label: 'Voice', icon: 'mic', i: -1, action: openVoice })
  customerTabs.push({ label: 'Account', icon: 'user', i: 3, action: () => openAccount('profile') })
  return <div className={`min-h-svh pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-0 ${customer ? 'bg-cream' : ''}`}>
    <header className="relative z-20 border-b border-forest/10 bg-white">
      <div className={`mx-auto flex max-w-[1536px] flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-8 lg:gap-5 ${customer ? 'lg:px-9' : ''}`}>
        <button aria-label="Zenvego dashboard" onClick={() => selectView(0)} className="flex min-h-11 items-center"><Brand/></button>
        {customer && <button onClick={() => setModal('location')} aria-label={location ? `Change shopping location: ${location.label}` : 'Set shopping location'} className="ml-auto flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-md px-1.5 text-left text-sm font-bold text-teal hover:bg-cream sm:ml-4 sm:justify-start"><Icon name="pin" size={19}/><span className="hidden max-w-[145px] truncate min-[360px]:block">{location?.label ?? 'Set location'}</span><Icon name="chevron" size={14} className="hidden sm:block"/></button>}
        <div className={`relative ml-auto flex items-center gap-1 sm:gap-2 ${customer ? 'max-sm:ml-0' : ''}`}>
          {customer && <button onClick={() => selectView(2)} aria-label={`Cart, ${count} items`} className="relative hidden size-11 place-items-center rounded-md bg-cream text-teal lg:grid"><Icon name="basket"/>{count > 0 && <span className="absolute -top-1 right-0 rounded-full bg-leaf px-1.5 text-xs font-extrabold text-forest">{count}</span>}</button>}
          {role === 2 && <button role="switch" aria-checked={online} onClick={() => setOnline(!online)} className="flex min-h-11 items-center gap-2 rounded-full bg-cream px-2.5 text-sm font-bold sm:px-4"><span className={`relative h-5 w-9 rounded-full ${online ? 'bg-leaf' : 'bg-forest/35'}`}><span className={`absolute top-0.5 size-4 rounded-full bg-forest transition-[left] ${online ? 'left-[18px]' : 'left-0.5'}`}/></span>{online ? 'Online' : 'Offline'}</button>}
          <button ref={profileButton} onClick={() => setProfile(!profile)} onKeyDown={e => { if (e.key === 'Escape') setProfile(false) }} aria-expanded={profile} aria-controls="profile-options" aria-label="Profile and settings" className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl px-1.5 text-teal hover:bg-teal/5 lg:px-2"><span className="grid size-8 place-items-center rounded-full bg-teal/10"><Icon name="user" size={17}/></span><span className="hidden max-w-32 truncate text-sm font-bold sm:block">{role === 0 && account?.name ? account.name : roles[role].name}</span><Icon name="chevron" size={15} className="hidden sm:block"/></button>
          {profile && <div id="profile-options" onKeyDown={e => { if (e.key === 'Escape') { setProfile(false); profileButton.current?.focus() } }} className={`${card} absolute top-full right-0 z-30 mt-2 w-60 p-2 shadow-xl`}>
            <div className="mx-2 my-2 inline-flex items-center gap-2 rounded-full bg-teal/10 px-3 py-1.5 text-xs font-extrabold text-teal"><Icon name="swap" size={15}/> {allowed.length > 1 ? 'Switch role' : roles[role].name}</div>
            {roles.map((item, i) => allowed.length > 1 && allowed.includes(i) && <button key={item.name} onClick={() => switchRole(i)} aria-current={role === i ? 'true' : undefined} className={`flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm font-bold ${role === i ? 'bg-teal text-white' : 'hover:bg-teal/5'}`}><Icon name={item.icon} size={17}/>{item.name}{role === i && <Icon name="check" size={16} className="ml-auto text-leaf"/>}</button>)}
            {role === 0 && <>
              <button onClick={() => openAccount('profile')} className="flex min-h-11 w-full items-center gap-2 rounded-md px-3 text-left text-sm font-bold hover:bg-cream"><Icon name="user" size={17}/> Personal details</button>
              <button onClick={() => openAccount('addresses')} className="flex min-h-11 w-full items-center gap-2 rounded-md px-3 text-left text-sm font-bold hover:bg-cream"><Icon name="pin" size={17}/> Saved addresses</button>
            </>}
            <button onClick={signOut} className="mt-1 min-h-11 w-full rounded-xl px-3 text-left text-sm font-bold hover:bg-cream">Sign out</button>
          </div>}
        </div>
      </div>
    </header>
    <div className={`mx-auto grid max-w-[1536px] ${customer ? 'lg:min-h-[calc(100svh-69px)] lg:grid-cols-[208px_minmax(0,1fr)] xl:grid-cols-[234px_minmax(0,1fr)]' : 'lg:grid-cols-12'}`}>
      {customer ? <aside className="lg:border-r lg:border-forest/15 lg:bg-white lg:px-5 lg:py-8">
        <p className="mb-3 hidden px-3 text-sm font-bold text-teal lg:block">Shop Zenvego</p>
        <nav aria-label="Customer navigation" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-forest/20 bg-white px-1 pb-[env(safe-area-inset-bottom)] lg:static lg:grid-cols-1 lg:gap-1 lg:border-0 lg:p-0">
          {customerTabs.map(tab => tab.i === -1 ?
            <button key={tab.label} onClick={tab.action} aria-label="Voice search" aria-haspopup="dialog" className="flex min-h-[62px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-md text-sm font-bold text-teal lg:hidden"><span className="-mt-4 grid size-12 place-items-center rounded-full bg-teal text-white ring-4 ring-white"><Icon name={tab.icon} size={21}/></span>{tab.label}</button>
            : <button key={tab.label} onClick={tab.action} aria-current={tab.i === view ? 'page' : undefined} aria-haspopup={tab.i === 3 ? 'dialog' : undefined} className={`relative flex min-h-[62px] min-w-0 flex-col items-center justify-center gap-1 px-0.5 text-center text-sm font-bold lg:min-h-11 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-md lg:px-3 ${tab.i === view ? 'bg-teal/9 text-teal' : 'hover:bg-cream'}`}>
            <span className="relative"><Icon name={tab.icon} size={19}/>{tab.i === 2 && count > 0 && <span className="absolute -top-2 left-full rounded-full bg-leaf px-1 text-xs font-extrabold text-forest lg:static lg:ml-2">{count}</span>}</span>{tab.label}
          </button>)}
        </nav>
      </aside> : <aside className="border-forest/10 lg:col-span-2 lg:border-r lg:p-4 xl:p-5">
        <p className="mb-3 hidden px-3 pt-5 text-xs font-extrabold tracking-[0.16em] text-teal lg:block">YOUR WORKSPACE</p>
        <nav aria-label={`${roles[role].name} navigation`} className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 gap-1 border-t border-forest/15 bg-white px-2 pt-1 pb-[max(env(safe-area-inset-bottom),0.25rem)] lg:static lg:grid-cols-1 lg:border-0 lg:bg-transparent lg:p-0">
          {nav[role].map((item, i) => <button key={item.label} onClick={() => selectView(i)} aria-current={view === i ? 'page' : undefined} className={`flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl px-1 py-1 text-center text-sm leading-tight font-bold lg:min-h-11 lg:flex-row lg:justify-start lg:gap-2 lg:px-3 lg:text-left ${view === i ? 'bg-teal text-white' : 'hover:bg-teal/7'}`}><Icon name={item.icon} size={18}/>{item.label}</button>)}
          <button onClick={() => { setProfile(!profile); profileButton.current?.focus(); window.scrollTo(0, 0) }} aria-expanded={profile} className="flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl px-1 text-sm font-bold hover:bg-teal/7 lg:hidden"><Icon name="user" size={18}/>Profile</button>
        </nav>
        <p className="mt-6 hidden px-3 text-sm text-forest/85 lg:block">Zenvego<br/>Neighbourhood market</p>
      </aside>}
      <main className={`min-w-0 p-4 sm:p-8 ${customer ? 'lg:px-9 lg:py-9 xl:px-12' : 'lg:col-span-10'}`}>
        <p role="status" className={voice && !modal ? 'mb-4 rounded-xl border border-teal/20 bg-white p-3 text-sm' : 'sr-only'}>{!modal ? voice : ''}</p>
        {role === 0 && view === 0 && <>
          <div className="mb-5 sm:mb-7">
            <h1 className="font-editorial text-[clamp(34px,5vw,54px)] leading-tight tracking-[-0.045em]">Neighbourhood market</h1>
            <p className="mt-1 text-sm leading-relaxed sm:text-base">Shop produce and plants listed by growers near you.</p>
          </div>
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_228px] lg:gap-6 xl:grid-cols-[minmax(0,1fr)_260px]">
            <section aria-label="Shopping area" className="flex flex-wrap items-center gap-3 border border-forest/15 bg-white p-4 lg:col-start-2 lg:row-start-1 lg:block lg:border-t-4 lg:border-t-teal lg:p-5">
              <div className="flex min-w-0 flex-1 items-start gap-2.5"><Icon name="pin" size={21} className="mt-0.5 text-teal"/><div className="min-w-0"><h2 className="text-sm font-extrabold">Shopping area</h2><p className="mt-1 text-sm break-words">{location?.label ?? 'No location selected'}</p></div></div>
              <button onClick={() => setModal('location')} className={`${marketLink} shrink-0 lg:mt-2`}>{location ? 'Change area' : 'Choose area'}<Icon name="arrow" size={16}/></button>
              <p className="hidden border-t border-forest/15 pt-3 text-sm leading-relaxed lg:block">{location?.point ? 'Showing growers within about 10 km of this location.' : location?.postcode ? `Showing listings with pickup PIN ${location.postcode}.` : 'Use a PIN code, a saved address or your current location.'}</p>
            </section>
            <section aria-label="Market listings" className="min-w-0 lg:col-start-1 lg:row-start-1">
              <div className="flex min-h-12 items-center gap-2.5 rounded-md border border-forest/30 bg-white px-3">
                <Icon name="search" size={19} className="text-teal"/><input value={search} onChange={e => { setSearch(e.target.value); setHeard('') }} placeholder="Search produce or growers" aria-label="Search the local market" className="min-h-11 min-w-0 flex-1 text-base placeholder:text-forest/75"/>
                <button onClick={openVoice} aria-label="Voice search" aria-haspopup="dialog" className="hidden size-11 shrink-0 place-items-center rounded-md text-teal hover:bg-cream lg:grid"><Icon name="mic" size={19}/></button>
              </div>
              <div role="group" className="mt-3 flex flex-wrap gap-x-2 sm:gap-x-4" aria-label="Shop by category">
                {[{ value: 'all' as const, label: 'All' }, ...categories].map(item => <button onClick={() => setCategory(item.value)} key={item.value} aria-pressed={category === item.value} className={`min-h-11 min-w-11 border-b-2 px-1 text-sm font-bold sm:px-2 ${category === item.value ? 'border-teal text-teal' : 'border-transparent hover:border-forest/30'}`}>{item.label}</button>)}
              </div>
              <div className="mt-4 flex min-h-11 flex-wrap items-center justify-between gap-x-3 border-t border-forest/15 pt-2">
                <p className="text-sm font-bold" role="status">{!location ? 'Nearby listings' : marketLoading ? 'Finding nearby listings…' : marketError ? 'Listings unavailable' : `${results.length} ${results.length === 1 ? 'listing' : 'listings'}${filtered ? ' found' : ' nearby'}`}</p>
                {filtered && <button onClick={clearFilters} className={marketLink}>Clear filters</button>}
              </div>
              {heard && <p className="mb-2 text-sm wrap-anywhere">Voice search: “{heard}”</p>}
              {!location ? <MarketNotice title="Find growers near you" description="Choose a shopping area to see what’s available locally." illustration/>
                : marketError ? <MarketNotice title="Couldn’t load listings" description={marketError}><button className={marketButton} onClick={() => setRefresh(value => value + 1)}>Try again</button></MarketNotice>
                : !marketLoading && results.length === 0 ? <MarketNotice title={items.length ? 'No matching listings' : 'No listings in this area yet'} description={items.length ? 'Try a different search or category.' : 'Try a nearby area or check back when growers have added listings.'} illustration><button className={marketLink} onClick={items.length ? clearFilters : () => setModal('location')}>{items.length ? 'Reset search' : 'Change shopping area'}<Icon name="arrow" size={16}/></button></MarketNotice> : null}
              {location && !marketLoading && !marketError && results.length > 0 && <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3">
                {results.map(item => <article key={item.id} className="flex min-w-0 flex-col overflow-hidden border border-forest/15 bg-white">
                  {item.image ? <Photo src={item.image} alt={item.name} className="aspect-[1.35] w-full object-cover"/> : <div className="grid aspect-[1.35] place-items-center bg-teal/10 text-teal"><Icon name="leaf" size={34}/></div>}
                  <div className="flex flex-1 flex-col p-3 sm:p-4">
                    <h2 className="text-base font-extrabold wrap-anywhere">{item.name}</h2><p className="mt-1 text-sm wrap-anywhere">{item.grower}</p>
                    <p className="mt-1 flex items-center gap-1 text-sm text-teal"><Icon name="pin" size={14}/>{item.distance === null ? 'In your PIN code' : item.distance < 1 ? 'Within 1 km' : `About ${Math.round(item.distance)} km away`}</p>
                    <div className="mt-auto pt-3"><div className="flex flex-wrap items-center justify-between gap-2 border-t border-forest/15 pt-3"><p className="text-sm"><strong className="text-base">₹{item.price}</strong> / {item.unit}</p><button onClick={() => quantity(item, 1)} disabled={(basket[item.id]?.qty ?? 0) >= item.stock} aria-label={`Add ${item.name} to cart`} className={`${marketButton} px-2.5`}><Icon name="plus" size={14}/>{basket[item.id]?.qty ? `Add (${basket[item.id].qty})` : 'Add'}</button></div></div>
                  </div>
                </article>)}
              </div>}
            </section>
          </div>
        </>}
        {role === 0 && view === 1 && <>
          <h1 className="mb-5 font-editorial text-4xl tracking-tight sm:text-5xl">Order tracking</h1>
          {orders.length < 2 ? <MarketNotice title="No orders to track" description="Place a demo order from your cart to try tracking. No real delivery will be booked."><button onClick={() => selectView(0)} className={marketButton}>Browse the market<Icon name="arrow" size={17}/></button></MarketNotice> :
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_280px]"><section className="overflow-hidden border border-forest/15 bg-white"><RouteMap moving={moving}/><p className="p-4 text-sm">Illustrated route for this demo order. Not live GPS.</p></section><aside className="self-start border border-forest/15 bg-white p-5"><p className="text-sm font-bold text-teal">Demo order #{order.id}</p><h2 className="mt-2 text-xl font-extrabold">{status}</h2><p className="mt-2 text-sm wrap-anywhere">{order.items}</p><div className="my-4 border-t border-forest/15"/><p className="flex items-center gap-2 text-sm font-bold"><Icon name="pin"/> {location?.label ?? 'No delivery location selected'}</p></aside></div>}
        </>}
        {role === 0 && view === 2 && <>
          <h1 className="mb-5 font-editorial text-4xl tracking-tight sm:text-5xl">Your cart</h1>
          {count === 0 ? <MarketNotice title="Your cart is empty" description="Add something from the market and it’ll show up here."><button onClick={() => selectView(0)} className={marketButton}>Browse the market<Icon name="arrow" size={17}/></button></MarketNotice> :
            <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_280px]">
              <ul className="divide-y divide-forest/15 border border-forest/15 bg-white px-4 sm:px-5" aria-label="Cart items">
                {cartItems.map(({ item, qty }) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div className="min-w-0"><p className="font-extrabold wrap-anywhere">{item.name}</p><p className="text-sm">₹{item.price} / {item.unit}</p></div><div className="flex items-center gap-2"><button className={`${secondary} w-11 rounded-md px-0`} onClick={() => quantity(item, -1)} aria-label={`Remove one ${item.name}`}><Icon name="minus" size={16}/></button><span className="text-sm font-bold">{qty}</span><button className={`${secondary} w-11 rounded-md px-0 disabled:opacity-60`} disabled={qty >= item.stock} onClick={() => quantity(item, 1)} aria-label={`Add one ${item.name}`}><Icon name="plus" size={16}/></button><strong className="ml-1 text-sm">₹{item.price * qty}</strong></div></li>)}
              </ul>
              <aside className="border border-forest/15 border-t-4 border-t-teal bg-white p-5"><h2 className="font-extrabold">Order summary</h2><p className="mt-3 flex justify-between text-sm"><span>{count} {count === 1 ? 'item' : 'items'}</span><strong>₹{total}</strong></p><button onClick={checkout} className={`${marketButton} mt-4 w-full`}>Place demo order<Icon name="arrow" size={17}/></button><p className="mt-2 text-sm">Demo only. No payment or delivery.</p></aside>
            </div>}
        </>}
        {role === 1 && <>
          <SectionHeading kicker="GROWER WORKSPACE" title={view === 0 ? 'Your garden at a glance' : view === 1 ? 'My items' : 'Orders'}><button className={primary} onClick={() => setModal('produce')}><Icon name="plus" size={18}/><span>Add Produce <span className="font-medium">(Photo or Voice)</span></span><span className="grid size-7 place-items-center rounded-full bg-leaf text-forest motion-safe:animate-[mic-pulse_2s_ease-out_infinite]"><Icon name="mic" size={15}/></span></button></SectionHeading>
          {view !== 1 && <article className="mb-6 rounded-3xl bg-teal p-5 text-white sm:p-8">
            <div className="flex items-center gap-2 text-sm font-bold"><span className="grid size-9 place-items-center rounded-xl bg-leaf text-forest"><Icon name="spark" size={18}/></span> AI Assistant</div>
            <h2 className="mt-4 text-2xl font-extrabold tracking-tight sm:text-3xl">{status === 'New order' ? 'New Order Received' : `Order ${status.toLowerCase()}`}</h2>
            <p className="mt-2 text-sm">#{order.id} · {order.items} · ₹{order.total}</p>
            {['New order', 'Delayed'].includes(status) && <div className="mt-4 flex flex-wrap gap-2">
              <button className={`${secondary} border-white`} onClick={() => updateOrder('Accepted')}><Icon name="check" size={16}/> Accept</button>
              <button className="min-h-11 rounded-xl border border-white/70 px-4 text-sm font-bold" onClick={() => updateOrder('Rejected')}>Reject</button>
              {status !== 'Delayed' && <button className="flex min-h-11 items-center gap-2 rounded-xl bg-harvest px-4 text-sm font-extrabold text-forest" onClick={() => updateOrder('Delayed')}><Icon name="clock" size={16}/> Delay</button>}
            </div>}
          </article>}
          {view !== 2 ? <section className={`${card} p-4 sm:p-6`}><h2 className="text-xl font-extrabold">My Items</h2><p className="mt-1 mb-3 text-sm">{marketLoading ? 'Loading your listings…' : marketError || (growerItems.length ? `${growerItems.length} listings in your neighbourhood market` : 'No listings yet. Add your first item to appear in nearby searches.')}</p>
            {marketError && <button className={secondary} onClick={() => setRefresh(value => value + 1)}>Try again</button>}
            {growerItems.map(item => <div key={item.id} className="flex items-center gap-3 border-t border-forest/10 py-3">
              {item.image ? <Photo src={item.image} className="size-12 shrink-0 rounded-lg object-cover"/> : <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-teal/10 text-teal"><Icon name="leaf"/></span>}
              <div className="min-w-0 flex-1"><p className="text-sm font-extrabold break-words">{item.name}</p><p className="text-sm">₹{item.price} / {item.unit}</p></div>
              <span className="shrink-0 rounded-full bg-leaf/25 px-2.5 py-1.5 text-xs font-extrabold">{item.stock} in stock</span>
            </div>)}
          </section> : <section className={`${card} p-5`}><h2 className="mb-3 text-xl font-extrabold">Order activity</h2>{orders.map(item => <div key={item.id} className="flex flex-wrap justify-between gap-2 border-t border-forest/10 py-3 text-sm"><span><strong>#{item.id}</strong> · {item.items}</span><strong>{item.status}</strong></div>)}</section>}
        </>}
        {role === 2 && <>
          <SectionHeading kicker="DELIVERY WORKSPACE" title={nav[2][view].label}/>
          {view === 2 ? <section className={`${card} p-5`}><h2 className="mb-3 text-xl font-extrabold">Completed deliveries</h2>{orders.filter(item => item.status === 'Delivered').length === 0 ? <p>No completed deliveries yet.</p> : orders.filter(item => item.status === 'Delivered').map(item => <p key={item.id} className="border-t border-forest/10 py-3 text-sm"><strong>#{item.id}</strong> · {item.items}</p>)}</section> :
            <div className="grid items-start gap-4 lg:grid-cols-12">
              <div className={`${view === 1 ? 'lg:order-2' : ''} space-y-4 lg:col-span-5`}>
                <section className={`${card} p-5`}><p className="text-xs font-extrabold tracking-widest text-teal">ORDER #{order.id} · {status.toUpperCase()}</p>
                  <div className="my-4 space-y-4">
                    <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-teal/10 text-teal"><Icon name="basket"/></span><div><p className="text-sm font-bold">Pickup · 0.8 km</p><p className="text-sm">Anita’s Terrace</p></div></div>
                    <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-teal/10 text-teal"><Icon name="pin"/></span><div><p className="text-sm font-bold">Drop-off · 2.4 km</p><p className="text-sm">{location?.label ?? 'Example drop-off'}</p></div></div>
                  </div>
                  <button onClick={() => selectView(view === 1 ? 0 : 1)} className={primary}><Icon name="navigate" size={17}/>{view === 1 ? 'Back to delivery' : 'Navigate'}</button>
                </section>
                <section className={`${card} p-4`}><div className="flex items-center gap-3"><button aria-label={listening ? 'Stop microphone' : 'Start voice assistant'} disabled={!canPickup} aria-pressed={listening} onClick={() => listen(text => { if (/^picked\s*up[.!]?$/i.test(text.trim())) setVoice('Heard “Picked up”. Confirm with the button below.'); else setVoice('Try saying “Picked up” or use the button below.') })} className="grid size-11 shrink-0 place-items-center rounded-full bg-leaf text-forest disabled:opacity-55"><Icon name="mic"/></button><div><p className="text-sm font-extrabold">Voice assistant</p><p className="text-sm">{canPickup ? 'Say “Picked up” when you collect' : !online ? 'Go online to update your delivery.' : 'Delivery status: ' + status}</p></div></div>{canPickup && <button onClick={() => { cancel(); updateOrder('Picked up') }} className={`${secondary} mt-3`}>Mark picked up</button>}</section>
              </div>
              <div className="space-y-4 lg:col-span-7">{mapPanel}<div className={`${card} p-4`}>
                <label htmlFor="delivery-swipe" className="block text-sm font-extrabold">Swipe to Mark Delivered</label>
                <input id="delivery-swipe" type="range" min={0} max={100} step={1} value={swipe} disabled={!moving || !online} onChange={e => { const value = Number(e.target.value); setSwipe(value); if (value === 100) updateOrder('Delivered') }} onPointerUp={() => setSwipe(0)} className="h-11 w-full accent-teal"/>
                <p className="text-sm">{status === 'Delivered' ? 'Delivered successfully.' : !online ? 'Go online to confirm delivery.' : moving ? 'Slide all the way right, or press End on the focused slider.' : 'Mark the order picked up to activate the slider.'}</p>
              </div></div>
            </div>}
        </>}
      </main>
    </div>
    {modal === 'location' && <Modal title="Where are you shopping?" onClose={() => setModal(null)}><AddressPicker addresses={account?.addresses ?? []} onUse={useLocation} onAdd={() => openAccount('add')}/></Modal>}
    {modal === 'account' && <Modal key={accountTab} title="Your account" onClose={() => setModal(null)}>
      {account ? <CustomerSettings account={account} update={setAccount} startAt={accountTab} onUse={useLocation}/> : <div role="status" className="text-sm">{accountError || 'Loading your account…'}{accountError && <button onClick={() => { setAccountError(''); setRefresh(value => value + 1) }} className={`${secondary} mt-3`}>Try again</button>}</div>}
    </Modal>}
    {modal === 'voice' && <Modal title="Search by voice" onClose={closeVoice}>
      <form onSubmit={e => { e.preventDefault(); applyVoice() }} className="space-y-4">
        <p className="text-sm leading-relaxed">Say a product or category, like “mango” or “plants”. You can edit what we hear before searching.</p>
        <label className="block text-sm font-bold">Speaking language<select value={language} disabled={listening} onChange={e => setLanguage(e.target.value)} className="mt-1 block min-h-11 w-full rounded-md border border-forest/30 px-3 text-base">{voiceLanguages.map(([locale, label]) => <option key={locale} value={locale}>{label}</option>)}</select></label>
        <button type="button" aria-pressed={listening} onClick={() => listen(setVoiceDraft)} className={`${secondary} w-full`}><Icon name="mic"/>{listening ? 'Stop listening' : 'Start microphone'}</button>
        {!!voice && <p role="status" className="rounded-md bg-cream p-3 text-sm">{voice}</p>}
        <label className="block text-sm font-bold">Search phrase<input value={voiceDraft} onChange={e => setVoiceDraft(e.target.value)} placeholder="Say or type what you’re looking for" className="mt-1 block min-h-11 w-full rounded-md border border-forest/30 px-3 text-base"/></label>
        <button className={primary} disabled={!voiceDraft.trim()}>Search market</button>
      </form>
    </Modal>}
    {modal === 'produce' && <Modal title="Add a market listing" onClose={() => { setModal(null); cancel() }}>
      {voice && <p role="status" className="mb-2 text-sm">{voice}</p>}
      <ProduceForm listen={listen} onAdd={item => { setGrowerItems(prev => [item, ...prev]); setModal(null); selectView(1) }} onClose={() => { setModal(null); cancel() }}/>
    </Modal>}
  </div>
}
