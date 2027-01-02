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
    'Create an account',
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
  const [partnerLogin,setPartnerLogin]=useState(false)
  const [loginOpen, setLoginOpen] = useState(false)
  const [visit, setVisit] = useState(0)
  const check = useRef<AbortController | null>(null)
  const isCustomer = portal === 'customer'
  const creating = isCustomer && signup
  const [
    ,
    welcome,
    signIn,
    emailLabel,
    passwordLabel,
    newLabel,
    createLabel,
    existingLabel,
    passwordHint,
  ] = languages[language]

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
        className="min-h-10 bg-cream"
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
    <div lang={language}>
      {isCustomer && (
        <div className="-mt-3 flex flex-wrap items-center justify-between gap-x-2">
          <span className="flex items-center gap-2 text-sm font-bold text-teal">
            <Icon name="basket" size={19} />
            Customer
          </span>
          {languagePicker}
        </div>
      )}
      <p className="mt-2 text-sm leading-relaxed">
        {creating
          ? 'Create a customer account to shop from local growers.'
          : isCustomer
            ? 'Sign in to see local listings and save your shopping list.'
            : 'Use the email registered with your partner account.'}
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
        {creating && <label className="block text-sm font-bold">
          Mobile number (+91)
          <input name="phone" type="tel" inputMode="tel" autoComplete="tel-national" required pattern="[6-9][0-9]{9}" maxLength={10} placeholder="10-digit mobile number" className={`${fieldStyle} mt-2`}/>
          <span className="mt-1 block text-sm font-normal">Preview only. This number isn’t submitted; you can save a delivery number in your profile.</span>
        </label>}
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
          <section aria-labelledby="otp-preview-title" className="space-y-3 rounded-2xl border border-teal/20 bg-white p-4">
            <h3 ref={otpHeading} tabIndex={-1} id="otp-preview-title" className="text-base font-extrabold text-teal">Step 2 of 2 · Email verification preview</h3>
            <p className="text-sm wrap-anywhere">No code was sent to <strong>{signupEmail}</strong>. You can still create an account using the existing email and password flow, without verification.</p>
            <label className="block text-sm font-bold">6-digit email code
              <input className={`${fieldStyle} mt-1`} inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000" disabled />
            </label>
            <button type="button" disabled={pending} className={linkStyle} onClick={() => {
              const email = otpHeading.current?.closest('form')?.querySelector<HTMLInputElement>('input[name="email"]')
              setOtpPreview(false)
              requestAnimationFrame(() => email?.focus())
            }}>Edit details</button>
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
          {pending ? 'Please wait…' : creating ? (otpPreview ? 'Create account without verification' : 'Preview email verification') : signIn}
          <Icon name="arrow" size={18} />
        </button>
      </form>
      {isCustomer && <div className="mt-4 space-y-1">
        <button type="button" className={`${light} w-full border-forest/20 bg-white disabled:opacity-100`} disabled aria-describedby="google-unavailable">
          <span aria-hidden="true" className="text-lg font-extrabold text-[#225ec2]">G</span> Continue with Google
        </button>
        <p id="google-unavailable" className="text-center text-sm">Google sign-in isn’t connected yet.</p>
      </div>}
      {isCustomer ? (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 text-sm">
          <span>{creating ? existingLabel : newLabel}</span>
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              setSignup(!signup)
              setOtpPreview(false)
              setError('')
              setShown(false)
            }}
            className={`${linkStyle} underline`}
          >
            {creating ? signIn : createLabel}
          </button>
        </div>
      ) : (
        <p className="mt-3 text-sm leading-relaxed">
          Need access? Contact the Zenvego team that onboarded you.
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-x-5 border-t border-forest/15 pt-3">
        {roleOrder
          .filter((key) => key !== portal)
          .map((key) => (
            <Link key={key} href={portals[key].href} className={linkStyle}>
              <Icon name={portals[key].icon} size={16} />
              {portals[key].name}
              <Icon name="upRight" size={14} />
            </Link>
          ))}
      </div>
    </div>
  )

  if(!isCustomer&&!roles.includes(active)&&!partnerLogin) return <Dashboard key={`preview-${portal}`} preview role={roleOrder.indexOf(portal)} allowed={[]} signOut={()=>setPartnerLogin(true)} openLogin={()=>setPartnerLogin(true)} changeRole={()=>{}}/>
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
            setSignup(!!create)
            setOtpPreview(false)
            setSignupEmail('')
            setShown(false)
            setError('')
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
      <header className={`${shell} flex min-h-[76px] flex-wrap items-center justify-between gap-3`}>
        <Link href="/" aria-label="Zenvego home" className="flex min-h-11 items-center">
          <Brand />
        </Link>
        <button className={linkStyle} onClick={()=>setPartnerLogin(false)}>Portal preview</button>
        {languagePicker}
      </header>
      <div className="relative isolate flex flex-1 flex-col justify-center border-t border-forest/10">
        <div className={`${shell} py-8 sm:py-12`}>
          <section className="mx-auto max-w-[430px] md:mx-0 md:w-[45%]">
            <p className="mb-4 flex items-center gap-2 text-sm font-extrabold text-teal">
              <Icon name={portals[portal].icon} size={21} />
              {portals[portal].name}
            </p>
            <h1
              lang={language}
              className="font-editorial text-5xl leading-tight font-semibold tracking-[-.055em] sm:text-6xl"
            >
              {signIn}
            </h1>
            {form}
          </section>
        </div>
        <div className="relative -z-10 aspect-[1.65] md:absolute md:inset-y-0 md:right-0 md:aspect-auto md:w-[53%]">
          <Image
            fill
            sizes="(min-width: 768px) 53vw, 100vw"
            src="/market-garden.webp"
            alt=""
            preload
            className="object-cover object-right max-md:mask-t-from-90% md:mask-l-from-85% md:object-[87%_center]"
          />
        </div>
      </div>
    </main>
  )
}
