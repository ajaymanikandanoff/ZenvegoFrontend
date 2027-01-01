'use client'

import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'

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
  return <span className="inline-flex items-center gap-2.5" aria-label="Zenvego">
    <Image src="/zenvego-logo.webp" alt="" width={44} height={44} className="size-11 rounded-full object-cover"/>
    <span className="text-[27px] leading-none font-extrabold tracking-[-0.065em]">zenvego</span>
  </span>
}

function Photo({ src, alt = '', className = '' }: { src: string; alt?: string; className?: string }) {
  const [failed, setFailed] = useState(false)
  return failed ? <div className={`${className} grid place-items-center bg-teal/10 text-teal`} role={alt ? 'img' : undefined} aria-label={alt || undefined}><Icon name="leaf" size={32}/></div> : <Image src={src} alt={alt} width={src === "/harvest.webp" ? 1024 : 512} height={src === "/harvest.webp" ? 1280 : 512} sizes="(max-width: 767px) 50vw, 30vw" unoptimized={src.startsWith("data:")} className={className} onError={() => setFailed(true)}/>
}

type Produce = { id: number; name: string; grower: string; price: number; unit: string; distance: string; image: string; stock: number }
const initialItems: Produce[] = [
  { id: 1, name: 'Heirloom Tomatoes', grower: 'Anita’s Terrace', price: 65, unit: '500 g', distance: '0.8', image: '/tomatoes.webp', stock: 12 },
  { id: 2, name: 'Garden Spinach', grower: 'The Green Courtyard', price: 40, unit: '1 bunch', distance: '1.2', image: '/spinach.webp', stock: 8 },
  { id: 3, name: 'Sweet Carrots', grower: 'Anita’s Terrace', price: 55, unit: '500 g', distance: '0.8', image: '/carrots.webp', stock: 15 },
  { id: 4, name: 'Fresh Cucumbers', grower: 'Ravi’s Backyard', price: 45, unit: '500 g', distance: '1.6', image: '/cucumbers.webp', stock: 6 },
]
const nav: { label: string; icon: IconName }[][] = [
  [{ label: 'Marketplace', icon: 'home' }, { label: 'Live Tracking', icon: 'pin' }, { label: 'My Cart', icon: 'basket' }],
  [{ label: 'Overview', icon: 'home' }, { label: 'My Items', icon: 'box' }, { label: 'Orders', icon: 'chart' }],
  [{ label: 'Current Delivery', icon: 'scooter' }, { label: 'Route Map', icon: 'pin' }, { label: 'History', icon: 'clock' }],
]
type OrderState = 'New order' | 'Accepted' | 'Delayed' | 'Rejected' | 'Picked up' | 'Delivered'
type Order = { id: number; items: string; total: number; status: OrderState }
type Speech = { onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onerror: (() => void) | null; onend: (() => void) | null; start: () => void }
function useVoice() {
  const [voice, setVoice] = useState('')
  function listen(next: (text: string) => void) {
    const browser = window as Window & { SpeechRecognition?: new () => Speech; webkitSpeechRecognition?: new () => Speech }
    const Recognizer = browser.SpeechRecognition || browser.webkitSpeechRecognition
    if (!Recognizer) { setVoice('Voice isn’t available in this browser. You can type or use the on-screen controls.'); return }
    const service = new Recognizer()
    service.onresult = (e) => { next(e.results[0][0].transcript); setVoice('') }
    service.onerror = () => setVoice('Couldn’t use the microphone. Try the on-screen controls.')
    service.onend = () => setVoice((text) => text === 'Listening…' ? 'No speech heard. Try again or use the on-screen controls.' : text)
    setVoice('Listening…')
    try { service.start() } catch { setVoice('The microphone couldn’t start.') }
  }
  return { voice, setVoice, listen }
}

function RouteMap({ moving }: { moving: boolean }) {
  const streets = ['M-20 65 230 56 441 75 721 58','M-10 153 135 167 306 130 455 146 720 116','M-10 226 186 208 323 222 490 199 720 224','M-20 312 129 293 330 304 460 315 720 286','M62 -20 83 100 58 220 75 360','M175 -20 184 83 158 166 206 260 188 360','M319 -20 283 72 302 135 307 240 327 360','M449 -20 421 73 439 147 408 250 424 360','M590 -20 561 74 568 140 530 235 563 360','M662 -20 640 98 656 202 630 360','M-20 118 148 223 267 346','M385 -20 492 107 548 191 700 275']
  return <div className="relative h-[310px] overflow-hidden bg-[#eef1e8] sm:h-[350px]">
    <svg aria-label="Illustrated delivery route from Anita’s Terrace to Jubilee Hills" role="img" viewBox="0 0 700 350" preserveAspectRatio="xMidYMid slice" className="h-full w-full">
      <defs><pattern id="blocks" width="47" height="35" patternUnits="userSpaceOnUse"><path fill="#005F56" fillOpacity=".035" d="M4 4h32v21H4z"/></pattern></defs>
      <rect width="700" height="350" fill="url(#blocks)"/>
      <path d="m194 11 85-6-15 55-75-5Zm259 219 56-12 18 63-75 12ZM91 225l64-9 39 61-99 8Z" fill="#76B82A" opacity=".22"/>
      {streets.map(d => <path key={d} d={d} stroke="white" strokeWidth="9" fill="none"/>)}
      <path d="M-20 269 115 244 227 254 367 185 495 167 720 183" stroke="white" strokeWidth="16" fill="none"/>
      <text x="205" y="46" fill="#0A3631" fontSize="14" fontWeight="700">KBR Park</text>
      <text x="353" y="275" fill="#0A3631" fontSize="14" fontWeight="700">Jubilee Hills</text>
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

function ProduceForm({ onAdd, listen, onClose }: { onAdd: (produce: Produce) => void; listen: (next: (text: string) => void) => void; onClose: () => void }) {
  const [name, setName] = useState('')
  const [image, setImage] = useState('')
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    if (!name.trim()) return
    onAdd({ id: Date.now(), name: name.trim(), grower: 'My Home Garden', price: Number(data.get('price')), unit: String(data.get('unit')), stock: Number(data.get('stock')), distance: '0.8', image })
  }
  return <form className="space-y-4" onSubmit={submit}>
    <label className="block text-sm font-bold">Produce name<input required value={name} onChange={e => setName(e.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-forest/25 px-3"/></label>
    <button type="button" className={secondary} onClick={() => listen(setName)}><Icon name="mic"/> Voice input</button>
    <div className="grid grid-cols-2 gap-3">
      <label className="text-sm font-bold">Price (₹)<input name="price" required type="number" min="1" className="mt-1 min-h-11 w-full rounded-xl border border-forest/25 px-3"/></label>
      <label className="text-sm font-bold">Stock<input name="stock" required type="number" min="0" className="mt-1 min-h-11 w-full rounded-xl border border-forest/25 px-3"/></label>
    </div>
    <label className="block text-sm font-bold">Unit<select name="unit" className="mt-1 min-h-11 w-full rounded-xl border border-forest/25 px-3"><option>500 g</option><option>1 kg</option><option>1 bunch</option><option>1 piece</option></select></label>
    <label className="block text-sm font-bold">Produce photo (optional)<input type="file" accept="image/*" className="mt-1 block min-h-11 w-full pt-2" onChange={e => { const file = e.target.files?.[0]; if (file) { const reader = new FileReader(); reader.onload = () => setImage(String(reader.result)); reader.readAsDataURL(file) } else setImage('') }}/></label>
    {image && <Photo src={image} alt="Selected produce" className="h-24 w-24 rounded-xl object-cover"/>}
    <div className="flex flex-wrap gap-2"><button className={primary}>Publish listing</button><button type="button" onClick={onClose} className={secondary}>Cancel</button></div>
  </form>
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return <dialog ref={ref} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose() }} onClick={(e) => { if (e.target === e.currentTarget) onClose() }} className="m-auto max-h-[90svh] w-[min(92vw,480px)] rounded-3xl bg-white p-5 text-forest shadow-2xl backdrop:bg-forest/55 sm:p-7">
    <div className="mb-4 flex items-center justify-between gap-2"><h2 className="text-xl font-extrabold">{title}</h2><button className="grid size-11 place-items-center rounded-full bg-cream" aria-label="Close" onClick={onClose}><Icon name="close"/></button></div>
    {children}
  </dialog>
}

export function Dashboard({ role, allowed, changeRole, signOut }: { role: number; allowed: number[]; changeRole: (role: number) => void; signOut: () => void }) {
  const [view, setView] = useState(0)
  const [profile, setProfile] = useState(false)
  const profileButton = useRef<HTMLButtonElement>(null)
  const [modal, setModal] = useState<'location' | 'produce' | null>(null)
  const [location, setLocation] = useState('Jubilee Hills')
  const [items, setItems] = useState(initialItems)
  const [basket, setBasket] = useState<Record<number, number>>({})
  const [search, setSearch] = useState('')
  const [online, setOnline] = useState(true)
  const [swipe, setSwipe] = useState(0)
  const [orders, setOrders] = useState<Order[]>([{ id: 1042, items: 'Heirloom Tomatoes · Garden Spinach', total: 105, status: 'New order' }])
  const { voice, setVoice, listen } = useVoice()
  const order = orders[0]
  const status = order.status
  const moving = status === 'Picked up'
  const cartItems = items.filter(item => basket[item.id] > 0)
  const count = cartItems.reduce((sum, item) => sum + basket[item.id], 0)
  const total = cartItems.reduce((sum, item) => sum + item.price * basket[item.id], 0)
  const results = items.filter(item => `${item.name} ${item.grower}`.toLowerCase().includes(search.trim().toLowerCase()))
  const canPickup = online && ['New order', 'Accepted', 'Delayed'].includes(status)
  const eta = status === 'Delivered' ? 'Delivered' : status === 'Rejected' ? 'Order declined' : moving ? '12 min' : status === 'Delayed' ? '35 min' : '24 min'
  function selectView(next: number) { setView(next); setProfile(false); setVoice(''); window.scrollTo(0, 0) }
  function switchRole(next: number) { if (!allowed.includes(next)) return; changeRole(next); selectView(0); profileButton.current?.focus() }
  function updateOrder(next: OrderState) { setOrders(prev => prev.map((item, i) => i === 0 ? { ...item, status: next } : item)); setSwipe(0) }
  function quantity(item: Produce, amount: number) { setBasket(prev => ({ ...prev, [item.id]: Math.max(0, Math.min(item.stock, (prev[item.id] || 0) + amount)) })) }
  function checkout() {
    setOrders(prev => [{ id: prev[0].id + 1, items: cartItems.map(item => `${item.name} × ${basket[item.id]}`).join(' · '), total, status: 'New order' }, ...prev])
    setItems(prev => prev.map(item => ({ ...item, stock: item.stock - (basket[item.id] || 0) })))
    setBasket({})
    selectView(1)
  }
  const mapPanel = <section className={`${card} overflow-hidden max-sm:-mx-4 max-sm:rounded-none max-sm:border-x-0`}>
    <RouteMap moving={moving}/>
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-t-2xl p-4 sm:p-5"><div><p className="text-xs font-extrabold tracking-widest text-teal">ESTIMATED ARRIVAL</p><p className="mt-1 text-2xl font-extrabold tracking-tight">{eta}</p></div><span className="rounded-full bg-leaf px-3 py-2 text-xs font-extrabold">{status}</span></div>
  </section>
  return <div className="min-h-svh pb-24 lg:pb-0">
    <header className="relative z-20 border-b border-forest/10 bg-white">
      <div className="mx-auto flex max-w-[1536px] flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-8 lg:gap-5">
        <button aria-label="Zenvego dashboard" onClick={() => selectView(0)} className="flex min-h-11 items-center"><Brand/></button>
        {role === 0 && <button onClick={() => setModal('location')} className="flex min-h-11 min-w-0 items-center gap-1.5 text-left text-sm font-bold text-teal"><Icon name="pin" size={19}/><span className="max-w-[95px] truncate sm:max-w-[145px]">{location}</span><Icon name="chevron" size={14} className="hidden sm:block"/></button>}
        {role === 0 && <div className="order-last flex min-h-11 w-full items-center gap-2 rounded-xl border border-forest/15 bg-cream px-3 lg:order-none lg:mx-auto lg:w-auto lg:max-w-md lg:flex-1">
          <Icon name="search" size={18}/><input value={search} onChange={e => { setSearch(e.target.value); if (view !== 0) selectView(0) }} placeholder="Search fresh produce…" aria-label="Search fresh produce" className="min-w-0 flex-1 text-sm placeholder:text-forest/75"/>
          <button onClick={() => listen((text) => { selectView(0); setSearch(text.replace(/[.!?]$/, '')) })} aria-label="Voice search" className="my-0.5 grid size-11 place-items-center rounded-full bg-leaf text-forest"><Icon name="mic" size={19}/></button>
        </div>}
        <div className="relative ml-auto flex items-center gap-1 sm:gap-2">
          {role === 0 && <button onClick={() => selectView(2)} aria-label={`Cart, ${count} items`} className="relative grid size-11 place-items-center rounded-xl bg-cream text-teal"><Icon name="basket"/>{count > 0 && <span className="absolute -top-1 right-0 rounded-full bg-leaf px-1.5 text-xs font-extrabold text-forest">{count}</span>}</button>}
          {role === 2 && <button role="switch" aria-checked={online} onClick={() => setOnline(!online)} className="flex min-h-11 items-center gap-2 rounded-full bg-cream px-2.5 text-sm font-bold sm:px-4"><span className={`relative h-5 w-9 rounded-full ${online ? 'bg-leaf' : 'bg-forest/35'}`}><span className={`absolute top-0.5 size-4 rounded-full bg-forest transition-[left] ${online ? 'left-[18px]' : 'left-0.5'}`}/></span>{online ? 'Online' : 'Offline'}</button>}
          <button ref={profileButton} onClick={() => setProfile(!profile)} onKeyDown={e => { if (e.key === 'Escape') setProfile(false) }} aria-expanded={profile} aria-controls="profile-options" aria-label="Profile and switch role" className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl px-1.5 text-teal hover:bg-teal/5 lg:px-2"><span className="grid size-8 place-items-center rounded-full bg-teal/10"><Icon name="user" size={17}/></span><span className="hidden text-sm font-bold sm:block">{roles[role].name}</span><Icon name="chevron" size={15} className="hidden sm:block"/></button>
          {profile && <div id="profile-options" onKeyDown={e => { if (e.key === 'Escape') { setProfile(false); profileButton.current?.focus() } }} className={`${card} absolute top-full right-0 z-30 mt-2 w-60 p-2 shadow-xl`}>
            <div className="mx-2 my-2 inline-flex items-center gap-2 rounded-full bg-teal/10 px-3 py-1.5 text-xs font-extrabold text-teal"><Icon name="swap" size={15}/> {allowed.length > 1 ? 'Switch role' : roles[role].name}</div>
            {roles.map((item, i) => allowed.length > 1 && allowed.includes(i) && <button key={item.name} onClick={() => switchRole(i)} aria-current={role === i ? 'true' : undefined} className={`flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm font-bold ${role === i ? 'bg-teal text-white' : 'hover:bg-teal/5'}`}><Icon name={item.icon} size={17}/>{item.name}{role === i && <Icon name="check" size={16} className="ml-auto text-leaf"/>}</button>)}
            <button onClick={signOut} className="mt-1 min-h-11 w-full rounded-xl px-3 text-left text-sm font-bold hover:bg-cream">Sign out</button>
          </div>}
        </div>
      </div>
    </header>
    <div className="mx-auto grid max-w-[1536px] lg:grid-cols-12">
      <aside className="border-forest/10 lg:col-span-2 lg:border-r lg:p-4 xl:p-5">
        <p className="mb-3 hidden px-3 pt-5 text-xs font-extrabold tracking-[0.16em] text-teal lg:block">YOUR WORKSPACE</p>
        <nav aria-label={`${roles[role].name} navigation`} className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 gap-1 border-t border-forest/15 bg-white px-2 pt-1 pb-[max(env(safe-area-inset-bottom),0.25rem)] lg:static lg:grid-cols-1 lg:border-0 lg:bg-transparent lg:p-0">
          {nav[role].map((item, i) => <button key={item.label} onClick={() => selectView(i)} aria-current={view === i ? 'page' : undefined} className={`flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl px-1 py-1 text-center text-sm leading-tight font-bold lg:min-h-11 lg:flex-row lg:justify-start lg:gap-2 lg:px-3 lg:text-left ${view === i ? 'bg-teal text-white' : 'hover:bg-teal/7'}`}><Icon name={item.icon} size={18}/>{item.label}</button>)}
          <button onClick={() => { setProfile(!profile); profileButton.current?.focus(); window.scrollTo(0, 0) }} aria-expanded={profile} className="flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl px-1 text-sm font-bold hover:bg-teal/7 lg:hidden"><Icon name="user" size={18}/>Profile</button>
        </nav>
        <p className="mt-6 hidden px-3 text-sm text-forest/85 lg:block">Local marketplace<br/>Interactive demo</p>
      </aside>
      <main className="min-w-0 p-4 sm:p-8 lg:col-span-10">
        <p role="status" className={voice && !modal ? 'mb-4 rounded-xl border border-teal/20 bg-white p-3 text-sm' : 'sr-only'}>{!modal ? voice : ''}</p>
        {role === 0 && view === 0 && <>
          <section className="relative isolate mb-8 overflow-hidden rounded-[26px] bg-forest p-6 text-white sm:p-10 lg:p-12">
            <Photo src="/harvest.webp" className="absolute inset-y-0 right-0 -z-20 h-full w-3/4 object-cover object-[center_78%]"/>
            <div className="absolute inset-0 -z-10 bg-gradient-to-r from-forest via-forest/95 to-forest/15"/>
            <span className="inline-flex items-center gap-2 rounded-full bg-leaf px-3 py-1.5 text-xs font-extrabold tracking-wider text-forest"><Icon name="leaf" size={15}/> FRESH IN YOUR NEIGHBOURHOOD</span>
            <h1 className="mt-4 max-w-lg text-4xl leading-[1.07] font-extrabold tracking-[-0.05em] sm:text-5xl lg:text-6xl">A little closer.<br/>A lot fresher<span className="text-leaf">.</span></h1>
            <p className="mt-3 max-w-[31ch] rounded-lg bg-forest/75 text-sm leading-relaxed sm:text-base">Shop from home growers around {location}. At your door in 30 minutes.</p>
          </section>
          <SectionHeading kicker="THE LOCAL HARVEST" title={search ? 'Search results' : 'Fresh picks near you'}>{search && <button onClick={() => setSearch('')} className={secondary}>Clear search</button>}</SectionHeading>
          {results.length === 0 && <p className={`${card} p-5`}>No produce matches “{search}”. Try another search.</p>}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-5">
            {results.map(item => <article key={item.id} className={`${card} min-w-0 overflow-hidden`}>
              {item.image ? <Photo src={item.image} alt={item.name} className="aspect-[1.24] w-full object-cover"/> : <div className="grid aspect-[1.24] place-items-center bg-teal/10 text-teal"><Icon name="leaf" size={34}/></div>}
              <div className="p-3 sm:p-4"><span className="flex items-center gap-1 text-xs font-extrabold text-teal"><Icon name="pin" size={14}/>{item.distance} km away</span><h2 className="mt-2 text-sm leading-tight font-extrabold sm:text-base">{item.name}</h2><p className="mt-1 text-sm leading-tight text-forest/85">{item.grower}</p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><p className="text-sm"><strong className="text-base">₹{item.price}</strong> / {item.unit}</p><button onClick={() => quantity(item, 1)} disabled={(basket[item.id] || 0) >= item.stock} aria-label={`Add ${item.name} to cart`} className={`${primary} px-2.5`}><Icon name="plus" size={14}/>{item.stock === 0 ? 'Sold out' : basket[item.id] ? `Add (${basket[item.id]})` : 'Add'}</button></div>
              </div>
            </article>)}
          </div>
        </>}
        {role === 0 && view === 1 && <>
          <SectionHeading kicker="FROM GARDEN TO DOOR" title="Live order tracking"/>
          <div className="grid gap-4 lg:grid-cols-12"><div className="lg:col-span-8">{mapPanel}</div><aside className={`${card} p-5 lg:col-span-4`}><p className="text-sm font-bold text-teal">ORDER #{order.id}</p><h2 className="mt-2 text-xl font-extrabold">{status === 'Delivered' ? 'Your delivery is complete' : status === 'Rejected' ? 'Your order was declined' : 'Your fresh harvest'}</h2><p className="mt-2 text-sm">{order.items}</p><div className="my-4 border-t border-forest/15"/><p className="flex items-center gap-2 text-sm font-bold"><Icon name="pin"/> {location}, Hyderabad</p><p className="mt-3 flex items-center gap-2 text-sm"><Icon name="star" className="fill-harvest"/> 4.9 grower rating</p></aside></div>
        </>}
        {role === 0 && view === 2 && <>
          <SectionHeading kicker="YOUR NEIGHBOURHOOD FINDS" title="My cart"/>
          <div className={`${card} max-w-3xl p-4 sm:p-6`}>{count === 0 ? <div><p className="mb-4">Your basket is empty.</p><button onClick={() => selectView(0)} className={primary}>Explore the marketplace</button></div> : <>
            {cartItems.map(item => <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-forest/10 py-3"><div><p className="font-extrabold">{item.name}</p><p className="text-sm">₹{item.price} / {item.unit}</p></div><div className="flex items-center gap-2"><button className={`${secondary} w-11 px-0`} onClick={() => quantity(item, -1)} aria-label={`Remove one ${item.name}`}><Icon name="minus" size={16}/></button><span className="text-sm font-bold">{basket[item.id]}</span><button className={`${secondary} w-11 px-0`} disabled={basket[item.id] >= item.stock} onClick={() => quantity(item, 1)} aria-label={`Add one ${item.name}`}><Icon name="plus" size={16}/></button></div></div>)}
            <p className="my-5 flex justify-between font-extrabold">Total <span>₹{total}</span></p><button onClick={checkout} className={primary}>Place demo order<Icon name="arrow"/></button>
          </>}</div>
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
          {view !== 2 ? <section className={`${card} p-4 sm:p-6`}><h2 className="text-xl font-extrabold">My Items</h2><p className="mt-1 mb-3 text-sm">{items.length} listings in your neighbourhood market</p>
            {items.map(item => <div key={item.id} className="flex items-center gap-3 border-t border-forest/10 py-3">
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
                    <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-teal/10 text-teal"><Icon name="pin"/></span><div><p className="text-sm font-bold">Drop-off · 2.4 km</p><p className="text-sm">{location}, Hyderabad</p></div></div>
                  </div>
                  <button onClick={() => selectView(view === 1 ? 0 : 1)} className={primary}><Icon name="navigate" size={17}/>{view === 1 ? 'Back to delivery' : 'Navigate'}</button>
                </section>
                <section className={`${card} p-4`}><div className="flex items-center gap-3"><button aria-label="Start AI voice assistant" disabled={!canPickup} onClick={() => listen(text => { if (/picked\s*up/i.test(text)) updateOrder('Picked up'); else setVoice('Try saying “Picked up” or use the button below.') })} className="grid size-11 shrink-0 place-items-center rounded-full bg-leaf text-forest disabled:opacity-55"><Icon name="mic"/></button><div><p className="text-sm font-extrabold">AI Assistant</p><p className="text-sm">{canPickup ? 'Say “Picked up” when you collect' : !online ? 'Go online to update your delivery.' : 'Delivery status: ' + status}</p></div></div>{canPickup && <button onClick={() => updateOrder('Picked up')} className={`${secondary} mt-3`}>Mark picked up</button>}</section>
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
    {modal === 'location' && <Modal title="Delivery location" onClose={() => setModal(null)}><p className="mb-3 text-sm">Choose a neighbourhood in Hyderabad.</p>{['Jubilee Hills', 'Banjara Hills', 'Madhapur'].map(place => <button key={place} onClick={() => { setLocation(place); setModal(null) }} className={`${place === location ? primary : secondary} mb-2 w-full justify-start`}><Icon name="pin" size={18}/>{place}{place === location && <Icon name="check" className="ml-auto" size={17}/>}</button>)}</Modal>}
    {modal === 'produce' && <Modal title="Add Produce · Photo or Voice" onClose={() => { setModal(null); setVoice('') }}>
      {voice && <p role="status" className="mb-2 text-sm">{voice}</p>}
      <ProduceForm listen={listen} onAdd={item => { setItems(prev => [...prev, item]); setModal(null); selectView(1) }} onClose={() => { setModal(null); setVoice('') }}/>
    </Modal>}
  </div>
}

