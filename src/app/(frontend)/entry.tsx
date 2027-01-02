'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Dashboard } from './dashboard'
import { Brand, Icon, Modal, light, linkStyle, solid } from './market-ui'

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
  const [review, setReview] = useState(false)
  const [signupEmail, setSignupEmail] = useState('')
  const backButton = useRef<HTMLButtonElement>(null)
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
    if (review) backButton.current?.focus()
  }, [review])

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
    if (signup && !review) {
      if (isCustomer) setSignupEmail(String(new FormData(event.currentTarget).get('email')))
      setShown(false)
      setReview(true)
      setError('')
      return
    }
    if (signup && !isCustomer) return preview()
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
      setReview(false)
      setSignup(false)
      setShown(false)
      window.scrollTo(0, 0)
    } catch {
      setError('Could not sign out. Please try again.')
    }
  }

  const languagePicker = <LanguagePicker language={language} change={setLanguage} />
  function switchMode(create: boolean) {
    setSignup(create)
    setReview(false)
    setError('')
    setShown(false)
  }
  function preview() {
    switchMode(false)
    setPartnerLogin(false)
    window.scrollTo(0, 0)
  }
  const details = {
    en: ['Your details', 'Garden & verification', 'Vehicle & verification', 'Review your details'],
    ta: [
      'உங்கள் விவரங்கள்',
      'தோட்டம் மற்றும் சரிபார்ப்பு',
      'வாகனம் மற்றும் சரிபார்ப்பு',
      'உங்கள் விவரங்களைச் சரிபார்க்கவும்',
    ],
    te: ['మీ వివరాలు', 'తోట మరియు ధృవీకరణ', 'వాహనం మరియు ధృవీకరణ', 'మీ వివరాలను సరిచూడండి'],
    hi: ['आपकी जानकारी', 'बगीचा और सत्यापन', 'वाहन और सत्यापन', 'अपनी जानकारी जाँचें'],
  }[language]
  const heading = !signup
    ? welcome
    : details[!review ? 0 : portal === 'grower' ? 1 : portal === 'delivery' ? 2 : 3]
  const input =
    'mt-2 block h-12 w-full min-w-0 rounded-[10px] border border-forest/25 bg-white px-3.5 text-base font-medium placeholder:font-normal placeholder:text-forest/50 focus:border-teal'
  const label = 'block text-sm font-semibold'
  const form = (
    <div lang={language} className="min-w-0 wrap-anywhere">
      <div className="flex items-center justify-between gap-2">
        <p lang="en" className="text-sm font-bold text-teal">
          {portals[portal].name}
          {signup && (
            <span className="font-medium text-forest/70"> · Step {review ? 2 : 1} of 2</span>
          )}
        </p>
        {isCustomer && languagePicker}
      </div>
      {!isCustomer && (
        <h1 className="mt-3 font-editorial text-[44px] leading-[1.05] font-semibold tracking-[-.045em] lg:text-[52px]">
          {heading}
        </h1>
      )}
      {signup && (
        <p className="mt-3 text-sm leading-relaxed text-forest/75">
          {isCustomer
            ? 'Only your email and password are saved. You can add your name and phone to your profile later.'
            : 'Preview only. Use sample details. The Zenvego team sets up partner accounts.'}
        </p>
      )}
      <form
        key={String(signup)}
        aria-label={`${portals[portal].name} ${signup ? 'signup' : 'sign in'}`}
        onSubmit={submit}
        className="mt-6 space-y-5"
      >
        <fieldset hidden={review} className="min-w-0 space-y-4">
          {signup && (
            <label className={label}>
              Full name
              <input
                required
                pattern=".*\S.*"
                autoComplete={isCustomer ? 'name' : 'off'}
                className={input}
              />
            </label>
          )}
          <label className={label}>
            {emailLabel}
            <input
              className={input}
              type="email"
              name="email"
              required
              maxLength={254}
              placeholder="you@example.com"
              autoComplete={signup ? (isCustomer ? 'email' : 'off') : 'username'}
            />
          </label>
          {signup && (
            <label className={label}>
              Mobile number (+91)
              <input
                required
                autoComplete={isCustomer ? 'tel-national' : 'off'}
                type="tel"
                inputMode="numeric"
                pattern="[6-9][0-9]{9}"
                maxLength={10}
                placeholder="10-digit mobile number"
                className={input}
              />
            </label>
          )}
          <div>
            <label htmlFor="entry-password" className={label}>
              {passwordLabel}
            </label>
            <div className="relative">
              <input
                id="entry-password"
                name="password"
                required
                minLength={signup ? 12 : undefined}
                maxLength={128}
                aria-describedby={signup ? 'password-hint' : undefined}
                type={shown ? 'text' : 'password'}
                autoComplete={signup ? 'new-password' : 'current-password'}
                className={`${input} pr-20`}
              />
              <button
                type="button"
                aria-label={shown ? 'Hide password' : 'Show password'}
                aria-pressed={shown}
                onClick={() => setShown(!shown)}
                className="absolute inset-y-0 right-0 px-4 text-sm font-bold text-teal"
              >
                {shown ? 'Hide' : 'Show'}
              </button>
            </div>
            {signup && (
              <p id="password-hint" className="mt-1.5 text-xs text-forest/70">
                {passwordHint}
              </p>
            )}
          </div>
          {signup && !isCustomer && (
            <label className={label}>
              Date of birth <span className="font-normal text-forest/65">· Example only</span>
              <input className={input} type="date" disabled value="1995-01-01" />
            </label>
          )}
        </fieldset>
        {signup && (
          <fieldset hidden={!review} className="min-w-0 space-y-5">
            <button
              ref={backButton}
              type="button"
              disabled={pending}
              className={linkStyle}
              onClick={() => {
                setReview(false)
                setError('')
              }}
            >
              <Icon name="arrow" className="rotate-180" size={16} />
              Back
            </button>
            {isCustomer ? (
              <p className="text-sm leading-relaxed">
                Create your customer account with <strong>{signupEmail}</strong>? Your email won’t
                be verified.
              </p>
            ) : (
              <>
                {portal === 'delivery' ? (
                  <fieldset className="space-y-2">
                    <legend className="mb-2 text-sm font-bold">Which vehicle do you use?</legend>
                    {['Electric Bike', 'Scooter', 'Bicycle', 'Mini Van', 'Auto Rickshaw'].map(
                      (vehicle) => (
                        <label
                          key={vehicle}
                          className="flex min-h-12 items-center gap-3 rounded-[10px] border border-forest/20 bg-white px-4 text-sm font-semibold has-checked:border-teal"
                        >
                          <input
                            type="radio"
                            name="vehicle"
                            value={vehicle}
                            disabled={!review}
                            required
                            className="size-4 accent-teal"
                          />
                          {vehicle}
                        </label>
                      ),
                    )}
                  </fieldset>
                ) : (
                  <label className={label}>
                    What do you grow?
                    <input
                      disabled={!review}
                      required
                      className={input}
                      placeholder="Tomatoes, spinach, herbs"
                    />
                  </label>
                )}
                <p className="text-sm leading-relaxed">
                  Partners must be 18 or older.{' '}
                  {portal === 'grower'
                    ? 'The team will check your identity and garden pickup location.'
                    : 'The team will check your identity and licence if your vehicle requires one.'}{' '}
                  No documents are collected here.
                </p>
              </>
            )}
          </fieldset>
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
            : !signup
              ? signIn
              : !review
                ? 'Next'
                : isCustomer
                  ? createLabel
                  : 'Preview dashboard'}
          <Icon name="arrow" size={18} />
        </button>
      </form>
      {!signup && (
        <div className="mt-3 text-center">
          <button
            type="button"
            disabled
            aria-describedby="google-unavailable"
            className={`${light} min-h-12 w-full bg-white disabled:cursor-not-allowed disabled:opacity-100`}
          >
            <span aria-hidden="true" className="text-lg font-extrabold text-[#225ec2]">
              G
            </span>
            Continue with Google
          </button>
          <p id="google-unavailable" className="mt-2 text-xs text-forest/65">
            Google sign-in isn’t available yet.
          </p>
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-x-2 text-sm">
        <span>{signup ? existingLabel : newLabel}</span>
        <button
          type="button"
          disabled={pending}
          className={`${linkStyle} underline`}
          onClick={() => switchMode(!signup)}
        >
          {signup ? signIn : createLabel}
        </button>
      </div>
      <nav
        lang="en"
        aria-label="Portals"
        className="mt-5 flex flex-wrap justify-between gap-x-2 border-t border-forest/15 pt-3 text-xs font-semibold text-teal"
      >
        {roleOrder.map((key) => (
          <Link
            key={key}
            href={portals[key].href}
            aria-current={key === portal ? 'page' : undefined}
            onClick={
              key === portal
                ? (event) => {
                    event.preventDefault()
                    if (isCustomer) setLoginOpen(false)
                    else preview()
                  }
                : undefined
            }
            className="inline-flex min-h-11 items-center hover:underline aria-current:text-forest"
          >
            {portals[key].name}
          </Link>
        ))}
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
          <div className="zen-operations zen-entry" lang={language}>
            <Modal
              title={heading}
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
    <main className="zen-operations zen-entry min-h-svh bg-cream max-lg:flex max-lg:flex-col lg:grid lg:grid-cols-[minmax(460px,5fr)_7fr] lg:items-start">
      <section className="flex min-w-0 flex-col lg:min-h-svh">
        <header className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 sm:px-8 lg:px-[7%] lg:py-7">
          <Link href="/" aria-label="Zenvego home">
            <Brand />
          </Link>
          {languagePicker}
        </header>
        <div className="mx-auto my-auto w-full max-w-[448px] px-6 py-7 lg:py-10">{form}</div>
      </section>
      <figure
        className={`relative h-40 max-lg:order-first lg:sticky lg:top-0 lg:block lg:h-dvh ${signup ? 'hidden' : 'block'}`}
      >
        <Image
          fill
          sizes="(min-width:1024px) 58vw, 100vw"
          src={portal === 'grower' ? '/market-garden.webp' : '/weekly-produce.webp'}
          alt=""
          className={`object-cover ${portal === 'grower' ? 'object-[right_38%]' : 'object-center'}`}
        />
        <figcaption className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/55 to-transparent px-6 pt-14 pb-4 text-sm font-medium text-white lg:px-10 lg:pt-36 lg:pb-9">
          {portal === 'grower'
            ? 'Anita’s Terrace · Indiranagar'
            : 'Neighbourhood courier · Bengaluru'}
        </figcaption>
      </figure>
    </main>
  )
}

function LanguagePicker({
  language,
  change,
}: {
  language: Language
  change: (code: Language) => void
}) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const wrapper = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    function outside(e: PointerEvent) {
      if (!wrapper.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  function close() {
    setOpen(false)
    trigger.current?.focus()
  }
  return (
    <div
      ref={wrapper}
      className="relative z-10"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
      onKeyDown={(event) => {
        if (open && event.key === 'Escape') {
          event.preventDefault()
          close()
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls="entry-languages"
        onClick={() => setOpen(!open)}
        className="inline-flex min-h-11 items-center gap-2 rounded-full border border-forest/20 bg-white px-3.5 py-2 text-sm font-bold text-teal"
      >
        <Icon name="globe" size={17} />
        <span className="sr-only">Sign-in language: </span>
        <span lang={language}>{languages[language][0]}</span>
        <Icon name="chevron" className={open ? 'rotate-180' : ''} size={15} />
      </button>
      <div
        id="entry-languages"
        role="group"
        aria-label="Languages"
        hidden={!open}
        className="absolute top-full right-0 mt-2 w-[200px] rounded-2xl border border-forest/10 bg-white p-1.5 shadow-lg"
      >
        {(Object.keys(languages) as Language[]).map((code) => (
          <button
            key={code}
            lang={code}
            type="button"
            aria-pressed={code === language}
            onClick={() => {
              change(code)
              close()
            }}
            className="flex h-11 w-full items-center justify-between rounded-xl px-3 text-sm font-semibold hover:bg-cream aria-pressed:bg-teal/5 aria-pressed:text-teal"
          >
            {languages[code][0]}
            {language === code && <Icon name="check" size={17} />}
          </button>
        ))}
      </div>
    </div>
  )
}
