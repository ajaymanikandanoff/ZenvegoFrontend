'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {
  SUPPORT_EMAIL,
  addressProofTypes,
  approximate,
  calculateAge,
  vehicleTypes,
} from '@/lib/local-market'
import type { Point } from '@/lib/local-market'
import { useDeviceLocation } from './customer-tools'
import { Dashboard } from './dashboard'
import { Brand, Icon, Modal, fieldStyle, light, shell, solid } from './market-ui'

const portals = {
  customer: { name: 'Customer', href: '/', icon: 'basket' },
  grower: { name: 'Home Grower', href: '/grower', icon: 'leaf' },
  delivery: { name: 'Delivery Partner', href: '/delivery', icon: 'scooter' },
} as const
type Portal = keyof typeof portals
const roleOrder: Portal[] = ['customer', 'grower', 'delivery']
const languages = {
  en: [
    'English',
    'Welcome back',
    'Sign in',
    'Email address',
    'Password',
    'New to Zenvego?',
    'Create account',
    'Already have an account?',
    'Use at least 12 characters.',
  ],
  ta: [
    'தமிழ்',
    'மீண்டும் வரவேற்கிறோம்',
    'உள்நுழைக',
    'மின்னஞ்சல் முகவரி',
    'கடவுச்சொல்',
    'ஜென்வெகோவுக்குப் புதியவரா?',
    'கணக்கு உருவாக்கவும்',
    'ஏற்கெனவே கணக்கு உள்ளதா?',
    'குறைந்தது 12 எழுத்துகளைப் பயன்படுத்தவும்.',
  ],
  te: [
    'తెలుగు',
    'తిరిగి స్వాగతం',
    'సైన్ ఇన్',
    'ఇమెయిల్ చిరునామా',
    'పాస్‌వర్డ్',
    'జెన్‌వెగోకు కొత్తా?',
    'ఖాతాను సృష్టించండి',
    'ఇప్పటికే ఖాతా ఉందా?',
    'కనీసం 12 అక్షరాలు ఉపయోగించండి.',
  ],
  hi: [
    'हिन्दी',
    'फिर से स्वागत है',
    'साइन इन करें',
    'ईमेल पता',
    'पासवर्ड',
    'ज़ेनवेगो पर नए हैं?',
    'खाता बनाएँ',
    'पहले से खाता है?',
    'कम से कम 12 अक्षर इस्तेमाल करें।',
  ],
} as const
type Language = keyof typeof languages

function readRoles(value: unknown): Portal[] {
  return Array.isArray(value) ? roleOrder.filter((role) => value.includes(role)) : []
}

export function Entry({ portal }: { portal: Portal }) {
  const [language, setLanguage] = useState<Language>('en')
  const [signup, setSignup] = useState(false)
  const [shown, setShown] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [roles, setRoles] = useState<Portal[]>([])
  const [active, setActive] = useState<Portal>(portal)
  const [loginOpen, setLoginOpen] = useState(false)
  const [visit, setVisit] = useState(0)
  const [signupPoint, setSignupPoint] = useState<Point>()
  const [dobInput, setDobInput] = useState('')
  const { locating, locate, geoNotice } = useDeviceLocation()
  const dobAge = dobInput ? calculateAge(dobInput) : null
  const under18 = dobAge !== null && dobAge < 18
  const check = useRef<AbortController | null>(null)
  const isCustomer = portal === 'customer'
  const creating = signup
  const [
    ,
    welcome,
    signIn,
    emailLabel,
    passwordLabel,
    ,
    createLabel,
    ,
    passwordHint,
  ] = languages[language]

  useEffect(() => {
    const controller = new AbortController()
    check.current = controller
    fetch('/session', { cache: 'no-store', signal: controller.signal })
      .then(async (response): Promise<{ roles?: unknown }> => (response.ok ? response.json() : {}))
      .then((result) => {
        if (controller.signal.aborted) return
        const granted = readRoles(result.roles)
        setRoles(granted)
        setActive(portal)
      })
      .catch(() => {})
    return () => controller.abort()
  }, [portal])

  function switchMode(create: boolean) {
    setSignup(create)
    setError('')
    setShown(false)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const fields = new FormData(event.currentTarget)
    check.current?.abort()
    setError('')
    setPending(true)
    try {
      const response = await fetch('/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: creating ? 'signup' : 'login',
          role: portal,
          email: fields.get('email'),
          password: fields.get('password'),
          ...(creating
            ? {
                name: fields.get('name'),
                phone: fields.get('phone'),
                businessName: fields.get('businessName'),
                locationAddress: fields.get('locationAddress'),
                postcode: fields.get('postcode'),
                vehicleType: fields.get('vehicleType'),
                vehicleNumber: fields.get('vehicleNumber'),
                dateOfBirth: fields.get('dateOfBirth'),
                aadhaarNumber: fields.get('aadhaarNumber'),
                aadhaarPhone: fields.get('aadhaarPhone'),
                addressProofType: fields.get('addressProofType'),
                drivingLicenceNumber: fields.get('drivingLicenceNumber'),
                drivingLicenceExpiry: fields.get('drivingLicenceExpiry'),
                point: signupPoint ? approximate(signupPoint) : undefined,
              }
            : {}),
        }),
      })
      const result = await response.json()
      if (!response.ok) {
        setError(result.error ?? 'Something went wrong. Please try again.')
        return
      }
      const granted = readRoles(result.roles)
      if (!granted.includes(portal)) {
        setError('This account doesn’t have access to this portal.')
        return
      }
      setActive(portal)
      setRoles(granted)
      setLoginOpen(false)
      setShown(false)
      if (!isCustomer) window.scrollTo(0, 0)
    } catch {
      setError('Could not connect. Please try again.')
    } finally {
      setPending(false)
    }
  }

  async function signOut() {
    try {
      const response = await fetch('/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'logout' }),
      })
      if (!response.ok) throw new Error()
      setRoles([])
      setVisit((value) => value + 1)
      setError('')
      setLoginOpen(false)
      setActive(portal)
      setSignup(false)
      setShown(false)
      window.scrollTo(0, 0)
    } catch {
      setError('Could not sign out. Please try again.')
    }
  }

  const languagePicker = (
    <label className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-teal">
      <Icon name="globe" size={17} />
      <span className="sr-only">Sign-in language</span>
      <select
        value={language}
        onChange={(event) => setLanguage(event.target.value as Language)}
        className="min-h-10 bg-transparent"
      >
        {(Object.keys(languages) as Language[]).map((code) => (
          <option lang={code} key={code} value={code}>
            {languages[code][0]}
          </option>
        ))}
      </select>
    </label>
  )

  const form = (
    <div lang={language} className="min-w-0 wrap-anywhere">
      <div
        role="group"
        aria-label="Account options"
        className="grid grid-cols-2 rounded-full bg-cream p-1"
      >
        {[signIn, createLabel].map((name, i) => (
          <button
            key={i}
            type="button"
            aria-pressed={signup === Boolean(i)}
            disabled={pending}
            onClick={() => switchMode(Boolean(i))}
            className={`min-h-11 rounded-full px-2 py-2 text-[13px] font-bold transition-colors sm:text-sm ${
              signup === Boolean(i) ? 'bg-forest text-cream shadow-sm' : 'text-teal hover:bg-teal/5'
            }`}
          >
            {name}
          </button>
        ))}
      </div>

      <div className="mt-5 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 rounded-full bg-leaf/15 px-3 py-1.5 text-xs font-bold text-teal">
          <Icon name={portals[portal].icon} size={16} />
          {portals[portal].name}
        </span>
        {isCustomer && languagePicker}
      </div>

      {!isCustomer && (
        <h1 className="mt-4 font-editorial text-[36px] leading-[1.06] font-semibold tracking-[-.045em] lg:text-[42px]">
          {creating ? createLabel : welcome}
        </h1>
      )}

      <p className="mt-1.5 text-sm leading-relaxed text-forest/75">
        {creating
          ? portal === 'customer'
            ? 'Shop fresh harvests directly from local growers.'
            : portal === 'grower'
              ? 'Register your garden or home shop and share your pickup selling point.'
              : 'Create a 18+ KYC & DL verified delivery account for trips up to 50 km.'
          : isCustomer
            ? 'Sign in to see local listings and save your shopping list.'
            : `Sign in to your ${portals[portal].name.toLowerCase()} account on zenvego.in.`}
      </p>

      <form
        key={`${portal}-${String(creating)}`}
        aria-label={`${portals[portal].name} ${creating ? 'signup' : 'sign in'}`}
        onSubmit={submit}
        className="mt-5 space-y-3.5"
      >
        {creating && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-bold">
              Full name
              <input
                name="name"
                type="text"
                autoComplete="name"
                required={!isCustomer}
                maxLength={100}
                placeholder="Full legal name"
                className={`${fieldStyle} mt-1.5`}
              />
            </label>
            <label className="block text-sm font-bold">
              Mobile number
              <input
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required={!isCustomer}
                maxLength={15}
                placeholder="+91 98765 43210"
                className={`${fieldStyle} mt-1.5`}
              />
            </label>
          </div>
        )}

        {creating && (portal === 'grower' || portal === 'delivery') && (
          <div className="space-y-3 rounded-2xl border border-teal/20 bg-cream/70 p-4">
            <p className="text-xs font-extrabold tracking-wider text-teal uppercase">
              Mandatory 18+ KYC &amp; Identity Verification
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-bold">
                Date of Birth (18+ only)
                <input
                  name="dateOfBirth"
                  type="date"
                  required
                  value={dobInput}
                  onChange={(e) => setDobInput(e.target.value)}
                  className={`${fieldStyle} mt-1.5`}
                />
              </label>
              <label className="text-sm font-bold">
                Address Proof Type
                <select name="addressProofType" required className={`${fieldStyle} mt-1.5`}>
                  {addressProofTypes.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {under18 && (
              <p role="alert" className="rounded-lg bg-harvest/15 p-2.5 text-xs font-bold text-forest">
                Age {dobAge} detected: Partners under 18 cannot register on zenvego.in due to safety and legal compliance.
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-bold">
                Aadhaar Number (12 digits)
                <input
                  name="aadhaarNumber"
                  type="text"
                  inputMode="numeric"
                  pattern="\d{12}"
                  required
                  maxLength={12}
                  placeholder="12-digit Aadhaar"
                  className={`${fieldStyle} mt-1.5`}
                />
              </label>
              <label className="text-sm font-bold">
                Aadhaar-linked Mobile
                <input
                  name="aadhaarPhone"
                  type="tel"
                  inputMode="tel"
                  required
                  maxLength={15}
                  placeholder="+91 98765 43210"
                  className={`${fieldStyle} mt-1.5`}
                />
              </label>
            </div>
          </div>
        )}

        {creating && portal === 'grower' && (
          <div className="space-y-3 rounded-2xl border border-forest/12 bg-cream/50 p-4">
            <label className="block text-sm font-bold">
              Garden / Selling point name
              <input
                name="businessName"
                type="text"
                required
                maxLength={100}
                placeholder="e.g. Meera's Terrace Garden"
                className={`${fieldStyle} mt-1.5`}
              />
            </label>
            <label className="block text-sm font-bold">
              Residential &amp; Selling point address
              <input
                name="locationAddress"
                type="text"
                required
                maxLength={180}
                placeholder="House/Flat, Street, Area & City"
                className={`${fieldStyle} mt-1.5`}
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm font-bold">
                Pickup PIN code
                <input
                  name="postcode"
                  type="text"
                  inputMode="numeric"
                  pattern="[1-9][0-9]{5}"
                  required
                  maxLength={6}
                  placeholder="6-digit PIN"
                  className={`${fieldStyle} mt-1.5`}
                />
              </label>
              <div className="flex items-end">
                <button
                  type="button"
                  disabled={locating}
                  onClick={() => locate(setSignupPoint)}
                  className={`${light} w-full`}
                >
                  <Icon name="pin" size={16} />
                  {locating
                    ? 'Locating…'
                    : signupPoint
                      ? `GPS (${signupPoint.lat}, ${signupPoint.lng})`
                      : 'Pin pickup GPS'}
                </button>
              </div>
            </div>
            {geoNotice && <p className="text-xs text-forest/80">{geoNotice}</p>}
          </div>
        )}

        {creating && portal === 'delivery' && (
          <div className="space-y-3 rounded-2xl border border-forest/12 bg-cream/50 p-4">
            <label className="block text-sm font-bold">
              Residential address (as per Address Proof)
              <input
                name="locationAddress"
                type="text"
                required
                maxLength={180}
                placeholder="House/Flat, Street, Area & City"
                className={`${fieldStyle} mt-1.5`}
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-bold">
                Driving Licence Number
                <input
                  name="drivingLicenceNumber"
                  type="text"
                  required
                  maxLength={24}
                  placeholder="KA01-20200048291"
                  className={`${fieldStyle} mt-1.5 uppercase`}
                />
              </label>
              <label className="text-sm font-bold">
                Licence Expiry Date
                <input
                  name="drivingLicenceExpiry"
                  type="date"
                  required
                  className={`${fieldStyle} mt-1.5`}
                />
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-bold">
                Vehicle type
                <select name="vehicleType" className={`${fieldStyle} mt-1.5`} defaultValue="E_BIKE">
                  {vehicleTypes.map((v) => (
                    <option key={v.value} value={v.value}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-bold">
                Base PIN code
                <input
                  name="postcode"
                  type="text"
                  inputMode="numeric"
                  pattern="[1-9][0-9]{5}"
                  maxLength={6}
                  placeholder="6-digit PIN"
                  className={`${fieldStyle} mt-1.5`}
                />
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm font-bold">
                Vehicle number (optional)
                <input
                  name="vehicleNumber"
                  type="text"
                  maxLength={24}
                  placeholder="KA-01-EV-4021"
                  className={`${fieldStyle} mt-1.5`}
                />
              </label>
              <div className="flex items-end">
                <button
                  type="button"
                  disabled={locating}
                  onClick={() => locate(setSignupPoint)}
                  className={`${light} w-full`}
                >
                  <Icon name="navigate" size={16} />
                  {locating
                    ? 'Locating…'
                    : signupPoint
                      ? `GPS Ready`
                      : 'Enable 30 km GPS'}
                </button>
              </div>
            </div>
            {geoNotice && <p className="text-xs text-forest/80">{geoNotice}</p>}
          </div>
        )}

        <label className="block text-sm font-bold">
          {emailLabel}
          <input
            name="email"
            type="email"
            autoComplete={creating ? 'email' : 'username'}
            required
            maxLength={254}
            placeholder="you@example.com"
            className={`${fieldStyle} mt-1.5`}
          />
        </label>
        <div>
          <label htmlFor="entry-password" className="text-sm font-bold">
            {passwordLabel}
          </label>
          <div className="relative mt-1.5">
            <input
              key={String(creating)}
              id="entry-password"
              name="password"
              type={shown ? 'text' : 'password'}
              aria-describedby={creating ? 'password-hint' : undefined}
              autoComplete={creating ? 'new-password' : 'current-password'}
              required
              minLength={creating ? 12 : undefined}
              maxLength={128}
              className={`${fieldStyle} block pr-[74px]`}
            />
            <button
              type="button"
              aria-label={shown ? 'Hide password' : 'Show password'}
              aria-pressed={shown}
              onClick={() => setShown(!shown)}
              className="absolute top-0.5 right-1 min-h-11 min-w-14 rounded px-2 text-sm font-bold text-teal underline decoration-teal/45 underline-offset-3"
            >
              {shown ? 'Hide' : 'Show'}
            </button>
          </div>
          {creating && (
            <p id="password-hint" className="mt-1.5 text-sm">
              {passwordHint}
            </p>
          )}
        </div>
        {error && (
          <p
            role="alert"
            className="rounded-md border-l-4 border-harvest bg-harvest/12 p-2.5 text-sm font-semibold"
          >
            {error}
          </p>
        )}
        <button type="submit" disabled={pending || (creating && under18)} className={`${solid} w-full`}>
          {pending ? 'Please wait…' : creating ? createLabel : signIn}
          <Icon name="arrow" size={18} />
        </button>
      </form>

      <div className="mt-3">
        <a
          href={`/auth/google?role=${portal}`}
          className={`${light} w-full border-forest/20 bg-white text-forest`}
        >
          <span aria-hidden="true" className="text-lg font-extrabold text-[#225ec2]">
            G
          </span>
          Continue with Google
        </a>
      </div>

      <p className="mt-3 text-center text-xs text-forest/70">
        Support &amp; onboarding:{' '}
        <a href={`mailto:${SUPPORT_EMAIL}`} className="font-bold text-teal underline">
          {SUPPORT_EMAIL}
        </a>
      </p>

      <nav
        aria-label="Portals"
        className="mt-5 grid grid-cols-2 gap-x-2 border-t border-forest/12 pt-3 text-xs font-bold text-teal xl:flex xl:justify-between"
      >
        {[...roleOrder, 'admin' as const].map((key) => {
          const item =
            key === 'admin' ? { href: '/admin-console', name: 'Admin Console' } : portals[key]
          return (
            <Link
              key={key}
              href={item.href}
              aria-current={key === portal ? 'page' : undefined}
              className="flex min-h-10 items-center justify-center gap-1.5 hover:underline aria-current:text-forest"
            >
              {key === portal && <span className="size-1.5 shrink-0 rounded-full bg-harvest" />}
              {item.name}
            </Link>
          )
        })}
      </nav>
    </div>
  )

  if (isCustomer || roles.includes(active))
    return (
      <>
        {error && roles.includes(active) && (
          <p role="alert" className="bg-cream p-3 text-center text-sm font-bold">
            {error}
          </p>
        )}
        <Dashboard
          key={visit}
          allowed={roles.map((role) => roleOrder.indexOf(role))}
          role={roleOrder.indexOf(active)}
          changeRole={(index) => {
            const next = roleOrder[index]
            if (roles.includes(next)) {
              setActive(next)
              window.scrollTo(0, 0)
            }
          }}
          signOut={signOut}
          openLogin={(create) => {
            switchMode(!!create)
            setLoginOpen(true)
          }}
        />
        {loginOpen && !roles.includes(active) && (
          <Modal
            title={creating ? createLabel : welcome}
            onClose={() => {
              if (!pending) setLoginOpen(false)
            }}
          >
            {form}
          </Modal>
        )}
      </>
    )

  return (
    <main className="flex min-h-svh flex-col bg-cream">
      <header className="border-b border-forest/10">
        <div className={shell}>
          <div className="mx-auto flex min-h-[76px] max-w-6xl flex-wrap items-center justify-between gap-2">
            <Link href="/" aria-label="Zenvego home" className="flex min-h-11 items-center">
              <Brand />
            </Link>
            {languagePicker}
          </div>
        </div>
      </header>

      <div className={`${shell} my-auto py-6 sm:py-10`}>
        <div className="mx-auto grid max-w-lg items-start gap-6 md:max-w-6xl md:grid-cols-2 lg:grid-cols-12 lg:gap-10 xl:gap-16">
          <section className="min-w-0 rounded-[28px] border border-forest/12 bg-white p-6 shadow-sm sm:p-8 lg:col-span-6">
            {form}
          </section>

          <aside className="min-w-0 overflow-hidden rounded-[28px] bg-forest text-cream shadow-lg md:flex md:flex-col lg:sticky lg:top-8 lg:col-span-6">
            <div className="relative aspect-[4/3] w-full">
              <Image
                fill
                sizes="(min-width: 1280px) 544px, (min-width: 768px) 45vw, 100vw"
                src={portal === 'grower' ? '/market-garden.webp' : '/weekly-produce.webp'}
                alt={portal === 'grower' ? 'Home grower holding fresh harvest basket' : 'Fresh local produce packed for neighbourhood delivery'}
                preload
                className="object-cover object-top"
              />
            </div>
            <div className="p-6 lg:p-8">
              <p className="flex items-center gap-2 text-xs font-bold tracking-[.14em] uppercase">
                <Icon name="sprout" className="text-leaf" size={19} />
                Zenvego partners
              </p>
              <h2 className="mt-4 font-editorial text-3xl leading-[1.08] font-semibold tracking-[-.035em] sm:text-4xl lg:text-[42px]">
                {portal === 'grower' ? (
                  <>
                    Grow for your <em className="text-leaf">neighbours.</em>
                  </>
                ) : (
                  <>
                    Deliver fresh, <em className="text-leaf">close to home.</em>
                  </>
                )}
              </h2>
              <ul className="mt-6 grid grid-cols-3 gap-2 border-t border-cream/20 pt-5 text-xs leading-relaxed font-semibold lg:text-sm">
                {(
                  [
                    ['lock', '18+ Verified Safety'],
                    ['chart', 'Transparent Earnings'],
                    ['navigate', 'India Street Tracking'],
                  ] as const
                ).map(([icon, text]) => (
                  <li key={icon} className="flex flex-col items-center gap-2 text-center">
                    <Icon name={icon} size={21} className="text-leaf" />
                    <span className="max-w-28 text-balance">{text}</span>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </div>
      </div>
    </main>
  )
}
