'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Dashboard } from './dashboard'
import { Brand, Icon, Modal, fieldStyle, light, linkStyle, shell, solid } from './market-ui'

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
  const [otpPreview, setOtpPreview] = useState(false)
  const [signupEmail, setSignupEmail] = useState('')
  const otpHeading = useRef<HTMLHeadingElement>(null)
  const [shown, setShown] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [roles, setRoles] = useState<Portal[]>([])
  const [active, setActive] = useState<Portal>(portal)
  const [partnerLogin, setPartnerLogin] = useState(false)
  const [loginOpen, setLoginOpen] = useState(false)
  const [visit, setVisit] = useState(0)
  const check = useRef<AbortController | null>(null)
  const isCustomer = portal === 'customer'
  const creating = isCustomer && signup
  const [, welcome, signIn, emailLabel, passwordLabel, , createLabel, , passwordHint] =
    languages[language]

  useEffect(() => {
    if (otpPreview) otpHeading.current?.focus()
  }, [otpPreview])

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

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const fields = new FormData(event.currentTarget)
    if (creating && !otpPreview) {
      setSignupEmail(String(fields.get('email')))
      setOtpPreview(true)
      setError('')
      return
    }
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
  function switchMode(create: boolean) {
    setSignup(create)
    setOtpPreview(false)
    setSignupEmail('')
    setError('')
    setShown(false)
  }
  function preview() {
    switchMode(false)
    setPartnerLogin(false)
    window.scrollTo(0, 0)
  }
  const partnerSignup = !isCustomer && signup
  const form = (
    <div lang={language} className="min-w-0 wrap-anywhere">
      <div
        role="group"
        aria-label="Account options"
        className={`grid grid-cols-2 rounded-full p-1 ${isCustomer ? 'bg-white' : 'bg-cream'}`}
      >
        {[signIn, createLabel].map((name, i) => (
          <button
            key={i}
            type="button"
            aria-pressed={signup === Boolean(i)}
            disabled={pending}
            onClick={() => switchMode(Boolean(i))}
            className={`min-h-11 rounded-full px-2 py-2 text-[13px] font-bold transition-colors sm:text-sm ${signup === Boolean(i) ? 'bg-forest text-cream shadow-sm' : 'text-teal hover:bg-teal/5'}`}
          >
            {name}
          </button>
        ))}
      </div>
      <div className={`flex items-center justify-between gap-2 ${isCustomer ? 'mt-2' : 'mt-6'}`}>
        <span className="inline-flex items-center gap-2 rounded-full bg-leaf/15 px-3 py-1.5 text-xs font-bold text-teal">
          <Icon name={portals[portal].icon} size={16} />
          {portals[portal].name}
        </span>
        {isCustomer && languagePicker}
      </div>
      {!isCustomer && (
        <h1 className="mt-4 font-editorial text-[38px] leading-[1.06] font-semibold tracking-[-.045em] lg:text-[44px]">
          {signup ? createLabel : welcome}
        </h1>
      )}
      {partnerSignup ? (
        <section className="mt-3 space-y-5">
          <p className="text-sm leading-relaxed">
            Zenvego sets up partner accounts directly. Contact the onboarding team to get started.
          </p>
          <ol className="space-y-4 rounded-2xl bg-cream p-4 text-sm leading-relaxed">
            {[
              'You must be at least 18 years old.',
              portal === 'grower'
                ? 'Prepare proof of identity and your garden’s pickup address.'
                : 'Prepare proof of identity and a valid driving licence.',
              'Once your account is ready, sign in with your registered email.',
            ].map((text, i) => (
              <li key={i} className="flex items-start gap-3">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-teal/10 text-xs font-bold text-teal">
                  {i + 1}
                </span>
                {text}
              </li>
            ))}
          </ol>
          <button type="button" className={`${solid} w-full`} onClick={preview}>
            Preview {portal === 'grower' ? 'grower' : 'delivery'} dashboard
            <Icon name="arrow" size={18} />
          </button>
        </section>
      ) : (
        <>
          <p className="mt-1 text-sm leading-relaxed text-forest/75">
            {creating
              ? 'Shop from local growers with a customer account.'
              : isCustomer
                ? 'Sign in to see local listings and save your shopping list.'
                : 'Sign in with your registered partner email.'}
          </p>
          <form
            key={String(creating)}
            aria-label={`${portals[portal].name} ${creating ? 'signup' : 'sign in'}`}
            onSubmit={submit}
            className="mt-5 space-y-3.5 sm:mt-6"
          >
            <div hidden={creating && otpPreview} className="space-y-3.5">
              <label className="block text-sm font-bold">
                {emailLabel}
                <input
                  name="email"
                  type="email"
                  autoComplete={creating ? 'email' : 'username'}
                  required
                  maxLength={254}
                  placeholder="you@example.com"
                  className={`${fieldStyle} mt-2`}
                />
              </label>
              {creating && (
                <label className="block text-sm font-bold">
                  Mobile number (+91)
                  <input
                    name="phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel-national"
                    required
                    pattern="[6-9][0-9]{9}"
                    maxLength={10}
                    placeholder="10-digit mobile number"
                    className={`${fieldStyle} mt-2`}
                  />
                  <span className="mt-1 block text-sm font-normal">
                    Preview only. This number isn’t submitted; you can save a delivery number in
                    your profile.
                  </span>
                </label>
              )}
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
            </div>
            {creating && otpPreview && (
              <section
                aria-labelledby="otp-preview-title"
                className="space-y-3 rounded-2xl border border-teal/20 bg-white p-4"
              >
                <h3
                  ref={otpHeading}
                  tabIndex={-1}
                  id="otp-preview-title"
                  className="text-base font-extrabold text-teal"
                >
                  Step 2 of 2 · Email verification preview
                </h3>
                <p className="text-sm wrap-anywhere">
                  No code was sent to <strong>{signupEmail}</strong>. You can still create an
                  account using the existing email and password flow, without verification.
                </p>
                <label className="block text-sm font-bold">
                  6-digit email code
                  <input
                    className={`${fieldStyle} mt-1`}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="000000"
                    disabled
                  />
                </label>
                <button
                  type="button"
                  disabled={pending}
                  className={linkStyle}
                  onClick={() => {
                    const email = otpHeading.current
                      ?.closest('form')
                      ?.querySelector<HTMLInputElement>('input[name="email"]')
                    setOtpPreview(false)
                    requestAnimationFrame(() => email?.focus())
                  }}
                >
                  Edit details
                </button>
              </section>
            )}
            {error && (
              <p
                role="alert"
                className="rounded-md border-l-4 border-harvest bg-harvest/12 p-2.5 text-sm font-semibold"
              >
                {error}
              </p>
            )}
            <button type="submit" disabled={pending} className={`${solid} w-full`}>
              {pending
                ? 'Please wait…'
                : creating
                  ? otpPreview
                    ? 'Create account without verification'
                    : 'Preview email verification'
                  : signIn}
              <Icon name="arrow" size={18} />
            </button>
          </form>
        </>
      )}
      {!otpPreview && (
        <div className="mt-3 space-y-2">
          <button
            type="button"
            className={`${light} w-full border-forest/20 bg-white disabled:cursor-not-allowed disabled:opacity-100`}
            disabled
            aria-describedby="google-unavailable"
          >
            <span aria-hidden="true" className="text-lg font-extrabold text-[#225ec2]">
              G
            </span>{' '}
            Continue with Google
          </button>
          <p id="google-unavailable" className="text-center text-xs text-forest/65">
            Google sign-in isn’t connected yet.
          </p>
        </div>
      )}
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
              onClick={
                key === portal
                  ? (e) => {
                      e.preventDefault()
                      if (isCustomer) setLoginOpen(false)
                      else preview()
                    }
                  : undefined
              }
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

  if (!isCustomer && !roles.includes(active) && !partnerLogin)
    return (
      <Dashboard
        key={`preview-${portal}`}
        preview
        role={roleOrder.indexOf(portal)}
        allowed={[]}
        signOut={() => setPartnerLogin(true)}
        openLogin={() => setPartnerLogin(true)}
        changeRole={() => {}}
      />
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
          <div className="zen-operations">
            <Modal
              title={creating ? createLabel : welcome}
              onClose={() => {
                if (!pending) setLoginOpen(false)
              }}
            >
              {form}
            </Modal>
          </div>
        )}
      </>
    )

  return (
    <main className="zen-operations flex min-h-svh flex-col bg-cream">
      <header className="border-b border-forest/10">
        <div className={shell}>
          <div className="mx-auto flex min-h-[76px] max-w-6xl flex-wrap items-center justify-between gap-2">
            <Link href="/" aria-label="Zenvego home" className="flex min-h-11 items-center">
              <Brand />
            </Link>
            <div className="flex items-center gap-6">
              <button className={`${linkStyle} max-sm:hidden`} onClick={preview}>
                Portal preview
                <Icon name="upRight" size={15} />
              </button>
              {languagePicker}
            </div>
          </div>
        </div>
      </header>
      <div className={`${shell} my-auto py-6 sm:py-10`}>
        <div className="mx-auto grid max-w-lg items-start gap-6 md:max-w-6xl md:grid-cols-2 lg:grid-cols-12 lg:gap-10 xl:gap-16">
          <section className="min-w-0 rounded-[28px] border border-forest/12 bg-white p-6 shadow-sm sm:p-8 lg:col-span-6">
            {form}
          </section>
          <aside className="hidden min-w-0 overflow-hidden rounded-[28px] bg-forest text-cream shadow-lg md:flex md:flex-col lg:sticky lg:top-8 lg:col-span-6">
            <div className="relative aspect-[4/3] w-full">
              <Image
                fill
                sizes="(min-width: 1280px) 544px, 45vw"
                src={portal === 'grower' ? '/market-garden.webp' : '/weekly-produce.webp'}
                alt=""
                className="object-cover object-top"
              />
            </div>
            <div className="p-6 lg:p-8">
              <p className="flex items-center gap-2 text-xs font-bold tracking-[.14em] uppercase">
                <Icon name="sprout" className="text-leaf" size={19} />
                Zenvego partners
              </p>
              <h2 className="mt-4 font-editorial text-4xl leading-[1.08] font-semibold tracking-[-.035em] lg:text-[42px]">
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
