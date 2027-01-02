'use client'
import { useState, useEffect } from 'react'
import { distanceKm, type Point } from '@/lib/local-market'
import { trips, deliveryFee, type Trip, type Rates } from '@/lib/trips'
import { money } from '@/lib/market-search'
import { card, heading, split, label, Fare, useRates } from './operations'
import { Icon, fieldStyle, light, solid, linkStyle } from './market-ui'
import { StreetMap, TripMap, useClock, useRoad } from './street-map'
import { useVoiceAssistant } from './customer-tools'

function useIndiaGps(enabled: boolean) {
  const [point, setPoint] = useState<Point>(),
    [notice, setNotice] = useState('')
  useEffect(() => {
    if (!enabled) {
      setPoint(undefined)
      setNotice('')
      return
    }
    if (!navigator.geolocation) {
      setNotice('GPS is unavailable.')
      return
    }
    let disposed = false
    const id = navigator.geolocation.watchPosition(
      async ({ coords }) => {
        try {
          const { iso1A2Code } = await import('@rapideditor/country-coder')
          if (disposed) return
          if (iso1A2Code([coords.longitude, coords.latitude]) !== 'IN') {
            setPoint(undefined)
            setNotice('GPS is outside India.')
            return
          }
          setPoint({ lat: +coords.latitude.toFixed(3), lng: +coords.longitude.toFixed(3) })
          setNotice('India GPS · approximate location')
        } catch {
          if (!disposed) setNotice('Unable to confirm India location.')
        }
      },
      () => {
        if (!disposed) {
          setPoint(undefined)
          setNotice('GPS unavailable. Check device permissions.')
        }
      },
      { timeout: 12000, maximumAge: 15000 },
    )
    return () => {
      disposed = true
      navigator.geolocation.clearWatch(id)
    }
  }, [enabled])
  return { point, notice }
}
const origin = { lat: 13.055, lng: 80.24 }
export function DeliveryWork({ view, select }: { view: string; select: (v: string) => void }) {
  const [online, setOnline] = useState(false),
    [gps, setGps] = useState(false),
    [radius, setRadius] = useState(40)
  const [active, setActive] = useState<Trip>(),
    [picked, setPicked] = useState(false),
    [history, setHistory] = useState<{ id: number; amount: number }[]>([])
  const { point, notice } = useIndiaGps(gps && online && view === 'Nearby orders')
  const { rates, save } = useRates()
  const [message, setMessage] = useState('')
  const nearby = trips.filter(
    (t) =>
      !history.some((h) => h.id === t.id) &&
      active !== t &&
      distanceKm(point ?? origin, t.pickup) <= radius,
  )
  const total = history.reduce((sum, h) => sum + h.amount, 0)
  if (view === 'Rates & payouts')
    return (
      <div className={split}>
        <form
          className={`${card} space-y-4`}
          onSubmit={(e) => {
            e.preventDefault()
            save({ ...rates, extra: Number(new FormData(e.currentTarget).get('extra')) })
            setMessage('Rate applied to demo trips in this tab.')
          }}
        >
          <h2 className={heading}>Your extra charge</h2>
          <p className="text-sm">
            The admin sets rates up to 15 km. Your rate applies only to the distance beyond 15 km.
          </p>
          <label className={label}>
            Extra ₹ per km
            <input
              key={rates.extra}
              name="extra"
              type="number"
              required
              min={0}
              max={1000}
              step="0.5"
              defaultValue={rates.extra}
              onChange={() => setMessage('')}
              className={fieldStyle}
            />
          </label>
          <button className={solid}>Apply rate</button>
          <p role="status" className="text-sm">
            {message}
          </p>
          <h3 className="font-bold">Example · 22 km</h3>
          <Fare km={22} rates={rates} payout />
        </form>
        <aside className={card}>
          <h2 className={heading}>Demo payouts</h2>
          <p className="my-4 text-3xl font-bold text-teal">{money(total)}</p>
          {history.length === 0
            ? 'No trips completed yet.'
            : history.map((h) => (
                <p key={h.id} className="border-t border-forest/15 py-3">
                  Order #{h.id} · {money(h.amount)}
                </p>
              ))}
        </aside>
      </div>
    )
  if (view === 'Active route')
    return active ? (
      <ActiveTrip
        trip={active}
        rates={rates}
        picked={picked}
        pick={() => setPicked(true)}
        finish={(amount) => {
          setHistory([...history, { id: active.id, amount }])
          setActive(undefined)
          setPicked(false)
          select('Rates & payouts')
        }}
      />
    ) : (
      <section className={card}>
        <h2 className={heading}>No delivery in progress</h2>
        <button className={`${solid} mt-4`} onClick={() => select('Nearby orders')}>
          View nearby orders
        </button>
      </section>
    )
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-4">
        <button
          role="switch"
          aria-checked={online}
          className={solid}
          onClick={() => {
            setOnline(!online)
            setGps(false)
          }}
        >
          <span className={`size-3 rounded-full ${online ? 'bg-leaf' : 'bg-white/50'}`} />
          {online ? 'Demo online' : 'Go online · demo'}
        </button>
        <button className={light} disabled={!online} onClick={() => setGps(!gps)}>
          <Icon name="navigate" size={17} />
          {gps ? 'Stop GPS' : 'Use India GPS'}
        </button>
        <label className="flex items-center gap-3 text-sm font-bold">
          Radius
          <select
            className={fieldStyle}
            value={radius}
            onChange={(e) => setRadius(Number(e.target.value))}
          >
            {[30, 35, 40, 45, 50].map((n) => (
              <option value={n} key={n}>
                {n} km
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="mb-4 text-sm" role="status">
        {gps ? notice || 'Getting location…' : 'Chennai demo centre · GPS is off'}
        {!point && gps ? ' Using Chennai samples.' : ''} · GPS uses approximate map tiles. No
        dispatch feed.
      </p>
      <div className={split}>
        <StreetMap
          focus={String(radius) + String(!!point)}
          caption={`Pickup areas within ${radius} km`}
          pins={[
            {
              kind: point ? 'GPS' : 'Rider',
              name: point ? 'Your location' : 'Sample centre',
              point: point ?? origin,
            },
            ...nearby.map((t) => ({ kind: 'Pickup' as const, name: t.from, point: t.pickup })),
          ]}
        />
        <section className={card}>
          <h2 className={heading}>
            {nearby.length} nearby {nearby.length === 1 ? 'order' : 'orders'}
          </h2>
          {active && (
            <button className={linkStyle} onClick={() => select('Active route')}>
              Continue #{active.id} →
            </button>
          )}
          {!nearby.length && (
            <p className="mt-4 text-sm">
              No sample pickups here. Try a wider radius or stop GPS for the Chennai demo.
            </p>
          )}
          {nearby.map((t) => (
            <div key={t.id} className="mt-4 border-t border-forest/10 pt-4">
              <p className="text-xs font-bold text-teal">
                #{t.id} · {distanceKm(point ?? origin, t.pickup).toFixed(1)} km to pickup
              </p>
              <h3 className="my-2 font-bold">
                {t.from} → {t.to}
              </h3>
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>
                  ~{t.km} km · ~{money(deliveryFee(t.km, rates).total)}
                </span>
                <button
                  className={light}
                  disabled={!!active || !online}
                  onClick={() => {
                    setActive(t)
                    select('Active route')
                  }}
                >
                  Accept
                </button>
              </div>
            </div>
          ))}
        </section>
      </div>
    </>
  )
}
function ActiveTrip({
  trip,
  picked,
  pick,
  finish,
  rates,
}: {
  trip: Trip
  picked: boolean
  pick: () => void
  finish: (n: number) => void
  rates: Rates
}) {
  const road = useRoad(trip),
    clock = useClock(),
    assistant = useVoiceAssistant()
  const [checks, setChecks] = useState<string[]>([])
  return (
    <div className={split}>
      <TripMap
        trip={trip}
        road={road}
        fraction={picked ? Math.min(0.96, 0.1 + clock / (60 * road.minutes)) : 0.04}
      />
      <section className={`${card} space-y-4`}>
        <p className="text-sm font-bold text-teal">Sample trip #{trip.id}</p>
        <h2 className={heading}>{picked ? 'Out for delivery' : 'Collect from ' + trip.from}</h2>
        <Fare rates={rates} km={road.km} payout />
        {picked ? (
          <>
            <p>Drop-off · {trip.to}</p>
            <button className={solid} onClick={() => finish(deliveryFee(road.km, rates).total)}>
              Mark delivered
            </button>
          </>
        ) : (
          <>
            {['Confirm order number', 'Check items and quantity', 'Secure the bags'].map((c) => (
              <label key={c} className="flex gap-3 text-sm font-bold">
                <input
                  type="checkbox"
                  className="size-5 accent-teal"
                  onChange={(e) =>
                    setChecks(e.target.checked ? [...checks, c] : checks.filter((v) => v !== c))
                  }
                />
                {c}
              </label>
            ))}
            <div className="flex flex-wrap gap-2">
              <button
                className={solid}
                disabled={checks.length !== 3}
                onClick={() => {
                  assistant.cancel()
                  pick()
                }}
              >
                Mark picked up
              </button>
              <button
                className={light}
                onClick={() =>
                  assistant.listen((text) =>
                    assistant.setVoice(
                      /picked up/i.test(text)
                        ? 'Confirm pickup with the button.'
                        : 'Say “Picked up”.',
                    ),
                  )
                }
              >
                <Icon name="mic" />
                Voice
              </button>
            </div>
            <p role="status">{assistant.voice}</p>
          </>
        )}
      </section>
    </div>
  )
}
