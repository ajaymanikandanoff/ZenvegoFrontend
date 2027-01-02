'use client'
import Link from 'next/link'
import { useState } from 'react'
import { Brand, fieldStyle, Icon, light, linkStyle, Modal, shell, solid } from '../market-ui'
import {
  card,
  eyebrow,
  heading,
  label,
  Metrics,
  split,
  SwitchPortal,
  Tabs,
  title,
  Fare,
  useRates,
} from '../operations'
import { StreetMap, useClock } from '../street-map'
import { trips, routePosition, deliveryFee } from '@/lib/trips'
import { money } from '@/lib/market-search'
const sections = ['Fleet map', 'Distance pricing', 'Users & KYC', 'Google settings']
const users = [
  { name: 'Kavya R.', role: 'Home Grower', dob: '1994-05-21', proof: 'Voter ID' },
  {
    name: 'Deepa S.',
    role: 'Delivery Partner',
    dob: '1998-12-02',
    proof: 'Utility bill',
    expiry: '2032-04-30',
  },
  {
    name: 'Vijay M.',
    role: 'Delivery Partner',
    dob: '1991-07-10',
    proof: 'Passport',
    expiry: '2022-05-12',
  },
  { name: 'Meera N.', role: 'Customer', dob: '', proof: '' },
]
export function AdminConsole() {
  const [section, setSection] = useState(sections[0])
  const [decisions, setDecisions] = useState<Record<string, string>>({})
  return (
    <div className="zen-operations min-h-svh">
      <header className="border-b border-forest/10">
        <div className={`${shell} flex min-h-20 flex-wrap items-center justify-between gap-3 py-3`}>
          <Link href="/">
            <Brand />
          </Link>
          <SwitchPortal />
        </div>
      </header>
      <main className={`${shell} py-8 sm:py-11`}>
        <p className={eyebrow}>
          <Icon name="sprout" size={20} />
          Zenvego operations
        </p>
        <div className="mb-6 mt-3 flex flex-wrap items-center justify-between gap-3">
          <h1 className={title}>Admin console</h1>
          <p className="max-w-sm text-sm font-medium text-forest/75">
            Public demo · No admin access · Sample users and trips only. Changes don’t affect live operations.
          </p>
        </div>
        <Tabs items={sections} active={section} change={setSection} />
        {section === sections[0] && (
          <>
            <Metrics
              values={[
                ['Active riders', trips.length, 'scooter'],
                ['Open trips', trips.length, 'box'],
                ['Pending KYC', users.filter((u) => u.dob && !decisions[u.name]).length, 'lock'],
                ['Fixed coverage', '15 km', 'pin'],
              ]}
            />
            <Fleet />
          </>
        )}
        {section === sections[1] && <Pricing />}
        {section === sections[2] && (
          <Review
            decisions={decisions}
            decide={(name, status) => setDecisions({ ...decisions, [name]: status })}
          />
        )}
        <div hidden={section !== sections[3]}>
          <Settings />
        </div>
      </main>
    </div>
  )
}
function Fleet() {
  const clock = useClock()
  const [selected, setSelected] = useState(0)
  const pins = trips.map((trip, i) => ({
    point: routePosition([trip.pickup, trip.drop], 0.1 + ((clock + i * 180) % 900) / 1200),
    name: trip.rider,
    kind: 'Rider' as const,
  }))
  return (
    <div className={`${split} mt-6`}>
      <StreetMap
        pins={selected ? [pins[selected - 1]] : pins}
        focus={`fleet-${selected}`}
        caption="India fleet · Simulated positions"
      />
      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={heading}>On the road</h2>
          <button className={linkStyle} onClick={() => setSelected(0)}>
            Show all
          </button>
        </div>
        <p className="mb-4 text-sm">Chennai · Demo positions update every second.</p>
        {trips.map((trip, i) => (
          <button
            key={trip.id}
            onClick={() => setSelected(i + 1)}
            aria-pressed={selected === i + 1}
            className={`flex w-full items-center gap-3 border-t border-forest/10 px-2 py-5 text-left hover:bg-cream ${selected === i + 1 ? 'bg-leaf/10' : ''}`}
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-teal/10 text-teal">
              <Icon name="scooter" />
            </span>
            <span className="flex-1">
              <strong>{trip.rider}</strong>
              <span className="mt-1 block text-xs">
                {trip.from} → {trip.to}
              </span>
            </span>
            <Icon name="navigate" size={17} />
          </button>
        ))}
      </section>
    </div>
  )
}
function Pricing() {
  const { rates, save } = useRates()
  const [km, setKm] = useState(15),
    [saved, setSaved] = useState(false)
  return (
    <div className={split}>
      <form
        className={`${card} space-y-5`}
        onChange={() => setSaved(false)}
        onSubmit={(e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          save({
            ...rates,
            short: Number(f.get('short')),
            medium: Number(f.get('medium')),
            long: Number(f.get('long')),
          })
          setSaved(true)
        }}
      >
        <h2 className={heading}>Distance pricing</h2>
        <p className="text-sm leading-relaxed">
          Set a fixed fee for each band. Beyond 15 km, the final fixed fee stays in place and the
          rider sets the extra rate per kilometre.
        </p>
        {(
          [
            ['short', 'Up to 5 km'],
            ['medium', 'Above 5 to 10 km'],
            ['long', 'Above 10 to 15 km'],
          ] as const
        ).map(([k, text]) => (
          <label
            className="flex items-center justify-between gap-3 border-t border-forest/10 pt-4 text-sm font-bold"
            key={k}
          >
            {text}
            <span className="flex w-32 items-center gap-2">
              ₹
              <input
                className={fieldStyle}
                required
                name={k}
                key={rates[k]}
                defaultValue={rates[k]}
                min={0}
                max={1000}
                type="number"
              />
            </span>
          </label>
        ))}
        <button className={solid}>Apply demo pricing</button>
        {saved && (
          <p role="status" className="text-sm">
            Applied in this tab.
          </p>
        )}
      </form>
      <aside className={`${card} space-y-5`}>
        <h2 className={heading}>Trip calculator</h2>
        <label className={label}>
          {km} km · {km <= 15 ? 'Admin fixed' : 'Fixed + rider extra'}
          <input
            className="h-10 w-full accent-teal"
            type="range"
            value={km}
            min={1}
            max={50}
            step={0.5}
            onChange={(e) => setKm(Number(e.target.value))}
          />
        </label>
        <div className="flex flex-wrap gap-2">
          {[1, 15, 16, 30, 40].map((n) => (
            <button
              className="min-h-11 rounded-full bg-leaf/15 px-3 text-sm font-bold hover:bg-leaf/30"
              key={n}
              onClick={() => setKm(n)}
            >
              {n} km
            </button>
          ))}
        </div>
        <Fare km={km} rates={rates} />
        <p className="text-sm">
          At 30 km: {money(deliveryFee(30, rates).total)}. The same rider rate of{' '}
          {money(rates.extra)}/km continues beyond 30 km.
        </p>
      </aside>
    </div>
  )
}
function Review({
  decisions,
  decide,
}: {
  decisions: Record<string, string>
  decide: (name: string, state: string) => void
}) {
  const [search, setSearch] = useState(''),
    [doc, setDoc] = useState('')
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(new Date())
  const cutoff = Number(today.slice(0, 4)) - 18 + today.slice(4)
  const matching = users.filter((u) =>
    (u.name + ' ' + u.role).toLowerCase().includes(search.trim().toLowerCase()),
  )
  return (
    <section className={card}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className={heading}>User directory & 18+ review</h2>
        <input
          className={`${fieldStyle} sm:max-w-xs`}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search users"
          placeholder="Search by name or role"
        />
      </div>
      {!matching.length && <p className="mt-6">No matching people.</p>}
      {matching.map((u) => {
        const expired = u.expiry && u.expiry < today,
          adult = u.dob <= cutoff
        return (
          <article
            key={u.name}
            className="mt-5 grid items-center gap-4 border-t border-forest/10 pt-5 lg:grid-cols-[1fr_1.6fr_auto]"
          >
            <div>
              <p className="font-bold">{u.name}</p>
              <p className="mt-1 text-sm">{u.role}</p>
            </div>
            {u.dob ? (
              <>
                <div>
                  <p className="text-sm font-semibold">
                    {adult ? '18+' : 'Underage'} · DOB {u.dob}{' '}
                    {u.expiry && ` · DL ${expired ? 'expired' : 'valid to'} ${u.expiry}`}
                  </p>
                  <div className="flex flex-wrap gap-x-4">
                    {['Masked Aadhaar', u.proof, ...(u.expiry ? ['Driving licence'] : [])].map(
                      (d) => (
                        <button
                          className={`${linkStyle} underline`}
                          key={d}
                          onClick={() => setDoc(`${u.name} · ${d}`)}
                        >
                          {d}
                          <Icon name="upRight" size={14} />
                        </button>
                      ),
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {decisions[u.name] ? (
                    <>
                      <strong role="status">{decisions[u.name]}</strong>
                      <button className={light} onClick={() => decide(u.name, '')}>
                        Reopen
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        disabled={!adult || !!expired}
                        className={solid}
                        onClick={() => decide(u.name, 'Demo approval')}
                      >
                        Approve
                      </button>
                      <button className={light} onClick={() => decide(u.name, 'Demo rejection')}>
                        Reject
                      </button>
                    </>
                  )}
                </div>
              </>
            ) : (
              <p className="text-sm">Partner KYC not required</p>
            )}
          </article>
        )
      })}
      {doc && (
        <Modal title="Sample document" onClose={() => setDoc('')}>
          <div className="rounded-2xl border border-dashed border-teal/40 bg-white p-6">
            <p className={eyebrow}>Sample · Not an identity document</p>
            <h3 className={`${heading} my-5`}>{doc}</h3>
            <p>Reference •••• 1042</p>
            <p className="mt-4 text-sm">
              Personal details redacted. No uploaded files are connected to this preview.
            </p>
          </div>
        </Modal>
      )}
    </section>
  )
}
function Settings() {
  const [message, setMessage] = useState('')
  return (
    <form
      className={`${card} mx-auto max-w-3xl space-y-5`}
      onChange={() => setMessage('')}
      onSubmit={(e) => {
        e.preventDefault()
        setMessage('Preview preferences applied. Google services remain disconnected.')
      }}
    >
      <h2 className={heading}>zenvego.in · Google services</h2>
      <p className="text-sm">
        Configuration preview only. Keep keys and OAuth secrets on your server. Maps currently use
        OpenStreetMap and OSRM.
      </p>
      {['Google Maps', 'Google OAuth'].map((name, i) => (
        <fieldset key={name} className="space-y-3 rounded-2xl bg-cream p-5">
          <label className="flex items-center gap-3 font-bold">
            <input type="checkbox" className="size-5 accent-teal" />
            Plan to enable {name}
          </label>
          <p className="text-sm wrap-anywhere">
            {i ? 'Authorised origin: https://zenvego.in' : 'Allowed referrer: https://zenvego.in/*'}
          </p>
          {i ? (
            <label className={label}>
              Proposed callback path
              <input
                required
                pattern="/[^?# ]+"
                className={fieldStyle}
                defaultValue="/api/auth/callback/google"
              />
            </label>
          ) : (
            <p className="text-sm">Region restriction: India (IN)</p>
          )}
        </fieldset>
      ))}
      <button className={solid}>Apply preview settings</button>
      <p role="status" className="text-sm">
        {message}
      </p>
    </form>
  )
}
