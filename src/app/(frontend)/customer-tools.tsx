'use client'

import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { addressLabels, approximate, categories } from '@/lib/local-market'
import type { Address, Category, CustomerAccount, MarketLocation, Point } from '@/lib/local-market'
import { marketTerm } from '@/lib/market-search'
import { preferredSpeechLocale } from '@/lib/india-languages'
import type { IndiaLanguage } from '@/lib/india-languages'

import { Icon, fieldStyle, light as outline, solid as action } from './market-ui'
const input = `${fieldStyle} mt-1.5 block`

export function useDeviceLocation() {
  const [locating, setLocating] = useState(false)
  const [geoNotice, setGeoNotice] = useState('')
  function locate(success: (point: Point) => void) {
    setGeoNotice('')
    if (!navigator.geolocation) {
      setGeoNotice('This browser can’t share your location. You can enter a PIN code instead.')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false)
        success(approximate({ lat: coords.latitude, lng: coords.longitude }))
      },
      ({ code }) => {
        setLocating(false)
        setGeoNotice(
          code === 1
            ? 'Location access is blocked. Allow it in your browser’s site settings, or enter your address or PIN code.'
            : code === 3
              ? 'Finding your location took too long. Try again, or enter your PIN code.'
              : 'Your location is unavailable. Turn on device location, or enter your PIN code.',
        )
      },
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 },
    )
  }
  return { locate, locating, geoNotice }
}

type BrowserSpeech = {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult:
    | ((e: {
        resultIndex: number
        results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>
      }) => void)
    | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  abort: () => void
}
export function useVoiceAssistant(preferred: IndiaLanguage | '' = '') {
  const service = useRef<BrowserSpeech | null>(null)
  const [listening, setListening] = useState(false)
  const [voice, setVoice] = useState('')
  useEffect(
    () => () => {
      const current = service.current
      service.current = null
      current?.abort()
    },
    [],
  )
  function cancel() {
    const current = service.current
    service.current = null
    if (current) current.abort()
    setListening(false)
    setVoice('')
  }
  function listen(next: (text: string) => void) {
    if (service.current) {
      cancel()
      return
    }
    const browser = window as Window & {
      SpeechRecognition?: new () => BrowserSpeech
      webkitSpeechRecognition?: new () => BrowserSpeech
    }
    const Recognizer = browser.SpeechRecognition || browser.webkitSpeechRecognition
    if (!Recognizer) {
      setVoice('Voice input isn’t available here. Try Chrome or Edge, or type instead.')
      return
    }
    const current = new Recognizer()
    current.lang = preferredSpeechLocale(preferred)
    current.interimResults = true
    current.continuous = false
    service.current = current
    let responded = false
    current.onresult = (event) => {
      if (service.current !== current) return
      const result = event.results[event.resultIndex]
      const text = result?.[0].transcript.trim()
      if (!text) return
      if (result.isFinal) {
        responded = true
        setVoice(`Heard: “${text}”`)
        next(text)
      } else setVoice(`Listening: ${text}`)
    }
    current.onerror = ({ error }) => {
      if (service.current !== current) return
      responded = true
      setVoice(
        error === 'not-allowed' || error === 'service-not-allowed'
          ? 'Microphone access is blocked. Allow it in your browser settings or use the keyboard.'
          : error === 'network'
            ? 'Voice recognition couldn’t connect. You can still type your search.'
            : error === 'no-speech'
              ? 'No speech heard. Try again and speak close to your microphone.'
              : 'Couldn’t use the microphone. Please try typing instead.',
      )
    }
    current.onend = () => {
      if (service.current !== current) return
      service.current = null
      setListening(false)
      if (!responded) setVoice('No speech heard. Tap the microphone to try again.')
    }
    setListening(true)
    setVoice('Listening… Say a product or category.')
    try {
      current.start()
    } catch {
      service.current = null
      setListening(false)
      setVoice('The microphone couldn’t start. Please try again or type.')
    }
  }
  return { voice, listen, listening, cancel, setVoice }
}

const categoryWords: Record<Category, string[]> = {
  vegetables: [
    'vegetables',
    'vegetable',
    'veggies',
    'காய்கறிகள்',
    'காய்கறி',
    'kaikari',
    'सब्जियां',
    'सब्ज़ियाँ',
    'కూరగాయలు',
  ],
  fruits: ['fruits', 'fruit', 'பழங்கள்', 'பழம்', 'pazham', 'फल', 'పండ్లు'],
  plants: ['plants', 'plant', 'செடிகள்', 'செடி', 'chedi', 'पौधे', 'మొక్కలు'],
  trees: ['trees', 'tree', 'மரங்கள்', 'மரம்', 'maram', 'पेड़', 'చెట్లు'],
}
export function voiceQuery(text: string): { term: string; category: Category | 'all' } {
  const cleaned = text
    .toLowerCase()
    .replace(/[.!?।]+$/u, '')
    .replace(/^(?:please\s+)?(?:find|search for|show me|show|look for)\s+/u, '')
    .replace(/\s+(?:near me|nearby|please)$/u, '')
    .trim()
    .replace(/^(?:எனக்கு|मुझे)\s+/u, '')
    .replace(/\s+(?:வேண்டும்|வேணும்|चाहिए|కావాలి|ಬೇಕು|വേണം)$/u, '')
  const category = categories.find(({ value }) => categoryWords[value].includes(cleaned))?.value
  if (category) return { term: '', category }
  return { term: marketTerm(cleaned), category: 'all' }
}

export function CategoryStamp({ category }: { category: Category | 'all' }) {
  const art = {
    all: (
      <>
        <path d="M9 16h30l-4 19H13ZM16 16l5-8m11 8-5-8M19 22v7m10-7v7" />
        <path d="M9 20h30" />
      </>
    ),
    vegetables: (
      <>
        <path d="M16 23c0-6 6-9 11-5 6 5 2 10-16 20 1-7 2-11 5-15Zm8-7c-1-8 1-11 5-12 2 4 0 8-2 12m2 0c4-6 8-7 12-5 0 4-6 7-11 7m-13 6 5 4m-8 2 4 3" />
      </>
    ),
    fruits: (
      <>
        <path d="M23 17c-6-5-16-2-16 7 0 9 7 15 11 14l5-2 5 2c5 1 11-7 11-14 0-8-8-12-16-7Zm0 0c0-6-1-9-5-12m5 10c1-7 5-10 13-10-1 7-6 11-13 10Z" />
      </>
    ),
    plants: (
      <>
        <path d="M14 25h20l-3 13H17l-3-13Zm10 0v-9m0 3C14 19 11 14 11 8c7 0 13 4 13 11Zm0-3c0-7 5-10 13-10-1 7-7 11-13 10Z" />
      </>
    ),
    trees: (
      <>
        <path d="M23 39V22m0 8-7-5m7 4 6-7m-12 7c-8 0-11-5-9-11 1-3 4-4 6-4 0-5 4-9 9-9s9 4 10 9c6 0 9 5 7 10-1 4-6 6-12 5M16 39h15" />
      </>
    ),
  }
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 48 44"
      width="48"
      height="44"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {art[category]}
    </svg>
  )
}

export async function accountRequest<T>(data: object): Promise<T> {
  const result = await fetch('/account', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  const body = await result.json()
  if (!result.ok) throw new Error(body.error || 'Couldn’t save the change.')
  return body
}

export function AddressPicker({
  addresses,
  onUse,
  onAdd,
  signedIn,
}: {
  addresses: Address[]
  onUse: (location: MarketLocation) => void
  onAdd: () => void
  signedIn: boolean
}) {
  const { locate, locating, geoNotice } = useDeviceLocation()
  return (
    <div className="space-y-4">
      <p className="text-sm leading-relaxed">
        Find growers within about 10 km of you or shop by PIN code.
        {!signedIn && ' Sign in to see live listings.'}
      </p>
      <div>
        <button
          disabled={locating}
          className={`${action} w-full`}
          onClick={() => locate((point) => onUse({ point, label: 'Current location' }))}
        >
          <Icon name="navigate" size={18} />
          {locating ? 'Finding your location…' : 'Use current location'}
        </button>
        <p className="mt-2 text-center text-xs text-forest/70">
          Only your approximate area is used for search.
        </p>
        {geoNotice && (
          <p role="status" className="mt-2 border-l-2 border-harvest pl-2 text-sm">
            {geoNotice}
          </p>
        )}
      </div>
      {addresses.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-extrabold">Saved addresses</h3>
          {addresses.map((a) => (
            <button
              key={a.id}
              onClick={() =>
                onUse({ label: `${a.label} · ${a.locality}`, postcode: a.postcode, point: a.point })
              }
              className="mb-2 flex min-h-11 w-full flex-col rounded-md border border-forest/20 p-3 text-left hover:bg-cream"
            >
              <strong className="text-sm">{a.label}</strong>
              <span className="text-sm">
                {a.locality}, {a.city} · {a.postcode}
              </span>
            </button>
          ))}
        </div>
      )}
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          const postcode = String(new FormData(e.currentTarget).get('postcode')).trim()
          onUse({ label: `PIN ${postcode}`, postcode })
        }}
      >
        <label className="min-w-[140px] flex-1 text-sm font-bold">
          Or enter your PIN code
          <input
            className={input}
            name="postcode"
            inputMode="numeric"
            pattern="[1-9][0-9]{5}"
            maxLength={6}
            required
            placeholder="6-digit PIN"
          />
        </label>
        <button className={outline}>Find growers</button>
      </form>
      <button
        onClick={onAdd}
        className="min-h-11 rounded text-sm font-extrabold text-teal underline underline-offset-4"
      >
        {signedIn ? '+ Add a delivery address' : 'Sign in for saved addresses'}
      </button>
    </div>
  )
}

export function CustomerSettings({
  account,
  update,
  startAt,
  onUse,
}: {
  account: CustomerAccount
  update: (account: CustomerAccount) => void
  startAt: 'profile' | 'addresses' | 'add'
  onUse: (location: MarketLocation) => void
}) {
  const [tab, setTab] = useState<'profile' | 'addresses'>(
    startAt === 'profile' ? 'profile' : 'addresses',
  )
  const [editing, setEditing] = useState<Address | 'new' | null>(startAt === 'add' ? 'new' : null)
  const [removing, setRemoving] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [email, setEmail] = useState(account.email)
  const prior = typeof editing === 'object' ? editing : null
  const [point, setPoint] = useState<Point>()
  const { locate, locating, geoNotice } = useDeviceLocation()

  async function run<T>(data: object, done: (value: T) => void, message: string) {
    if (busy) return
    setBusy(true)
    setNote('')
    try {
      done(await accountRequest<T>(data))
      setNote(message)
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'Couldn’t save the change.')
    } finally {
      setBusy(false)
    }
  }
  function submitProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    void run<Pick<CustomerAccount, 'name' | 'email' | 'phone'>>(
      { action: 'profile', ...Object.fromEntries(new FormData(form)) },
      (value) => {
        update({ ...account, name: value.name, email: value.email, phone: value.phone })
        setEmail(value.email)
      },
      'Account details saved.',
    )
  }
  function submitAddress(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    void run(
      {
        action: 'save-address',
        ...Object.fromEntries(new FormData(e.currentTarget)),
        id: prior?.id,
        point,
      },
      ({ address }: { address: Address }) => {
        update({
          ...account,
          addresses: prior
            ? account.addresses.map((item) => (item.id === prior.id ? address : item))
            : [...account.addresses, address],
        })
        setEditing(null)
      },
      'Delivery address saved.',
    )
  }
  function edit(item: Address | 'new') {
    setPoint(typeof item === 'object' ? item.point : undefined)
    setEditing(item)
    setNote('')
    setRemoving(null)
  }
  return (
    <>
      <div className="mb-4 flex gap-4 border-b border-forest/15">
        {(['profile', 'addresses'] as const).map((view) => (
          <button
            key={view}
            aria-pressed={tab === view}
            onClick={() => {
              setTab(view)
              setNote('')
            }}
            className={`min-h-11 border-b-2 text-sm font-extrabold ${tab === view ? 'border-teal text-teal' : 'border-transparent'}`}
          >
            {view === 'profile' ? 'Personal details' : 'Saved addresses'}
          </button>
        ))}
      </div>
      {tab === 'profile' ? (
        <form onSubmit={submitProfile} className="space-y-4">
          <label className="block text-sm font-bold">
            Full name
            <input
              className={input}
              name="name"
              autoComplete="name"
              maxLength={100}
              required
              defaultValue={account.name}
            />
          </label>
          <label className="block text-sm font-bold">
            Sign-in email
            <input
              className={input}
              name="email"
              type="email"
              autoComplete="email"
              maxLength={254}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          {email.trim().toLowerCase() !== account.email && (
            <label className="block text-sm font-bold">
              Confirm with your current password
              <input
                className={input}
                name="password"
                type="password"
                autoComplete="current-password"
                maxLength={128}
                required
              />
            </label>
          )}
          <label className="block text-sm font-bold">
            Phone number <span className="font-normal">(optional)</span>
            <input
              className={input}
              name="phone"
              type="tel"
              autoComplete="tel"
              maxLength={20}
              defaultValue={account.phone}
            />
            <span className="mt-1 block text-sm font-normal">
              For delivery contact only, not sign-in.
            </span>
          </label>
          <button className={action} disabled={busy}>
            {busy ? 'Saving…' : 'Save details'}
          </button>
        </form>
      ) : editing ? (
        <form key={prior?.id ?? 'new'} onSubmit={submitAddress} className="space-y-3">
          <label className="block text-sm font-bold">
            Save as
            <select className={input} name="label" defaultValue={prior?.label ?? 'Home'}>
              {addressLabels.map((label) => (
                <option key={label}>{label}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-bold">
            Flat, house or building and street
            <input
              className={input}
              name="street"
              autoComplete="address-line1"
              maxLength={140}
              required
              defaultValue={prior?.street}
            />
          </label>
          <label className="block text-sm font-bold">
            Area or locality
            <input
              className={input}
              name="locality"
              autoComplete="address-level3"
              maxLength={100}
              required
              defaultValue={prior?.locality}
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm font-bold">
              City
              <input
                className={input}
                name="city"
                autoComplete="address-level2"
                maxLength={80}
                required
                defaultValue={prior?.city}
              />
            </label>
            <label className="text-sm font-bold">
              PIN code
              <input
                className={input}
                name="postcode"
                inputMode="numeric"
                autoComplete="postal-code"
                pattern="[1-9][0-9]{5}"
                maxLength={6}
                required
                defaultValue={prior?.postcode}
              />
            </label>
          </div>
          <label className="block text-sm font-bold">
            Landmark <span className="font-normal">(optional)</span>
            <input
              className={input}
              name="landmark"
              maxLength={100}
              defaultValue={prior?.landmark ?? ''}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={outline}
              disabled={locating}
              onClick={() => locate(setPoint)}
            >
              {locating
                ? 'Locating…'
                : point
                  ? 'Update location pin'
                  : 'Pin my current location (optional)'}
            </button>
            {point && (
              <button type="button" className={outline} onClick={() => setPoint(undefined)}>
                Remove pin
              </button>
            )}
          </div>
          {(point || geoNotice) && (
            <p role="status" className="text-sm">
              {geoNotice || 'Approximate location attached for nearby search.'}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button className={action} disabled={busy}>
              {busy ? 'Saving…' : 'Save address'}
            </button>
            <button type="button" onClick={() => setEditing(null)} className={outline}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-3">
          {account.addresses.length === 0 && (
            <p className="text-sm">
              No saved addresses yet. Add your home, work or another delivery address.
            </p>
          )}
          {account.addresses.map((item) => (
            <div key={item.id} className="rounded-lg border border-forest/15 p-3">
              <strong className="text-sm">{item.label}</strong>
              <p className="mt-1 text-sm break-words">
                {item.street}, {item.locality}, {item.city} · {item.postcode}
              </p>
              {removing === item.id ? (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="text-sm">Remove this address?</span>
                  <button
                    disabled={busy}
                    className={action}
                    onClick={() =>
                      run(
                        { action: 'remove-address', id: item.id },
                        () => {
                          update({
                            ...account,
                            addresses: account.addresses.filter((a) => a.id !== item.id),
                          })
                          setRemoving(null)
                        },
                        'Address removed.',
                      )
                    }
                  >
                    Remove
                  </button>
                  <button className={outline} onClick={() => setRemoving(null)}>
                    Keep address
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap gap-x-4">
                  <button
                    className="min-h-11 text-sm font-bold text-teal underline"
                    onClick={() =>
                      onUse({
                        label: `${item.label} · ${item.locality}`,
                        postcode: item.postcode,
                        point: item.point,
                      })
                    }
                  >
                    Shop near here
                  </button>
                  <button
                    className="min-h-11 text-sm font-bold text-teal underline"
                    onClick={() => edit(item)}
                  >
                    Edit
                  </button>
                  <button
                    className="min-h-11 text-sm font-bold text-teal underline"
                    onClick={() => setRemoving(item.id)}
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>
          ))}
          <button className={action} onClick={() => edit('new')}>
            + Add address
          </button>
        </div>
      )}
      <p
        role="status"
        className={note ? 'mt-4 border-l-2 border-teal bg-cream p-3 text-sm' : 'sr-only'}
      >
        {note}
      </p>
    </>
  )
}
