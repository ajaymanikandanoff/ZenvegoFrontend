'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {
  addressProofTypes,
  approximate,
  calculateAge,
  vehicleRequiresLicence,
  vehicleTypes,
} from '@/lib/local-market'
import type { AddressProofType, Point, VehicleType } from '@/lib/local-market'
import { useDeviceLocation } from './customer-tools'
import { Dashboard } from './dashboard'
import { Brand, Icon, light, linkStyle, solid } from './market-ui'

const portals = {
  customer: { name: 'Customer', href: '/', icon: 'basket' },
  grower: { name: 'Home Grower', href: '/grower', icon: 'leaf' },
  delivery: { name: 'Delivery Partner', href: '/delivery', icon: 'scooter' },
} as const
type Portal = keyof typeof portals
const roleOrder: Portal[] = ['customer', 'grower', 'delivery']

const languages = {
  en: {
    nativeName: 'English',
    welcome: 'Welcome back',
    signInSubtitle: 'Sign in to manage your Zenvego account.',
    signIn: 'Sign in',
    email: 'Email address',
    password: 'Password',
    fullName: 'Full name',
    phone: 'Mobile number',
    dob: 'Date of birth',
    newHere: 'New to Zenvego?',
    create: 'Create account',
    existing: 'Already have an account?',
    passwordHint: 'Use at least 12 characters.',
    next: 'Next',
    back: 'Back',
    google: 'Continue with Google',
    stepDetails: 'Your details',
    stepGrower: 'Garden & verification',
    stepDelivery: 'Vehicle & verification',
    stepReview: 'Review details',
    show: 'Show',
    hide: 'Hide',
  },
  ta: {
    nativeName: 'தமிழ்',
    welcome: 'மீண்டும் வரவேற்கிறோம்',
    signInSubtitle: 'உங்கள் கணக்கை நிர்வகிக்க உள்நுழையவும்.',
    signIn: 'உள்நுழைக',
    email: 'மின்னஞ்சல் முகவரி',
    password: 'கடவுச்சொல்',
    fullName: 'முழுப் பெயர்',
    phone: 'கைபேசி எண்',
    dob: 'பிறந்த தேதி',
    newHere: 'ஜென்வெகோவுக்குப் புதியவரா?',
    create: 'கணக்கு உருவாக்கவும்',
    existing: 'ஏற்கெனவே கணக்கு உள்ளதா?',
    passwordHint: 'குறைந்தது 12 எழுத்துகளைப் பயன்படுத்தவும்.',
    next: 'அடுத்து',
    back: 'பின்செல்',
    google: 'Google மூலம் தொடரவும்',
    stepDetails: 'உங்கள் விவரங்கள்',
    stepGrower: 'தோட்டம் மற்றும் சரிபார்ப்பு',
    stepDelivery: 'வாகனம் மற்றும் சரிபார்ப்பு',
    stepReview: 'உங்கள் விவரங்களைச் சரிபார்க்கவும்',
    show: 'காட்டு',
    hide: 'மறை',
  },
  te: {
    nativeName: 'తెలుగు',
    welcome: 'తిరిగి స్వాగతం',
    signInSubtitle: 'మీ ఖాతాను నిర్వహించడానికి సైన్ ఇన్ చేయండి.',
    signIn: 'సైన్ ఇన్',
    email: 'ఇమెయిల్ చిరునామా',
    password: 'పాస్‌వర్డ్',
    fullName: 'పూర్తి పేరు',
    phone: 'మొబైల్ నంబర్',
    dob: 'పుట్టిన తేదీ',
    newHere: 'జెన్‌వెగోకు కొత్తా?',
    create: 'ఖాతాను సృష్టించండి',
    existing: 'ఇప్పటికే ఖాతా ఉందా?',
    passwordHint: 'కనీసం 12 అక్షరాలు ఉపయోగించండి.',
    next: 'తరువాత',
    back: 'వెనక్కి',
    google: 'Google తో కొనసాగండి',
    stepDetails: 'మీ వివరాలు',
    stepGrower: 'తోట మరియు ధృవీకరణ',
    stepDelivery: 'వాహనం మరియు ధృవీకరణ',
    stepReview: 'మీ వివరాలను సరిచూడండి',
    show: 'చూపు',
    hide: 'దాచు',
  },
  hi: {
    nativeName: 'हिन्दी',
    welcome: 'फिर से स्वागत है',
    signInSubtitle: 'अपना खाता प्रबंधित करने के लिए साइन इन करें।',
    signIn: 'साइन इन करें',
    email: 'ईमेल पता',
    password: 'पासवर्ड',
    fullName: 'पूरा नाम',
    phone: 'मोबाइल नंबर',
    dob: 'जन्म तिथि',
    newHere: 'ज़ेनवेगो पर नए हैं?',
    create: 'खाता बनाएँ',
    existing: 'पहले से खाता है?',
    passwordHint: 'कम से कम 12 अक्षर इस्तेमाल करें।',
    next: 'आगे बढ़ें',
    back: 'पीछे',
    google: 'Google से जारी रखें',
    stepDetails: 'आपकी जानकारी',
    stepGrower: 'बगीचा और सत्यापन',
    stepDelivery: 'वाहन और सत्यापन',
    stepReview: 'अपनी जानकारी जाँचें',
    show: 'दिखाएँ',
    hide: 'छिपाएँ',
  },
} as const
type Language = keyof typeof languages

function readRoles(value: unknown): Portal[] {
  return Array.isArray(value) ? roleOrder.filter((role) => value.includes(role)) : []
}

export function Entry({
  portal,
  isAuthPage = false,
  initialSignup = false,
}: {
  portal: Portal
  isAuthPage?: boolean
  initialSignup?: boolean
}) {
  const router = useRouter()
  const [language, setLanguage] = useState<Language>('en')
  const [signup, setSignup] = useState(initialSignup)
  const [step, setStep] = useState<1 | 2>(1)
  const backButton = useRef<HTMLButtonElement>(null)
  const [shown, setShown] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [roles, setRoles] = useState<Portal[]>([])
  const [active, setActive] = useState<Portal>(portal)
  const [visit, setVisit] = useState(0)

  // Step 1 & login controlled values (preserved across Back / Next)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [dobInput, setDobInput] = useState('')

  // Step 2 partner onboarding values
  const [businessName, setBusinessName] = useState('')
  const [locationAddress, setLocationAddress] = useState('')
  const [postcode, setPostcode] = useState('')
  const [addressProofType, setAddressProofType] = useState<AddressProofType>(addressProofTypes[0])
  const [aadhaarNumber, setAadhaarNumber] = useState('')
  const [aadhaarPhone, setAadhaarPhone] = useState('')
  const [vehicleType, setVehicleType] = useState<VehicleType>('E_BIKE')
  const [vehicleNumber, setVehicleNumber] = useState('')
  const [drivingLicenceNumber, setDrivingLicenceNumber] = useState('')
  const [drivingLicenceExpiry, setDrivingLicenceExpiry] = useState('')
  const [signupPoint, setSignupPoint] = useState<Point>()

  const { locating, locate, geoNotice } = useDeviceLocation()
  const dobAge = dobInput ? calculateAge(dobInput) : null
  const under18 = dobAge !== null && dobAge < 18
  const check = useRef<AbortController | null>(null)
  const isCustomer = portal === 'customer'
  const isPartner = portal === 'grower' || portal === 'delivery'
  const needsDl = portal === 'delivery' && vehicleRequiresLicence(vehicleType)
  const t = languages[language]

  useEffect(() => {
    setSignup(initialSignup)
    setStep(1)
    setError('')
  }, [initialSignup])

  useEffect(() => {
    if (step === 2) backButton.current?.focus()
  }, [step])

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
        if (isAuthPage && granted.includes(portal)) {
          router.replace('/')
        }
      })
      .catch(() => {})
    return () => controller.abort()
  }, [portal, isAuthPage, router])

  function switchMode(create: boolean) {
    setSignup(create)
    setStep(1)
    setError('')
    setShown(false)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return

    if (signup && step === 1) {
      if (isPartner && under18) {
        setError('Applicants under 18 cannot register as a Home Grower or Delivery Partner.')
        return
      }
      if (!aadhaarPhone && phone) {
        setAadhaarPhone(phone)
      }
      setShown(false)
      setError('')
      setStep(2)
      return
    }

    if (signup && isPartner && under18) {
      setError('Applicants under 18 cannot register as a Home Grower or Delivery Partner.')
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
          action: signup ? 'signup' : 'login',
          role: portal,
          email: email.trim(),
          password,
          ...(signup
            ? {
                name: fullName.trim(),
                phone: phone.trim(),
                ...(isPartner
                  ? {
                      dateOfBirth: dobInput,
                      aadhaarNumber: aadhaarNumber.trim(),
                      aadhaarPhone: (aadhaarPhone || phone).trim(),
                      addressProofType,
                      locationAddress: locationAddress.trim(),
                      postcode: postcode.trim(),
                      point: signupPoint ? approximate(signupPoint) : undefined,
                    }
                  : {}),
                ...(portal === 'grower'
                  ? {
                      businessName: businessName.trim(),
                    }
                  : {}),
                ...(portal === 'delivery'
                  ? {
                      vehicleType,
                      ...(needsDl && vehicleNumber.trim()
                        ? { vehicleNumber: vehicleNumber.trim().toUpperCase() }
                        : {}),
                      ...(needsDl
                        ? {
                            drivingLicenceNumber: drivingLicenceNumber.trim().toUpperCase(),
                            drivingLicenceExpiry,
                          }
                        : {}),
                    }
                  : {}),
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
      setShown(false)
      if (isAuthPage && isCustomer) {
        router.replace('/')
        return
      }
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
      setActive(portal)
      setStep(1)
      setSignup(false)
      setShown(false)
      window.scrollTo(0, 0)
    } catch {
      setError('Could not sign out. Please try again.')
    }
  }

  const languagePicker = <LanguagePicker language={language} change={setLanguage} />

  const heading = !signup
    ? t.welcome
    : step === 1
      ? t.stepDetails
      : portal === 'grower'
        ? t.stepGrower
        : portal === 'delivery'
          ? t.stepDelivery
          : t.stepReview

  const input =
    'mt-1.5 block h-12 w-full min-w-0 rounded-[10px] border border-forest/25 bg-white px-3.5 text-base font-medium text-forest placeholder:font-normal placeholder:text-forest/45 focus:border-teal focus:outline-none'
  const fieldLabel = 'block text-sm font-semibold text-forest'

  const form = (
    <div lang={language} className="min-w-0 wrap-anywhere">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-bold text-teal">
          <span lang="en">{portals[portal].name}</span>
          {signup && (
            <span lang="en" className="font-medium text-forest/70">
              {' '}
              · Step {step} of 2
            </span>
          )}
        </p>
      </div>

      <h1 className="mt-3 font-editorial text-[40px] leading-[1.06] font-semibold tracking-[-.04em] lg:text-[48px]">
        {heading}
      </h1>

      {!signup && (
        <p className="mt-2.5 text-sm leading-relaxed text-forest/70">{t.signInSubtitle}</p>
      )}

      <form
        key={`${portal}-${String(signup)}-${step}`}
        aria-label={`${portals[portal].name} ${signup ? 'signup' : 'sign in'}`}
        onSubmit={submit}
        className="mt-6 space-y-5"
      >
        {(!signup || step === 1) && (
          <div className="min-w-0 space-y-4">
            {signup && (
              <label className={fieldLabel}>
                {t.fullName}
                <input
                  name="name"
                  type="text"
                  required
                  maxLength={100}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  autoComplete="name"
                  placeholder="Aarav Nair"
                  className={input}
                />
              </label>
            )}

            <label className={fieldLabel}>
              {t.email}
              <input
                name="email"
                type="email"
                required
                maxLength={254}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete={signup ? 'email' : 'username'}
                className={input}
              />
            </label>

            {signup && (
              <label className={fieldLabel}>
                {t.phone} (+91)
                <input
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  required={isPartner}
                  maxLength={15}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  autoComplete="tel-national"
                  placeholder="+91 98765 43210"
                  className={input}
                />
              </label>
            )}

            <div>
              <label htmlFor="entry-password" className={fieldLabel}>
                {t.password}
              </label>
              <div className="relative">
                <input
                  id="entry-password"
                  name="password"
                  required
                  minLength={signup ? 12 : undefined}
                  maxLength={128}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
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
                  {shown ? t.hide : t.show}
                </button>
              </div>
              {signup && (
                <p id="password-hint" className="mt-1.5 text-xs text-forest/70">
                  {t.passwordHint}
                </p>
              )}
            </div>

            {signup && isPartner && (
              <div>
                <label className={fieldLabel}>
                  {t.dob} <span className="font-normal text-forest/65">(18+ only)</span>
                  <input
                    name="dateOfBirth"
                    type="date"
                    required
                    value={dobInput}
                    onChange={(e) => setDobInput(e.target.value)}
                    className={input}
                  />
                </label>
                {under18 && (
                  <p
                    role="alert"
                    className="mt-2 rounded-lg border-l-4 border-harvest bg-harvest/12 p-2.5 text-xs font-semibold text-forest"
                  >
                    Age {dobAge} detected: Partners must be at least 18 years old to register.
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {signup && step === 2 && (
          <div className="min-w-0 space-y-5">
            <button
              ref={backButton}
              type="button"
              disabled={pending}
              className={linkStyle}
              onClick={() => {
                setStep(1)
                setError('')
              }}
            >
              <Icon name="arrow" className="rotate-180" size={16} />
              {t.back}
            </button>

            {isCustomer && (
              <div className="rounded-2xl border border-forest/12 bg-white p-4 text-sm leading-relaxed text-forest/85">
                <p className="font-semibold text-forest">{fullName}</p>
                <p>{email}</p>
                {phone && <p className="text-forest/70">{phone}</p>}
              </div>
            )}

            {portal === 'grower' && (
              <div className="space-y-4">
                <label className={fieldLabel}>
                  Garden or farm name
                  <input
                    name="businessName"
                    type="text"
                    required
                    maxLength={100}
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="e.g. Meera’s Terrace Garden"
                    className={input}
                  />
                </label>

                <label className={fieldLabel}>
                  Pickup &amp; residential address
                  <input
                    name="locationAddress"
                    type="text"
                    required
                    maxLength={180}
                    value={locationAddress}
                    onChange={(e) => setLocationAddress(e.target.value)}
                    placeholder="House/Flat, Street, Area & City"
                    className={input}
                  />
                </label>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className={fieldLabel}>
                    Pickup PIN code
                    <input
                      name="postcode"
                      type="text"
                      inputMode="numeric"
                      pattern="[1-9][0-9]{5}"
                      required
                      maxLength={6}
                      value={postcode}
                      onChange={(e) => setPostcode(e.target.value)}
                      placeholder="6-digit PIN"
                      className={input}
                    />
                  </label>
                  <div className="flex items-end">
                    <button
                      type="button"
                      disabled={locating}
                      onClick={() => locate(setSignupPoint)}
                      className={`${light} h-12 w-full bg-white`}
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
                {geoNotice && <p className="text-xs text-forest/75">{geoNotice}</p>}
              </div>
            )}

            {portal === 'delivery' && (
              <div className="space-y-4">
                <fieldset className="space-y-2">
                  <legend className="mb-1 text-sm font-semibold text-forest">
                    Which vehicle do you use?
                  </legend>
                  <div className="grid gap-2">
                    {vehicleTypes.map((v) => {
                      const checked = vehicleType === v.value
                      return (
                        <label
                          key={v.value}
                          className={`flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-[10px] border bg-white px-3.5 text-sm font-semibold transition-colors ${
                            checked
                              ? 'border-teal bg-teal/[0.04] text-forest'
                              : 'border-forest/20 text-forest/85 hover:border-forest/35'
                          }`}
                        >
                          <span className="flex items-center gap-3">
                            <input
                              type="radio"
                              name="vehicleType"
                              value={v.value}
                              checked={checked}
                              onChange={() => setVehicleType(v.value)}
                              className="size-4 accent-teal"
                            />
                            {v.label}
                          </span>
                          {v.value === 'BICYCLE' && (
                            <span className="text-xs font-medium text-teal">No DL required</span>
                          )}
                        </label>
                      )
                    })}
                  </div>
                </fieldset>

                {needsDl ? (
                  <div className="space-y-3 rounded-xl border border-forest/15 bg-white p-3.5">
                    <div className="grid gap-3 sm:grid-cols-[1.15fr_1fr]">
                      <label className={fieldLabel}>
                        Driving Licence number
                        <input
                          name="drivingLicenceNumber"
                          type="text"
                          required
                          maxLength={24}
                          value={drivingLicenceNumber}
                          onChange={(e) => setDrivingLicenceNumber(e.target.value)}
                          placeholder="KA01-20200048"
                          className={`${input} uppercase`}
                        />
                      </label>
                      <label className={fieldLabel}>
                        Licence expiry date
                        <input
                          name="drivingLicenceExpiry"
                          type="date"
                          required
                          value={drivingLicenceExpiry}
                          onChange={(e) => setDrivingLicenceExpiry(e.target.value)}
                          className={input}
                        />
                      </label>
                    </div>
                    <label className={fieldLabel}>
                      Vehicle registration <span className="font-normal text-forest/65">(optional)</span>
                      <input
                        name="vehicleNumber"
                        type="text"
                        maxLength={24}
                        value={vehicleNumber}
                        onChange={(e) => setVehicleNumber(e.target.value)}
                        placeholder="KA-01-EV-4021"
                        className={`${input} uppercase`}
                      />
                    </label>
                  </div>
                ) : (
                  <p className="text-xs leading-relaxed text-forest/75">
                    Bicycle riders don’t need a Driving Licence. Aadhaar identity verification is
                    still required below.
                  </p>
                )}

                <label className={fieldLabel}>
                  Residential address
                  <input
                    name="locationAddress"
                    type="text"
                    required
                    maxLength={180}
                    value={locationAddress}
                    onChange={(e) => setLocationAddress(e.target.value)}
                    placeholder="House/Flat, Street, Area & City"
                    className={input}
                  />
                </label>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className={fieldLabel}>
                    Base PIN code
                    <input
                      name="postcode"
                      type="text"
                      inputMode="numeric"
                      pattern="[1-9][0-9]{5}"
                      maxLength={6}
                      value={postcode}
                      onChange={(e) => setPostcode(e.target.value)}
                      placeholder="6-digit PIN"
                      className={input}
                    />
                  </label>
                  <div className="flex items-end">
                    <button
                      type="button"
                      disabled={locating}
                      onClick={() => locate(setSignupPoint)}
                      className={`${light} h-12 w-full bg-white`}
                    >
                      <Icon name="navigate" size={16} />
                      {locating
                        ? 'Locating…'
                        : signupPoint
                          ? `GPS (${signupPoint.lat}, ${signupPoint.lng})`
                          : 'Enable GPS'}
                    </button>
                  </div>
                </div>
                {geoNotice && <p className="text-xs text-forest/75">{geoNotice}</p>}
              </div>
            )}

            {isPartner && (
              <div className="space-y-3 border-t border-forest/15 pt-4">
                <ProofPicker value={addressProofType} onChange={setAddressProofType} />
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className={fieldLabel}>
                    Aadhaar number
                    <input
                      name="aadhaarNumber"
                      type="text"
                      inputMode="numeric"
                      pattern="\d{12}"
                      required
                      maxLength={12}
                      value={aadhaarNumber}
                      onChange={(e) => setAadhaarNumber(e.target.value)}
                      placeholder="12-digit Aadhaar"
                      className={input}
                    />
                  </label>
                  <label className={fieldLabel}>
                    Aadhaar-linked mobile
                    <input
                      name="aadhaarPhone"
                      type="tel"
                      inputMode="tel"
                      required
                      maxLength={15}
                      value={aadhaarPhone}
                      onChange={(e) => setAadhaarPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className={input}
                    />
                  </label>
                </div>
              </div>
            )}
          </div>
        )}

        {error && (
          <p
            role="alert"
            className="rounded-lg border-l-4 border-harvest bg-harvest/12 p-2.5 text-sm font-semibold text-forest"
          >
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={pending || (signup && isPartner && under18)}
          className={`${solid} w-full`}
        >
          {pending
            ? 'Please wait…'
            : !signup
              ? t.signIn
              : step === 1
                ? t.next
                : t.create}
          <Icon name="arrow" size={18} />
        </button>
      </form>

      {!signup && (
        <div className="mt-3">
          <a
            href={`/auth/google?role=${portal}`}
            className={`${light} min-h-12 w-full border-forest/20 bg-white text-forest`}
          >
            <span aria-hidden="true" className="text-lg font-extrabold text-[#225ec2]">
              G
            </span>
            {t.google}
          </a>
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-x-2 text-sm">
        <span className="text-forest/75">{signup ? t.existing : t.newHere}</span>
        <button
          type="button"
          disabled={pending}
          className={`${linkStyle} underline`}
          onClick={() => switchMode(!signup)}
        >
          {signup ? t.signIn : t.create}
        </button>
      </div>

      <nav
        lang="en"
        aria-label="Portals"
        className="mt-6 flex flex-wrap justify-between gap-x-3 border-t border-forest/15 pt-3 text-xs font-semibold text-teal"
      >
        {roleOrder.map((key) => (
          <Link
            key={key}
            href={portals[key].href}
            aria-current={key === portal ? 'page' : undefined}
            className="inline-flex min-h-11 items-center hover:underline aria-current:font-bold aria-current:text-forest"
          >
            {portals[key].name}
          </Link>
        ))}
      </nav>
    </div>
  )

  if ((isCustomer && !isAuthPage) || roles.includes(active))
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
            router.push(create ? '/login?mode=signup' : '/login')
          }}
        />
      </>
    )

  return (
    <main
      lang={language}
      className="zen-operations zen-entry min-h-svh bg-cream max-lg:flex max-lg:flex-col lg:grid lg:grid-cols-[minmax(430px,5fr)_7fr] xl:grid-cols-[minmax(480px,5fr)_7fr] lg:items-start"
    >
      <section className="flex min-w-0 flex-col lg:min-h-svh">
        <header className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 sm:px-8 lg:px-[7%] lg:py-7">
          <Link href="/" aria-label="Zenvego home">
            <span lang="en">
              <Brand />
            </span>
          </Link>
          {languagePicker}
        </header>
        <div className="mx-auto my-auto w-full max-w-[448px] px-5 py-6 sm:px-6 lg:py-10">{form}</div>
      </section>
      <figure
        className={`relative h-48 sm:h-60 overflow-hidden bg-cream max-lg:order-first lg:sticky lg:top-0 lg:block lg:h-dvh ${signup ? 'hidden' : 'block'}`}
      >
        <Image
          fill
          sizes="(min-width:1024px) 58vw, 100vw"
          src={
            portal === 'customer'
              ? '/customer-login.jpg'
              : portal === 'delivery'
                ? '/delivery-partner.jpg'
                : '/market-garden.webp'
          }
          alt={
            portal === 'customer'
              ? 'Customer smiling on a sunlit verandah with a basket of fresh vegetables and mangoes'
              : portal === 'delivery'
                ? 'Zenvego delivery partner riding through a sunlit neighbourhood street'
                : 'Home grower holding fresh garden produce amid leafy green hills'
          }
          preload
          className={`object-cover max-lg:mask-b-from-72% lg:mask-l-from-82% ${
            portal === 'customer'
              ? 'object-[60%_42%] lg:object-[55%_32%]'
              : portal === 'delivery'
                ? 'object-[62%_42%] lg:object-center'
                : 'object-[58%_18%] lg:object-[56%_top]'
          }`}
        />
      </figure>
    </main>
  )
}

function usePopoverDismiss(open: boolean, setOpen: (v: boolean) => void) {
  const trigger = useRef<HTMLButtonElement>(null)
  const wrapper = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function outside(e: PointerEvent) {
      if (!wrapper.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open, setOpen])

  function close() {
    setOpen(false)
    trigger.current?.focus()
  }

  return { trigger, wrapper, close }
}

function LanguagePicker({
  language,
  change,
}: {
  language: Language
  change: (code: Language) => void
}) {
  const [open, setOpen] = useState(false)
  const { trigger, wrapper, close } = usePopoverDismiss(open, setOpen)

  return (
    <div
      ref={wrapper}
      className="relative z-20"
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
        className="inline-flex min-h-11 items-center gap-2 rounded-full border border-forest/20 bg-white px-3.5 py-2 text-sm font-bold text-teal shadow-xs transition-colors hover:border-teal/45"
      >
        <Icon name="globe" size={17} />
        <span className="sr-only">Sign-in language: </span>
        <span lang={language}>{languages[language].nativeName}</span>
        <Icon name="chevron" className={`transition-transform ${open ? 'rotate-180' : ''}`} size={15} />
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
            className="flex h-11 w-full items-center justify-between rounded-xl px-3 text-sm font-semibold text-forest transition-colors hover:bg-cream aria-pressed:bg-teal/5 aria-pressed:text-teal"
          >
            {languages[code].nativeName}
            {language === code && <Icon name="check" size={17} />}
          </button>
        ))}
      </div>
    </div>
  )
}

function ProofPicker({
  value,
  onChange,
}: {
  value: AddressProofType
  onChange: (next: AddressProofType) => void
}) {
  const [open, setOpen] = useState(false)
  const { trigger, wrapper, close } = usePopoverDismiss(open, setOpen)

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
      <span id="proof-type-label" className="block text-sm font-semibold text-forest">
        Address proof type
      </span>
      <button
        ref={trigger}
        type="button"
        aria-labelledby="proof-type-label"
        aria-expanded={open}
        aria-controls="address-proof-options"
        onClick={() => setOpen(!open)}
        className="mt-1.5 flex h-12 w-full items-center justify-between rounded-[10px] border border-forest/25 bg-white px-3.5 text-base font-medium text-forest transition-colors hover:border-forest/40 focus:border-teal focus:outline-none"
      >
        <span>{value}</span>
        <Icon
          name="chevron"
          className={`text-teal transition-transform ${open ? 'rotate-180' : ''}`}
          size={16}
        />
      </button>
      <div
        id="address-proof-options"
        role="listbox"
        aria-labelledby="proof-type-label"
        hidden={!open}
        className="absolute top-full left-0 z-20 mt-1.5 w-full rounded-2xl border border-forest/12 bg-white p-1.5 shadow-lg"
      >
        {addressProofTypes.map((typeName) => (
          <button
            key={typeName}
            type="button"
            role="option"
            aria-selected={typeName === value}
            onClick={() => {
              onChange(typeName)
              close()
            }}
            className="flex h-11 w-full items-center justify-between rounded-xl px-3 text-sm font-semibold text-forest transition-colors hover:bg-cream aria-selected:bg-teal/5 aria-selected:text-teal"
          >
            {typeName}
            {typeName === value && <Icon name="check" size={17} />}
          </button>
        ))}
      </div>
    </div>
  )
}
