'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { defaultRates, deliveryFee, type Rates } from '@/lib/trips'
import { money } from '@/lib/market-search'
import { Icon, type IconName } from './market-ui'

export const card = 'min-w-0 rounded-3xl border border-forest/10 bg-white p-5 sm:p-7'
export const heading = 'font-editorial text-3xl font-semibold leading-tight tracking-[-.04em]'
export const title =
  'font-editorial text-[clamp(38px,4.2vw,62px)] leading-tight font-semibold tracking-[-.05em]'
export const eyebrow =
  'flex items-center gap-2 text-xs font-extrabold tracking-[.14em] uppercase text-teal'
export const split =
  'grid items-start gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(320px,1fr)] lg:gap-7'
export const label = 'grid min-w-0 content-start gap-2 text-sm font-bold'
export function Tabs({
  items,
  active,
  change,
}: {
  items: readonly string[]
  active: string
  change: (item: string) => void
}) {
  return (
    <nav
      aria-label="Sections"
      className="mb-6 flex flex-wrap gap-x-5 border-b border-forest/15 sm:gap-x-8"
    >
      {items.map((item) => (
        <button
          key={item}
          aria-current={item === active ? 'page' : undefined}
          onClick={() => change(item)}
          className={`min-h-12 border-b-[3px] text-sm font-bold hover:text-teal ${item === active ? 'border-harvest text-teal' : 'border-transparent text-forest/75'}`}
        >
          {item}
        </button>
      ))}
    </nav>
  )
}
export function Metrics({ values }: { values: [string, string | number, IconName][] }) {
  return (
    <dl className="grid grid-cols-2 gap-y-6 rounded-3xl bg-forest px-1 py-6 text-cream md:grid-cols-4 md:py-8">
      {values.map(([name, value, icon], index) => (
        <div
          key={name}
          className={`min-w-0 px-4 sm:px-7 ${index ? 'border-cream/20 md:border-l' : ''} ${index % 2 ? 'border-l' : ''}`}
        >
          <dt className="flex items-center gap-2 text-xs font-semibold sm:text-sm">
            <Icon name={icon} size={18} className="shrink-0 text-leaf" />
            {name}
          </dt>
          <dd className="mt-3 font-editorial text-3xl font-semibold tracking-tight wrap-anywhere sm:text-4xl">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  )
}
export function SwitchPortal() {
  return (
    <details className="relative z-30">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-full border border-forest/20 px-4 text-sm font-bold text-teal">
        <Icon name="swap" size={17} />
        Switch portal
      </summary>
      <div className="absolute right-0 mt-2 w-52 rounded-2xl border border-forest/15 bg-white p-2 shadow-xl shadow-forest/10">
        {[
          ['Customer', '/'],
          ['Home Grower', '/grower'],
          ['Delivery Partner', '/delivery'],
          ['Admin console', '/admin-console'],
        ].map(([name, path]) => (
          <Link
            key={path}
            className="flex min-h-11 items-center justify-between rounded-xl px-3 text-sm font-bold hover:bg-cream"
            href={path}
          >
            {name}
            <Icon name="arrow" size={16} />
          </Link>
        ))}
      </div>
    </details>
  )
}

// Only non-sensitive simulator prices are shared across views in this tab.
export function useRates() {
  const [rates, setRates] = useState(defaultRates)
  useEffect(() => {
    try {
      const data = JSON.parse(sessionStorage.getItem('zen-demo-rates') || 'null')
      if (
        data &&
        Object.keys(defaultRates).every(
          (key) => Number.isFinite(data[key]) && data[key] >= 0 && data[key] <= 1000,
        )
      )
        setRates(data)
    } catch {}
  }, [])
  function save(next: Rates) {
    setRates(next)
    try {
      sessionStorage.setItem('zen-demo-rates', JSON.stringify(next))
    } catch {}
  }
  return { rates, save }
}
export function Fare({
  km,
  rates,
  payout = false,
}: {
  km: number
  rates: Rates
  payout?: boolean
}) {
  const fee = deliveryFee(km, rates)
  return (
    <div className="space-y-3 text-sm" aria-live="polite">
      <div className="flex justify-between gap-3">
        <span>Admin fixed · first {Math.min(15, km)} km</span>
        <strong>{money(fee.fixed)}</strong>
      </div>
      <div className="flex justify-between gap-3">
        <span>
          Rider extra · {Number(Math.max(0, km - 15).toFixed(3))} km × {money(rates.extra)}
        </span>
        <strong>{money(fee.extra)}</strong>
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-dashed border-forest/20 pt-3 font-bold">
        <span>{payout ? 'Estimated payout' : 'Delivery fee'}</span>
        <strong className="text-xl text-teal">{money(fee.total)}</strong>
      </div>
    </div>
  )
}
