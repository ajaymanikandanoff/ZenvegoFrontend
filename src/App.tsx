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
function Icon({ name, size = 20, className = '' }: { name: IconName; size?: number; className?: string }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}>{glyphs[name]}</svg>
}

const roles = [
  { name: 'Customer', icon: 'basket', action: 'I want to Buy' },
  { name: 'Home Grower', icon: 'leaf', action: 'I want to Sell' },
  { name: 'Delivery Partner', icon: 'scooter', action: 'I want to Deliver' },
] as const
const locales = [
  { label: 'తెలుగు', code: 'te', welcome: 'జెన్‌వెగోకి స్వాగతం', description: 'ప్రారంభించడానికి ఒక పాత్రను ఎంచుకోండి.', role: 'మీ పాత్రను ఎంచుకోండి', next: 'కొనసాగించండి', phone: 'ఫోన్ నంబర్', email: 'ఇమెయిల్', actions: ['కొనాలి', 'అమ్మాలి', 'డెలివరీ చేయాలి'] },
  { label: 'हिन्दी', code: 'hi', welcome: 'ज़ेनवेगो में आपका स्वागत है', description: 'शुरू करने के लिए अपनी भूमिका चुनें।', role: 'अपनी भूमिका चुनें', next: 'आगे बढ़ें', phone: 'फ़ोन नंबर', email: 'ईमेल', actions: ['खरीदना है', 'बेचना है', 'डिलीवरी करनी है'] },
  { label: 'தமிழ்', code: 'ta', welcome: 'ஜென்வெகோவுக்கு வரவேற்கிறோம்', description: 'தொடங்க உங்கள் பங்கைத் தேர்வு செய்யுங்கள்.', role: 'உங்கள் பங்கைத் தேர்வு செய்யுங்கள்', next: 'தொடரவும்', phone: 'தொலைபேசி எண்', email: 'மின்னஞ்சல்', actions: ['வாங்க வேண்டும்', 'விற்க வேண்டும்', 'விநியோகிக்க வேண்டும்'] },
  { label: 'English', code: 'en', welcome: 'Welcome to Zenvego', description: 'Choose how you’d like to get started today.', role: 'CHOOSE YOUR ROLE', next: 'Continue', phone: 'Phone number', email: 'Email address', actions: roles.map(r => r.action) },
]

const primary = 'flex min-h-11 items-center justify-center gap-2 rounded-xl bg-teal px-4 text-sm font-bold text-white hover:bg-forest disabled:cursor-not-allowed disabled:bg-forest/50'
const secondary = 'flex min-h-11 items-center justify-center gap-2 rounded-xl border border-teal/20 bg-white px-4 text-sm font-bold text-teal hover:bg-teal/5'
const card = 'rounded-2xl border border-forest/12 bg-white'

function Brand() {
  return <div className="inline-flex items-center gap-2.5" aria-label="Zenvego">
    <span className="grid size-10 place-items-center rounded-[13px] bg-teal text-white">
      <svg aria-hidden="true" viewBox="0 0 28 28" width="28" height="28" fill="none"><path d="M13 22c-.2-6.1 3.1-11 8.6-14.6M13.6 18C8.1 19 5.6 15.8 5 11c5.6-.2 8.4 2.2 8.6 7Z" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/><path d="M14 15C13.7 9.5 17.4 6 23 5.8c.3 5.1-2.6 9.7-9 9.2Z" fill="#76B82A"/></svg>
    </span><span className="text-[26px] font-extrabold tracking-[-0.075em] text-teal">zenvego<span className="text-leaf" aria-hidden="true">.</span></span>
  </div>
}

function Photo({ src, alt = '', className = '' }: { src: string; alt?: string; className?: string }) {
  const [failed, setFailed] = useState(false)
  return failed ? <div className={`${className} grid place-items-center bg-teal/10 text-teal`} role={alt ? 'img' : undefined} aria-label={alt || undefined}><Icon name="leaf" size={32}/></div> : <img src={src} alt={alt} className={className} onError={() => setFailed(true)}/>
}

function Login({ onLogin }: { onLogin: (role: number) => void }) {
  const [role, setRole] = useState(0)
  const [language, setLanguage] = useState(3)
  const [method, setMethod] = useState<'phone' | 'email'>('phone')
  const [contact, setContact] = useState('')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [help, setHelp] = useState(false)
  const copy = locales[language]

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!sent) {
      setSent(true)
      setError('')
    } else if (code === '123456') onLogin(role)
    else setError('Enter the preview code: 123456.')
  }

  return <div className="mx-auto flex min-h-svh max-w-[1536px] flex-col px-4 sm:px-8 lg:px-12">
    <header className="flex min-h-[80px] flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 lg:min-h-[88px]">
      <Brand/>
      <div aria-label="Language" className="flex w-full items-center gap-1 sm:w-auto">
        <Icon name="globe" size={17} className="mr-1 text-teal"/>
        {locales.map((item, i) => <button key={item.code} lang={item.code} aria-pressed={language === i} onClick={() => setLanguage(i)} className={`min-h-11 flex-1 rounded-full px-2 text-sm font-semibold sm:px-3 ${language === i ? 'bg-teal/10 text-teal' : 'hover:bg-teal/5'}`}>{item.label}</button>)}
      </div>
    </header>
    <main className="grid flex-1 items-stretch gap-5 lg:grid-cols-12 lg:gap-8">
      <section className="relative isolate flex min-h-[202px] flex-col justify-between overflow-hidden rounded-[25px] bg-forest text-white lg:col-span-6 lg:min-h-[690px] lg:rounded-[30px]">
        <Photo src="/harvest.webp" className="absolute inset-0 -z-20 h-full w-full object-cover object-[center_66%] lg:object-[center_54%]"/>
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-forest/95 via-forest/50 to-transparent lg:bg-gradient-to-b lg:from-forest/40 lg:via-transparent lg:to-forest/95"/>
        <div className="p-5 sm:p-8 lg:p-12 xl:p-[52px]">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/35 bg-forest/85 px-3 py-1.5 text-xs font-extrabold tracking-[0.12em]"><span className="size-2 rounded-full bg-leaf"/> THE NEIGHBOURHOOD MARKET</div>
          <h1 className="mt-3 max-w-[15ch] text-[32px] leading-[1.05] font-extrabold tracking-[-0.055em] lg:mt-6 lg:text-[clamp(47px,4.4vw,72px)]" aria-label="Fresh from Local Homes — Delivered in 30 Minutes">Fresh from <br className="hidden lg:block"/>local homes<span className="text-leaf">.</span></h1>
          <p className="mt-2 w-fit rounded-lg bg-forest/80 px-2 py-1 text-sm font-semibold lg:mt-4 lg:bg-transparent lg:px-0 lg:text-lg">Delivered in 30 minutes.</p>
        </div>
        <div className="mx-12 mb-8 hidden items-center gap-5 border-t border-white/40 pt-5 text-sm font-bold lg:flex xl:mx-[52px] xl:gap-7">
          {([{ icon: 'leaf', text: 'Home grown' }, { icon: 'pin', text: 'Hyperlocal' }, { icon: 'clock', text: '30-min delivery' }] as const).map((item) => <span key={item.text} className="flex items-center gap-2"><Icon name={item.icon} className="rounded-full bg-leaf p-1 text-forest" size={27}/>{item.text}</span>)}
        </div>
      </section>
      <section lang={copy.code} className="flex items-center justify-center rounded-[25px] border border-forest/10 bg-white px-4 py-7 sm:px-8 lg:col-span-6 lg:rounded-[30px] lg:px-8 lg:py-10">
        <div className="w-full max-w-[452px]">
          <div className="mb-3 inline-flex items-center gap-2 text-xs font-extrabold tracking-[0.18em] text-teal"><span className="h-px w-6 bg-leaf"/> GET STARTED</div>
          <h2 className="text-[28px] leading-tight font-extrabold tracking-[-0.055em] lg:text-[42px]">{copy.welcome}</h2>
          <p className="mt-2 text-sm leading-relaxed text-forest/85 lg:text-base">{copy.description}</p>
          <fieldset className="mt-6 min-w-0 lg:mt-8">
            <legend className="mb-3 text-xs font-extrabold tracking-[0.13em] text-teal">{copy.role}</legend>
            <div className="grid grid-cols-3 gap-2 lg:gap-3">
              {roles.map((item, i) => <label key={item.name} className={`relative flex min-w-0 cursor-pointer flex-col items-center rounded-[15px] border px-1 py-3 text-center has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-teal sm:px-2 lg:py-4 ${role === i ? 'border-teal bg-teal/5 ring-1 ring-inset ring-teal/15' : 'border-forest/15 hover:bg-cream'}`}>
                <input type="radio" name="role" checked={role === i} onChange={() => setRole(i)} className="sr-only"/>
                {role === i && <span className="absolute top-1.5 right-1.5 grid size-[17px] place-items-center rounded-full bg-leaf text-forest"><Icon name="check" size={12}/></span>}
                <span className={`mb-2 grid size-9 place-items-center rounded-xl text-teal lg:size-10 ${role === i ? 'bg-teal/12' : 'bg-cream'}`}><Icon name={item.icon} size={21}/></span>
                <span className="text-sm leading-tight font-extrabold">{copy.actions[i]}</span>
                <span className="mt-1 text-sm leading-tight text-forest/80">{item.name}</span>
              </label>)}
            </div>
          </fieldset>
          <form onSubmit={submit} className="mt-5 lg:mt-7">
            {!sent ? <>
              <div aria-label="Sign-in method" className="mb-4 flex gap-5 border-b border-forest/15">
                {(['phone', 'email'] as const).map((value) => <button type="button" key={value} aria-pressed={method === value} onClick={() => { setMethod(value); setContact('') }} className={`flex min-h-11 items-center gap-2 border-b-2 px-1 text-sm font-bold ${method === value ? 'border-teal text-teal' : 'border-transparent text-forest/80 hover:text-teal'}`}><Icon name={value === 'phone' ? 'phone' : 'mail'} size={17}/>{value === 'phone' ? 'Phone / OTP' : copy.email}</button>)}
              </div>
              <label htmlFor="contact" className="text-sm font-bold">{method === 'phone' ? copy.phone : copy.email}</label>
              <div className="mt-2 flex min-h-[50px] overflow-hidden rounded-xl border border-forest/20 bg-white focus-within:ring-2 focus-within:ring-teal">
                {method === 'phone' && <span className="my-2.5 flex items-center gap-1 border-r border-forest/15 px-3 text-sm font-bold">+91</span>}
                <input key={method} id="contact" required type={method === 'phone' ? 'tel' : 'email'} pattern={method === 'phone' ? '[0-9]{10}' : undefined} maxLength={method === 'phone' ? 10 : undefined} title={method === 'phone' ? 'Enter a 10-digit mobile number' : undefined} value={contact} onChange={(e) => setContact(e.target.value)} autoComplete={method === 'phone' ? 'tel-national' : 'email'} placeholder={method === 'phone' ? 'Enter your mobile number' : 'you@example.com'} className="min-w-0 flex-1 px-3 text-sm placeholder:text-forest/75 focus-visible:outline-none"/>
              </div>
            </> : <>
              <div className="flex flex-wrap items-center justify-between gap-x-2"><label htmlFor="otp" className="text-sm font-bold">Verification code</label><button type="button" className="min-h-11 text-sm font-bold text-teal underline" onClick={() => { setSent(false); setCode(''); setError('') }}>Change {method === 'phone' ? 'number' : 'email'}</button></div>
              <input id="otp" autoFocus required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(e) => { setCode(e.target.value); setError('') }} autoComplete="one-time-code" className="min-h-[50px] w-full rounded-xl border border-forest/20 px-3 text-sm" placeholder="Enter 6 digits"/>
              <p className="mt-2 text-sm" aria-live="polite">{error || 'Preview code: 123456. No message was sent.'}</p>
            </>}
            <button className={`${primary} mt-4 min-h-[51px] w-full`} type="submit">{sent ? 'Enter Zenvego' : copy.next}<Icon name="arrow" size={18}/></button>
            <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-sm text-forest/80"><Icon name="lock" size={15}/> {sent ? 'Sign-in is simulated for this demo.' : 'No password needed for this demo.'}</p>
          </form>
        </div>
      </section>
    </main>
    <footer className="relative flex flex-wrap items-center justify-between gap-x-4 py-3 text-sm text-forest/85 lg:py-4">
      <p>© {new Date().getFullYear()} Zenvego <span className="mx-1.5 text-teal">·</span> Grown close. Delivered fresh.</p>
      <button onClick={() => setHelp(!help)} aria-expanded={help} className="flex min-h-11 items-center gap-2 font-bold text-teal"><Icon name="mail" size={17}/> Need help?<Icon name="chevron" size={15}/></button>
      {help && <p className={`${card} absolute right-0 bottom-full z-10 max-w-72 p-4 shadow-lg`}>Choose any role, enter a sample phone number or email, then use code <strong>123456</strong> to explore the demo.</p>}
    </footer>
  </div>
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
      <g style={{ transform: 'translate(358px, 135px)' }} className={moving ? 'motion-safe:animate-[scoot_6s_linear_infinite_alternate]' : ''}>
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

function Dashboard({ role, changeRole, signOut }: { role: number; changeRole: (role: number) => void; signOut: () => void }) {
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
  function switchRole(next: number) { changeRole(next); selectView(0); profileButton.current?.focus() }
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
            <div className="mx-2 my-2 inline-flex items-center gap-2 rounded-full bg-teal/10 px-3 py-1.5 text-xs font-extrabold text-teal"><Icon name="swap" size={15}/> Switch Role</div>
            {roles.map((item, i) => <button key={item.name} onClick={() => switchRole(i)} aria-current={role === i ? 'true' : undefined} className={`flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm font-bold ${role === i ? 'bg-teal text-white' : 'hover:bg-teal/5'}`}><Icon name={item.icon} size={17}/>{item.name}{role === i && <Icon name="check" size={16} className="ml-auto text-leaf"/>}</button>)}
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

export default function App() {
  const [role, setRole] = useState<number | null>(null)
  return role === null ? <Login onLogin={setRole}/> : <Dashboard role={role} changeRole={setRole} signOut={() => { setRole(null); window.scrollTo(0, 0) }}/>
}
