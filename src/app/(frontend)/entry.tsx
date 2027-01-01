'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Brand, Dashboard, Icon } from './dashboard'

const portals = {
  customer: { name: 'Customer', href: '/', icon: 'basket' },
  grower: { name: 'Home Grower', href: '/grower', icon: 'leaf' },
  delivery: { name: 'Delivery Partner', href: '/delivery', icon: 'scooter' },
} as const
type Portal = keyof typeof portals
const roleOrder: Portal[] = ['customer', 'grower', 'delivery']
const languages = {
  en: ['English', 'Welcome back', 'Sign in', 'Email address', 'Password', 'New to Zenvego?', 'Create an account', 'Already have an account?', 'Use at least 12 characters.'],
  ta: ['தமிழ்', 'மீண்டும் வரவேற்கிறோம்', 'உள்நுழைக', 'மின்னஞ்சல் முகவரி', 'கடவுச்சொல்', 'ஜென்வெகோவுக்குப் புதியவரா?', 'கணக்கு உருவாக்கவும்', 'ஏற்கெனவே கணக்கு உள்ளதா?', 'குறைந்தது 12 எழுத்துகளைப் பயன்படுத்தவும்.'],
  te: ['తెలుగు', 'తిరిగి స్వాగతం', 'సైన్ ఇన్', 'ఇమెయిల్ చిరునామా', 'పాస్‌వర్డ్', 'జెన్‌వెగోకు కొత్తా?', 'ఖాతాను సృష్టించండి', 'ఇప్పటికే ఖాతా ఉందా?', 'కనీసం 12 అక్షరాలు ఉపయోగించండి.'],
  hi: ['हिन्दी', 'फिर से स्वागत है', 'साइन इन करें', 'ईमेल पता', 'पासवर्ड', 'ज़ेनवेगो पर नए हैं?', 'खाता बनाएँ', 'पहले से खाता है?', 'कम से कम 12 अक्षर इस्तेमाल करें।'],
} as const
type Language = keyof typeof languages

function readRoles(value: unknown): Portal[] {
  return Array.isArray(value) ? roleOrder.filter(role => value.includes(role)) : []
}

export function Entry({ portal }: { portal: Portal }) {
  const [language, setLanguage] = useState<Language>('en')
  const [signup, setSignup] = useState(false)
  const [shown, setShown] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [roles, setRoles] = useState<Portal[]>([])
  const [active, setActive] = useState<Portal>(portal)
  const isCustomer = portal === 'customer'
  const creating = isCustomer && signup
  const [, welcome, signIn, emailLabel, passwordLabel, newLabel, createLabel, existingLabel, passwordHint] = languages[language]

  useEffect(() => {
    const controller = new AbortController()
    fetch('/session', { cache: 'no-store', signal: controller.signal })
      .then(async (response): Promise<{ roles?: unknown }> => response.ok ? response.json() : {})
      .then(result => {
        if (controller.signal.aborted) return
        const granted = readRoles(result.roles)
        setRoles(granted)
        setActive(portal)
      })
      .catch(() => {})
    return () => controller.abort()
  }, [portal])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const fields = new FormData(event.currentTarget)
    setError('')
    setPending(true)
    try {
      const response = await fetch('/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: creating ? 'signup' : 'login', role: portal, email: fields.get('email'), password: fields.get('password') }),
      })
      const result = await response.json()
      if (!response.ok) { setError(result.error ?? 'Something went wrong. Please try again.'); return }
      const granted = readRoles(result.roles)
      if (!granted.includes(portal)) { setError('This account doesn’t have access to this portal.'); return }
      setActive(portal)
      setRoles(granted)
      window.scrollTo(0, 0)
    } catch {
      setError('Could not connect. Please try again.')
    } finally {
      setPending(false)
    }
  }

  async function signOut() {
    try {
      const response = await fetch('/session', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'logout' }),
      })
      if (!response.ok) throw new Error()
      setRoles([])
      setActive(portal)
      setSignup(false)
      setShown(false)
      window.scrollTo(0, 0)
    } catch {
      setError('Could not sign out. Please try again.')
    }
  }

  if (roles.includes(active)) return <>
    {error && <p role="alert" className="bg-cream p-3 text-center text-sm font-bold">{error}</p>}
    <Dashboard allowed={roles.map(role => roleOrder.indexOf(role))} role={roleOrder.indexOf(active)} changeRole={index => {
      const next = roleOrder[index]
      if (roles.includes(next)) setActive(next)
    }} signOut={signOut}/>
  </>

  return <main className="relative isolate flex min-h-svh flex-col bg-forest text-white">
    <Image src="/market-photo.webp" alt="" fill preload sizes="100vw" className="-z-30 object-cover object-[43%_center]"/>
    <div aria-hidden="true" className="absolute inset-0 -z-20 bg-forest/32"/>
    <div aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-t from-forest/95 via-transparent to-forest/90"/>
    <header className="mx-auto flex w-full max-w-[1440px] items-center justify-between gap-3 px-5 py-4 sm:px-10 lg:px-16 lg:py-6">
      <Link href="/" className="flex min-h-11 items-center rounded-md text-white"><Brand/></Link>
      <label className="flex min-h-11 items-center gap-2 rounded-md border border-white/55 bg-forest px-2.5 text-sm font-semibold">
        <Icon name="globe" size={17}/>
        <span className="sr-only">Language</span>
        <select value={language} onChange={event => setLanguage(event.target.value as Language)} className="min-h-10 bg-forest text-white">
          {(Object.keys(languages) as Language[]).map(code => <option lang={code} key={code} value={code}>{languages[code][0]}</option>)}
        </select>
      </label>
    </header>

    <div className="mx-auto grid w-full max-w-[1440px] flex-1 items-center gap-4 px-4 pb-5 sm:px-10 lg:grid-cols-12 lg:gap-10 lg:px-16 lg:py-10">
      <section className="self-end px-1 pt-5 pb-1 lg:col-span-7 lg:pb-12">
        <p className="hidden items-center gap-3 text-sm font-bold tracking-[0.12em] uppercase lg:flex"><span className="h-px w-8 bg-leaf"/> The neighbourhood market</p>
        <h1 className="font-editorial text-[clamp(32px,8.6vw,55px)] leading-[0.98] font-medium tracking-[-0.045em] text-cream lg:mt-5 lg:text-[clamp(64px,6.4vw,108px)]">Good food<span className="text-leaf">.</span><br className="hidden lg:block"/> Grown close<span className="text-leaf">.</span></h1>
        <p className="mt-3 max-w-[270px] text-sm leading-relaxed font-semibold lg:mt-6 lg:max-w-none lg:text-lg">Fresh from local homes.<br className="lg:hidden"/> Delivered in 30 minutes.</p>
      </section>
      <section lang={language} aria-labelledby="entry-title" className="mx-auto w-full max-w-[470px] rounded-xl bg-cream px-5 pt-6 pb-4 text-forest shadow-[0_15px_50px_#0A36314d] sm:px-9 sm:pt-9 sm:pb-6 lg:col-span-5">
        <div className="flex items-center gap-2 text-sm font-bold text-teal"><Icon name={portals[portal].icon} size={19}/>{portals[portal].name}</div>
        <h2 id="entry-title" className="mt-2 font-editorial text-[34px] leading-[1.07] font-medium tracking-[-0.045em] sm:text-[43px]">{creating ? createLabel : isCustomer ? welcome : signIn}</h2>
        <p className="mt-2 text-sm leading-relaxed">{creating ? 'Create a customer account to shop from local growers.' : isCustomer ? 'Sign in to shop your neighbourhood harvest.' : 'Use the email registered with your partner account.'}</p>
        <form aria-label={`${portals[portal].name} ${creating ? 'signup' : 'sign in'}`} onSubmit={submit} className="mt-5 space-y-3.5 sm:mt-6">
          <label className="block text-sm font-bold">
            {emailLabel}
            <input name="email" type="email" autoComplete="username" required maxLength={254} placeholder="you@example.com" className="mt-1.5 block min-h-[48px] w-full rounded-md border border-forest/40 bg-white px-3 text-base font-medium text-forest placeholder:text-forest/75"/>
          </label>
          <div>
            <label htmlFor="entry-password" className="text-sm font-bold">{passwordLabel}</label>
            <div className="relative mt-1.5">
              <input key={String(creating)} id="entry-password" name="password" type={shown ? 'text' : 'password'} aria-describedby={creating ? 'password-hint' : undefined} autoComplete={creating ? 'new-password' : 'current-password'} required minLength={creating ? 12 : undefined} maxLength={128} className="block min-h-[48px] w-full rounded-md border border-forest/40 bg-white py-2 pr-[74px] pl-3 text-base"/>
              <button type="button" aria-label={shown ? 'Hide password' : 'Show password'} aria-pressed={shown} onClick={() => setShown(!shown)} className="absolute top-0.5 right-1 min-h-11 min-w-14 rounded px-2 text-sm font-bold text-teal underline decoration-teal/45 underline-offset-3">{shown ? 'Hide' : 'Show'}</button>
            </div>
            {creating && <p id="password-hint" className="mt-1.5 text-sm">{passwordHint}</p>}
          </div>
          {error && <p role="alert" className="rounded-md border-l-4 border-harvest bg-harvest/12 p-2.5 text-sm font-semibold">{error}</p>}
          <button type="submit" disabled={pending} className="flex min-h-[49px] w-full items-center justify-center gap-2 rounded-md bg-teal px-4 py-2 text-sm font-extrabold text-white hover:bg-forest disabled:bg-forest/70">{pending ? 'Please wait…' : creating ? createLabel : signIn}<Icon name="arrow" size={18}/></button>
        </form>
        {isCustomer ? <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 text-sm">
          <span>{creating ? existingLabel : newLabel}</span>
          <button type="button" onClick={() => { setSignup(!signup); setError(''); setShown(false) }} className="min-h-11 rounded px-0.5 font-extrabold text-teal underline underline-offset-4">{creating ? signIn : createLabel}</button>
        </div> : <p className="mt-3 text-sm leading-relaxed">Need access? Contact the Zenvego team that onboarded you.</p>}
        <div className="mt-3 border-t border-forest/20 pt-2">
          <p className="pt-1 text-sm font-bold">{isCustomer ? 'Already a Zenvego partner?' : 'Looking for another sign-in?'}</p>
          <div className="flex flex-wrap gap-x-4">
            {roleOrder.filter(key => key !== portal).map(key => <Link key={key} href={portals[key].href} className="inline-flex min-h-11 items-center gap-1.5 rounded text-sm font-extrabold text-teal hover:underline"><Icon name={portals[key].icon} size={16}/>{portals[key].name}<Icon name="arrow" size={14}/></Link>)}
          </div>
        </div>
      </section>
    </div>
    <footer className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 pb-4 text-sm font-semibold sm:px-10 lg:px-16 lg:pb-6">
      <span>Zenvego · Your neighbourhood market</span><span>Market photography: Unsplash</span>
    </footer>
  </main>
}
